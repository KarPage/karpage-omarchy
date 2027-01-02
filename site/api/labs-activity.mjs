// Homepage LABS activity. GET /api/labs-activity
// Counts pushes on public KarPage repos from the repository activity API.
// The user events feed omits coding-agent pushes, so it is not used.
// The browser receives the 7-day push total, the latest push timestamp,
// per-tile latest timestamps keyed by home-screen tile id, and a 12-week
// daily series for the PUSHES panel. Repo names stay on the server.
// The 12-week series uses repository activity when that feed covers the
// window. If the activity feed ends early, daily counts fall back to the
// public commits API (author KarPage). GITHUB_ACTIVITY_TOKEN is optional.
// Private repos are never counted or returned.

const TTL_MS = 15 * 60_000;
const DAY_MS = 24 * 60 * 60_000;
const WEEK_MS = 7 * DAY_MS;
const GRID_DAYS = 84;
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

function nextPage(link) {
  const match = /<[^>]*[?&]page=(\d+)[^>]*>;\s*rel="next"/.exec(link || "");
  return match ? Number(match[1]) : 0;
}

function utcDay(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

function mondayOnOrBefore(ms) {
  const d = new Date(ms);
  const utc = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const dow = new Date(utc).getUTCDay();
  const back = dow === 0 ? 6 : dow - 1;
  return utc - back * DAY_MS;
}

function gridWindow(now) {
  const endDay = Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate());
  const start = mondayOnOrBefore(endDay) - 11 * WEEK_MS;
  const days = [];
  for (let i = 0; i < GRID_DAYS; i++) days.push(utcDay(start + i * DAY_MS));
  return { start, end: start + GRID_DAYS * DAY_MS, days };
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

async function repoActivityDays(name, since, until) {
  const counts = {};
  let oldest = Infinity;
  let reachedSince = false;
  let saw = false;
  for (const activityType of PUSH_TYPES) {
    let after = "";
    for (let page = 0; page < 12; page++) {
      let path = "/repos/" + USER + "/" + name + "/activity?activity_type=" + activityType + "&time_period=quarter&per_page=100";
      if (after) path += "&after=" + encodeURIComponent(after);
      const result = await github(path);
      if (!result || !Array.isArray(result.data)) return null;
      let older = false;
      for (const item of result.data) {
        if (!item || item.activity_type !== activityType || !item.timestamp) continue;
        const at = Date.parse(item.timestamp);
        if (!Number.isFinite(at)) continue;
        saw = true;
        if (at < oldest) oldest = at;
        if (at < since) { older = true; reachedSince = true; continue; }
        if (at >= until) continue;
        const key = utcDay(at);
        counts[key] = (counts[key] || 0) + 1;
      }
      after = nextAfter(result.link);
      if (older || !result.data.length || !after) break;
    }
  }
  return { counts, oldest: saw ? oldest : 0, reachedSince, saw };
}

async function repoCommitDays(name, since, until) {
  const counts = {};
  let page = 1;
  for (let n = 0; n < 12; n++) {
    const path = "/repos/" + USER + "/" + name + "/commits?author=" + encodeURIComponent(USER)
      + "&since=" + encodeURIComponent(new Date(since).toISOString())
      + "&until=" + encodeURIComponent(new Date(until).toISOString())
      + "&per_page=100&page=" + page;
    const result = await github(path);
    if (!result || !Array.isArray(result.data)) return null;
    for (const item of result.data) {
      const stamp = item && item.commit && item.commit.author && item.commit.author.date;
      const at = Date.parse(stamp || "");
      if (!Number.isFinite(at) || at < since || at >= until) continue;
      const key = utcDay(at);
      counts[key] = (counts[key] || 0) + 1;
    }
    const nxt = nextPage(result.link);
    if (!result.data.length || result.data.length < 100 || !nxt) break;
    page = nxt;
  }
  return counts;
}

function addCounts(target, extra) {
  for (const key of Object.keys(extra)) target[key] = (target[key] || 0) + extra[key];
}

function seriesFrom(dayKeys, counts) {
  return dayKeys.map((d) => counts[d] || 0);
}

async function twelveWeekSeries(repos, now) {
  const win = gridWindow(now);
  const activityCounts = {};
  let activityOk = true;
  let covers = true;
  for (const repo of repos) {
    const created = Date.parse(repo.created_at || "");
    const pushed = Date.parse(repo.pushed_at || "");
    if (Number.isFinite(pushed) && pushed < win.start) continue;
    const got = await repoActivityDays(repo.name, win.start, win.end);
    if (!got) { activityOk = false; break; }
    addCounts(activityCounts, got.counts);
    const born = Number.isFinite(created) ? created : win.start;
    if (born + 2 * DAY_MS < win.end && !got.reachedSince && got.saw && got.oldest > Math.max(win.start, born) + 2 * DAY_MS) {
      covers = false;
    }
    if (born <= win.start && !got.reachedSince && (!got.saw || got.oldest > win.start + 2 * DAY_MS)) {
      covers = false;
    }
  }
  if (activityOk && covers) {
    const days = seriesFrom(win.days, activityCounts);
    return { source: "activity", from: win.days[0], days, pushes12w: days.reduce((s, n) => s + n, 0) };
  }
  const commitCounts = {};
  for (const repo of repos) {
    const pushed = Date.parse(repo.pushed_at || "");
    if (Number.isFinite(pushed) && pushed < win.start) continue;
    const got = await repoCommitDays(repo.name, win.start, Math.min(win.end, now + DAY_MS));
    if (!got) return null;
    addCounts(commitCounts, got);
  }
  const days = seriesFrom(win.days, commitCounts);
  return { source: "commits", from: win.days[0], days, pushes12w: days.reduce((s, n) => s + n, 0) };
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
  const grid = await twelveWeekSeries(repos, now);
  if (!grid) return { pushes7d, latestAt, tiles };
  return { pushes7d, latestAt, tiles, source: grid.source, from: grid.from, days: grid.days, pushes12w: grid.pushes12w };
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
