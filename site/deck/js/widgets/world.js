import { h, bus, setChip } from '../util.js';
import { zoned, offsetMin, sunTimes, dayNight } from '../sun.js';
import { CITIES } from '../cities.js';
import { wxGet, wxNeed, wxSub, wxIcon, wxTone } from '../wx.js';
import { currencyOf, startFx } from '../fx.js';
import { paintWeatherMood, clearWeatherMoodHosts } from '../weather-mood.js';
import { openSearch } from '../search.js';
import { sortable, moveItem } from '../reorder.js';

export const meta = { title: 'World clocks', serial: 'TZ', chip: true };

// City lookup: exact label + zone, then zone (for zones typed in build mode without coordinates).
export function cityFor(z) {
  if (z && Number.isFinite(z.lat) && Number.isFinite(z.lon)) return { name: z.label, country: z.country || '', tz: z.tz, lat: z.lat, lon: z.lon };
  const lab = (z?.label || '').toLowerCase();
  const hit = CITIES.find(c => c[2] === z?.tz && c[0].toLowerCase() === lab) || CITIES.find(c => c[0].toLowerCase() === lab) || CITIES.find(c => c[2] === z?.tz);
  return hit ? { name: z.label || hit[0], country: hit[1], tz: z.tz, lat: hit[3], lon: hit[4] } : null;
}
// 0.3.7: the colon is its own element so it can be drawn as two small square dots and blink with the seconds (see .colon in deck.css)
export const hmNodes = str => { const [a, b] = str.split(':'); return [a, h('span', { class: 'colon' }, ':'), b]; };
// 0.7.22: world tiles follow the clock 12 / 24-hour setting (fmtHM12 kept for other callers)
export const fmtHM = (tz, ms, h12) => { if (h12) return fmtHM12(tz, ms); const z = zoned(tz, ms); return { hm: String(z.hh).padStart(2, '0') + ':' + String(z.mm).padStart(2, '0'), ap: '', z }; };
export const fmtHM12 = (tz, ms) => { const z = zoned(tz, ms); return { hm: `${z.hh % 12 || 12}:${String(z.mm).padStart(2, '0')}`, ap: z.hh >= 12 ? 'PM' : 'AM', z }; };
export const fmtHM24 = (tz, ms) => { const z = zoned(tz, ms); return `${String(z.hh).padStart(2, '0')}:${String(z.mm).padStart(2, '0')}`; };
export function diffHours(tz, ms, localTz) {
  const d = (offsetMin(tz, ms) - offsetMin(localTz, ms)) / 60;
  return (d > 0 ? '+' : d < 0 ? '−' : '±') + (Number.isInteger(Math.abs(d)) ? Math.abs(d) : Math.abs(d).toFixed(1)) + ' H';
}
export function dayDelta(tz, ms, localTz) {
  const a = zoned(tz, ms), b = zoned(localTz, ms);
  return Math.round((Date.UTC(a.y, a.m - 1, a.d) - Date.UTC(b.y, b.m - 1, b.d)) / 864e5);
}
// Crisp line icons (sun / moon), inline SVG, no emoji.
export function sunMoon(kind) {
  // 0.3.6: fine hairline marks (1 px strokes, sharp joins): a small sun with short rays, a slim crescent with one star.
  const s = h('svg:svg', { class: 'sm-ic ' + kind, viewBox: '0 0 16 16', 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': '1', 'stroke-linejoin': 'miter', 'stroke-linecap': 'butt' });
  if (kind === 'day') {
    s.append(h('svg:circle', { cx: 8, cy: 8, r: 2.4 }));
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, c = Math.cos(a), n = Math.sin(a), r0 = i % 2 ? 4.6 : 4.4, r1 = i % 2 ? 5.8 : 6.6; s.append(h('svg:line', { x1: (8 + c * r0).toFixed(2), y1: (8 + n * r0).toFixed(2), x2: (8 + c * r1).toFixed(2), y2: (8 + n * r1).toFixed(2) })); }
  } else {
    s.append(h('svg:path', { d: 'M8.6 2.6A5.4 5.4 0 1 0 13.4 9.4 4.4 4.4 0 0 1 8.6 2.6Z' }), h('svg:path', { d: 'M12.2 3.4v2M11.2 4.4h2', 'stroke-width': '.8' }));
  }
  return s;
}

// In-memory only: the main-clock city always starts back at LOCAL on reload.
export const selection = { idx: -1, tile: null };

const SEARCH_ITEMS = CITIES.map(c => ({ label: c[0], sub: c[1], keys: [c[0], ...(c[5] ? c[5].split('|') : []), c[1]], data: c }));

export function mount(body, { cfg, panel, save, toast }) {
  const zones = cfg.zones;
  setChip(panel.querySelector('.chip-st'), 'live', 'System time');
  panel.querySelector('.ser').textContent = `TZ · ${zones.length} / 12 SLOTS`;
  body.style.setProperty('--cols', zones.length <= 4 ? 2 : 3);
  // 0.3.7 edit mode: "+ Add clock" sits in the panel header (only visible while editing); each clock gets a × (below).
  const addBtn = h('button', { class: 'kc sm wadd', type: 'button', 'aria-label': 'Add a world clock' }, '+ Add clock');
  panel.querySelector('.ph .sp')?.after(addBtn);
  addBtn.addEventListener('click', () => {
    if (zones.length >= 12) { toast('12 clocks max'); return; }
    openSearch(panel, {
      items: SEARCH_ITEMS, placeholder: 'City or country…', label: 'Add clock',
      onPick: r => {
        const c = r.data;
        if (zones.some(z => z.label === c[0] && z.tz === c[2])) { toast('Already on the board · ' + c[0]); return; }
        zones.push({ label: c[0], tz: c[2], friend: false, country: c[1], lat: c[3], lon: c[4] });
        save(true); toast('Added · ' + c[0]);
        document.querySelector('.w-world .wadd')?.focus();
      },
      onClose: () => addBtn.focus(),
    });
    panel.querySelector('.tsrch')?.classList.remove('ts-drop');
  });
  function removeZone(i) {
    const [gone] = zones.splice(i, 1);
    if (selection.idx !== -1) { selection.idx = -1; selection.tile = null; bus.emit('world:select', null); }
    save(true); toast('Removed · ' + gone.label);
    const rms = document.querySelectorAll('.w-world .wtile .rm'); (rms[Math.min(i, rms.length - 1)] || document.querySelector('.w-world .wadd'))?.focus();
  }
  if (!zones.length) { body.append(h('div', { class: 'cmsg' }, 'No clocks · press E, then + Add clock')); return {}; }
  if (selection.idx >= zones.length) selection.idx = -1;
  const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const tiles = zones.map((z, i) => {
    const live = h('span', { class: 'live' }), ghost = h('span', { class: 'ghost', 'aria-hidden': 'true' }, ...hmNodes('88:88')), time = h('span', { class: 'dseg wtime' + (cfg.clock.blink ? ' blink' : '') }, ghost, live), ap = h('span', { class: 'wap' }), day = h('span', { class: 'wday' }), code = h('div', { class: 'wcode' });
    const ic = h('span', { class: 'wic' });
    const segs = Array.from({ length: 24 }, () => h('i'));
    const code2 = h('span', { class: 'wcode2', 'aria-hidden': 'true' });
    const hint = h('span', { class: 'whint', 'aria-hidden': 'true' }, h('span', { class: 'kc sm' }, '/'), ' Swap city');
    const bar = h('div', { class: 'daybar', 'aria-hidden': 'true' }, segs);
    const el = h('button', { class: 'wtile', 'data-i': i, type: 'button', 'aria-pressed': String(selection.idx === i), 'aria-keyshortcuts': '/', 'aria-label': `${z.label} world clock` },
      h('div', { class: 'w-row' }, h('div', null, h('div', { class: 'w-top' }, h('span', { class: 'city', text: z.label }), z.friend ? h('span', { class: 'ftag' }, 'FRIEND') : null), h('div', { class: 'w-sub' }, ic, code, code2)),
        h('div', { class: 'w-r' }, time, h('span', { class: 'wside' }, ap, day))),
      bar, h('span', { class: 'tidx wi' }, '.' + String(i + 1).padStart(2, '0')), hint);
    const rm = h('span', { class: 'rm', role: 'button', tabindex: document.documentElement.dataset.edit ? '0' : '-1', 'aria-label': `Remove ${z.label}`, title: 'Remove' }, '×');
    rm.addEventListener('click', e => { e.stopPropagation(); removeZone(tiles.indexOf(t)); });
    rm.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'Delete') { e.preventDefault(); e.stopPropagation(); removeZone(tiles.indexOf(t)); } });
    el.append(rm);
    body.append(el);
    const wxEl = h('span', { class: 'wwx', hidden: true, 'aria-hidden': 'true' }); if (document.documentElement.dataset.pro === '1' && document.documentElement.dataset.layout === 'standard' && document.documentElement.dataset.side !== '1') el.append(wxEl); else el.querySelector('.w-top').append(wxEl);   // 0.7.8: on the PRO board the temperature sits under the currency line
    const t = { wxEl, z, el, bar, time, live, ghost, ap, day, code, code2, ic, segs, hint, last: '', kind: '', city: cityFor(z) };
    t.cur = currencyOf(z.country || t.city?.country || '', z.tz);
    if (t.cur) { t.fx = h('span', { class: 'wfx', hidden: true }); el.append(t.fx); }   // 0.6.7 (Nik): "$1 = <local currency>" line, non-US clocks only
    el.addEventListener('click', () => document.documentElement.dataset.edit ? search(t, '') : select(selection.idx === i ? -1 : i));   // 0.7.10: in edit mode a click swaps the city
    el.addEventListener('keydown', e => {
      if (document.documentElement.dataset.edit && e.altKey && e.target === el) { const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; if (d != null) { e.preventDefault(); e.stopPropagation(); moveZone(i, i + d, true); return; } }
      if (e.ctrlKey || e.metaKey || e.altKey || e.target !== el) return;   // typing inside the search box stays in the box
      const k = e.key;
      // Type-to-search: "/" or "C" opens the search; any other letter that is not a deck shortcut starts it with that letter.
      if (k === '/' || k.toLowerCase() === 'c') { e.preventDefault(); search(t, ''); }
      else if (/^[a-z]$/i.test(k) && !'ETFPNYGX'.includes(k.toUpperCase())) { e.preventDefault(); search(t, k); }
    });
    return t;
  });
  // 0.7.10 edit mode: drag a clock onto another to move it there (Alt + arrows on the keyboard); an Add tile fills a free cell
  function moveZone(from, to, focus) {
    if (to < 0 || to >= zones.length || from === to) return;
    const lab = zones[from].label; moveItem(zones, from, to);
    if (selection.idx !== -1) { selection.idx = -1; selection.tile = null; bus.emit('world:select', null); }
    save(true); toast('Moved · ' + lab);
    if (focus) document.querySelector(`.w-world .wtile[data-i="${to}"]`)?.focus();
  }
  const offSort = sortable(body, '.wtile', (f, t) => moveZone(f, t));
  const addTile = h('button', { class: 'wtile-add', type: 'button', hidden: true, 'aria-label': 'Add a world clock' }, h('span', { class: 'addplus' }, '+'), h('span', null, 'Add clock'));
  addTile.addEventListener('click', () => addBtn.click());
  if (zones.length < 12) body.append(addTile);
  const fitAdd = on => { addTile.hidden = !on || zones.length >= 12; if (!addTile.hidden && body.scrollHeight > body.clientHeight + 2) addTile.hidden = true; };
  const offEdit = bus.on('edit', on => requestAnimationFrame(() => { fitAdd(on); }));
  requestAnimationFrame(() => fitAdd(!!document.documentElement.dataset.edit));
  function markSel() { tiles.forEach((t, i) => t.el.setAttribute('aria-pressed', String(selection.idx === i))); }
  function select(i) {
    selection.idx = i; selection.tile = i >= 0 ? { z: tiles[i].z, city: tiles[i].city } : null; markSel();
    bus.emit('world:select', selection.tile);
  }
  function search(t, initial) {
    openSearch(t.el, {
      items: SEARCH_ITEMS, initial, placeholder: 'City or country…', label: 'Swap city',
      onPick: r => {
        const c = r.data, i = tiles.indexOf(t);
        const nz = { label: c[0], tz: c[2], friend: false, country: c[1], lat: c[3], lon: c[4] };
        cfg.zones[i] = nz; t.z = nz; t.city = cityFor(nz);
        t.el.querySelector('.city').textContent = c[0]; t.el.setAttribute('aria-label', `${c[0]} world clock`);
        t.last = ''; save(); tick();
        if (selection.idx === i) { selection.tile = { z: t.z, city: t.city }; bus.emit('world:select', selection.tile); }
        toast(`World clock · ${c[0]}, ${c[1]}`);
      },
      onClose: () => t.el.focus(),
    });
  }
  const offClear = bus.on('world:local', () => { if (selection.idx !== -1) select(-1); });
  function tick() {
    const now = Date.now();
    for (const t of tiles) {
      const h12 = !!cfg.clock.hour12;
      const { hm, ap, z } = fmtHM(t.z.tz, now, h12);
      const s = hm + ap + z.d + (h12 ? 'a' : 'h');
      const c = t.city;
      const kind = c ? dayNight(c.tz, c.lat, c.lon, now) : (z.hh >= 7 && z.hh < 19 ? 'day' : 'night');
      if (kind !== t.kind) { t.kind = kind; t.ic.replaceChildren(sunMoon(kind)); t.ic.title = kind === 'day' ? 'Daytime there now' : 'Night there now'; t.el.classList.toggle('night', kind === 'night'); }
      if (s === t.last) continue;
      t.last = s;
      t.live.replaceChildren(...hmNodes(hm));
      // ghost = unlit segments behind the live digits, same digit count, so a 1-digit hour leaves no empty leading slot
      const g = hm.replace(/\d/g, '8'); if (t.gtxt !== g) { t.gtxt = g; t.ghost.replaceChildren(...hmNodes(g)); } t.ap.textContent = ap; t.ap.hidden = !h12;
      t.day.textContent = z.wd.toUpperCase();
      const dd = dayDelta(t.z.tz, now, localTz);
      t.code.replaceChildren(h('span', null, `${z.abbr} · ${diffHours(t.z.tz, now, localTz)} vs local`), ...(dd ? [h('span', { class: 'dd' }, dd > 0 ? 'tomorrow' : 'yesterday')] : []));
      if (t.code2) t.code2.replaceChildren(h('span', null, z.abbr), h('span', null, `${diffHours(t.z.tz, now, localTz)} vs local`), ...(dd ? [h('span', { class: 'dd' }, dd > 0 ? 'tomorrow' : 'yesterday')] : []));
      // day bar: daylight segments from real sunrise/sunset in that city
      let riseH = 7, setH = 19, polar = !c;
      if (c) {
        const st = sunTimes(c.tz, c.lat, c.lon, now);
        if (st.rise != null) { const r = zoned(c.tz, st.rise); riseH = r.hh + r.mm / 60; }
        if (st.set != null) { const q = zoned(c.tz, st.set); setH = q.hh + q.mm / 60; }
        if (st.polar) { polar = true; riseH = st.polar === 'day' ? 0 : 24; setH = st.polar === 'day' ? 24 : 0; }
      }
      { const f = v => { const m = Math.round(v * 60) % 1440, H = Math.floor(m / 60); return h12 ? (H % 12 || 12) + ':' + String(m % 60).padStart(2, '0') + (H >= 12 ? 'P' : 'A') : String(H).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
        t.bar.dataset.sr = polar ? '—' : f(riseH); t.bar.dataset.ss = polar ? '—' : f(setH); }   // 0.4.0: sunrise / sunset caption on the day bar
      t.segs.forEach((g, k) => { const mid = k + 0.5; g.className = (mid >= riseH && mid < setH ? 'day' : '') + (k === z.hh ? ' now' : ''); });
    }
  }
  tick();
  const iv = setInterval(tick, 1000);
  const need = [...new Set(tiles.map(t => t.cur).filter(Boolean))];
  const stopFx = startFx(tiles.filter(t => t.fx).map(t => ({ line: t.fx, cur: t.cur })), need);
  const paintWx = () => { for (const t of tiles) { const c = t.city, w = c ? wxGet(c.lat, c.lon) : null; paintWeatherMood(t.el, w, 'micro'); t.wxEl.hidden = !w; if (w) { t.wxEl.dataset.t = wxTone(w.temp); t.wxEl.replaceChildren(wxIcon(w.code, w.day), h('span', null, Math.round(w.temp) + '°C', h('span', { class: 'wf' }, ' · ' + Math.round(w.temp * 9 / 5 + 32) + '°F'))); } } };
  const askWx = () => { for (const t of tiles) if (t.city) wxNeed(t.city.lat, t.city.lon); paintWx(); };
  wxSub(paintWx); askWx();
  const ivWx = setInterval(() => { if (document.visibilityState === 'visible') askWx(); }, 9e5);
  return { unmount() { offSort(); offEdit(); clearInterval(iv); clearInterval(ivWx); offClear(); stopFx(); clearWeatherMoodHosts(body); } };
}
