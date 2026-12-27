// 0.7.3 World Radio: an 80s/90s hi-fi receiver faceplate (model badge, STEREO/TUNED/AUTO/MEMORY lamps, smoked-glass window with a backlit
// dial and VFD segments, chrome-bezel VU meters, machined knobs, piano keys: MEMORY 1-6, BAND, SCAN, MUTE, SLEEP, transport).
// 0.7.1 World Radio: a proper receiver. TUNING knob + SIGNAL meter | country box + dial over a dot-matrix display | LEVEL meter + VOLUME knob,
// with a player-deck transport (PREV · hero PLAY/PAUSE · NEXT) underneath. Live stations from the open Radio Browser directory
// (radio-browser.info: free, keyless). RADIO plays HTTPS streams through plain <audio>. MODE switches to LINK / YT (YouTube IFrame API + native <audio>).
// Meters: when a stream sends CORS headers it is played through a Web Audio analyser and the LEVEL needle follows the real signal; any other
// stream plays untouched (never routed through Web Audio, which would mute it) and the needle follows a simulated level.
// 0.7.37: the EQ key flips this faceplate into a 10-band graphic equalizer. Filters run on the CORS path only; a station
// that blocks processing keeps playing on the plain element and the EQ reads BYPASS. No stream relay.
import { h, bus, clamp, setChip } from '../util.js';
import { wxGet, wxNeed, wxBoth, wxSub, wxIcon, wxTone, WX_TEXT } from '../wx.js';
import { loadRegistry, loadSkin, mountSkin, MODES, skinSubtitle } from './radio-skin.js';
import { parseLink, createLinkPlayer } from './radio-link.js';

export const meta = { title: 'KP Radio', full: 'KarPage World Radio', serial: 'RAD-0006', chip: true };
const KEY = 'omakardeck.radio.v1';
const HOSTS = ['de1', 'de2', 'fi1'].map(s => 'https://' + s + '.api.radio-browser.info');   // official mirrors (all.api.radio-browser.info lists them)
const MAX = 40, POOL = 120, TIMEOUT = 9000, SKIPS = 6, CORS_WAIT = 3500;
const FLAGS = new URL('../../flags/', import.meta.url);   // 0.7.1: ./flags/<iso>.svg (or .png for the detailed ones) + countries.json, loaded lazily
const SPEECH = /\b(news|talk|politic\w*|sports?|podcast|comedy|information|public radio|npr|bbc world)\b/i;
const ADULT = /\b(erotic\w*|sex\w*|xxx|adult|porn\w*|nsfw)\b/i;
// Display name: no bitrate / codec suffixes (the meta line has them), long names cut at their first separator.
export function tidy(n) {
  n = n.replace(/\s*\(?\b\d{2,3}\s?k(bps)?\b(\s*(mp3|aac\+?|ogg|opus|flac))?\)?/gi, '').replace(/\s+(mp3|aac\+?|ogg|opus|flac)\s*$/i, '').trim();
  if (n.length > 40) { const c = n.split(/\s[-|–@:]\s|:\s|,\s/)[0].trim(); if (c.length >= 6) n = c; }
  return n.length > 48 ? n.slice(0, 47).trim() + '…' : n;
}
const NAMES = new Intl.DisplayNames(['en'], { type: 'region' });
const cname = cc => { try { return NAMES.of(cc) || cc; } catch { return cc; } };

let host = Math.floor(Math.random() * HOSTS.length);
async function api(path) {
  for (let i = 0; i < HOSTS.length; i++) {
    const base = HOSTS[(host + i) % HOSTS.length];
    try {
      const r = await fetch(globalThis.__kpStackWx ? '/api/stack/kp/rb?host=' + HOSTS.indexOf(base) + '&path=' + encodeURIComponent(path) : base + path, { signal: AbortSignal.timeout(8000), cache: 'force-cache' });
      if (r.ok) { host = (host + i) % HOSTS.length; return await r.json(); }
    } catch {}
  }
  throw new Error('Radio directory unreachable');
}
const cache = (k, fn) => async () => {
  try { const v = JSON.parse(sessionStorage.getItem(k)); if (v) return v; } catch {}
  const v = await fn(); try { sessionStorage.setItem(k, JSON.stringify(v)); } catch {} return v;
};
export const countries = cache('okd.radio.cty', async () => (await api('/json/countries?hidebroken=true'))
  .filter(c => /^[A-Z]{2}$/.test(c.iso_3166_1) && c.stationcount >= 5)
  .map(c => ({ cc: c.iso_3166_1, n: c.stationcount, name: cname(c.iso_3166_1) }))
  .sort((a, b) => a.name.localeCompare(b.name)));
// { US: [capital, IANA zone, main language, 1 if its flag is a png] }  (8 KB, shipped with the deck)
let metaP;
const countryMeta = () => metaP ||= fetch(new URL('countries.json', FLAGS)).then(r => r.json()).catch(() => ({}));
const flagUrl = (cc, M) => new URL(cc.toLowerCase() + (M?.[cc]?.[3] ? '.png' : '.svg'), FLAGS).href;
// Top stations by popularity, music only, HTTPS only, no HLS, last check OK, one entry per name.
export function pick(list) {
  const out = [], seen = new Set();
  for (const s of list) {
    const url = [s.url_resolved, s.url].find(u => /^https:\/\//i.test(u || ''));
    if (!url || s.hls || !s.lastcheckok) continue;
    const name = (s.name || '').replace(/\s+/g, ' ').trim();
    if (!name || SPEECH.test(s.tags || '') || SPEECH.test(name) || ADULT.test(name + ' ' + (s.tags || ''))) continue;
    const k = name.toLowerCase().replace(/\b(hd|opus|aac\+?|mp3|ogg|flac|\d+\s?k(bps)?)\b|[^a-z0-9]/g, '');
    if (seen.has(k)) continue; seen.add(k);
    out.push({ id: s.stationuuid, name: tidy(name) || name, url, city: (s.state || '').trim(), codec: (s.codec || '').toUpperCase(), kbps: s.bitrate || 0, lang: (s.language || '').split(',')[0].trim(), votes: s.votes || 0, clicks: s.clickcount || 0,
      tag: (s.tags || '').split(',').map(t => t.trim()).find(t => t && t.length <= 14 && !/^\d/.test(t)) || '', tags: (s.tags || '').toLowerCase().slice(0, 200) });
    if (out.length >= POOL) break;
  }
  return out;
}
// 0.7.3 BAND keys: genre filters over Radio Browser tags (and the name). ALL is the plain top 40.
export const BANDS = [['ALL', null], ['POP', /\bpop\b|\bhits?\b|top ?40|chart|charts|\bcontemporary\b/], ['ROCK', /rock|metal|punk|alternative|indie|grunge/], ['JAZZ', /jazz|blues|swing|\bsoul\b|funk|bossa/], ['ELEC', /electro|electronic|house|techno|trance|\bdance\b|edm|ambient|lounge|chill|drum.?n.?bass|dubstep|synth/], ['FOLK', /folk|country|acoustic|traditional|celtic|bluegrass|americana|ethnic|\bworld\b/]];
export const bandList = (pool, b) => { const re = BANDS[b]?.[1]; return (re ? pool.filter(s => re.test((s.tags || s.tag || '') + ' ' + s.name.toLowerCase())) : pool).slice(0, MAX); };
const stations = cc => cache('okd.radio.st3.' + cc, async () => pick(await api('/json/stations/bycountrycodeexact/' + cc + '?hidebroken=true&order=clickcount&reverse=true&limit=160')))();

const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return { cc: /^[A-Z]{2}$/.test(v?.cc) ? v.cc : 'US', id: typeof v?.id === 'string' ? v.id.slice(0, 64) : '', vol: Number.isInteger(v?.vol) ? clamp(v.vol, 0, 100) : 70, band: Number.isInteger(v?.band) ? clamp(v.band, 0, BANDS.length - 1) : 0 }; } catch { return { cc: 'US', id: '', vol: 70, band: 0 }; } };

// Hi-fi knob (TUNING and VOLUME): knurled aluminium skirt, spun-metal cap, lit indicator dot. Pure CSS; --a rotates the cap.
const knobFace = () => [h('i', { class: 'rk-ring', 'aria-hidden': 'true' }), h('i', { class: 'rk-skirt', 'aria-hidden': 'true' }, h('i', { class: 'rk-cap' }, h('i', { class: 'rk-dot' })))];

// ---- VU meter (0.7.3): backlit amber face behind glass in a chrome bezel. Circular scale from a pivot inside the face, the needle is never
//      longer than the scale radius and the whole face is clipped, so nothing can leave the face at any size. Flat faces get a wider swing. v = 0..1 ----
const f1 = n => n.toFixed(1);
let mtrSeq = 0;
export function meter(label, centre, marks, redFrom) {
  const S = (t, a, txt) => { const e = h('svg:' + t, a); if (txt != null) e.textContent = txt; return e; };
  const svg = h('svg:svg', { class: 'vu-svg', viewBox: '0 0 120 100', 'aria-hidden': 'true', focusable: 'false' });
  const el = h('div', { class: 'hf-mtr', role: 'img', 'aria-label': label + ' meter' }, h('div', { class: 'hf-face' }, svg, h('i', { class: 'vu-glass', 'aria-hidden': 'true' })));
  const id = 'vuc' + (++mtrSeq);
  let ndl = null, cur = 0, span = 47;
  const draw = () => {
    const face = el.firstChild, w = face.clientWidth, hh = face.clientHeight; if (!w || !hh) return;
    const H = Math.max(36, 120 * hh / w), py = H - 6;
    svg.setAttribute('viewBox', '0 0 120 ' + f1(H));
    const R = Math.min(57 / Math.sin(47 * Math.PI / 180), py - 9);
    span = Math.min(64, Math.asin(Math.min(1, 55 / R)) * 180 / Math.PI);
    const P = (a, r) => [60 + Math.sin(a * Math.PI / 180) * r, py - Math.cos(a * Math.PI / 180) * r];
    const arc = (a0, a1, r) => { const p = P(a0, r), q = P(a1, r); return 'M' + f1(p[0]) + ' ' + f1(p[1]) + ' A' + f1(r) + ' ' + f1(r) + ' 0 0 1 ' + f1(q[0]) + ' ' + f1(q[1]); };
    const at = i => -span + i * 2 * span / (marks.length - 1);
    const numFs = clamp(R * .15, 7, 10.5);
    const defs = S('defs', {}, null), cp = S('clipPath', { id: id }, null); cp.append(S('rect', { x: 0, y: 0, width: 120, height: f1(H) })); defs.append(cp);
    const g = S('g', { 'clip-path': 'url(#' + id + ')' }, null);
    g.append(S('path', { d: arc(at(redFrom), span, R - 1.2), class: 'red' }), S('path', { d: arc(-span, span, R - 3), class: 'arc' }));
    for (let i = 0; i < marks.length; i++) {
      const a = at(i), p = P(a, R), q = P(a, R - 6.5), t = P(a, R - 9 - numFs * .7);
      g.append(S('line', { class: i >= redFrom ? 'mj hot' : 'mj', x1: f1(p[0]), y1: f1(p[1]), x2: f1(q[0]), y2: f1(q[1]) }), S('text', { class: i >= redFrom ? 'num hot' : 'num', x: f1(t[0]), y: f1(t[1] + numFs * .36), 'font-size': f1(numFs) + 'px' }, marks[i]));
      if (i < marks.length - 1) for (let k = 1; k <= 3; k++) { const b = a + k * (at(i + 1) - a) / 4, m = P(b, R - 3), n = P(b, R - 5.5); g.append(S('line', { class: b >= at(redFrom) ? 'mn hot' : 'mn', x1: f1(m[0]), y1: f1(m[1]), x2: f1(n[0]), y2: f1(n[1]) })); }
    }
    const cy = py - R * .42;
    g.append(S('text', { class: 'vc', x: 60, y: f1(cy), 'font-size': f1(clamp(R * .2, 9, 15)) + 'px' }, centre));
    g.append(S('text', { class: 'vlab', x: 5, y: f1(H - 3.5), 'font-size': f1(clamp(R * .1, 5.5, 7)) + 'px' }, label));
    ndl = S('g', { class: 'ndl' }, null);
    const L = R - 1.5;
    ndl.append(S('line', { class: 'nsh', x1: 61.4, y1: f1(py + 1.6), x2: 61.4, y2: f1(py - L + 1.6) }), S('line', { class: 'nb', x1: 60, y1: f1(py), x2: 60, y2: f1(py - L) }));
    ndl.style.transformOrigin = '60px ' + f1(py) + 'px';
    g.append(ndl, S('rect', { class: 'hubh', x: 38, y: f1(py - 1.5), width: 44, height: 12 }), S('circle', { class: 'hub', cx: 60, cy: f1(py), r: 4.4 }));
    svg.replaceChildren(defs, g);
    apply();
  };
  const apply = () => { if (ndl) ndl.style.transform = 'rotate(' + (-span + clamp(cur, 0, 1) * 2 * span).toFixed(2) + 'deg)'; };
  new ResizeObserver(draw).observe(el);
  return { el, set: v => { cur = v; apply(); } };
}

