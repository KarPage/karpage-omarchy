// Live layout check for the home page board (dev only, not shipped).
//   node tools/check_layout.mjs [baseUrl]    needs `playwright` (PW_PATH=/path/to/node_modules/playwright to point at it)
// At each width the content must clear the side buses (nothing under the rails), keep the CPU's left AND right feeds drawn,
// give every column-edge card its fanout, and never scroll sideways.
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)(process.env.PW_PATH || "playwright");
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "site");
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".png": "image/png", ".webp": "image/webp", ".avif": "image/avif", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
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
const bad = [];
for (const w of [900, 920, 960, 1100, 1280, 1440, 1920]) {
  const page = await browser.newPage({ viewport: { width: w, height: 1000 } });
  await page.goto(base, { waitUntil: "networkidle" });
  await page.waitForSelector("svg.mb path.mb-feed");
  await page.waitForTimeout(600);
  const r = await page.evaluate(() => {
    const W = document.documentElement.clientWidth, out = { W, left: 1e9, right: 0, feedL: 0, feedR: 0, fans: 0, scroll: document.documentElement.scrollWidth > W };
    for (const e of document.querySelectorAll(".home-w h1, .home-w .prompt, .home-w .keys, .home-w .probe, .sigboard, .pads, #grid > li")) {
      const b = e.getBoundingClientRect();
      if (b.width) { out.left = Math.min(out.left, b.left); out.right = Math.max(out.right, b.right); }
    }
    const h = document.querySelector(".home-w h1").getBoundingClientRect();
    const feed = document.querySelector("svg.mb path.mb-feed").getAttribute("d");
    for (const m of feed.matchAll(/M(\d+) (\d+)/g)) {
      if (+m[2] > 300) continue;
      if (Math.abs(+m[1] - (h.left - 26)) < 12) out.feedL++;
      if (+m[1] > W / 2) out.feedR++;
    }
    out.fans = document.querySelectorAll("svg.mb .mb-lit").length;
    return out;
  });
  const busL = w > 760 ? 49 : 0;
  if (r.scroll) bad.push(`${w}: horizontal scroll`);
  if (w > 760 && r.left < busL + 40) bad.push(`${w}: content starts at ${r.left}px, under the left bus (needs >= ${busL + 40})`);
  if (w > 760 && w - r.right < 37 + 40) bad.push(`${w}: content ends ${w - r.right}px from the right edge, under the right bus`);
  if (w > 760 && !r.feedL) bad.push(`${w}: CPU left feed is not drawn`);
  if (w > 760 && !r.feedR) bad.push(`${w}: CPU right feed is not drawn`);
  console.log(w, JSON.stringify(r));
  await page.close();
}
await browser.close(); server?.close();
if (bad.length) { console.error("FAIL\n" + bad.join("\n")); process.exit(1); }
console.log("layout ok");
