// Private Life Record gate. Record text never lives in this repo.
// Auth fails closed when LIFE_RECORD_OWNER_USER or LIFE_RECORD_OWNER_PASSWORD is unset.
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

export const PATH = "a557240c7994399e";
export const OWNER_COOKIE = "kp_lr";
export const GUEST_COOKIE = "kp_lr_g";
export const SESSION_MS = 14 * 24 * 60 * 60 * 1000;
export const BLOB_PREFIX = "life-record/";
export const CONTENT_KEY = "life-record/record.json";
export const LINKS_PREFIX = "life-record/links/";

export function ownerUser() {
  return String(process.env.LIFE_RECORD_OWNER_USER || "").trim();
}

export function ownerPassword() {
  return String(process.env.LIFE_RECORD_OWNER_PASSWORD || "");
}

export function catalogPassword() {
  return String(process.env.CATALOG_PASSWORD || "");
}

export function configured() {
  return Boolean(ownerUser() && ownerPassword());
}

function digest(value) {
  return createHmac("sha256", "kp-life-record-compare").update(String(value)).digest();
}

export function safeEqual(a, b) {
  return timingSafeEqual(digest(a), digest(b));
}

export function ownerMatch(user, password) {
  if (!configured()) return false;
  if (catalogPassword() && safeEqual(password, catalogPassword())) return false;
  const userOk = safeEqual(user, ownerUser());
  const passOk = safeEqual(password, ownerPassword());
  return userOk && passOk;
}

function sessionKey() {
  return createHmac("sha256", ownerPassword()).update("kp-life-record-session-v1").digest();
}

function userPart() {
  return Buffer.from(ownerUser(), "utf8").toString("base64url");
}

