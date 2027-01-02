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
      if (p === "/api/labs-activity") {
        res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ pushes7d: 64, latestAt: 0, days: Array(84).fill(0), from: "2026-10-12", pushes12w: 0, source: "commits" }));
        return;
      }
      if (p === "/api/markets") {
        res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ q: {}, s: {}, x: {}, at: Date.now() }));
        return;
      }
      if (p === "/api/github-push") {
        res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ t: 0, at: Date.now() }));
        return;
      }
      if (p === "/stack" || p === "/stack/") p = "/stack/index.html";
      else if (p.endsWith("/")) p += "index.html";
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
    page.on("console", (m) => {
      if (m.type() !== "error") return;
      const where = m.location()?.url || "";
      if (where.includes("api.open-meteo.com") && /\b429\b/.test(m.text())) return;
      errors.push(m.text());
    });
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
  if (report.tiles !== 12) record(false, `home tiles / ${width}`, `expected 12 tiles, got ${report.tiles}`);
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

async function skinMenuState(page) {
  return page.evaluate(() => {
    const shown = (el) => {
      if (!el) return false;
      const s = getComputedStyle(el);
      if (s.display === "none" || s.visibility === "hidden" || el.hidden) return false;
      const r = el.getBoundingClientRect();
      return r.width >= 1 && r.height >= 1;
    };
    const btn = document.querySelector(".w-radio .rd-skin-btn");
    const menu = document.querySelector(".w-radio .rd-skin-menu");
    const ph = document.querySelector(".w-radio .ph");
    const opts = menu ? [...menu.querySelectorAll('[role="option"]')].map((li) => ({
      id: li.dataset.skin || "",
      name: li.querySelector("b")?.textContent.trim() || "",
      sub: li.querySelector("small")?.textContent.trim() || "",
      selected: li.getAttribute("aria-selected") === "true",
    })) : [];
    const br = btn ? btn.getBoundingClientRect() : null;
    const pr = ph ? ph.getBoundingClientRect() : null;
    const mr = menu && !menu.hidden ? menu.getBoundingClientRect() : null;
    const vw = document.documentElement.clientWidth;
    const pillCount = document.querySelectorAll(".w-radio .rd-skin button[data-skin]").length;
    const overflow = br && pr ? (br.left < pr.left - 0.5 || br.right > pr.right + 0.5 || br.top < pr.top - 0.5 || br.bottom > pr.bottom + 0.5) : true;
    const menuOverflow = mr ? (mr.left < -0.5 || mr.right > vw + 0.5) : false;
    return {
      trigger: document.querySelector(".w-radio .rd-skin-name")?.textContent.trim() || "",
      current: btn?.dataset.current || "",
      expanded: btn?.getAttribute("aria-expanded") === "true",
      haspopup: btn?.getAttribute("aria-haspopup") || "",
      listbox: menu?.getAttribute("role") || "",
      menuOpen: shown(menu),
      opts,
      pillCount,
      overflow,
      menuOverflow,
      scrollable: getComputedStyle(document.documentElement).overflowY !== "hidden" && getComputedStyle(document.body).overflowY !== "hidden",
      skin: document.documentElement.dataset.radioSkin || "",
      top: document.querySelector(".w-radio")?.getBoundingClientRect().top ?? 0,
      y: scrollY,
    };
  });
}

async function unit07SkinMenuState(page) {
  return page.evaluate(() => {
    const pick = document.querySelector(".hw-pick");
    const style = pick ? getComputedStyle(pick) : null;
    const box = pick?.getBoundingClientRect();
    const open = !!(pick && !pick.hidden && style.display !== "none" && style.visibility !== "hidden" && box && box.height >= 1);
    return {
      skin: document.documentElement.dataset.radioSkin || "",
      off: document.querySelector(".hw")?.dataset.off || "",
      open,
      title: document.querySelector(".hw-pick-title")?.textContent.trim() || "",
      rows: open ? [...pick.querySelectorAll("li[data-skin]")].map((li) => li.dataset.skin || "") : [],
      label: document.querySelector('.hw-btn[data-ctrl="skin"]')?.getAttribute("aria-label") || "",
      stop: document.querySelectorAll('.hw-btn[data-ctrl="stop"]').length,
      chassis: document.querySelector(".hw-chassis")?.getAttribute("src") || "",
      y: scrollY,
      top: document.querySelector(".w-radio")?.getBoundingClientRect().top ?? 0,
    };
  });
}

async function tapUnit07Skin(page) {
  await page.locator('.hw-btn[data-ctrl="skin"]').evaluate((el) => el.click());
  await page.waitForTimeout(280);
}

async function pickUnit07Skin(page, id) {
  await page.locator(`.hw-pick li[data-skin="${id}"]`).evaluate((el) => el.click());
  await page.waitForTimeout(500);
}

