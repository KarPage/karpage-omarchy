// 0.7.1 World Radio: a proper receiver. TUNING knob + SIGNAL meter | country box + dial over a dot-matrix display | LEVEL meter + VOLUME knob,
// with a player-deck transport (PREV · hero PLAY/PAUSE · NEXT) underneath. Live stations from the open Radio Browser directory
// (radio-browser.info: free, keyless). Plays through plain <audio> elements on this page (no mpv, no YouTube). HTTPS streams only.
// Meters: when a stream sends CORS headers it is played through a Web Audio analyser and the LEVEL needle follows the real signal; any other
// stream plays untouched (never routed through Web Audio, which would mute it) and the needle follows a simulated level.
import { h, bus, clamp, setChip } from '../util.js';

export const meta = { title: 'World radio', serial: 'RAD-0006', chip: true };
const KEY = 'omakardeck.radio.v1';
const HOSTS = ['de1', 'de2', 'fi1'].map(s => 'https://' + s + '.api.radio-browser.info');   // official mirrors (all.api.radio-browser.info lists them)
const MAX = 40, TIMEOUT = 9000, SKIPS = 6, CORS_WAIT = 3500;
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
      const r = await fetch(base + path, { signal: AbortSignal.timeout(8000), cache: 'force-cache' });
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
    out.push({ id: s.stationuuid, name: tidy(name) || name, url, city: (s.state || '').trim(), codec: (s.codec || '').toUpperCase(), kbps: s.bitrate || 0,
      tag: (s.tags || '').split(',').map(t => t.trim()).find(t => t && t.length <= 14 && !/^\d/.test(t)) || '' });
    if (out.length >= MAX) break;
  }
  return out;
}
const stations = cc => cache('okd.radio.st.' + cc, async () => pick(await api('/json/stations/bycountrycodeexact/' + cc + '?hidebroken=true&order=clickcount&reverse=true&limit=160')))();

const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return { cc: /^[A-Z]{2}$/.test(v?.cc) ? v.cc : 'US', id: typeof v?.id === 'string' ? v.id.slice(0, 64) : '', vol: Number.isInteger(v?.vol) ? clamp(v.vol, 0, 100) : 70 }; } catch { return { cc: 'US', id: '', vol: 70 }; } };

// Hi-fi knob (TUNING and VOLUME): knurled aluminium skirt, spun-metal cap, lit indicator dot. Pure CSS; --a rotates the cap.
const knobFace = () => [h('i', { class: 'rk-ring', 'aria-hidden': 'true' }), h('i', { class: 'rk-skirt', 'aria-hidden': 'true' }, h('i', { class: 'rk-cap' }, h('i', { class: 'rk-dot' })))];

