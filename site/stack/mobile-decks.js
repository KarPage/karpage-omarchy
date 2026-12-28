// Phone hands for the two decks whose own keys are too small on a phone: the TC-M5 tape rack and the SL-M5 top view.
// Both only press the units' own controls, so tapes, records and sounds stay in the units.
const html = document.documentElement;
const phone = () => html.dataset.layout === 'mobile';
const consoleEl = document.querySelector('#console');
const slot = id => window.KPStack.slots[id];
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const key = (text, fn, cls) => { const b = el('button', cls); b.type = 'button'; b.append(el('i'), el('span', '', text)); b.addEventListener('click', fn); return b; };

/* ---------- tapes: takes the remote's key area while the cassette door is open ---------- */
function tapes() {
  const rack = slot('tc-m5').querySelector('.rack'), q = s => rack.querySelector(s);
  const panel = el('section'); panel.id = 'tape-panel'; panel.setAttribute('aria-label', 'Tapes');
  const say = el('p', 'tape-say'); say.setAttribute('aria-live', 'polite');
  const slots = el('div', 'tape-slots'), more = el('div', 'tape-more'), form = el('div', 'tape-form'), foot = el('div', 'tape-foot');
  const link = el('input'); link.type = 'url'; link.placeholder = 'PASTE A YOUTUBE LINK'; link.setAttribute('aria-label', 'YouTube video or playlist link');
  let moving = false, sent = false;
  const add = () => { q('input.url').value = link.value; sent = true; q('[aria-label="Add this tape"]').click(); };
  link.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') add(); });
  form.append(link, key('ADD', add));
  const move = key('MOVE', () => { moving = !moving; paint(); });
  foot.append(move, key('CLOSE DOOR', () => window.KPStack.tape.closeTapes()));
  panel.append(say, slots, more, form, foot);
  consoleEl.insertBefore(panel, document.querySelector('#handset') || document.querySelector('#drawer'));

  const press = b => { moving = false; b.click(); paint(); };
  function paint() {
    const open = rack.classList.contains('open'), placing = q('.tray').classList.contains('placing');
    consoleEl.classList.toggle('tapes-open', open);
    if (!open) { moving = false; return; }
    if (sent && !q('input.url').value) { sent = false; link.value = ''; }
    const note = q('.say');
    say.textContent = note.classList.contains('on') ? note.textContent : moving ? 'TAP THE TAPE TO MOVE' : 'TAP A TAPE TO PLAY IT';
    move.classList.toggle('lit', moving || placing); move.setAttribute('aria-pressed', String(moving || placing));
    slots.replaceChildren(...[...rack.querySelectorAll('.slot')].map((s, i) => {
      const load = s.querySelector('.load'), shift = s.querySelector('.cap'), empty = s.classList.contains('empty');
      const b = key(empty ? 'EMPTY' : load.getAttribute('aria-label').replace(/^Slot \d+: /, '').replace(/\. (Put the tape here|Load this tape)$/, ''), () => press(moving && !placing && !empty ? shift : load));
      b.classList.toggle('lit', s.classList.contains('in-deck')); b.prepend(el('b', '', String(i + 1)));
      return b;
    }));
    more.replaceChildren(...[...rack.querySelectorAll('.case')].map(c => {
      const b = key(c.querySelector('.name').textContent, () => press(moving && !placing ? c.querySelector('.file') : c));
      b.classList.toggle('lit', c.classList.contains('in-deck'));
      return b;
    }));
  }
  let due = 0;
  new MutationObserver(() => { cancelAnimationFrame(due); due = requestAnimationFrame(paint); }).observe(rack, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'aria-label'] });
  paint();
}