async function checkDeckMobile(page) {
  const s = await deckSkinState(page);
  const name = "deck mobile switcher /deck/ 390";
  const want = [
    ["rack", "RACK", "DECK MODULE"],
    ["unit-07", "UNIT-07", "OLIVE FIELD"],
    ["unit-08", "UNIT-08", "TITANIUM HI-FI"],
    ["unit-09", "UNIT-09", "NAVAL'S 1943 WILLYS"],
  ];
  if (!s.switcherVisible) { record(false, name, "switcher missing"); return; }
  let menu = await skinMenuState(page);
  if (menu.pillCount) { record(false, name, "pill row is still in the header"); return; }
  if (!menu.trigger || menu.overflow) { record(false, name, `closed trigger ${JSON.stringify(menu.trigger)} overflow=${menu.overflow}`); return; }
  if (menu.haspopup !== "listbox" || menu.listbox !== "listbox") { record(false, name, "listbox ARIA missing"); return; }
  if (!menu.scrollable) { record(false, name, "page scroll is locked"); return; }
  await page.locator(".w-radio .rd-skin-btn").scrollIntoViewIfNeeded();
  const anchor = await skinMenuState(page);
  await page.locator(".w-radio .rd-skin-btn").evaluate((el) => el.click());
  await page.waitForTimeout(80);
  menu = await skinMenuState(page);
  if (!menu.expanded || !menu.menuOpen) { record(false, name, "dropdown did not open"); return; }
  if (menu.menuOverflow) { record(false, name, "open menu overflows the viewport"); return; }
  if (menu.opts.length !== want.length || want.some(([id, label, sub], i) => menu.opts[i]?.id !== id || menu.opts[i]?.name !== label || menu.opts[i]?.sub !== sub)) {
    record(false, name, `options ${menu.opts.map((o) => o.name + ":" + o.sub).join(" | ")}`);
    return;
  }
  if (!menu.opts.some((o) => o.selected && o.id === "rack")) { record(false, name, "RACK is not marked active"); return; }
  if (Math.abs(menu.top - anchor.top) > 2 || Math.abs(menu.y - anchor.y) > 2) { record(false, name, `opening the menu jumped the page (${Math.round(menu.top - anchor.top)}px)`); return; }
  await page.keyboard.press("Escape");
  await page.waitForTimeout(40);
  menu = await skinMenuState(page);
  if (menu.expanded || menu.menuOpen) { record(false, name, "Escape did not close the menu"); return; }
  await page.locator(".w-radio .rd-skin-btn").click();
  await page.waitForTimeout(40);
  await page.evaluate(() => {
    document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, clientX: 1, clientY: 1 }));
  });
  await page.waitForTimeout(40);
  menu = await skinMenuState(page);
  if (menu.expanded || menu.menuOpen) { record(false, name, "tap outside did not close the menu"); return; }
  const pick = async (id) => {
    await page.locator(".w-radio .rd-skin-btn").scrollIntoViewIfNeeded();
    const before = await skinMenuState(page);
    await page.locator(".w-radio .rd-skin-btn").evaluate((el) => el.click());
    await page.locator(`.w-radio .rd-skin-menu [data-skin="${id}"]`).evaluate((el) => el.click());
    await page.waitForTimeout(500);
    const after = await skinMenuState(page);
    return { before, after };
  };
  for (const id of ["unit-07", "unit-08", "unit-09", "rack"]) {
    const { before, after } = await pick(id);
    const state = await deckSkinState(page);
    const mounted = id === "rack" ? state.rack && state.skin === "rack" && !state.hardware : state.hardware && state.skin === id;
    const label = id === "rack" ? "RACK" : id.toUpperCase();
    if (!mounted || after.current !== id || after.trigger !== label) {
      record(false, name, `${id} did not stick (trigger ${after.trigger}, current ${after.current}, skin ${state.skin}, rack ${state.rack}, hw ${state.hardware})`);
      return;
    }
    if (Math.abs(after.top - before.top) > 2) { record(false, name, `${id} moved the panel ${Math.round(after.top - before.top)}px`); return; }
    if (after.expanded) { record(false, name, `${id} left the menu open`); return; }
    if (after.overflow) { record(false, name, `${id} trigger overflows the header`); return; }
  }
  const rack = await deckSkinState(page);
  if (rack.skin !== "rack" || !rack.rack) { record(false, name, "RACK did not restore the tuner"); return; }
  await page.locator(".w-radio .rd-skin-btn").evaluate((el) => el.click());
  await page.locator('.w-radio .rd-skin-menu [data-skin="unit-07"]').evaluate((el) => el.click());
  await page.waitForTimeout(500);
  const unit = await deckSkinState(page);
  if (unit.skin !== "unit-07" || !unit.hardware) { record(false, name, "UNIT-07 did not mount for the SKIN key check"); return; }
  const beforeSkin = await unit07SkinMenuState(page);
  if (beforeSkin.stop) { record(false, name, "UNIT-07 still has a STOP control"); return; }
  if (!beforeSkin.label) { record(false, name, "UNIT-07 SKIN key is missing"); return; }
  if (beforeSkin.label !== "Choose a skin") { record(false, name, `UNIT-07 SKIN aria-label is ${JSON.stringify(beforeSkin.label)}`); return; }
  if (beforeSkin.off !== "0") { record(false, name, `expected UNIT-07 ON on mobile /deck, data-off=${beforeSkin.off}`); return; }
  await tapUnit07Skin(page);
  let skinList = await unit07SkinMenuState(page);
  if (!skinList.open || skinList.title !== "Skin" || skinList.skin !== "unit-07") { record(false, name, `UNIT-07 SKIN did not open the skin list while ON (${JSON.stringify(skinList)})`); return; }
  if (!["rack", "unit-07", "unit-08", "unit-09"].every((id) => skinList.rows.includes(id))) { record(false, name, `ON skin list is ${skinList.rows.join(",")}`); return; }
  if (Math.abs(skinList.top - beforeSkin.top) > 2) { record(false, name, `UNIT-07 SKIN moved the panel ${Math.round(skinList.top - beforeSkin.top)}px`); return; }
  await pickUnit07Skin(page, "unit-08");
  skinList = await unit07SkinMenuState(page);
  const pickedOn = await deckSkinState(page);
  if (pickedOn.skin !== "unit-08" || !pickedOn.hardware || skinList.open) { record(false, name, `picking UNIT-08 from the ON list failed (skin ${pickedOn.skin}, open ${skinList.open})`); return; }
  await page.locator(".w-radio .rd-skin-btn").evaluate((el) => el.click());
  await page.locator('.w-radio .rd-skin-menu [data-skin="unit-07"]').evaluate((el) => el.click());
  await page.waitForTimeout(500);
  await page.locator('.hw-sw[data-ctrl="power"]').evaluate((el) => el.click());
  await page.waitForTimeout(400);
  const beforeOff = await unit07SkinMenuState(page);
  if (beforeOff.skin !== "unit-07" || beforeOff.off !== "1") { record(false, name, `UNIT-07 did not power OFF for the SKIN check (${JSON.stringify(beforeOff)})`); return; }
  await tapUnit07Skin(page);
  skinList = await unit07SkinMenuState(page);
  if (!skinList.open || skinList.title !== "Skin" || skinList.skin !== "unit-07" || skinList.off !== "1") { record(false, name, `UNIT-07 SKIN did not open the skin list while OFF (${JSON.stringify(skinList)})`); return; }
  await pickUnit07Skin(page, "unit-09");
  skinList = await unit07SkinMenuState(page);
  const pickedOff = await deckSkinState(page);
  if (pickedOff.skin !== "unit-09" || !pickedOff.hardware || skinList.open) { record(false, name, `picking UNIT-09 from the OFF list failed (skin ${pickedOff.skin}, open ${skinList.open})`); return; }
  if (Math.abs(skinList.top - beforeOff.top) > 2) { record(false, name, `OFF skin pick moved the panel ${Math.round(skinList.top - beforeOff.top)}px`); return; }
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

