import { h, pad, setChip } from '../util.js';
import { topo } from '../art.js';

const DAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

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

export const meta = { title: 'Clock', serial: 'CLK-0001', chip: true };
export function mount(body, { cfg, panel }) {
  setChip(panel.querySelector('.chip-st'), 'live', 'System time');
  body.append(topo(70, 22, 3, 22, 2.4, 0.7));
  const dow = h('span', { class: 'dow' }), dm = h('span', { class: 'dm' });
  const wk = h('b'), dmeta2 = h('span'), dmeta1 = h('span');
  const hm = h('span', { class: 'live' }), ss = h('span', { class: 'live' });
  const lab = h('div', { class: 'tzlab' });
  const big = h('div', { class: 'seg7 digits dseg' + (cfg.clock.blink ? ' blink' : '') }, h('span', { class: 'ghost', 'aria-hidden': 'true' }, '88:88'), hm);
  const sec = h('div', { class: 'seg7 secs dseg' }, h('span', { class: 'ghost', 'aria-hidden': 'true' }, '88'), ss);
  body.append(h('div', { class: 'wrap', role: 'timer', 'aria-live': 'off' },
    h('div', { class: 'dateline' }, dow, dm, h('div', { class: 'dmeta' }, wk, dmeta1, h('br'), dmeta2)),
    h('div', { class: 'bigclock' }, big, cfg.clock.seconds ? sec : null, lab)));
  let lastDay = -1;
  function tick() {
    const d = new Date();
    let H = d.getHours(); const ap = H >= 12 ? 'PM' : 'AM';
    if (cfg.clock.hour12) H = H % 12 || 12;
    hm.replaceChildren(pad(H), h('span', { class: 'colon' }, ':'), pad(d.getMinutes()));
    ss.textContent = pad(d.getSeconds());
    if (d.getDate() !== lastDay) {
      lastDay = d.getDate();
      const z = localZone();
      const doy = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(d.getFullYear(), 0, 1)) / 864e5) + 1;
      const yl = ((d.getFullYear() % 4 === 0 && d.getFullYear() % 100) || d.getFullYear() % 400 === 0) ? 366 : 365;
      dow.textContent = DAYS[d.getDay()];
      dm.textContent = `${pad(d.getDate())} ${MON[d.getMonth()]} ${d.getFullYear()}`;
      wk.textContent = 'WEEK ' + pad(isoWeek(d));
      dmeta1.textContent = ` · DAY ${doy} / ${yl}`;
      dmeta2.textContent = `${z.city} · ${z.abbr} · ${z.off}`;
    }
    lab.replaceChildren(h('b', null, 'LOCAL'), h('br'), (cfg.clock.hour12 ? '12H · ' + ap : '24H') + (cfg.clock.seconds ? ' · SECONDS ON' : ''), h('br'), 'SYSTEM CLOCK');
  }
  tick();
  let iv; const t0 = setTimeout(() => { tick(); iv = setInterval(tick, 1000); }, 1000 - Date.now() % 1000);
  return { unmount() { clearTimeout(t0); clearInterval(iv); } };
}