const fmtT = s => { s = Math.floor(s); const m = Math.floor(s / 60); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const ICON = {
  play: () => h('svg:svg', { class: 'rk-ic', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('svg:path', { d: 'M6 3.5 20 12 6 20.5Z' })),
  pause: () => h('svg:svg', { class: 'rk-ic', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('svg:path', { d: 'M5 3.5h5v17H5zM14 3.5h5v17h-5z' })),
  prev: () => h('svg:svg', { class: 'rk-ic', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('svg:path', { d: 'M5 4h2.6v16H5zM20 4v16L9 12z' })),
  next: () => h('svg:svg', { class: 'rk-ic', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('svg:path', { d: 'M16.4 4H19v16h-2.6zM4 4l11 8L4 20z' })),
};

export function mount(body, { panel, stack = null }) {
  const layer = stack?.layer || document.body;   // ST-M5: pickers live inside the unit's shadow root
  const active = () => (layer.activeElement ?? document.activeElement);
  const st = load();
  const SKIN_KEY = 'omakardeck.radio.skin.v1';
  const radioApp = document.documentElement.dataset.app === 'radio';
  const RADIO_SKIN = 'unit-07';
  const DECK_SKIN = 'rack';
  const SKIN_RE = /^[a-z0-9-]{1,32}$/;
  const readSavedSkin = () => { try { const v = localStorage.getItem(SKIN_KEY); return v && SKIN_RE.test(v) ? v : ''; } catch { return ''; } };
  const savedSkin = readSavedSkin();
  // 0.7.69: UNIT-09 PLAY cap shows PLAY when stopped and PAUSE while playing. Desktop /deck stays on RACK. Mobile /deck uses one skin dropdown. /radio is unchanged.
  const deckMobile = () => {
    if (radioApp) return false;
    const rootEl = document.documentElement;
    return rootEl.dataset.layout === 'mobile' || innerWidth <= 760 || Math.min(innerWidth, innerHeight) <= 520;
  };
  const deckRackOnly = () => !radioApp && !deckMobile();
  let skinId = radioApp ? (savedSkin && savedSkin !== 'rack' ? savedSkin : RADIO_SKIN) : (deckRackOnly() ? DECK_SKIN : (savedSkin || DECK_SKIN));
  let skinMenuOpen = false;
  let skinReg = { skins: [
    { id: 'rack', name: 'RACK', kind: 'builtin', sub: 'DECK MODULE' },
    { id: 'unit-07', name: 'UNIT-07', kind: 'hardware', sub: 'OLIVE FIELD' },
    { id: 'unit-08', name: 'UNIT-08', kind: 'hardware', sub: 'TITANIUM HI-FI' },
    { id: 'unit-09', name: 'UNIT-09', kind: 'hardware', sub: "NAVAL'S 1943 WILLYS" }
  ] };
  let powered = document.documentElement.dataset.app !== 'radio', knobMode = 'TUNE', memSel = 0, skinUi = null, skinSync = () => {};
  const qs0 = new URLSearchParams(location.search);
  let srcMode = qs0.get('mode') === 'raptor' ? 'raptor' : 'radio';
  const LKEY = 'omakardeck.radio.links.v1';
  const pins = (() => { try { const v = JSON.parse(localStorage.getItem(LKEY)); return Array.from({ length: 4 }, (_, i) => { const p = v?.[i]; return p && typeof p.url === 'string' ? { url: String(p.url).slice(0, 240), title: String(p.title || '').slice(0, 80), kind: p.kind === 'yt' ? 'yt' : 'stream', id: typeof p.id === 'string' ? p.id.slice(0, 16) : '' } : null; }); } catch { return [null, null, null, null]; } })();
  let curLink = null, pinSel = 0, linkPlayer = null;
  const chipEl = panel.querySelector('.chip-st');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const aPlain = h('audio', { preload: 'none' }), aCors = h('audio', { preload: 'none' }); aCors.crossOrigin = 'anonymous';
  const viaStack = u => u; // /radio plays HTTPS station streams directly; no stream proxy
  let au = aPlain, ctx = null, an = null, anBuf = null, freqBuf = null, anL = null, anR = null, bufL = null, bufR = null, useAn = false;
  let eqLive = false;   // EQ painters are ready (set at boot)
  let list = [], idx = 0, cty = [], M = {}, playing = false, everPlayed = false, mode = 'standby', skips = 0, tmo = 0, deb = 0, tok = 0, failed = new Set();
  const corsMap = (() => { try { return JSON.parse(sessionStorage.getItem('okd.radio.cors')) || {}; } catch { return {}; } })();
  const hostOf = u => { try { return new URL(u).host; } catch { return u; } };
  const markCors = (u, ok) => { corsMap[hostOf(u)] = ok; try { sessionStorage.setItem('okd.radio.cors', JSON.stringify(corsMap)); } catch {} };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ cc: st.cc, id: list[idx]?.id || st.id, vol: st.vol, band: st.band })); } catch {} };

  // ---- FACEPLATE strip: model badge, indicator lamps, key legend ----
  const ind = t => h('span', { class: 'hf-ind' }, h('i', { 'aria-hidden': 'true' }), t);
  const indSt = ind('STEREO'), indTu = ind('TUNED'), indAu = ind('AUTO'), indMe = ind('MEMORY');
  const strip = h('div', { class: 'hf-strip' },
    h('span', { class: 'hf-badge' }, h('b', null, 'OMA'), h('i', null, 'SA-0006'), h('span', { class: 'hf-d1' }, 'QUARTZ SYNTHESIZER DIGITAL TUNER'), h('span', { class: 'hf-d2' }, '40-STATION MEMORY')),
    h('span', { class: 'hf-inds' }, indSt, indTu, indAu, indMe),
    h('span', { class: 'hf-hint' }, ...['SPACE PLAY', '←→ TUNE', '↑↓ VOL', 'S STATIONS', 'C COUNTRY', '1–6 MEMORY · ⇧ STORE', 'B BAND', 'A SCAN', 'U MUTE', 'Z SLEEP'].map(t => h('span', null, t))));

  // ---- DISPLAY WINDOW: backlit dial across the top; under it the COUNTRY segment and the station VFD ----
  const seg = (ghost, cls) => { const live = h('span', { class: 'live' }); return [h('span', { class: 'dseg seg7 ' + (cls || '') }, h('span', { class: 'ghost', 'aria-hidden': 'true' }, ghost), live), live]; };
  const flag = h('img', { class: 'hf-flag', alt: '', width: 24, height: 18, decoding: 'async' });
  const cCode = h('b', { class: 'hf-cc' }, st.cc), cName = h('b', { class: 'hf-cn', 'aria-hidden': 'true' }), iCap = h('span', { class: 'hf-cap' });
  let tLive, tAp; const [iTime, tl0] = seg(stack ? '88:88' : '88:88:88', 'hf-time');   /* ST-M5 shows hours and minutes only */ tLive = tl0; tAp = h('small', { class: 'hf-ap' });
  const cWx = h('span', { class: 'hf-wx', hidden: true });
  const cBtn = h('button', { class: 'hf-cbtn', type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-keyshortcuts': 'C', 'aria-label': 'Country: ' + cname(st.cc) + '. Enter or C to choose' },
    h('span', { class: 'hf-c1' }, flag, cCode, cName), iCap, h('span', { class: 'hf-c2' }, iTime, tAp), cWx);
  const cPrev = h('button', { class: 'hf-sq', type: 'button', 'aria-label': 'Previous country' }, '◀');
  const cNext = h('button', { class: 'hf-sq', type: 'button', 'aria-label': 'Next country' }, '▶');
  const cBox = h('div', { class: 'hf-cseg' }, h('span', { class: 'hf-cnav' }, cPrev, cNext), cBtn);
  const lamp = h('i', { class: 'rd-lamp' }), stTxt = h('span', { class: 'rd-st' }, 'STANDBY');
  const [chSeg, chLive] = seg('88', 'hf-chn'), chTot = h('small', null, '/40');
  const ixEl = h('span', { class: 'hf-ch' }, h('small', null, 'CH'), chSeg, chTot);
  const drums = (a, b) => { chLive.textContent = a === '--' ? '' : a; chTot.textContent = '/' + b; ixEl.setAttribute('aria-label', 'Channel ' + a + ' of ' + b); };
  const mqIn = h('span', { class: 'rd-mqi' }), mq = h('div', { class: 'rd-mq', 'aria-live': 'polite' }, mqIn);
  // v3: station arrows flanking the name (phone layout only; CSS hides them elsewhere)
  const swKey = (d, cls, aria) => h('button', { class: 'rd-sw ' + cls, type: 'button', tabindex: '-1', 'aria-label': aria }, d < 0 ? '\u25C2' : '\u25B8');
  const dPrev = swKey(-1, 'sw-p', 'Previous station'), dNext = swKey(1, 'sw-n', 'Next station');
  const mqRow = h('div', { class: 'rd-mqrow' }, dPrev, mq, dNext);
  const metaEl = h('div', { class: 'rd-meta' }, '—');
  const infoEl = h('div', { class: 'rd-info', 'aria-live': 'off' }, '\u00a0');
  const scale = h('div', { class: 'rd-scale', 'aria-hidden': 'true' }), needle = h('i', { class: 'rd-needle' });
  const nums = h('div', { class: 'rd-nums', 'aria-hidden': 'true' });
  const dsrc = h('span', { class: 'rd-dsrc' }, 'TOP 40');
  const dialWin = h('div', { class: 'rd-dial' }, h('span', { class: 'rd-dlab' }, 'CH'), nums, scale, h('div', { class: 'rd-track' }, needle), dsrc);
  const sHint = h('span', { class: 'rd-shint', 'aria-hidden': 'true' }, '\u25BE STATIONS');
  const vfd = h('div', { class: 'rd-vfd' }, h('div', { class: 'rd-top' }, h('span', { class: 'rd-stat' }, lamp, stTxt), h('span', { class: 'sp' }), sHint, ixEl), mqRow, metaEl, infoEl);
  const glass = h('div', { class: 'hf-glass' }, dialWin, h('div', { class: 'hf-vrow' }, cBox, vfd));

  // ---- KNOBS + METERS ----
  const tune = h('button', { class: 'rd-knob rd-tune', type: 'button', 'aria-label': 'Tuning: next station (Shift or Left arrow for previous)', 'aria-keyshortcuts': 'Enter Space ArrowRight ArrowLeft' }, ...knobFace());
  // 0.7.5 phone knob scales (CSS shows them on the phone layout only): channel ticks round TUNING, level ticks round VOLUME
  const pol = (a, r) => { const t = a * Math.PI / 180; return [(50 + r * Math.sin(t)).toFixed(1), (50 - r * Math.cos(t)).toFixed(1)]; };
  const rtick = (a, r1, r2) => { const [x1, y1] = pol(a, r1), [x2, y2] = pol(a, r2); return h('svg:line', { x1, y1, x2, y2 }); };
  const rLab = (t, x) => h('svg:text', { x, y: 89, 'text-anchor': 'middle' }, t);   // preview Dec 15: end labels moved up, off the bottom rim
  const tG = h('svg:g'), tLo = rLab('', 28), tHi = rLab('', 72);
  const tRing = h('svg:svg', { class: 'rk-scale rs-t', viewBox: '0 0 100 100', 'aria-hidden': 'true' }, tG, tLo, tHi);
  const vTicks = Array.from({ length: 21 }, (_, i) => rtick(-135 + 13.5 * i, 48, i % 2 ? 42 : 38));
  const vRing = h('svg:svg', { class: 'rk-scale rs-v', viewBox: '0 0 100 100', 'aria-hidden': 'true' }, h('svg:g', null, ...vTicks), rLab('MIN', 28), rLab('MAX', 72));
  const tBox = h('div', { class: 'hf-kcol hf-tcol' }, h('span', { class: 'hf-recess' }, tRing, tune), h('span', { class: 'hf-lab' }, h('i', null, '◂'), 'TUNING', h('i', null, '▸')));
  const sig = meter('SIGNAL', 'S', ['1', '3', '5', '7', '9', '+30'], 4), lvl = meter('LEVEL', 'VU', ['−20', '−10', '−5', '−3', '0', '+3'], 4);
  const sCol = h('div', { class: 'hf-mcol hf-scol' }, sig.el), lCol = h('div', { class: 'hf-mcol hf-lcol' }, lvl.el);
  const kval = h('span', { class: 'kval dseg' }, String(st.vol));
  const vol = h('div', { class: 'rd-knob rd-vol', role: 'slider', tabindex: '0', 'aria-label': 'Volume (Up / Down arrows, wheel or drag)', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-keyshortcuts': 'ArrowUp ArrowDown' }, ...knobFace());
  const vBox = h('div', { class: 'hf-kcol hf-vcol' }, h('span', { class: 'hf-recess' }, vRing, vol), h('span', { class: 'hf-lab' }, 'VOLUME', kval));

  // ---- KEYS: piano keys with inset LEDs. MEMORY 1-6 · BAND · SCAN / MUTE / SLEEP · PREV / PLAY / NEXT ----
  const key = (txt, cls, aria, kbd) => h('button', { class: 'hf-key' + (cls ? ' ' + cls : ''), type: 'button', 'aria-label': aria, ...(kbd ? { 'aria-keyshortcuts': kbd } : {}) }, h('i', { class: 'led', 'aria-hidden': 'true' }), h('span', { class: 'kt' }, txt));
  const grp = (title, cls, ...kids) => h('div', { class: 'hf-grp ' + cls }, h('span', { class: 'hf-glab' }, title), h('div', { class: 'hf-keys' }, ...kids));
  const pKeys = [1, 2, 3, 4, 5, 6].map(n => key(String(n), 'k-mem', 'Memory ' + n, String(n) + ' Shift+' + n));
  const bKeys = BANDS.map(([n], i) => { const k = key(n, 'k-band', 'Band ' + n, 'B'); k.setAttribute('aria-pressed', String(i === st.band)); return k; });
  const modeK = key('MODE', 'k-fn k-mode', 'Mode: switch Radio and Link / YT'); modeK.setAttribute('aria-pressed', String(srcMode === 'raptor'));
  const scanK = key('SCAN', 'k-fn', 'Scan: play each station for 8 seconds (A)', 'A'); scanK.setAttribute('aria-pressed', 'false');
  const muteK = key('MUTE', 'k-fn', 'Mute (U)', 'U'); muteK.setAttribute('aria-pressed', 'false');
  const sleepK = key('SLEEP', 'k-fn', 'Sleep timer: off (Z cycles 15 / 30 / 60 min)', 'Z'); sleepK.setAttribute('aria-pressed', 'false');
  const eqK = key('EQ', 'k-fn k-eq', 'Equalizer: open the 10-band EQ (E)', 'E'); eqK.setAttribute('aria-pressed', 'false');
  const [sleepSeg, sleepLive] = seg('88', 'hf-slp'), sleepU = h('small', null, 'OFF');
  const pIcon = h('span', { class: 'pp-ic' }, ICON.play()), pTxt = h('span', { class: 'kt' }, 'PLAY');
  const pp = h('button', { class: 'hf-key k-hero', type: 'button', 'aria-pressed': 'false', 'aria-keyshortcuts': 'Space' }, h('i', { class: 'led', 'aria-hidden': 'true' }), pIcon, pTxt);
  const prev = h('button', { class: 'hf-key k-tr', type: 'button', 'aria-label': 'Previous station' }, h('i', { class: 'led', 'aria-hidden': 'true' }), ICON.prev());
  const next = h('button', { class: 'hf-key k-tr', type: 'button', 'aria-label': 'Next station' }, h('i', { class: 'led', 'aria-hidden': 'true' }), ICON.next());
  const flash = k => { k.classList.remove('hit'); void k.offsetWidth; k.classList.add('hit'); setTimeout(() => k.classList.remove('hit'), 220); };
  const [elapsed, elLive] = seg('88:88:88', 'rd-el'); elLive.textContent = '00:00:00';
  const onair = h('span', { class: 'rd-oa' }, 'STANDBY');
  // 0.7.4 SELECT keys: labelled piano keys that open the country / station pickers (the glass segments are clickable too)
  const selKey = (txt, cls, aria, kbd, kv) => h('button', { class: 'hf-key k-sel ' + cls, type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-label': aria, 'aria-keyshortcuts': kbd }, h('i', { class: 'led', 'aria-hidden': 'true' }), h('span', { class: 'kt' }, '\u25BE ' + txt), kv, h('small', { class: 'kk', 'aria-hidden': 'true' }, kbd));
  const kvCt = h('span', { class: 'kv-t' }), kvSt = h('span', { class: 'kv-t' });
  const kvC = h('small', { class: 'kv', 'aria-hidden': 'true' }, kvCt, h('span', { class: 'kv-a' }, '\u25BE')), kvS = h('small', { class: 'kv', 'aria-hidden': 'true' }, kvSt, h('span', { class: 'kv-a' }, '\u25BE'));   // v3: ▾ = opens a list   // 0.7.5: the current country / station, shown on the phone layout
  const selC = selKey('COUNTRY', 'k-selc', 'Country: choose a country (C)', 'C', kvC), selS = selKey('STATION', 'k-sels', 'Stations: choose a station (S)', 'S', kvS);
  const cTab = h('span', { class: 'hf-ctab', 'aria-hidden': 'true' }, '\u25BE', h('span', { class: 'cs' }, ' COUNTRY'));
  cBox.append(cTab);
  const keysRow = h('div', { class: 'hf-row' },
    h('div', { class: 'hf-side hf-l' }, h('div', { class: 'hf-grp g-time' }, h('span', { class: 'hf-glab' }, 'TIME ON AIR'), elapsed), grp('MEMORY', 'g-mem', ...pKeys), grp('BAND', 'g-band', ...bKeys)),
    grp('TUNER', 'g-tr', prev, pp, next),
    h('div', { class: 'hf-side hf-r' }, grp('SELECT', 'g-sel', selC, selS), grp('FUNCTION', 'g-fn', modeK, eqK, scanK, muteK, sleepK, h('span', { class: 'hf-slpw' }, sleepSeg, sleepU)),
      h('div', { class: 'hf-grp g-oa' }, h('span', { class: 'hf-glab' }, 'ON AIR'), h('span', { class: 'hf-oaw' }, h('i', { class: 'hf-jewel', 'aria-hidden': 'true' }), onair))));

  // ---- EQUALIZER (Dec 15 preview): the EQ key flips the faceplate into a 10-band graphic EQ (preamp + 60 Hz-16 kHz, presets).
  // Real DSP: Web Audio filters on the CORS path (the same <audio> element the LEVEL analyser already taps). A stream without CORS
  // headers can't be processed by the browser, so it keeps playing untouched on the plain element and the EQ reads BYPASS.
  const EQF = [60, 170, 310, 600, 1000, 3000, 6000, 12000, 14000, 16000];
  const EQQ = [1, 1.1, 1.1, 1.1, 1.1, 1, 1.1, 1.6, 1.6, 1.6];   // all peaking, like the Winamp EQ: each slider moves its own band
  const EQN = ['60', '170', '310', '600', '1K', '3K', '6K', '12K', '14K', '16K'];
  const EQP = {   // [preamp, 60 … 16K] dB. Fitted against the real filter response; preamp keeps about half the peak boost as headroom
    FLAT:     [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],   // untouched
    VOICE:    [-5, -8, -6, -4, -1.5, 2.5, 6.5, 3, -1, -1.5, -2],   // preview Dec 16: sharp voice. Cuts rumble and low-mid mud (60-310 Hz), lifts presence (1-4.5 kHz)
    CRISP:    [-9.5, -3, -2, -2.5, -3, -1, 2.5, 5, 6, 6, 6.5],   // preview Dec 16: crisp air. Strong 6-16 kHz lift, lows and low-mids pulled back
    WARM:     [-4, 4, 5.5, 3.5, 1.5, 0, -2, -4, -5, -5, -5.5],   // preview Dec 16: warm and round. Fuller low-mids (60-310 Hz), softer top from 3 kHz up
    BASS:     [-9.5, 11.5, 10, 3.5, -1, -1.5, -1, 0, 0, 0, 0],   // preview Dec 16: big boom. Heavy 60-170 Hz lift; PRE -9.5 keeps the peak near +2 dB
    'HI-FI':  [-8, 7, 5, 1, -2.5, -3.5, -2, 2, 5, 5.5, 6],   // preview Dec 16: wide smile. Lows and highs up, mids scooped
  };
  const EQV = 2;   // preview Dec 16: bump when EQP changes, so a saved named preset picks up its new curve once (USER curves are kept)
  const EQ_KEY = 'omakardeck.radio.eq.v1';
  const eq = (() => {
    const z = { on: false, p: 'FLAT', pre: 0, g: Array(10).fill(0) };
    try { const v = JSON.parse(localStorage.getItem(EQ_KEY)); if (!v || !Array.isArray(v.g) || v.g.length !== 10) return z;
      const c = x => clamp(Math.round((+x || 0) * 2) / 2, -12, 12);
      const p = v.p in EQP || v.p === 'USER' ? v.p : 'USER';
      if (p !== 'USER' && v.v !== EQV) return { on: !!v.on, p, pre: EQP[p][0], g: EQP[p].slice(1) };
      return { on: !!v.on, p, pre: c(v.pre), g: v.g.map(c) }; } catch { return z; }
  })();
  const eqSave = () => { try { localStorage.setItem(EQ_KEY, JSON.stringify({ ...eq, v: EQV })); } catch {} };
  const fmtDb = v => (v > 0 ? '+' : v < 0 ? '\u2212' : '') + (Math.abs(v) % 1 ? Math.abs(v).toFixed(1) : Math.abs(v));
  const eqCol = (lab, aria, cls) => {
    const i = h('input', { class: 'eq-r', type: 'range', min: '-12', max: '12', step: '0.5', value: '0', 'aria-label': aria });
    const o = h('span', { class: 'eq-v', 'aria-hidden': 'true' }, '0');
    return { el: h('label', { class: 'eq-col' + (cls ? ' ' + cls : '') }, o, h('span', { class: 'eq-slot' }, h('i', { class: 'eq-ticks', 'aria-hidden': 'true' }), i), h('span', { class: 'eq-lab' }, lab)), i, o };
  };
  const ePre = eqCol('PRE', 'Preamp, dB', 'eq-pre');
  const eBands = EQF.map((f, n) => eqCol(EQN[n], 'Band ' + (f < 1000 ? f + ' Hz' : f / 1000 + ' kHz') + ', dB'));
  const eOn = h('button', { class: 'hf-key k-fn eq-on', type: 'button', 'aria-pressed': 'false', 'aria-label': 'Equalizer on / off' }, h('i', { class: 'led', 'aria-hidden': 'true' }), h('span', { class: 'kt' }, 'ON'));
  const eBack = h('button', { class: 'hf-key k-fn eq-back', type: 'button', 'aria-label': 'Back to the radio (E)' }, h('span', { class: 'kt' }, '\u25C2 RADIO'));
  const ePk = Object.keys(EQP).map(n => { const k = key(n, 'k-band eq-pk', 'Preset ' + n); k.dataset.p = n; return k; });
  const eCurve = h('svg:polyline', { class: 'eq-cv', points: '' }), eZero = h('svg:line', { class: 'eq-z', x1: 0, y1: 20, x2: 100, y2: 20 });
  const eGrid = EQF.map(f => { const x = (Math.log(f / 40) / Math.log(500) * 100).toFixed(1); return h('svg:line', { class: 'eq-gx', x1: x, y1: 2, x2: x, y2: 38 }); });
  const eSvg = h('svg:svg', { class: 'eq-svg', viewBox: '0 0 100 40', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, ...eGrid, eZero, eCurve);
  const eLamp = h('i', { class: 'eq-lamp' }), eStat = h('span', { class: 'eq-st' }, 'STANDBY'), eName = h('b', { class: 'eq-pn' }, 'FLAT');
  const eCv = h('canvas', { class: 'eq-live', 'aria-hidden': 'true' });   // preview Dec 16: live spectrum layer over the preset curve
  const ePlot = h('div', { class: 'eq-plot' }, eSvg, eCv);
  const eVfd = h('div', { class: 'eq-vfd' }, h('div', { class: 'eq-vtop' }, h('span', { class: 'eq-stat' }, eLamp, eStat), eName), ePlot);
  const eqFace = h('div', { class: 'hf-eq', role: 'group', 'aria-label': 'Graphic equalizer' },
    h('div', { class: 'eq-hd' }, h('span', { class: 'eq-ttl' }, 'GRAPHIC EQUALIZER', h('small', null, '10-BAND \u00b7 \u00b112 dB')), h('span', { class: 'eq-ctl' }, eOn, eBack)),
    ePre.el,
    h('div', { class: 'eq-bank' }, h('span', { class: 'eq-db', 'aria-hidden': 'true' }, h('i', null, '+12'), h('i', null, '0'), h('i', null, '\u221212')), h('div', { class: 'eq-bands' }, ...eBands.map(b => b.el)), h('span', { class: 'eq-hz', 'aria-hidden': 'true' }, 'HZ')),
    h('div', { class: 'eq-side' }, eVfd, h('div', { class: 'hf-grp eq-pg' }, h('span', { class: 'hf-glab' }, 'PRESETS'), h('div', { class: 'eq-pks' }, ...ePk))));

  // ---- COUNTRY PICKER: a fixed layer above the deck (never clipped), search + sorted list with flags ----
  const q = h('input', { class: 'rd-q', type: 'search', placeholder: 'SEARCH COUNTRY', 'aria-label': 'Search countries', spellcheck: 'false', autocomplete: 'off', maxlength: 40, role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'rd-lb' });
  const sN = h('button', { class: 'rd-sort', type: 'button', 'aria-pressed': 'true' }, 'STNS'), sA = h('button', { class: 'rd-sort', type: 'button', 'aria-pressed': 'false' }, 'A–Z');
  const xBtn = h('button', { class: 'rd-pk-x', type: 'button', 'aria-label': 'Close' }, '✕');
  const lb = h('ul', { class: 'rd-lb', id: 'rd-lb', role: 'listbox', 'aria-label': 'Countries' });
  const pkCount = h('span', null, '');
  const pk = h('div', { class: 'rd-pk', hidden: true, role: 'dialog', 'aria-label': 'Choose a country' },
    h('div', { class: 'rd-pk-h' }, h('span', { class: 'rd-lab' }, 'Country'), h('span', { class: 'sp' }), pkCount, xBtn),
    h('div', { class: 'rd-pk-s' }, q, h('span', { class: 'rd-sorts', role: 'group', 'aria-label': 'Sort by' }, sN, sA)), lb,
    h('div', { class: 'rd-pk-f' }, '↑↓ MOVE · ENTER PICK · ESC CLOSE · TYPE TO FILTER'));
  const shade = h('div', { class: 'rd-pk-shade', hidden: true });
  layer.append(shade, pk);

  const linkIn = h('input', { class: 'rd-link', type: 'text', maxlength: 240, spellcheck: 'false', autocomplete: 'off', placeholder: 'PASTE YOUTUBE OR STREAM LINK', 'aria-label': 'Paste a YouTube or stream link', hidden: srcMode !== 'raptor' });
  const root = h('div', { class: 'rd hf', 'data-st': 'standby', 'data-src': srcMode }, h('i', { class: 'hf-scr s1', 'aria-hidden': 'true' }), h('i', { class: 'hf-scr s2', 'aria-hidden': 'true' }), h('i', { class: 'hf-scr s3', 'aria-hidden': 'true' }), h('i', { class: 'hf-scr s4', 'aria-hidden': 'true' }), strip, tBox, sCol, glass, lCol, vBox, eqFace, linkIn, keysRow);
  body.append(root, aPlain, aCors);
  // Plain <audio> stays off the Web Audio graph. A cross-origin station without CORS would go silent if it were routed, which is the same fallback /radio uses.
  linkPlayer = createLinkPlayer(body, { onState: s => {
    if (srcMode !== 'raptor') return;
    if (s.title && curLink) curLink.title = s.title;
    const stt = s.status === 'live' || s.status === 'buffering' || s.status === 'paused' || s.status === 'error' ? s.status : 'standby';
    if (mode !== stt) setState(stt); else { paintRaptor(); skinSync(); }
  }});
  linkPlayer.setVol(st.vol);

  // ---------- meters: VU ballistics (fast attack, slower release); real level from a CORS-OK stream, simulated otherwise ----------
  let sv = 0, lv = 0, raf = 0, last = 0;
  const NOM = { live: [.72, .62], buffering: [.35, 0] };
  const targets = (t) => {
    let ts = 0, tl = 0;
    if (mode === 'live') {
      ts = .72 + .035 * Math.sin(t * .8) + .02 * Math.sin(t * 2.7);
      if (useAn && an) { an.getByteTimeDomainData(anBuf); let s = 0; for (let i = 0; i < anBuf.length; i++) { const d = (anBuf[i] - 128) / 128; s += d * d; } tl = clamp(Math.sqrt(s / anBuf.length) * 3.6, 0, 1); }
      else { const b = .5 + .15 * Math.sin(t * 2.1) + .09 * Math.sin(t * 5.3 + 1) + .05 * Math.sin(t * 11.7), k = Math.pow(Math.max(0, Math.sin(t * 11.9)), 6) * .24; tl = clamp((b + k + (Math.random() - .5) * .07) * (.3 + .7 * Math.pow(st.vol / 100, .6)), 0, 1); }
    } else if (mode === 'buffering') ts = .12 + .8 * Math.abs(Math.sin(t * 3.1));
    return [Math.min(1, ts * 1.15), muted ? 0 : Math.min(1, tl * 1.22)];   // 0.7.2: a little more gain, so the needle uses the full arc
  };
  const tick = now => {
    const dt = Math.min(.1, (now - (last || now)) / 1000); last = now;
    const [ts, tl] = targets(now / 1000);
    const k = (cur, tg, up, dn) => cur + (tg - cur) * (1 - Math.exp(-dt / (tg > cur ? up : dn)));
    sv = k(sv, ts, .06, mode === 'error' ? .5 : .3); lv = k(lv, tl, .06, .3);   // 0.7.2: attack ~60 ms, release ~300 ms
    sig.set(sv); lvl.set(lv);
    if (mode === 'live' || mode === 'buffering' || sv > .004 || lv > .004) raf = requestAnimationFrame(tick); else { raf = 0; last = 0; sig.set(0); lvl.set(0); }
  };
  const runMeters = () => {
    if (reduce.matches) { const n = NOM[mode] || [0, 0]; sv = n[0]; lv = n[1]; sig.set(sv); lvl.set(lv); return; }   // reduced motion: static needles at the nominal level
    if (!raf) raf = requestAnimationFrame(tick);
  };

  // ---------- state painters ----------
  const LAB = { standby: 'STANDBY', buffering: 'TUNING', live: 'LIVE', paused: 'PAUSED', error: 'NO SIGNAL' };
  let tEl = 0, tAt = 0;
  const setState = s => {   // standby · buffering · live · paused · error
    mode = s; root.dataset.st = s;
    stTxt.textContent = LAB[s]; onair.textContent = { standby: 'STANDBY', buffering: 'TUNING IN', live: 'ON AIR', paused: 'PAUSED', error: 'NO SIGNAL' }[s];
    if (chipEl) setChip(chipEl, s === 'live' ? 'live' : s === 'buffering' ? 'connecting' : s === 'error' ? 'error' : 'off', s === 'live' ? 'on air' : s === 'buffering' ? 'tuning' : s === 'error' ? 'no signal' : s === 'paused' ? 'paused' : 'standby');
    const on = s === 'live' || s === 'buffering';
    pIcon.replaceChildren(on ? ICON.pause() : ICON.play());
    pTxt.textContent = s === 'live' ? 'PAUSE' : s === 'buffering' ? 'TUNING…' : s === 'paused' ? 'RESUME' : s === 'error' ? 'RETRY' : 'PLAY';
    pp.setAttribute('aria-pressed', String(on));
    pp.setAttribute('aria-label', (on ? 'Pause' : s === 'paused' ? 'Resume' : 'Play') + ' radio (Space)');
    if (s === 'live') { tAt = performance.now(); if (!tEl) tEl = setInterval(paintEl, 1000); } else if (tEl) { clearInterval(tEl); tEl = 0; acc += (performance.now() - tAt) / 1000; }
    indSt.classList.toggle('on', s === 'live'); indTu.classList.toggle('on', s === 'live');
    if (s === 'error' && !playing) stopScan();
    paintEl(); runMeters(); if (eqLive) { eqStat(); eqSync(); }
    skinSync();
  };
  let acc = 0;
  const paintEl = () => { elLive.textContent = fmtT(acc + (mode === 'live' ? (performance.now() - tAt) / 1000 : 0)); };
  reduce.addEventListener?.('change', runMeters);
  const marquee = text => {
    mqIn.replaceChildren(h('span', null, text));
    mq.classList.remove('run'); mq.style.removeProperty('--mqd');
    requestAnimationFrame(() => {
      const w = mqIn.firstChild.getBoundingClientRect().width;
      if (w - mq.clientWidth > 2) { mqIn.append(h('span', { 'aria-hidden': 'true' }, text)); mq.style.setProperty('--mqd', Math.max(6, (w + 48) / 42) + 's'); mq.classList.add('run'); }
    });
  };
  const ANG = 270;
  let ringN = -1, tTicks = [];
  const paintRing = n => {
    if (n !== ringN) {
      ringN = n; tTicks = Array.from({ length: n }, (_, i) => rtick(n > 1 ? -ANG / 2 + ANG * i / (n - 1) : 0, 48, i === 0 || (i + 1) % 5 === 0 ? 38 : 42));
      tG.replaceChildren(...tTicks); tLo.textContent = n ? '01' : ''; tHi.textContent = n ? String(n).padStart(2, '0') : '';
    }
    tTicks.forEach((t, i) => t.classList.toggle('cur', i === idx));
  };
  const savePins = () => { try { localStorage.setItem(LKEY, JSON.stringify(pins)); } catch {} };
  const paintLinkPins = () => {
    pKeys.forEach((k, i) => {
      if (i > 3) { k.classList.remove('set', 'cur'); return; }
      const p = pins[i], cur = !!p && !!curLink && p.url === curLink.url;
      k.classList.toggle('set', !!p); k.classList.toggle('cur', cur);
      k.setAttribute('aria-label', 'Pin ' + (i + 1) + (p ? ': ' + (p.title || p.url) : ': empty') + '. Press to recall, Shift or long press to store');
    });
  };
  const paintRaptor = () => {
    const title = (curLink?.title || 'DROP A LINK').toUpperCase();
    drums(curLink ? String(pinSel + 1).padStart(2, '0') : '--', '04');
    marquee(title);
    metaEl.textContent = curLink ? (curLink.kind === 'yt' ? 'YOUTUBE' : 'STREAM') + '  ·  LINK / YT' : 'LINK / YT  ·  PASTE OR DROP';
    infoEl.textContent = curLink ? curLink.url : 'DROP OR PASTE A YOUTUBE OR STREAM LINK';
    kvSt.textContent = title;
    paintLinkPins();
    skinSync();
  };
  const paintSrcUi = () => {
    root.dataset.src = srcMode;
    modeK.setAttribute('aria-pressed', String(srcMode === 'raptor'));
    linkIn.hidden = srcMode !== 'raptor';
    panel.dataset.src = srcMode;
  };
  const paint = () => {
    if (srcMode === 'raptor') { paintRaptor(); return; }
    const s = list[idx], n = list.length;
    drums(n ? String(idx + 1).padStart(2, '0') : '--', n ? String(n).padStart(2, '0') : '--');
    marquee(s ? s.name.toUpperCase() : n === 0 && list.loaded ? (st.band ? 'NO ' + BANDS[st.band][0] + ' STATIONS HERE · PRESS BAND' : 'NO MUSIC STATIONS HERE') : 'SCANNING ' + cname(st.cc).toUpperCase() + ' …');
    metaEl.textContent = s ? [s.codec, s.kbps ? s.kbps + ' KBPS' : '', s.tag].filter(Boolean).join(' · ').toUpperCase() : '';
    infoStation();
    tune.style.setProperty('--a', (n > 1 ? -ANG / 2 + ANG * idx / (n - 1) : 0) + 'deg');
    needle.style.left = n > 1 ? (idx / (n - 1) * 100) + '%' : '0%';
    for (const [i, t] of [...scale.children].entries()) { t.classList.toggle('on', i === idx); t.classList.toggle('bad', failed.has(list[i]?.id)); }
    tune.setAttribute('aria-valuetext', s ? s.name : '');
    kvSt.textContent = s ? s.name.toUpperCase() : '—';
    selS.setAttribute('aria-label', 'Stations: ' + (s ? s.name + ', ' : '') + 'choose a station (S)');
    paintRing(n);
    paintPresets();
    skinSync();
  };
  const paintVol = () => {
    kval.textContent = String(st.vol); vol.setAttribute('aria-valuenow', String(st.vol));
    vol.style.setProperty('--a', (-135 + st.vol * 2.7) + 'deg');
    const top = Math.floor(st.vol / 5);
    vTicks.forEach((t, i) => { t.classList.toggle('lit', st.vol > 0 && i <= top); t.classList.toggle('cur', st.vol > 0 && i === top); });
    aPlain.volume = aCors.volume = st.vol / 100;
    linkPlayer?.setVol(st.vol);
    skinSync();
  };
  const fmts = new Map();
  const clock = tz => { if (!tz) return ''; let f = fmts.get(tz); if (!f) { try { f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit', second: '2-digit' }); } catch { f = null; } fmts.set(tz, f); } return f ? f.format(new Date()) : ''; };
  // ---- 0.7.2: third line. Rotates every 6 s through capital weather (Open-Meteo, no key, cached 15 min, current country only, fails silently),
  //      the country's local time + day, and the station's state + language + votes / clicks. Empty fields are skipped. ----
  const WXC = { 0: 'CLEAR', 1: 'MAINLY CLEAR', 2: 'PARTLY CLOUDY', 3: 'OVERCAST', 45: 'FOG', 48: 'FOG', 51: 'DRIZZLE', 53: 'DRIZZLE', 55: 'DRIZZLE', 56: 'FREEZING DRIZZLE', 57: 'FREEZING DRIZZLE', 61: 'RAIN', 63: 'RAIN', 65: 'HEAVY RAIN', 66: 'FREEZING RAIN', 67: 'FREEZING RAIN', 71: 'SNOW', 73: 'SNOW', 75: 'HEAVY SNOW', 77: 'SNOW', 80: 'SHOWERS', 81: 'SHOWERS', 82: 'HEAVY SHOWERS', 85: 'SNOW SHOWERS', 86: 'SNOW SHOWERS', 95: 'THUNDERSTORM', 96: 'THUNDERSTORM', 99: 'THUNDERSTORM' };
  const FAHR = new Set(['US', 'BS', 'BZ', 'KY', 'PW', 'FM', 'MH', 'LR', 'GU', 'PR', 'VI', 'AS', 'MP']);
  // capital coordinates from the Open-Meteo geocoder, cached per country (session); weather itself comes from the shared js/wx.js cache
  const capLL = cc => { try { return JSON.parse(sessionStorage.getItem('okd.radio.ll.' + cc)); } catch { return null; } };
  const wxGetCap = async cc => {
    const cap = M[cc]?.[0]; if (!cap) return;
    if (!capLL(cc)) {
      try {
        const g = await (await fetch((stack ? '/api/stack/kp/geo?' : 'https://geocoding-api.open-meteo.com/v1/search?') + 'count=5&language=en&format=json&name=' + encodeURIComponent(cap) + '&countryCode=' + cc, { signal: AbortSignal.timeout(8000) })).json();
        const p = (g.results || []).find(x => x.feature_code === 'PPLC') || (g.results || [])[0]; if (!p) return;
        try { sessionStorage.setItem('okd.radio.ll.' + cc, JSON.stringify([p.latitude, p.longitude])); } catch {}
      } catch { return; }
    }
    const ll = capLL(cc); if (ll) wxNeed(ll[0], ll[1]);
  };
  const capWx = cc => { const ll = capLL(cc); return ll ? wxGet(ll[0], ll[1]) : null; };
  const wxText = cc => { const c = capWx(cc), cap = M[cc]?.[0]; return c && cap ? cap.toUpperCase() + ' ' + Math.round(c.temp) + '°C · ' + Math.round(c.temp * 9 / 5 + 32) + '°F' + (WX_TEXT[c.code] ? ' ' + WX_TEXT[c.code] : '') : ''; };
  const paintCapWx = () => { const c = capWx(st.cc); cWx.hidden = !c; if (!c) { cWx.replaceChildren(); return; } cWx.dataset.t = wxTone(c.temp); cWx.replaceChildren(wxIcon(c.code, c.day), h('b', null, Math.round(c.temp) + '°C'), h('small', null, Math.round(c.temp * 9 / 5 + 32) + '°F')); };
  wxSub(() => { infoPaint(true); paintCapWx(); skinSync(); });
  const localTxt = () => {
    const tz = M[st.cc]?.[1]; if (!tz) return '';
    try { const d = new Date(), day = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short' }).format(d).toUpperCase(), tm = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(d).toUpperCase(); return 'LOCAL ' + day + ' ' + tm; } catch { return ''; }
  };
  const stTxt3 = () => {
    const s = list[idx]; if (!s) return '';
    const lang = s.lang || M[st.cc]?.[2] || '';
    return [s.city, lang, s.votes ? s.votes.toLocaleString('en-US') + ' VOTES' : '', s.clicks ? s.clicks.toLocaleString('en-US') + ' CLICKS' : ''].filter(Boolean).join(' · ').toUpperCase();
  };
  let infoI = 0, infoCur = '';
  const infoItems = () => [wxText(st.cc), localTxt(), stTxt3()].filter(Boolean);
  function infoPaint(keep) {
    const it = infoItems(); if (!it.length) { infoEl.textContent = '\u00a0'; infoCur = ''; return; }
    const t = it[(keep ? Math.max(0, it.indexOf(infoCur)) : infoI) % it.length];
    if (t === infoCur) return;
    infoCur = t; const wc = t === wxText(st.cc) ? capWx(st.cc) : null; infoEl.replaceChildren(...(wc ? [wxIcon(wc.code, wc.day)] : []), t);
    infoEl.classList.remove('swap'); void infoEl.offsetWidth; infoEl.classList.add('swap');
  }
  function infoStation() { infoPaint(true); }
  const infoTick = () => { infoI++; infoPaint(false); };
  setInterval(infoTick, 6000);
  let wxCC = '';
  const wxSync = () => { if (st.cc !== wxCC && M[st.cc]) { wxCC = st.cc; wxGetCap(st.cc); } };
  setInterval(() => { if (document.visibilityState === 'visible') wxGetCap(st.cc); }, 9e5);
  const paintTime = () => {
    const tz = M[st.cc]?.[1]; let v = tz ? clock(tz) : '';
    const m = /\s*([AP]M)$/i.exec(v); const ap = m ? m[1].toUpperCase() : ''; if (m) v = v.slice(0, m.index);
    if (stack) v = v.split(':').slice(0, 2).join(':');   // ST-M5: no seconds on the local clock
    const parts = v.split(':');
    tLive.replaceChildren(...(parts[0] && parts[0].length < 2 ? [h('span', { class: 'hpad', 'aria-hidden': 'true' }, '8')] : []), v);
    tAp.textContent = ap;
    skinSync();
  };
  const paintCountry = () => {
    const m = M[st.cc];
    kvCt.textContent = cname(st.cc).toUpperCase(); selC.setAttribute('aria-label', 'Country: ' + cname(st.cc) + '. Choose another (C)');
    cName.textContent = cname(st.cc).toUpperCase();
    cCode.textContent = st.cc; iCap.textContent = (m?.[0] || cname(st.cc)).toUpperCase(); iTime.hidden = !m?.[1];
    flag.hidden = false; flag.src = flagUrl(st.cc, M); flag.onerror = () => { flag.hidden = true; };
    paintCapWx(); paintTime(); wxSync(); infoPaint(true);
    cBtn.setAttribute('aria-label', 'Country: ' + cname(st.cc) + (m?.[0] ? ', capital ' + m[0] : '') + '. Enter or C to choose another');
    skinSync();
  };

  // ---------- playback ----------
  const stopAudio = () => { clearTimeout(tmo); for (const a of [aPlain, aCors]) { a.pause(); a.removeAttribute('src'); a.load(); } useAn = false; };
  const ensureCtx = () => {
    if (ctx || !(window.AudioContext || window.webkitAudioContext)) return;
    try {
      ctx = stack?.context || new (window.AudioContext || window.webkitAudioContext)();
      const src = ctx.createMediaElementSource(aCors);
      an = ctx.createAnalyser();
      an.fftSize = 1024;
      an.smoothingTimeConstant = 0.75;
      anBuf = new Uint8Array(an.fftSize);
      an.connect(stack?.output || ctx.destination);
      try {
        const split = ctx.createChannelSplitter(2);
        src.connect(split);
        anL = ctx.createAnalyser();
        anR = ctx.createAnalyser();
        anL.fftSize = anR.fftSize = 1024;
        anL.smoothingTimeConstant = anR.smoothingTimeConstant = 0.72;
        split.connect(anL, 0);
        split.connect(anR, 1);
      } catch { anL = anR = null; }
      eqBuild(src);
    } catch { ctx = an = anL = anR = null; }
  };
  function start() {
    const s = list[idx]; if (!s) return;
    const my = ++tok; clearTimeout(tmo);
    setState('buffering');
    for (const a of [aPlain, aCors]) { a.pause(); a.removeAttribute('src'); a.load(); }
    const tryCors = !!(window.AudioContext || window.webkitAudioContext) && corsMap[hostOf(s.url)] !== false;
    if (tryCors) { ensureCtx(); ctx?.resume?.(); }
    const go = viaCors => {
      au = viaCors && ctx ? aCors : aPlain; useAn = au === aCors; au.src = viaStack(s.url); au.volume = st.vol / 100; au.play().catch(() => {});
      clearTimeout(tmo);
      tmo = setTimeout(() => { if (my !== tok) return; if (useAn) { markCors(s.url, false); go(false); } else fail(); }, useAn ? CORS_WAIT : TIMEOUT);
    };
    go(tryCors && !!ctx);
  }
  function fail() {
    if (!playing) return;
    failed.add(list[idx]?.id);
    if (++skips > SKIPS || failed.size >= list.length) { playing = false; stopAudio(); setState('error'); paint(); return; }
    setState('error'); idx = (idx + (fail.dir || 1) + list.length) % list.length; paint(); save();
    setTimeout(() => playing && start(), 500);
  }
  const onPlaying = e => { if (!playing || e.target !== au) return; clearTimeout(tmo); skips = 0; if (useAn) markCors(list[idx].url, true); setState('live'); };
  const onError = e => {
    if (!playing || e.target !== au || !au.getAttribute('src')) return;
    if (useAn) { const s = list[idx]; markCors(s.url, false); clearTimeout(tmo); const my = tok; au = aPlain; useAn = false; aCors.removeAttribute('src'); aCors.load(); au.src = viaStack(s.url); au.volume = st.vol / 100; au.play().catch(() => {}); tmo = setTimeout(() => my === tok && fail(), TIMEOUT); return; }
    fail();
  };
  for (const a of [aPlain, aCors]) { a.addEventListener('playing', onPlaying); a.addEventListener('waiting', e => playing && e.target === au && mode === 'live' && setState('buffering')); a.addEventListener('error', onError); }
  const setPlaying = on => {
    if (srcMode === 'raptor') {
      if (!powered) return;
      if (on) { if (curLink) { everPlayed = true; linkPlayer.play(); } else setState('standby'); }
      else { linkPlayer.pause(); setState(curLink ? 'paused' : 'standby'); }
      return;
    }
    on = on && !!list.length && powered; skips = 0;
    if (on) { playing = true; everPlayed = true; start(); }
    else { playing = false; stopScan(); tok++; clearTimeout(deb); stopAudio(); setState(everPlayed && list.length ? 'paused' : 'standby'); }   // pause keeps the station; resume reconnects the live stream
  };

  // ---------- tuning ----------
  const step = d => {
    if (!list.length) return;
    fail.dir = d; idx = (idx + d + list.length) % list.length; paint(); save(); acc = 0; tAt = performance.now(); paintEl();
    tune.classList.remove('kick'); void tune.offsetWidth; tune.classList.add('kick');
    if (playing) { clearTimeout(deb); tok++; clearTimeout(tmo); setState('buffering'); deb = setTimeout(start, 380); }   // while playing, tuning switches stations; while stopped it only selects
  };
  const stepPin = d => {
    const filled = pins.map((p, i) => p ? i : -1).filter(i => i >= 0);
    if (!filled.length) return;
    const at = Math.max(0, filled.indexOf(pinSel));
    recallPin(filled[(at + d + filled.length) % filled.length]);
  };
  const uStep = d => { stopScan(); if (srcMode === 'raptor') stepPin(d); else step(d); };
  tune.addEventListener('click', e => uStep(e.shiftKey ? -1 : 1));
  tune.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); uStep(e.key === 'ArrowRight' ? 1 : -1); }
    else if ((e.key === 'Enter' || e.key === ' ') && e.shiftKey) { e.preventDefault(); uStep(-1); }
  });
  let wt = 0;
  tune.addEventListener('wheel', e => { e.preventDefault(); const now = performance.now(); if (now - wt < 220 || !e.deltaY) return; wt = now; uStep(e.deltaY > 0 ? 1 : -1); }, { passive: false });
  scale.addEventListener('click', e => { const t = e.target.closest('i[data-i]'); if (!t) return; stopScan(); fail.dir = 1; idx = +t.dataset.i; paint(); save(); if (playing) start(); });
  prev.addEventListener('click', () => { flash(prev); uStep(-1); }); next.addEventListener('click', () => { flash(next); uStep(1); });
  for (const [k, d] of [[dPrev, -1], [dNext, 1]]) k.addEventListener('click', e => { e.stopPropagation(); flash(k); uStep(d); });
  let swX = 0, swY = 0, swOn = false, swMoved = false;
  mqRow.addEventListener('pointerdown', e => { swX = e.clientX; swY = e.clientY; swOn = e.pointerType !== 'mouse'; swMoved = false; });
  mqRow.addEventListener('pointerup', e => {
    if (!swOn) return; swOn = false;
    const dx = e.clientX - swX, dy = e.clientY - swY;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    swMoved = true; uStep(dx < 0 ? 1 : -1);   // swipe left = next station, swipe right = previous
  });
  mqRow.addEventListener('pointercancel', () => { swOn = false; });
  mqRow.addEventListener('click', e => { if (swMoved) { swMoved = false; e.stopPropagation(); } }, true);
  pp.addEventListener('click', () => setPlaying(!(mode === 'live' || mode === 'buffering')));
  const offPlay = bus.on('key:play', () => setPlaying(!(mode === 'live' || mode === 'buffering')));

  // ---------- volume knob: drag up/down, wheel, Up/Down arrows ----------
  const setVol = v => { st.vol = clamp(Math.round(v), 0, 100); paintVol(); save(); };
  vol.addEventListener('keydown', e => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); setVol(st.vol + (e.key === 'ArrowUp' ? 5 : -5)); } else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); setVol(e.key === 'Home' ? 0 : 100); } });
  vol.addEventListener('wheel', e => { e.preventDefault(); setVol(st.vol + (e.deltaY < 0 ? 4 : -4)); }, { passive: false });
  vol.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch' && document.documentElement.dataset.layout === 'mobile') return;   // phone: handled by the touch logic below
    const y0 = e.clientY, v0 = st.vol; vol.setPointerCapture(e.pointerId); vol.classList.add('drag');
    const mv = ev => setVol(v0 + (y0 - ev.clientY) * 0.6);
    const up = () => { vol.classList.remove('drag'); vol.removeEventListener('pointermove', mv); vol.removeEventListener('pointerup', up); vol.removeEventListener('pointercancel', up); };
    vol.addEventListener('pointermove', mv); vol.addEventListener('pointerup', up); vol.addEventListener('pointercancel', up);
  });

  // ---------- phone volume knob: volume takes priority over scroll (preview, Dec 15, 2026) ----------
  // touch-action stays none on the knob, so the browser never scrolls from a touch that starts on it.
  // Any drag on the knob sets the volume straight away, like the mouse drag: up or right = louder, down or left = quieter.
  // No hold-to-arm, no armed outline, no JS page scroll. Page scroll still works from anywhere off the knob.
  {
    let g = null;
    const end = () => { g = null; vol.classList.remove('drag'); };
    vol.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'touch' || document.documentElement.dataset.layout !== 'mobile') return;
      g = { id: e.pointerId, x0: e.clientX, y0: e.clientY, v0: st.vol, on: false };
      try { vol.setPointerCapture(e.pointerId); } catch {}
    });
    vol.addEventListener('pointermove', e => {
      if (!g || e.pointerId !== g.id) return;
      const dx = e.clientX - g.x0, dy = e.clientY - g.y0;
      if (!g.on) { if (Math.abs(dx) < 4 && Math.abs(dy) < 4) return; g.on = true; vol.classList.add('drag'); }   // small slop so a tap never nudges the volume
      const d = Math.abs(dy) >= Math.abs(dx) ? -dy : dx;
      setVol(g.v0 + d * 0.6);
    });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) vol.addEventListener(ev, e => { if (g && e.pointerId === g.id) end(); });
  }

  // ---------- country ----------
  let pool = [];
  const rebuild = keepId => {   // the dial = the pool filtered by the BAND key, top 40
    list = bandList(pool, st.band); list.loaded = pool.loaded;
    idx = Math.max(0, list.findIndex(s => s.id === keepId));
    scale.replaceChildren(...list.map((s, i) => h('i', { 'data-i': i, title: s.name, style: { left: (list.length > 1 ? i / (list.length - 1) * 100 : 0) + '%' } })));
    nums.replaceChildren(...list.map((_, i) => i).filter(i => i === 0 || (i + 1) % 5 === 0).map(i => h('span', { style: { left: (list.length > 1 ? i / (list.length - 1) * 100 : 0) + '%' } }, String(i + 1).padStart(2, '0'))));
    dsrc.textContent = st.band ? BANDS[st.band][0] + ' · TOP ' + list.length : 'TOP 40 BY LISTENERS';
    paint(); save();
  };
  async function setCountry(cc, keepId, play) {
    st.cc = cc; paintCountry(); const was = playing; tok++; stopAudio(); playing = false; acc = 0;
    pool = []; list = []; list.loaded = false; idx = 0; failed = new Set(); scale.replaceChildren(); nums.replaceChildren(); setState('standby'); paint();
    const my = tok;
    try { const l = await stations(cc); if (my !== tok || st.cc !== cc) return; pool = l; }
    catch { if (my !== tok) return; pool = []; list = []; setState('error'); marquee('DIRECTORY OFFLINE · RETRY WITH TUNE'); list.loaded = false; return; }
    pool.loaded = true;
    if (keepId && st.band && !bandList(pool, st.band).some(s => s.id === keepId) && pool.some(s => s.id === keepId)) { st.band = 0; paintBands(); }
    rebuild(keepId);
    if ((was || play) && list.length) setPlaying(true);
  }
  const ctyStep = d => { if (!cty.length) return; const i = cty.findIndex(c => c.cc === st.cc); setCountry(cty[(i + d + cty.length) % cty.length].cc); };
  cPrev.addEventListener('click', () => { stopScan(); ctyStep(-1); }); cNext.addEventListener('click', () => { stopScan(); ctyStep(1); });


  // CCOS-299: on ST-M5 the pickers are a framed extension of the VFD glass, seated inside .stm5 (plate px: bezel outer 729..2332, glass bottom 554)
  const stm5Unit = el => { if (!stack) return null; const sr = el?.getRootNode?.(); return el?.closest?.('.stm5') || (layer.classList?.contains('stm5') ? layer : null) || layer.querySelector?.('.stm5') || sr?.querySelector?.('.stm5') || null; };
  const placeExt = el => {
    const unit = stm5Unit(el); if (!unit) return false;
    if (el.parentNode !== unit) unit.append(el);
    el.classList.remove('sheet'); el.classList.add('stm5-ext');
    const uw = unit.clientWidth || 1, uh = unit.clientHeight || uw * 890 / 3672;
    const hgt = Math.min(uw * 372 / 1836, Math.max(uw * 250 / 1836, uh * 0.78));
    Object.assign(el.style, { position: 'absolute', left: (729 / 3672 * 100) + '%', width: ((2332 - 729) / 3672 * 100) + '%', top: (554 / 890 * 100) + '%', right: 'auto', bottom: 'auto', height: hgt + 'px' });
    return true;
  };
  // picker
  let hits = [], act = 0, sortBy = 'n';
  const rowH = () => lb.firstElementChild?.offsetHeight || 32;
  const renderList = () => {
    const t = q.value.trim().toLowerCase();
    hits = cty.filter(c => !t || c.name.toLowerCase().includes(t) || c.cc.toLowerCase() === t);
    hits.sort((a, b) => (t ? (b.name.toLowerCase().startsWith(t) - a.name.toLowerCase().startsWith(t)) || ((b.cc.toLowerCase() === t) - (a.cc.toLowerCase() === t)) : 0) || (sortBy === 'n' ? b.n - a.n || a.name.localeCompare(b.name) : a.name.localeCompare(b.name)));
    act = clamp(act, 0, Math.max(0, hits.length - 1));
    lb.replaceChildren(...hits.map((c, i) => h('li', { role: 'option', id: 'rdo-' + c.cc, class: c.cc === st.cc ? 'cur' : '', 'aria-selected': String(i === act), 'data-cc': c.cc },
      h('img', { class: 'rd-lf', alt: '', width: 32, height: 24, loading: 'lazy', decoding: 'async', src: flagUrl(c.cc, M) }), h('b', null, c.cc), h('span', null, c.name), h('small', null, c.n.toLocaleString('en-US') + ' STNS'))));
    q.setAttribute('aria-activedescendant', hits[act] ? 'rdo-' + hits[act].cc : '');
    pkCount.textContent = hits.length + ' / ' + cty.length;
    lb.children[act]?.scrollIntoView({ block: 'nearest' });
  };
  const place = () => {
    const mobile = document.documentElement.dataset.layout === 'mobile', vw = innerWidth, vh = innerHeight, r = cBtn.getBoundingClientRect(), rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    pk.classList.toggle('sheet', mobile); shade.hidden = !mobile;
    if (mobile) { pk.style.cssText = ''; }
    if (placeExt(pk)) return;
    if (mobile) return;
    const w = Math.min(vw - 16, Math.max(24 * rem, 300)), left = clamp(r.left, 8, vw - w - 8), want = Math.min(vh - 16, Math.max(26 * rem, 340));
    const above = r.bottom - 8, below = vh - r.top - 8;
    const up = above >= want || above >= below, hgt = Math.min(want, up ? above : below);
    Object.assign(pk.style, { left: left + 'px', width: w + 'px', height: hgt + 'px', top: up ? 'auto' : Math.max(8, r.top) + 'px', bottom: up ? Math.max(8, vh - r.bottom) + 'px' : 'auto' });   // flips up or down to fit; always inside the viewport
  };
  const openPop = (seed = '') => {
    if (skinUi && skinId !== 'rack') { skinUi.openPick('country'); return; }
    if (!pk.hidden) return;
    if (stack && !spk.hidden) closeS(false);
    pk.hidden = false; cBtn.setAttribute('aria-expanded', 'true'); q.value = seed; sortBy = 'n'; sN.setAttribute('aria-pressed', 'true'); sA.setAttribute('aria-pressed', 'false');
    place(); act = 0; renderList(); if (!seed) { act = Math.max(0, hits.findIndex(c => c.cc === st.cc)); renderList(); }
    if (document.documentElement.dataset.layout !== 'mobile') { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }   // phone: no autofocus, so the keyboard stays closed until the search box is tapped
    else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  };
  const closePop = (focus = true) => { if (pk.hidden) return; pk.hidden = true; shade.hidden = true; cBtn.setAttribute('aria-expanded', 'false'); if (focus) cBtn.focus(); };
  const choose = cc => { closePop(); if (cc && cc !== st.cc) { stopScan(); setCountry(cc); } };
  cBtn.addEventListener('click', () => pk.hidden ? openPop() : closePop());
  cBtn.addEventListener('keydown', e => { if (e.key.length === 1 && /[a-z]/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); openPop(e.key); } });
  q.addEventListener('input', () => { act = 0; renderList(); });
  const pgRows = () => Math.max(3, Math.floor(lb.clientHeight / rowH()) - 1);
  pk.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePop(); }
    else if (e.key === 'Tab') { const f = [...pk.querySelectorAll('input,button')].filter(x => !x.disabled && x.offsetParent), i = f.indexOf(active()); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length]?.focus(); }
  });
  q.addEventListener('keydown', e => {
    const mv = d => { e.preventDefault(); act = clamp(act + d, 0, Math.max(0, hits.length - 1)); [...lb.children].forEach((li, i) => li.setAttribute('aria-selected', String(i === act))); q.setAttribute('aria-activedescendant', hits[act] ? 'rdo-' + hits[act].cc : ''); lb.children[act]?.scrollIntoView({ block: 'nearest' }); };
    if (e.key === 'ArrowDown') mv(1); else if (e.key === 'ArrowUp') mv(-1); else if (e.key === 'PageDown') mv(pgRows()); else if (e.key === 'PageUp') mv(-pgRows());
    else if (e.key === 'Enter') { e.preventDefault(); choose(hits[act]?.cc); }
  });
  const setSort = s => { sortBy = s; sN.setAttribute('aria-pressed', String(s === 'n')); sA.setAttribute('aria-pressed', String(s === 'a')); act = 0; renderList(); q.focus(); };
  sN.addEventListener('click', () => setSort('n')); sA.addEventListener('click', () => setSort('a'));
  lb.addEventListener('click', e => { const li = e.target.closest('li[data-cc]'); if (li) choose(li.dataset.cc); });
  lb.addEventListener('pointermove', e => { const li = e.target.closest('li[data-cc]'); if (!li) return; const i = [...lb.children].indexOf(li); if (i !== act) { act = i; [...lb.children].forEach((x, k) => x.setAttribute('aria-selected', String(k === act))); } });
  xBtn.addEventListener('click', () => closePop()); shade.addEventListener('pointerdown', () => closePop());
  const hwPickKey = e => stack && e.composedPath().some(n => n instanceof Element && n.matches?.('.stm5 .key[data-control=country], .stm5 .key[data-control=station]'));   // CCOS-299: hardware COUNTRY / STATION keys toggle on click
  const outside = e => { if (hwPickKey(e)) return; if (!pk.hidden && !pk.contains(e.target) && !cBox.contains(e.target) && !selC.contains(e.target)) closePop(false); };
  (stack ? layer : document).addEventListener('pointerdown', outside);
  const onResize = () => { if (!pk.hidden) place(); }; addEventListener('resize', onResize);

  // ---- STATION PICKER (0.7.2): click / tap / Enter on the dot-matrix display, or S, lists this country's stations (the dial's filtered list, up to 40) ----
  vfd.tabIndex = 0; vfd.setAttribute('role', 'button'); vfd.setAttribute('aria-haspopup', 'dialog'); vfd.setAttribute('aria-expanded', 'false');
  vfd.setAttribute('aria-keyshortcuts', 'Enter S'); vfd.setAttribute('aria-label', 'Stations: Enter to choose a station');
  const sq = h('input', { class: 'rd-q', type: 'search', placeholder: 'SEARCH STATION', 'aria-label': 'Search stations', spellcheck: 'false', autocomplete: 'off', maxlength: 40, role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'rd-slb' });
  const sxBtn = h('button', { class: 'rd-pk-x', type: 'button', 'aria-label': 'Close' }, '\u2715');
  const slb = h('ul', { class: 'rd-lb rd-slb', id: 'rd-slb', role: 'listbox', 'aria-label': 'Stations' });
  const spTitle = h('span', { class: 'rd-lab' }, 'Stations'), spCount = h('span', null, '');
  const spk = h('div', { class: 'rd-pk rd-spk', hidden: true, role: 'dialog', 'aria-label': 'Choose a station' },
    h('div', { class: 'rd-pk-h' }, spTitle, h('span', { class: 'sp' }), spCount, sxBtn),
    h('div', { class: 'rd-pk-s' }, sq), slb,
    h('div', { class: 'rd-pk-f' }, '\u2191\u2193 MOVE \u00B7 ENTER TUNE \u00B7 ESC CLOSE \u00B7 TYPE TO FILTER'));
  const sShade = h('div', { class: 'rd-pk-shade', hidden: true });
  layer.append(sShade, spk);
  let sHits = [], sAct = 0;
  const sTags = s => [s.codec, s.kbps ? s.kbps + ' KBPS' : '', s.tag].filter(Boolean).join(' \u00B7 ').toUpperCase();
  const renderS = () => {
    const t = sq.value.trim().toLowerCase();
    sHits = list.map((s, i) => ({ s, i })).filter(x => !t || x.s.name.toLowerCase().includes(t) || (x.s.tag || '').toLowerCase().includes(t) || (x.s.city || '').toLowerCase().includes(t));
    sAct = clamp(sAct, 0, Math.max(0, sHits.length - 1));
    slb.replaceChildren(...sHits.map((x, k) => h('li', { role: 'option', id: 'rds-' + x.i, class: x.i === idx ? 'cur' : '', 'aria-selected': String(k === sAct), 'data-i': String(x.i) },
      h('b', { class: 'rd-sn' }, String(x.i + 1).padStart(2, '0')), h('span', null, x.s.name), h('small', null, sTags(x.s)))));
    if (!sHits.length) slb.replaceChildren(h('li', { class: 'rd-none', 'aria-disabled': 'true' }, list.length ? 'NO MATCH' : 'NO STATIONS'));
    sq.setAttribute('aria-activedescendant', sHits[sAct] ? 'rds-' + sHits[sAct].i : '');
    spCount.textContent = (t ? sHits.length + ' / ' : '') + list.length + ' STNS';
    slb.children[sAct]?.scrollIntoView({ block: 'nearest' });
  };
  const placeS = () => {
    const mobile = document.documentElement.dataset.layout === 'mobile', vw = innerWidth, vh = innerHeight, r = vfd.getBoundingClientRect(), rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    spk.classList.toggle('sheet', mobile); sShade.hidden = !mobile;
    if (mobile) { spk.style.cssText = ''; }
    if (placeExt(spk)) return;
    if (mobile) return;
    const w = Math.min(vw - 16, Math.max(30 * rem, r.width, 380)), left = clamp(r.left, 8, vw - w - 8), want = Math.min(vh - 16, Math.max(24 * rem, 320));
    const above = r.bottom - 8, below = vh - r.top - 8;
    const up = above >= want || above >= below, hgt = Math.min(want, up ? above : below);
    Object.assign(spk.style, { left: left + 'px', width: w + 'px', height: hgt + 'px', top: up ? 'auto' : Math.max(8, r.top) + 'px', bottom: up ? Math.max(8, vh - r.bottom) + 'px' : 'auto' });
  };
  const openS = () => {
    if (skinUi && skinId !== 'rack') { skinUi.openPick('station'); return; }
    if (!spk.hidden || !list.length) return;
    if (!pk.hidden) closePop(false);
    spk.hidden = false; vfd.setAttribute('aria-expanded', 'true'); sq.value = '';
    spTitle.textContent = 'Stations \u00B7 ' + cname(st.cc);
    sAct = 0; renderS(); sAct = Math.max(0, sHits.findIndex(x => x.i === idx)); renderS();
    placeS(); if (document.documentElement.dataset.layout !== 'mobile') sq.focus();
    else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  };
  const closeS = (focus = true) => { if (spk.hidden) return; spk.hidden = true; sShade.hidden = true; vfd.setAttribute('aria-expanded', 'false'); if (focus) vfd.focus(); };
  const tuneTo = i => {
    closeS();
    if (i == null || i < 0 || i >= list.length) return;
    stopScan();
    if (i !== idx) { fail.dir = 1; idx = i; paint(); save(); acc = 0; tAt = performance.now(); paintEl(); }
    if (playing) { clearTimeout(deb); start(); }   // playing: tune and keep playing; stopped: just select
  };
  vfd.addEventListener('click', () => spk.hidden ? openS() : closeS());
  vfd.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); spk.hidden ? openS() : closeS(); } });
  const offS = bus.on('key:stations', () => spk.hidden ? openS() : closeS());
  sq.addEventListener('input', () => { sAct = 0; renderS(); });
  const sMove = d => { sAct = clamp(sAct + d, 0, Math.max(0, sHits.length - 1)); [...slb.children].forEach((li, k) => li.setAttribute('aria-selected', String(k === sAct))); sq.setAttribute('aria-activedescendant', sHits[sAct] ? 'rds-' + sHits[sAct].i : ''); slb.children[sAct]?.scrollIntoView({ block: 'nearest' }); };
  spk.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeS(); }
    else if (e.key === 'Tab') { const f = [...spk.querySelectorAll('input,button')].filter(x => !x.disabled && x.offsetParent), i = f.indexOf(active()); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length]?.focus(); }
  });
  sq.addEventListener('keydown', e => {
    const rows = Math.max(3, Math.floor(slb.clientHeight / (slb.children[0]?.getBoundingClientRect().height || 32)) - 1);
    if (e.key === 'ArrowDown') { e.preventDefault(); sMove(1); } else if (e.key === 'ArrowUp') { e.preventDefault(); sMove(-1); }
    else if (e.key === 'PageDown') { e.preventDefault(); sMove(rows); } else if (e.key === 'PageUp') { e.preventDefault(); sMove(-rows); }
    else if (e.key === 'Enter') { e.preventDefault(); if (sHits[sAct]) tuneTo(sHits[sAct].i); }
    if (e.key.startsWith('Arrow')) e.stopPropagation();
  });
  slb.addEventListener('click', e => { const li = e.target.closest('li[data-i]'); if (li) tuneTo(+li.dataset.i); });
  slb.addEventListener('pointermove', e => { const li = e.target.closest('li[data-i]'); if (!li) return; const k = [...slb.children].indexOf(li); if (k !== sAct) { sAct = k; [...slb.children].forEach((x, j) => x.setAttribute('aria-selected', String(j === sAct))); } });
  sxBtn.addEventListener('click', () => closeS()); sShade.addEventListener('pointerdown', () => closeS());
  const sOutside = e => { if (hwPickKey(e)) return; if (!spk.hidden && !spk.contains(e.target) && !vfd.contains(e.target) && !selS.contains(e.target)) closeS(false); };
  // 0.7.4: SELECT keys toggle the pickers; their LED and aria-expanded follow the picker state
  selC.addEventListener('click', () => { if (!spk.hidden) closeS(false); pk.hidden ? openPop() : closePop(false); selC.blur(); });
  selS.addEventListener('click', () => { if (!pk.hidden) closePop(false); spk.hidden ? openS() : closeS(false); selS.blur(); });
  new MutationObserver(() => { selC.setAttribute('aria-expanded', String(!pk.hidden)); selC.classList.toggle('open', !pk.hidden); }).observe(pk, { attributes: true, attributeFilter: ['hidden'] });
  new MutationObserver(() => { selS.setAttribute('aria-expanded', String(!spk.hidden)); selS.classList.toggle('open', !spk.hidden); }).observe(spk, { attributes: true, attributeFilter: ['hidden'] });
  (stack ? layer : document).addEventListener('pointerdown', sOutside);
  const sResize = () => { if (!spk.hidden) placeS(); }; addEventListener('resize', sResize);
  // CCOS-299: on ST-M5 a click anywhere outside the unit (e.g. on VT-M5 below) also closes an open extension; the hardware COUNTRY / STATION keys keep their own toggle
  if (stack) {
    const hwKey = e => e.composedPath().some(n => n instanceof Element && n.matches?.('.stm5 .key[data-control=country], .stm5 .key[data-control=station]'));
    const docOutside = e => {
      if (hwKey(e)) return;
      const path = e.composedPath();
      if (!pk.hidden && !path.includes(pk) && !path.includes(cBox) && !path.includes(selC)) closePop(false);
      if (!spk.hidden && !path.includes(spk) && !path.includes(vfd) && !path.includes(selS)) closeS(false);
    };
    document.addEventListener('pointerdown', docOutside);
  }

  // ---------- 0.7.3 MEMORY 1-6: click recalls (and plays), Shift+click or a long press stores. Per device, by station uuid + country ----------
  const PKEY = 'omakardeck.radio.presets.v1';
  const presets = (() => { try { const v = JSON.parse(localStorage.getItem(PKEY)); return Array.from({ length: 6 }, (_, i) => { const p = v?.[i]; return p && typeof p.id === 'string' && /^[A-Z]{2}$/.test(p.cc) ? { id: p.id.slice(0, 64), cc: p.cc, name: String(p.name || '').slice(0, 60) } : null; }); } catch { return Array(6).fill(null); } })();
  const memOff = new Set();
  const presetLive = i => { const p = presets[i]; return !!p && p.id === list[idx]?.id; };
  function paintPresets() {
    for (const n of [...memOff]) if (!presetLive(n)) memOff.delete(n);
    let mem = false;
    pKeys.forEach((k, i) => { const p = presets[i], cur = presetLive(i) && !memOff.has(i); mem ||= cur; k.classList.toggle('set', !!p); k.classList.toggle('cur', cur); k.setAttribute('aria-label', 'Memory ' + (i + 1) + (p ? ': ' + p.name + ' (' + p.cc + ')' : ': empty') + '. Press to recall, tap again to release, Shift or long press to store'); });
    indMe.classList.toggle('on', mem);
    skinSync();
  }
  const storePin = i => {
    if (i < 0 || i > 3 || !curLink) return;
    pins[i] = { url: curLink.url, title: curLink.title, kind: curLink.kind, id: curLink.id || '' };
    pinSel = i; savePins(); paintRaptor();
    pKeys[i].classList.remove('stored'); void pKeys[i].offsetWidth; pKeys[i].classList.add('stored');
  };
  const recallPin = i => {
    const p = pins[i]; if (!p || i > 3) return;
    stopScan(); flash(pKeys[i]); pinSel = i; curLink = { ...p };
    linkIn.value = p.url;
    const hwIn = body.querySelector('.hw-link'); if (hwIn) hwIn.value = p.url;
    linkPlayer.load(curLink, powered);
    paintRaptor();
  };
  const storePreset = i => {
    if (srcMode === 'raptor') { storePin(i); return; }
    const s = list[idx]; if (!s) return; presets[i] = { id: s.id, cc: st.cc, name: s.name }; memOff.delete(i); try { localStorage.setItem(PKEY, JSON.stringify(presets)); } catch {} paintPresets(); pKeys[i].classList.remove('stored'); void pKeys[i].offsetWidth; pKeys[i].classList.add('stored'); };
  const recallPreset = i => {
    if (srcMode === 'raptor') { recallPin(i); return; }
    const p = presets[i]; if (!p) return;
    if (presetLive(i) && !memOff.has(i)) { memOff.add(i); paintPresets(); return; }
    memOff.delete(i);
    stopScan(); flash(pKeys[i]);
    if (p.cc !== st.cc || !pool.loaded) { setCountry(p.cc, p.id, true); return; }
    let j = list.findIndex(s => s.id === p.id);
    if (j < 0 && pool.some(s => s.id === p.id)) { st.band = 0; paintBands(); rebuild(p.id); j = idx; }
    if (j < 0) return;
    if (j !== idx) { fail.dir = 1; idx = j; paint(); save(); acc = 0; tAt = performance.now(); paintEl(); }
    if (playing) { clearTimeout(deb); start(); } else setPlaying(true);
  };
  pKeys.forEach((k, i) => {
    let lp = 0, held = false;
    k.addEventListener('pointerdown', () => { held = false; clearTimeout(lp); lp = setTimeout(() => { held = true; storePreset(i); }, 650); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) k.addEventListener(ev, () => clearTimeout(lp));
    k.addEventListener('click', e => { if (held) { held = false; return; } if (e.shiftKey) storePreset(i); else recallPreset(i); });
    k.addEventListener('contextmenu', e => e.preventDefault());
  });

  // ---------- BAND keys ----------
  function paintBands() { bKeys.forEach((k, i) => k.setAttribute('aria-pressed', String(i === st.band))); skinSync(); }
  const setBand = b => {
    b = (b + BANDS.length) % BANDS.length; if (b === st.band) return; stopScan();
    const keep = list[idx]?.id; st.band = b; paintBands(); save(); if (!pool.loaded) return;
    rebuild(keep); failed = new Set();
    if (playing) { if (!list.length) setPlaying(false); else if (list[idx]?.id !== keep) { clearTimeout(deb); start(); } }
  };
  bKeys.forEach((k, i) => k.addEventListener('click', () => setBand(i)));

  // ---------- SCAN: ~8 s per station until pressed again or a station is picked ----------
  let scanT = 0;
  function stopScan() { if (!scanT) return; clearInterval(scanT); scanT = 0; scanK.setAttribute('aria-pressed', 'false'); indAu.classList.remove('on'); root.dataset.scan = ''; skinSync(); }
  const startScan = () => {
    if (!powered || scanT) return;
    if (srcMode === 'raptor') {
      if (!pins.some(Boolean)) return;
      scanK.setAttribute('aria-pressed', 'true'); indAu.classList.add('on'); root.dataset.scan = '1';
      if (!curLink) stepPin(1); else linkPlayer.play();
      scanT = setInterval(() => stepPin(1), 8000); skinSync(); return;
    }
    if (!list.length) return; scanK.setAttribute('aria-pressed', 'true'); indAu.classList.add('on'); root.dataset.scan = '1'; if (!playing) setPlaying(true); scanT = setInterval(() => { if (playing) step(1); else stopScan(); }, 8000); skinSync();
  };
  scanK.addEventListener('click', () => scanT ? stopScan() : startScan());

  // ---------- MUTE: silences the output, the stream keeps running ----------
  let muted = false, shuffle = false;
  const setMute = m => { muted = m; aPlain.muted = aCors.muted = m; linkPlayer?.setMute(m); muteK.setAttribute('aria-pressed', String(m)); root.dataset.mute = m ? '1' : ''; skinSync(); };
  muteK.addEventListener('click', () => setMute(!muted));

  // ---------- SLEEP: OFF / 15 / 30 / 60 min, then pauses ----------
  const SLEEPS = [0, 15, 30, 60]; let sleepI = 0, sleepEnd = 0, sleepT = 0;
  const paintSleep = () => {
    const left = sleepEnd ? Math.max(1, Math.ceil((sleepEnd - Date.now()) / 60000)) : 0;
    sleepLive.textContent = sleepEnd ? String(left).padStart(2, '0') : ''; sleepU.textContent = sleepEnd ? 'MIN' : 'OFF';
    sleepK.setAttribute('aria-pressed', String(!!sleepEnd)); sleepK.setAttribute('aria-label', 'Sleep timer: ' + (sleepEnd ? left + ' min left' : 'off') + ' (Z cycles off / 15 / 30 / 60 min)');
  };
  const sleepTick = () => { if (sleepEnd && Date.now() >= sleepEnd) { clearInterval(sleepT); sleepT = 0; sleepEnd = 0; sleepI = 0; setPlaying(false); } paintSleep(); };
  const cycleSleep = () => { sleepI = (sleepI + 1) % SLEEPS.length; clearInterval(sleepT); sleepT = 0; sleepEnd = SLEEPS[sleepI] ? Date.now() + SLEEPS[sleepI] * 60000 : 0; if (sleepEnd) sleepT = setInterval(sleepTick, 1000); paintSleep(); };
  sleepK.addEventListener('click', cycleSleep);
  paintSleep(); paintBands();

  // ---------- EQUALIZER: DSP + painters ----------
  let eqSrc = null, eqIn = null, eqTo = null, eqNodes = [], eqOpen = false;
  const eqBuild = src => {
    eqSrc = src; eqIn = ctx.createGain();
    eqNodes = EQF.map((f, n) => { const b = ctx.createBiquadFilter(); b.type = 'peaking'; b.frequency.value = f; b.Q.value = EQQ[n]; return b; });
    const lim = ctx.createDynamicsCompressor();   // safety limiter: only touches peaks a boost pushes near full scale
    lim.threshold.value = -1.5; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.15;
    eqIn.connect(eqNodes[0]); eqNodes.reduce((a, b) => (a.connect(b), b)).connect(lim); lim.connect(an);
    eqRoute();
  };
  const eqRoute = () => {   // EQ off = the stream goes straight to the analyser, bit for bit as before
    if (!eqSrc) return;
    const to = eq.on ? eqIn : an;   // rewire only on ON / OFF, so slider moves never glitch the stream
    if (to !== eqTo) { if (eqTo) try { eqSrc.disconnect(eqTo); } catch {} eqSrc.connect(to); eqTo = to; }
    const t = ctx.currentTime;
    eqIn.gain.setTargetAtTime(Math.pow(10, eq.pre / 20), t, 0.02);
    eqNodes.forEach((b, n) => b.gain.setTargetAtTime(eq.g[n], t, 0.02));
  };
  const eqY = new Float32Array(51);   // preset curve, viewBox y per 2% step (live display reads it)
  const eqCurve = () => {   // the true response of the 10 peaking filters + preamp (same RBJ math the browser runs), log 40 Hz-20 kHz
    const pts = [], W = 2 * Math.PI / 48000;
    for (let x = 0; x <= 100; x += 2) {
      const w = W * 40 * Math.pow(500, x / 100), c1 = Math.cos(w), c2 = Math.cos(2 * w), s1 = Math.sin(w), s2 = Math.sin(2 * w); let g = eq.pre;
      EQF.forEach((f, n) => {
        if (!eq.g[n]) return;
        const A = Math.pow(10, eq.g[n] / 40), w0 = W * f, al = Math.sin(w0) / (2 * EQQ[n]), k = -2 * Math.cos(w0);
        const m = (b0, b1, b2) => { const re = b0 + b1 * c1 + b2 * c2, im = b1 * s1 + b2 * s2; return re * re + im * im; };
        g += 10 * Math.log10(m(1 + al * A, k, 1 - al * A) / m(1 + al / A, k, 1 - al / A));
      });
      const y = 20 - clamp(g, -13, 13) * 1.4; pts.push(x + ',' + y.toFixed(1)); eqY[x / 2] = y;
    }
    eCurve.setAttribute('points', pts.join(' '));
    eqMorph();
  };

  // ---------- preview Dec 16: LIVE preset display ----------
  // Double display on the same green screen: the dim, still line is the preset curve (where the EQ is set). The bright line is that
  // same curve brought alive: each point rides up and down with the real post-EQ level of its own frequency band (the LEVEL analyser's
  // frequency data, same CORS path), so the line keeps the preset shape while it ripples with the music. A faint fill ties it to the still curve.
  const eqLiveCtx = eCv.getContext('2d');
  const EQN51 = 51, eqLv = new Float32Array(EQN51), eqAv = new Float32Array(EQN51), eqEx = new Float32Array(EQN51), eqFrom = new Float32Array(EQN51), eqShown = new Float32Array(EQN51), eqLy = new Float32Array(EQN51);
  let eqBin = null, eqBinSr = 0, eqRaf = 0, eqSeen = true, eqMorphT = 0, eqLastP = null, eqFreq = null;
  const eqBins = () => {
    if (eqBin && eqBinSr === ctx.sampleRate) return eqBin;
    eqBinSr = ctx.sampleRate; const hz = eqBinSr / an.fftSize;
    return eqBin = Array.from({ length: EQN51 }, (_, i) => { const f = 40 * Math.pow(500, i / 50); return [Math.max(1, Math.floor(f / Math.SQRT2 / hz)), Math.max(2, Math.ceil(f * Math.SQRT2 / hz)), 1 / (1 + Math.pow(f / 14000, 2))]; });
  };
  const eqLiveOn = () => eqOpen && eqSeen && !document.hidden && !reduce.matches && useAn && !!an && (mode === 'live' || mode === 'buffering');
  const eqKey = () => eq.p + eq.pre + eq.g.join();
  const eqMorph = () => {   // preset change: both lines ease from the old shape to the new one in 240 ms
    if (eqLastP !== null && eqLastP !== eqKey() && !reduce.matches && eqLiveOn()) { eqFrom.set(eqShown); eqMorphT = performance.now(); } else eqMorphT = 0;
    eqLastP = eqKey();
    if (!eqRaf && eqLiveOn()) eqRaf = requestAnimationFrame(eqDraw); else if (!eqLiveOn()) eqStill();
  };
  const eqStill = () => { if (eqRaf) cancelAnimationFrame(eqRaf); eqRaf = 0; eVfd.classList.remove('eq-anim'); };
  const eqPath = (g, ys) => { g.beginPath(); for (let i = 0; i < EQN51; i++) i ? g.lineTo(i * 2, ys[i]) : g.moveTo(0, ys[i]); };
  const eqDraw = now => {
    eqRaf = 0;
    if (!eqLiveOn()) { eqStill(); return; }
    const w = eCv.clientWidth, hgt = eCv.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
    if (eCv.width !== Math.round(w * dpr) || eCv.height !== Math.round(hgt * dpr)) { eCv.width = Math.round(w * dpr); eCv.height = Math.round(hgt * dpr); }
    const g = eqLiveCtx; g.setTransform(dpr * w / 100, 0, 0, dpr * hgt / 40, 0, 0);
    g.clearRect(0, 0, 100, 40);
    // band levels: max bin in a half-octave window around each curve point, dB -> 0..1, fast rise, slower fall, then 1-2-1 smoothing across bands
    eqFreq ||= new Uint8Array(an.frequencyBinCount); an.smoothingTimeConstant = .45; an.getByteFrequencyData(eqFreq);   // livelier than the default .8 (frequency data only; the LEVEL meter reads time-domain data)
    const bins = eqBins(), lo = an.minDecibels, hi = an.maxDecibels;
    for (let i = 0; i < EQN51; i++) {
      const [a, b, roll] = bins[i]; let m = 0; for (let k = a; k <= b && k < eqFreq.length; k++) if (eqFreq[k] > m) m = eqFreq[k];
      const v = Math.pow(clamp((lo + m / 255 * (hi - lo) + 86) / 62, 0, 1), .7) * roll;
      eqLv[i] += (v - eqLv[i]) * (v > eqLv[i] ? .5 : .14);
      eqAv[i] += (eqLv[i] - eqAv[i]) * .025;   // slow average (~0.7 s) of this band
    }
    for (let i = 0; i < EQN51; i++) eqEx[i] = clamp(eqLv[i] + 2.4 * (eqLv[i] - eqAv[i]), 0, 1.2) * Math.min(1, eqLv[i] * 4);   // exaggerate each band's swing around its own average, so beats and swells read clearly
    // reference curve (with the 240 ms preset morph)
    const mt = eqMorphT ? Math.min(1, (now - eqMorphT) / 240) : 1, e = 1 - Math.pow(1 - mt, 3);
    for (let i = 0; i < EQN51; i++) eqShown[i] = eqMorphT ? eqFrom[i] + (eqY[i] - eqFrom[i]) * e : eqY[i];
    if (mt >= 1) eqMorphT = 0;
    for (let i = 0; i < EQN51; i++) {
      const a = eqEx[i > 0 ? i - 1 : 0], b = eqEx[i], c = eqEx[i < EQN51 - 1 ? i + 1 : i];
      eqLy[i] = clamp(eqShown[i] + 2.5 - (a + 2 * b + c) / 4 * 15, 1.2, 38.8);   // rests 2.5 units under the preset curve; a loud band lifts it up to 15 units above
    }
    // faint fill between the still preset curve and the live line
    eqPath(g, eqLy); for (let i = EQN51 - 1; i >= 0; i--) g.lineTo(i * 2, eqShown[i]); g.closePath();
    g.fillStyle = 'rgba(116,244,208,.16)'; g.fill();
    // still preset curve, dim
    eqPath(g, eqShown); g.lineWidth = 1; g.strokeStyle = 'rgba(116,244,208,.5)'; g.setLineDash([2.2, 1.8]); g.stroke(); g.setLineDash([]);
    // live line, bright
    eqPath(g, eqLy); g.lineWidth = 1.7; g.strokeStyle = '#b8ffe6'; g.shadowColor = 'rgba(116,244,208,.85)'; g.shadowBlur = 3 * dpr; g.stroke(); g.shadowBlur = 0;
    eVfd.classList.add('eq-anim');
    eqRaf = requestAnimationFrame(eqDraw);
  };
  const eqSync = () => { if (eqLiveOn()) { if (!eqRaf) eqRaf = requestAnimationFrame(eqDraw); } else eqStill(); };
  document.addEventListener('visibilitychange', eqSync);
  reduce.addEventListener?.('change', eqSync);
  new IntersectionObserver(en => { eqSeen = en[0].isIntersecting; eqSync(); }).observe(eVfd);

  const eqStat = () => {
    const s = !eq.on ? ['off', 'EQ OFF \u00b7 FLAT PATH'] : mode !== 'live' && mode !== 'buffering' ? ['idle', 'EQ ON \u00b7 PRESS PLAY'] : useAn ? ['live', 'EQ ON \u00b7 DSP LIVE'] : ['byp', 'BYPASS \u00b7 THIS STATION BLOCKS EQ'];
    eLamp.dataset.s = s[0]; eStat.textContent = s[1];
    eVfd.title = s[0] === 'byp' ? 'This stream sends no CORS headers, so the browser will not let the page process its audio. It plays untouched.' : '';
    eqK.classList.toggle('eq-act', eq.on); root.dataset.eqs = s[0];
  };
  const eqPaint = () => {
    const set = (c, v) => { c.i.value = String(v); c.o.textContent = fmtDb(v); c.i.setAttribute('aria-valuetext', fmtDb(v) + ' dB'); c.el.style.setProperty('--eqv', ((v + 12) / 24).toFixed(3)); };
    set(ePre, eq.pre); eBands.forEach((b, n) => set(b, eq.g[n]));
    eOn.setAttribute('aria-pressed', String(eq.on)); eName.textContent = eq.p;
    ePk.forEach(k => k.setAttribute('aria-pressed', String(k.dataset.p === eq.p)));
    eqCurve(); eqStat();
  };
  const eqSet = (fn, route = true) => { fn(); eqSave(); eqPaint(); if (route && eqSrc) eqRoute(); };
  eOn.addEventListener('click', () => eqSet(() => { eq.on = !eq.on; }));
  ePk.forEach(k => k.addEventListener('click', () => eqSet(() => { const v = EQP[k.dataset.p]; eq.p = k.dataset.p; eq.pre = v[0]; eq.g = v.slice(1); eq.on = true; })));
  ePre.i.addEventListener('input', () => eqSet(() => { eq.pre = +ePre.i.value; eq.p = 'USER'; eq.on = true; }));
  eBands.forEach((b, n) => b.i.addEventListener('input', () => eqSet(() => { eq.g[n] = +b.i.value; eq.p = 'USER'; eq.on = true; })));
  eBands.concat(ePre).forEach(c => c.i.addEventListener('dblclick', () => { c.i.value = '0'; c.i.dispatchEvent(new Event('input')); }));   // double-click a slider = 0 dB
  const eqView = open => {
    eqOpen = open; root.dataset.eq = open ? '1' : ''; eqK.setAttribute('aria-pressed', String(open));
    eqK.setAttribute('aria-label', open ? 'Equalizer: back to the radio (E)' : 'Equalizer: open the 10-band EQ (E)');
    if (open) eqPaint();
    eqSync();
  };
  eqK.addEventListener('click', () => eqView(!eqOpen));
  eBack.addEventListener('click', () => { eqView(false); eqK.focus({ preventScroll: true }); });

  // ---------- keyboard: C country · 1-6 memory (Shift stores) · B band · A scan · U mute · Z sleep · E equalizer ----------
  const onKey = e => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || !body.isConnected || !body.offsetParent || skinMenuOpen) return;
    if (e.target.matches?.('input,textarea,select') || document.querySelector('dialog[open]') || !spk.hidden) return;
    const k = e.key.toLowerCase(), dg = /^Digit([1-6])$/.exec(e.code || '');
    if (dg) { e.preventDefault(); const i = +dg[1] - 1; if (e.shiftKey) storePreset(i); else recallPreset(i); flash(pKeys[i]); return; }
    if (e.shiftKey && k !== 'b') return;
    if (k === 'c') { e.preventDefault(); pk.hidden ? openPop() : closePop(); }
    else if (k === 'b') { e.preventDefault(); setBand(st.band + (e.shiftKey ? -1 : 1)); flash(bKeys[st.band]); }
    else if (k === 'a') { e.preventDefault(); scanT ? stopScan() : startScan(); flash(scanK); }
    else if (k === 'u') { e.preventDefault(); setMute(!muted); flash(muteK); }
    else if (k === 'z') { e.preventDefault(); cycleSleep(); flash(sleepK); }
    else if (k === 'e') { if (document.documentElement.dataset.edit) return; e.preventDefault(); eqView(!eqOpen); flash(eqK); }   // E still leaves edit mode
    else if (k === 'm') { e.preventDefault(); toggleSrc(); flash(modeK); }
  };
  addEventListener('keydown', onKey);

  const loadLink = raw => {
    const link = parseLink(raw);
    if (!link) return false;
    if (srcMode !== 'raptor') toggleSrc('raptor');
    curLink = link;
    linkIn.value = link.url;
    const hwIn = body.querySelector('.hw-link'); if (hwIn) hwIn.value = link.url;
    linkPlayer.load(link, powered);
    paintRaptor();
    return true;
  };
  const toggleSrc = want => {
    const next = want === 'raptor' || want === 'radio' ? want : (srcMode === 'raptor' ? 'radio' : 'raptor');
    if (next === srcMode) { paintSrcUi(); return; }
    stopScan();
    if (next === 'raptor') {
      playing = false; tok++; clearTimeout(deb); stopAudio();
      srcMode = 'raptor';
      setState(curLink ? 'paused' : 'standby');
      paintRaptor();
    } else {
      linkPlayer.halt();
      srcMode = 'radio';
      setState(everPlayed && list.length ? 'paused' : 'standby');
      paint();
    }
    paintSrcUi();
    skinSync();
  };
  modeK.addEventListener('click', () => { if (powered) toggleSrc(); });
  linkIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); loadLink(linkIn.value); } });
  const takeDrop = e => {
    const raw = e.dataTransfer?.getData('text/uri-list') || e.dataTransfer?.getData('text') || '';
    if (!parseLink(raw)) return;
    e.preventDefault();
    loadLink(raw);
  };
  panel.addEventListener('dragover', e => e.preventDefault());
  panel.addEventListener('drop', takeDrop);
  const onPaste = e => {
    if (e.target.matches?.('input,textarea,select') && !e.target.classList.contains('rd-link') && !e.target.classList.contains('hw-link')) return;
    const t = e.clipboardData?.getData('text') || '';
    if (!parseLink(t)) return;
    e.preventDefault();
    loadLink(t);
  };
  addEventListener('paste', onPaste);

  // ---------- boot ----------
  eqLive = true; eqPaint(); eqSync();
  paintVol(); setState('standby'); paintCountry(); paintSrcUi();
  if (srcMode === 'raptor') paintRaptor();
  const tc = setInterval(paintTime, 1000);
  Promise.all([countryMeta(), countries().catch(() => [])]).then(([m, c]) => { M = m; cty = c; if (cty.length && !cty.some(x => x.cc === st.cc)) st.cc = 'US'; paintCountry(); });
  setCountry(st.cc, st.id);
  const ro = new ResizeObserver(() => { if (srcMode === 'raptor') paintRaptor(); else if (list[idx]) marquee(list[idx].name.toUpperCase()); }); ro.observe(mq);

  // ---- hardware skins: RACK is the built-in faceplate. Mobile /deck picks a skin from one dropdown. /radio keeps its pill row in the hidden header. ----
  const skinSw = h('span', radioApp
    ? { class: 'rd-skin', role: 'group', 'aria-label': 'KP Radio skin' }
    : { class: 'rd-skin rd-skin-dd' });
  if (radioApp) panel.querySelector('.ph .sp')?.after(skinSw);
  else panel.querySelector('.ph')?.append(skinSw);
  const skinNameEl = h('span', { class: 'rd-skin-name' }, 'RACK');
  const skinBtn = h('button', {
    type: 'button', class: 'rd-skin-btn', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-controls': 'rd-skin-list', 'aria-label': 'KP Radio skin'
  }, skinNameEl, h('svg:svg', { class: 'rd-skin-caret', viewBox: '0 0 12 8', width: '12', height: '8', 'aria-hidden': 'true', focusable: 'false' },
    h('svg:polygon', { points: '0,0 12,0 6,8' })));
  const skinMenu = h('ul', { id: 'rd-skin-list', class: 'rd-skin-menu', role: 'listbox', hidden: true, 'aria-label': 'KP Radio skin' });
  if (!radioApp) skinSw.append(skinBtn, skinMenu);
  const listedSkins = () => radioApp ? skinReg.skins.filter(s => s.kind === 'hardware') : skinReg.skins;
  const fallbackSkin = () => radioApp ? RADIO_SKIN : DECK_SKIN;
  const closeSkinMenu = focusBtn => {
    skinMenuOpen = false;
    if (radioApp) return;
    skinMenu.hidden = true;
    skinBtn.setAttribute('aria-expanded', 'false');
    skinMenu.removeAttribute('aria-activedescendant');
    if (focusBtn) skinBtn.focus({ preventScroll: true });
  };
  const placeSkinMenu = () => {
    if (radioApp || skinMenu.hidden) return;
    const r = skinBtn.getBoundingClientRect();
    const vw = document.documentElement.clientWidth || innerWidth;
    const vh = innerHeight || document.documentElement.clientHeight;
    const margin = 8, gap = 4;
    const width = Math.min(Math.max(252, Math.ceil(r.width)), Math.max(160, vw - margin * 2));
    let left = r.right - width;
    if (left < margin) left = margin;
    if (left + width > vw - margin) left = Math.max(margin, vw - margin - width);
    skinMenu.style.width = width + 'px';
    skinMenu.style.left = left + 'px';
    let top = Math.round(r.bottom + gap);
    const spaceBelow = vh - top - margin;
    const spaceAbove = r.top - margin - gap;
    if (spaceBelow < 128 && spaceAbove > spaceBelow) {
      skinMenu.style.maxHeight = Math.max(96, Math.min(320, spaceAbove)) + 'px';
      top = Math.max(margin, Math.round(r.top - gap - skinMenu.offsetHeight));
    } else skinMenu.style.maxHeight = Math.max(96, Math.min(320, spaceBelow)) + 'px';
    skinMenu.style.top = top + 'px';
  };
  const paintSkinSw = () => {
    const skins = listedSkins();
    if (radioApp) {
      skinSw.replaceChildren(...skins.map(s => h('button', { type: 'button', 'data-skin': s.id, 'aria-pressed': String(s.id === skinId) }, s.name)));
    } else {
      const cur = skins.find(s => s.id === skinId) || skins[0];
      const name = cur?.name || 'RACK';
      skinNameEl.textContent = name;
      skinBtn.setAttribute('aria-label', 'KP Radio skin, ' + name);
      skinBtn.dataset.current = cur?.id || 'rack';
      const focusId = skinMenuOpen ? (document.activeElement?.closest?.('[data-skin]')?.dataset.skin || '') : '';
      skinMenu.replaceChildren(...skins.map(s => {
        const on = s.id === skinId;
        return h('li', {
          id: 'rd-skin-opt-' + s.id, role: 'option', 'data-skin': s.id, 'aria-selected': on ? 'true' : 'false',
          tabindex: (focusId ? s.id === focusId : on) ? '0' : '-1', class: on ? 'on' : ''
        },
          h('span', { class: 'rd-skin-mark', 'aria-hidden': 'true' }, on ? '\u25B6' : ''),
          h('b', null, s.name),
          h('small', null, skinSubtitle(s)));
      }));
      const active = skinMenu.querySelector('[tabindex="0"]');
      if (active) skinMenu.setAttribute('aria-activedescendant', active.id);
      if (skinMenuOpen) placeSkinMenu();
    }
    const hide = deckRackOnly();
    if (hide) closeSkinMenu(false);
    skinSw.hidden = hide;
    if (hide) skinSw.setAttribute('aria-hidden', 'true'); else skinSw.removeAttribute('aria-hidden');
  };
  const openSkinMenu = (focusList = false) => {
    if (radioApp || deckRackOnly()) return;
    skinMenuOpen = true;
    skinMenu.hidden = false;
    skinBtn.setAttribute('aria-expanded', 'true');
    paintSkinSw();
    placeSkinMenu();
    if (!focusList) return;
    const cur = skinMenu.querySelector('[aria-selected="true"]') || skinMenu.querySelector('[role="option"]');
    if (!cur) return;
    skinMenu.querySelectorAll('[role="option"]').forEach(el => { el.tabIndex = el === cur ? 0 : -1; });
    skinMenu.setAttribute('aria-activedescendant', cur.id);
    cur.focus({ preventScroll: true });
  };
  const moveSkinOpt = dir => {
    const items = [...skinMenu.querySelectorAll('[role="option"]')];
    if (!items.length) return;
    let i = items.findIndex(el => el === document.activeElement);
    if (i < 0) i = Math.max(0, items.findIndex(el => el.tabIndex === 0));
    const n = items[(i + dir + items.length) % items.length];
    items.forEach(el => { el.tabIndex = el === n ? 0 : -1; });
    skinMenu.setAttribute('aria-activedescendant', n.id);
    n.focus({ preventScroll: true });
  };
  paintSkinSw();
  const clockTxt = () => { try { return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date()); } catch { return ''; } };
  const localParts = () => {
    const tz = M[st.cc]?.[1];
    if (!tz) return { day: '', date: '', time: '' };
    try {
      const d = new Date();
      return {
        day: new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short' }).format(d).toUpperCase(),
        date: new Intl.DateTimeFormat('en-US', { timeZone: tz, month: 'short', day: 'numeric' }).format(d).toUpperCase(),
        time: new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(d).toUpperCase()
      };
    } catch { return { day: '', date: '', time: '' }; }
  };
  const radioApi = {
    state: () => {
      const wx = capWx(st.cc);
      const local = localParts();
      const station = srcMode === 'raptor' ? null : list[idx];
      return {
      powered, knobMode, memSel, vol: st.vol, band: st.band, bands: BANDS.length, bandName: BANDS[st.band][0],
      cc: st.cc, country: cname(st.cc),
      flag: st.cc ? flagUrl(st.cc, M) : '',
      city: srcMode === 'raptor' ? '' : (station?.city || M[st.cc]?.[0] || ''),
      place: srcMode === 'raptor' ? '' : (station?.city || ''),
      capital: M[st.cc]?.[0] || '',
      temp: wx ? Math.round(wx.temp) : null,
      tempF: wx ? Math.round(wx.temp * 9 / 5 + 32) : null,
      localDay: local.day, localDate: local.date, localTime: local.time,
      station: srcMode === 'raptor' ? (curLink?.title || '') : (station?.name || ''),
      idx: srcMode === 'raptor' ? pinSel : idx, n: srcMode === 'raptor' ? 4 : list.length,
      status: mode, scan: !!scanT, muted, shuffle, clock: clockTxt(), skin: skinId, src: srcMode,
      genre: srcMode === 'raptor' ? (curLink?.kind === 'yt' ? 'youtube' : curLink ? 'stream' : '') : (station?.tag || ''),
      codec: srcMode === 'raptor' ? (curLink?.kind === 'yt' ? 'YT' : '') : (station?.codec || ''),
      kbps: srcMode === 'raptor' ? 0 : (station?.kbps || 0),
      level: lv,
      memLabel: srcMode === 'raptor' ? (pins[memSel]?.title || '') : (presets[memSel]?.name || ''),
      presets: srcMode === 'raptor'
        ? pins.map((p, i) => p ? { name: p.title || p.url, cur: !!curLink && p.url === curLink.url, i } : { cur: false, i })
        : presets.map((p, i) => p ? { ...p, cur: p.id === list[idx]?.id && !memOff.has(i) } : { cur: false, i })
      };
    },
    meter: () => {
      const live = mode === 'live' || mode === 'buffering';
      const pull = (node, which) => {
        if (!node) return null;
        const n = node.frequencyBinCount;
        if (which === 'l') { if (!bufL || bufL.length !== n) bufL = new Uint8Array(n); node.getByteFrequencyData(bufL); return bufL; }
        if (!bufR || bufR.length !== n) bufR = new Uint8Array(n);
        node.getByteFrequencyData(bufR);
        return bufR;
      };
      const energy = (buf, a, b) => {
        if (!buf) return 0;
        let sum = 0, n = 0;
        const hi = Math.min(buf.length, b);
        for (let i = a; i < hi; i++) { sum += buf[i]; n++; }
        return n ? Math.pow((sum / n) / 255, 0.72) : 0;
      };
      if (useAn && an && anBuf) {
        if (!freqBuf || freqBuf.length !== an.frequencyBinCount) freqBuf = new Uint8Array(an.frequencyBinCount);
        an.getByteFrequencyData(freqBuf);
        an.getByteTimeDomainData(anBuf);
        const leftBuf = pull(anL, 'l');
        const rightBuf = pull(anR, 'r');
        let left = leftBuf ? energy(leftBuf, 2, 90) : null;
        let right = rightBuf ? energy(rightBuf, 2, 90) : null;
        const bass = Math.max(energy(freqBuf, 1, 10), energy(leftBuf, 1, 8), energy(rightBuf, 1, 8));
        if (left != null && right != null) {
          if (left < 0.05 && right > 0.08) left = left * 0.28 + right * 0.72;
          if (right < 0.05 && left > 0.08) right = right * 0.28 + left * 0.72;
        }
        return { live, real: true, freq: freqBuf, wave: anBuf, level: lv, left, right, bass };
      }
      return { live, real: false, freq: null, wave: null, level: lv, left: null, right: null, bass: null };
    },
    countries: () => cty,
    flagFor: cc => cc ? flagUrl(cc, M) : '',
    stations: () => list,
    presets: () => srcMode === 'raptor'
      ? pins.map((p, i) => p ? { name: p.title || p.url, i, cur: !!curLink && p.url === curLink.url } : { i, cur: false, name: '' })
      : presets.map((p, i) => p ? { ...p, i, cur: p.id === list[idx]?.id && !memOff.has(i) } : { i, cur: false, name: '' }),
    skins: () => listedSkins(),
    setSkin: id => setSkin(id),
    toggleMute: () => { if (powered) setMute(!muted); },
    shuffle: () => {
      if (!powered || srcMode === 'raptor' || list.length < 2) return;
      shuffle = false;
      radioApi.shuffleHop();
      skinSync();
    },
    setCountry: cc => { if (cc && cc !== st.cc) { stopScan(); setCountry(cc); } },
    tuneTo: i => { if (i == null || i < 0 || i >= list.length) return; stopScan(); if (i !== idx) { fail.dir = 1; idx = i; paint(); save(); } if (playing) { clearTimeout(deb); start(); } },
    step: d => { if (powered) uStep(d); },
    prev: () => { if (!powered) return; if (shuffle && list.length > 1) radioApi.shuffleHop(); else uStep(-1); },
    next: () => { if (!powered) return; if (shuffle && list.length > 1) radioApi.shuffleHop(); else uStep(1); },
    shuffleHop: () => {
      if (!powered || list.length < 2) return;
      let n = idx;
      while (n === idx) n = Math.floor(Math.random() * list.length);
      stopScan(); fail.dir = 1; idx = n; paint(); save();
      if (playing) { clearTimeout(deb); start(); }
    },
    setVol: v => { if (powered) setVol(v); },
    cycleBand: d => { if (powered) setBand(st.band + d); },
    toggleSrc: want => { if (powered) toggleSrc(want); },
    loadLink: raw => loadLink(raw),
    cycleMem: d => { memSel = (memSel + d + 6) % 6; skinSync(); },
    recallMem: () => { if (presets[memSel]) recallPreset(memSel); else storePreset(memSel); },
    preset: i => { if (powered) recallPreset(i); },
    storePreset: i => { if (powered) storePreset(i); },
    playPause: () => { if (powered) setPlaying(!(mode === 'live' || mode === 'buffering')); },
    play: () => { if (!powered) return; if (mode === 'live' || mode === 'buffering') setPlaying(false); else setPlaying(true); },
    stop: () => { if (powered) setPlaying(false); },
    scan: () => { if (!powered) return; scanT ? stopScan() : startScan(); },
    cycleMode: () => { knobMode = MODES[(MODES.indexOf(knobMode) + 1) % MODES.length]; skinSync(); },
    setPower: on => {
      powered = !!on;
      if (!powered) memOff.clear();
      if (!powered) {
        if (srcMode === 'raptor') { linkPlayer.halt(); setState('standby'); }
        else setPlaying(false);
        if (skinUi) skinUi.closePick();
      } else if (srcMode === 'raptor') { if (curLink) linkPlayer.load(curLink, true); }
      else if (list.length) setPlaying(true);
      skinSync();
    }
  };
  const markSkin = () => { if (!stack) document.documentElement.dataset.radioSkin = skinId; dispatchEvent(new Event('resize')); };
  const hardwareSkin = id => skinReg.skins.some(s => s.id === id && s.kind === 'hardware');
  const showRack = () => {
    skinUi?.unmount(); skinUi = null; skinSync = () => {};
    document.documentElement.style.removeProperty('--hw-tone');
    body.classList.remove('rd-hw'); root.hidden = false;
    linkPlayer.place(body);
    if (!powered) { powered = true; }
    paintSkinSw(); markSkin();
    paintSrcUi(); if (srcMode === 'raptor') paintRaptor();
  };
  const showHw = async id => {
    try {
      const man = await loadSkin(id);
      if (skinId !== id) return;
      skinUi?.unmount();
      body.classList.add('rd-hw'); root.hidden = true;
      skinUi = mountSkin(body, man, radioApi);
      const screen = skinUi.el.querySelector('.hw-screen');
      if (screen) linkPlayer.place(screen);
      skinSync = () => skinUi?.sync();
      skinSync(); paintSkinSw(); markSkin();
      const chassis = skinUi.el.querySelector('.hw-chassis');
      if (chassis?.decode) await chassis.decode().catch(() => {});
      else if (chassis && !chassis.complete) await new Promise(res => chassis.addEventListener('load', res, { once: true }));
    } catch {
      if (radioApp) {
        if (skinId !== RADIO_SKIN) { skinId = RADIO_SKIN; showHw(skinId); }
        return;
      }
      skinId = DECK_SKIN; try { localStorage.setItem(SKIN_KEY, DECK_SKIN); } catch {} showRack();
    }
  };
  const holdRadioView = () => {
    if (document.documentElement.dataset.app === 'radio') return () => {};
    const top = panel.getBoundingClientRect().top;
    const html = document.documentElement;
    const prevAnchor = html.style.overflowAnchor;
    const prevBehavior = html.style.scrollBehavior;
    html.style.overflowAnchor = 'none';
    html.style.scrollBehavior = 'auto';
    panel.style.overflowAnchor = 'none';
    const restore = () => {
      let dy = panel.getBoundingClientRect().top - top;
      if (Math.abs(dy) > 0.4) window.scrollBy(0, dy);
      dy = panel.getBoundingClientRect().top - top;
      // A shorter skin can clamp scrollY at the new page bottom, so grow the page just enough to put the panel back.
      if (dy > 0.4 && (document.documentElement.dataset.layout === 'mobile' || innerWidth <= 760)) {
        const html = document.documentElement;
        const need = html.scrollHeight + Math.ceil(dy) + 2;
        const held = parseFloat(html.style.minHeight) || 0;
        if (need > held) html.style.minHeight = need + 'px';
        window.scrollBy(0, panel.getBoundingClientRect().top - top);
      }
    };
    return () => {
      restore();
      requestAnimationFrame(() => {
        restore();
        requestAnimationFrame(() => {
          restore();
          setTimeout(() => {
            restore();
            html.style.overflowAnchor = prevAnchor;
            html.style.scrollBehavior = prevBehavior;
          }, 280);
        });
      });
    };
  };
  const applySkin = (id, persist) => {
    const release = holdRadioView();
    skinId = hardwareSkin(id) ? id : fallbackSkin();
    if (persist) try { localStorage.setItem(SKIN_KEY, skinId); } catch {}
    if (skinId === 'rack') { showRack(); release(); }
    else showHw(skinId).finally(release);
  };
  const setSkin = id => {
    if (deckRackOnly()) { if (skinId !== 'rack' || skinUi) applySkin(DECK_SKIN, false); else paintSkinSw(); return; }
    applySkin(id, true);
  };
  let deckLock = deckRackOnly();
  const syncDeckSkin = () => {
    if (radioApp) return;
    const lock = deckRackOnly();
    paintSkinSw();
    if (lock === deckLock) return;
    deckLock = lock;
    if (lock) {
      if (document.documentElement.style.minHeight) document.documentElement.style.minHeight = '';
      if (skinId !== 'rack' || skinUi) applySkin(DECK_SKIN, false);
      return;
    }
    const want = readSavedSkin() || DECK_SKIN;
    const next = want === 'rack' || hardwareSkin(want) ? want : DECK_SKIN;
    if (next !== skinId) applySkin(next, false);
  };
  let deckSkinRz = 0;
  const onDeckSkin = () => { cancelAnimationFrame(deckSkinRz); deckSkinRz = requestAnimationFrame(syncDeckSkin); };
  addEventListener('resize', onDeckSkin);
  addEventListener('orientationchange', onDeckSkin);
  const offDeckSkin = bus.on('layoutmode', onDeckSkin);
  const onSkinPlace = () => { if (skinMenuOpen) placeSkinMenu(); };
  const onSkinOut = e => {
    if (!skinMenuOpen || skinSw.contains(e.target)) return;
    closeSkinMenu(false);
  };
  const onSkinKey = e => {
    if (radioApp || !skinSw.isConnected || skinSw.hidden) return;
    const inMenu = e.target === skinBtn || skinMenu.contains(e.target);
    if (e.key === 'Escape') {
      if (!skinMenuOpen) return;
      e.preventDefault();
      e.stopPropagation();
      closeSkinMenu(true);
      return;
    }
    if (!inMenu) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!skinMenuOpen) openSkinMenu(true);
      else moveSkinOpt(e.key === 'ArrowDown' ? 1 : -1);
    } else if ((e.key === 'Enter' || e.key === ' ') && e.target === skinBtn && !skinMenuOpen) {
      e.preventDefault();
      openSkinMenu();
    } else if ((e.key === 'Enter' || e.key === ' ') && skinMenuOpen) {
      const li = e.target.closest?.('[data-skin]') || skinMenu.querySelector('[tabindex="0"]');
      if (!li) return;
      e.preventDefault();
      const id = li.dataset.skin;
      closeSkinMenu(false);
      setSkin(id);
    }
  };
  if (radioApp) {
    skinSw.addEventListener('pointerdown', e => {
      const b = e.target.closest('button[data-skin]');
      if (b) b.focus({ preventScroll: true });
    });
    skinSw.addEventListener('click', e => { const b = e.target.closest('button[data-skin]'); if (b) setSkin(b.dataset.skin); });
  } else {
    skinBtn.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') skinBtn.focus({ preventScroll: true }); });
    skinBtn.addEventListener('click', () => { if (skinMenuOpen) closeSkinMenu(false); else openSkinMenu(); });
    skinMenu.addEventListener('click', e => {
      const li = e.target.closest('[data-skin]');
      if (!li) return;
      const id = li.dataset.skin;
      closeSkinMenu(false);
      setSkin(id);
    });
    document.addEventListener('pointerdown', onSkinOut, true);
    addEventListener('keydown', onSkinKey);
    addEventListener('scroll', onSkinPlace, true);
    addEventListener('resize', onSkinPlace);
  }
  loadRegistry().then(reg => {
    if (reg?.skins?.length) skinReg = reg;
    if (radioApp) {
      if (!hardwareSkin(skinId)) skinId = RADIO_SKIN;
    } else if (deckRackOnly()) {
      skinId = DECK_SKIN;
    } else if (skinId !== 'rack' && !hardwareSkin(skinId)) {
      skinId = DECK_SKIN; try { localStorage.setItem(SKIN_KEY, DECK_SKIN); } catch {}
    }
    paintSkinSw();
    if (skinId !== 'rack' && !skinUi) showHw(skinId); else markSkin();
  }).catch(() => {});
  if (skinId !== 'rack') showHw(skinId); else { paintSkinSw(); markSkin(); }

  if (stack) Object.assign(stack, { api: radioApi, audio: [aPlain, aCors], root, glass, pickers: [pk, spk], openStations: () => (spk.hidden ? openS() : closeS()), openCountry: () => (pk.hidden ? openPop() : closePop()) });
  return { unmount() { tok++; playing = false; stopScan(); clearInterval(sleepT); removeEventListener('keydown', onKey); removeEventListener('paste', onPaste); stopAudio(); linkPlayer?.destroy(); offPlay(); ro.disconnect(); (stack ? layer : document).removeEventListener('pointerdown', outside); removeEventListener('resize', onResize); removeEventListener('resize', onDeckSkin); removeEventListener('orientationchange', onDeckSkin); offDeckSkin(); cancelAnimationFrame(deckSkinRz); clearTimeout(deb); clearInterval(tc); clearInterval(tEl); cancelAnimationFrame(raf); eqStill(); document.removeEventListener('visibilitychange', eqSync); pk.remove(); shade.remove(); offS(); (stack ? layer : document).removeEventListener('pointerdown', sOutside); removeEventListener('resize', sResize); spk.remove(); sShade.remove(); skinUi?.unmount(); document.removeEventListener('pointerdown', onSkinOut, true); removeEventListener('keydown', onSkinKey); removeEventListener('scroll', onSkinPlace, true); removeEventListener('resize', onSkinPlace); skinSw.remove(); if (!stack) try { ctx?.close(); } catch {} } };
}