async function checkRadioSkinPick(page) {
  const name = "radio UNIT-07 SKIN list /radio/ 390";
  let menu = await unit07SkinMenuState(page);
  if (menu.stop) { record(false, name, "UNIT-07 still has a STOP control"); return; }
  if (!menu.label) { record(false, name, "UNIT-07 SKIN key is missing"); return; }
  if (menu.label !== "Choose a skin") { record(false, name, `UNIT-07 SKIN aria-label is ${JSON.stringify(menu.label)}`); return; }
  if (menu.off !== "1" || menu.skin !== "unit-07") { record(false, name, `expected UNIT-07 OFF before the SKIN tap (${JSON.stringify(menu)})`); return; }
  const y0 = menu.y;
  await tapUnit07Skin(page);
  menu = await unit07SkinMenuState(page);
  if (!menu.open || menu.title !== "Skin" || menu.skin !== "unit-07" || menu.off !== "1") {
    record(false, name, `SKIN did not open the skin list while OFF (${JSON.stringify(menu)})`);
    return;
  }
  if (menu.rows.join(",") !== "unit-07,unit-08,unit-09") { record(false, name, `OFF skin list is ${menu.rows.join(",")}`); return; }
  if (Math.abs(menu.y - y0) > 2) { record(false, name, `SKIN tap jumped scroll ${Math.round(menu.y - y0)}px`); return; }
  await tapUnit07Skin(page);
  menu = await unit07SkinMenuState(page);
  if (menu.open || menu.skin !== "unit-07") { record(false, name, "second SKIN tap did not close the OFF skin list"); return; }
  await tapUnit07Skin(page);
  await pickUnit07Skin(page, "unit-08");
  menu = await unit07SkinMenuState(page);
  if (menu.skin !== "unit-08" || !/unit-08/.test(menu.chassis) || menu.open || menu.off !== "1") {
    record(false, name, `picking UNIT-08 from the OFF list failed (${JSON.stringify(menu)})`);
    return;
  }
  await page.evaluate((key) => localStorage.setItem(key, "unit-07"), SKIN_KEY);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector(".w-radio .hw-chassis", { timeout: 15000 });
  await page.waitForTimeout(800);
  await page.locator('.hw-sw[data-ctrl="power"]').evaluate((el) => el.click());
  await page.waitForTimeout(2800);
  menu = await unit07SkinMenuState(page);
  if (menu.skin !== "unit-07" || menu.off !== "0") { record(false, name, `UNIT-07 did not power ON (${JSON.stringify(menu)})`); return; }
  await tapUnit07Skin(page);
  menu = await unit07SkinMenuState(page);
  if (!menu.open || menu.title !== "Skin" || menu.skin !== "unit-07" || menu.off !== "0") {
    record(false, name, `SKIN did not open the skin list while ON (${JSON.stringify(menu)})`);
    return;
  }
  if (menu.rows.join(",") !== "unit-07,unit-08,unit-09") { record(false, name, `ON skin list is ${menu.rows.join(",")}`); return; }
  await pickUnit07Skin(page, "unit-09");
  menu = await unit07SkinMenuState(page);
  if (menu.skin !== "unit-09" || !/unit-09/.test(menu.chassis) || menu.open || menu.off !== "0") {
    record(false, name, `picking UNIT-09 from the ON list failed (${JSON.stringify(menu)})`);
    return;
  }
  record(true, name);
}

