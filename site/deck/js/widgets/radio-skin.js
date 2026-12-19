// Data-driven World Radio hardware skins. A skin is a folder: chassis.webp + sliced controls + skin.json.
// The renderer never branches on skin id; new hardware is a new folder plus a registry row.
import { h, clamp } from '../util.js';

const ROOT = new URL('../../radio-skins/', import.meta.url);
const MODES = ['TUNE', 'VOL', 'BAND', 'MEM'];

export const skinRoot = ROOT;
export const loadRegistry = () => fetch(new URL('skins.json', ROOT), { cache: 'force-cache' }).then(r => r.json());
export async function loadSkin(id) {
  const man = await fetch(new URL(id + '/skin.json', ROOT), { cache: 'force-cache' }).then(r => { if (!r.ok) throw new Error('skin'); return r.json(); });
  man.base = new URL(id + '/', ROOT);
  return man;
}

const asset = (man, name) => new URL(name, man.base).href;
const place = (el, box) => {
  el.style.left = box.x + '%';
  el.style.top = box.y + '%';
  el.style.width = box.w + '%';
  el.style.height = box.h + '%';
};

function knobAngle(state) {
  if (state.knobMode === 'VOL') return -135 + state.vol * 2.7;
  if (state.knobMode === 'BAND') return -135 + (state.band / Math.max(1, state.bands - 1)) * 270;
  if (state.knobMode === 'MEM') return -120 + state.memSel * 48;
  const n = state.n || 1;
  return n > 1 ? -135 + 270 * state.idx / (n - 1) : 0;
}

