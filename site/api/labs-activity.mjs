// Homepage LABS activity. GET /api/labs-activity
// Counts pushes on public KarPage repos from the repository activity API.
// The user events feed omits coding-agent pushes, so it is not used.
// The browser receives the 7-day push total, the latest push timestamp, and
// per-tile latest timestamps keyed by home-screen tile id. Repo names stay on the server.
// GITHUB_ACTIVITY_TOKEN is optional. Private repos are never counted or returned.

const TTL_MS = 15 * 60_000;
const WEEK_MS = 7 * 24 * 60 * 60_000;
const TIMEOUT_MS = 8000;
const USER = "KarPage";
const REPO_RE = /^[A-Za-z0-9_.-]+$/;
const PUSH_TYPES = ["push", "force_push"];
// Public repo -> home-screen tile. Kar Page and Sky have no public repo in this list.
const TILE_REPOS = {
  deck: ["omakardeck", "karpage-omarchy"],
  kpradio: ["karpage-omarchy"],
  stack: ["karpage-omarchy"],
  arcade: ["karpage-omarchy"]
};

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
    return { data: await res.json(), link: res.headers.get("link") || "" };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function nextAfter(link) {
  const match = /<[^>]*[?&]after=([^&>]+)[^>]*>;\s*rel="next"/.exec(link || "");
  return match ? match[1] : "";
}

async function publicRepos() {
  const repos = [];
  for (let page = 1; page <= 3; page++) {
    const result = await github("/users/" + USER + "/repos?type=public&per_page=100&page=" + page);
    if (!result || !Array.isArray(result.data)) return null;
    for (const repo of result.data) {
      if (!repo || repo.private === true) continue;
      if (repo.owner && repo.owner.login && repo.owner.login !== USER) continue;
      if (typeof repo.name !== "string" || !REPO_RE.test(repo.name)) continue;
      repos.push(repo);
    }
    if (result.data.length < 100) break;
  }
  return repos;
}

async function countRepoPushes(name, since) {
  let pushes = 0;
  let latestAt = 0;
  for (const activityType of PUSH_TYPES) {
    let after = "";
    for (let page = 0; page < 5; page++) {
      let path = "/repos/" + USER + "/" + name + "/activity?activity_type=" + activityType + "&per_page=100";
      if (after) path += "&after=" + encodeURIComponent(after);
      const result = await github(path);
      if (!result || !Array.isArray(result.data)) return null;
      let older = false;
      for (const item of result.data) {
        if (!item || item.activity_type !== activityType || !item.timestamp) continue;
        const at = Date.parse(item.timestamp);
        if (!Number.isFinite(at)) continue;
        if (at < since) { older = true; continue; }
        pushes += 1;
        if (at > latestAt) latestAt = at;
      }
      after = nextAfter(result.link);
      if (older || !result.data.length || !after) break;
    }
  }
  return { pushes, latestAt };
}

export async function activityPayload(now = Date.now()) {
  const since = now - WEEK_MS;
  const repos = await publicRepos();
  if (!repos) return null;
  let pushes7d = 0;
  let latestAt = 0;
  const repoLatest = {};
  for (const repo of repos) {
    const pushed = Date.parse(repo.pushed_at || "");
    if (!Number.isFinite(pushed) || pushed < since) continue;
    const counted = await countRepoPushes(repo.name, since);
    if (!counted) return null;
    pushes7d += counted.pushes;
    if (counted.latestAt > latestAt) latestAt = counted.latestAt;
    if (counted.latestAt) repoLatest[repo.name] = counted.latestAt;
  }
  const tiles = {};
  for (const tile of Object.keys(TILE_REPOS)) {
    let at = 0;
    for (const name of TILE_REPOS[tile]) {
      if (repoLatest[name] > at) at = repoLatest[name];
    }
    if (at) tiles[tile] = at;
  }
  return { pushes7d, latestAt, tiles };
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
      send(res, 200, body, 900);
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
