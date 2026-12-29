// Crawlable share page for a My 9 Games list. The list lives in the URL.
import { fail, methodOk, query, send } from './_util.mjs';

function esc(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function parseGames(raw) {
  return String(raw || '').split('|').slice(0, 9).map((part) => {
    const [title, year, platform, id] = part.split('~');
    return { title: title || '', year: year || '', platform: platform || '', id: id || '' };
  }).filter((g) => g.title);
}

export default async function handler(req, res) {
  if (!methodOk(req, res)) return;
  try {
    const q = query(req);
    const name = String(q.get('n') || 'MY 9 GAMES').slice(0, 40);
    const games = parseGames(q.get('g'));
    const qs = q.toString();
    const og = 'https://apps.karpage.com/api/arcade/og' + (qs ? '?' + qs : '');
    const page = 'https://apps.karpage.com/arcade/9' + (qs ? '?' + qs : '');
    const cards = games.map((g, i) => '<li><span>' + String(i + 1).padStart(2, '0') + '</span><b>' + esc(g.title) + '</b><small>' + esc([g.year, g.platform].filter(Boolean).join(' · ')) + '</small></li>').join('');
    const html = '<!doctype html><html lang="en"><head><meta charset="utf-8">'
      + '<meta name="viewport" content="width=device-width,initial-scale=1">'
      + '<title>' + esc(name) + ' · KarPage Arcade</title>'
      + '<meta name="description" content="' + esc(name) + ' — a My 9 Games list on KarPage Arcade.">'
      + '<link rel="canonical" href="' + esc(page) + '">'
      + '<meta property="og:type" content="website">'
      + '<meta property="og:title" content="' + esc(name) + '">'
      + '<meta property="og:description" content="A My 9 Games list on KarPage Arcade.">'
      + '<meta property="og:url" content="' + esc(page) + '">'
      + '<meta property="og:image" content="' + esc(og) + '">'
      + '<meta property="og:image:width" content="1200">'
      + '<meta property="og:image:height" content="630">'
      + '<meta name="twitter:card" content="summary_large_image">'
      + '<meta name="twitter:image" content="' + esc(og) + '">'
      + '<link rel="stylesheet" href="/arcade/app.css">'
      + '</head><body class="share"><main class="share-main"><p class="kicker">KARPAGE ARCADE</p><h1>' + esc(name) + '</h1>'
      + '<ol class="share-grid">' + cards + '</ol>'
      + '<p><a href="/arcade?' + esc(qs) + '#my9">OPEN IN THE CABINET</a></p>'
      + '<p class="fine">Cover art, when shown in the cabinet, comes from IGDB or Wikimedia Commons. Lists stay in the link. No account.</p>'
      + '</main></body></html>';
    send(res, 200, html, 'text/html; charset=utf-8', 'public, max-age=300');
  } catch {
    fail(res, 500);
  }
}
