// Data-driven KP Radio hardware skins. A skin is a folder: chassis + sliced knobs/switches + skin.json.
// The renderer never branches on skin id; a new unit is a new folder plus a registry row.
import { h, clamp } from '../util.js';

const ROOT = new URL('../../radio-skins/', import.meta.url);
const SOFT = {
  stations: ['Stations', 'STN'], favs: ['Favs', 'FAV'], country: ['Country', 'CTY'], skin: ['Skin', 'SKN'],
  link: ['Link', 'URL'], pins: ['Pins', 'PIN']
};
const MODES = ['TUNE', 'VOL', 'BAND', 'MEM'];
const LABEL = {
  volume: 'Volume', tune: 'Tune', power: 'Power', play: 'Play', stop: 'Stop',
  prev: 'Previous station', next: 'Next station', scan: 'Scan', mode: 'Mode', country: 'Country'
};

export const skinRoot = ROOT;
const SKIN_V = '0747c';
const bust = url => {
  const next = new URL(url, ROOT);
  next.searchParams.set('v', SKIN_V);
  return next.href;
};
export const loadRegistry = () => fetch(bust(new URL('skins.json', ROOT)), { cache: 'no-cache' }).then(r => r.json());
export async function loadSkin(id) {
  const man = await fetch(bust(new URL(id + '/skin.json', ROOT)), { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('skin'); return r.json(); });
  man.base = new URL(id + '/', ROOT);
  return man;
}

const asset = (man, name) => bust(new URL(name, man.base));
const pct = v => ((v <= 1 ? v * 100 : v) + '%');
const place = (el, box) => {
  el.style.left = pct(box.x);
  el.style.top = pct(box.y);
  el.style.width = pct(box.w);
  el.style.height = pct(box.h);
};
const ang = (t) => -135 + clamp(t, 0, 1) * 270;

function knobTurn(spec, state) {
  if (spec.action === 'volume') return state.vol / 100;
  const n = state.n || 1;
  return n > 1 ? state.idx / (n - 1) : 0;
}