// ---- VU meter: backlit cream window, black scale, red zone, thin needle on a visible pivot. v = 0..1 ----
const HUB = [60, 80], R0 = 54, SPAN = 50;
const pol = (a, r) => [HUB[0] + Math.sin(a * Math.PI / 180) * r, HUB[1] - Math.cos(a * Math.PI / 180) * r];
const f1 = n => n.toFixed(1);
export function meter(label, centre, marks, redFrom) {
  const S = (t, a, txt) => { const e = h('svg:' + t, a); if (txt != null) e.textContent = txt; return e; };
  const arc = (a0, a1, r) => { const p = pol(a0, r), q = pol(a1, r); return 'M' + f1(p[0]) + ' ' + f1(p[1]) + ' A' + r + ' ' + r + ' 0 0 1 ' + f1(q[0]) + ' ' + f1(q[1]); };
  const at = i => -SPAN + i * 2 * SPAN / (marks.length - 1);
  const kids = [S('path', { d: arc(at(redFrom), SPAN, R0 - 1.5), class: 'red' }), S('path', { d: arc(-SPAN, SPAN, R0), class: 'arc' })];
  for (let i = 0; i < marks.length; i++) {
    const a = at(i), p = pol(a, R0 + 1), q = pol(a, R0 - 8), t = pol(a, R0 - 17);
    kids.push(S('line', { class: i >= redFrom ? 'mj hot' : 'mj', x1: f1(p[0]), y1: f1(p[1]), x2: f1(q[0]), y2: f1(q[1]) }), S('text', { class: i >= redFrom ? 'num hot' : 'num', x: f1(t[0]), y: f1(t[1] + 2.8) }, marks[i]));
    if (i < marks.length - 1) for (let k = 1; k <= 3; k++) { const b = a + k * (at(i + 1) - a) / 4, m = pol(b, R0 + 1), n = pol(b, R0 - 4); kids.push(S('line', { class: b >= at(redFrom) ? 'mn hot' : 'mn', x1: f1(m[0]), y1: f1(m[1]), x2: f1(n[0]), y2: f1(n[1]) })); }
  }
  const ndl = S('g', { class: 'ndl' }, null);
  ndl.append(S('line', { x1: 60, y1: 86, x2: 60, y2: 20 }));
  const svg = h('svg:svg', { class: 'vu-svg', viewBox: '0 0 120 100', 'aria-hidden': 'true', focusable: 'false' }, ...kids, S('text', { class: 'vc', x: 60, y: 57 }, centre), S('text', { class: 'vlab', x: 60, y: 97 }, label), ndl, S('circle', { class: 'hub', cx: 60, cy: 80, r: 5.2 }), S('circle', { class: 'hub2', cx: 60, cy: 80, r: 1.8 }));
  const el = h('div', { class: 'rd-mtr', role: 'img', 'aria-label': label + ' meter' }, svg, h('i', { class: 'vu-glass', 'aria-hidden': 'true' }));
  return { el, set: v => ndl.style.transform = 'rotate(' + (-SPAN + clamp(v, 0, 1) * 2 * SPAN).toFixed(2) + 'deg)' };
}

