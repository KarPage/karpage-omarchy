// Capture the OmaKarDeck showcase stills and 60 fps hero loop.
//   PLAYWRIGHT_PATH=/path/to/playwright node tools/capture-omakardeck-showcase.mjs [baseUrl]
// Capture-only: seeds a six-clock / 16-symbol board, hides the news bar, and freezes the
// clock at NYSE pre-market so the tape shows PRE (amber) + London/Frankfurt OPEN (green)
// + Hong Kong CLOSED (red). Production /deck is unchanged.
import { createRequire } from "node:module";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = join(ROOT, "site");
const BASE = (process.argv[2] || "http://127.0.0.1:8091").replace(/\/$/, "");
const VW = 1440, VH = 1180, FPS = 60, SECONDS = 8;
const FRAMES = FPS * SECONDS;
const WORK = "/tmp/omakardeck-showcase";
const ART = "/opt/cursor/artifacts";

function loadChromium() {
  for (const spec of [process.env.PW_PATH, process.env.PLAYWRIGHT_PATH, "/tmp/pw/node_modules/playwright", "playwright"].filter(Boolean)) {
    try { return require(spec).chromium; } catch {}
  }
  throw new Error("Playwright not found. Set PLAYWRIGHT_PATH.");
}

const CFG = {
  v: 1,
  theme: "jade",
  layoutMode: "standard",
  clock: { hour12: false, seconds: true, blink: false },
  wakeLock: false,
  zones: [
    { label: "New York", tz: "America/New_York", friend: false, country: "USA", lat: 40.71, lon: -74.01 },
    { label: "Sofia", tz: "Europe/Sofia", friend: false, country: "Bulgaria", lat: 42.68, lon: 23.32 },
    { label: "Mumbai", tz: "Asia/Kolkata", friend: false, country: "India", lat: 19.08, lon: 72.88 },
    { label: "Manila", tz: "Asia/Manila", friend: false, country: "Philippines", lat: 14.59, lon: 120.97 },
    { label: "Toronto", tz: "America/Toronto", friend: false, country: "Canada", lat: 43.65, lon: -79.38 },
    { label: "Austin", tz: "America/Chicago", friend: false, country: "USA", lat: 30.27, lon: -97.74 },
  ],
  symbols: [
    { sym: "BTC", name: "Bitcoin", pair: "BTC/USD" },
    { sym: "ETH", name: "Ethereum", pair: "ETH/USD" },
    { sym: "SOL", name: "Solana", pair: "SOL/USD" },
    { sym: "MSTR", name: "Strategy", pair: "MSTRx/USD", stock: true },
    { sym: "NVDA", name: "Nvidia", pair: "NVDAx/USD", stock: true },
    { sym: "TSLA", name: "Tesla", pair: "TSLAx/USD", stock: true },
    { sym: "XRP", name: "XRP", pair: "XRP/USD" },
    { sym: "ES", name: "S&P 500 futures", pair: "ES=F", src: "yahoo" },
    { sym: "NQ", name: "Nasdaq 100 futures", pair: "NQ=F", src: "yahoo" },
    { sym: "AAPL", name: "Apple", pair: "AAPLx/USD", stock: true },
    { sym: "CL", name: "Crude oil futures", pair: "CL=F", src: "yahoo" },
    { sym: "STRC", name: "Strategy PP", pair: "STRCx/USD", stock: true },
    { sym: "SATA", name: "Strive PP", pair: "SATAx/USD", stock: true },
    { sym: "ASST", name: "Strive, Inc.", pair: "ASST", src: "ystock", stock: true },
    { sym: "SATS", name: "Strive Preferred", pair: "SATS", src: "ystock", stock: true },
    { sym: "XBCI", name: "NEOS Bitcoin Income", pair: "XBCI", src: "ystock", stock: true },
  ],
  selected: "BTC",
  chartRange: "24H",
  chartVolume: false,
  feeds: [],
  newsProxy: "/api/rss",
  x: { enabled: false, handle: "XDevelopers" },
  frame: { url: "https://karpage.app", label: "Kar Page" },
  tapeMine: false,
  finnhubKey: "",
};

const CLOCK_INIT = `
(() => {
  let now = Date.parse("2026-12-22T13:15:00Z");
  const RealDate = Date;
  function FakeDate(...args) {
    if (!(this instanceof FakeDate)) return new RealDate(args.length ? args[0] : now).toString();
    return args.length ? new RealDate(...args) : new RealDate(now);
  }
  FakeDate.now = () => now;
  FakeDate.parse = RealDate.parse.bind(RealDate);
  FakeDate.UTC = RealDate.UTC.bind(RealDate);
  FakeDate.prototype = RealDate.prototype;
  Object.setPrototypeOf(FakeDate, RealDate);
  window.Date = FakeDate;
  window.__showcaseNow = () => now;
  window.__showcaseSetNow = (t) => { now = t; };
  window.__showcaseAdvance = (dt) => { now += dt; };
  localStorage.setItem("omakardeck.config.v1", ${JSON.stringify(JSON.stringify(CFG))});
})();
`;

