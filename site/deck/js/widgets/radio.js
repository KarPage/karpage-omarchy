// 0.7.0 World Radio (replaces the Music station). Live stations from the open Radio Browser directory (radio-browser.info: free, keyless,
// public domain data). Pick a country, click the TUNE knob for the next station, the display scrolls the station name.
// Plays through one plain <audio> element on this page (no mpv, no YouTube). HTTPS streams only, so the hosted deck has no mixed content.
import { h, bus, clamp, setChip } from '../util.js';

export const meta = { title: 'World radio', serial: 'RAD-0006', chip: true };
const KEY = 'omakardeck.radio.v1';
const HOSTS = ['de1', 'de2', 'fi1'].map(s => 'https://' + s + '.api.radio-browser.info');   // official mirrors (all.api.radio-browser.info lists them)
const MAX = 40, TIMEOUT = 9000, SKIPS = 6;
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
// Analog meter: backlit window, arc scale, needle. v = 0..1 via --m.
function meter(label, marks) {
  const S = (t, a) => h('svg:' + t, a);
  const ticks = Array.from({ length: 11 }, (_, i) => { const a = (-50 + i * 10) * Math.PI / 180, r1 = i % 5 ? 33 : 30; return S('line', { class: i >= 8 ? 'hot' : '', x1: 50 + Math.sin(a) * r1, y1: 46 - Math.cos(a) * r1, x2: 50 + Math.sin(a) * 37, y2: 46 - Math.cos(a) * 37 }); });
  const svg = h('svg:svg', { class: 'rm-scale', viewBox: '0 0 100 50', 'aria-hidden': 'true' }, S('path', { d: 'M21.7 22.2 A37 37 0 0 1 78.3 22.2', class: 'arc' }), ...ticks,
    ...marks.map((m, i) => { const a = (-50 + i * 100 / (marks.length - 1)) * Math.PI / 180; const t = S('text', { x: 50 + Math.sin(a) * 25, y: 48 - Math.cos(a) * 25 }); t.textContent = m; return t; }));
  const el = h('div', { class: 'rd-meter' }, h('div', { class: 'rm-face' }, svg, h('i', { class: 'rm-ndl', 'aria-hidden': 'true' })), h('span', { class: 'rm-lab' }, label));
  return { el, set: v => el.style.setProperty('--m', String(clamp(v, 0, 1))) };
}

