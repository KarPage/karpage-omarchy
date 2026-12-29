// Game search for My 9 Games. IGDB when Twitch credentials exist, otherwise Wikidata.
import { cached, cleanQuery, fail, igdbSlot, methodOk, query, send } from './_util.mjs';

const UA = 'KarPageArcade/1.0 (https://apps.karpage.com/arcade; metadata search)';

async function twitchToken() {
  const id = process.env.TWITCH_CLIENT_ID;
  const secret = process.env.TWITCH_CLIENT_SECRET;
  if (!id || !secret) return null;
  return cached('twitch-token', 50 * 60e3, async () => {
    const url = 'https://id.twitch.tv/oauth2/token?client_id=' + encodeURIComponent(id)
      + '&client_secret=' + encodeURIComponent(secret) + '&grant_type=client_credentials';
    const r = await fetch(url, { method: 'POST', signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error('twitch');
    const j = await r.json();
    if (!j.access_token) throw new Error('twitch');
    return j.access_token;
  });
}

async function igdbSearch(q) {
  const token = await twitchToken();
  if (!token) return null;
  await igdbSlot();
  const body = 'search "' + q.replace(/["\\]/g, ' ') + '"; fields name,first_release_date,cover.image_id,platforms.name,involved_companies.company.name; limit 12;';
  const r = await fetch('https://api.igdb.com/v4/games', {
    method: 'POST',
    headers: {
      'Client-ID': process.env.TWITCH_CLIENT_ID,
      Authorization: 'Bearer ' + token,
      Accept: 'application/json',
    },
    body,
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error('igdb');
  const rows = await r.json();
  return (Array.isArray(rows) ? rows : []).map((g) => ({
    id: 'igdb-' + g.id,
    title: g.name || 'Untitled',
    year: g.first_release_date ? new Date(g.first_release_date * 1000).getUTCFullYear() : null,
    platform: (g.platforms && g.platforms[0] && g.platforms[0].name) || '',
    cover: g.cover && g.cover.image_id ? '/api/arcade/cover?src=igdb&id=' + encodeURIComponent(g.cover.image_id) : '',
    source: 'igdb',
  }));
}

async function wikidataSearch(q) {
  const searchUrl = 'https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&language=en&uselang=en&type=item&limit=12&search=' + encodeURIComponent(q);
  const sr = await fetch(searchUrl, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
  if (!sr.ok) throw new Error('wikidata');
  const found = await sr.json();
  const ids = (found.search || []).map((s) => s.id).filter((id) => /^Q\d+$/.test(id));
  if (!ids.length) return [];
  const labels = new Map((found.search || []).map((s) => [s.id, s.label || s.id]));
  const fallback = (found.search || []).map((s) => ({
    id: 'wd-' + s.id,
    title: s.label || s.id,
    year: null,
    platform: '',
    cover: '',
    source: 'wikidata',
  }));
  const values = ids.map((id) => 'wd:' + id).join(' ');
  const sparql = 'SELECT ?item ?itemLabel ?year ?platformLabel ?image WHERE { VALUES ?item { ' + values + ' } ?item wdt:P31/wdt:P279* wd:Q7889 . OPTIONAL { ?item wdt:P577 ?date . BIND(YEAR(?date) AS ?year) } OPTIONAL { ?item wdt:P400 ?platform . } OPTIONAL { ?item wdt:P18 ?image . } SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }';
  const pr = await fetch('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(sparql), {
    headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json' },
    signal: AbortSignal.timeout(10000),
  });
  if (!pr.ok) return fallback;
  const data = await pr.json();
  const byId = new Map();
  for (const row of data.results.bindings || []) {
    const id = (row.item.value || '').split('/').pop();
    const rawLabel = row.itemLabel ? row.itemLabel.value : '';
    const title = rawLabel && !/^Q\d+$/.test(rawLabel) ? rawLabel : (labels.get(id) || id);
    if (!byId.has(id)) {
      byId.set(id, {
        id: 'wd-' + id,
        title,
        year: row.year ? Number(row.year.value) : null,
        platform: row.platformLabel ? row.platformLabel.value : '',
        cover: row.image ? '/api/arcade/cover?src=commons&id=' + encodeURIComponent(row.image.value) : '',
        source: 'wikidata',
      });
    } else if (!byId.get(id).platform && row.platformLabel) {
      byId.get(id).platform = row.platformLabel.value;
    }
  }
  const rows = ids.map((id) => byId.get(id)).filter(Boolean);
  return rows.length ? rows : fallback;
}

export default async function handler(req, res) {
  if (!methodOk(req, res)) return;
  const q = cleanQuery(query(req).get('q'));
  if (q.length < 2) return send(res, 200, JSON.stringify({ source: 'none', results: [] }), 'application/json; charset=utf-8', 'public, max-age=60');
  try {
    const payload = await cached('search:' + q.toLowerCase(), 10 * 60e3, async () => {
      let source = 'wikidata';
      let results = null;
      try { results = await igdbSearch(q); } catch { results = null; }
      if (results) source = 'igdb';
      else results = await wikidataSearch(q);
      return { source, credit: source === 'igdb' ? 'Game data and covers from IGDB.' : 'Game data from Wikidata.', results };
    });
    send(res, 200, JSON.stringify(payload), 'application/json; charset=utf-8', 'public, max-age=300');
  } catch {
    fail(res, 502);
  }
}