function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: "inherit" });
  if (r.status !== 0) throw new Error(cmd + " failed");
}

async function hideNews(page) {
  await page.evaluate(() => {
    for (const el of document.querySelectorAll(".w-news")) {
      el.style.setProperty("display", "none", "important");
    }
    document.querySelector("header.hd")?.classList.remove("hd-news");
  });
}

async function waitReady(page) {
  await page.waitForSelector(".w-radio", { timeout: 20000 });
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    await hideNews(page);
    const ready = await page.evaluate(() => {
      const prices = [...document.querySelectorAll(".w-markets .price")].map((e) => e.textContent.trim());
      const fx = [...document.querySelectorAll(".w-world .wfx")].filter((e) => !e.hidden && /USD/.test(e.textContent));
      const tape = document.querySelector(".tape .tp-p");
      const newsHidden = [...document.querySelectorAll(".w-news")].every((e) => getComputedStyle(e).display === "none" || e.getBoundingClientRect().height < 2);
      return prices.length >= 16 && prices.every((p) => p && p !== "—") && fx.length >= 4 && !!tape && newsHidden;
    });
    if (ready) break;
    await page.waitForTimeout(400);
  }
  await page.waitForTimeout(1500);
  await hideNews(page);
  const stillWaiting = await page.evaluate(() => {
    const prices = [...document.querySelectorAll(".w-markets .price")].map((e) => e.textContent.trim());
    return prices.filter((p) => !p || p === "—");
  });
  if (stillWaiting.length) throw new Error("market prices not ready: " + stillWaiting.length + " empty");
}

async function openDeck(browser, scale) {
  const context = await browser.newContext({
    viewport: { width: VW, height: VH },
    deviceScaleFactor: scale,
    timezoneId: "America/Los_Angeles",
  });
  const page = await context.newPage();
  await page.addInitScript(CLOCK_INIT);
  await page.goto(BASE + "/deck/", { waitUntil: "domcontentloaded", timeout: 30000 });
  await hideNews(page);
  await waitReady(page);
  await page.mouse.move(0, 0);
  return { context, page };
}

async function assertBoard(page) {
  const report = await page.evaluate(() => {
    const worlds = [...document.querySelectorAll(".w-world .wtile")].map((t) => ({
      city: t.querySelector(".city")?.textContent.trim(),
      fx: t.querySelector(".wfx") && !t.querySelector(".wfx").hidden ? t.querySelector(".wfx").innerText.replace(/\s+/g, " ").trim() : "",
      wx: t.querySelector(".wwx") && !t.querySelector(".wwx").hidden ? t.querySelector(".wwx").innerText.replace(/\s+/g, " ").trim() : "",
    }));
    const pins = [...document.querySelectorAll(".tp-pin")].map((p) => ({ tone: p.dataset.tone, text: p.innerText.replace(/\s+/g, " ").trim() }));
    const rows = [...document.querySelectorAll(".w-markets .tile.mk-row .sym")].map((e) => e.textContent.trim());
    const cards = [...document.querySelectorAll(".w-markets .tile.mk-big .sym")].map((e) => e.textContent.trim());
    const news = [...document.querySelectorAll(".w-news")].some((e) => getComputedStyle(e).display !== "none" && e.getBoundingClientRect().height > 2);
    return { worlds, pins, rows, cards, news };
  });
  const cities = report.worlds.map((w) => w.city);
  for (const need of ["New York", "Sofia", "Mumbai", "Manila", "Toronto", "Austin"]) {
    if (!cities.includes(need)) throw new Error("missing clock " + need);
  }
  for (const w of report.worlds) {
    if (!w.wx) throw new Error(w.city + " missing temperature");
    if (!["New York", "Austin"].includes(w.city) && !/1 USD =/.test(w.fx)) throw new Error(w.city + " missing FX");
  }
  if (report.cards.length !== 4) throw new Error("expected 4 market cards, got " + report.cards);
  if (report.rows.length !== 12) throw new Error("expected 12 market rows, got " + report.rows);
  if (report.news) throw new Error("news bar is visible");
  const tones = report.pins.map((p) => p.tone).sort().join(",");
  if (tones !== "closed,open,pre") throw new Error("session tones " + JSON.stringify(report.pins));
  return report;
}

