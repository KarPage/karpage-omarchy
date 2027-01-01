// Owner session and guest-link gate for the private Life Record. Uses a throwaway local tree.
import { createServer } from "node:http";
import { mkdtemp, mkdir, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, extname } from "node:path";
import { pathToFileURL } from "node:url";

const PATH = "a557240c7994399e";
const login = (await import(pathToFileURL(new URL("../site/api/lr-login.mjs", import.meta.url).pathname))).default;
const record = (await import(pathToFileURL(new URL("../site/api/life-record.mjs", import.meta.url).pathname))).default;
const catalogLogin = (await import(pathToFileURL(new URL("../site/api/catalog-login.mjs", import.meta.url).pathname))).default;

const results = [];
function recordResult(ok, name, detail) {
  results.push({ ok, name, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`);
}

const dummy = {
  title: "TEST RECORD",
  subtitle: "Fixture only.",
  profile: "Fixture profile.",
  chapters: Array.from({ length: 10 }, (_, i) => ({
    title: `Chapter ${i + 1}`,
    place: "Fixture · now",
    story: `Story ${i + 1}`,
    lesson: `Lesson ${i + 1}`,
    tags: "alpha · beta",
    status: `Status ${i + 1}`,
    livesOn: i === 4 ? "Fixture strip." : "",
  })),
  nowTitle: "Now: Fixture",
  nowStory: "Fixture now.",
};

async function makeStore() {
  const dir = await mkdtemp(join(tmpdir(), "kp-life-"));
  await mkdir(join(dir, "links"));
  await writeFile(join(dir, "record.json"), JSON.stringify(dummy));
  return dir;
}

function start() {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    if (url.pathname === "/api/lr-login") return login(req, res);
    if (url.pathname === "/api/catalog-login") return catalogLogin(req, res);
    if (url.pathname === "/api/life-record" || url.pathname === `/${PATH}` || url.pathname.startsWith(`/${PATH}/`)) {
      if (url.pathname.startsWith(`/${PATH}/`) && !url.searchParams.has("path")) {
        url.searchParams.set("path", url.pathname.slice(`/${PATH}/`.length));
        req.url = "/api/life-record?" + url.searchParams.toString();
      } else if (url.pathname === `/${PATH}`) {
        req.url = "/api/life-record";
      }
      return record(req, res);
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

const store = await makeStore();
process.env.LIFE_RECORD_LOCAL_ROOT = store;
delete process.env.VERCEL;
delete process.env.LIFE_RECORD_OWNER_USER;
delete process.env.LIFE_RECORD_OWNER_PASSWORD;
process.env.CATALOG_USER = "karpage";
process.env.CATALOG_PASSWORD = "catalog-shared";

const server = await start();
const base = `http://127.0.0.1:${server.address().port}`;

try {
  const home = await req(base, "/");
  recordResult(!home.text.includes(PATH) && !home.text.includes("Life Record"), "home does not advertise the record");
  const gate = await req(base, "/refs-gate.js");
  recordResult(gate.text.includes("/api/lr-login"), "hidden entrance can reach the owner login");

  const closed = await req(base, `/${PATH}`, { headers: { accept: "text/html" } });
  recordResult(closed.res.status === 401 && closed.text.includes("OWNER KEY") && !closed.text.includes("Fixture profile."), "record stays closed without a session", String(closed.res.status));
  recordResult((closed.res.headers.get("x-robots-tag") || "").includes("noarchive"), "closed page sends noarchive");
  recordResult(closed.text.includes('name="robots" content="noindex, nofollow, noarchive"'), "closed page is noindex");
  recordResult(!closed.text.includes("og:"), "closed page has no social preview");

  const unset = await req(base, "/api/lr-login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: "nik", key: "anything" }),
  });
  recordResult(unset.res.status === 401, "owner login fails closed when credentials are unset", String(unset.res.status));

  process.env.LIFE_RECORD_OWNER_USER = "nik";
  process.env.LIFE_RECORD_OWNER_PASSWORD = "owner-only";

  const catalog = await req(base, "/api/catalog-login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: "karpage", key: "catalog-shared" }),
  });
  const catalogCookie = (catalog.res.headers.get("set-cookie") || "").split(";")[0];
  const catalogOnRecord = await req(base, `/${PATH}`, { headers: { cookie: catalogCookie, accept: "text/html" } });
  recordResult(catalog.res.status === 204 && catalogOnRecord.res.status === 401 && !catalogOnRecord.text.includes("Fixture profile."), "catalog password alone cannot open the record");

  const catalogAsOwner = await req(base, "/api/lr-login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: "nik", key: "catalog-shared" }),
  });
  recordResult(catalogAsOwner.res.status === 401, "catalog password is refused by the owner login");

  const bad = await req(base, "/api/lr-login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: "nik", key: "wrong" }),
  });
  recordResult(bad.res.status === 401 && !bad.res.headers.get("set-cookie"), "wrong owner key is rejected");

  const good = await req(base, "/api/lr-login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: "nik", key: "owner-only" }),
  });
  const ownerCookie = (good.res.headers.get("set-cookie") || "").split(";")[0];
  recordResult(good.res.status === 200 && ownerCookie.startsWith("kp_lr="), "owner login sets a session cookie", String(good.res.status));

  const page = await req(base, `/${PATH}`, { headers: { cookie: ownerCookie, accept: "text/html" } });
  recordResult(page.res.status === 200 && page.text.includes("Fixture profile.") && page.text.includes("LR-01") && page.text.includes("CREATE LINK"), "owner view loads the record and link tools");
  recordResult(page.text.includes("user-select:none") && page.text.includes("@media print"), "record discourages copy and blanks print");
  recordResult((page.res.headers.get("cache-control") || "").includes("no-store"), "record is not publicly cached");
  recordResult(!page.text.includes("og:image"), "owner page has no social preview");

  const created = await req(base, `/${PATH}/links`, {
    method: "POST",
    headers: { cookie: ownerCookie, "content-type": "application/json" },
    body: JSON.stringify({ label: "Elon recruiter" }),
  });
  const createdBody = JSON.parse(created.text);
  const guestPath = new URL(createdBody.url).pathname;
  recordResult(created.res.status === 200 && createdBody.link.label === "Elon recruiter" && guestPath.startsWith(`/${PATH}/k/`), "owner can create a labeled guest link");

  const guest = await req(base, guestPath, { headers: { accept: "text/html", "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1", "x-vercel-ip-country": "US" } });
  const guestCookie = (guest.res.headers.get("set-cookie") || "").split(";")[0];
  recordResult(guest.res.status === 200 && guest.text.includes("Fixture profile.") && !guest.text.includes("CREATE LINK"), "guest link opens the record without owner tools");
  recordResult(guestCookie.startsWith("kp_lr_g="), "guest open sets a guest cookie");

  const listed = await req(base, `/${PATH}/links`, { headers: { cookie: ownerCookie } });
  const listedBody = JSON.parse(listed.text);
  const opened = listedBody.links.find((link) => link.label === "Elon recruiter");
  recordResult(opened && opened.openCount === 1 && opened.firstOpenAt && opened.lastBrowser === "Safari" && opened.lastDevice === "phone" && opened.lastCountry === "US", "owner view logs the first guest open");
  const ownerAfterOpen = await req(base, `/${PATH}`, { headers: { cookie: ownerCookie, accept: "text/html" } });
  recordResult(/[A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d{2} [AP]M PT/.test(ownerAfterOpen.text) && !ownerAfterOpen.text.includes(opened.createdAt), "owner table shows short Los Angeles times");

  const second = await req(base, `/${PATH}/links`, {
    method: "POST",
    headers: { cookie: ownerCookie, "content-type": "application/json" },
    body: JSON.stringify({ label: "Second guest" }),
  });
  const secondBody = JSON.parse(second.text);
  const secondPath = new URL(secondBody.url).pathname;

  const revoked = await req(base, `/${PATH}/links`, {
    method: "POST",
    headers: { cookie: ownerCookie, "content-type": "application/json" },
    body: JSON.stringify({ revoke: createdBody.link.id }),
  });
  recordResult(revoked.res.status === 200, "owner can revoke one link");

  const dead = await req(base, guestPath, { headers: { accept: "text/html" } });
  recordResult(dead.res.status === 410 && dead.text.includes("This link is no longer active") && !dead.text.includes("Fixture profile."), "revoked link shows the inactive page");

  const still = await req(base, secondPath, { headers: { accept: "text/html" } });
  recordResult(still.res.status === 200 && still.text.includes("Fixture profile."), "revoking one link leaves the others working");

  const bogus = await req(base, `/${PATH}/k/not-a-real-token-value-xx`, { headers: { accept: "text/html" } });
  recordResult(bogus.res.status === 410 && bogus.text.includes("This link is no longer active"), "invalid link shows the inactive page");

  const guestCreate = await req(base, `/${PATH}/links`, {
    method: "POST",
    headers: { cookie: guestCookie, "content-type": "application/json" },
    body: JSON.stringify({ label: "Nope" }),
  });
  recordResult(guestCreate.res.status === 401, "guest cookie cannot create links");
} finally {
  server.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`life-record: ${results.length - failed.length} passed, ${failed.length} failed`);
if (failed.length) process.exit(1);
