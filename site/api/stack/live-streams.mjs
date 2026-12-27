// VT-M5 STREAMS bank: who is live on Twitch. Fixed upstream query. Optional check is a list of logins.
import { fail, methodOk, query, send } from './_util.mjs';

const TW_GQL = 'https://gql.twitch.tv/gql';
const TW_CID = 'kimne78kx3ncx6brgo4mv6wki5h1ko';
const LIVE_TTL = 90e3, PER_TAG = 6;
const NODE = 'title viewersCount broadcaster { login displayName }';
const NOT_GAMING = /^(just chatting|slots|virtual casino|casino|poker|pools, hot tubs(,| and) beaches|asmr|irl|talk shows & podcasts|travel & outdoors|food & drink|music|art|makers & crafting|sports|special events|always on|software and game development|science & technology|games \+ demos|crypto|politics|fitness & health|animals, aquariums, and zoos|beauty & body art|tabletop rpgs?)$/i;
const LOGIN = /^[a-z0-9_]{3,30}$/i;
const FEATURED = ['xqc', 'zackrawrr'];
const FEATURED_CODE_CATS = /^(software and game development|just chatting|science & technology|art)$/i;
const FEATURED_CODE_TITLE = /cod(e|ing|er)|vibe|prompt|slop|\bai\b|\bdev\b|game[- ]?dev|program|software|swarm/i;

