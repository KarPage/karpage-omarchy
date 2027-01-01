// Headless link check for apps.karpage.com: lists every <a href> on every page (after scripts run)
// and fails if a link breaks the rule.
//   New tab (target=_blank, rel has noopener and noreferrer): external sites, app launches (/deck, /radio), GitHub, credits, downloads.
//   Same tab: in-page anchors, mailto:, links to other pages of this site, screenshot links (image viewer).
// Usage: node tools/check-links.mjs [baseUrl]   (default http://127.0.0.1:8091; pages are requested as .html there)
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const pwPath = process.env.PLAYWRIGHT_PATH || "/usr/local/lib/pnpm/5/.pnpm/playwright@1.63.0-alpha-2026-08-31/node_modules/playwright";
const { chromium } = require(pwPath);
const arg = process.argv[2] || "http://127.0.0.1:8091";
const SHARE = arg.includes("?") ? arg.slice(arg.indexOf("?") + 1) : "";   // Vercel preview share query
const base = arg.split("?")[0].replace(/\/$/, "");
const local = /127\.0\.0\.1|localhost/.test(base);
const pages = ["/", "/in-progress", "/omaraptor", "/kar-page", "/oma-year", "/jade-rain-matrix", "/launcher", "/omakardash", "/omakardeck", "/mcholev", "/sky", "/kp-radio", "/karpage-stack", "/arcade"];
const SITE = "apps.karpage.com";
function expectNewTab(href, pageUrl) {
  if (!href || href.startsWith("#") || /^(mailto|tel):/i.test(href)) return false;
  const u = new URL(href, pageUrl);
  const here = new URL(pageUrl);
  const sameSite = u.hostname === here.hostname || u.hostname === SITE;
  if (!sameSite) return /^https?:$/.test(u.protocol);
  return /^\/deck(\/|$)/.test(u.pathname) || /^\/radio(\/|$)/.test(u.pathname) || /^\/stack(\/|$)/.test(u.pathname);
}
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
let bad = 0, newOk = 0, sameOk = 0, total = 0;
for (const p of pages) {
  const url = base + (local ? (p === "/" ? "/index.html" : p === "/arcade" ? "/arcade/index.html" : p + ".html") : p) + (SHARE ? "?" + SHARE : "");
  const pg = await b.newPage({ viewport: { width: 1440, height: 820 } });
  await pg.goto(url, { waitUntil: "load" });
  await pg.waitForTimeout(1500);
  const links = await pg.$$eval("a[href]", as => as.map(a => ({ href: a.getAttribute("href"), target: a.getAttribute("target"), rel: a.getAttribute("rel") || "", text: (a.textContent || "").trim().replace(/\s+/g, " ").slice(0, 28), cls: a.className })));
  console.log("== " + p + " (" + links.length + " links)");
  for (const l of links) {
    total++;
    const want = expectNewTab(l.href, "https://apps.karpage.com" + p);
    const isBlank = l.target === "_blank";
    const relOk = /\bnoopener\b/.test(l.rel) && /\bnoreferrer\b/.test(l.rel);
    let status;
    if (want && isBlank && relOk) { status = "NEW-OK"; newOk++; }
    else if (!want && !isBlank) { status = "SAME-OK"; sameOk++; }
    else { status = want ? "FAIL should open new tab" : "FAIL should stay same tab"; bad++; }
    console.log("  " + status.padEnd(26) + (l.href || "").slice(0, 70).padEnd(72) + " t=" + (l.target || "-") + " rel=" + (l.rel || "-") + "  " + l.text);
  }
  await pg.close();
}
await b.close();
console.log("\nTOTAL " + total + " | new tab, right: " + newOk + " | same tab, right: " + sameOk + " | violations: " + bad);
process.exit(bad ? 1 : 0);