export function mountSkin(host, man, radio) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const stage = h('div', { class: 'hw-stage' });
  stage.style.setProperty('--hw-ar', man.aspect[0] + ' / ' + man.aspect[1]);
  const pal = man.palette || {};
  if (pal.lcdInk) stage.style.setProperty('--lcd-ink', pal.lcdInk);
  if (pal.lcdBg) stage.style.setProperty('--lcd-bg', pal.lcdBg);
  if (pal.lcdOff) stage.style.setProperty('--lcd-off', pal.lcdOff);

  const chassis = h('img', { class: 'hw-chassis', src: asset(man, man.chassis), alt: '', decoding: 'async', draggable: 'false' });
  const screen = h('div', { class: 'hw-screen' });
  place(screen, man.screen);
  if (man.screen.insetTop != null) screen.style.setProperty('--lcd-top', man.screen.insetTop + 'cqh');

  const ctyBtn = h('button', { class: 'hw-cty', type: 'button', 'aria-haspopup': 'dialog' });
  const ctyName = h('b', { class: 'hw-lcd-k' });
  const clockEl = h('span', { class: 'hw-lcd-clock' }, '--:--:--');
  ctyBtn.append(ctyName);
  const stnBtn = h('button', { class: 'hw-stn', type: 'button', 'aria-haspopup': 'dialog' }, '—');
  const chEl = h('span', null, 'CH --/--');
  const stEl = h('span', { class: 'hw-live' }, h('i', { 'aria-hidden': 'true' }), h('span', null, 'OFF'));
  const bars = h('div', { class: 'hw-bars', 'aria-hidden': 'true' }, ...Array.from({ length: 10 }, () => h('i')));
  const metaL = h('span', null, 'VOL --');
  const metaR = h('span', null, 'TUNE');
  const lcd = h('div', { class: 'hw-lcd' },
    h('div', { class: 'hw-lcd-top' }, ctyBtn, clockEl),
    stnBtn,
    h('div', { class: 'hw-lcd-row' }, chEl, stEl),
    bars,
    h('div', { class: 'hw-lcd-meta' }, metaL, metaR));

  const q = h('input', { type: 'search', maxlength: 40, spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Filter' });
  const listEl = h('ul', { role: 'listbox' });
  const pickTitle = h('span', null, '');
  const pickX = h('button', { class: 'hw-pick-x', type: 'button', 'aria-label': 'Close' }, '×');
  const pick = h('div', { class: 'hw-pick', hidden: true, role: 'dialog' },
    h('div', { class: 'hw-pick-h' }, pickTitle, h('span', { class: 'sp' }), pickX), q, listEl);
  screen.append(lcd, pick);

  const nodes = { channel_knob: null, power_switch: null, scan_btn: null, ptt_btn: null, mode_btn: null };
  const mkCtrl = (id, spec) => {
    const type = spec.type;
    const tag = type === 'knob' ? 'div' : 'button';
    const el = h(tag, {
      class: type === 'knob' ? 'hw-knob' : type === 'switch' ? 'hw-sw' : 'hw-btn',
      ...(tag === 'button' ? { type: 'button' } : { role: 'slider', tabindex: '0' }),
      'data-ctrl': id,
      'data-action': spec.action || id
    });
    place(el, spec);
    const img = h('img', { src: asset(man, spec.sprite), alt: '', draggable: 'false', decoding: 'async' });
    el.append(img);
    el._img = img;
    el._spec = spec;
    nodes[id] = el;
    stage.append(el);
    return el;
  };

  stage.append(chassis, screen);
  for (const [id, spec] of Object.entries(man.controls || {})) mkCtrl(id, spec);
  const root = h('div', { class: 'hw', 'data-off': '0' }, stage);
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
    } else {
      hits = radio.stations().map((s, i) => ({ s, i })).filter(x => !t || x.s.name.toLowerCase().includes(t));
      listEl.replaceChildren(...(hits.length ? hits.map((x, k) => h('li', { role: 'option', 'data-i': String(x.i), 'aria-selected': String(k === act), class: x.i === radio.state().idx ? 'cur' : '' }, String(x.i + 1).padStart(2, '0') + '  ' + x.s.name)) : [h('li', { 'aria-disabled': 'true' }, 'NO MATCH')]));
    }
    act = clamp(act, 0, Math.max(0, hits.length - 1));
    listEl.children[act]?.scrollIntoView({ block: 'nearest' });
  };
  const openPick = kind => {
    if (!radio.state().powered) return;
    pickKind = kind; pick.hidden = false; q.value = ''; act = 0;
    pickTitle.textContent = kind === 'country' ? 'Country' : 'Station';
    q.placeholder = kind === 'country' ? 'SEARCH COUNTRY' : 'SEARCH STATION';
    renderPick();
    if (document.documentElement.dataset.layout !== 'mobile') q.focus();
  };
  const chooseHit = () => {
    const hit = hits[act]; if (!hit) return;
    if (pickKind === 'country') radio.setCountry(hit.cc);
    else radio.tuneTo(hit.i);
    closePick();
  };
  ctyBtn.addEventListener('click', () => pick.hidden || pickKind !== 'country' ? openPick('country') : closePick());
  stnBtn.addEventListener('click', () => pick.hidden || pickKind !== 'station' ? openPick('station') : closePick());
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
    else if (li.dataset.i != null) { radio.tuneTo(+li.dataset.i); closePick(); }
  });

  const knob = nodes.channel_knob;
  const applyKnob = state => { if (knob) knob.style.setProperty('--hw-a', knobAngle(state).toFixed(2) + 'deg'); };
  const stepFromKnob = d => {
    const s = radio.state();
    if (!s.powered) return;
    if (s.knobMode === 'VOL') radio.setVol(s.vol + d * 4);
    else if (s.knobMode === 'BAND') radio.cycleBand(d);
    else if (s.knobMode === 'MEM') radio.cycleMem(d);
    else radio.step(d);
  };

  if (knob) {
    knob.setAttribute('aria-label', 'Channel select');
    knob.setAttribute('aria-valuemin', '0');
    knob.setAttribute('aria-valuemax', '100');
    let drag = null;
    const ang = (e, box) => Math.atan2(e.clientY - (box.top + box.height / 2), e.clientX - (box.left + box.width / 2));
    knob.addEventListener('pointerdown', e => {
      if (!radio.state().powered) return;
      const box = knob.getBoundingClientRect();
      drag = { id: e.pointerId, a0: ang(e, box), last: 0, moved: false, box };
      try { knob.setPointerCapture(e.pointerId); } catch {}
    });
    knob.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const a = ang(e, drag.box);
      let d = (a - drag.a0) * 180 / Math.PI;
      if (d > 180) d -= 360; if (d < -180) d += 360;
      const step = radio.state().knobMode === 'VOL' ? 8 : 14;
      const n = Math.trunc((d - drag.last) / step);
      if (!n) return;
      drag.moved = true; drag.last += n * step;
      stepFromKnob(n);
    });
    const end = e => {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      const tapped = !drag.moved;
      drag = null;
      if (tapped) {
        const s = radio.state();
        if (s.knobMode === 'MEM') radio.recallMem();
        else stepFromKnob(e?.shiftKey ? -1 : 1);
      }
    };
    knob.addEventListener('pointerup', end);
    knob.addEventListener('pointercancel', () => { drag = null; });
    knob.addEventListener('wheel', e => { e.preventDefault(); if (!e.deltaY) return; stepFromKnob(e.deltaY > 0 ? -1 : 1); }, { passive: false });
    knob.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); stepFromKnob(1); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); stepFromKnob(-1); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); radio.state().knobMode === 'MEM' ? radio.recallMem() : stepFromKnob(1); }
    });
  }

  const bindBtn = (el, fn) => {
    if (!el) return;
    const down = () => el.classList.add('down');
    const up = () => el.classList.remove('down');
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointerleave', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('click', fn);
  };
  bindBtn(nodes.power_switch, () => radio.setPower(!radio.state().powered));
  bindBtn(nodes.scan_btn, () => { if (radio.state().powered) radio.scan(); });
  bindBtn(nodes.ptt_btn, () => { if (radio.state().powered) radio.playPause(); });
  bindBtn(nodes.mode_btn, () => { if (radio.state().powered) radio.cycleMode(); });

  let meterT = 0;
  const paintBars = state => {
    const live = state.powered && (state.status === 'live' || state.status === 'buffering');
    const sig = !state.powered ? 0 : state.status === 'live' ? 0.72 : state.status === 'buffering' ? 0.35 : state.status === 'paused' ? 0.12 : 0;
    const vu = !live ? 0 : clamp((state.level ?? sig) * (0.35 + 0.65 * state.vol / 100), 0, 1);
    const n = Math.round(((sig + vu) / 2) * bars.children.length);
    [...bars.children].forEach((b, i) => {
      b.classList.toggle('on', i < n);
      b.style.height = (28 + i * 8) + '%';
    });
  };
  const runMeter = state => {
    const live = state.powered && (state.status === 'live' || state.status === 'buffering');
    if (!live || reduce.matches) { if (meterT) { clearInterval(meterT); meterT = 0; } paintBars(state); return; }
    if (!meterT) meterT = setInterval(() => {
      const s = radio.state();
      s.level = 0.45 + 0.35 * Math.abs(Math.sin(performance.now() / 180)) + 0.12 * Math.abs(Math.sin(performance.now() / 67));
      paintBars(s);
    }, 140);
  };

  const sync = () => {
    const s = radio.state();
    root.dataset.off = s.powered ? '0' : '1';
    const compact = screen.clientWidth > 0 && screen.clientWidth < 168;
    ctyName.textContent = compact ? (s.cc || '—') : (s.country || s.cc || '—').toUpperCase();
    clockEl.textContent = compact && s.clock ? s.clock.slice(0, 5) : (s.clock || '--:--:--');
    stnBtn.textContent = s.station || (s.powered ? 'NO STATION' : 'POWER OFF');
    chEl.textContent = 'CH ' + (s.n ? String(s.idx + 1).padStart(2, '0') : '--') + '/' + (s.n ? String(s.n).padStart(2, '0') : '--');
    const lab = !s.powered ? 'OFF' : s.scan ? 'SCAN' : s.status === 'live' ? 'LIVE' : s.status === 'paused' ? 'PAUSED' : s.status === 'buffering' ? 'TUNING' : s.status === 'error' ? 'NO SIG' : 'STBY';
    stEl.lastChild.textContent = lab;
    metaL.textContent = 'VOL ' + s.vol + '%  ·  ' + (s.bandName || 'ALL');
    metaR.textContent = s.knobMode + (s.knobMode === 'MEM' ? ' ' + (s.memSel + 1) : '') + (s.memLabel ? '  ' + s.memLabel : '');
    applyKnob(s);
    if (nodes.power_switch) {
      const spec = nodes.power_switch._spec;
      nodes.power_switch._img.src = asset(man, s.powered ? spec.sprite : (spec.spriteOff || spec.sprite));
      nodes.power_switch.setAttribute('aria-pressed', String(s.powered));
      nodes.power_switch.setAttribute('aria-label', s.powered ? 'Power on. Switch off' : 'Power off. Switch on');
    }
    if (nodes.scan_btn) nodes.scan_btn.setAttribute('aria-pressed', String(!!s.scan));
    if (nodes.ptt_btn) {
      nodes.ptt_btn.setAttribute('aria-pressed', String(s.status === 'live' || s.status === 'buffering'));
      nodes.ptt_btn.setAttribute('aria-label', s.status === 'live' || s.status === 'buffering' ? 'Pause' : 'Play');
    }
    if (nodes.mode_btn) nodes.mode_btn.setAttribute('aria-label', 'Mode ' + s.knobMode + '. Cycle tune, volume, band, memory');
    if (knob) {
      knob.setAttribute('aria-valuenow', String(s.knobMode === 'VOL' ? s.vol : s.idx + 1));
      knob.setAttribute('aria-valuetext', s.knobMode + ' ' + (s.knobMode === 'VOL' ? s.vol + '%' : s.station || ''));
    }
    paintBars(s); runMeter(s);
    if (!s.powered) closePick();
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
      root.remove();
    }
  };
}

export { MODES };
