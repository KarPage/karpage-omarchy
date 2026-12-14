import { h, pad, setChip, bus } from '../util.js';
import { topo } from '../art.js';
import { zoned, offsetMin, sunTimes, dayNight } from '../sun.js';
import { sessionStrip } from '../eva.js';
import { selection, cityFor, diffHours, dayDelta, sunMoon, hmNodes } from './world.js';
import { mountTimer } from '../timer.js';

const DAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const WD = { Sun: 'SUNDAY', Mon: 'MONDAY', Tue: 'TUESDAY', Wed: 'WEDNESDAY', Thu: 'THURSDAY', Fri: 'FRIDAY', Sat: 'SATURDAY' };

export function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
}
export function localZone() {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const abbr = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(new Date()).find(p => p.type === 'timeZoneName')?.value || '';
  const off = -new Date().getTimezoneOffset() / 60;
  return { tz, city: tz.split('/').pop().replace(/_/g, ' ').toUpperCase(), abbr, off: 'UTC' + (off >= 0 ? '+' : '−') + Math.abs(off) };
}
function isoWeekZ(z) { return isoWeek(new Date(z.y, z.m - 1, z.d)); }
function utcOff(tz, ms) { const o = offsetMin(tz, ms) / 60; return 'UTC' + (o >= 0 ? '+' : o < 0 ? '−' : '') + (Number.isInteger(Math.abs(o)) ? Math.abs(o) : Math.abs(o).toFixed(1).replace('.5', ':30')); }