async function waitRadioSkin(page, id, timeout = 4000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const skin = await page.evaluate(() => document.documentElement.dataset.radioSkin || "");
    if (skin === id) return Date.now() - t0;
    await page.waitForTimeout(40);
  }
  return -1;
}

async function checkRadioUnit09SkinPick(page) {
  const name = "radio UNIT-09 SKIN list /radio/ 390";
  const errors = [];
  const onError = (e) => errors.push(String(e.message || e));
  page.on("pageerror", onError);
  try {
    await reloadRadio(page, "unit-09");
    let menu = await unit07SkinMenuState(page);
    if (menu.skin !== "unit-09" || menu.off !== "1") { record(false, name, `expected UNIT-09 OFF (${JSON.stringify(menu)})`); return; }
    const openSkin = async () => {
      const t0 = Date.now();
      await page.locator('.hw-btn[data-ctrl="skin"]').click({ timeout: 4000 });
      await page.waitForTimeout(240);
      return Date.now() - t0;
    };
    let openMs = await openSkin();
    menu = await unit07SkinMenuState(page);
    if (!menu.open || menu.title !== "Skin" || menu.skin !== "unit-09" || menu.off !== "1") {
      record(false, name, `SKIN did not open the OFF list (${JSON.stringify(menu)})`);
      return;
    }
    if (menu.rows.join(",") !== "unit-07,unit-08,unit-09") { record(false, name, `OFF skin list is ${menu.rows.join(",")}`); return; }
    if (openMs > 1500) { record(false, name, `SKIN open took ${openMs}ms`); return; }
    await page.locator(".hw-pick-back").click({ timeout: 4000 });
    await page.waitForTimeout(280);
    menu = await unit07SkinMenuState(page);
    if (menu.open || menu.skin !== "unit-09") { record(false, name, `BACK did not close the OFF list (${JSON.stringify(menu)})`); return; }
    await openSkin();
    await page.locator(".hw-pick-x").click({ timeout: 4000 });
    await page.waitForTimeout(280);
    menu = await unit07SkinMenuState(page);
    if (menu.open || menu.skin !== "unit-09") { record(false, name, `X did not close the OFF list (${JSON.stringify(menu)})`); return; }
    const cycle = ["unit-07", "unit-08", "unit-09", "unit-07", "unit-09"];
    for (const id of cycle) {
      await openSkin();
      menu = await unit07SkinMenuState(page);
      if (!menu.open) { record(false, name, `SKIN did not reopen before picking ${id}`); return; }
      const t0 = Date.now();
      await page.locator(`.hw-pick li[data-skin="${id}"]`).click({ timeout: 4000 });
      const switched = await waitRadioSkin(page, id);
      const ms = Date.now() - t0;
      menu = await unit07SkinMenuState(page);
      if (switched < 0 || menu.skin !== id || menu.open || !new RegExp(id).test(menu.chassis)) {
        record(false, name, `picking ${id} failed in ${ms}ms (${JSON.stringify(menu)})`);
        return;
      }
      if (ms > 2000) { record(false, name, `picking ${id} took ${ms}ms`); return; }
    }
    await powerOnHardware(page);
    menu = await unit07SkinMenuState(page);
    if (menu.skin !== "unit-09" || menu.off !== "0") { record(false, name, `UNIT-09 did not power ON (${JSON.stringify(menu)})`); return; }
    await openSkin();
    const tOn = Date.now();
    await page.locator('.hw-pick li[data-skin="unit-08"]').click({ timeout: 4000 });
    const onSwitch = await waitRadioSkin(page, "unit-08");
    menu = await unit07SkinMenuState(page);
    if (onSwitch < 0 || menu.skin !== "unit-08" || menu.open) {
      record(false, name, `ON pick UNIT-08 failed in ${Date.now() - tOn}ms (${JSON.stringify(menu)})`);
      return;
    }
    if (errors.length) { record(false, name, errors.slice(0, 3).join(" | ")); return; }
    record(true, name);
  } finally {
    page.off("pageerror", onError);
  }
}