const chromium = loadChromium();
rmSync(WORK, { recursive: true, force: true });
mkdirSync(WORK, { recursive: true });
mkdirSync(join(WORK, "frames"), { recursive: true });
mkdirSync(ART, { recursive: true });
mkdirSync(join(SITE, "img"), { recursive: true });
mkdirSync(join(SITE, "media"), { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

try {
  const still = await openDeck(browser, 2);
  const report = await assertBoard(still.page);
  writeFileSync(join(WORK, "board-report.json"), JSON.stringify(report, null, 2));
  const fullPng = join(WORK, "board-2x.png");
  await still.page.screenshot({ path: fullPng, fullPage: false });
  await still.page.screenshot({ path: join(ART, "showcase-deck-board.png"), fullPage: false });

  const boxes = await still.page.evaluate(() => {
    const pick = (sel) => {
      const el = document.querySelector(sel);
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    };
    return {
      clock: pick(".w-clock"),
      world: pick(".w-world"),
      tape: pick(".tape"),
      chart: pick(".w-chart"),
      radio: pick(".w-radio"),
      timer: pick(".w-timer"),
    };
  });
  await still.context.close();

  run("python3", ["-c", `
from PIL import Image
im = Image.open(${JSON.stringify(fullPng)})
im.save(${JSON.stringify(join(WORK, "board-2x.webp"))}, "WEBP", quality=84)
im.resize((${VW}, ${VH}), Image.Resampling.LANCZOS).save(${JSON.stringify(join(SITE, "img/deck-loop-poster.webp"))}, "WEBP", quality=84)
im.resize((${VW}, ${VH}), Image.Resampling.LANCZOS).save(${JSON.stringify(join(SITE, "img/deck-main.webp"))}, "WEBP", quality=84)
im.resize((${VW}, ${VH}), Image.Resampling.LANCZOS).save(${JSON.stringify(join(SITE, "img/deck-main.png"))}, "PNG")
im.save(${JSON.stringify(join(SITE, "img/deck-main-2x.webp"))}, "WEBP", quality=84)
im.resize((${VW}, ${VH}), Image.Resampling.LANCZOS).save(${JSON.stringify(join(SITE, "img/deck-main.avif"))}, "AVIF", quality=60)
im.save(${JSON.stringify(join(SITE, "img/deck-main-2x.avif"))}, "AVIF", quality=60)
`]);

  const crops = [
    ["clock", "deck-detail-clock", 6],
    ["world", "deck-detail-world", 6],
    ["tape", "deck-detail-tape", 4],
    ["chart", "deck-detail-btc", 6],
    ["radio", "deck-detail-radio", 6],
    ["timer", "deck-detail-timer", 6],
  ];
  const cropSpec = crops.map(([key, name, pad]) => ({ name, pad, box: boxes[key] }));
  writeFileSync(join(WORK, "crops.json"), JSON.stringify({ boxes, cropSpec, scale: 2, VW, VH }, null, 2));
  run("python3", ["-c", `
from PIL import Image
import json
im = Image.open(${JSON.stringify(fullPng)})
spec = json.load(open(${JSON.stringify(join(WORK, "crops.json"))}))
scale = spec["scale"]
for item in spec["cropSpec"]:
    b = item["box"]; pad = item["pad"]
    x = max(0, int((b["x"] - pad) * scale))
    y = max(0, int((b["y"] - pad) * scale))
    r = min(im.width, int((b["x"] + b["width"] + pad) * scale + 0.999))
    btm = min(im.height, int((b["y"] + b["height"] + pad) * scale + 0.999))
    crop = im.crop((x, y, r, btm))
    crop.save(${JSON.stringify(join(SITE, "img"))} + "/" + item["name"] + "-2x.webp", "WEBP", quality=84)
    crop.resize((crop.width // 2, crop.height // 2), Image.Resampling.LANCZOS).save(${JSON.stringify(join(SITE, "img"))} + "/" + item["name"] + ".webp", "WEBP", quality=84)
    print(item["name"], crop.size)
`]);

  const video = await openDeck(browser, 1);
  await assertBoard(video.page);
  await video.page.evaluate(() => {
    const rafQ = [];
    let virt = performance.now();
    const realRaf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => { rafQ.push(cb); return rafQ.length; };
    window.__showcaseStep = (dt) => {
      virt += dt;
      window.__showcaseAdvance(dt);
      const cbs = rafQ.splice(0, rafQ.length);
      for (const cb of cbs) cb(virt);
    };
    window.__showcaseVirt = () => virt;
    // keep a native raf available if something needs it later
    window.__showcaseRealRaf = realRaf;
  });
  await video.page.waitForTimeout(40);
  await video.page.evaluate(() => window.__showcaseStep(0));
  const dt = 1000 / FPS;
  for (let i = 0; i < FRAMES; i++) {
    if (i) await video.page.evaluate((step) => window.__showcaseStep(step), dt);
    const name = join(WORK, "frames", `f${String(i).padStart(4, "0")}.jpg`);
    await video.page.screenshot({ path: name, type: "jpeg", quality: 90 });
    if (i % 60 === 0) console.log("frame", i, "/", FRAMES);
  }
  await video.context.close();

  run("ffmpeg", ["-y", "-framerate", String(FPS), "-i", join(WORK, "frames", "f%04d.jpg"),
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "slow", "-movflags", "+faststart",
    join(SITE, "media/deck-loop.mp4")]);
  run("ffmpeg", ["-y", "-framerate", String(FPS), "-i", join(WORK, "frames", "f%04d.jpg"),
    "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "32", "-row-mt", "1",
    join(SITE, "media/deck-loop.webm")]);

  run("ffmpeg", ["-y", "-i", join(SITE, "img/deck-loop-poster.webp"), join(ART, "showcase-deck-loop-poster.webp")]);
  console.log("capture complete", { VW, VH, FPS, FRAMES });
} finally {
  await browser.close();
}
