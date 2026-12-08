import { h } from '../util.js';

export const meta = { title: 'World clocks', serial: 'TZ', chip: false };
const fmtCache = new Map();
function parts(tz, d) {
  let f = fmtCache.get(tz);
  if (!f) fmtCache.set(tz, f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', hour: '2-digit', minute: '2-digit', weekday: 'short', year: 'numeric', month: 'numeric', day: 'numeric', timeZoneName: 'short' }));
  const o = {}; for (const p of f.formatToParts(d)) o[p.type] = p.value;
  return o;
}
function offsetMin(tz, d) {
  const p = parts(tz, d);
  const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute);
  return Math.round((asUTC - (d.getTime() - d.getSeconds() * 1000 - d.getMilliseconds())) / 60000);
}
export function mount(body, { cfg, panel }) {
  const zones = cfg.zones;
  panel.querySelector('.ser').textContent = `TZ · ${zones.length} / 12 SLOTS`;
  body.style.setProperty('--cols', zones.length <= 4 ? 2 : 3);
  if (!zones.length) { body.append(h('div', { class: 'cmsg' }, 'No zones · press E to add')); return {}; }
  const tiles = zones.map((z, i) => {
    const time = h('span', { class: 'dseg wtime' }), day = h('span', { class: 'wday' }), code = h('div', { class: 'wcode' });
    const segs = Array.from({ length: 24 }, () => h('i'));
    const el = h('div', { class: 'wtile' },
      h('div', { class: 'w-row' }, h('div', null, h('div', { class: 'w-top' }, h('span', { class: 'city', text: z.label }), z.friend ? h('span', { class: 'ftag' }, 'FRIEND') : null), code),
        h('div', { class: 'w-r' }, time, day)),
      h('div', { class: 'daybar', 'aria-hidden': 'true' }, segs), h('span', { class: 'tidx wi' }, '.' + String(i + 1).padStart(2, '0')));
    body.append(el);
    return { z, el, time, day, code, segs, last: '' };
  });
  function tick() {
    const d = new Date(); const localOff = -d.getTimezoneOffset();
    for (const t of tiles) {
      const p = parts(t.z.tz, d);
      const hh = +p.hour % 24;
      const s = `${String(hh).padStart(2, '0')}:${p.minute}`;
      if (s === t.last) continue;
      t.last = s;
      t.time.textContent = s;
      t.day.textContent = p.weekday.toUpperCase();
      const diff = (offsetMin(t.z.tz, d) - localOff) / 60;
      const ds = (diff >= 0 ? '+' : '−') + (Number.isInteger(Math.abs(diff)) ? Math.abs(diff) : Math.abs(diff).toFixed(1)) + 'H';
      t.code.textContent = `${p.timeZoneName} · ${ds} vs local`;
      t.el.classList.toggle('night', hh < 7 || hh >= 19);
      t.segs.forEach((g, k) => { g.className = (k >= 7 && k < 19 ? 'day' : '') + (k === hh ? ' now' : ''); });
    }
  }
  tick();
  const iv = setInterval(tick, 1000);
  return { unmount() { clearInterval(iv); } };
}