export function mountSkin(host, man, radio) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const stage = h('div', { class: 'hw-stage' });
  stage.style.setProperty('--hw-ar', man.aspect[0] + ' / ' + man.aspect[1]);
  stage.style.setProperty('--hw-aw', String(man.aspect[0]));
  stage.style.setProperty('--hw-ah', String(man.aspect[1]));
  const pal = man.palette || {};
  if (pal.lcdInk) stage.style.setProperty('--lcd-ink', pal.lcdInk);
  if (pal.lcdBg) stage.style.setProperty('--lcd-bg', pal.lcdBg);
  if (pal.lcdHi) stage.style.setProperty('--lcd-hi', pal.lcdHi);
  if (pal.lcdLo) stage.style.setProperty('--lcd-lo', pal.lcdLo);
  if (pal.lcdSpill) stage.style.setProperty('--lcd-spill', pal.lcdSpill);
  if (pal.lcdGlass) stage.style.setProperty('--lcd-glass', pal.lcdGlass);
  if (pal.lcdOff) stage.style.setProperty('--lcd-off', pal.lcdOff);
  if (pal.glow) stage.style.setProperty('--hw-glow', pal.glow);
  if (man.tone) stage.style.setProperty('--hw-tone', man.tone);

  const chassis = h('img', { class: 'hw-chassis', src: asset(man, man.chassis), alt: '', decoding: 'async', draggable: 'false' });
  if (man.chassisFallback) chassis.addEventListener('error', () => { chassis.src = asset(man, man.chassisFallback); }, { once: true });

  const screen = h('div', { class: 'hw-screen' });
  place(screen, man.screen);
  if (pal.lcdBg) screen.style.setProperty('--lcd-bg', pal.lcdBg);
  if (pal.lcdInk) screen.style.setProperty('--lcd-ink', pal.lcdInk);

  const stnBtn = h('button', { class: 'hw-stn', type: 'button' }, '—');
  const subEl = h('div', { class: 'hw-lcd-sub' }, '—');
  const stEl = h('span', { class: 'hw-live' }, h('i', { 'aria-hidden': 'true' }), h('span', null, 'OFF'));
  const rateEl = h('span', { class: 'hw-rate' }, '');
  const bars = h('div', { class: 'hw-bars', 'aria-hidden': 'true' }, ...Array.from({ length: 12 }, () => h('i')));
  const soft = h('div', { class: 'hw-soft' });
  const softBtns = {};
  for (const id of man.softkeys || ['stations', 'favs', 'country', 'skin']) {
    const lab = SOFT[id] || [id, id];
    const b = h('button', { class: 'hw-softk', type: 'button', 'data-soft': id, 'aria-label': lab[0] },
      h('span', { class: 'sk-f' }, lab[0]), h('span', { class: 'sk-s' }, lab[1]));
    softBtns[id] = b;
    soft.append(b);
  }
  const linkIn = h('input', { class: 'hw-link', type: 'text', maxlength: 240, spellcheck: 'false', autocomplete: 'off', placeholder: 'PASTE LINK', 'aria-label': 'Paste a YouTube or stream link', hidden: true });
  const lcd = h('div', { class: 'hw-lcd' }, stnBtn, subEl, h('div', { class: 'hw-lcd-row' }, stEl, rateEl), bars, linkIn, soft);

  const q = h('input', { type: 'search', maxlength: 40, spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Filter' });
  const listEl = h('ul', { role: 'listbox' });
  const pickTitle = h('span', null, '');
  const pickX = h('button', { class: 'hw-pick-x', type: 'button', 'aria-label': 'Close' }, '×');
  const pick = h('div', { class: 'hw-pick', hidden: true, role: 'dialog' },
    h('div', { class: 'hw-pick-h' }, pickTitle, h('span', { class: 'sp' }), pickX), q, listEl);
  screen.append(lcd, pick);

  const nodes = {};
  const mkKnob = (id, spec) => {
    const el = h('div', { class: 'hw-knob', role: 'slider', tabindex: '0', 'data-ctrl': id, 'data-action': spec.action, 'aria-label': LABEL[spec.action] || id });
    place(el, spec);
    const img = h('img', { src: asset(man, spec.sprite), alt: '', draggable: 'false', decoding: 'async' });
    const fx = h('div', { class: 'hw-knob-fx', 'aria-hidden': 'true' }, h('i', { class: 'hw-arc' }), h('i', { class: 'hw-notch' }));
    if (pal.tickRing) {
      const n = spec.ticks || (spec.action === 'volume' ? 25 : 17);
      const half = 0.9;
      const r1 = (spec.tickInner || 0.55) / half * 50;
      const r2 = (spec.tickOuter || 0.66) / half * 50;
      const ring = h('svg:svg', { class: 'hw-ticks', viewBox: '0 0 100 100', 'aria-hidden': 'true' });
      for (let i = 0; i < n; i++) {
        const a = (-135 + 270 * i / Math.max(1, n - 1)) * Math.PI / 180;
        const c = Math.sin(a), s = Math.cos(a);
        ring.append(h('svg:line', {
          x1: (50 + c * r1).toFixed(2), y1: (50 - s * r1).toFixed(2),
          x2: (50 + c * r2).toFixed(2), y2: (50 - s * r2).toFixed(2)
        }));
      }
      el.append(ring);
      el._ticks = ring;
    }
    el.append(img, fx);
    el._img = img;
    el._spec = spec;
    nodes[id] = el;
    stage.append(el);
    return el;
  };
  const mkBtn = (id, spec) => {
    const sw = spec.type === 'switch';
    const el = h('button', { class: sw ? 'hw-sw' : 'hw-btn', type: 'button', 'data-ctrl': id, 'data-action': spec.action, 'data-lit': spec.lit || '', 'data-glow': sw ? '' : (spec.glow || (spec.action === 'play' ? 'cap' : 'seam')), 'aria-label': spec.mem != null ? 'Memory ' + (spec.mem + 1) : (LABEL[spec.action] || id) });
    if (spec.mem != null) el.dataset.mem = String(spec.mem);
    place(el, spec);
    if (spec.sprite) {
      const img = h('img', { src: asset(man, spec.sprite), alt: '', draggable: 'false', decoding: 'async' });
      el.append(img);
      el._img = img;
    }
    el._spec = spec;
    nodes[id] = el;
    stage.append(el);
    return el;
  };

  stage.append(chassis, screen);
  let lamp = null;
  if (man.lamp) {
    lamp = h('i', { class: 'hw-lamp', 'aria-hidden': 'true' });
    place(lamp, man.lamp);
    stage.append(lamp);
  }
  for (const [id, spec] of Object.entries(man.controls || {})) {
    if (spec.type === 'knob') mkKnob(id, spec);
    else mkBtn(id, spec);
  }
  const root = h('div', { class: 'hw', 'data-off': '0', 'data-ticks': pal.tickRing ? '1' : '0' }, stage);
  root.style.setProperty('--hw-ar', man.aspect[0] + ' / ' + man.aspect[1]);
  if (man.tone) {
    root.style.setProperty('--hw-tone', man.tone);
    document.documentElement.style.setProperty('--hw-tone', man.tone);
  }
  host.append(root);

  let pickKind = '';
  let hits = [];
  let act = 0;
  const closePick = () => { pick.hidden = true; pickKind = ''; };
  const renderPick = () => {
    const t = q.value.trim().toLowerCase();
    if (pickKind === 'country') {
      hits = radio.countries().filter(c => !t || c.name.toLowerCase().includes(t) || c.cc.toLowerCase() === t);
      listEl.replaceChildren(...hits.map((c, i) => h('li', { role: 'option', 'data-cc': c.cc, 'aria-selected': String(i === act), class: c.cc === radio.state().cc ? 'cur' : '' }, c.cc + '  ' + c.name)));
    } else if (pickKind === 'favs') {
      hits = radio.presets().map((p, i) => ({ p, i })).filter(x => !t || (x.p?.name || '').toLowerCase().includes(t) || ('m' + (x.i + 1)).includes(t));
      listEl.replaceChildren(...hits.map((x, k) => h('li', { role: 'option', 'data-mem': String(x.i), 'aria-selected': String(k === act), class: x.p?.cur ? 'cur' : '' }, 'M' + (x.i + 1) + '  ' + (x.p?.name || 'EMPTY'))));
    } else if (pickKind === 'skin') {
      hits = radio.skins().filter(s => !t || s.name.toLowerCase().includes(t));
      listEl.replaceChildren(...hits.map((s, i) => h('li', { role: 'option', 'data-skin': s.id, 'aria-selected': String(i === act), class: s.id === radio.state().skin ? 'cur' : '' }, s.name)));
    } else {
      hits = radio.stations().map((s, i) => ({ s, i })).filter(x => !t || x.s.name.toLowerCase().includes(t));
      listEl.replaceChildren(...(hits.length ? hits.map((x, k) => h('li', { role: 'option', 'data-i': String(x.i), 'aria-selected': String(k === act), class: x.i === radio.state().idx ? 'cur' : '' }, String(x.i + 1).padStart(2, '0') + '  ' + x.s.name)) : [h('li', { 'aria-disabled': 'true' }, 'NO MATCH')]));
    }
    act = clamp(act, 0, Math.max(0, hits.length - 1));
    listEl.children[act]?.scrollIntoView({ block: 'nearest' });
  };
  const openPick = kind => {
    if (kind === 'station') kind = 'stations';
    if (!radio.state().powered && kind !== 'skin') return;
    pickKind = kind; pick.hidden = false; q.value = ''; act = 0;
    pickTitle.textContent = kind === 'country' ? 'Country' : kind === 'favs' ? 'Favs' : kind === 'skin' ? 'Skin' : 'Stations';
    q.placeholder = 'SEARCH ' + pickTitle.textContent.toUpperCase();
    q.hidden = kind === 'favs' || kind === 'skin';
    renderPick();
    if (document.documentElement.dataset.layout !== 'mobile' && !q.hidden) q.focus();
  };
  const chooseHit = () => {
    const hit = hits[act]; if (!hit) return;
    if (pickKind === 'country') radio.setCountry(hit.cc);
    else if (pickKind === 'favs') radio.preset(hit.i);
    else if (pickKind === 'skin') radio.setSkin(hit.id);
    else radio.tuneTo(hit.i);
    closePick();
  };
  const togglePick = kind => pick.hidden || pickKind !== kind ? openPick(kind) : closePick();
  const submitLink = () => { const v = linkIn.value.trim(); if (v) radio.loadLink(v); };
  linkIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submitLink(); } });
  const openStations = () => radio.state().src === 'raptor' ? togglePick('favs') : togglePick('stations');
  stnBtn.addEventListener('click', openStations);
  softBtns.stations?.addEventListener('click', openStations);
  softBtns.favs?.addEventListener('click', () => togglePick('favs'));
  softBtns.country?.addEventListener('click', () => { if (radio.state().src === 'raptor') { linkIn.hidden = false; linkIn.focus(); } else togglePick('country'); });
  const takeDrop = e => {
    const raw = e.dataTransfer?.getData('text/uri-list') || e.dataTransfer?.getData('text') || '';
    if (!raw.trim()) return;
    e.preventDefault();
    radio.toggleSrc?.('raptor');
    radio.loadLink(raw.trim().split(/\s+/)[0]);
  };
  root.addEventListener('dragover', e => { e.preventDefault(); });
  root.addEventListener('drop', takeDrop);
  softBtns.skin?.addEventListener('click', () => togglePick('skin'));
  pickX.addEventListener('click', closePick);
  q.addEventListener('input', () => { act = 0; renderPick(); });
  q.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); closePick(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); act = clamp(act + 1, 0, hits.length - 1); renderPick(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); act = clamp(act - 1, 0, hits.length - 1); renderPick(); }
    else if (e.key === 'Enter') { e.preventDefault(); chooseHit(); }
  });
  listEl.addEventListener('click', e => {
    const li = e.target.closest('li'); if (!li) return;
    if (li.dataset.cc) { radio.setCountry(li.dataset.cc); closePick(); }
    else if (li.dataset.mem != null) { radio.preset(+li.dataset.mem); closePick(); }
    else if (li.dataset.skin) { radio.setSkin(li.dataset.skin); closePick(); }
    else if (li.dataset.i != null) { radio.tuneTo(+li.dataset.i); closePick(); }
  });

  const bindKnob = el => {
    const action = el._spec.action;
    el.setAttribute('aria-label', action === 'volume' ? 'Volume' : 'Tune');
    el.setAttribute('aria-valuemin', '0');
    el.setAttribute('aria-valuemax', '100');
    const step = d => {
      const s = radio.state();
      if (!s.powered) return;
      if (action === 'volume') radio.setVol(s.vol + d * 4);
      else radio.step(d);
    };
    let drag = null;
    const polar = (e, box) => Math.atan2(e.clientY - (box.top + box.height / 2), e.clientX - (box.left + box.width / 2));
    el.addEventListener('pointerdown', e => {
      if (!radio.state().powered) return;
      const box = el.getBoundingClientRect();
      drag = { id: e.pointerId, a0: polar(e, box), y0: e.clientY, last: 0, moved: false, box, mode: '' };
      try { el.setPointerCapture(e.pointerId); } catch {}
    });
    el.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const dy = drag.y0 - e.clientY;
      const a = polar(e, drag.box);
      let da = (a - drag.a0) * 180 / Math.PI;
      if (da > 180) da -= 360; if (da < -180) da += 360;
      if (!drag.mode && (Math.abs(dy) > 6 || Math.abs(da) > 8)) drag.mode = Math.abs(dy) >= Math.abs(da) ? 'v' : 'c';
      const raw = drag.mode === 'v' ? dy / 7 : da / (action === 'volume' ? 8 : 14);
      const n = Math.trunc(raw - drag.last);
      if (!n) return;
      drag.moved = true; drag.last += n;
      step(n);
    });
    const end = e => {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      const tapped = !drag.moved;
      drag = null;
      if (tapped && action === 'tune') step(e?.shiftKey ? -1 : 1);
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', () => { drag = null; });
    el.addEventListener('wheel', e => { e.preventDefault(); if (!e.deltaY) return; step(e.deltaY > 0 ? -1 : 1); }, { passive: false });
    el.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); step(1); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); step(-1); }
      else if ((e.key === 'Enter' || e.key === ' ') && action === 'tune') { e.preventDefault(); step(1); }
    });
  };
  for (const el of Object.values(nodes)) if (el.classList.contains('hw-knob')) bindKnob(el);

  const pulse = el => {
    el.classList.add('pulse');
    clearTimeout(el._pulse);
    el._pulse = setTimeout(() => el.classList.remove('pulse'), 180);
  };
  const bindBtn = (el, fn) => {
    const down = () => el.classList.add('down');
    const up = () => el.classList.remove('down');
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointerleave', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('click', fn);
  };
  for (const el of Object.values(nodes)) {
    if (!el.classList.contains('hw-btn') && !el.classList.contains('hw-sw')) continue;
    const action = el._spec.action;
    if (action === 'power') bindBtn(el, () => radio.setPower(!radio.state().powered));
    else if (action === 'play') bindBtn(el, () => { if (radio.state().powered) radio.play(); });
    else if (action === 'stop') bindBtn(el, () => { if (radio.state().powered) radio.stop(); });
    else if (action === 'prev') bindBtn(el, () => { if (!radio.state().powered) return; pulse(el); radio.prev(); });
    else if (action === 'next') bindBtn(el, () => { if (!radio.state().powered) return; pulse(el); radio.next(); });
    else if (action === 'scan') bindBtn(el, () => { if (radio.state().powered) radio.scan(); });
    else if (action === 'mode') bindBtn(el, () => { if (radio.state().powered) radio.toggleSrc(); });
    else if (action === 'country') bindBtn(el, () => { if (!radio.state().powered) return; if (radio.state().src === 'raptor') { linkIn.hidden = false; linkIn.focus(); } else togglePick('country'); });
    else if (action === 'mem') {
      let hold = 0, held = false;
      el.addEventListener('pointerdown', () => { held = false; clearTimeout(hold); hold = setTimeout(() => { held = true; radio.storePreset(+el.dataset.mem); }, 650); });
      for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(ev, () => clearTimeout(hold));
      bindBtn(el, () => { if (held) { held = false; return; } if (radio.state().powered) radio.preset(+el.dataset.mem); });
    }
  }

  let meterT = 0;
  const paintBars = state => {
    const live = state.powered && (state.status === 'live' || state.status === 'buffering');
    const sig = !state.powered ? 0 : live ? 0.78 : state.status === 'paused' ? 0.16 : 0.08;
    const n = Math.round(sig * bars.children.length);
    [...bars.children].forEach((b, i) => {
      const wobble = live && !reduce.matches ? 0.55 + 0.45 * Math.abs(Math.sin((performance.now() / 180) + i)) : 1;
      b.classList.toggle('on', i < n);
      b.style.height = (22 + i * 6 * wobble) + '%';
    });
  };
  const runMeter = state => {
    const live = state.powered && (state.status === 'live' || state.status === 'buffering');
    if (!live || reduce.matches) { if (meterT) { clearInterval(meterT); meterT = 0; } paintBars(state); return; }
    if (!meterT) meterT = setInterval(() => paintBars(radio.state()), 140);
  };

  const litOn = (el, state) => {
    const lit = el.dataset.lit;
    const playing = state.status === 'live' || state.status === 'buffering';
    if (lit === 'play') return state.powered && playing;
    if (lit === 'stop') return state.powered && !playing;
    if (lit === 'scan') return !!state.scan;
    if (lit === 'mode') return state.src === 'raptor';
    if (lit === 'country') return pickKind === 'country' && !pick.hidden;
    if (lit === 'mem') return !!state.presets?.[+el.dataset.mem]?.cur;
    return false;
  };

  const sync = () => {
    const s = radio.state();
    root.dataset.off = s.powered ? '0' : '1';
    const raptor = s.src === 'raptor';
    root.dataset.src = raptor ? 'raptor' : 'radio';
    linkIn.hidden = !raptor || !s.powered;
    stnBtn.textContent = s.station || (s.powered ? (raptor ? 'DROP A LINK' : 'NO STATION') : 'POWER OFF');
    subEl.textContent = raptor ? 'LINK / YT  ·  OMARAPTOR' : ((s.country || s.cc || '—') + (s.genre ? '  ·  ' + s.genre : '')).toUpperCase();
    if (softBtns.stations) {
      const lab = raptor ? SOFT.pins : SOFT.stations;
      softBtns.stations.querySelector('.sk-f').textContent = lab[0];
      softBtns.stations.querySelector('.sk-s').textContent = lab[1];
      softBtns.stations.setAttribute('aria-label', lab[0]);
    }
    if (softBtns.country) {
      const lab = raptor ? SOFT.link : SOFT.country;
      softBtns.country.querySelector('.sk-f').textContent = lab[0];
      softBtns.country.querySelector('.sk-s').textContent = lab[1];
      softBtns.country.setAttribute('aria-label', lab[0]);
    }
    const lab = !s.powered ? 'OFF' : s.scan ? 'SCAN' : s.status === 'live' ? 'LIVE' : s.status === 'paused' ? 'PAUSED' : s.status === 'buffering' ? 'TUNING' : s.status === 'error' ? 'NO SIG' : 'STBY';
    stEl.lastChild.textContent = lab;
    rateEl.textContent = [s.kbps ? s.kbps + ' KBPS' : '', s.codec || '', 'VOL ' + s.vol + '%'].filter(Boolean).join('  ·  ');
    for (const el of Object.values(nodes)) {
      if (el.classList.contains('hw-knob')) {
        const t = knobTurn(el._spec, s);
        el.style.setProperty('--hw-a', ang(t).toFixed(2) + 'deg');
        el.style.setProperty('--hw-t', t.toFixed(3));
        if (el._ticks) {
          const n = el._ticks.children.length;
          const lit = s.powered ? Math.round(t * (n - 1)) : -1;
          [...el._ticks.children].forEach((tick, i) => tick.classList.toggle('on', i <= lit));
        }
        el.setAttribute('aria-valuenow', String(el._spec.action === 'volume' ? s.vol : s.idx + 1));
        el.setAttribute('aria-valuetext', el._spec.action === 'volume' ? s.vol + '%' : (s.station || ''));
      } else if (el.classList.contains('hw-sw')) {
        const spec = el._spec;
        if (el._img) el._img.src = asset(man, s.powered ? spec.sprite : (spec.spriteOff || spec.sprite));
        el.classList.toggle('on', !!s.powered);
        el.setAttribute('aria-pressed', String(!!s.powered));
        el.setAttribute('aria-label', s.powered ? 'Power on. Switch off' : 'Power off. Switch on');
      } else if (el.classList.contains('hw-btn')) {
        const on = litOn(el, s);
        el.classList.toggle('on', on);
        el.setAttribute('aria-pressed', String(on));
      }
    }
    if (lamp) lamp.classList.toggle('on', !!s.powered);
    for (const [id, b] of Object.entries(softBtns)) b.classList.toggle('on', pickKind === id && !pick.hidden);
    paintBars(s); runMeter(s);
    if (!s.powered) closePick();
    else if (!pick.hidden) renderPick();
  };

  const onKey = e => {
    if (pick.hidden || e.key !== 'Escape') return;
    e.preventDefault(); closePick();
  };
  addEventListener('keydown', onKey);
  reduce.addEventListener?.('change', sync);
  const ro = new ResizeObserver(() => sync());
  ro.observe(screen);
  sync();

  return {
    el: root,
    sync,
    openPick,
    closePick,
    unmount() {
      if (meterT) clearInterval(meterT);
      ro.disconnect();
      removeEventListener('keydown', onKey);
      reduce.removeEventListener?.('change', sync);
      document.documentElement.style.removeProperty('--hw-tone');
      root.remove();
    }
  };
}

export { MODES };