export function mount(body, { panel }) {
  const st = load();
  const chipEl = panel.querySelector('.chip-st');
  const audio = h('audio', { preload: 'none' });
  let list = [], idx = 0, cty = [], playing = false, skips = 0, tmo = 0, deb = 0, tok = 0, failed = new Set();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ cc: st.cc, id: list[idx]?.id || st.id, vol: st.vol })); } catch {} };

  // ---- 1 · COUNTRY: boxed code + name, prev / next, type-to-search list ----
  const cCode = h('b', { class: 'rd-cc' }, st.cc), cName = h('span', { class: 'rd-cn' }, cname(st.cc)), cCount = h('small', { class: 'rd-cnt' }, '— STATIONS');
  const cBtn = h('button', { class: 'rd-cbtn', type: 'button', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-label': 'Country: ' + cname(st.cc) + '. Enter or type to search' }, cCode, cName, cCount);
  const cPrev = h('button', { class: 'kb kb-push rd-step', type: 'button', 'aria-label': 'Previous country' }, '◀');
  const cNext = h('button', { class: 'kb kb-push rd-step', type: 'button', 'aria-label': 'Next country' }, '▶');
  const q = h('input', { class: 'rd-q', type: 'search', placeholder: 'TYPE A COUNTRY', 'aria-label': 'Search countries', spellcheck: 'false', autocomplete: 'off', maxlength: 40 });
  const lb = h('ul', { class: 'rd-lb', role: 'listbox', 'aria-label': 'Countries' });
  const pop = h('div', { class: 'rd-pop', hidden: true }, q, lb);
  const cBox = h('div', { class: 'rd-box rd-cty' }, h('span', { class: 'rd-lab' }, 'Country'), cBtn, h('div', { class: 'rd-cnav' }, cPrev, cNext), pop);

  // ---- 2 · DISPLAY: status lamp + index, dot-matrix marquee name, meta line, station scale ----
  const lamp = h('i', { class: 'rd-lamp' }), stTxt = h('span', { class: 'rd-st' }, 'STANDBY');
  const ixEl = h('span', { class: 'rd-ix dseg' }, '--/--');
  const mqIn = h('span', { class: 'rd-mqi' }), mq = h('div', { class: 'rd-mq', 'aria-live': 'polite' }, mqIn);
  const metaEl = h('div', { class: 'rd-meta' }, '—');
  const scale = h('div', { class: 'rd-scale', 'aria-hidden': 'true' }), needle = h('i', { class: 'rd-needle' });
  const nums = h('div', { class: 'rd-nums', 'aria-hidden': 'true' });
  const dialWin = h('div', { class: 'rd-dial' }, h('span', { class: 'rd-dlab' }, 'STATION'), nums, scale, h('div', { class: 'rd-track' }, needle), h('span', { class: 'rd-dsrc' }, 'RADIO BROWSER · TOP 40 BY LISTENERS'));
  const vfd = h('div', { class: 'rd-vfd' }, h('div', { class: 'rd-top' }, h('span', { class: 'rd-stat' }, lamp, stTxt), h('span', { class: 'sp' }), ixEl), mq, metaEl);
  const disp = h('div', { class: 'rd-box rd-disp' }, vfd, dialWin);
  const sig = meter('SIGNAL', ['0', '5', '9']), kbm = meter('KBPS', ['0', '128', '320']);
  const mBox = h('div', { class: 'rd-box rd-meters' }, sig.el, kbm.el);

  // ---- 3 · TUNE: the big knob. Click / Enter / Space = next · Shift = previous · ← → · wheel ----
  const tune = h('button', { class: 'rd-knob rd-tune', type: 'button', 'aria-label': 'Tune: next station (Shift or Left arrow for previous)', 'aria-keyshortcuts': 'Enter Space ArrowRight ArrowLeft' }, ...knobFace());
  const tRead = h('span', { class: 'rd-tread' }, h('b', { class: 'dseg' }, '--'), h('small', null, '/--'));
  const tBox = h('div', { class: 'rd-box rd-tbox' }, tune, h('span', { class: 'rd-lab rd-klab' }, 'Tuning'), h('span', { class: 'rd-hint' }, 'CLICK NEXT · SHIFT BACK'));

  // ---- 4 · OUTPUT: PLAY/STOP + VOL knob ----
  const play = h('button', { class: 'kb kb-go rd-play', type: 'button', 'aria-pressed': 'false', 'aria-keyshortcuts': 'Space' }, h('i', { class: 'kl' }), h('span', { class: 'kt' }, 'Play'));
  const kval = h('span', { class: 'kval dseg' }, String(st.vol));
  const vol = h('div', { class: 'rd-knob rd-vol', role: 'slider', tabindex: '0', 'aria-label': 'Volume (Up / Down arrows, wheel or drag)', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-keyshortcuts': 'ArrowUp ArrowDown' }, ...knobFace());
  const oBox = h('div', { class: 'rd-box rd-out' }, play, h('div', { class: 'rd-vrow' }, vol, h('span', { class: 'rd-vread' }, h('small', null, 'VOLUME'), kval)));

  body.append(h('div', { class: 'rd' }, cBox, disp, mBox, tBox, oBox), audio);

  // ---------- state painters ----------
  const setState = s => {   // standby · buffering · live · error
    disp.dataset.st = s; tune.dataset.st = s; mBox.dataset.st = s; sig.set({ live: .82, buffering: .35, error: .04, standby: 0 }[s]);
    stTxt.textContent = { standby: 'STANDBY', buffering: 'TUNING', live: 'LIVE', error: 'NO SIGNAL' }[s];
    if (chipEl) setChip(chipEl, s === 'live' ? 'live' : s === 'buffering' ? 'connecting' : s === 'error' ? 'error' : 'off', s === 'standby' ? 'standby' : s === 'buffering' ? 'tuning' : s === 'error' ? 'no signal' : 'on air');
    play.setAttribute('aria-pressed', String(playing)); play.lastChild.textContent = playing ? 'Stop' : 'Play';
    play.setAttribute('aria-label', (playing ? 'Stop' : 'Play') + ' radio (Space)');
  };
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
    ixEl.textContent = n ? String(idx + 1).padStart(2, '0') + '/' + String(n).padStart(2, '0') : '--/--';
    tRead.firstChild.textContent = n ? String(idx + 1).padStart(2, '0') : '--'; tRead.lastChild.textContent = '/' + (n ? String(n).padStart(2, '0') : '--');
    marquee(s ? s.name.toUpperCase() : n === 0 && list.loaded ? 'NO MUSIC STATIONS HERE' : 'SCANNING ' + cname(st.cc).toUpperCase() + ' …');
    metaEl.textContent = s ? [s.city, s.codec, s.kbps ? s.kbps + ' KBPS' : '', s.tag].filter(Boolean).join(' · ').toUpperCase() : '';
    tune.style.setProperty('--a', (n > 1 ? -ANG / 2 + ANG * idx / (n - 1) : 0) + 'deg');
    kbm.set(s?.kbps ? Math.min(1, s.kbps / 320) : 0);
    needle.style.left = n > 1 ? (idx / (n - 1) * 100) + '%' : '0%';
    for (const [i, t] of [...scale.children].entries()) { t.classList.toggle('on', i === idx); t.classList.toggle('bad', failed.has(list[i]?.id)); }
    tune.setAttribute('aria-valuetext', s ? s.name : '');
  };
  const paintVol = () => {
    kval.textContent = String(st.vol); vol.setAttribute('aria-valuenow', String(st.vol));
    vol.style.setProperty('--a', (-135 + st.vol * 2.7) + 'deg');
    audio.volume = st.vol / 100;
  };
  const paintCountry = () => {
    const c = cty.find(x => x.cc === st.cc);
    cCode.textContent = st.cc; cName.textContent = cname(st.cc).toUpperCase(); cCount.textContent = (c ? c.n.toLocaleString('en-US') : '—') + ' STNS';
    cBtn.setAttribute('aria-label', 'Country: ' + cname(st.cc) + '. Enter or type to search');
  };

  // ---------- playback ----------
  const stopAudio = () => { clearTimeout(tmo); audio.removeAttribute('src'); audio.load(); };
  function start() {
    const s = list[idx]; if (!s) return;
    const my = ++tok; clearTimeout(tmo);
    setState('buffering'); audio.src = s.url; audio.volume = st.vol / 100;
    audio.play().catch(() => {});
    tmo = setTimeout(() => my === tok && fail(), TIMEOUT);
  }
  function fail() {
    if (!playing) return;
    failed.add(list[idx]?.id);
    if (++skips > SKIPS || failed.size >= list.length) { playing = false; stopAudio(); setState('error'); paint(); return; }
    setState('error'); idx = (idx + (fail.dir || 1) + list.length) % list.length; paint(); save();
    setTimeout(() => playing && start(), 500);
  }
  audio.addEventListener('playing', () => { if (!playing) return; clearTimeout(tmo); skips = 0; setState('live'); });
  audio.addEventListener('waiting', () => playing && disp.dataset.st === 'live' && setState('buffering'));
  audio.addEventListener('error', () => playing && audio.getAttribute('src') && fail());
  const setPlaying = on => {
    playing = on && !!list.length; skips = 0;
    if (playing) start(); else { tok++; stopAudio(); setState('standby'); }
  };

  // ---------- tuning ----------
  const step = d => {
    if (!list.length) return;
    fail.dir = d; idx = (idx + d + list.length) % list.length; paint(); save();
    tune.classList.remove('kick'); void tune.offsetWidth; tune.classList.add('kick');
    if (playing) { clearTimeout(deb); tok++; clearTimeout(tmo); setState('buffering'); deb = setTimeout(start, 380); }
  };
  tune.addEventListener('click', e => step(e.shiftKey ? -1 : 1));
  tune.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); step(e.key === 'ArrowRight' ? 1 : -1); }
    else if ((e.key === 'Enter' || e.key === ' ') && e.shiftKey) { e.preventDefault(); step(-1); }
  });
  let wt = 0;
  tune.addEventListener('wheel', e => { e.preventDefault(); const now = performance.now(); if (now - wt < 220 || !e.deltaY) return; wt = now; step(e.deltaY > 0 ? 1 : -1); }, { passive: false });
  scale.addEventListener('click', e => { const t = e.target.closest('i[data-i]'); if (!t) return; fail.dir = 1; idx = +t.dataset.i; paint(); save(); if (playing) start(); });
  play.addEventListener('click', () => setPlaying(!playing));
  const offPlay = bus.on('key:play', () => setPlaying(!playing));

  // ---------- volume knob: drag up/down, wheel, Up/Down arrows (Left/Right keep moving focus) ----------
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
    st.cc = cc; paintCountry(); const was = playing; tok++; stopAudio(); playing = false;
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
  let hits = [], act = 0;
  const renderList = () => {
    const t = q.value.trim().toLowerCase();
    hits = cty.filter(c => !t || c.name.toLowerCase().includes(t) || c.cc.toLowerCase() === t).sort((a, b) => t ? (b.name.toLowerCase().startsWith(t) - a.name.toLowerCase().startsWith(t)) || (b.cc.toLowerCase() === t) - (a.cc.toLowerCase() === t) : 0).slice(0, 60);
    act = clamp(act, 0, Math.max(0, hits.length - 1));
    lb.replaceChildren(...hits.map((c, i) => h('li', { role: 'option', id: 'rdo-' + c.cc, 'aria-selected': String(i === act), 'data-cc': c.cc }, h('b', null, c.cc), h('span', null, c.name), h('small', null, c.n.toLocaleString('en-US')))));
    q.setAttribute('aria-activedescendant', hits[act] ? 'rdo-' + hits[act].cc : '');
    lb.children[act]?.scrollIntoView({ block: 'nearest' });
  };
  const openPop = (seed = '') => { pop.hidden = false; cBtn.setAttribute('aria-expanded', 'true'); q.value = seed; act = 0; renderList(); q.focus(); };
  const closePop = (focus = true) => { pop.hidden = true; cBtn.setAttribute('aria-expanded', 'false'); if (focus) cBtn.focus(); };
  cBtn.addEventListener('click', () => pop.hidden ? openPop() : closePop());
  cBtn.addEventListener('keydown', e => { if (e.key.length === 1 && /[a-z]/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); openPop(e.key); } });
  q.addEventListener('input', () => { act = 0; renderList(); });
  q.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); act = clamp(act + (e.key === 'ArrowDown' ? 1 : -1), 0, hits.length - 1); renderList(); }
    else if (e.key === 'Enter') { e.preventDefault(); const c = hits[act]; closePop(); if (c) setCountry(c.cc); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePop(); }
    else if (e.key === 'Tab') closePop(false);
  });
  lb.addEventListener('pointerdown', e => e.preventDefault());
  lb.addEventListener('click', e => { const li = e.target.closest('li[data-cc]'); if (li) { closePop(); setCountry(li.dataset.cc); } });
  const outside = e => { if (!pop.hidden && !cBox.contains(e.target)) closePop(false); };
  document.addEventListener('pointerdown', outside);

  // ---------- boot ----------
  paintVol(); setState('standby'); paintCountry();
  countries().then(c => { cty = c; if (!cty.some(x => x.cc === st.cc)) st.cc = 'US'; paintCountry(); }).catch(() => {});
  setCountry(st.cc, st.id);
  const ro = new ResizeObserver(() => list[idx] && marquee(list[idx].name.toUpperCase())); ro.observe(mq);
  return { unmount() { tok++; playing = false; stopAudio(); offPlay(); ro.disconnect(); document.removeEventListener('pointerdown', outside); clearTimeout(deb); } };
}
