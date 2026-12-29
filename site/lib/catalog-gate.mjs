// Private design-catalog gate. Catalog files never live in this repo.
// Auth fails closed when CATALOG_USER or CATALOG_PASSWORD is unset.
import { createHmac, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";

export const COOKIE = "kp_refs";
export const SESSION_MS = 14 * 24 * 60 * 60 * 1000;
export const BLOB_PREFIX = "design-catalog/";

const ALLOWED = /^(?:index\.html|catalog\.json|assets\/kp-logo\.png|(?:thumbs|images|display)\/[A-Za-z0-9._-]+\.(?:jpg|jpeg|png|webp))$/;
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

export function catalogUser() {
  return String(process.env.CATALOG_USER || "").trim();
}

export function catalogPassword() {
  return String(process.env.CATALOG_PASSWORD || "");
}

export function configured() {
  return Boolean(catalogUser() && catalogPassword());
}

function digest(value) {
  return createHmac("sha256", "kp-catalog-compare").update(String(value)).digest();
}

export function safeEqual(a, b) {
  return timingSafeEqual(digest(a), digest(b));
}

export function credentialsMatch(user, password) {
  if (!configured()) return false;
  const userOk = safeEqual(user, catalogUser());
  const passOk = safeEqual(password, catalogPassword());
  return userOk && passOk;
}

function sessionKey() {
  return createHmac("sha256", catalogPassword()).update("kp-catalog-session-v1").digest();
}

function userPart() {
  return Buffer.from(catalogUser(), "utf8").toString("base64url");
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

export function readCookie(header, name = COOKIE) {
  const raw = String(header || "");
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return "";
}

export function cookieHeader(token, { clear = false, secure = true } = {}) {
  const bits = [
    `${COOKIE}=${clear ? "" : encodeURIComponent(token)}`,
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

export function catalogPath(req) {
  const url = new URL(req.url, "http://catalog.local");
  let raw = url.searchParams.get("path");
  if (raw == null || raw === "") {
    const p = decodeURIComponent(url.pathname || "");
    raw = p.replace(/^\/(?:api\/)?references\/?/, "");
  }
  let path = String(raw || "").replace(/^\/+/, "");
  try { path = decodeURIComponent(path); } catch { return ""; }
  if (!path || path === "index.html") return "index.html";
  if (path.includes("\\") || path.includes("..") || path.includes("\0")) return "";
  return ALLOWED.test(path) ? path : "";
}

export function contentType(path) {
  return TYPES[extname(path).toLowerCase()] || "application/octet-stream";
}

export function prepareHtml(html) {
  let out = String(html);
  if (!/name=["']robots["']/.test(out)) {
    out = out.replace(/<head>/i, '<head>\n<meta name="robots" content="noindex, nofollow">');
  }
  if (!/<base\s/i.test(out)) {
    out = out.replace(/<head>/i, '<head>\n<base href="/references/">');
  }
  // Catalog HTML lives in private storage. The lightbox header spans two columns
  // (`grid-column: 1/3`). On a phone the layout is one column, so that span
  // creates an implicit second track, the metadata pane takes it, and the image
  // stage collapses to padding. Span every explicit column instead.
  if (!/id=["']kp-catalog-lb["']/.test(out)) {
    out = out.replace(/<\/head>/i, '<style id="kp-catalog-lb">.lb-top{grid-column:1/-1}</style>\n</head>');
  }
  return out;
}

export function privateHeaders(extra = {}) {
  return {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    ...extra,
  };
}

function localRoot() {
  if (process.env.VERCEL) return "";
  return process.env.CATALOG_LOCAL_ROOT ? resolve(process.env.CATALOG_LOCAL_ROOT) : "";
}

async function readLocal(path) {
  const root = localRoot();
  if (!root) return null;
  const full = normalize(join(root, path));
  if (full !== root && !full.startsWith(root + sep)) return null;
  try {
    const body = await readFile(full);
    return { status: 200, body, type: contentType(path) };
  } catch {
    return { status: 404 };
  }
}

function blobHost() {
  const id = String(process.env.BLOB_STORE_ID || "").replace(/^store_/, "");
  if (id) return `${id}.private.blob.vercel-storage.com`;
  return String(process.env.CATALOG_BLOB_HOST || "").replace(/^https?:\/\//, "");
}

function blobToken() {
  return process.env.VERCEL_OIDC_TOKEN || process.env.BLOB_READ_WRITE_TOKEN || "";
}

async function readBlob(path) {
  const host = blobHost();
  const token = blobToken();
  if (!host || !token) return { status: 503 };
  const encoded = `${BLOB_PREFIX}${path}`.split("/").map(encodeURIComponent).join("/");
  const url = `https://${host}/${encoded}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 404) return { status: 404 };
  if (!res.ok) return { status: 502 };
  const body = Buffer.from(await res.arrayBuffer());
  return { status: 200, body, type: res.headers.get("content-type") || contentType(path) };
}

export async function readCatalogFile(path) {
  const local = await readLocal(path);
  if (local) return local;
  return readBlob(path);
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

export function applyHeaders(res, headers) {
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
}

export function deny(res, code = 401, message = "Authentication required") {
  res.statusCode = code;
  applyHeaders(res, privateHeaders({ "Content-Type": "text/plain; charset=utf-8" }));
  res.end(message);
}

export function denyRequest(req, res, code = 401, message = "Authentication required") {
  const accept = String(req.headers.accept || "");
  if (code === 401 && accept.includes("text/html")) {
    res.statusCode = 401;
    applyHeaders(res, privateHeaders({ "Content-Type": "text/html; charset=utf-8" }));
    res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Authentication required</title><style>html,body{margin:0;background:#000;color:#9fb8ab;font:14px/1.5 ui-monospace,Menlo,Consolas,monospace}main{min-height:100vh;display:grid;place-items:center;padding:24px}p{margin:0;letter-spacing:.16em}</style></head><body><main><p>AUTHENTICATION REQUIRED</p></main></body></html>`);
    return;
  }
  deny(res, code, message);
}
