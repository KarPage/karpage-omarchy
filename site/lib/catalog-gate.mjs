// Private design-catalog gate. Catalog files never live in this repo.
// Auth fails closed when CATALOG_PASSWORD is unset. CATALOG_USER is unused.
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";

export const COOKIE = "kp_refs";
export const GUEST_COOKIE = "kp_refs_g";
export const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
export const BLOB_PREFIX = "design-catalog/";
export const LINKS_PREFIX = "design-catalog/links/";
export const RATE_PREFIX = "design-catalog/rate/";
export const LOCK_AFTER = 5;
export const LOCK_MS = 15 * 60 * 1000;
export const DEFAULT_OWNER_EMAIL = "nik@karpage.com";

const ALLOWED = /^(?:index\.html|catalog\.json|assets\/kp-logo\.png|(?:thumbs|images|display)\/[A-Za-z0-9._-]+\.(?:jpg|jpeg|png|webp))$/;
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};
const ROLES = new Set(["owner", "editor", "viewer"]);

export function catalogPassword() {
  return String(process.env.CATALOG_PASSWORD || "");
}

export function catalogOwnerEmail() {
  return normalizeEmail(process.env.CATALOG_OWNER_EMAIL || DEFAULT_OWNER_EMAIL);
}

export function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

// Small account list. Adding a later editor is another env-backed row, not a rewrite.
export function catalogAccounts() {
  return [
    {
      email: catalogOwnerEmail(),
      secretEnv: "CATALOG_PASSWORD",
      role: "owner",
    },
  ];
}

export function configured() {
  return Boolean(catalogPassword() && catalogAccounts().some((account) => accountSecret(account)));
}

function accountSecret(account) {
  return String(process.env[account.secretEnv] || "");
}

function digest(value) {
  return createHmac("sha256", "kp-catalog-compare").update(String(value)).digest();
}

export function safeEqual(a, b) {
  return timingSafeEqual(digest(a), digest(b));
}

export function findAccount(email) {
  const want = normalizeEmail(email);
  return catalogAccounts().find((account) => safeEqual(want, account.email)) || null;
}

export function loginAccount(email, password) {
  if (!configured()) return null;
  const want = normalizeEmail(email);
  const given = String(password || "");
  let matched = null;
  for (const account of catalogAccounts()) {
    const secret = accountSecret(account);
    const emailOk = safeEqual(want, account.email);
    const passOk = secret ? safeEqual(given, secret) : safeEqual(given, "unset");
    if (emailOk && passOk && secret && ROLES.has(account.role)) matched = account;
  }
  if (!matched) safeEqual(given, catalogPassword() || "unset");
  return matched;
}

function sessionKey() {
  return createHmac("sha256", catalogPassword()).update("kp-catalog-session-v2").digest();
}

