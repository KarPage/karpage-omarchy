import { h, bus, setChip, alertLane } from '../util.js';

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
  // ---- drag / scroll engine: auto-scroll ~70 px/s; grab to scroll back and forth (wraps both ways); wheel, arrow keys and Tab also move it ----
  let x = 0, half = 0, vx = 0, drag = null, moved = false, hold = false, last = performance.now();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const flat = () => document.documentElement.dataset.layout === 'mobile';
  const wrap = () => { if (half > 0) { x = ((x % half) - half) % half; } };
  let raf = requestAnimationFrame(function frame(t) {
    const dt = Math.min(0.1, (t - last) / 1000); last = t;
    if (!flat() && half > 0) {
      if (!drag) { if (Math.abs(vx) > 8) { x += vx * dt; vx *= Math.pow(0.04, dt); } else { vx = 0; if (!hold && !reduce && !panel.classList.contains('paused')) x -= 70 * dt; } }
      wrap(); run.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`;
    } else if (run.style.transform) run.style.transform = '';
    raf = requestAnimationFrame(frame);
  });
  track.addEventListener('pointerenter', () => { hold = true; }); track.addEventListener('pointerleave', () => { hold = false; });
  track.addEventListener('focusin', e => { hold = true; const it = e.target.closest?.('.nitem'); if (it && !flat() && it.matches(':focus-visible')) { const w = track.clientWidth, l = it.offsetLeft + x, r = l + it.offsetWidth; if (l < 24) x += 24 - l; else if (r > w - 24) x -= r - (w - 24); } });
  track.addEventListener('focusout', () => { hold = false; });
  track.addEventListener('pointerdown', e => { if (flat() || e.button) return; drag = { sx: e.clientX, x0: x, id: e.pointerId, lx: e.clientX, lt: e.timeStamp }; moved = false; vx = 0; });
  track.addEventListener('pointermove', e => {
    if (!drag) return; const dx = e.clientX - drag.sx;
    if (!moved && Math.abs(dx) > 5) { moved = true; track.setPointerCapture(drag.id); track.classList.add('grab'); }
    if (moved) { x = drag.x0 + dx; const dt = (e.timeStamp - drag.lt) / 1000; if (dt > 0.016) { vx = (e.clientX - drag.lx) / dt * 0.6 + vx * 0.4; drag.lx = e.clientX; drag.lt = e.timeStamp; } }
  });
  const endDrag = e => { if (!drag) return; drag = null; track.classList.remove('grab'); if (!moved) vx = 0; vx = Math.max(-2500, Math.min(2500, vx)); if (e?.type === 'pointercancel') vx = 0; };
  track.addEventListener('pointerup', endDrag); track.addEventListener('pointercancel', endDrag);
  track.addEventListener('wheel', e => { if (flat()) return; const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0; if (!d) return; e.preventDefault(); x -= d; vx = 0; }, { passive: false });
  track.addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const all = [...run.querySelectorAll('.nitem')], i = all.indexOf(document.activeElement); if (i < 0) return;
    e.preventDefault(); e.stopPropagation(); all[(i + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length].focus();
  });
  // ---- reader mode: a native modal dialog over a blurred deck ----
  const NAMES = { bbc: 'BBC', nyt: 'NYT', guardian: 'The Guardian', aljazeera: 'Al Jazeera', npr: 'NPR', ars: 'Ars Technica', verge: 'The Verge', hn: 'Hacker News', techcrunch: 'TechCrunch', coindesk: 'CoinDesk', cointelegraph: 'Cointelegraph' };
  let rd = null, ri = 0, opener = null;
  function openReader(i) {
    if (!items.length) return; ri = (i + Math.min(items.length, 30)) % Math.min(items.length, 30);
    if (!rd) {
      const close = h('button', { class: 'rd-x', type: 'button', 'aria-label': 'Close reader (Esc)', onclick: () => rd.close() }, h('span', null, 'Esc'), ' Close');
      rd = h('dialog', { class: 'reader', 'aria-label': 'Reader' },
        h('div', { class: 'rd-card' },
          h('div', { class: 'rd-top' }, h('b', { class: 'rd-tag' }), h('span', { class: 'rd-src' }), h('span', { class: 'rd-ago' }), h('span', { class: 'sp' }), h('span', { class: 'rd-pos' }), close),
          h('h2', { class: 'rd-h' }), h('p', { class: 'rd-p' }),
          h('div', { class: 'rd-bar' },
            h('button', { class: 'kc', type: 'button', 'data-d': '-1', 'aria-label': 'Previous headline' }, '← Prev'),
            h('button', { class: 'kc', type: 'button', 'data-d': '1', 'aria-label': 'Next headline' }, 'Next →'),
            h('span', { class: 'sp' }),
            h('a', { class: 'kc rd-open', target: '_blank', rel: 'noopener noreferrer' }, 'Open full article ↗'))));
      rd.addEventListener('click', e => { if (e.target === rd) rd.close(); const d = e.target.closest?.('[data-d]'); if (d) paint(ri + +d.dataset.d); });
      rd.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); paint(ri + (e.key === 'ArrowRight' ? 1 : -1)); } else e.stopPropagation(); });
      rd.addEventListener('close', () => { panel.classList.remove('reading'); document.documentElement.classList.remove('reader-open'); hold = false; opener?.isConnected && opener.focus?.({ preventScroll: true }); });
      document.body.append(rd);
    }
    paint(ri);
    if (!rd.open) { opener = document.activeElement; rd.showModal(); panel.classList.add('reading'); document.documentElement.classList.add('reader-open'); hold = true; rd.querySelector('.rd-x').focus(); }
  }
  function paint(i) {
    const n = Math.min(items.length, 30); ri = (i + n) % n; const it = items[ri];
    const q = s => rd.querySelector(s);
    q('.rd-tag').textContent = FEED_TAGS[it.s] || it.s.toUpperCase(); q('.rd-src').textContent = NAMES[it.s] || it.s.toUpperCase();
    q('.rd-ago').textContent = it.d ? ago(it.d) + ' AGO' : ''; q('.rd-pos').textContent = String(ri + 1).padStart(2, '0') + ' / ' + String(n).padStart(2, '0');
    q('.rd-h').textContent = it.t;
    const p = q('.rd-p'); p.textContent = it.m || 'This feed only shares the headline. The full article is on the publisher’s site.'; p.classList.toggle('thin', !it.m);
    q('.rd-open').href = it.l; q('.rd-open').title = 'Opens the publisher’s site in a new tab';
  }
  run.addEventListener('click', e => { const b = e.target.closest?.('.nitem'); if (!b) return; e.preventDefault(); if (moved) { moved = false; return; } openReader(+b.dataset.i); });
  try { const c = JSON.parse(localStorage.getItem(CACHE) || 'null'); if (c?.items) { items = c.items; at = c.at; } } catch {}
  // 0.6.13 timer alert: the lane shows the note instead of the headlines; the headline nodes are kept detached and put back exactly (same nodes, same scroll offset)
  let AL = null;
  function fillAlert() {
    const w = track.clientWidth || 1; let n = 0;
    while (AL.g.scrollWidth < w && n++ < 40) AL.g.append(AL.item());
    run.replaceChildren(AL.g, AL.clone());
    half = run.scrollWidth / 2;
  }
  function setAlert(on, text) {
    if (flat()) return;   // phones: the news list is a static column, leave it
    if (on) {
      if (AL && AL.text === text) return;
      if (!AL) AL = { kids: [...run.childNodes], x, half, text };
      AL.text = text; const L = alertLane(text, 'ta-row'); AL.g = L.g; AL.item = L.item; AL.clone = L.clone;
      x = 0; run.replaceChildren(AL.g); fillAlert(); panel.classList.add('tm-alert');
    } else if (AL) {
      const a = AL; AL = null; run.replaceChildren(...a.kids); x = a.x; half = a.half; panel.classList.remove('tm-alert');
      run.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`; if (a.dirty) render(); else half = run.scrollWidth / 2;
    }
  }
  bus.on('timer:alert', ({ on, text }) => setAlert(on, text));
  bus.emit('timer:alert?');

  function render() {
    if (AL) { AL.dirty = true; return; }
    if (!items.length) { run.replaceChildren(h('span', { class: 'nempty' }, cfg.feeds.length ? 'Waiting for headlines…' : 'No feeds selected · press E → NEWS')); return; }
    // Headlines are buttons: click / Enter opens the in-deck reader, never a new tab. The row is doubled so the strip loops both ways.
    const row = () => items.slice(0, 30).flatMap((it, i) => [h('button', { class: 'nitem', type: 'button', 'data-i': i }, h('b', null, FEED_TAGS[it.s] || it.s.toUpperCase()), it.t, it.d ? h('time', null, ago(it.d)) : null), h('i', { class: 'nsep' })]);
    run.replaceChildren(...row(), ...row());
    requestAnimationFrame(() => { half = run.scrollWidth / 2; });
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
  return { unmount() { clearTimeout(timer); cancelAnimationFrame(raf); offKey(); rd?.remove(); } };
}