/* ---------- top view: full-size keys beside the turntable, and a crate at reading size ---------- */
const TOP_CSS = `
.phone-keys{display:none}
.top-view.on-phone .phone-keys{position:absolute;display:grid;gap:4px;z-index:5;left:8px;right:8px;bottom:calc(12px + env(safe-area-inset-bottom,0px));grid-template-columns:repeat(6,minmax(0,1fr))}
.top-view.on-phone .phone-keys button{appearance:none;grid-column:span 2;display:flex;align-items:center;justify-content:center;height:50px;margin:0;padding:0 2px 2px;border:6px solid transparent;border-image:url(/stack/plate/phone/key-up-day.webp) 24 fill/8px/0 stretch;border-radius:0;background:none;color:#f4f2ec;font:750 13px Archivo,sans-serif;letter-spacing:.07em;text-shadow:0 1px 0 rgba(0,0,0,.75);cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.top-view.on-phone .phone-keys button:nth-child(n+4){grid-column:span 3}
.top-view.on-phone .phone-keys button:is(:active,.is-press){border-image-source:url(/stack/plate/phone/key-down-day.webp);padding:3px 2px 0}
.top-view.on-phone.night .phone-keys button{border-image-source:url(/stack/plate/phone/key-up-night.webp);color:#f6ead6}
.top-view.on-phone.night .phone-keys button:is(:active,.is-press){border-image-source:url(/stack/plate/phone/key-down-night.webp)}
.phone-keys i{display:none}
.top-view.on-phone .crate{width:min(350px,calc(100vw - 48px));transform:scale(var(--full,1))!important}
.top-view.on-phone .crate-list{grid-template-columns:minmax(0,1fr);max-height:calc(50dvh - 60px);overflow:hidden auto;overscroll-behavior:contain;scrollbar-width:none}
.top-view.on-phone .crate-item{padding:7px 10px}
.top-view.on-phone .crate-form input{min-width:0;font-size:16px;height:40px}
.top-view.on-phone :is(.crate-form button,.crate-close){height:40px;padding:0 14px}
@media (orientation:landscape){
  .top-view.on-phone .phone-keys{left:auto;right:calc(6px + env(safe-area-inset-right,0px));top:50%;bottom:auto;transform:translateY(-50%);width:clamp(64px,calc((100vw - 136vh)/2 - 10px),130px);grid-template-columns:1fr}
  .top-view.on-phone .phone-keys button:nth-child(n){grid-column:auto;height:46px;font-size:11px}
  .top-view.on-phone .crate{width:470px}
  .top-view.on-phone .crate-list{grid-template-columns:repeat(2,minmax(0,1fr));max-height:none}
}`;
function topView() {
  const host = slot('sl-m5'), root = host.getRootNode(), dialog = host.querySelector('dialog.top-view') || root.querySelector('dialog.top-view');
  const sheet = new CSSStyleSheet(); sheet.replaceSync(TOP_CSS); // a constructed sheet: the page's CSP refuses injected <style> elements
  root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
  const hit = name => () => (dialog.querySelector('[data-control="' + name + '"]')).click();
  const start = key('START', hit('start')), keys = el('div', 'phone-keys');
  keys.append(start, key('33', hit('rpm33')), key('45', hit('rpm45')), key('CRATE', hit('crate')), key('FRONT VIEW', hit('view-front')));
  dialog.append(keys);
  const paint = () => {
    dialog.classList.toggle('on-phone', phone());
    dialog.classList.toggle('night', html.dataset.light === 'library');
    start.lastChild.textContent = dialog.querySelector('[data-control=start]').getAttribute('aria-pressed') === 'true' ? 'STOP' : 'START';
    const stage = dialog.querySelector('.sl-view'), k = stage.getBoundingClientRect().width / (stage.offsetWidth || 1);
    if (k) dialog.style.setProperty('--full', (1 / k).toFixed(3));
  };
  new MutationObserver(paint).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  new MutationObserver(paint).observe(dialog.querySelector('[data-control=start]'), { attributes: true, attributeFilter: ['aria-pressed'] });
  new ResizeObserver(() => requestAnimationFrame(paint)).observe(dialog);
  // the crate has no room to be read in the front view of a phone: open it in the top view
  root.addEventListener('click', e => {
    if (!phone() || dialog.open || !e.target.closest('[data-control=crate]')) return;
    e.stopPropagation();
    host.querySelector('[data-control=view-top]').click();
    setTimeout(hit('crate'), 60);
  }, true);
}

if (window.KPStack) { tapes(); topView(); }
