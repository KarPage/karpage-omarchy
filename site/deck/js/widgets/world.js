import { h, bus } from '../util.js';
import { zoned, offsetMin, sunTimes, dayNight } from '../sun.js';
import { CITIES } from '../cities.js';
import { openSearch } from '../search.js';

export const meta = { title: 'World clocks', serial: 'TZ', chip: false };

// City lookup: exact label + zone, then zone (for zones typed in build mode without coordinates).
export function cityFor(z) {
  if (z && Number.isFinite(z.lat) && Number.isFinite(z.lon)) return { name: z.label, country: z.country || '', tz: z.tz, lat: z.lat, lon: z.lon };
  const lab = (z?.label || '').toLowerCase();
  const hit = CITIES.find(c => c[2] === z?.tz && c[0].toLowerCase() === lab) || CITIES.find(c => c[0].toLowerCase() === lab) || CITIES.find(c => c[2] === z?.tz);
  return hit ? { name: z.label || hit[0], country: hit[1], tz: z.tz, lat: hit[3], lon: hit[4] } : null;
}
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
  const s = h('svg:svg', { class: 'sm-ic ' + kind, viewBox: '0 0 16 16', 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.3' });
  if (kind === 'day') {
    s.append(h('svg:circle', { cx: 8, cy: 8, r: 3.1 }));
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, c = Math.cos(a), n = Math.sin(a); s.append(h('svg:line', { x1: (8 + c * 5).toFixed(2), y1: (8 + n * 5).toFixed(2), x2: (8 + c * 7).toFixed(2), y2: (8 + n * 7).toFixed(2) })); }
  } else {
    s.append(h('svg:path', { d: 'M10.6 2.2a6 6 0 1 0 3.2 10.4A6.6 6.6 0 0 1 10.6 2.2z' }));
  }
  return s;
}

// In-memory only: the main-clock city always starts back at LOCAL on reload.
export const selection = { idx: -1, tile: null };

const SEARCH_ITEMS = CITIES.map(c => ({ label: c[0], sub: c[1], keys: [c[0], ...(c[5] ? c[5].split('|') : []), c[1]], data: c }));

export function mount(body, { cfg, panel, save, toast }) {
  const zones = cfg.zones;
  panel.querySelector('.ser').textContent = `TZ · ${zones.length} / 12 SLOTS`;
  body.style.setProperty('--cols', zones.length <= 4 ? 2 : 3);
  if (!zones.length) { body.append(h('div', { class: 'cmsg' }, 'No zones · press E to add')); return {}; }
  if (selection.idx >= zones.length) selection.idx = -1;
  const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const tiles = zones.map((z, i) => {
    const live = h('span', { class: 'live' }), ghost = h('span', { class: 'ghost', 'aria-hidden': 'true' }, '88:88'), time = h('span', { class: 'dseg wtime' }, ghost, live), ap = h('span', { class: 'wap' }), day = h('span', { class: 'wday' }), code = h('div', { class: 'wcode' });
    const ic = h('span', { class: 'wic' });
    const segs = Array.from({ length: 24 }, () => h('i'));
    const code2 = h('span', { class: 'wcode2', 'aria-hidden': 'true' });
    const hint = h('span', { class: 'whint', 'aria-hidden': 'true' }, h('span', { class: 'kc sm' }, '/'), ' Swap city');
    const el = h('button', { class: 'wtile', type: 'button', 'aria-pressed': String(selection.idx === i), 'aria-keyshortcuts': '/', 'aria-label': `${z.label} world clock` },
      h('div', { class: 'w-row' }, h('div', null, h('div', { class: 'w-top' }, h('span', { class: 'city', text: z.label }), z.friend ? h('span', { class: 'ftag' }, 'FRIEND') : null), h('div', { class: 'w-sub' }, ic, code, code2)),
        h('div', { class: 'w-r' }, time, h('span', { class: 'wside' }, ap, day))),
      h('div', { class: 'daybar', 'aria-hidden': 'true' }, segs), h('span', { class: 'tidx wi' }, '.' + String(i + 1).padStart(2, '0')), hint);
    body.append(el);
    const t = { z, el, time, live, ghost, ap, day, code, code2, ic, segs, hint, last: '', kind: '', city: cityFor(z) };
    el.addEventListener('click', () => select(selection.idx === i ? -1 : i));
    el.addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target !== el) return;   // typing inside the search box stays in the box
      const k = e.key;
      // Type-to-search: "/" or "C" opens the search; any other letter that is not a deck shortcut starts it with that letter.
      if (k === '/' || k.toLowerCase() === 'c') { e.preventDefault(); search(t, ''); }
      else if (/^[a-z]$/i.test(k) && !'ETFPNYGX'.includes(k.toUpperCase())) { e.preventDefault(); search(t, k); }
    });
    return t;
  });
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
      const { hm, ap, z } = fmtHM12(t.z.tz, now);
      const s = hm + ap + z.d;
      const c = t.city;
      const kind = c ? dayNight(c.tz, c.lat, c.lon, now) : (z.hh >= 7 && z.hh < 19 ? 'day' : 'night');
      if (kind !== t.kind) { t.kind = kind; t.ic.replaceChildren(sunMoon(kind)); t.ic.title = kind === 'day' ? 'Daytime there now' : 'Night there now'; t.el.classList.toggle('night', kind === 'night'); }
      if (s === t.last) continue;
      t.last = s;
      t.live.textContent = hm;
      // ghost = unlit segments behind the live digits, same digit count, so a 1-digit hour leaves no empty leading slot
      const g = hm.replace(/\d/g, '8'); if (t.ghost.textContent !== g) t.ghost.textContent = g; t.ap.textContent = ap;
      t.day.textContent = z.wd.toUpperCase();
      const dd = dayDelta(t.z.tz, now, localTz);
      t.code.replaceChildren(h('span', null, `${z.abbr} · ${diffHours(t.z.tz, now, localTz)} vs local`), ...(dd ? [h('span', { class: 'dd' }, dd > 0 ? 'tomorrow' : 'yesterday')] : []));
      if (t.code2) t.code2.replaceChildren(h('span', null, z.abbr), h('span', null, `${diffHours(t.z.tz, now, localTz)} vs local`), ...(dd ? [h('span', { class: 'dd' }, dd > 0 ? 'tomorrow' : 'yesterday')] : []));
      // day bar: daylight segments from real sunrise/sunset in that city
      let riseH = 7, setH = 19;
      if (c) {
        const st = sunTimes(c.tz, c.lat, c.lon, now);
        if (st.rise != null) { const r = zoned(c.tz, st.rise); riseH = r.hh + r.mm / 60; }
        if (st.set != null) { const q = zoned(c.tz, st.set); setH = q.hh + q.mm / 60; }
        if (st.polar) { riseH = st.polar === 'day' ? 0 : 24; setH = st.polar === 'day' ? 24 : 0; }
      }
      t.segs.forEach((g, k) => { const mid = k + 0.5; g.className = (mid >= riseH && mid < setH ? 'day' : '') + (k === z.hh ? ' now' : ''); });
    }
  }
  tick();
  const iv = setInterval(tick, 1000);
  return { unmount() { clearInterval(iv); offClear(); } };
}
