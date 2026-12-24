// Serves the private design catalog only after a valid session cookie.
// Unauthenticated requests fail. Catalog bytes come from private storage, never from this repo.
import {
  COOKIE,
  applyHeaders,
  catalogPath,
  contentType,
  denyRequest,
  prepareHtml,
  privateHeaders,
  readCatalogFile,
  readCookie,
  sessionValid,
} from "../lib/catalog-gate.mjs";

const CATALOG_CSP = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; font-src 'self'; base-uri 'self'; form-action 'none'; object-src 'none'; frame-ancestors 'none'";

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") return denyRequest(req, res, 405, "Method not allowed");
  if (!sessionValid(readCookie(req.headers.cookie, COOKIE))) return denyRequest(req, res, 401);

  const path = catalogPath(req);
  if (!path) return denyRequest(req, res, 404, "Not found");

  let file;
  try {
    file = await readCatalogFile(path);
  } catch {
    return denyRequest(req, res, 502, "Catalog unavailable");
  }
  if (!file || file.status === 404) return denyRequest(req, res, 404, "Not found");
  if (file.status === 503) return denyRequest(req, res, 503, "Catalog unavailable");
  if (file.status !== 200) return denyRequest(req, res, 502, "Catalog unavailable");

  let body = file.body;
  const type = path === "index.html" ? contentType(path) : (file.type || contentType(path));
  if (path === "index.html") body = Buffer.from(prepareHtml(body.toString("utf8")), "utf8");

  res.statusCode = 200;
  applyHeaders(res, privateHeaders({
    "Content-Type": type,
    "Content-Security-Policy": CATALOG_CSP,
    "X-Frame-Options": "DENY",
  }));
  if (req.method === "HEAD") return res.end();
  res.end(body);
}
