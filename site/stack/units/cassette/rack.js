// TC-M5 tape rack: the tray that slides out under the deck when the door opens. Six numbered pockets are favorites 1 to 6,
// the shelf below holds every other tape, and the two dark windows take a YouTube link and a name.
// It owns no data: tapes and presets live in cassette-unit.js (same storage record as before) and change through `act`.
import { make, mountLabel, photo, place } from './hardware.js';
import { RACK as R } from './door-motion.js';
import { fetchPlates, setPlate } from '../../plates.js';

export function mountRack(root, { src, thumbOf, nameOf, view, act }) {
  const el = make('section', 'rack', root); el.setAttribute('aria-label', 'Tape rack'); el.inert = true; el.dataset.platesWait = '';
  const tray = make('div', 'tray', el); photo(tray, 'plate-rack', null, 'rack', src);
  for (const l of ['day', 'night']) el.style.setProperty('--down-' + l, 'url("' + src('rack-down-' + l) + '")');
  const cap = (box, label, fn, parent = tray, dx = 0) => {   // a key: the plate shows it up, :active shows the pressed render
    const b = place(make('button', 'cap', parent), box); b.type = 'button'; b.setAttribute('aria-label', label); b.title = label;
    b.style.backgroundPosition = `calc(${-(box[0] + dx)} * var(--u)) calc(${-(box[1] - 422)} * var(--u))`;
    b.addEventListener('click', fn); return b;
  };
  let hand = null, sayTimer = 0;   // hand: { id, from } while a tape is waiting for a pocket

  /* six pockets */
  const slots = R.pockets.map((box, i) => {
    const s = make('div', 'slot', tray), [px, py] = box, [a, b, c, d] = R.tape;
    const load = place(make('button', 'load', s), [px + a, py + b, px + c, py + d]); load.type = 'button';
    const mini = make('div', 'mini', load); photo(mini, 'shell', null, 'rack-tape', src); const label = mountLabel(mini, src);
    const lamp = place(make('img', 'lamp', s), [px + R.lamp[0] - 40, R.lamp[1] - 40, px + R.lamp[0] + 40, R.lamp[1] + 40]); setPlate(lamp, src('rack-lamp'), ''); lamp.alt = '';
    const at = b => [px + b[0], b[1], px + b[2], b[3]];
    const move = cap(at(R.move), '', () => { const id = view().presets[i]; if (id) pick(id, i); }, s), out = cap(at(R.remove), '', () => { if (view().presets[i]) { drop(); act.file(i, null); say('TAPE MOVED TO THE SHELF'); } }, s);
    load.addEventListener('click', () => {
      const v = view(), id = v.presets[i];
      if (hand) { const h = hand; drop(); if (h.from !== i) { act.file(i, h.id, h.from); say('FILED IN SLOT ' + (i + 1)); } return; }
      if (id) act.load(id); else say('SLOT ' + (i + 1) + ' IS EMPTY · USE “SLOT” ON A SHELF TAPE, OR HOLD FAVORITE ' + (i + 1));
    });
    return { s, load, label, move, out };
  });

  /* shelf */
  const shelf = place(make('div', 'shelf', tray), R.shelf); shelf.setAttribute('role', 'list'); shelf.setAttribute('aria-label', 'More tapes');
  const step = n => () => shelf.scrollBy({ left: n * shelf.clientWidth * .7 });
  const prev = cap(R.prev, 'Scroll the shelf back', step(-1)), next = cap(R.next, 'Scroll the shelf forward', step(1));
  function caseOf(t, v) {
    const c = make('div', 'case' + (t.id === v.deck ? ' in-deck' : '') + (hand?.id === t.id ? ' waiting' : ''), shelf), name = nameOf(t);
    c.tabIndex = 0; c.setAttribute('role', 'listitem'); c.setAttribute('aria-label', name + '. Press Enter to load'); c.title = name + '. Tap to load';
    photo(c, 'box', null, 'rack-case', src);
    const url = thumbOf(t); if (url) { const im = make('img', 'thumb', c); im.src = url; im.alt = ''; im.referrerPolicy = 'no-referrer'; im.onerror = () => im.remove(); }
    make('span', '', make('div', 'name', c)).textContent = name;
    const file = make('button', 'file', c), bin = make('button', 'bin', c); file.type = bin.type = 'button';
    file.textContent = 'SLOT'; file.title = 'Put this tape in slot 1 to 6'; bin.textContent = '✕'; bin.title = 'Delete this tape'; bin.setAttribute('aria-label', 'Delete ' + name); file.setAttribute('aria-label', 'Put ' + name + ' in a slot');
    file.addEventListener('click', e => { e.stopPropagation(); pick(t.id, null); });
    bin.addEventListener('click', e => {
      e.stopPropagation();
      if (!bin.classList.contains('sure')) { bin.classList.add('sure'); bin.textContent = 'DELETE?'; setTimeout(() => { bin.classList.remove('sure'); bin.textContent = '✕'; }, 2600); return; }
      drop(); if (!act.remove(t.id)) say('KEEP AT LEAST ONE TAPE', true);
    });
    c.addEventListener('click', () => { drop(); act.load(t.id); });
    c.addEventListener('keydown', e => { if (e.target === c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); act.load(t.id); } });
  }

  /* link and name windows */
  const url = place(make('input', 'url', tray), inset(R.url)), nm = place(make('input', 'nm', tray), inset(R.name));
  url.type = 'url'; url.placeholder = 'PASTE A LINK'; url.setAttribute('aria-label', 'YouTube video or playlist link'); nm.type = 'text'; nm.maxLength = 40; nm.placeholder = 'TAPE NAME'; nm.setAttribute('aria-label', 'Tape name, optional');
  const note = place(make('div', 'say', tray), inset(R.url)); note.setAttribute('aria-live', 'polite');
  const add = cap(R.add, 'Add this tape', submit), close = cap(R.close, 'Close the rack and the cassette door', () => act.close());
  function inset([a, b, c, d]) { return [a + 18, b + 18, c - 18, d - 18]; }
  function say(text, err) { note.textContent = text; note.classList.toggle('err', !!err); note.classList.add('on'); clearTimeout(sayTimer); sayTimer = hand ? 0 : setTimeout(hush, 4200); }
  function hush() { clearTimeout(sayTimer); note.classList.remove('on'); }
  async function submit() {
    if (add.disabled) return;
    if (!url.value.trim()) { say('PASTE A YOUTUBE VIDEO OR PLAYLIST LINK FIRST', true); return; }
    add.disabled = true; say('READING TAPE…'); let t = null;
    try { t = await act.add(url.value, nm.value.trim()); } finally { add.disabled = false; }
    if (!t) { say('THAT IS NOT A YOUTUBE LINK', true); return; }
    url.value = nm.value = ''; pick(t.id, null); shelf.scrollTo({ left: shelf.scrollWidth });
  }
  for (const f of [url, nm]) { f.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } }); f.addEventListener('focus', () => { if (!hand) hush(); }); }
  url.addEventListener('input', () => { if (hand) drop(); hush(); });

  /* filing a tape: pick it up, then tap a pocket */
  function pick(id, from) { if (hand?.id === id && hand.from === from) return drop(); hand = { id, from }; say('TAP SLOT 1–6 FOR ' + nameOf(view().tapes.find(t => t.id === id)).toUpperCase()); render(); }
  function drop() { if (!hand) return; hand = null; hush(); render(); }
  root.addEventListener('keydown', e => { if (e.key === 'Escape' && !el.inert) { e.stopPropagation(); hand ? drop() : act.close(); } });

  function render() {
    const v = view(); tray.classList.toggle('placing', !!hand);
    slots.forEach((s, i) => {
      const id = v.presets[i], t = id && v.tapes.find(x => x.id === id), n = 'Slot ' + (i + 1);
      s.s.classList.toggle('empty', !t); s.s.classList.toggle('in-deck', !!t && id === v.deck); s.s.classList.toggle('from', hand?.from === i);
      if (t) s.label.set({ name: nameOf(t), url: thumbOf(t) });
      s.load.title = hand ? 'Put the tape in slot ' + (i + 1) : t ? nameOf(t) + '. Tap to load' : n + ' is empty'; s.load.setAttribute('aria-label', n + ': ' + (t ? nameOf(t) : 'empty') + (hand ? '. Put the tape here' : t ? '. Load this tape' : ''));
      s.move.disabled = s.out.disabled = !t; s.move.title = t ? 'Move this tape to another slot' : ''; s.out.title = t ? 'Take this tape out of slot ' + (i + 1) + '. It stays on the shelf' : '';
      s.move.setAttribute('aria-label', n + ': move'); s.out.setAttribute('aria-label', n + ': remove to the shelf');
    });
    const rest = v.tapes.filter(t => !v.presets.includes(t.id)), left = shelf.scrollLeft; shelf.replaceChildren();
    if (rest.length) rest.forEach(t => caseOf(t, v)); else make('div', 'none', shelf).textContent = 'EVERY TAPE IS IN A SLOT';
    shelf.scrollLeft = left;
  }
  const warm = () => { fetchPlates(el); };
  return {
    el, render, warm,
    get open() { return el.classList.contains('open'); },
    set(open) { if (open) warm(); el.classList.toggle('open', open); el.inert = !open; if (open) render(); else { drop(); hush(); if (el.contains(el.getRootNode().activeElement)) el.getRootNode().activeElement.blur(); } },
  };
}