async function unit08PanelState(page) {
  return page.evaluate(() => {
    const pick = document.querySelector(".hw-pick");
    const style = pick ? getComputedStyle(pick) : null;
    const box = pick?.getBoundingClientRect();
    const open = !!(pick && !pick.hidden && style.display !== "none" && style.visibility !== "hidden" && box && box.height >= 1);
    const screen = document.querySelector(".hw-screen")?.getBoundingClientRect();
    const clock = document.querySelector(".hw-clk-hm")?.getBoundingClientRect();
    const soft = [...document.querySelectorAll(".hw-softk")].map((el) => ({
      id: el.dataset.soft || "",
      label: (el.querySelector(".sk-f")?.textContent || el.textContent || "").trim(),
      on: el.classList.contains("on"),
    }));
    const modeSoft = document.querySelector('.hw-softk[data-soft="mode"]')?.getBoundingClientRect();
    return {
      skin: document.documentElement.dataset.radioSkin || "",
      off: document.querySelector(".hw")?.dataset.off || "",
      src: document.querySelector(".hw")?.dataset.src || "",
      open,
      title: document.querySelector(".hw-pick-title")?.textContent.trim() || "",
      panelSkin: document.querySelectorAll('.hw-btn[data-ctrl="skin"]').length,
      panelMode: document.querySelectorAll('.hw-btn[data-ctrl="mode"]').length,
      skinLabel: document.querySelector('.hw-btn[data-ctrl="skin"]')?.getAttribute("aria-label") || "",
      skinLit: document.querySelector('.hw-btn[data-ctrl="skin"]')?.classList.contains("on") || false,
      skinBit: !document.querySelector('.hw-bit[data-bit="skinBtn"]')?.hidden,
      soft,
      linkHidden: document.querySelector(".hw-link")?.hidden ?? true,
      clockTop: clock && screen ? clock.top - screen.top : -1,
      clockBottom: clock && screen ? screen.bottom - clock.bottom : -1,
      modeSoftH: modeSoft?.height || 0,
      chassis: document.querySelector(".hw-chassis")?.getAttribute("src") || "",
    };
  });
}

async function checkRadioUnit08(page) {
  const name = "radio UNIT-08 SKIN / MODE /radio/ 390";
  await page.evaluate((key) => localStorage.setItem(key, "unit-08"), SKIN_KEY);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector(".w-radio .hw-chassis", { timeout: 15000 });
  await page.waitForTimeout(800);
  let s = await unit08PanelState(page);
  if (s.skin !== "unit-08" || !/unit-08/.test(s.chassis)) { record(false, name, `UNIT-08 did not mount (${JSON.stringify(s)})`); return; }
  if (s.panelSkin !== 1) { record(false, name, `UNIT-08 panel SKIN count is ${s.panelSkin}`); return; }
  if (s.panelMode) { record(false, name, "UNIT-08 still has a panel MODE control"); return; }
  if (s.skinLabel !== "Choose a skin") { record(false, name, `UNIT-08 SKIN aria-label is ${JSON.stringify(s.skinLabel)}`); return; }
  if (s.off !== "1") { record(false, name, `expected UNIT-08 OFF before the SKIN tap (${JSON.stringify(s)})`); return; }
  await page.locator('.hw-btn[data-ctrl="skin"]').evaluate((el) => el.click());
  await page.waitForTimeout(280);
  s = await unit08PanelState(page);
  if (!s.open || s.title !== "Skin" || s.off !== "1") { record(false, name, `UNIT-08 SKIN did not open the list while OFF (${JSON.stringify(s)})`); return; }
  await page.locator('.hw-btn[data-ctrl="skin"]').evaluate((el) => el.click());
  await page.waitForTimeout(280);
  s = await unit08PanelState(page);
  if (s.open) { record(false, name, "second UNIT-08 SKIN tap did not close the OFF list"); return; }
  await page.locator('.hw-sw[data-ctrl="power"]').evaluate((el) => el.click());
  await page.waitForTimeout(2800);
  s = await unit08PanelState(page);
  if (s.off !== "0") { record(false, name, `UNIT-08 did not power ON (${JSON.stringify(s)})`); return; }
  if (s.soft.map((k) => k.id).join(",") !== "stations,country,mode") { record(false, name, `UNIT-08 softkeys are ${s.soft.map((k) => k.id).join(",")}`); return; }
  if (s.soft.some((k) => k.id === "skin")) { record(false, name, "UNIT-08 VFD still has a SKIN softkey"); return; }
  if (s.clockTop < 3) { record(false, name, `UNIT-08 clock is clipped at the top (${s.clockTop.toFixed(1)}px)`); return; }
  if (s.modeSoftH < 10) { record(false, name, `UNIT-08 MODE softkey is too small (${s.modeSoftH})`); return; }
  await page.locator('.hw-btn[data-ctrl="skin"]').evaluate((el) => el.click());
  await page.waitForTimeout(280);
  s = await unit08PanelState(page);
  if (!s.open || s.title !== "Skin" || s.off !== "0" || !s.skinLit) { record(false, name, `UNIT-08 SKIN did not open the list while ON (${JSON.stringify(s)})`); return; }
  await page.locator('.hw-btn[data-ctrl="skin"]').evaluate((el) => el.click());
  await page.waitForTimeout(280);
  s = await unit08PanelState(page);
  if (s.open || s.skinLit) { record(false, name, "second UNIT-08 SKIN tap did not close the ON list"); return; }
  await page.locator('.hw-softk[data-soft="mode"]').evaluate((el) => el.click());
  await page.waitForTimeout(280);
  s = await unit08PanelState(page);
  if (s.src !== "raptor" || s.linkHidden) { record(false, name, `UNIT-08 MODE did not switch to paste-link (${JSON.stringify(s)})`); return; }
  await page.locator('.hw-softk[data-soft="mode"]').evaluate((el) => el.click());
  await page.waitForTimeout(280);
  s = await unit08PanelState(page);
  if (s.src !== "radio" || !s.linkHidden) { record(false, name, `UNIT-08 MODE did not switch back to World Radio (${JSON.stringify(s)})`); return; }
  record(true, name);
}

