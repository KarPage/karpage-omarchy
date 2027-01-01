import { h, pad, setChip, bus } from '../util.js';
import { topo } from '../art.js';
import { zoned, offsetMin, sunTimes, dayNight } from '../sun.js';
import { sessionStrip } from '../eva.js';
import { selection, cityFor, diffHours, dayDelta, sunMoon, hmNodes } from './world.js';
import { CITIES } from '../cities.js';
import { wxGet, wxNeed, wxBoth, wxSub, wxIcon, wxTone } from '../wx.js';
import { paintWeatherMood, clearWeatherMoodHosts, WEATHER_MOODS } from '../weather-mood.js';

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
  const apEl = h('span', { class: 'lcd-ap', hidden: true });   // 0.7.22: AM/PM lives in the left-side 24H / AM-PM toggle
  // 0.7.22 (Nik): left-side hour-format toggle, two stacked square cells: 24H on top, AM/PM below; the lit cell is the active mode
  const hf24 = h('span', { class: 'hf-c hf-24' }, '24H'), hf12 = h('span', { class: 'hf-c hf-12' });
  const hfBtn = h('button', { class: 'lcd-hf', type: 'button' }, hf24, hf12);
  const big = h('div', { class: 'seg7 digits dseg' + (cfg.clock.blink ? ' blink' : '') }, h('span', { class: 'ghost', 'aria-hidden': 'true' }, ...hmNodes('88:88')), hm);
  const sess = sessionStrip();   // 0.4.0 EVA session strip (US market session, lit from real time)
  // clock-sun preview: small sunrise / sunset group in the empty LCD space right of the seconds (absolute, so digits and seconds never move)
  const sunRows = {};
  const sunIcon = kind => {   // square hairline marks: sun over a horizon, arrow up (rise) or down (set)
    const g = h('svg:svg', { class: 'ls-ic ' + kind, viewBox: '0 0 16 16', 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.1', 'stroke-linejoin': 'miter', 'stroke-linecap': 'butt' },
      h('svg:path', { d: 'M1.5 11.5h13' }), h('svg:path', { d: 'M4.6 11.5a3.4 3.4 0 0 1 6.8 0' }),
      h('svg:path', { d: 'M8 2.2v2.4M3.2 4.2l1.4 1.4M12.8 4.2l-1.4 1.4' }), h('svg:path', { d: 'M1.5 14h3M11.5 14h3' }));
    g.append(kind === 'rise' ? h('svg:path', { d: 'M8 15.2v-2.6M6.9 13.7 8 12.6l1.1 1.1' }) : h('svg:path', { d: 'M8 12.6v2.6M6.9 14.1 8 15.2l1.1-1.1' }));
    return g;
  };
  const sunRow = kind => { const t = h('b'), lab = h('span', { class: 'ls-k' }, kind === 'rise' ? 'SUNRISE' : 'SUNSET'); sunRows[kind] = t; return h('div', { class: 'ls-row ' + kind }, lab, t); };
  const sunNext = h('div', { class: 'ls-next' });
  const sunBox = h('div', { class: 'lcd-sun', 'aria-hidden': 'true' }, sunRow('rise'), sunRow('set'), sunNext);
  let sunKey = '';
  const sunHM = (tz, t) => { if (t == null) return '—'; const q = zoned(tz, t); return cfg.clock.hour12 ? `${q.hh % 12 || 12}:${pad(q.mm)}${q.hh >= 12 ? 'P' : 'A'}` : `${pad(q.hh)}:${pad(q.mm)}`; };
  const sunLeft = m => { m = Math.max(0, Math.ceil(m)); return m >= 60 ? `${Math.floor(m / 60)}H ${pad(m % 60)}M` : `${m}M`; };
  function paintSun(tz, label, ms, city) {
    const key = tz + '|' + label + '|' + Math.floor(ms / 60000);
    if (key === sunKey) return; sunKey = key;
    const c = city || (() => { const hit = CITIES.find(x => x[2] === tz && x[0].toLowerCase() === (label || '').toLowerCase()) || CITIES.find(x => x[2] === tz); return hit ? { lat: hit[3], lon: hit[4] } : null; })();
    if (!c) { sunBox.hidden = true; return; }
    sunBox.hidden = false;
    const st = sunTimes(tz, c.lat, c.lon, ms);
    sunRows.rise.textContent = st.polar ? '—' : sunHM(tz, st.rise);
    sunRows.set.textContent = st.polar ? '—' : sunHM(tz, st.set);
    let txt = '', next = '';
    if (st.polar) txt = st.polar === 'day' ? 'POLAR DAY' : 'POLAR NIGHT';
    else if (st.rise != null && ms < st.rise) { next = 'rise'; txt = 'SUNRISE IN ' + sunLeft((st.rise - ms) / 60000); }
    else if (st.set != null && ms < st.set) { next = 'set'; txt = 'SUNSET IN ' + sunLeft((st.set - ms) / 60000); }
    else { const tm = sunTimes(tz, c.lat, c.lon, ms + 864e5); next = 'rise'; txt = tm.rise == null ? 'NIGHT' : 'SUNRISE IN ' + sunLeft((tm.rise - ms) / 60000); }
    // long countdowns (hours) wrap onto a second line so the group never grows left into the seconds
    const sp = txt.lastIndexOf(' IN '); const two = sp > 0;   // always two lines: a one-line 'SUNRISE IN 52M' is wider than the rows and would reach the seconds
    sunNext.classList.toggle('two', two);
    sunNext.replaceChildren(...(next ? [sunIcon(next)] : []), ...(two ? [h('span', { class: 'ls-nt' }, h('span', null, txt.slice(0, sp)), h('span', null, 'IN ' + txt.slice(sp + 4)))] : [txt]));
    sunBox.dataset.next = next;
  }
  const sec = h('div', { class: 'seg7 secs dseg' }, h('span', { class: 'ghost', 'aria-hidden': 'true' }, '88'), ss);
  // clock-temp preview (Nik, Dec 15): local weather icon + temperature above the amber seconds. Same Open-Meteo source, both units and tone colours as World Clocks.
  const tempEl = h('div', { class: 'lcd-temp', hidden: true, 'aria-hidden': 'true' });
  const secWrap = h('div', { class: 'lcd-secw' }, tempEl, sec);
  let tempKey = '';
  function paintTemp(tz, label, local) {
    const hit = local ? (CITIES.find(x => x[2] === tz && x[0].toLowerCase() === (label || '').toLowerCase()) || CITIES.find(x => x[2] === tz)) : null;
    const c = local ? (hit ? { lat: hit[3], lon: hit[4] } : null) : (sel ? (sel.city || cityFor(sel.z)) : null);
    if (c) wxNeed(c.lat, c.lon);
    const w = c ? wxGet(c.lat, c.lon) : null;
    const mood = paintWeatherMood(panel, w, 'hero');
    // Spell out notable weather in the unused right side of the date row.
    // Absolute positioning keeps all existing clock content in place.
    const dateHost = card.querySelector('.dateline');
    let condition = dateHost?.querySelector(':scope > .wm-selected');
    if (mood && dateHost && (sel || (local && hit && w))) {
      const text = sel && w ? mood.label + '\n' + wxBoth(w) : mood.label;
      if (!condition) {
        condition = h('span', { class: 'wm-selected', 'aria-hidden': 'true' });
        dateHost.append(condition);
      }
      if (condition.textContent !== text) condition.textContent = text;
      const color = WEATHER_MOODS[mood.id].rgb.split(',').map(v => Math.round(+v * .45 + 255 * .55)).join(',');
      if (condition.style.getPropertyValue('--wm-text') !== color) condition.style.setProperty('--wm-text',color);
    } else condition?.remove();

    if (!local || !hit || !w) {
      tempEl.hidden = true; tempKey = ''; return;
    }
    const moodLabel = mood ? mood.label + '|' + mood.id : '';
    const key = w.temp + '|' + w.code + '|' + w.day + '|' + moodLabel;
    tempEl.hidden = false;
    if (key === tempKey) return; tempKey = key;
    tempEl.dataset.t = wxTone(w.temp);
    tempEl.replaceChildren(wxIcon(w.code, w.day), h('span', { class: 'lt-v' }, h('span', null, Math.round(w.temp) + '°C'), h('span', null, Math.round(w.temp * 9 / 5 + 32) + '°F')));
    tempEl.title = '';
  }
  wxSub(() => paintTemp(tempTz, tempLabel, tempLocal));
  const moodLabels = () => { if (tempTz) paintTemp(tempTz, tempLabel, tempLocal); };
  addEventListener('weather-mood:labels', moodLabels);
  let tempTz = '', tempLabel = '', tempLocal = true;
  // The main card is one keyboard stop: Enter / Space opens the in-deck Oma Year view (a Y key cap shows it).
  const card = h('div', { class: 'wrap clk-card', role: 'button', tabindex: '0', 'aria-label': 'Clock · switch 12 / 24-hour', 'aria-keyshortcuts': 'Enter' },
    h('div', { class: 'dateline' }, dow, dm, h('div', { class: 'dmeta' }, wk, dmeta1, h('br'), dmeta2)),
    h('div', { class: 'bigclock' }, h('div', { class: 'lcd', 'aria-hidden': 'false' }, hfBtn, big, cfg.clock.seconds ? secWrap : null, apEl, sunBox), lab, sess.el));
  // City info block (only when a world-clock tile is selected)
  const info = h('div', { class: 'cinfo', hidden: true });
  const localBtn = h('button', { class: 'kc sm clocal', type: 'button', title: 'Back to local time (Esc)' }, h('span', { class: 'kc sm' }, 'Esc'), ' Local');
  const yHint = h('span', { class: 'yhint', 'aria-hidden': 'true' }, h('span', { class: 'kc sm' }, 'Y'), ' Oma Year');
  // City strip: info cells + LOCAL control; only visible while a world-clock tile is selected.
  const strip = h('div', { class: 'cstrip', hidden: true }, info, localBtn);
  card.append(strip, yHint);
  body.append(card);
  localBtn.hidden = true;

  let sel = selection.tile;   // selected world zone {z, city}; in-memory only, LOCAL again after reload
  // 0.7.22 (Nik): the clock no longer opens Oma Year (bad UX); a click, Enter or Space on the clock switches 24-hour <-> 12-hour AM/PM. Oma Year stays on the Y key.
  const toggleHour = () => { cfg.clock.hour12 = !cfg.clock.hour12; bus.emit('cfg:save'); bus.emit('clock:hour12', cfg.clock.hour12); sunKey = ''; lastDay = ''; tick(); };
  card.addEventListener('click', toggleHour);
  card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); toggleHour(); } });
  hfBtn.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); toggleHour(); });
  hfBtn.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); toggleHour(); } });
  const paintHF = ap => { const h12 = cfg.clock.hour12; hf12.textContent = ap; hfBtn.dataset.mode = h12 ? '12' : '24'; hfBtn.setAttribute('aria-pressed', String(h12)); hfBtn.title = h12 ? '12-hour · click for 24-hour' : '24-hour · click for 12-hour AM/PM'; hfBtn.setAttribute('aria-label', h12 ? '12-hour time, ' + ap + '. Switch to 24-hour' : '24-hour time. Switch to 12-hour AM/PM'); };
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
    apEl.textContent = ap; paintHF(ap);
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
      paintSun(tz, sel.z.label, ms, c);
      tempTz = tz; tempLabel = sel.z.label; tempLocal = false; paintTemp(tz, sel.z.label, false);
      strip.hidden = false; info.hidden = false; localBtn.hidden = false;
      body.classList.add('city-mode');
    } else {
      lab.replaceChildren(h('b', null, 'LOCAL'), h('br'), h('span', null, lz.city), h('br'), h('span', null, (cfg.clock.hour12 ? '12H · ' + ap : '24H') + (cfg.clock.seconds ? ' · SECONDS ON' : '')));
      ttl.textContent = 'Clock · Local'; setChip(chipSt, 'live', 'System time'); panel.classList.remove('citysel');
      strip.hidden = true; info.hidden = true; localBtn.hidden = true;
      body.classList.remove('city-mode');
      paintSun(tz, lz.city, ms, null);
      tempTz = tz; tempLabel = lz.city; tempLocal = true; paintTemp(tz, lz.city, true);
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
  return { unmount() { clearTimeout(t0); clearInterval(iv); offSel(); removeEventListener('weather-mood:labels', moodLabels); clearWeatherMoodHosts(panel); } };
}