export const meta = { title: 'Clock', serial: 'CLK-0001', chip: true };
export function mount(body, { cfg, panel }) {
  body.append(topo(70, 22, 3, 22, 2.4, 0.7));
  const dow = h('span', { class: 'dow' }), dm = h('span', { class: 'dm' });
  const wk = h('b'), dmeta2 = h('span'), dmeta1 = h('span');
  const hm = h('span', { class: 'live' }), ss = h('span', { class: 'live' });
  const lab = h('div', { class: 'tzlab' });
  const ttl = panel.querySelector('.ttl'), chipSt = panel.querySelector('.chip-st');   // header answers: which city is this clock showing?
  const apEl = h('span', { class: 'lcd-ap', hidden: !cfg.clock.hour12 });
  const big = h('div', { class: 'seg7 digits dseg' + (cfg.clock.blink ? ' blink' : '') }, h('span', { class: 'ghost', 'aria-hidden': 'true' }, ...hmNodes('88:88')), hm);
  const sess = sessionStrip();   // 0.4.0 EVA session strip (US market session, lit from real time)
  const sec = h('div', { class: 'seg7 secs dseg' }, h('span', { class: 'ghost', 'aria-hidden': 'true' }, '88'), ss);
  // The main card is one keyboard stop: Enter / Space opens the in-deck Oma Year view (a Y key cap shows it).
  const card = h('div', { class: 'wrap clk-card', role: 'button', tabindex: '0', 'aria-label': 'Clock · open Oma Year', 'aria-keyshortcuts': 'Y Enter' },
    h('div', { class: 'dateline' }, dow, dm, h('div', { class: 'dmeta' }, wk, dmeta1, h('br'), dmeta2)),
    h('div', { class: 'bigclock' }, h('div', { class: 'lcd', 'aria-hidden': 'false' }, big, cfg.clock.seconds ? sec : null, apEl), lab, sess.el));
  // City info block (only when a world-clock tile is selected)
  const info = h('div', { class: 'cinfo', hidden: true });
  const localBtn = h('button', { class: 'kc sm clocal', type: 'button', title: 'Back to local time (Esc)' }, h('span', { class: 'kc sm' }, 'Esc'), ' Local');
  const yHint = h('span', { class: 'yhint', 'aria-hidden': 'true' }, h('span', { class: 'kc sm' }, 'Y'), ' Oma Year');
  // City strip: info cells + LOCAL control; only visible while a world-clock tile is selected.
  const strip = h('div', { class: 'cstrip', hidden: true }, info, localBtn);
  card.append(strip, yHint);
  body.append(card);
  const tmr = mountTimer(body, card);   // 0.6.0 focus timer strip under the big clock (PRO board; hidden elsewhere by CSS)
  localBtn.hidden = true;

  let sel = selection.tile;   // selected world zone {z, city}; in-memory only, LOCAL again after reload
  const openYear = () => bus.emit('year:open');
  card.addEventListener('click', openYear);
  card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); openYear(); } });
  localBtn.addEventListener('click', e => { e.stopPropagation(); bus.emit('world:local'); card.focus(); });
  const offSel = bus.on('world:select', t => { sel = t && t.z ? t : null; lastDay = ''; tick(); });

  let lastDay = '';
  function tick() {
    const ms = Date.now();
    sess.update(ms);
    const lz = localZone();
    const tz = sel ? sel.z.tz : lz.tz;
    const z = zoned(tz, ms);
    let H = z.hh; const ap = H >= 12 ? 'PM' : 'AM';
    if (cfg.clock.hour12) H = H % 12 || 12;
    hm.replaceChildren(...hmNodes(pad(H) + ':' + pad(z.mm)));
    ss.textContent = pad(z.ss);
    apEl.textContent = ap;
    const dayKey = `${z.y}-${z.m}-${z.d}|${sel ? sel.z.label + sel.z.tz : 'local'}`;
    if (dayKey !== lastDay) {
      lastDay = dayKey;
      const doy = Math.round((Date.UTC(z.y, z.m - 1, z.d) - Date.UTC(z.y, 0, 1)) / 864e5) + 1;
      const yl = ((z.y % 4 === 0 && z.y % 100) || z.y % 400 === 0) ? 366 : 365;
      dow.textContent = WD[z.wd] || z.wd.toUpperCase();
      dm.textContent = `${pad(z.d)} ${MON[z.m - 1]} ${z.y}`;
      wk.textContent = 'WEEK ' + pad(isoWeekZ(z));
      dmeta1.textContent = ` · DAY ${doy} / ${yl}`;
      if (sel) {
        const c = sel.city || cityFor(sel.z);
        const dd = dayDelta(tz, ms, lz.tz);
        dmeta2.replaceChildren(`${(c?.country || '').toUpperCase()} · ${z.abbr} · ${utcOff(tz, ms)}`,
          ...(dd ? [h('span', { class: 'dflag' }, dd > 0 ? 'NEXT DAY' : 'PREVIOUS DAY')] : []));
      } else dmeta2.textContent = `${lz.city} · ${lz.abbr} · ${lz.off}`;
    }
    if (sel) {
      const c = sel.city || cityFor(sel.z);
      const hrs = cfg.clock.hour12 ? '12H · ' + ap : '24H', vs = diffHours(tz, ms, lz.tz) + ' vs LOCAL';
      lab.replaceChildren(h('b', null, sel.z.label.toUpperCase()), h('br'), h('span', null, vs), h('br'), h('span', null, hrs));
      ttl.textContent = 'Clock · ' + sel.z.label; setChip(chipSt, 'live', vs.toUpperCase() + ' · ' + hrs.split(' ')[0]); panel.classList.add('citysel');
      paintInfo(c, ms, tz);
      strip.hidden = false; info.hidden = false; localBtn.hidden = false;
      body.classList.add('city-mode');
    } else {
      lab.replaceChildren(h('b', null, 'LOCAL'), h('br'), h('span', null, lz.city), h('br'), h('span', null, (cfg.clock.hour12 ? '12H · ' + ap : '24H') + (cfg.clock.seconds ? ' · SECONDS ON' : '')));
      ttl.textContent = 'Clock · Local'; setChip(chipSt, 'live', 'System time'); panel.classList.remove('citysel');
      strip.hidden = true; info.hidden = true; localBtn.hidden = true;
      body.classList.remove('city-mode');
    }
  }
  let infoKey = '';
  function paintInfo(c, ms, tz) {
    const key = tz + '|' + Math.floor(ms / 60000);
    if (key === infoKey) return; infoKey = key;
    const cell = (k, v, cls = '') => h('div', { class: 'ci ' + cls }, h('label', null, k), h('b', null, v));
    if (!c) { info.replaceChildren(cell('Sun', 'No coordinates for this zone')); return; }
    const st = sunTimes(c.tz, c.lat, c.lon, ms);
    const kind = dayNight(c.tz, c.lat, c.lon, ms);
    const f = t => { if (t == null) return '—'; const q = zoned(c.tz, t); const H = q.hh % 12 || 12; return `${H}:${pad(q.mm)} ${q.hh >= 12 ? 'PM' : 'AM'}`; };
    const dl = st.dayLen == null ? '—' : `${Math.floor(st.dayLen / 60)} H ${pad(Math.round(st.dayLen % 60))} M`;
    const dn = h('div', { class: 'ci dn ' + kind }, h('label', null, 'Now'), h('b', null, sunMoon(kind), kind === 'day' ? 'DAY' : 'NIGHT'));
    info.replaceChildren(
      cell('Sunrise', st.polar === 'day' ? '—' : st.polar === 'night' ? '—' : f(st.rise)),
      cell('Sunset', st.polar ? '—' : f(st.set)),
      cell('Day length', st.polar === 'day' ? '24 H · POLAR DAY' : st.polar === 'night' ? '0 H · POLAR NIGHT' : dl),
      dn);
  }
  tick();
  let iv; const t0 = setTimeout(() => { tick(); iv = setInterval(tick, 1000); }, 1000 - Date.now() % 1000);
  return { unmount() { clearTimeout(t0); clearInterval(iv); offSel(); tmr.unmount(); } };
}
