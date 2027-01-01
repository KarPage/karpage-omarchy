// Homepage LABS activity. GET /api/labs-activity
// Counts PushEvents from public KarPage repos via the unauthenticated GitHub events API.
// The browser receives only the 7-day push total and the latest push timestamp.
// GITHUB_ACTIVITY_TOKEN is optional and unused on the default path.

const TTL_MS = 12 * 60_000;
const WEEK_MS = 7 * 24 * 60 * 60_000;
const TIMEOUT_MS = 8000;
const USER = "KarPage";

let cache = null;
let inflight = null;

function headers() {
  const out = {
    accept: "application/vnd.github+json",
    "user-agent": "karpage-apps-labs",
    "x-github-api-version": "2022-11-28"
  };
  const token = process.env.GITHUB_ACTIVITY_TOKEN || "";
  if (token) out.authorization = "Bearer " + token;
  return out;
}

async function github(path) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch("https://api.github.com" + path, {
      signal: ctl.signal,
      headers: headers()
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function activityPayload(now = Date.now()) {
  const since = now - WEEK_MS;
  let pushes7d = 0;
  let latestAt = 0;
  let sawPage = false;
  for (let page = 1; page <= 3; page++) {
    const events = await github("/users/" + USER + "/events/public?per_page=100&page=" + page);
    if (!Array.isArray(events)) return null;
    sawPage = true;
    if (!events.length) break;
    let older = false;
    for (const ev of events) {
      if (!ev || !ev.created_at) continue;
      const at = Date.parse(ev.created_at);
      if (!Number.isFinite(at)) continue;
      if (at < since) { older = true; continue; }
      if (ev.type !== "PushEvent") continue;
      pushes7d += 1;
      if (at > latestAt) latestAt = at;
    }
    if (older || events.length < 100) break;
  }
  if (!sawPage) return null;
  return { pushes7d, latestAt };
}

async function refresh() {
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const body = await activityPayload();
      if (body && body.pushes7d != null) {
        cache = { at: Date.now(), body };
        return body;
      }
      return cache ? cache.body : null;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

function send(res, status, body, maxAge) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "public, s-maxage=" + maxAge + ", stale-while-revalidate=180");
  res.end(JSON.stringify(body));
}

export default async function handler(req, res) {
  if (req.method && req.method !== "GET" && req.method !== "HEAD") {
    send(res, 405, { pushes7d: cache ? cache.body.pushes7d : null, latestAt: cache ? cache.body.latestAt : 0 }, 0);
    return;
  }
  try {
    const fresh = cache && Date.now() - cache.at <= TTL_MS;
    const body = fresh ? cache.body : await refresh();
    if (body && body.pushes7d != null) {
      send(res, 200, body, fresh ? 720 : 720);
      return;
    }
    if (cache && cache.body && cache.body.pushes7d != null) {
      send(res, 200, cache.body, 60);
      return;
    }
    send(res, 503, { pushes7d: null, latestAt: 0 }, 0);
  } catch {
    if (cache && cache.body && cache.body.pushes7d != null) {
      send(res, 200, cache.body, 60);
      return;
    }
    send(res, 503, { pushes7d: null, latestAt: 0 }, 0);
  }
}