async function twGql(gql) {
  const r = await fetch(TW_GQL, { method: 'POST', headers: { 'Client-ID': TW_CID, 'Content-Type': 'application/json' }, body: JSON.stringify([{ query: gql }]), signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error('twitch ' + r.status);
  const j = (await r.json())?.[0];
  if (!j?.data) throw new Error('twitch gql');
  return j.data;
}
const clean = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
function pick(node, category, tag) {
  const login = node?.broadcaster?.login;
  if (!LOGIN.test(login || '')) return null;
  return { id: 'tw-' + login.toLowerCase(), name: clean(node.broadcaster.displayName || login, 28), title: clean(node.title, 120), category: clean(category, 48), viewers: Math.max(0, node.viewersCount | 0), kind: 'twitch', channel: login.toLowerCase(), login: login.toLowerCase(), game: clean(category, 48), tag, live: true };
}
async function codingStreams() {
  const d = await twGql('query { a: game(name: "Software and Game Development") { streams(first: 30, options: { broadcasterLanguages: [EN] }) { edges { node { ' + NODE + ' } } } } b: game(name: "Science & Technology") { streams(first: 20, options: { broadcasterLanguages: [EN] }) { edges { node { ' + NODE + ' } } } } }');
  const out = [], seen = new Set();
  for (const e of d.a?.streams?.edges || []) { const c = pick(e.node, 'Software and Game Development', 'CODE'); if (c && !seen.has(c.id)) { seen.add(c.id); out.push(c); } }
  const dev = /\b(cod(e|ing|er)|dev|devs|develop\w*|program\w*|ai|llm|rust|python|javascript|typescript|web|app|engine|linux|hack\w*|build\w*|software)\b/i;
  for (const e of d.b?.streams?.edges || []) {
    if (out.length >= PER_TAG) break;
    if (!dev.test(e.node?.title || '')) continue;
    const c = pick(e.node, 'Science & Technology', 'CODE'); if (c && !seen.has(c.id)) { seen.add(c.id); out.push(c); }
  }
  return out.sort((x, y) => y.viewers - x.viewers).slice(0, PER_TAG);
}
async function gamingStreams(skip) {
  const top = await twGql('query { games(first: 30, options: { sort: VIEWER_COUNT }) { edges { node { name } } } }');
  const games = (top.games?.edges || []).map(e => e.node?.name).filter(n => n && !NOT_GAMING.test(n) && !/casino|slot|poker|gambl/i.test(n)).slice(0, 12);
  if (!games.length) return [];
  const q = 'query { ' + games.map((g, i) => 'g' + i + ': game(name: ' + JSON.stringify(g) + ') { name streams(first: 3, options: { broadcasterLanguages: [EN] }) { edges { node { ' + NODE + ' } } } }').join(' ') + ' }';
  const d = await twGql(q);
  const all = [];
  games.forEach((_, i) => { const g = d['g' + i]; for (const e of g?.streams?.edges || []) { const c = pick(e.node, g.name, 'GAME'); if (c && !skip.has(c.id)) all.push(c); } });
  all.sort((x, y) => y.viewers - x.viewers);
  const out = [], seen = new Set(), perGame = new Map();
  for (const pass of [1, 2]) for (const c of all) {
    if (out.length >= PER_TAG || seen.has(c.id) || (perGame.get(c.category) || 0) >= pass) continue;
    seen.add(c.id); perGame.set(c.category, (perGame.get(c.category) || 0) + 1); out.push(c);
  }
  return out;
}
async function featuredStreams() {
  const d = await twGql('query { ' + FEATURED.map((l, i) => 'f' + i + ': user(login: ' + JSON.stringify(l) + ') { displayName stream { title viewersCount game { name } } }').join(' ') + ' }');
  const out = [];
  FEATURED.forEach((l, i) => {
    const u = d['f' + i], st = u?.stream;
    if (!st) return;
    const category = st.game?.name || '';
    const isCode = FEATURED_CODE_CATS.test(category.trim()) || FEATURED_CODE_TITLE.test(st.title || '');
    const c = pick({ title: st.title, viewersCount: st.viewersCount, broadcaster: { login: l, displayName: u?.displayName || l } }, category, isCode ? 'CODE' : 'GAME');
    if (c) out.push({ ...c, featured: true });
  });
  return out;
}
async function discoverLive() {
  const [code, gameTop, feat] = await Promise.allSettled([codingStreams(), gamingStreams(new Set()), featuredStreams()]);
  let coding = code.status === 'fulfilled' ? code.value : [];
  let gaming = gameTop.status === 'fulfilled' ? gameTop.value : [];
  const featured = feat.status === 'fulfilled' ? feat.value : [];
  const featIds = new Set(featured.map(c => c.id));
  coding = [...featured.filter(c => c.tag === 'CODE'), ...coding.filter(c => !featIds.has(c.id))].slice(0, PER_TAG);
  const ids = new Set(coding.map(c => c.id));
  gaming = [...featured.filter(c => c.tag === 'GAME'), ...gaming.filter(c => !featIds.has(c.id))].filter(c => !ids.has(c.id)).slice(0, PER_TAG);
  if (!coding.length && !gaming.length) throw new Error('no live streams');
  const channels = [];
  for (let i = 0; i < Math.max(coding.length, gaming.length); i++) { if (coding[i]) channels.push(coding[i]); if (gaming[i]) channels.push(gaming[i]); }
  const streams = channels.map(c => ({ login: c.channel, name: c.name, kind: c.tag === 'CODE' ? 'code' : 'game', live: c.live !== false, viewers: c.viewers | 0, game: c.category || '', title: c.title || '' }));
  return {
    updatedAt: new Date().toISOString(),
    channels,
    streams,
    counts: {
      codeLive: streams.filter(x => x.kind === 'code' && x.live).length,
      gameLive: streams.filter(x => x.kind === 'game' && x.live).length,
      totalViewers: streams.reduce((n, x) => n + (x.live ? x.viewers : 0), 0),
    },
  };
}
let liveCache = null, livePending = null;
function refreshLive() {
  livePending ||= discoverLive().then(v => { liveCache = { at: Date.now(), v }; return v; }).finally(() => { livePending = null; });
  return livePending;
}
async function checkStatus(raw) {
  const logins = [...new Set(String(raw || '').toLowerCase().split(',').filter(l => LOGIN.test(l)))].slice(0, 12);
  if (!logins.length) return { status: {}, statusDetail: {} };
  const d = await twGql('query { ' + logins.map((l, i) => 'u' + i + ': user(login: ' + JSON.stringify(l) + ') { displayName stream { title viewersCount game { name } } }').join(' ') + ' }');
  const statusDetail = Object.fromEntries(logins.map(l => { const u = d['u' + logins.indexOf(l)], st = u?.stream; return [l, { login: l, name: clean(u?.displayName || l, 28), live: !!st, viewers: Math.max(0, st?.viewersCount | 0), game: clean(st?.game?.name, 48), title: clean(st?.title, 120) }]; }));
  return { status: Object.fromEntries(logins.map(l => [l, !!d['u' + logins.indexOf(l)]?.stream])), statusDetail };
}

export default async function handler(req, res) {
  if (!methodOk(req, res)) return;
  let body, stale = false;
  if (liveCache && Date.now() - liveCache.at < LIVE_TTL) body = liveCache.v;
  else if (liveCache) { body = liveCache.v; stale = true; refreshLive().catch(() => {}); }
  else {
    try { body = await refreshLive(); }
    catch { if (liveCache) { body = liveCache.v; stale = true; } }
  }
  if (!body) return fail(res, 502);
  let out = stale ? { ...body, stale: true } : body;
  const check = query(req).get('check');
  if (check) { try { out = { ...out, ...(await checkStatus(check)) }; } catch { /* keep last known list */ } }
  send(res, 200, JSON.stringify(out), 'application/json; charset=utf-8');
}
