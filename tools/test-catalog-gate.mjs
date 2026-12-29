// Session gate for the private design catalog. Uses a throwaway local tree, never the real catalog.
import { createServer } from "node:http";
import { mkdtemp, mkdir, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, extname } from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = new URL("..", import.meta.url);
const login = (await import(pathToFileURL(new URL("../site/api/catalog-login.mjs", import.meta.url).pathname))).default;
const references = (await import(pathToFileURL(new URL("../site/api/references.mjs", import.meta.url).pathname))).default;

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

const catalogDir = await makeCatalog();
process.env.CATALOG_LOCAL_ROOT = catalogDir;
delete process.env.VERCEL;
delete process.env.CATALOG_USER;
delete process.env.CATALOG_PASSWORD;

const server = await start();
const base = `http://127.0.0.1:${server.address().port}`;

try {
  const home = await req(base, "/");
  record(home.res.status === 200 && home.text.includes("Kar Page Apps"), "public home stays open");
  record(!home.text.includes('href="/references"'), "home has no catalog link");
  record(home.text.includes("KP-A · SN 7C-04A"), "home footer has the serial mark");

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
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: "nik", key: "anything" }),
  });
  record(unset.res.status === 401, "login fails closed when credentials are unset", String(unset.res.status));

  process.env.CATALOG_USER = "karpage";
  process.env.CATALOG_PASSWORD = "local-test-only";

  const bad = await req(base, "/api/catalog-login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: "karpage", key: "wrong" }),
  });
  record(bad.res.status === 401 && !bad.res.headers.get("set-cookie"), "wrong key is rejected");

  const good = await req(base, "/api/catalog-login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: "karpage", key: "local-test-only" }),
  });
  const cookie = (good.res.headers.get("set-cookie") || "").split(";")[0];
  record(good.res.status === 204 && cookie.startsWith("kp_refs="), "shared login sets a session cookie", String(good.res.status));

  const page = await req(base, "/references", { headers: { cookie } });
  record(page.res.status === 200 && page.text.includes("grid"), "catalog page loads with a session");
  record(page.text.includes('name="robots" content="noindex, nofollow"'), "catalog page is noindex");
  record(page.text.includes('<base href="/references/">'), "catalog page keeps relative image paths");
  record(page.text.includes('id="kp-catalog-lb"') && page.text.includes(".lb-top{grid-column:1/-1}"), "catalog page keeps the phone lightbox image stage full width");
  record(page.text.indexOf(".lb-top{grid-column:1/-1}") > page.text.indexOf(".lb-top{grid-column:1/3}"), "phone lightbox span overrides the catalog header rule");
  record((page.res.headers.get("cache-control") || "").includes("no-store"), "catalog page is not publicly cached");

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

  const nish = await req(base, "/api/catalog-login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: "karpage", key: "local-test-only" }),
  });
  record(nish.res.status === 204, "the same shared login works for a second viewer");
} finally {
  server.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`catalog-gate: ${results.length - failed.length} passed, ${failed.length} failed`);
if (failed.length) process.exit(1);
