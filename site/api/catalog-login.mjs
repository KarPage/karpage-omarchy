// Shared catalog login for Nik and Nish. View-only session cookie. No password in this file.
import {
  COOKIE,
  applyHeaders,
  configured,
  cookieHeader,
  credentialsMatch,
  deny,
  privateHeaders,
  readBody,
  readCookie,
  requestIsSecure,
  sessionValid,
  signSession,
} from "../lib/catalog-gate.mjs";

function json(res, code, obj, extra = {}) {
  res.statusCode = code;
  applyHeaders(res, privateHeaders({ "Content-Type": "application/json; charset=utf-8", ...extra }));
  res.end(JSON.stringify(obj));
}

export default async function handler(req, res) {
  if (req.method === "GET") {
    const ok = sessionValid(readCookie(req.headers.cookie, COOKIE));
    return json(res, ok ? 200 : 401, { ok });
  }
  if (req.method !== "POST") return deny(res, 405, "Method not allowed");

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
    applyHeaders(res, privateHeaders({ "Set-Cookie": cookieHeader("", { clear: true, secure }) }));
    return res.end();
  }

  if (!configured()) return json(res, 401, { ok: false });
  const user = String(body.id || body.user || "");
  const key = String(body.key || body.password || "");
  if (!credentialsMatch(user, key)) return json(res, 401, { ok: false });

  res.statusCode = 204;
  applyHeaders(res, privateHeaders({ "Set-Cookie": cookieHeader(signSession(), { secure }) }));
  res.end();
}
