// Owner-only Life Record login. Catalog credentials never open this record.
import {
  OWNER_COOKIE,
  applyHeaders,
  configured,
  cookieHeader,
  ownerMatch,
  privateHeaders,
  publicPath,
  readBody,
  readCookie,
  requestIsSecure,
  sessionValid,
  signSession,
} from "../lib/life-record-gate.mjs";

function json(res, code, obj, extra = {}) {
  res.statusCode = code;
  applyHeaders(res, privateHeaders({ "Content-Type": "application/json; charset=utf-8", ...extra }));
  res.end(JSON.stringify(obj));
}

export default async function handler(req, res) {
  if (req.method === "GET") {
    const ok = sessionValid(readCookie(req.headers.cookie, OWNER_COOKIE));
    return json(res, ok ? 200 : 401, { ok, path: ok ? publicPath() : undefined });
  }
  if (req.method !== "POST") {
    res.statusCode = 405;
    applyHeaders(res, privateHeaders({ "Content-Type": "text/plain; charset=utf-8" }));
    return res.end("Method not allowed");
  }

  let body = {};
  try {
    const raw = await readBody(req);
    body = raw ? JSON.parse(raw) : {};
  } catch {
    return json(res, 400, { ok: false });
  }

  const secure = requestIsSecure(req);
  if (body.logout) {
    res.statusCode = 204;
    applyHeaders(res, privateHeaders({ "Set-Cookie": cookieHeader(OWNER_COOKIE, "", { clear: true, secure }) }));
    return res.end();
  }

  if (!configured()) return json(res, 401, { ok: false });
  const user = String(body.id || body.user || "");
  const key = String(body.key || body.password || "");
  if (!ownerMatch(user, key)) return json(res, 401, { ok: false });

  res.statusCode = 200;
  applyHeaders(res, privateHeaders({
    "Content-Type": "application/json; charset=utf-8",
    "Set-Cookie": cookieHeader(OWNER_COOKIE, signSession(), { secure }),
  }));
  res.end(JSON.stringify({ ok: true, path: publicPath() }));
}