export function signSession(now = Date.now()) {
  const exp = now + SESSION_MS;
  const payload = `${exp}.${userPart()}`;
  const sig = createHmac("sha256", sessionKey()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function sessionValid(token, now = Date.now()) {
  if (!configured() || !token) return false;
  const parts = String(token).split(".");
  if (parts.length !== 3) return false;
  const [expRaw, user, sig] = parts;
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || exp < now) return false;
  if (!safeEqual(user, userPart())) return false;
  const payload = `${expRaw}.${user}`;
  const expect = createHmac("sha256", sessionKey()).update(payload).digest("base64url");
  return safeEqual(sig, expect);
}

export function hashToken(token) {
  return createHash("sha256").update(String(token)).digest("hex");
}

export function newToken() {
  return randomBytes(32).toString("base64url");
}

export function newLinkId() {
  return randomBytes(8).toString("hex");
}

export function readCookie(header, name) {
  const raw = String(header || "");
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return "";
}

export function cookieHeader(name, token, { clear = false, secure = true } = {}) {
  const bits = [
    `${name}=${clear ? "" : encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    clear ? "Max-Age=0" : `Max-Age=${Math.floor(SESSION_MS / 1000)}`,
  ];
  if (secure) bits.push("Secure");
  return bits.join("; ");
}

export function requestIsSecure(req) {
  const proto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  return proto === "https" || Boolean(process.env.VERCEL);
}

export function publicPath() {
  return `/${PATH}`;
}

export function guestUrl(origin, token) {
  return `${origin}${publicPath()}/k/${token}`;
}

export function requestOrigin(req) {
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  const proto = requestIsSecure(req) ? "https" : "http";
  return `${proto}://${host}`;
}

export function coarseClient(req) {
  const ua = String(req.headers["user-agent"] || "");
  let browser = "Other";
  if (/Edg\//.test(ua)) browser = "Edge";
  else if (/Chrome\//.test(ua) && !/Chromium/.test(ua)) browser = "Chrome";
  else if (/Firefox\//.test(ua)) browser = "Firefox";
  else if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) browser = "Safari";
  const device = /Mobi|Android|iPhone|iPad/i.test(ua) ? "phone" : "desktop";
  const country = String(req.headers["x-vercel-ip-country"] || "").trim().toUpperCase().slice(0, 2);
  return { browser, device, country: country || "" };
}

export function privateHeaders(extra = {}) {
  return {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow, noarchive",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
    ...extra,
  };
}

export function applyHeaders(res, headers) {
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
}

export async function readBody(req, limit = 4096) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error("too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function localRoot() {
  if (process.env.VERCEL) return "";
  return process.env.LIFE_RECORD_LOCAL_ROOT ? resolve(process.env.LIFE_RECORD_LOCAL_ROOT) : "";
}

function blobHost() {
  const id = String(process.env.BLOB_STORE_ID || "").replace(/^store_/, "");
  if (id) return `${id}.private.blob.vercel-storage.com`;
  return "";
}

function blobToken() {
  return process.env.VERCEL_OIDC_TOKEN || process.env.BLOB_READ_WRITE_TOKEN || "";
}

function blobStoreId() {
  return String(process.env.BLOB_STORE_ID || "").replace(/^store_/, "");
}

async function readLocal(rel) {
  const root = localRoot();
  if (!root) return null;
  try {
    return await readFile(join(root, rel));
  } catch {
    return null;
  }
}

async function writeLocal(rel, body) {
  const root = localRoot();
  if (!root) return false;
  const full = join(root, rel);
  await mkdir(join(full, ".."), { recursive: true });
  await writeFile(full, body);
  return true;
}

async function readBlob(pathname) {
  const host = blobHost();
  const token = blobToken();
  if (!host || !token) return { status: 503 };
  const encoded = pathname.split("/").map(encodeURIComponent).join("/");
  const url = `https://${host}/${encoded}?cache=0`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 404) return { status: 404 };
  if (!res.ok) return { status: 502 };
  return { status: 200, body: Buffer.from(await res.arrayBuffer()) };
}

async function putBlob(pathname, body) {
  const token = blobToken();
  const storeId = blobStoreId();
  if (!token) return { status: 503 };
  const params = new URLSearchParams({ pathname });
  const headers = {
    Authorization: `Bearer ${token}`,
    "x-api-version": "13",
    "x-vercel-blob-access": "private",
    "x-add-random-suffix": "0",
    "x-allow-overwrite": "1",
    "x-content-type": "application/json",
    "x-cache-control-max-age": "60",
  };
  if (storeId) headers["x-vercel-blob-store-id"] = storeId;
  const res = await fetch(`https://vercel.com/api/blob/?${params}`, {
    method: "PUT",
    headers,
    body,
  });
  if (!res.ok) return { status: 502 };
  return { status: 200 };
}

async function listBlob(prefix) {
  const token = blobToken();
  const storeId = blobStoreId();
  if (!token) return { status: 503, blobs: [] };
  const blobs = [];
  let cursor = "";
  for (let i = 0; i < 20; i += 1) {
    const params = new URLSearchParams({ prefix, limit: "1000" });
    if (cursor) params.set("cursor", cursor);
    const headers = {
      Authorization: `Bearer ${token}`,
      "x-api-version": "13",
    };
    if (storeId) headers["x-vercel-blob-store-id"] = storeId;
    const res = await fetch(`https://vercel.com/api/blob?${params}`, { headers });
    if (!res.ok) return { status: 502, blobs: [] };
    const data = await res.json();
    for (const blob of data.blobs || []) blobs.push(blob);
    if (!data.hasMore) break;
    cursor = data.cursor || "";
    if (!cursor) break;
  }
  return { status: 200, blobs };
}

export async function readRecord() {
  const local = await readLocal("record.json");
  if (local) {
    try { return { status: 200, record: JSON.parse(local.toString("utf8")) }; }
    catch { return { status: 502 }; }
  }
  if (localRoot()) return { status: 404 };
  const file = await readBlob(CONTENT_KEY);
  if (file.status !== 200) return file;
  try { return { status: 200, record: JSON.parse(file.body.toString("utf8")) }; }
  catch { return { status: 502 }; }
}

function linkRel(id) {
  return `links/${id}.json`;
}

function linkKey(id) {
  return `${LINKS_PREFIX}${id}.json`;
}

export async function readLink(id) {
  if (!/^[a-f0-9]{16}$/.test(id)) return null;
  const local = await readLocal(linkRel(id));
  if (local) {
    try { return JSON.parse(local.toString("utf8")); }
    catch { return null; }
  }
  if (localRoot()) return null;
  const file = await readBlob(linkKey(id));
  if (file.status !== 200) return null;
  try { return JSON.parse(file.body.toString("utf8")); }
  catch { return null; }
}

export async function writeLink(link) {
  const body = JSON.stringify(link);
  if (await writeLocal(linkRel(link.id), body)) return true;
  const put = await putBlob(linkKey(link.id), body);
  return put.status === 200;
}

export async function listLinks() {
  const root = localRoot();
  if (root) {
    let names = [];
    try { names = await readdir(join(root, "links")); }
    catch { return []; }
    const out = [];
    for (const name of names) {
      if (!name.endsWith(".json")) continue;
      const link = await readLink(name.slice(0, -5));
      if (link) out.push(link);
    }
    return out.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }
  const listed = await listBlob(LINKS_PREFIX);
  if (listed.status !== 200) return [];
  const out = [];
  for (const blob of listed.blobs) {
    const name = String(blob.pathname || "").slice(LINKS_PREFIX.length);
    const id = name.replace(/\.json$/, "");
    const link = await readLink(id);
    if (link) out.push(link);
  }
  return out.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export async function findLinkByToken(token) {
  if (!token) return null;
  const hash = hashToken(token);
  const links = await listLinks();
  return links.find((link) => link.tokenHash === hash) || null;
}

export function publicLink(link) {
  return {
    id: link.id,
    label: link.label,
    createdAt: link.createdAt,
    firstOpenAt: link.firstOpenAt || null,
    lastOpenAt: link.lastOpenAt || null,
    openCount: Number(link.openCount || 0),
    lastBrowser: link.lastBrowser || "",
    lastDevice: link.lastDevice || "",
    lastCountry: link.lastCountry || "",
    revokedAt: link.revokedAt || null,
  };
}

export async function noteOpen(link, req) {
  const now = new Date().toISOString();
  const client = coarseClient(req);
  const next = {
    ...link,
    firstOpenAt: link.firstOpenAt || now,
    lastOpenAt: now,
    openCount: Number(link.openCount || 0) + 1,
    lastBrowser: client.browser,
    lastDevice: client.device,
    lastCountry: client.country,
  };
  await writeLink(next);
  return next;
}