async function canvasMotion(page, selector = ".hw-scope") {
  return page.evaluate((sel) => {
    const canvas = document.querySelector(sel);
    if (!canvas) return null;
    const ctx = canvas.getContext("2d");
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let sum = 0, lit = 0;
    for (let i = 0; i < data.length; i += 16) {
      const v = data[i] + data[i + 1] + data[i + 2];
      sum += v;
      if (v > 80) lit += 1;
    }
    const box = canvas.getBoundingClientRect();
    return { sum, lit, w: canvas.width, h: canvas.height, cssH: box.height, pixels: Array.from(data) };
  }, selector);
}

function canvasChanged(a, b) {
  if (!a?.pixels || !b?.pixels || a.pixels.length !== b.pixels.length) return 0;
  let changed = 0;
  for (let i = 0; i < a.pixels.length; i += 4) {
    const delta = Math.abs(a.pixels[i] - b.pixels[i]) + Math.abs(a.pixels[i + 1] - b.pixels[i + 1]) + Math.abs(a.pixels[i + 2] - b.pixels[i + 2]);
    if (delta > 12) changed++;
  }
  return changed;
}

function tideBandFromClock(hm, ap) {
  const m = String(hm || "").match(/(\d{1,2}):(\d{2})/);
  if (!m) return "";
  let hr = +m[1];
  const a = String(ap || "").toUpperCase();
  if (a.includes("PM") && hr < 12) hr += 12;
  if (a.includes("AM") && hr === 12) hr = 0;
  const hour = hr + (+m[2]) / 60;
  if (hour >= 5.2 && hour < 7.6) return "sunrise";
  if (hour >= 7.6 && hour < 16.6) return "day";
  if (hour >= 16.6 && hour < 19.2) return "sunset";
  if (hour >= 19.2 && hour < 21.8) return "evening";
  return "night";
}

