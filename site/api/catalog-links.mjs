// Owner-only share-link tools for the private design catalog.
import {
  COOKIE,
  applyHeaders,
  canShare,
  guestUrl,
  hashToken,
  listLinks,
  newLinkId,
  newToken,
  privateHeaders,
  publicLink,
  readBody,
  readCookie,
  readLink,
  readSession,
  requestOrigin,
  writeLink,
} from "../lib/catalog-gate.mjs";

function json(res, code, obj) {
  res.statusCode = code;
  applyHeaders(res, privateHeaders({ "Content-Type": "application/json; charset=utf-8" }));
  res.end(JSON.stringify(obj));
}

export default async function handler(req, res) {
  const session = readSession(readCookie(req.headers.cookie, COOKIE));
  if (!canShare(session)) return json(res, 401, { ok: false });

  if (req.method === "GET") {
    const links = (await listLinks()).map(publicLink);
    return json(res, 200, { ok: true, links });
  }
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
    lastOpenAt: null,
    openCount: 0,
    revokedAt: null,
  };
  if (!await writeLink(link)) return json(res, 502, { ok: false });
  return json(res, 200, { ok: true, url: guestUrl(requestOrigin(req), token), link: publicLink(link) });
}
