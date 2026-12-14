// OmaKarDeck · Oma Year checklist. Visual style inspired by EVA-UI (ff.bio), MIT; written natively.
// Items come READ-ONLY from the Oma Year data bridge (reminders and events from today-2 days to today+14 days; trips are not todos).
// Ticks are stored only in this browser (localStorage); nothing is ever written back to Oma Year. No bridge (hosted site, not installed): clearly labelled DEMO items.
import { h, setChip } from '../util.js';
import { loadPlanner } from '../year-bridge.js';

export const meta = { title: 'Oma Year · checks', serial: 'CHK-0010', chip: true };
const KEY = 'omakardeck.checks.v1';
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const rel = n => n === 0 ? 'TODAY' : n === 1 ? 'TOMORROW' : n > 1 ? '+' + n + ' D' : '−' + (-n) + ' D AGO';
function ticks() { try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; } }
function saveTicks(o) { try { const k = Object.keys(o); if (k.length > 300) for (const x of k.slice(0, k.length - 300)) delete o[x]; localStorage.setItem(KEY, JSON.stringify(o)); } catch {} }
const DEMO = [['Renew passport photos', 'ADMIN', 0], ['Book trail cabin for spring', 'TRIPS', 1], ['Order puppy food refill', 'HOME', 2], ['Service the bike', 'GARAGE', 3], ['Water the herb garden', 'HOME', -1]];

export function mount(body, { panel }) {
  const st = panel.querySelector('.chip-st');
  const list = h('div', { class: 'chk-list', role: 'group', 'aria-label': 'Checklist' });
  const count = h('span', { class: 'chk-n' }), meter = h('span', { class: 'chk-m', 'aria-hidden': 'true' }), src = h('span', { class: 'chk-src' });
  const foot = h('div', { class: 'chk-foot' }, h('span', { class: 'chk-cnt' }, 'CHECKS ', count), meter, h('span', { class: 'sp' }), src);
  body.append(h('div', { class: 'chk' }, list, foot));
  let items = [], state = 'none', alive = true, tm;
  const done = ticks();
  function paintCount() {
    const n = items.filter(i => done[i.id]).length;
    count.textContent = n + '/' + items.length;
    meter.replaceChildren(...items.slice(0, 16).map(i => h('i', { class: done[i.id] ? 'on' : '' })));
  }
  function row(it) {
    const on = !!done[it.id];
    const b = h('button', { class: 'chk-row', type: 'button', role: 'checkbox', 'aria-checked': String(on), 'data-done': on ? '1' : '0' },
      h('span', { class: 'chk-box', 'aria-hidden': 'true' }), h('span', { class: 'chk-t', text: it.title }), h('span', { class: 'chk-s', text: it.side }));
    if (it.color) b.style.setProperty('--pc', it.color);
    b.addEventListener('click', () => {
      const v = !done[it.id]; if (v) done[it.id] = 1; else delete done[it.id]; saveTicks(done);
      b.setAttribute('aria-checked', String(v)); b.dataset.done = v ? '1' : '0'; paintCount();
    });
    return b;
  }
  function paint() {
    list.replaceChildren(...(items.length ? items.map(row) : [h('div', { class: 'chk-empty' }, state === 'error' ? 'Oma Year bridge unreachable' : 'Nothing due in the next 14 days')]));
    paintCount();
    const lab = { live: ['live', 'Read-only'], empty: ['live', 'Read-only'], demo: ['sim', 'Demo items'], error: ['error', 'Bridge error'] }[state] || ['off', 'No data'];
    setChip(st, lab[0], lab[1]);
    src.textContent = state === 'demo' ? 'DEMO DATA · NOT FROM OMA YEAR' : state === 'error' ? 'SOURCE · OMA YEAR · OFFLINE' : 'SOURCE · OMA YEAR · READ-ONLY';
  }
  async function load() {
    clearTimeout(tm);
    const today = iso(new Date());
    try {
      const r = await loadPlanner();
      if (!alive) return;
      if (r.state === 'none') {
        state = 'demo';
        items = DEMO.map(([title, tag, d], i) => ({ id: 'demo:' + i, title, side: 'DEMO · ' + tag + ' · ' + rel(d), color: '' }));
      } else if (r.state === 'error') { state = 'error'; items = []; }
      else {
        state = r.state;
        items = (r.plans || []).filter(p => p.type !== 'Trip' && days(today, p.end) >= -2 && days(today, p.start) <= 14)
          .sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title)).slice(0, 12)
          .map(p => ({ id: p.id || p.start + '|' + p.title, title: p.title, side: ((p.tag || p.type) + ' · ' + rel(days(today, p.start))).toUpperCase(), color: /^#[0-9a-fA-F]{6}$/.test(p.color || '') ? p.color : '' }));
      }
    } catch { state = 'error'; items = []; }
    paint();
    tm = setTimeout(load, document.hidden ? 600000 : 300000);
  }
  load();
  return { unmount() { alive = false; clearTimeout(tm); } };
}