async function checkRadioUnit08Vfd(page) {
  const name = "radio UNIT-08 VFD analyzer /radio/ 390";
  await page.evaluate((key) => localStorage.setItem(key, "unit-08"), SKIN_KEY);
  await page.goto(page.url().split("?")[0] + "?vfdIdle=10000", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".w-radio .hw-chassis", { timeout: 15000 });
  await page.waitForTimeout(700);
  await page.evaluate(() => {
    AnalyserNode.prototype.getByteFrequencyData = function (arr) { arr.fill(0); };
    AnalyserNode.prototype.getByteTimeDomainData = function (arr) { arr.fill(128); };
  });
  await page.locator('.hw-sw[data-ctrl="power"]').evaluate((el) => el.click());
  const liveDeadline = Date.now() + 20000;
  while (Date.now() < liveDeadline) {
    const live = await page.evaluate(() => (document.querySelector(".hw-live")?.textContent || "").includes("LIVE"));
    if (live) break;
    await page.waitForTimeout(200);
  }
  await page.waitForTimeout(900);
  const layout = await page.evaluate(() => {
    const screen = document.querySelector(".hw-screen")?.getBoundingClientRect();
    const clock = document.querySelector(".hw-clk-hm")?.getBoundingClientRect();
    const date = document.querySelector(".hw-date")?.getBoundingClientRect();
    const live = document.querySelector(".hw-live")?.getBoundingClientRect();
    const bay = document.querySelector(".hw-bay")?.getBoundingClientRect();
    const temp = document.querySelector(".hw-temp")?.getBoundingClientRect();
    const sub = document.querySelector(".hw-lcd-sub");
    const subBox = sub?.getBoundingClientRect();
    const idBox = document.querySelector(".hw-id")?.getBoundingClientRect();
    const subStyle = sub ? getComputedStyle(sub) : null;
    const inBay = (box) => !!(box && bay && box.top >= bay.top - 1 && box.bottom <= bay.bottom + 1 && box.left >= bay.left - 1 && box.right <= bay.right + 1);
    return {
      live: document.querySelector(".hw-live")?.textContent || "",
      clockTop: clock && screen ? clock.top - screen.top : -1,
      bayH: bay?.height || 0,
      screenH: screen?.height || 0,
      ratio: screen && bay ? bay.height / screen.height : 0,
      lvl: document.querySelector(".hw-lvl")?.textContent || "",
      clockInBay: inBay(clock),
      tempInBay: inBay(temp),
      liveInBay: inBay(live),
      dateInBay: inBay(date),
      tempUnderClock: !!(clock && temp && temp.top >= clock.bottom - 1 && temp.top <= clock.bottom + 14),
      dateUnderClock: !!(clock && date && date.top >= clock.bottom - 1 && date.top <= clock.bottom + 14),
      headerGone: !document.querySelector(".hw-lcd > .hw-clk"),
      tide: document.querySelector(".hw-scope")?.dataset.tide || "",
      clockHm: document.querySelector(".hw-clk-hm")?.textContent || "",
      clockAp: document.querySelector(".hw-clk-ap")?.textContent || "",
      subLine: subStyle ? parseFloat(subStyle.lineHeight) / Math.max(1, parseFloat(subStyle.fontSize)) : 0,
      subClipped: !!(sub && subBox && idBox && (sub.scrollHeight > sub.clientHeight + 1 || subBox.top < idBox.top - 0.5 || subBox.bottom > idBox.bottom + 0.5)),
    };
  });
  if (!/LIVE/.test(layout.live)) { record(false, name, `UNIT-08 did not reach LIVE (${JSON.stringify(layout)})`); return; }
  if (layout.clockTop < 3) { record(false, name, `UNIT-08 clock is clipped at the top (${layout.clockTop.toFixed(1)}px)`); return; }
  if (!layout.headerGone || !layout.clockInBay || !layout.tempInBay || !layout.liveInBay || !layout.dateInBay || !layout.tempUnderClock || !layout.dateUnderClock) { record(false, name, `UNIT-08 clock/temp/LIVE are not overlaid in the tide scene (${JSON.stringify(layout)})`); return; }
  if (layout.subClipped || layout.subLine < 1.2) { record(false, name, `UNIT-08 station subtitle is clipped (${JSON.stringify(layout)})`); return; }
  if (layout.ratio < 0.48) { record(false, name, `UNIT-08 visualizer is crushed (${(layout.ratio * 100).toFixed(1)}% of VFD, ${layout.bayH.toFixed(1)}px)`); return; }
  if (!/^(sunrise|day|sunset|evening|night):(clear|part|cloud|fog|rain|snow|storm)$/.test(layout.tide)) { record(false, name, `UNIT-08 tide preset is missing (${layout.tide})`); return; }
  const clockBand = tideBandFromClock(layout.clockHm, layout.clockAp);
  if (clockBand && layout.tide.split(":")[0] !== clockBand) { record(false, name, `UNIT-08 tide band does not follow the station clock (${JSON.stringify({ tide: layout.tide, clockBand, clockHm: layout.clockHm, clockAp: layout.clockAp })})`); return; }
  if (!/LEVEL\s+-?\d+\s+dB/.test(layout.lvl)) { record(false, name, `UNIT-08 LEVEL is not live (${layout.lvl})`); return; }
  const saverEarly = await page.evaluate(() => document.querySelector(".hw")?.dataset.vfdSaver || "");
  if (saverEarly === "1") { record(false, name, "UNIT-08 screensaver started before the motion check"); return; }
  const frameA = await canvasMotion(page);
  await page.waitForTimeout(400);
  const frameB = await canvasMotion(page);
  if (!frameA || !frameB || frameA.cssH < 28) { record(false, name, `UNIT-08 scope canvas is too small (${JSON.stringify(frameA)})`); return; }
  const moved = canvasChanged(frameA, frameB);
  if (moved < 80) { record(false, name, `UNIT-08 visualizer did not animate with zeroed FFT (${moved} pixels changed)`); return; }
  await page.locator(".hw-bay").evaluate((el) => el.click());
  await page.waitForTimeout(280);
  let saver = await page.evaluate(() => document.querySelector(".hw")?.dataset.vfdSaver || "");
  if (saver !== "1") { record(false, name, "tap on the UNIT-08 analyzer did not open the full-glass VFD"); return; }
  await page.locator(".hw-screen").evaluate((el) => el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })));
  await page.waitForTimeout(200);
  saver = await page.evaluate(() => document.querySelector(".hw")?.dataset.vfdSaver || "");
  if (saver === "1") { record(false, name, "UNIT-08 full-glass VFD did not wake on tap"); return; }
  await page.waitForTimeout(10200);
  saver = await page.evaluate(() => document.querySelector(".hw")?.dataset.vfdSaver || "");
  if (saver !== "1") { record(false, name, "UNIT-08 idle full-glass VFD did not start after the idle wait"); return; }
  await page.locator(".hw-screen").evaluate((el) => el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })));
  await page.waitForTimeout(200);
  await page.locator('.hw-btn[data-ctrl="play"]').evaluate((el) => el.click());
  await page.waitForTimeout(200);
  if (await page.evaluate(() => (document.querySelector(".hw-live")?.textContent || "").includes("LIVE"))) {
    await page.locator('.hw-btn[data-ctrl="play"]').evaluate((el) => el.click());
    await page.waitForTimeout(200);
  }
  saver = await page.evaluate(() => ({ saver: document.querySelector(".hw")?.dataset.vfdSaver || "", live: document.querySelector(".hw-live")?.textContent || "" }));
  if (saver.saver === "1" || !/PAUSED/.test(saver.live)) { record(false, name, `UNIT-08 pause did not leave screensaver and settle (${JSON.stringify(saver)})`); return; }
  record(true, name, `bay ${(layout.ratio * 100).toFixed(1)}% · clockTop ${layout.clockTop.toFixed(1)}px`);
}

