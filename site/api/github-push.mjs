// Public GitHub push clock for the home board. Unauthenticated, allowlisted user KarPage.
// Lists /users/KarPage/repos?type=public, then each repo's /activity for push and force_push.
// Returns only the latest aggregate timestamp. Cached ~15 minutes. No token, no repo names, no SHAs.

const USER = 'KarPage';
const TTL_MS = 15 * 60_000;
const TIMEOUT_MS = 8000;
const MAX_BYTES = 1_500_000;
const UA = 'KarPageApps-live-circuit/1 (+https://apps.karpage.com)';
const NAME_OK = /^[A-Za-z0-9._-]{1,100}$/;
const PUSH = new Set(['push', 'force_push']);

let cache = null; // { at, t }

async function getJSON(url) {
  const ctl = new AbortController();
  const tm = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(url, {
      signal: ctl.signal,
      redirect: 'follow',
      headers: { 'user-agent': UA, accept: 'application/vnd.github+json' },
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const txt = await r.text();
    if (txt.length > MAX_BYTES) throw new Error('too large');
    return JSON.parse(txt);
  } finally {
    clearTimeout(tm);
  }
}

function stamp(v) {
  const n = Date.parse(v);
  return Number.isFinite(n) ? n : 0;
}

async function latestPush() {
  const repos = await getJSON('https://api.github.com/users/' + USER + '/repos?type=public&per_page=100');
  if (!Array.isArray(repos)) throw new Error('repos');
  const names = [];
  for (const repo of repos) {
    if (!repo || repo.private || repo.owner?.login !== USER) continue;
    if (typeof repo.name === 'string' && NAME_OK.test(repo.name)) names.push(repo.name);
  }
  let latest = 0;
  const jobs = names.map(async (name) => {
    const rows = await getJSON(
      'https://api.github.com/repos/' + USER + '/' + name + '/activity?per_page=10'
    );
    if (!Array.isArray(rows)) return 0;
    let t = 0;
    for (const row of rows) {
      if (!row || !PUSH.has(row.activity_type)) continue;
      t = Math.max(t, stamp(row.timestamp));
    }
    return t;
  });
  const got = await Promise.allSettled(jobs);
  for (const row of got) if (row.status === 'fulfilled') latest = Math.max(latest, row.value);
  return latest;
}

export default async function handler(req, res) {
  const send = (code, obj, maxAge) => {
    res.statusCode = code;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader(
      'cache-control',
      maxAge ? `public, max-age=60, s-maxage=${maxAge}, stale-while-revalidate=600` : 'no-store'
    );
    res.end(JSON.stringify(obj));
  };
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, { error: 'method' });
  const now = Date.now();
  if (cache && now - cache.at < TTL_MS) return send(200, { t: cache.t, at: cache.at }, 900);
  try {
    const t = await latestPush();
    cache = { at: now, t };
    return send(200, { t, at: now }, 900);
  } catch {
    if (cache) return send(200, { t: cache.t, at: cache.at }, 60);
    return send(200, { t: 0, at: now }, 60);
  }
}
