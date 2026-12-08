// Small inline type-to-search box used by the world-clock tiles (swap a city) and the markets panel (add a symbol).
// Ghost-text completion of the top match, a short list of the top 5, arrows move, Enter/Tab pick, Esc cancel, click picks.
import { h } from './util.js';

const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// items: [{ label, sub, keys: [..strings..], data }]
export function rank(items, q, limit = 5) {
  const nq = norm(q);
  if (!nq) return [];
  const scored = [];
  for (const it of items) {
    let best = Infinity;
    for (let k = 0; k < it.keys.length; k++) {
      const key = norm(it.keys[k]);
      if (!key) continue;
      let s;
      if (key === nq) s = 0;
      else if (key.startsWith(nq)) s = 1;
      else if (key.split(/[\s/.-]+/).some(w => w.startsWith(nq))) s = 2;
      else if (key.includes(nq)) s = 3;
      else continue;
      best = Math.min(best, s + k * 0.1);   // earlier keys (the name) win ties
    }
    if (best < Infinity) scored.push([best + (it.rank ?? 0), it]);
  }
  scored.sort((a, b) => a[0] - b[0] || a[1].label.localeCompare(b[1].label));
  return scored.slice(0, limit).map(x => x[1]);
}

// Opens the box inside `host` (position: relative). initial: first typed character.
export function openSearch(host, { items, placeholder = 'Type…', initial = '', onPick, onClose, label = 'Search' }) {
  host.querySelector('.tsrch')?.remove();
  const input = h('input', { class: 'ts-in', type: 'text', autocomplete: 'off', spellcheck: 'false', maxlength: 40, placeholder, 'aria-label': label, 'data-nav': 'list', role: 'combobox', 'aria-expanded': 'true', 'aria-autocomplete': 'list' });
  const ghost = h('span', { class: 'ts-ghost', 'aria-hidden': 'true' });
  const list = h('ul', { class: 'ts-list', role: 'listbox' });
  const box = h('div', { class: 'tsrch', role: 'dialog', 'aria-label': label },
    h('div', { class: 'ts-row' }, h('span', { class: 'ts-field' }, ghost, input)), list,
    h('div', { class: 'ts-hint' }, h('span', { class: 'kc sm' }, '↑'), h('span', { class: 'kc sm' }, '↓'), ' Pick', h('span', { class: 'kc sm' }, 'Enter'), ' OK', h('span', { class: 'kc sm' }, 'Esc'), ' Cancel'));
  // Small hosts (world tiles): let the suggestion list drop below the tile so all 5 fit.
  if (host.getBoundingClientRect().height < 190) box.classList.add('ts-drop');
  host.append(box);
  let res = [], sel = 0, closed = false;
  function close(picked) {
    if (closed) return; closed = true;
    box.remove();
    onClose?.(picked);
  }
  function paint() {
    res = rank(items, input.value);
    if (sel >= res.length) sel = 0;
    const top = res[0], q = input.value;
    // ghost completion only when the top match starts with what was typed (case-insensitive)
    const lab = top?.label || '';
    ghost.replaceChildren(h('span', { class: 'ts-typed', text: q }), document.createTextNode(norm(lab).startsWith(norm(q)) && q ? lab.slice(q.length) : ''));
    list.replaceChildren(...res.map((r, i) => h('li', { role: 'option', class: 'ts-opt' + (i === sel ? ' on' : ''), 'aria-selected': String(i === sel), onpointerdown: e => { e.preventDefault(); pick(r); } },
      h('span', { class: 'ts-l', text: r.label }), h('span', { class: 'ts-s', text: r.sub || '' }))));
    if (!res.length && q) list.append(h('li', { class: 'ts-none' }, 'No match'));
  }
  function pick(r) { if (!r) return; close(true); onPick?.(r); }
  function flash() { box.classList.remove('deadend'); void box.offsetWidth; box.classList.add('deadend'); }
  input.addEventListener('input', () => { sel = 0; paint(); });
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); e.stopPropagation();
      if (!res.length) return flash();
      const n = sel + (e.key === 'ArrowDown' ? 1 : -1);
      if (n < 0 || n >= res.length) return flash();
      sel = n; paint();
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      if (!res.length) { if (e.key === 'Enter') { e.preventDefault(); flash(); } return; }
      e.preventDefault(); e.stopPropagation(); pick(res[sel]);
    } else if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation(); close(false);
    }
  });
  // click outside cancels
  const outside = e => { if (!box.contains(e.target)) { close(false); document.removeEventListener('pointerdown', outside, true); } };
  setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
  input.value = initial;
  paint();
  input.focus();
  return { close: () => close(false) };
}