async function reloadRadio(page, skin) {
  if (skin) await page.evaluate(([key, id]) => localStorage.setItem(key, id), [SKIN_KEY, skin]);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector(".w-radio .hw-chassis, .w-radio .hf", { timeout: 15000, state: "attached" });
  await page.waitForTimeout(800);
}

async function powerOnHardware(page) {
  const off = await page.evaluate(() => document.querySelector(".hw")?.dataset.off || "");
  if (off === "1") {
    await page.locator('.hw-sw[data-ctrl="power"]').evaluate((el) => el.click());
    await page.waitForTimeout(2800);
  }
}

async function holdListScroll(page, listSel, name) {
  const ready = await page.waitForFunction((sel) => {
    const list = document.querySelector(sel);
    if (!list || list.closest("[hidden]")) return false;
    return list.querySelectorAll("li[data-i], li[data-cc]").length >= 8 && (list.scrollHeight - list.clientHeight) > 80;
  }, listSel, { timeout: 20000 }).then(() => true).catch(() => false);
  if (!ready) {
    const info = await page.evaluate((sel) => {
      const list = document.querySelector(sel);
      if (!list) return { missing: true };
      return { rows: list.querySelectorAll("li").length, max: list.scrollHeight - list.clientHeight, hidden: !!list.closest("[hidden]") };
    }, listSel);
    record(false, name, `list is not scrollable (${JSON.stringify(info)})`);
    return false;
  }
  const before = await page.evaluate((sel) => {
    const list = document.querySelector(sel);
    const max = list.scrollHeight - list.clientHeight;
    list.scrollTop = Math.min(max, Math.max(140, Math.floor(max * 0.5)));
    return list.scrollTop;
  }, listSel);
  await page.waitForTimeout(2600);
  const after = await page.evaluate((sel) => document.querySelector(sel)?.scrollTop ?? -1, listSel);
  if (Math.abs(after - before) > 8) {
    record(false, name, `scroll jumped ${Math.round(before)} -> ${Math.round(after)}`);
    return false;
  }
  record(true, name, `held ${Math.round(after)}px`);
  return true;
}

async function closeHardwarePick(page) {
  const open = await page.evaluate(() => {
    const pick = document.querySelector(".hw-pick");
    return !!(pick && !pick.hidden);
  });
  if (!open) return;
  await page.locator(".hw-pick-x").evaluate((el) => el.click());
  await page.waitForTimeout(280);
}

async function tapHardwarePick(page, kind) {
  return page.evaluate((want) => {
    const soft = document.querySelector(`.hw-softk[data-soft="${want}"]`);
    if (soft) { soft.click(); return true; }
    const sel = want === "stations"
      ? '.hw-btn[data-action="station"], .hw-stn'
      : '.hw-btn[data-action="country"], .hw-flagbtn, .hw-lcd-sub';
    const btn = document.querySelector(sel);
    if (!btn) return false;
    btn.click();
    return true;
  }, kind);
}

async function checkHardwarePickerScroll(page, path, skin) {
  await reloadRadio(page, skin);
  await powerOnHardware(page);
  const stations = `${path} ${skin} STATIONS scroll / 390`;
  if (!await tapHardwarePick(page, "stations")) { record(false, stations, "STATIONS control missing"); return; }
  await page.waitForTimeout(280);
  if (!await holdListScroll(page, ".hw-pick ul", stations)) return;
  await closeHardwarePick(page);
  const country = `${path} ${skin} COUNTRY scroll / 390`;
  if (!await tapHardwarePick(page, "country")) { record(false, country, "COUNTRY control missing"); return; }
  await page.waitForTimeout(280);
  await holdListScroll(page, ".hw-pick ul", country);
  await closeHardwarePick(page);
}

async function checkRackPickerScroll(page) {
  await page.evaluate((key) => localStorage.setItem(key, "rack"), SKIN_KEY);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector(".w-radio .hf", { timeout: 15000 });
  await page.waitForTimeout(800);
  await page.locator(".k-sels").evaluate((el) => el.click());
  await page.waitForTimeout(280);
  if (!await holdListScroll(page, ".rd-spk .rd-lb", "deck RACK STATIONS scroll /deck/ 390")) return;
  await page.locator(".rd-spk .rd-pk-x").evaluate((el) => el.click());
  await page.waitForTimeout(200);
  await page.locator(".k-selc").evaluate((el) => el.click());
  await page.waitForTimeout(280);
  await holdListScroll(page, ".rd-pk:not(.rd-spk) .rd-lb", "deck RACK COUNTRY scroll /deck/ 390");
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
        if (path === "/deck/" && width === 390) {
          await checkDeckMobile(page);
          await checkRackPickerScroll(page);
          await checkHardwarePickerScroll(page, "/deck/", "unit-07");
        }
        if (path === "/radio/" && width === 390) {
          await checkRadio(page, width);
          await checkRadioSkinPick(page);
          await checkRadioUnit09SkinPick(page);
          await checkRadioUnit08(page);
          await checkRadioUnit08Vfd(page);
          await checkHardwarePickerScroll(page, "/radio/", "unit-07");
          await checkHardwarePickerScroll(page, "/radio/", "unit-08");
          await checkHardwarePickerScroll(page, "/radio/", "unit-09");
        }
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
