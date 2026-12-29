// Shared helpers for KarPage Arcade serverless routes. Not a public endpoint.
const SAFE = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
};

export function query(req) {
  return new URL(req.url || '/', 'http://x').searchParams;
}

export function send(res, code, body, type = 'text/plain; charset=utf-8', cache = 'no-store', extra = {}) {
  res.statusCode = code;
  for (const [k, v] of Object.entries(SAFE)) res.setHeader(k, v);
  for (const [k, v] of Object.entries(extra)) res.setHeader(k, v);
  res.setHeader('content-type', type);
  res.setHeader('cache-control', cache);
  res.end(body);
}

export function fail(res, code) {
  if (res.headersSent) return res.destroy?.();
  send(res, code, 'unavailable');
}

export function methodOk(req, res) {
  if (req.method === 'GET' || req.method === 'HEAD') return true;
  fail(res, 405);
  return false;
}

const cache = new Map();
export async function cached(key, ttl, load) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.value;
  const value = await load();
  if (cache.size > 500) cache.clear();
  cache.set(key, { at: Date.now(), value });
  return value;
}

let igdbChain = Promise.resolve();
let igdbNext = 0;
export function igdbSlot() {
  const run = igdbChain.then(async () => {
    const wait = Math.max(0, igdbNext - Date.now());
    if (wait) await new Promise((r) => setTimeout(r, wait));
    igdbNext = Date.now() + 260;
  });
  igdbChain = run.catch(() => {});
  return run;
}

export function cleanQuery(raw) {
  return String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 80);
}
