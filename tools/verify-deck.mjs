// Fast layout and route-skin check for /, /deck/, and /radio/.
//   node tools/verify-deck.mjs [baseUrl]
// Needs playwright (PW_PATH or PLAYWRIGHT_PATH=/path/to/node_modules/playwright). Optional CHROME=/path/to/chrome.
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, join, normalize, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "site");
const WIDTHS = [390, 768, 1280, 1440, 1920];
const HEIGHT = { 390: 844, 768: 1024, 1280: 800, 1440: 1000, 1920: 1080 };
const SKIN_KEY = "omakardeck.radio.skin.v1";
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
};

function loadChromium() {
  const req = createRequire(import.meta.url);
  const tried = [];
  for (const spec of [process.env.PW_PATH, process.env.PLAYWRIGHT_PATH, "playwright"].filter(Boolean)) {
    try { return req(spec).chromium; } catch (e) { tried.push(`${spec}: ${e.message}`); }
  }
  throw new Error("Playwright not found. Install playwright or set PW_PATH to node_modules/playwright.\n" + tried.join("\n"));
}

function chromePath() {
  for (const p of [process.env.CHROME, process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"]) {
    if (p && existsSync(p)) return p;
  }
  return undefined;
}

const results = [];
function record(ok, name, detail) {
  results.push({ ok, name, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`);
}

async function startServer() {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://x");
      let p = decodeURIComponent(url.pathname);
      if (p === "/api/bridge" || p === "/api/omayear") p = "/deck/bridge.json";
      if (p === "/api/rss") {
        res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ items: [], errors: [], at: Date.now() }));
        return;
      }
      if (p === "/api/markets") {
        res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ q: {}, s: {}, x: {}, at: Date.now() }));
        return;
      }
      if (p.endsWith("/")) p += "index.html";
      else if (!extname(p)) p += ".html";
      const f = normalize(join(ROOT, p));
      if (!f.startsWith(ROOT)) { res.writeHead(403).end(); return; }
      const body = await readFile(f);
      res.writeHead(200, { "content-type": TYPES[extname(f)] || "application/octet-stream" });
      res.end(body);
    } catch {
      if (!res.headersSent) { res.writeHead(404).end(); }
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { server, base: `http://127.0.0.1:${server.address().port}` };
}

async function openPage(browser, base, path, width, init) {
  const context = await browser.newContext({ viewport: { width, height: HEIGHT[width] } });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    page.on("pageerror", (e) => errors.push(String(e)));
    if (init) await page.addInitScript(init);
    await page.goto(base + path, { waitUntil: "domcontentloaded", timeout: 30000 });
    if (path === "/") {
      await page.waitForSelector("#grid > li", { timeout: 10000 });
      await page.waitForSelector("svg.mb", { timeout: 10000 }).catch(() => {});
      await page.waitForTimeout(700);
    } else if (path.startsWith("/deck")) {
      await page.waitForSelector(".w-radio", { timeout: 15000 });
      await page.waitForTimeout(800);
    } else {
      await page.waitForSelector(".w-radio .hw-chassis", { timeout: 15000 });
      await page.waitForTimeout(800);
    }
    return { context, page, errors };
  } catch (e) {
    await context.close();
    throw e;
  }
}

async function checkHome(page, width) {
  const report = await page.evaluate(() => {
    const insideX = (inner, outer, pad = 1) => inner.left >= outer.left - pad && inner.right <= outer.right + pad;
    const box = (el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
    };
    const shown = (el) => {
      const s = getComputedStyle(el);
      if (s.display === "none" || s.visibility === "hidden") return false;
      const r = el.getBoundingClientRect();
      return r.width >= 1 && r.height >= 1;
    };
    const spills = [];
    for (const li of document.querySelectorAll("#grid > li")) {
      const tile = li.querySelector("a, .tile") || li;
      if (!shown(tile)) continue;
      const tb = box(tile);
      for (const el of tile.querySelectorAll(".tile-bar, .tile-path, .badge, .num, .mark, .tile-body, .tile-body h2, .tile-body p, .tile-meta, .go")) {
        if (!shown(el)) continue;
        const r = box(el);
        if (!insideX(r, tb)) spills.push(`tile ${tile.getAttribute("href") || "?"} ${(el.className || el.tagName).toString().slice(0, 24)} overflows`);
      }
    }
    const panel = document.querySelector("#home-screen");
    if (panel && shown(panel)) {
      const pb = box(panel);
      for (const el of panel.querySelectorAll(".hs-head, .hs-ref, h2, .hs-sub, .hs-grid li, .hs-sig, .hs-sig-h, .hs-sig-route, .hs-sig-st")) {
        if (!shown(el)) continue;
        if (!insideX(box(el), pb)) spills.push(`U2 ${(el.className || el.tagName).toString().slice(0, 24)} overflows`);
      }
    }
    const rec = window.__kpSb2;
    const label = [...document.querySelectorAll("svg.mb text.mb-silk")].find((t) => /SB2/.test(t.textContent || ""));
    const canvas = document.getElementById("sb2-greeble");
    let sb2 = { present: false };
    if (rec && rec.w >= 140 && rec.h >= 120) {
      const outer = { left: rec.x - scrollX, right: rec.x + rec.w - scrollX, top: rec.y - scrollY, bottom: rec.y + rec.h - scrollY };
      sb2 = { present: true, label: label ? label.textContent : "", canvas: canvas ? getComputedStyle(canvas).display : "missing" };
      if (!label) spills.push("SB2 · STORAGE label missing");
      else if (!insideX(box(label), outer, 2)) spills.push("SB2 · STORAGE label overflows bay");
      if (canvas && getComputedStyle(canvas).display !== "none") {
        const cb = box(canvas);
        if (cb.left < outer.left - 2 || cb.right > outer.right + 2) spills.push("SB2 canvas overflows bay");
      } else spills.push("SB2 canvas is not live");
    }
    return { spills, sb2, tiles: document.querySelectorAll("#grid > li").length };
  });
  if (report.tiles !== 10) record(false, `home tiles / ${width}`, `expected 10 tiles, got ${report.tiles}`);
  else record(true, `home tiles / ${width}`);
  if (width >= 1280 && !report.sb2.present) record(false, `home SB2 / ${width}`, "SB2 · STORAGE bay missing");
  else if (report.sb2.present && report.sb2.label !== "SB2 · STORAGE") record(false, `home SB2 / ${width}`, `label is ${JSON.stringify(report.sb2.label)}`);
  else record(true, `home SB2 / ${width}`, report.sb2.present ? "SB2 · STORAGE" : "bay not drawn at this width");
  if (report.spills.length) record(false, `home layout / ${width}`, report.spills.slice(0, 6).join("; "));
  else record(true, `home layout / ${width}`);
}

async function deckSkinState(page) {
  return page.evaluate(() => {
    const shown = (el) => {
      if (!el) return false;
      const s = getComputedStyle(el);
      if (s.display === "none" || s.visibility === "hidden" || el.hidden) return false;
      const r = el.getBoundingClientRect();
      return r.width >= 1 && r.height >= 1;
    };
    const skin = document.querySelector(".w-radio .rd-skin");
    const labels = skin ? [...skin.querySelectorAll("button")].map((b) => b.textContent.trim()) : [];
    return {
      skin: document.documentElement.dataset.radioSkin || "",
      switcherVisible: shown(skin),
      labels,
      rack: shown(document.querySelector(".w-radio .hf")),
      hardware: shown(document.querySelector(".w-radio .hw")),
      chassis: document.querySelector(".hw-chassis")?.getAttribute("src") || "",
    };
  });
}

async function checkDeckDesktop(page, width, tag) {
  const s = await deckSkinState(page);
  const name = `deck desktop RACK ${tag} /deck/ ${width}`;
  if (s.switcherVisible) record(false, name, "RACK | UNIT-07 | UNIT-08 | UNIT-09 switcher is visible");
  else if (!s.rack) record(false, name, "RACK tuner is not visible");
  else if (s.skin && s.skin !== "rack") record(false, name, `skin is ${s.skin}`);
  else if (s.hardware) record(false, name, "hardware chassis is visible");
  else record(true, name);
}

async function checkDeckMobile(page) {
  const s = await deckSkinState(page);
  const name = "deck mobile switcher /deck/ 390";
  const want = ["RACK", "UNIT-07", "UNIT-08", "UNIT-09"];
  if (!s.switcherVisible) { record(false, name, "switcher missing"); return; }
  if (want.some((x, i) => s.labels[i] !== x) || s.labels.length !== 4) { record(false, name, `labels ${s.labels.join(" | ")}`); return; }
  await page.locator(".w-radio").scrollIntoViewIfNeeded();
  await page.locator('.rd-skin button[data-skin="unit-07"]').click();
  await page.waitForTimeout(400);
  const after = await deckSkinState(page);
  if (after.skin !== "unit-07" || !after.hardware) { record(false, name, "UNIT-07 click did not mount hardware"); return; }
  await page.locator('.rd-skin button[data-skin="unit-08"]').click();
  await page.waitForTimeout(400);
  const u8 = await deckSkinState(page);
  if (u8.skin !== "unit-08" || !u8.hardware) { record(false, name, "UNIT-08 click did not mount hardware"); return; }
  await page.locator('.rd-skin button[data-skin="unit-09"]').click();
  await page.waitForTimeout(400);
  const u9 = await deckSkinState(page);
  if (u9.skin !== "unit-09" || !u9.hardware) { record(false, name, "UNIT-09 click did not mount hardware"); return; }
  await page.locator('.rd-skin button[data-skin="rack"]').click();
  await page.waitForTimeout(400);
  const rack = await deckSkinState(page);
  if (rack.skin !== "rack" || !rack.rack) { record(false, name, "RACK click did not restore the tuner"); return; }
  record(true, name);
}

async function checkRadio(page, width) {
  const s = await deckSkinState(page);
  const name = `radio UNIT-07 /radio/ ${width}`;
  const bg = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  if (s.rack) record(false, name, "RACK tuner is present");
  else if (s.labels.includes("RACK")) record(false, name, "RACK is listed on /radio");
  else if (s.skin !== "unit-07") record(false, name, `skin is ${s.skin || "(none)"}`);
  else if (!s.hardware || !/unit-07/.test(s.chassis)) record(false, name, "UNIT-07 chassis is not visible");
  else if (width === 390 && bg !== "rgb(0, 0, 0)") record(false, name, `background is ${bg}`);
  else record(true, name);
}

const chromium = loadChromium();
let base = process.argv[2], server;
if (!base) {
  ({ server, base } = await startServer());
} else {
  base = base.replace(/\/$/, "");
}

const browser = await chromium.launch({ executablePath: chromePath(), args: ["--no-sandbox"] });
try {
  for (const width of WIDTHS) {
    for (const path of ["/", "/deck/", "/radio/"]) {
      let context;
      try {
        const opened = await openPage(browser, base, path, width);
        context = opened.context;
        const { page, errors } = opened;
        if (errors.length) record(false, `console ${path} ${width}`, errors.slice(0, 4).join(" | "));
        else record(true, `console ${path} ${width}`);
        if (path === "/") await checkHome(page, width);
        if (path === "/deck/" && width >= 1280) await checkDeckDesktop(page, width, "default");
        if (path === "/deck/" && width === 390) await checkDeckMobile(page);
        if (path === "/radio/" && width === 390) await checkRadio(page, width);
      } catch (e) {
        record(false, `load ${path} ${width}`, e.message.split("\n")[0]);
      } finally {
        await context?.close();
      }
    }
    if (width >= 1280) {
      for (const saved of ["unit-07", "unit-08", "unit-09"]) {
        let context;
        try {
          const opened = await openPage(browser, base, "/deck/", width, `localStorage.setItem(${JSON.stringify(SKIN_KEY)}, ${JSON.stringify(saved)})`);
          context = opened.context;
          const { page, errors } = opened;
          if (errors.length) record(false, `console /deck/ ${width} saved ${saved}`, errors.slice(0, 4).join(" | "));
          else record(true, `console /deck/ ${width} saved ${saved}`);
          await checkDeckDesktop(page, width, `saved ${saved}`);
        } catch (e) {
          record(false, `load /deck/ ${width} saved ${saved}`, e.message.split("\n")[0]);
        } finally {
          await context?.close();
        }
      }
    }
  }
} finally {
  await browser.close();
  server?.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`verify-deck: ${results.length - failed.length} passed, ${failed.length} failed`);
if (failed.length) process.exit(1);
