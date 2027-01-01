// Serves the private Life Record only after an owner session or a live guest token.
import {
  GUEST_COOKIE,
  OWNER_COOKIE,
  applyHeaders,
  cookieHeader,
  findLinkByToken,
  guestUrl,
  listLinks,
  newLinkId,
  newToken,
  noteOpen,
  privateHeaders,
  publicLink,
  readBody,
  readCookie,
  readLink,
  readRecord,
  requestIsSecure,
  requestOrigin,
  sessionValid,
  writeLink,
  hashToken,
} from "../lib/life-record-gate.mjs";
import {
  recordLooksComplete,
  renderDenied,
  renderInactive,
  renderLogin,
  renderRecord,
} from "../lib/life-record-render.mjs";

const CSP = "default-src 'self'; img-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; frame-ancestors 'none'";

function send(res, code, body, type = "text/html; charset=utf-8", extra = {}) {
  res.statusCode = code;
  applyHeaders(res, privateHeaders({
    "Content-Type": type,
    "Content-Security-Policy": CSP,
    ...extra,
  }));
  res.end(body);
}

function json(res, code, obj) {
  send(res, code, JSON.stringify(obj), "application/json; charset=utf-8");
}

function routePath(req) {
  const url = new URL(req.url, "http://life.local");
  let raw = url.searchParams.get("path");
  if (raw == null || raw === "") {
    const p = decodeURIComponent(url.pathname || "");
    raw = p.replace(/^\/(?:api\/)?(?:life-record|a557240c7994399e)\/?/, "");
  }
  let path = String(raw || "").replace(/^\/+/, "");
  try { path = decodeURIComponent(path); } catch { return ""; }
  if (path.includes("\\") || path.includes("..") || path.includes("\0")) return "";
  return path;
}

async function loadRecord() {
  const file = await readRecord();
  if (file.status !== 200 || !recordLooksComplete(file.record)) return null;
  return file.record;
}

async function ownerLinks() {
  const links = await listLinks();
  return links.map(publicLink);
}

export default async function handler(req, res) {
  const path = routePath(req);
  const owner = sessionValid(readCookie(req.headers.cookie, OWNER_COOKIE));
  const guestToken = readCookie(req.headers.cookie, GUEST_COOKIE);

  if (path === "links") {
    if (!owner) return json(res, 401, { ok: false });
    if (req.method === "GET") return json(res, 200, { ok: true, links: await ownerLinks() });
    if (req.method !== "POST") return json(res, 405, { ok: false });
    let body = {};
    try {
      const raw = await readBody(req);
      body = raw ? JSON.parse(raw) : {};
    } catch {
      return json(res, 400, { ok: false });
    }
    if (body.revoke) {
      const link = await readLink(String(body.revoke));
      if (!link) return json(res, 404, { ok: false });
      if (!link.revokedAt) {
        link.revokedAt = new Date().toISOString();
        if (!await writeLink(link)) return json(res, 502, { ok: false });
      }
      return json(res, 200, { ok: true, link: publicLink(link) });
    }
    const label = String(body.label || "").trim().slice(0, 80);
    if (!label) return json(res, 400, { ok: false });
    const token = newToken();
    const link = {
      id: newLinkId(),
      label,
      tokenHash: hashToken(token),
      createdAt: new Date().toISOString(),
      firstOpenAt: null,
      lastOpenAt: null,
      openCount: 0,
      lastBrowser: "",
      lastDevice: "",
      lastCountry: "",
      revokedAt: null,
    };
    if (!await writeLink(link)) return json(res, 502, { ok: false });
    return json(res, 200, { ok: true, url: guestUrl(requestOrigin(req), token), link: publicLink(link) });
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    return send(res, 405, "Method not allowed", "text/plain; charset=utf-8");
  }

  const tokenMatch = path.match(/^k\/([A-Za-z0-9_-]{20,})$/);
  if (tokenMatch) {
    const token = tokenMatch[1];
    const link = await findLinkByToken(token);
    if (!link || link.revokedAt) return send(res, 410, renderInactive());
    const record = await loadRecord();
    if (!record) return send(res, 503, renderDenied());
    await noteOpen(link, req);
    const secure = requestIsSecure(req);
    if (req.method === "HEAD") {
      res.statusCode = 200;
      applyHeaders(res, privateHeaders({
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy": CSP,
        "Set-Cookie": cookieHeader(GUEST_COOKIE, token, { secure }),
      }));
      return res.end();
    }
    return send(res, 200, renderRecord(record, { mark: link.label }), "text/html; charset=utf-8", {
      "Set-Cookie": cookieHeader(GUEST_COOKIE, token, { secure }),
    });
  }

  if (path && path !== "index.html") return send(res, 404, "Not found", "text/plain; charset=utf-8");

  if (owner) {
    const record = await loadRecord();
    if (!record) return send(res, 503, renderDenied());
    const html = renderRecord(record, { owner: true, links: await ownerLinks() });
    if (req.method === "HEAD") return send(res, 200, "");
    return send(res, 200, html);
  }

  if (guestToken) {
    const link = await findLinkByToken(guestToken);
    if (!link || link.revokedAt) return send(res, 410, renderInactive());
    const record = await loadRecord();
    if (!record) return send(res, 503, renderDenied());
    await noteOpen(link, req);
    if (req.method === "HEAD") return send(res, 200, "");
    return send(res, 200, renderRecord(record, { mark: link.label }));
  }

  const accept = String(req.headers.accept || "");
  if (accept.includes("text/html") || !accept) return send(res, 401, renderLogin());
  return send(res, 401, "Authentication required", "text/plain; charset=utf-8");
}
