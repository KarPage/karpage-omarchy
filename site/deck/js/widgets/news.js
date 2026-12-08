import { h, bus, setChip } from '../util.js';

export const meta = { title: 'News feed', serial: 'NWS-0001', chip: false };
const CACHE = 'omakardeck.news.v1';
export const FEED_TAGS = { bbc: 'WORLD', nyt: 'WORLD', guardian: 'WORLD', aljazeera: 'WORLD', npr: 'NEWS', ars: 'TECH', verge: 'TECH', hn: 'HN', techcrunch: 'TECH', coindesk: 'CRYPTO', cointelegraph: 'CRYPTO' };

function ago(t) { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'NOW' : m < 60 ? m + 'M' : Math.round(m / 60) + 'H'; }

export function mount(body, { cfg, panel }) {
  // The news panel is one row: label | scrolling track | status.
  panel.classList.add('w-news'); panel.querySelector('.ph').remove();
  const run = h('div', { class: 'run' });
  const track = h('div', { class: 'track' }, run);
  const st = h('span', { class: 'chip-st' }), when = h('span');
  const pause = h('button', { class: 'kc sm', title: 'Pause ticker (N)', 'aria-pressed': 'false', onclick: () => toggle() }, 'N');
  body.replaceWith(h('div', { class: 'nl' }, h('i', { class: 'hz' }), h('span', { class: 'ix' }, panel.dataset.ix), h('span', { class: 'stamp' }, 'NEWS FEED')), track, h('div', { class: 'nr' }, st, when, pause));
  function toggle() { const p = panel.classList.toggle('paused'); pause.setAttribute('aria-pressed', String(p)); }
  const offKey = bus.on('key:news', toggle);
  let items = [], at = 0, timer, tries = 0;
  try { const c = JSON.parse(localStorage.getItem(CACHE) || 'null'); if (c?.items) { items = c.items; at = c.at; } } catch {}
  function render() {
    if (!items.length) { run.replaceChildren(h('span', { class: 'nempty' }, cfg.feeds.length ? 'Waiting for headlines…' : 'No feeds selected · press E → NEWS')); return; }
    const row = () => items.slice(0, 30).flatMap(it => [h('a', { class: 'nitem', href: it.l, target: '_blank', rel: 'noopener noreferrer' }, h('b', null, FEED_TAGS[it.s] || it.s.toUpperCase()), it.t, it.d ? h('time', null, ago(it.d)) : null), h('i', { class: 'nsep' })]);
    run.replaceChildren(...row(), ...row());
    // constant reading speed (~70 px/s) whatever the headline count
    requestAnimationFrame(() => run.style.setProperty('--dur', Math.max(30, run.scrollWidth / 2 / 70) + 's'));
  }
  function status(s, label) { setChip(st, s, label); when.textContent = at ? ago(at) + ' AGO' : ''; bus.emit('src', { k: 'news', s }); }
  async function load() {
    clearTimeout(timer);
    if (!cfg.feeds.length) { status('off', 'No feeds'); render(); return; }
    if (document.hidden && items.length) { timer = setTimeout(load, 60000); return; }
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 12000);
    try {
      const r = await fetch(`${cfg.newsProxy}?f=${encodeURIComponent(cfg.feeds.join(','))}`, { signal: ctl.signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (!Array.isArray(j.items)) throw new Error('bad');
      items = j.items.filter(i => typeof i.t === 'string' && /^https?:\/\//.test(i.l)).slice(0, 60); at = Date.now(); tries = 0;
      try { localStorage.setItem(CACHE, JSON.stringify({ items, at })); } catch {}
      const n = cfg.feeds.length - (j.errors?.length || 0);
      status(j.errors?.length ? 'stale' : 'live', `${n}/${cfg.feeds.length} feeds`);
      st.title = j.errors?.length ? 'Unavailable: ' + j.errors.join(', ') : 'All feeds OK';
      render();
      timer = setTimeout(load, 10 * 60000);
    } catch {
      tries++;
      status(items.length ? 'stale' : (navigator.onLine ? 'error' : 'offline'), items.length ? 'Last known' : (navigator.onLine ? 'News unavailable' : 'Offline'));
      render();
      timer = setTimeout(load, Math.min(10 * 60000, 15000 * 2 ** tries));
    } finally { clearTimeout(tm); }
  }
  render(); load();
  return { unmount() { clearTimeout(timer); offKey(); } };
}