export function signSession(account, now = Date.now()) {
  const exp = now + SESSION_MS;
  const email = Buffer.from(normalizeEmail(account.email), "utf8").toString("base64url");
  const payload = `${exp}.${email}.${account.role}`;
  const sig = createHmac("sha256", sessionKey()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function readSession(token, now = Date.now()) {
  if (!configured() || !token) return null;
  const parts = String(token).split(".");
  if (parts.length !== 4) return null;
  const [expRaw, emailPart, role, sig] = parts;
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || exp < now) return null;
  if (!ROLES.has(role)) return null;
  const payload = `${expRaw}.${emailPart}.${role}`;
  const expect = createHmac("sha256", sessionKey()).update(payload).digest("base64url");
  if (!safeEqual(sig, expect)) return null;
  let email = "";
  try { email = Buffer.from(emailPart, "base64url").toString("utf8"); }
  catch { return null; }
  const account = findAccount(email);
  if (!account || account.role !== role) return null;
  return { email: account.email, role: account.role };
}

export function sessionValid(token, now = Date.now()) {
  return Boolean(readSession(token, now));
}

export function canShare(session) {
  return Boolean(session && session.role === "owner");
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

export function readCookie(header, name = COOKIE) {
  const raw = String(header || "");
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return "";
}

export function cookieHeader(token, { name = COOKIE, clear = false, secure = true, maxAge = SESSION_MS } = {}) {
  const bits = [
    `${name}=${clear ? "" : encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    clear ? "Max-Age=0" : `Max-Age=${Math.floor(maxAge / 1000)}`,
  ];
  if (secure) bits.push("Secure");
  return bits.join("; ");
}

export function requestIsSecure(req) {
  const proto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  return proto === "https" || Boolean(process.env.VERCEL);
}

export function requestOrigin(req) {
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  const proto = requestIsSecure(req) ? "https" : "http";
  return `${proto}://${host}`;
}

export function guestUrl(origin, token) {
  return `${origin}/references/k/${token}`;
}

export function clientIp(req) {
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  if (forwarded) return forwarded;
  const real = String(req.headers["x-real-ip"] || "").trim();
  if (real) return real;
  return String(req.socket?.remoteAddress || "unknown");
}

function ipKey(ip) {
  return createHmac("sha256", catalogPassword() || "kp-catalog-rate").update(String(ip)).digest("hex").slice(0, 32);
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
  return path;
}

export function catalogFilePath(path) {
  return ALLOWED.test(path) ? path : "";
}

export function guestTokenFromPath(path) {
  const match = String(path || "").match(/^k\/([A-Za-z0-9_-]{20,})$/);
  return match ? match[1] : "";
}

export function contentType(path) {
  return TYPES[extname(path).toLowerCase()] || "application/octet-stream";
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function formatLaTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(date);
  const pick = (type) => (parts.find((part) => part.type === type) || {}).value || "";
  return `${pick("month")} ${pick("day")}, ${pick("hour")}:${pick("minute")} ${pick("dayPeriod")} PT`;
}

const SHARE_CSS = `
#kp-share{position:relative;z-index:5;margin:0;padding:14px 16px 12px;border-bottom:1px solid rgba(92,155,127,.45);background:#020806;color:#e9f3ee;font:13px/1.45 ui-monospace,Menlo,Consolas,monospace}
#kp-share *{box-sizing:border-box;border-radius:0}
#kp-share h2{margin:0 0 10px;color:#5c9b7f;font-size:11px;font-weight:400;letter-spacing:.18em}
#kp-share form{display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin:0 0 10px}
#kp-share label{display:grid;gap:6px;flex:1;min-width:140px;color:#9fb8ab;font-size:11px;letter-spacing:.16em}
#kp-share input{width:100%;padding:8px 10px;border:1px solid rgba(92,155,127,.28);background:#000;color:#e9f3ee;font:14px/1.3 ui-monospace,Menlo,Consolas,monospace}
#kp-share button{padding:8px 10px;border:1px solid rgba(92,155,127,.55);background:#04110c;color:#e9f3ee;font:12px/1 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.16em;cursor:pointer}
#kp-share button.go{border-color:#5c9b7f;color:#5c9b7f}
#kp-share .kp-share-status{min-height:1.2em;margin:0 0 8px;color:#e07a62;font-size:11px;letter-spacing:.14em}
#kp-share .kp-share-fresh{margin:0 0 10px;padding:10px;border:1px solid rgba(92,155,127,.55);word-break:break-all}
#kp-share table{width:100%;border-collapse:collapse;font-size:12px}
#kp-share th,#kp-share td{border:1px solid rgba(92,155,127,.28);padding:7px 8px;text-align:left;vertical-align:top}
#kp-share th{color:#5c9b7f;font-weight:400;letter-spacing:.12em}
#kp-share td.when{white-space:nowrap}
#kp-share .muted{color:#9fb8ab}
@media (max-width:640px){#kp-share table,#kp-share thead,#kp-share tbody,#kp-share tr,#kp-share th,#kp-share td{display:block}#kp-share th{border-bottom:0}#kp-share td{border-top:0}}
`;

function shareRows(links) {
  const rows = (links || []).filter((link) => !link.revokedAt).map((link) => {
    return `<tr><td>${escapeHtml(link.label)}</td><td class="when">${escapeHtml(formatLaTime(link.createdAt))}</td><td class="when">${escapeHtml(formatLaTime(link.lastOpenAt))}</td><td>${escapeHtml(String(link.openCount || 0))}</td><td><button type="button" data-revoke="${escapeHtml(link.id)}">REVOKE</button></td></tr>`;
  }).join("");
  return rows || `<tr><td colspan="5" class="muted">NO LINKS YET</td></tr>`;
}

export function sharePanelHtml(links) {
  return `<section id="kp-share" data-owner-share>
  <h2>SHARE</h2>
  <form id="kp-share-create">
    <label>LABEL<input name="label" maxlength="80" spellcheck="false" placeholder="Nish"></label>
    <button class="go" type="submit">CREATE LINK</button>
  </form>
  <p class="kp-share-status" id="kp-share-status" role="status"></p>
  <div class="kp-share-fresh" id="kp-share-fresh" hidden>
    <p class="muted">NEW LINK</p>
    <p id="kp-share-url"></p>
    <button type="button" id="kp-share-copy">COPY</button>
  </div>
  <table>
    <thead><tr><th>LABEL</th><th>CREATED</th><th>LAST OPENED</th><th>OPENS</th><th></th></tr></thead>
    <tbody id="kp-share-rows">${shareRows(links)}</tbody>
  </table>
</section>
<script id="kp-share-js">
(function(){
  var status=document.getElementById("kp-share-status");
  var fresh=document.getElementById("kp-share-fresh");
  var freshUrl=document.getElementById("kp-share-url");
  var rows=document.getElementById("kp-share-rows");
  function when(value){
    if(!value) return "—";
    var date=new Date(value);
    if(isNaN(date.getTime())) return "—";
    var parts=new Intl.DateTimeFormat("en-US",{timeZone:"America/Los_Angeles",month:"short",day:"numeric",hour:"numeric",minute:"2-digit",hour12:true}).formatToParts(date);
    var pick=function(type){var hit=parts.find(function(part){return part.type===type;});return hit?hit.value:"";};
    return pick("month")+" "+pick("day")+", "+pick("hour")+":"+pick("minute")+" "+pick("dayPeriod")+" PT";
  }
  function draw(links){
    var live=(links||[]).filter(function(link){return !link.revokedAt;});
    rows.innerHTML=live.length?live.map(function(link){
      var label=String(link.label||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
      var id=String(link.id||"").replace(/[^a-f0-9]/g,"");
      return "<tr><td>"+label+"</td><td class=\\"when\\">"+when(link.createdAt)+"</td><td class=\\"when\\">"+when(link.lastOpenAt)+"</td><td>"+String(link.openCount||0)+"</td><td><button type=\\"button\\" data-revoke=\\""+id+"\\">REVOKE</button></td></tr>";
    }).join(""):"<tr><td colspan=\\"5\\" class=\\"muted\\">NO LINKS YET</td></tr>";
    bindRevoke();
  }
  function bindRevoke(){
    rows.querySelectorAll("[data-revoke]").forEach(function(btn){
      btn.addEventListener("click", async function(){
        status.textContent="";
        var res=await fetch("/api/catalog-links",{method:"POST",headers:{"content-type":"application/json"},credentials:"same-origin",body:JSON.stringify({revoke:btn.getAttribute("data-revoke")})});
        if(!res.ok){status.textContent="REVOKE FAILED";return;}
        var listed=await fetch("/api/catalog-links",{credentials:"same-origin"});
        var data=await listed.json().catch(function(){return {};});
        draw(data.links||[]);
      });
    });
  }
  document.getElementById("kp-share-create").addEventListener("submit", async function(ev){
    ev.preventDefault();
    status.textContent="";
    var label=ev.target.label.value.trim();
    var res=await fetch("/api/catalog-links",{method:"POST",headers:{"content-type":"application/json"},credentials:"same-origin",body:JSON.stringify({label:label})});
    var data=await res.json().catch(function(){return {};});
    if(!res.ok || !data.url){status.textContent="CREATE FAILED";return;}
    fresh.hidden=false;
    freshUrl.textContent=data.url;
    ev.target.label.value="";
    var listed=await fetch("/api/catalog-links",{credentials:"same-origin"});
    var body=await listed.json().catch(function(){return {};});
    draw(body.links||[]);
  });
  document.getElementById("kp-share-copy").addEventListener("click", async function(){
    try{await navigator.clipboard.writeText(freshUrl.textContent||""); status.textContent="COPIED";}
    catch(e){status.textContent="COPY FAILED";}
  });
  bindRevoke();
})();
</script>`;
}

export function prepareHtml(html, { owner = false, links = [] } = {}) {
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
  if (owner && !/id=["']kp-share["']/.test(out)) {
    out = out.replace(/<\/head>/i, `<style id="kp-share-css">${SHARE_CSS}</style>\n</head>`);
    if (/<body[^>]*>/i.test(out)) out = out.replace(/<body[^>]*>/i, (tag) => `${tag}\n${sharePanelHtml(links)}`);
    else out += sharePanelHtml(links);
  }
  return out;
}

export function inactivePage() {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Link inactive</title><style>html,body{margin:0;background:#000;color:#9fb8ab;font:14px/1.5 ui-monospace,Menlo,Consolas,monospace}main{min-height:100vh;display:grid;place-items:center;padding:24px}p{margin:0;letter-spacing:.16em}</style></head><body><main><p>This link is no longer active</p></main></body></html>`;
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

function gateRoot() {
  if (process.env.VERCEL) return "";
  if (process.env.CATALOG_GATE_ROOT) return resolve(process.env.CATALOG_GATE_ROOT);
  const root = localRoot();
  return root ? join(root, ".gate") : "";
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

function blobStoreId() {
  return String(process.env.BLOB_STORE_ID || "").replace(/^store_/, "");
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

async function readBlobKey(pathname) {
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

export async function readCatalogFile(path) {
  const local = await readLocal(path);
  if (local) return local;
  return readBlob(path);
}

async function readGateFile(rel) {
  const root = gateRoot();
  if (root) {
    try { return await readFile(join(root, rel)); }
    catch { return null; }
  }
  const file = await readBlobKey(`${BLOB_PREFIX}${rel}`);
  if (file.status !== 200) return null;
  return file.body;
}

async function writeGateFile(rel, body) {
  const root = gateRoot();
  if (root) {
    const full = join(root, rel);
    await mkdir(join(full, ".."), { recursive: true });
    await writeFile(full, body);
    return true;
  }
  const put = await putBlob(`${BLOB_PREFIX}${rel}`, body);
  return put.status === 200;
}

function linkRel(id) {
  return `links/${id}.json`;
}

export async function readLink(id) {
  if (!/^[a-f0-9]{16}$/.test(id)) return null;
  const raw = await readGateFile(linkRel(id));
  if (!raw) return null;
  try { return JSON.parse(raw.toString("utf8")); }
  catch { return null; }
}

export async function writeLink(link) {
  return writeGateFile(linkRel(link.id), JSON.stringify(link));
}

export async function listLinks() {
  const root = gateRoot();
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
  return links.find((link) => {
    try {
      return timingSafeEqual(Buffer.from(String(link.tokenHash || ""), "hex"), Buffer.from(hash, "hex"));
    } catch {
      return false;
    }
  }) || null;
}

export function publicLink(link) {
  return {
    id: link.id,
    label: link.label,
    createdAt: link.createdAt,
    lastOpenAt: link.lastOpenAt || null,
    openCount: Number(link.openCount || 0),
    revokedAt: link.revokedAt || null,
  };
}

export async function noteOpen(link) {
  const now = new Date().toISOString();
  const next = {
    ...link,
    lastOpenAt: now,
    openCount: Number(link.openCount || 0) + 1,
  };
  await writeLink(next);
  return next;
}

export async function liveGuest(token) {
  const link = await findLinkByToken(token);
  if (!link || link.revokedAt) return null;
  return link;
}

async function readRate(ip) {
  const raw = await readGateFile(`rate/${ipKey(ip)}.json`);
  if (!raw) return { fails: 0, lockedUntil: 0 };
  try { return JSON.parse(raw.toString("utf8")); }
  catch { return { fails: 0, lockedUntil: 0 }; }
}

async function writeRate(ip, state) {
  return writeGateFile(`rate/${ipKey(ip)}.json`, JSON.stringify(state));
}

export async function loginLocked(ip, now = Date.now()) {
  const state = await readRate(ip);
  return Number(state.lockedUntil || 0) > now;
}

export async function noteLoginFail(ip, now = Date.now()) {
  const state = await readRate(ip);
  const fails = Number(state.fails || 0) + 1;
  const lockedUntil = fails >= LOCK_AFTER ? now + LOCK_MS : Number(state.lockedUntil || 0);
  await writeRate(ip, { fails, lockedUntil, lastFailAt: now });
  return { fails, lockedUntil };
}

export async function clearLoginFails(ip) {
  await writeRate(ip, { fails: 0, lockedUntil: 0 });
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

export function parseLoginBody(raw, contentType = "") {
  const text = String(raw || "");
  if (!text) return {};
  if (String(contentType).includes("application/json") || text.startsWith("{")) {
    return JSON.parse(text);
  }
  const params = new URLSearchParams(text);
  return Object.fromEntries(params.entries());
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

export function inactiveRequest(req, res, { clearGuest = false, secure = true } = {}) {
  const extra = {};
  if (clearGuest) extra["Set-Cookie"] = cookieHeader("", { name: GUEST_COOKIE, clear: true, secure });
  const accept = String(req.headers.accept || "");
  res.statusCode = 410;
  if (accept.includes("text/html") || !accept) {
    applyHeaders(res, privateHeaders({ "Content-Type": "text/html; charset=utf-8", ...extra }));
    res.end(inactivePage());
    return;
  }
  applyHeaders(res, privateHeaders({ "Content-Type": "text/plain; charset=utf-8", ...extra }));
  res.end("This link is no longer active");
}
