// Session gate for the private design catalog. Uses a throwaway local tree, never the real catalog.
import { createServer } from "node:http";
import { mkdtemp, mkdir, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, extname } from "node:path";
import { pathToFileURL } from "node:url";

const login = (await import(pathToFileURL(new URL("../site/api/catalog-login.mjs", import.meta.url).pathname))).default;
const references = (await import(pathToFileURL(new URL("../site/api/references.mjs", import.meta.url).pathname))).default;
const linksApi = (await import(pathToFileURL(new URL("../site/api/catalog-links.mjs", import.meta.url).pathname))).default;

const results = [];
function record(ok, name, detail) {
  results.push({ ok, name, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`);
}

async function makeCatalog() {
  const dir = await mkdtemp(join(tmpdir(), "kp-catalog-"));
  await mkdir(join(dir, "thumbs"));
  await mkdir(join(dir, "images"));
  await writeFile(join(dir, "index.html"), "<!doctype html><html><head><title>Catalog</title><style>.lb-top{grid-column:1/3}</style></head><body>grid</body></html>");
  await writeFile(join(dir, "catalog.json"), JSON.stringify({ items: [{ id: "RS-01" }] }));
  await writeFile(join(dir, "thumbs/rs-01-1.jpg"), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
  await writeFile(join(dir, "images/rs-01-1.webp"), Buffer.from("RIFF"));
  await writeFile(join(dir, "secret.txt"), "nope");
  return dir;
}

function start() {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    if (url.pathname === "/api/catalog-login") return login(req, res);
    if (url.pathname === "/api/catalog-links") return linksApi(req, res);
    if (url.pathname === "/lib" || url.pathname.startsWith("/lib/")) {
      req.url = "/api/references?path=blocked";
      return references(req, res);
    }
    if (url.pathname === "/api/references" || url.pathname === "/references" || url.pathname.startsWith("/references/")) {
      if (url.pathname.startsWith("/references/") && !url.searchParams.has("path")) {
        url.searchParams.set("path", url.pathname.slice("/references/".length));
        req.url = "/api/references?" + url.searchParams.toString();
      } else if (url.pathname === "/references") {
        req.url = "/api/references";
      }
      return references(req, res);
    }
    if (url.pathname === "/" || url.pathname === "/index.html") {
      const body = await readFile(new URL("../site/index.html", import.meta.url));
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(body);
    }
    const file = new URL("../site" + url.pathname, import.meta.url);
    try {
      const body = await readFile(file);
      const types = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html" };
      res.writeHead(200, { "content-type": types[extname(url.pathname)] || "application/octet-stream" });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

async function req(base, path, opts = {}) {
  const res = await fetch(base + path, { redirect: "manual", ...opts });
  const buf = Buffer.from(await res.arrayBuffer());
  return { res, buf, text: buf.toString("utf8") };
}

function cookiePair(header) {
  return String(header || "").split(";")[0];
}

function allCookies(res) {
  const raw = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [res.headers.get("set-cookie")];
  return raw.filter(Boolean).map(cookiePair).join("; ");
}

const catalogDir = await makeCatalog();
process.env.CATALOG_LOCAL_ROOT = catalogDir;
delete process.env.VERCEL;
delete process.env.CATALOG_USER;
delete process.env.CATALOG_PASSWORD;
delete process.env.CATALOG_OWNER_EMAIL;

const server = await start();
const base = `http://127.0.0.1:${server.address().port}`;
const ownerEmail = "nik@karpage.com";
const ownerKey = "local-test-only";

try {
  const home = await req(base, "/");
  record(home.res.status === 200 && home.text.includes("Kar Page Apps"), "public home stays open");
  record(!home.text.includes('href="/references"'), "home has no catalog link");
  record(home.text.includes("KP-A · SN 7C-04A"), "home footer has the serial mark");

  const gate = await req(base, "/refs-gate.js");
  record(gate.text.includes('type="email"') && gate.text.includes("EMAIL") && !gate.text.includes(">ID<"), "access panel asks for email and key");
  record(gate.text.includes('autocomplete="username"') && gate.text.includes('autocomplete="current-password"'), "login fields are password-manager friendly");
  record(gate.text.includes("<form") && gate.text.includes('type="password"'), "login uses a real password form");

  const closed = await req(base, "/references", { headers: { accept: "text/html" } });
  record(closed.res.status === 401 && closed.text.includes("AUTHENTICATION REQUIRED") && !closed.text.includes("Design Reference Catalog"), "catalog page fails without a session", String(closed.res.status));
  const data = await req(base, "/references/catalog.json");
  record(data.res.status === 401, "catalog data fails without a session", String(data.res.status));
  const img = await req(base, "/references/thumbs/rs-01-1.jpg");
  record(img.res.status === 401, "catalog image fails without a session", String(img.res.status));
  const lib = await req(base, "/lib/catalog-gate.mjs");
  record(lib.res.status === 401 && !lib.text.includes("CATALOG_PASSWORD"), "gate helper is not a public file", String(lib.res.status));

  const unset = await req(base, "/api/catalog-login", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.10" },
    body: JSON.stringify({ email: ownerEmail, password: "anything" }),
  });
  record(unset.res.status === 401, "login fails closed when the password is unset", String(unset.res.status));

  process.env.CATALOG_USER = "legacy-unused";
  process.env.CATALOG_PASSWORD = ownerKey;

  const badPass = await req(base, "/api/catalog-login", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.11" },
    body: JSON.stringify({ email: ownerEmail, password: "wrong" }),
  });
  record(badPass.res.status === 401 && !badPass.res.headers.get("set-cookie") && badPass.text === '{"ok":false}', "wrong key is rejected with a generic denial");

  const badEmail = await req(base, "/api/catalog-login", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.12" },
    body: JSON.stringify({ email: "nish@example.com", password: ownerKey }),
  });
  record(badEmail.res.status === 401 && badEmail.text === '{"ok":false}', "wrong email is rejected with the same generic denial");

  const noEmail = await req(base, "/api/catalog-login", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.13" },
    body: JSON.stringify({ password: ownerKey }),
  });
  record(noEmail.res.status === 401, "password alone is not enough");

  const good = await req(base, "/api/catalog-login", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.14" },
    body: JSON.stringify({ email: "  NIK@Karpage.com  ", password: ownerKey }),
  });
  const setCookie = good.res.headers.get("set-cookie") || "";
  const cookie = cookiePair(setCookie);
  record(good.res.status === 204 && cookie.startsWith("kp_refs="), "email and password set a session cookie", String(good.res.status));
  record(/HttpOnly/i.test(setCookie) && /SameSite=Lax/i.test(setCookie) && /Max-Age=2592000/.test(setCookie), "session cookie is HttpOnly, Lax, and about 30 days");

  const page = await req(base, "/references", { headers: { cookie } });
  record(page.res.status === 200 && page.text.includes("grid"), "catalog page loads with a session");
  record(page.text.includes('name="robots" content="noindex, nofollow"'), "catalog page is noindex");
  record(page.text.includes('<base href="/references/">'), "catalog page keeps relative image paths");
  record(page.text.includes('id="kp-catalog-lb"') && page.text.includes(".lb-top{grid-column:1/-1}"), "catalog page keeps the phone lightbox image stage full width");
  record(page.text.indexOf(".lb-top{grid-column:1/-1}") > page.text.indexOf(".lb-top{grid-column:1/3}"), "phone lightbox span overrides the catalog header rule");
  record((page.res.headers.get("cache-control") || "").includes("no-store"), "catalog page is not publicly cached");
  record(page.text.includes('id="kp-share"') && page.text.includes("CREATE LINK"), "owner catalog includes the share panel");

  const json = await req(base, "/references/catalog.json", { headers: { cookie } });
  record(json.res.status === 200 && json.text.includes("RS-01"), "catalog data loads with a session");

  const thumb = await req(base, "/references/thumbs/rs-01-1.jpg", { headers: { cookie } });
  record(thumb.res.status === 200 && thumb.buf[0] === 0xff, "catalog image loads with a session");

  const blocked = await req(base, "/references/secret.txt", { headers: { cookie } });
  record(blocked.res.status === 404, "non-catalog files stay blocked");

  const traversal = await req(base, "/api/references?path=../index.html", { headers: { cookie } });
  record(traversal.res.status === 404, "path traversal does not escape the catalog", String(traversal.res.status));
  const encoded = await req(base, "/api/references?path=..%2Findex.html", { headers: { cookie } });
  record(encoded.res.status === 404, "encoded path traversal does not escape the catalog", String(encoded.res.status));

  const lockIp = "203.0.113.50";
  for (let i = 0; i < 5; i += 1) {
    await req(base, "/api/catalog-login", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": lockIp },
      body: JSON.stringify({ email: ownerEmail, password: "wrong" }),
    });
  }
  const locked = await req(base, "/api/catalog-login", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": lockIp },
    body: JSON.stringify({ email: ownerEmail, password: ownerKey }),
  });
  record(locked.res.status === 401 && !locked.res.headers.get("set-cookie"), "five failed attempts lock the IP even with the right password");

  const otherIp = await req(base, "/api/catalog-login", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.51" },
    body: JSON.stringify({ email: ownerEmail, password: ownerKey }),
  });
  record(otherIp.res.status === 204, "rate limit is per IP");

  const created = await req(base, "/api/catalog-links", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ label: "Nish" }),
  });
  const createdBody = JSON.parse(created.text);
  const guestPath = new URL(createdBody.url).pathname;
  record(created.res.status === 200 && createdBody.link.label === "Nish" && guestPath.startsWith("/references/k/"), "owner can create a labeled guest link");
  record(!created.text.includes(createdBody.link.tokenHash || "tokenHash"), "create response does not store or return a raw token hash field for the client to reuse");

  const guest = await req(base, guestPath, { headers: { accept: "text/html" } });
  const guestCookie = allCookies(guest.res);
  record(guest.res.status === 200 && guest.text.includes(">grid<") && !guest.text.includes('id="kp-share"') && !guest.text.includes("CREATE LINK"), "guest link opens a read-only catalog");
  record(guestCookie.includes("kp_refs_g="), "guest open sets a guest cookie");
  record(guest.text.includes('name="robots" content="noindex, nofollow"'), "guest catalog stays noindex");

  const guestJson = await req(base, "/references/catalog.json", { headers: { cookie: guestCookie } });
  record(guestJson.res.status === 200 && guestJson.text.includes("RS-01"), "guest cookie can read catalog data");

  const listed = await req(base, "/api/catalog-links", { headers: { cookie } });
  const listedBody = JSON.parse(listed.text);
  const opened = listedBody.links.find((link) => link.label === "Nish");
  record(opened && opened.openCount === 1 && opened.lastOpenAt, "owner view logs the guest open");
  const ownerAfter = await req(base, "/references", { headers: { cookie } });
  record(/[A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d{2} [AP]M PT/.test(ownerAfter.text), "owner share panel shows short Los Angeles times");

  const guestShare = await req(base, "/api/catalog-links", {
    method: "POST",
    headers: { cookie: guestCookie, "content-type": "application/json" },
    body: JSON.stringify({ label: "Nope" }),
  });
  record(guestShare.res.status === 401, "guest cannot create share links");
  const guestList = await req(base, "/api/catalog-links", { headers: { cookie: guestCookie } });
  record(guestList.res.status === 401, "guest cannot list share links");

  const second = await req(base, "/api/catalog-links", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ label: "Second guest" }),
  });
  const secondPath = new URL(JSON.parse(second.text).url).pathname;

  const revoked = await req(base, "/api/catalog-links", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ revoke: createdBody.link.id }),
  });
  record(revoked.res.status === 200, "owner can revoke one link");

  const dead = await req(base, guestPath, { headers: { accept: "text/html" } });
  record(dead.res.status === 410 && dead.text.includes("This link is no longer active") && !dead.text.includes(">grid<"), "revoked link shows the inactive page");

  const deadCookie = await req(base, "/references", { headers: { cookie: guestCookie, accept: "text/html" } });
  record(deadCookie.res.status === 410 && deadCookie.text.includes("This link is no longer active") && !deadCookie.text.includes(">grid<"), "revoke kills a previously opened guest cookie on the next request");

  const still = await req(base, secondPath, { headers: { accept: "text/html" } });
  record(still.res.status === 200 && still.text.includes(">grid<"), "revoking one link leaves the others working");

  const bogus = await req(base, "/references/k/not-a-real-token-value-xx", { headers: { accept: "text/html" } });
  record(bogus.res.status === 410 && bogus.text.includes("This link is no longer active"), "unknown link shows the inactive page");
} finally {
  server.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`catalog-gate: ${results.length - failed.length} passed, ${failed.length} failed`);
if (failed.length) process.exit(1);
