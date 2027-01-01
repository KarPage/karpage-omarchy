// Serves the private design catalog after an owner session or a live guest link.
// Unauthenticated requests fail. Catalog bytes come from private storage, never from this repo.
import {
  COOKIE,
  GUEST_COOKIE,
  applyHeaders,
  canShare,
  catalogFilePath,
  catalogPath,
  contentType,
  cookieHeader,
  denyRequest,
  guestTokenFromPath,
  inactiveRequest,
  listLinks,
  liveGuest,
  noteOpen,
  prepareHtml,
  privateHeaders,
  publicLink,
  readCatalogFile,
  readCookie,
  readSession,
  requestIsSecure,
} from "../lib/catalog-gate.mjs";

const CATALOG_CSP = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'; base-uri 'self'; form-action 'self'; object-src 'none'; frame-ancestors 'none'";

async function serveCatalog(req, res, path, { owner = false, guestLink = null, extra = {} } = {}) {
  const filePath = catalogFilePath(path);
  if (!filePath) return denyRequest(req, res, 404, "Not found");

  let file;
  try {
    file = await readCatalogFile(filePath);
  } catch {
    return denyRequest(req, res, 502, "Catalog unavailable");
  }
  if (!file || file.status === 404) return denyRequest(req, res, 404, "Not found");
  if (file.status === 503) return denyRequest(req, res, 503, "Catalog unavailable");
  if (file.status !== 200) return denyRequest(req, res, 502, "Catalog unavailable");

  let body = file.body;
  const type = filePath === "index.html" ? contentType(filePath) : (file.type || contentType(filePath));
  if (filePath === "index.html") {
    const links = owner ? (await listLinks()).map(publicLink) : [];
    body = Buffer.from(prepareHtml(body.toString("utf8"), { owner, links }), "utf8");
    if (guestLink) await noteOpen(guestLink);
  }

  res.statusCode = 200;
  applyHeaders(res, privateHeaders({
    "Content-Type": type,
    "Content-Security-Policy": CATALOG_CSP,
    "X-Frame-Options": "DENY",
    ...extra,
  }));
  if (req.method === "HEAD") return res.end();
  res.end(body);
}

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") return denyRequest(req, res, 405, "Method not allowed");

  const path = catalogPath(req);
  const session = readSession(readCookie(req.headers.cookie, COOKIE));
  const guestCookie = readCookie(req.headers.cookie, GUEST_COOKIE);
  const secure = requestIsSecure(req);
  const guestToken = guestTokenFromPath(path);

  if (guestToken) {
    const link = await liveGuest(guestToken);
    if (!link) return inactiveRequest(req, res, { clearGuest: true, secure });
    return serveCatalog(req, res, "index.html", {
      guestLink: req.method === "GET" ? link : null,
      extra: { "Set-Cookie": cookieHeader(guestToken, { name: GUEST_COOKIE, secure }) },
    });
  }

  if (!path) return denyRequest(req, res, 404, "Not found");

  if (session) {
    return serveCatalog(req, res, path, { owner: canShare(session) });
  }

  if (guestCookie) {
    const link = await liveGuest(guestCookie);
    if (!link) return inactiveRequest(req, res, { clearGuest: true, secure });
    return serveCatalog(req, res, path, {
      guestLink: req.method === "GET" && path === "index.html" ? link : null,
    });
  }

  return denyRequest(req, res, 401);
}
