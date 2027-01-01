// Homepage LABS activity. GET /api/labs-activity
// Reads recent GitHub push activity for the mapped tiles.
// The browser receives only tile ids, timestamps, and the 7-day push total.
// Repo names stay on the server. Missing GITHUB_ACTIVITY_TOKEN fails quietly.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const TTL_MS = 4 * 60_000;
const WEEK_MS = 7 * 24 * 60 * 60_000;
const TIMEOUT_MS = 8000;
const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const ID_RE = /^[a-z0-9-]{1,40}$/;

let cache = null;

function readPublicMap() {
  const here = dirname(fileURLToPath(import.meta.url));
  const paths = [join(here, "..", "labs-repos.json"), join(process.cwd(), "labs-repos.json"), join(process.cwd(), "site", "labs-repos.json")];
  for (const path of paths) {
    try {
      const data = JSON.parse(readFileSync(path, "utf8"));
      return data && data.repos && typeof data.repos === "object" ? data.repos : {};
    } catch {}
  }
  return {};
}

function readEnvMap() {
  const raw = process.env.LABS_REPO_MAP;
  if (!raw) return {};
  try {
    const data = JSON.parse(raw);
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

export function tileMap() {
  const out = {};
  for (const src of [readPublicMap(), readEnvMap()]) {
    for (const [id, repo] of Object.entries(src)) {
      if (ID_RE.test(id) && typeof repo === "string" && REPO_RE.test(repo)) out[id] = repo;
    }
  }
  return out;
}

async function github(path, token) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch("https://api.github.com" + path, {
      signal: ctl.signal,
      headers: {
        accept: "application/vnd.github+json",
        authorization: "Bearer " + token,
        "user-agent": "karpage-apps-labs",
        "x-github-api-version": "2022-11-28"
      }
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function repoActivity(repo, token, since) {
  let pushes = 0;
  let latest = 0;
  for (let page = 1; page <= 3; page++) {
    const events = await github("/repos/" + repo + "/events?per_page=100&page=" + page, token);
    if (!Array.isArray(events) || !events.length) break;
    let older = false;
    for (const ev of events) {
      if (!ev || ev.type !== "PushEvent" || !ev.created_at) continue;
      const at = Date.parse(ev.created_at);
      if (!Number.isFinite(at)) continue;
      if (at < since) { older = true; continue; }
      pushes += 1;
      if (at > latest) latest = at;
    }
    if (older || events.length < 100) break;
  }
  if (!latest) {
    const info = await github("/repos/" + repo, token);
    const at = info && info.pushed_at ? Date.parse(info.pushed_at) : 0;
    if (Number.isFinite(at) && at >= since) latest = at;
  }
  return { pushes, latest };
}

export async function activityPayload(now = Date.now()) {
  const token = process.env.GITHUB_ACTIVITY_TOKEN || "";
  if (!token) return { pushes7d: null, tiles: [] };
  const map = tileMap();
  const ids = Object.keys(map);
  const repos = [...new Set(ids.map((id) => map[id]))];
  const since = now - WEEK_MS;
  const byRepo = {};
  await Promise.all(repos.map(async (repo) => {
    byRepo[repo] = await repoActivity(repo, token, since);
  }));
  let pushes7d = 0;
  const tiles = [];
  for (const repo of repos) pushes7d += byRepo[repo].pushes;
  for (const id of ids) {
    const latest = byRepo[map[id]].latest;
    if (latest) tiles.push({ id, at: latest });
  }
  return { pushes7d, tiles };
}

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "public, s-maxage=240, stale-while-revalidate=60");
  res.end(JSON.stringify(body));
}

export default async function handler(req, res) {
  if (req.method && req.method !== "GET" && req.method !== "HEAD") {
    send(res, 405, { pushes7d: null, tiles: [] });
    return;
  }
  try {
    if (!cache || Date.now() - cache.at > TTL_MS) cache = { at: Date.now(), body: await activityPayload() };
    send(res, 200, cache.body);
  } catch {
    send(res, 200, { pushes7d: null, tiles: [] });
  }
}
