// Owner catalog login. Email + password. View-only guest access uses share links, not this form.
import {
  COOKIE,
  applyHeaders,
  clearLoginFails,
  clientIp,
  configured,
  cookieHeader,
  deny,
  loginAccount,
  loginLocked,
  noteLoginFail,
  parseLoginBody,
  privateHeaders,
  readBody,
  readCookie,
  readSession,
  requestIsSecure,
  signSession,
} from "../lib/catalog-gate.mjs";

function json(res, code, obj, extra = {}) {
  res.statusCode = code;
  applyHeaders(res, privateHeaders({ "Content-Type": "application/json; charset=utf-8", ...extra }));
  res.end(JSON.stringify(obj));
}

function wantsHtml(req) {
  const accept = String(req.headers.accept || "");
  const type = String(req.headers["content-type"] || "");
  return type.includes("application/x-www-form-urlencoded") || (accept.includes("text/html") && !type.includes("application/json"));
}

export default async function handler(req, res) {
  if (req.method === "GET") {
    const session = readSession(readCookie(req.headers.cookie, COOKIE));
    return json(res, session ? 200 : 401, { ok: Boolean(session), role: session ? session.role : undefined });
  }
  if (req.method !== "POST") return deny(res, 405, "Method not allowed");

  let body = {};
  try {
    const raw = await readBody(req);
    body = parseLoginBody(raw, req.headers["content-type"]);
  } catch {
    return json(res, 400, { ok: false });
  }

  const secure = requestIsSecure(req);
  if (body.logout) {
    res.statusCode = 204;
    applyHeaders(res, privateHeaders({ "Set-Cookie": cookieHeader("", { clear: true, secure }) }));
    return res.end();
  }

  const ip = clientIp(req);
  if (await loginLocked(ip)) {
    if (wantsHtml(req)) {
      res.statusCode = 401;
      applyHeaders(res, privateHeaders({ "Content-Type": "text/plain; charset=utf-8" }));
      return res.end("ACCESS DENIED");
    }
    return json(res, 401, { ok: false });
  }

  if (!configured()) {
    await noteLoginFail(ip);
    return json(res, 401, { ok: false });
  }

  const email = String(body.email || body.id || body.user || "");
  const key = String(body.password || body.key || "");
  const account = loginAccount(email, key);
  if (!account) {
    await noteLoginFail(ip);
    if (wantsHtml(req)) {
      res.statusCode = 401;
      applyHeaders(res, privateHeaders({ "Content-Type": "text/plain; charset=utf-8" }));
      return res.end("ACCESS DENIED");
    }
    return json(res, 401, { ok: false });
  }

  await clearLoginFails(ip);
  if (wantsHtml(req)) {
    res.statusCode = 303;
    applyHeaders(res, privateHeaders({
      Location: "/references",
      "Set-Cookie": cookieHeader(signSession(account), { secure }),
    }));
    return res.end();
  }
  res.statusCode = 204;
  applyHeaders(res, privateHeaders({ "Set-Cookie": cookieHeader(signSession(account), { secure }) }));
  res.end();
}
