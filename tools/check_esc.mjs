// Home Escape: one press clears the card, the chips and the power path, and returns to the top.
// A second press does nothing. An open overlay closes on its own and leaves the selection.
//   node tools/check_esc.mjs [baseUrl]
// Needs playwright (PW_PATH=/path/to/node_modules/playwright) and a Chrome (CHROME=/usr/bin/chromium).
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, normalize, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)(process.env.PW_PATH || "playwright");
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "site");
const SHOTS = process.env.ESC_SHOTS || join(dirname(fileURLToPath(import.meta.url)), "..", "..", "apps-shots", "esc-reset");
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".png": "image/png", ".webp": "image/webp", ".avif": "image/avif", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".mp4": "video/mp4", ".webm": "video/webm", ".ico": "image/x-icon" };
const bad = [];
const fail = (m) => { bad.push(m); console.error("FAIL", m); };
const idlePath = (p) => p && Array.isArray(p.p) && p.p.length === 0 && p.c === -1;

let base = process.argv[2], server;
if (!base) {
  server = createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p.endsWith("/")) p += "index.html"; else if (!extname(p)) p += ".html";
    const f = normalize(join(ROOT, p));
    if (!f.startsWith(ROOT)) { res.writeHead(403).end(); return; }
    try { res.writeHead(200, { "content-type": TYPES[extname(f)] || "application/octet-stream" }).end(await readFile(f)); } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}/`;
}

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--no-sandbox"] });
await mkdir(SHOTS, { recursive: true });

async function boot(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(base, { waitUntil: "networkidle" });
  await page.waitForSelector("svg.mb path.mb-feed");
  await page.evaluate(() => document.fonts.ready);
  return errors;
}

async function snap(page) {
  return page.evaluate(() => {
    const ae = document.activeElement;
    const body = !ae || ae === document.body || ae === document.documentElement;
    const k = document.querySelector("[data-kcur]");
    return {
      fx: document.querySelectorAll("#grid > li.fx").length,
      pw: document.querySelectorAll(".pad.pw").length,
      pfx: document.querySelectorAll(".pad.fx").length,
      pressed: [...document.querySelectorAll(".pad")].filter((b) => b.getAttribute("aria-pressed") === "true").length,
      resetHidden: !!document.querySelector(".reset")?.hidden,
      path: window.__kpPath || { p: [], c: -1 },
      body,
      ae: body ? "body" : (ae.tagName + "." + String(ae.className || "").slice(0, 40)),
      lb: document.documentElement.classList.contains("lb-on"),
      ov: !!document.querySelector(".ck:not([hidden]), .lb:not([hidden])"),
      fl: !!document.querySelector(".ck-world .fl, .fl"),
      y: window.scrollY,
      kcur: k ? (k.className || k.tagName) : "",
      fc: !!document.querySelector(".wrap.fc, .wrap.fp, .fc, .fp"),
    };
  });
}

function assertIdle(s, label) {
  if (s.fx) fail(`${label}: a card is still .fx`);
  if (s.pw) fail(`${label}: a chip is still .pw`);
  if (s.pfx) fail(`${label}: a chip is still .fx`);
  if (s.pressed) fail(`${label}: a chip is still aria-pressed`);
  if (!s.resetHidden) fail(`${label}: reset is still shown`);
  if (!idlePath(s.path)) fail(`${label}: path ${JSON.stringify(s.path)} is not idle`);
  if (!s.body) fail(`${label}: focus is on ${s.ae}`);
  if (s.lb || s.ov) fail(`${label}: an overlay is open`);
  if (s.y > 2) fail(`${label}: scrollY is ${s.y}`);
  if (s.fc) fail(`${label}: focused-card paint is still on`);
}

const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const errors = await boot(page);
await page.locator('#grid > li:has(a[href="/omaraptor"])').hover();
await page.evaluate(() => window.scrollTo(0, 120));
await page.waitForTimeout(600);
let s = await snap(page);
console.log("selected", JSON.stringify(s));
if (s.fx !== 1) fail(`selected: expected one .fx card, got ${s.fx}`);
if (!s.pw) fail("selected: no chip .pw");
if (idlePath(s.path) || s.path.c < 0) fail(`selected: path should lead to the card, got ${JSON.stringify(s.path)}`);
if (!(s.y > 80)) fail(`selected: expected to be scrolled down, scrollY ${s.y}`);
await page.screenshot({ path: join(SHOTS, "1920-selected.png") });

await page.keyboard.press("Escape");
await page.waitForFunction(() => window.scrollY < 2, null, { timeout: 4000 });
await page.waitForTimeout(80);
s = await snap(page);
console.log("esc-1", JSON.stringify(s));
assertIdle(s, "esc-1");
await page.screenshot({ path: join(SHOTS, "1920-esc-1.png") });

await page.evaluate(() => {
  window.__escCur = 0;
  window.__escPath = 0;
  document.addEventListener("kp:cur", () => { window.__escCur++; });
  document.addEventListener("kp:path", () => { window.__escPath++; });
});
await page.keyboard.press("Escape");
await page.waitForTimeout(80);
s = await snap(page);
const counts = await page.evaluate(() => ({ cur: window.__escCur, path: window.__escPath }));
console.log("esc-2", JSON.stringify(s), JSON.stringify(counts));
assertIdle(s, "esc-2");
if (counts.cur || counts.path) fail(`esc-2 re-dispatched cur=${counts.cur} path=${counts.path}`);
await page.screenshot({ path: join(SHOTS, "1920-esc-2.png") });

const before = s.kcur;
await page.keyboard.press("ArrowDown");
await page.waitForTimeout(80);
s = await snap(page);
console.log("arrow", JSON.stringify(s));
if (s.body) fail("ArrowDown left focus on body");
if (s.kcur === before) fail("ArrowDown did not move the roam cursor");

await page.keyboard.press("1");
await page.waitForTimeout(80);
s = await snap(page);
console.log("key1", JSON.stringify(s));
if (s.pressed < 1 || idlePath(s.path)) fail(`key 1 did not light a bus: ${JSON.stringify(s.path)} pressed=${s.pressed}`);

// World clock: selection stays while Esc peels the flip, then the dialog. The next Esc clears.
await page.evaluate(() => window.scrollTo(0, 240));
await page.locator('#grid > li:has(a[href="/omaraptor"])').hover();
await page.waitForTimeout(200);
const picked = await snap(page);
if (idlePath(picked.path) || !picked.fx) fail(`reselect failed ${JSON.stringify(picked.path)} fx=${picked.fx}`);
await page.evaluate(() => document.querySelector(".mast .clock").dispatchEvent(new MouseEvent("click", { bubbles: true })));
await page.waitForTimeout(200);
s = await snap(page);
console.log("clock-open", JSON.stringify(s));
if (!s.ov || !s.lb) fail("clock did not open");
if (!s.fx || idlePath(s.path)) fail("opening the clock cleared the card");
await page.screenshot({ path: join(SHOTS, "1920-clock-esc.png") });
await page.evaluate(() => {
  const cell = document.querySelector(".ck-world .ck-c");
  cell.classList.add("fl");
  cell.focus();
});
await page.keyboard.press("Escape");
await page.waitForTimeout(40);
s = await snap(page);
console.log("clock-flip-esc", JSON.stringify(s));
if (s.fl) fail("Escape did not close the flipped info face");
if (!s.ov || !s.lb) fail("Escape on a flipped face also closed the clock");
if (!s.fx || idlePath(s.path)) fail("Escape on a flipped face cleared the card");
await page.keyboard.press("Escape");
await page.waitForTimeout(80);
s = await snap(page);
console.log("clock-close", JSON.stringify(s));
if (s.ov || s.lb) fail("Escape did not close the clock");
if (!s.fx || idlePath(s.path)) fail("closing the clock cleared the card");
if (s.y < 80) fail("closing the clock jumped to the top");
await page.screenshot({ path: join(SHOTS, "1920-clock-esc-after.png") });
await page.keyboard.press("Escape");
await page.waitForFunction(() => window.scrollY < 2, null, { timeout: 4000 });
s = await snap(page);
console.log("after-clock-clear", JSON.stringify(s));
assertIdle(s, "esc after clock");

// Reduced motion scrolls to the top without the smooth animation.
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, reducedMotion: "reduce" });
const rp = await ctx.newPage();
await boot(rp);
await rp.evaluate(() => window.scrollTo(0, 500));
await rp.locator('#grid > li:has(a[href="/omaraptor"])').hover();
await rp.waitForTimeout(150);
await rp.keyboard.press("Escape");
await rp.waitForTimeout(60);
const ry = await rp.evaluate(() => window.scrollY);
console.log("reduced scrollY", ry);
if (ry > 2) fail(`reduced-motion Escape left scrollY at ${ry}`);
const rs = await snap(rp);
assertIdle(rs, "reduced");
await ctx.close();

// Other pages still leave for home.
const sub = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await sub.goto(base + "omaraptor", { waitUntil: "networkidle" });
await sub.keyboard.press("Escape");
await sub.waitForURL((u) => new URL(u).pathname === "/" || new URL(u).pathname.endsWith("/index.html"), { timeout: 4000 });
console.log("subpage", sub.url());

if (errors.length) fail("page errors: " + errors.join(" | "));
await browser.close();
server?.close();
if (bad.length) { console.error("FAIL\n" + bad.join("\n")); process.exit(1); }
console.log("esc ok", SHOTS);
