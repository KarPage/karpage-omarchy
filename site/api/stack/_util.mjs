// Shared helpers for KarPage Stack serverless routes. Not a public endpoint.
const SAFE = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
};

export function query(req) {
  return new URL(req.url || '/', 'http://x').searchParams;
}

export function send(res, code, body, type = 'text/plain; charset=utf-8', cache = 'no-store') {
  res.statusCode = code;
  for (const [k, v] of Object.entries(SAFE)) res.setHeader(k, v);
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
export async function cachedText(key, ttl, load) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit;
  const value = await load();
  if (cache.size > 400) cache.clear();
  cache.set(key, { at: Date.now(), ...value });
  return cache.get(key);
}