const fmtT = s => { s = Math.floor(s); const m = Math.floor(s / 60); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const ICON = {
  play: () => h('svg:svg', { class: 'rk-ic', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('svg:path', { d: 'M6 3.5 20 12 6 20.5Z' })),
  pause: () => h('svg:svg', { class: 'rk-ic', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('svg:path', { d: 'M5 3.5h5v17H5zM14 3.5h5v17h-5z' })),
  prev: () => h('svg:svg', { class: 'rk-ic', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('svg:path', { d: 'M5 4h2.6v16H5zM20 4v16L9 12z' })),
  next: () => h('svg:svg', { class: 'rk-ic', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('svg:path', { d: 'M16.4 4H19v16h-2.6zM4 4l11 8L4 20z' })),
};

export function mount(body, { panel }) {
  const st = load();
  const chipEl = panel.querySelector('.chip-st');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const aPlain = h('audio', { preload: 'none' }), aCors = h('audio', { preload: 'none' }); aCors.crossOrigin = 'anonymous';
  let au = aPlain, ctx = null, an = null, anBuf = null, useAn = false;
  let list = [], idx = 0, cty = [], M = {}, playing = false, everPlayed = false, mode = 'standby', skips = 0, tmo = 0, deb = 0, tok = 0, failed = new Set();
  const corsMap = (() => { try { return JSON.parse(sessionStorage.getItem('okd.radio.cors')) || {}; } catch { return {}; } })();
  const hostOf = u => { try { return new URL(u).host; } catch { return u; } };
  const markCors = (u, ok) => { corsMap[hostOf(u)] = ok; try { sessionStorage.setItem('okd.radio.cors', JSON.stringify(corsMap)); } catch {} };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ cc: st.cc, id: list[idx]?.id || st.id, vol: st.vol })); } catch {} };

  // ---- COUNTRY box: flag, code, name, capital, language, live local time, station count ----
  const flag = h('img', { class: 'rd-flag', alt: '', width: 48, height: 36, decoding: 'async' });
  const cCode = h('b', { class: 'rd-cc' }, st.cc), cName = h('span', { class: 'rd-cn' }, cname(st.cc));
  const iCap = h('span', { class: 'rd-ci rd-cap' }), iLang = h('span', { class: 'rd-ci rd-lang' }), iTime = h('span', { class: 'rd-ci rd-time' }), cCount = h('small', { class: 'rd-cnt' }, '— ', h('i', null, 'STNS'));
  const cBtn = h('button', { class: 'rd-cbtn', type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-label': 'Country: ' + cname(st.cc) + '. Enter to choose' },
    h('span', { class: 'rd-chead' }, flag, h('span', { class: 'rd-cid' }, cCode, cName)), h('span', { class: 'rd-r1' }, iCap, iLang), h('span', { class: 'rd-r2' }, iTime, cCount));
  const cPrev = h('button', { class: 'rd-sq', type: 'button', 'aria-label': 'Previous country' }, '◀');
  const cNext = h('button', { class: 'rd-sq', type: 'button', 'aria-label': 'Next country' }, '▶');
  const cBox = h('div', { class: 'rd-box rd-cty' }, h('div', { class: 'rd-ctop' }, h('span', { class: 'rd-lab' }, 'Country'), h('span', { class: 'rd-cnav' }, cPrev, cNext)), cBtn);

  // ---- CENTER: station dial on top, dot-matrix display underneath ----
  const lamp = h('i', { class: 'rd-lamp' }), stTxt = h('span', { class: 'rd-st' }, 'STANDBY');
  const ixEl = h('span', { class: 'rd-ix' });
  const drums = (a, b) => ixEl.replaceChildren(h('span', { class: 'rd-dr2', 'aria-hidden': 'true' }, ...[...a].map(c => h('i', null, c))), h('small', null, '/' + b), h('span', { class: 'sr' }, 'Station ' + a + ' of ' + b));
  const mqIn = h('span', { class: 'rd-mqi' }), mq = h('div', { class: 'rd-mq', 'aria-live': 'polite' }, mqIn);
  const metaEl = h('div', { class: 'rd-meta' }, '—');
  const scale = h('div', { class: 'rd-scale', 'aria-hidden': 'true' }), needle = h('i', { class: 'rd-needle' });
  const nums = h('div', { class: 'rd-nums', 'aria-hidden': 'true' });
  const dialWin = h('div', { class: 'rd-dial' }, h('span', { class: 'rd-dlab' }, 'STATION'), nums, scale, h('div', { class: 'rd-track' }, needle), h('span', { class: 'rd-dsrc' }, 'TOP 40 BY LISTENERS'));
  const vfd = h('div', { class: 'rd-vfd' }, h('div', { class: 'rd-top' }, h('span', { class: 'rd-stat' }, lamp, stTxt), h('span', { class: 'sp' }), ixEl), mq, metaEl);
  const mid = h('div', { class: 'rd-mid' }, dialWin, vfd);

  // ---- LEFT: TUNING knob + SIGNAL meter · RIGHT: LEVEL meter + VOLUME knob ----
  const tune = h('button', { class: 'rd-knob rd-tune', type: 'button', 'aria-label': 'Tuning: next station (Shift or Left arrow for previous)', 'aria-keyshortcuts': 'Enter Space ArrowRight ArrowLeft' }, ...knobFace());
  const tBox = h('div', { class: 'rd-box rd-kbox rd-tbox' }, tune, h('span', { class: 'rd-lab rd-klab' }, 'Tuning'));
  const sig = meter('SIGNAL', 'S', ['1', '3', '5', '7', '9', '+30'], 4), lvl = meter('LEVEL', 'VU', ['−20', '−10', '−5', '−3', '0', '+3'], 4);
  sig.el.classList.add('rd-sig'); lvl.el.classList.add('rd-lvl');
  const kval = h('span', { class: 'kval dseg' }, String(st.vol));
  const vol = h('div', { class: 'rd-knob rd-vol', role: 'slider', tabindex: '0', 'aria-label': 'Volume (Up / Down arrows, wheel or drag)', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-keyshortcuts': 'ArrowUp ArrowDown' }, ...knobFace());
  const vBox = h('div', { class: 'rd-box rd-kbox rd-vbox' }, vol, h('span', { class: 'rd-lab rd-klab' }, h('span', { class: 'lf' }, 'Volume'), h('span', { class: 'ls' }, 'Vol'), kval));

  // ---- TRANSPORT: player deck. PREV · hero PLAY/PAUSE · NEXT, centred under the dial + display ----
  const pIcon = h('span', { class: 'pp-ic' }, ICON.play()), pTxt = h('span', { class: 'rd-kl' }, 'PLAY');
  const pp = h('button', { class: 'rd-key rd-pp', type: 'button', 'aria-pressed': 'false', 'aria-keyshortcuts': 'Space' }, pIcon);
  const prev = h('button', { class: 'rd-key rd-prev', type: 'button', 'aria-label': 'Previous station' }, ICON.prev());
  const next = h('button', { class: 'rd-key rd-next', type: 'button', 'aria-label': 'Next station' }, ICON.next());
  const keyBox = (k, lab, cls) => h('div', { class: 'rd-kw ' + cls }, h('i', { class: 'rd-kj', 'aria-hidden': 'true' }), k, typeof lab === 'string' ? h('span', { class: 'rd-kl' }, lab) : lab);
  const flash = (k, w) => { w.classList.add('hit'); setTimeout(() => w.classList.remove('hit'), 220); };
  const kPrev = keyBox(prev, 'PREV', 'k-sm'), kPlay = keyBox(pp, pTxt, 'k-hero'), kNext = keyBox(next, 'NEXT', 'k-sm');
  const elapsed = h('span', { class: 'rd-el dseg' }, '00:00:00'), onair = h('span', { class: 'rd-oa' }, 'STANDBY');
  const deck = h('div', { class: 'rd-deck' },
    h('div', { class: 'rd-dl' }, h('span', { class: 'rd-lab' }, 'Time on air'), elapsed), h('div', { class: 'rd-dc' }, kPrev, kPlay, kNext),
    h('div', { class: 'rd-dr' }, onair, h('span', { class: 'rd-keys' }, 'SPACE PLAY/PAUSE · ←→ TUNE · ↑↓ VOL')));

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
  document.body.append(shade, pk);

  const root = h('div', { class: 'rd', 'data-st': 'standby' }, tBox, sig.el, cBox, mid, lvl.el, vBox, deck);
  body.append(root, aPlain, aCors);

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
    return [ts, tl];
  };
  const tick = now => {
    const dt = Math.min(.1, (now - (last || now)) / 1000); last = now;
    const [ts, tl] = targets(now / 1000);
    const k = (cur, tg, up, dn) => cur + (tg - cur) * (1 - Math.exp(-dt / (tg > cur ? up : dn)));
    sv = k(sv, ts, .07, mode === 'error' ? .5 : .28); lv = k(lv, tl, .05, .32);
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
    paintEl(); runMeters();
  };
  let acc = 0;
  const paintEl = () => { elapsed.textContent = fmtT(acc + (mode === 'live' ? (performance.now() - tAt) / 1000 : 0)); };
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
  const paint = () => {
    const s = list[idx], n = list.length;
    drums(n ? String(idx + 1).padStart(2, '0') : '--', n ? String(n).padStart(2, '0') : '--');
    marquee(s ? s.name.toUpperCase() : n === 0 && list.loaded ? 'NO MUSIC STATIONS HERE' : 'SCANNING ' + cname(st.cc).toUpperCase() + ' …');
    metaEl.textContent = s ? [s.city, s.codec, s.kbps ? s.kbps + ' KBPS' : '', s.tag].filter(Boolean).join(' · ').toUpperCase() : '';
    tune.style.setProperty('--a', (n > 1 ? -ANG / 2 + ANG * idx / (n - 1) : 0) + 'deg');
    needle.style.left = n > 1 ? (idx / (n - 1) * 100) + '%' : '0%';
    for (const [i, t] of [...scale.children].entries()) { t.classList.toggle('on', i === idx); t.classList.toggle('bad', failed.has(list[i]?.id)); }
    tune.setAttribute('aria-valuetext', s ? s.name : '');
  };
  const paintVol = () => {
    kval.textContent = String(st.vol); vol.setAttribute('aria-valuenow', String(st.vol));
    vol.style.setProperty('--a', (-135 + st.vol * 2.7) + 'deg');
    aPlain.volume = aCors.volume = st.vol / 100;
  };
  const fmts = new Map();
  const clock = tz => { if (!tz) return ''; let f = fmts.get(tz); if (!f) { try { f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit', second: '2-digit' }); } catch { f = null; } fmts.set(tz, f); } return f ? f.format(new Date()) : ''; };
  const paintTime = () => { iTime.textContent = clock(M[st.cc]?.[1]); };
  const paintCountry = () => {
    const c = cty.find(x => x.cc === st.cc), m = M[st.cc];
    cCode.textContent = st.cc; cName.textContent = cname(st.cc).toUpperCase(); cCount.replaceChildren(c ? c.n.toLocaleString('en-US') : '—', h('i', null, ' STNS'));
    iCap.textContent = m?.[0] || ''; iLang.textContent = m?.[2] || ''; iCap.dataset.k = 'CAPITAL'; iLang.dataset.k = 'LANGUAGE'; iTime.dataset.k = 'LOCAL';
    iCap.hidden = !m?.[0]; iLang.hidden = !m?.[2]; iTime.hidden = !m?.[1];
    flag.hidden = false; flag.src = flagUrl(st.cc, M); flag.onerror = () => { flag.hidden = true; };
    paintTime();
    cBtn.setAttribute('aria-label', 'Country: ' + cname(st.cc) + (m?.[0] ? ', capital ' + m[0] : '') + '. Enter to choose another');
  };

  // ---------- playback ----------
  const stopAudio = () => { clearTimeout(tmo); for (const a of [aPlain, aCors]) { a.pause(); a.removeAttribute('src'); a.load(); } useAn = false; };
  const ensureCtx = () => {
    if (ctx || !(window.AudioContext || window.webkitAudioContext)) return;
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); const src = ctx.createMediaElementSource(aCors); an = ctx.createAnalyser(); an.fftSize = 1024; anBuf = new Uint8Array(an.fftSize); src.connect(an); an.connect(ctx.destination); } catch { ctx = an = null; }
  };
  function start() {
    const s = list[idx]; if (!s) return;
    const my = ++tok; clearTimeout(tmo);
    setState('buffering');
    for (const a of [aPlain, aCors]) { a.pause(); a.removeAttribute('src'); a.load(); }
    const tryCors = !!(window.AudioContext || window.webkitAudioContext) && corsMap[hostOf(s.url)] !== false;
    if (tryCors) { ensureCtx(); ctx?.resume?.(); }
    const go = viaCors => {
      au = viaCors && ctx ? aCors : aPlain; useAn = au === aCors; au.src = s.url; au.volume = st.vol / 100; au.play().catch(() => {});
      clearTimeout(tmo);
      tmo = setTimeout(() => { if (my !== tok) return; if (useAn) { markCors(s.url, false); go(false); } else fail(); }, useAn ? CORS_WAIT : TIMEOUT);
      if (!useAn) { tmo = setTimeout(() => my === tok && fail(), TIMEOUT); }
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
    if (useAn) { const s = list[idx]; markCors(s.url, false); clearTimeout(tmo); const my = tok; au = aPlain; useAn = false; aCors.removeAttribute('src'); aCors.load(); au.src = s.url; au.volume = st.vol / 100; au.play().catch(() => {}); tmo = setTimeout(() => my === tok && fail(), TIMEOUT); return; }
    fail();
  };
  for (const a of [aPlain, aCors]) { a.addEventListener('playing', onPlaying); a.addEventListener('waiting', e => playing && e.target === au && mode === 'live' && setState('buffering')); a.addEventListener('error', onError); }
  const setPlaying = on => {
    on = on && !!list.length; skips = 0;
    if (on) { playing = true; everPlayed = true; start(); }
    else { playing = false; tok++; clearTimeout(deb); stopAudio(); setState(everPlayed && list.length ? 'paused' : 'standby'); }   // pause keeps the station; resume reconnects the live stream
  };

  // ---------- tuning ----------
  const step = d => {
    if (!list.length) return;
    fail.dir = d; idx = (idx + d + list.length) % list.length; paint(); save(); acc = 0; tAt = performance.now(); paintEl();
    tune.classList.remove('kick'); void tune.offsetWidth; tune.classList.add('kick');
    if (playing) { clearTimeout(deb); tok++; clearTimeout(tmo); setState('buffering'); deb = setTimeout(start, 380); }   // while playing, tuning switches stations; while stopped it only selects
  };
  tune.addEventListener('click', e => step(e.shiftKey ? -1 : 1));
  tune.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); step(e.key === 'ArrowRight' ? 1 : -1); }
    else if ((e.key === 'Enter' || e.key === ' ') && e.shiftKey) { e.preventDefault(); step(-1); }
  });
  let wt = 0;
  tune.addEventListener('wheel', e => { e.preventDefault(); const now = performance.now(); if (now - wt < 220 || !e.deltaY) return; wt = now; step(e.deltaY > 0 ? 1 : -1); }, { passive: false });
  scale.addEventListener('click', e => { const t = e.target.closest('i[data-i]'); if (!t) return; fail.dir = 1; idx = +t.dataset.i; paint(); save(); if (playing) start(); });
  prev.addEventListener('click', () => { flash(prev, kPrev); step(-1); }); next.addEventListener('click', () => { flash(next, kNext); step(1); });
  pp.addEventListener('click', () => setPlaying(!(mode === 'live' || mode === 'buffering')));
  const offPlay = bus.on('key:play', () => setPlaying(!(mode === 'live' || mode === 'buffering')));

  // ---------- volume knob: drag up/down, wheel, Up/Down arrows ----------
  const setVol = v => { st.vol = clamp(Math.round(v), 0, 100); paintVol(); save(); };
  vol.addEventListener('keydown', e => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); setVol(st.vol + (e.key === 'ArrowUp' ? 5 : -5)); } else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); setVol(e.key === 'Home' ? 0 : 100); } });
  vol.addEventListener('wheel', e => { e.preventDefault(); setVol(st.vol + (e.deltaY < 0 ? 4 : -4)); }, { passive: false });
  vol.addEventListener('pointerdown', e => {
    const y0 = e.clientY, v0 = st.vol; vol.setPointerCapture(e.pointerId); vol.classList.add('drag');
    const mv = ev => setVol(v0 + (y0 - ev.clientY) * 0.6);
    const up = () => { vol.classList.remove('drag'); vol.removeEventListener('pointermove', mv); vol.removeEventListener('pointerup', up); vol.removeEventListener('pointercancel', up); };
    vol.addEventListener('pointermove', mv); vol.addEventListener('pointerup', up); vol.addEventListener('pointercancel', up);
  });

  // ---------- country ----------
  async function setCountry(cc, keepId) {
    st.cc = cc; paintCountry(); const was = playing; tok++; stopAudio(); playing = false; acc = 0;
    list = []; list.loaded = false; idx = 0; failed = new Set(); scale.replaceChildren(); nums.replaceChildren(); setState('standby'); paint();
    const my = tok;
    try { const l = await stations(cc); if (my !== tok || st.cc !== cc) return; list = l; }
    catch { if (my !== tok) return; list = []; setState('error'); marquee('DIRECTORY OFFLINE · RETRY WITH TUNE'); list.loaded = false; return; }
    list.loaded = true;
    idx = Math.max(0, list.findIndex(s => s.id === keepId));
    scale.replaceChildren(...list.map((s, i) => h('i', { 'data-i': i, title: s.name, style: { left: (list.length > 1 ? i / (list.length - 1) * 100 : 0) + '%' } })));
    nums.replaceChildren(...list.map((_, i) => i).filter(i => i === 0 || (i + 1) % 5 === 0).map(i => h('span', { style: { left: (list.length > 1 ? i / (list.length - 1) * 100 : 0) + '%' } }, String(i + 1).padStart(2, '0'))));
    paint(); save();
    if (was && list.length) setPlaying(true);
  }
  const ctyStep = d => { if (!cty.length) return; const i = cty.findIndex(c => c.cc === st.cc); setCountry(cty[(i + d + cty.length) % cty.length].cc); };
  cPrev.addEventListener('click', () => ctyStep(-1)); cNext.addEventListener('click', () => ctyStep(1));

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
    if (mobile) { pk.style.cssText = ''; return; }
    const w = Math.min(vw - 16, Math.max(24 * rem, 300)), left = clamp(r.left, 8, vw - w - 8), want = Math.min(vh - 16, Math.max(26 * rem, 340));
    const above = r.bottom - 8, below = vh - r.top - 8;
    const up = above >= want || above >= below, hgt = Math.min(want, up ? above : below);
    Object.assign(pk.style, { left: left + 'px', width: w + 'px', height: hgt + 'px', top: up ? 'auto' : Math.max(8, r.top) + 'px', bottom: up ? Math.max(8, vh - r.bottom) + 'px' : 'auto' });   // flips up or down to fit; always inside the viewport
  };
  const openPop = (seed = '') => {
    if (!pk.hidden) return;
    pk.hidden = false; cBtn.setAttribute('aria-expanded', 'true'); q.value = seed; sortBy = 'n'; sN.setAttribute('aria-pressed', 'true'); sA.setAttribute('aria-pressed', 'false');
    place(); act = 0; renderList(); if (!seed) { act = Math.max(0, hits.findIndex(c => c.cc === st.cc)); renderList(); }
    q.focus(); q.setSelectionRange(q.value.length, q.value.length);
  };
  const closePop = (focus = true) => { if (pk.hidden) return; pk.hidden = true; shade.hidden = true; cBtn.setAttribute('aria-expanded', 'false'); if (focus) cBtn.focus(); };
  const choose = cc => { closePop(); if (cc && cc !== st.cc) setCountry(cc); };
  cBtn.addEventListener('click', () => pk.hidden ? openPop() : closePop());
  cBtn.addEventListener('keydown', e => { if (e.key.length === 1 && /[a-z]/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); openPop(e.key); } });
  q.addEventListener('input', () => { act = 0; renderList(); });
  const pgRows = () => Math.max(3, Math.floor(lb.clientHeight / rowH()) - 1);
  pk.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePop(); }
    else if (e.key === 'Tab') { const f = [...pk.querySelectorAll('input,button')].filter(x => !x.disabled && x.offsetParent), i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length]?.focus(); }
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
  const outside = e => { if (!pk.hidden && !pk.contains(e.target) && !cBox.contains(e.target)) closePop(false); };
  document.addEventListener('pointerdown', outside);
  const onResize = () => { if (!pk.hidden) place(); }; addEventListener('resize', onResize);

  // ---------- boot ----------
  paintVol(); setState('standby'); paintCountry();
  const tc = setInterval(paintTime, 1000);
  Promise.all([countryMeta(), countries().catch(() => [])]).then(([m, c]) => { M = m; cty = c; if (cty.length && !cty.some(x => x.cc === st.cc)) st.cc = 'US'; paintCountry(); });
  setCountry(st.cc, st.id);
  const ro = new ResizeObserver(() => list[idx] && marquee(list[idx].name.toUpperCase())); ro.observe(mq);
  return { unmount() { tok++; playing = false; stopAudio(); offPlay(); ro.disconnect(); document.removeEventListener('pointerdown', outside); removeEventListener('resize', onResize); clearTimeout(deb); clearInterval(tc); clearInterval(tEl); cancelAnimationFrame(raf); pk.remove(); shade.remove(); try { ctx?.close(); } catch {} } };
}
