// KarPage Stack: coordinated source switching, friendly guidance notices, and keyboard shortcuts.

const SOURCES = {
  tv:    { id: 'vt-m5', code: 'VT-M5', name: 'TV',        key: '1' },
  radio: { id: 'st-m5', code: 'ST-M5', name: 'Radio',     key: '2' },
  tape:  { id: 'tc-m5', code: 'TC-M5', name: 'Cassette',  key: '3' },
  aux:   { id: 'sl-m5', code: 'SL-M5', name: 'Record Player', key: '4' },
};

const UNIT_META = {
  'sl-m5': { code: 'SL-M5', name: 'Record Player', role: 'source', source: 'aux',   key: '4' },
  'tc-m5': { code: 'TC-M5', name: 'Cassette',  role: 'source', source: 'tape',  key: '3' },
  'ta-m5': { code: 'TA-M5', name: 'Amp',       role: 'proc' },
  'ge-m5': { code: 'GE-M5', name: 'Equalizer', role: 'proc' },
  'st-m5': { code: 'ST-M5', name: 'Radio',     role: 'source', source: 'radio', key: '2' },
  'vt-m5': { code: 'VT-M5', name: 'TV',        role: 'source', source: 'tv',    key: '1' },
};

const SHORTCUTS = [
  { key: '1–4', label: 'Switch source', desc: '1 TV · 2 Radio · 3 Cassette · 4 Record Player' },
  { key: 'S',   label: 'Standby / Resume', desc: 'Pause active source or mute TV' },
  { key: 'M',   label: 'Mute / Unmute', desc: 'Toggle Amp mute (or TV mute)' },
  { key: 'O',   label: 'Power On / Off', desc: 'Toggle power on the unit in view' },
  { key: 'U',   label: 'Undo switch', desc: 'Return to the previous source' },
  { key: 'N',   label: 'Stack menu', desc: 'Expand or collapse the left rail' },
];

const K = () => window.KPStack;
const $ = s => document.querySelector(s);

function isUnitOnStack(id) {
  const kp = K();
  if (Array.isArray(kp?.activeOrder)) return kp.activeOrder.includes(id);
  return id === 'vt-m5' || !!kp?.activeUpperOrder?.includes(id);
}

function isTvPowerOn() {
  return !!$('#face.on');
}

function isTvMuted() {
  return $('.lever[aria-label="MUTING"]')?.getAttribute('aria-valuetext') === 'mute';
}

function isTvPlaying() {
  return !!$('#run.playing');
}

function setTvPower(on) {
  const l = $('.lever[aria-label="POWER"]');
  if (!l) return;
  const cur = l.getAttribute('aria-valuetext') === 'ON';
  if (cur === !!on) return;
  // POWER stops are ['ON', 'OFF']: ArrowUp -> ON, ArrowDown -> OFF
  l.onkeydown({ key: on ? 'ArrowUp' : 'ArrowDown', preventDefault() {} });
}

function setTvMute(on) {
  if (typeof K()?.tvMute === 'function') {
    K().tvMute(!!on);
    return;
  }
  const l = $('.lever[aria-label="MUTING"]');
  if (!l) return;
  const cur = l.getAttribute('aria-valuetext') === 'mute';
  if (cur === !!on) return;
  l.onkeydown({ key: on ? 'ArrowDown' : 'ArrowUp', preventDefault() {} });
}

function getUnitState(id) {
  const kp = K();
  if (!kp) return { state: 'off', label: 'OFF', power: false, playing: false, muted: false };

  if (id === 'vt-m5') {
    const power = isTvPowerOn();
    const muted = isTvMuted();
    const playing = isTvPlaying();
    if (!power) return { state: 'off', label: 'OFF', power: false, playing: false, muted };
    if (muted) return { state: 'muted', label: 'MUTED', power: true, playing, muted: true };
    if (playing) return { state: 'playing', label: 'PLAYING', power: true, playing: true, muted: false };
    return { state: 'standby', label: 'STANDBY', power: true, playing: false, muted: false };
  }

  if (id === 'st-m5') {
    const s = kp.radio?.getState?.() || {};
    if (!s.power) return { state: 'off', label: 'OFF', power: false, playing: false, muted: false };
    if (s.playing || s.want) return { state: 'playing', label: s.playing ? 'PLAYING' : 'TUNING', power: true, playing: true, muted: !!s.mute };
    if (s.mute) return { state: 'muted', label: 'MUTED', power: true, playing: false, muted: true };
    return { state: 'standby', label: 'STANDBY', power: true, playing: false, muted: false };
  }

  if (id === 'tc-m5') {
    const s = kp.tape?.getState?.() || {};
    if (!s.power) return { state: 'off', label: 'OFF', power: false, playing: false, muted: false };
    if (s.playing) return { state: 'playing', label: 'PLAYING', power: true, playing: true, muted: false };
    return { state: 'standby', label: 'STANDBY', power: true, playing: false, muted: false };
  }

  if (id === 'sl-m5') {
    const s = kp.turntable?.getState?.() || {};
    if (!s.power) return { state: 'off', label: 'OFF', power: false, playing: false, muted: false };
    if (s.playing) return { state: 'playing', label: 'PLAYING', power: true, playing: true, muted: false };
    return { state: 'standby', label: 'STANDBY', power: true, playing: false, muted: false };
  }

  if (id === 'ta-m5') {
    const s = kp.amp?.getState?.() || {};
    if (!s.power) return { state: 'off', label: 'OFF', power: false, playing: false, muted: false };
    if (s.mute) return { state: 'muted', label: 'MUTED', power: true, playing: false, muted: true };
    return { state: 'on', label: 'ON', power: true, playing: false, muted: false };
  }

  if (id === 'ge-m5') {
    const s = kp.eq?.getState?.() || {};
    if (!s.power) return { state: 'off', label: 'OFF', power: false, playing: false, muted: false };
    if (s.bypass) return { state: 'standby', label: 'BYPASS', power: true, playing: false, muted: false };
    return { state: 'on', label: 'ON', power: true, playing: false, muted: false };
  }

  return { state: 'off', label: 'OFF', power: false, playing: false, muted: false };
}

function addUnitWithOrderRule(id) {
  const kp = K();
  if (!kp) return { placedUnderSl: false };
  const cur = [...(kp.activeOrder || [])];
  if (cur.includes(id)) return { placedUnderSl: false };
  let placedUnderSl = false;
  if (id === 'sl-m5') {
    cur.push('sl-m5');
  } else {
    const slIdx = cur.indexOf('sl-m5');
    if (slIdx >= 0) { cur.splice(slIdx, 0, id); placedUnderSl = true; }
    else cur.push(id);
  }
  kp.setStackOrder(cur);
  return { placedUnderSl };
}

/* ---------- Non-blocking hardware-styled notice bar ---------- */
let noticeEl = null;
let noticeTimer = 0;
let noticeHovered = false;
let noticeRemaining = 0;
let noticeStartedAt = 0;
let lastUndo = null;
let lastStandbySource = null;
let inViewUnit = 'vt-m5';
let bootReady = false;
let suppressNextSelectNotice = false;

function ensureNoticeEl() {
  if (noticeEl) return noticeEl;
  noticeEl = document.createElement('aside');
  noticeEl.id = 'kp-notice';
  noticeEl.setAttribute('role', 'status');
  noticeEl.setAttribute('aria-live', 'polite');
  noticeEl.hidden = true;
  noticeEl.addEventListener('pointerenter', () => {
    noticeHovered = true;
    if (noticeTimer) {
      clearTimeout(noticeTimer);
      noticeTimer = 0;
      noticeRemaining = Math.max(1200, noticeRemaining - (performance.now() - noticeStartedAt));
    }
  });
  noticeEl.addEventListener('pointerleave', () => {
    noticeHovered = false;
    if (!noticeEl.hidden && noticeRemaining > 0) {
      noticeStartedAt = performance.now();
      noticeTimer = setTimeout(dismissNotice, noticeRemaining);
    }
  });
  document.body.append(noticeEl);
  return noticeEl;
}

function dismissNotice() {
  clearTimeout(noticeTimer);
  noticeTimer = 0;
  noticeRemaining = 0;
  if (!noticeEl) return;
  noticeEl.classList.remove('open');
  setTimeout(() => {
    if (noticeEl && !noticeEl.classList.contains('open')) noticeEl.hidden = true;
  }, 180);
}

function notify({ title, body = '', tone = 'info', actions = [], shortcut = '', duration = 5600 }) {
  const host = ensureNoticeEl();
  clearTimeout(noticeTimer);
  host.innerHTML = '';
  host.dataset.tone = tone;

  const led = document.createElement('i');
  led.className = 'kpn-led';
  led.setAttribute('aria-hidden', 'true');

  const copy = document.createElement('div');
  copy.className = 'kpn-copy';
  const strong = document.createElement('b');
  strong.className = 'kpn-title';
  strong.textContent = title;
  copy.append(strong);
  if (body) {
    const span = document.createElement('span');
    span.className = 'kpn-note';
    span.textContent = body;
    copy.append(span);
  }

  const bar = document.createElement('div');
  bar.className = 'kpn-actions';
  for (const act of actions) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'kpn-btn' + (act.primary ? ' primary' : '');
    btn.textContent = act.label;
    if (act.kbd) {
      const k = document.createElement('kbd');
      k.textContent = act.kbd;
      btn.append(k);
    }
    btn.addEventListener('click', () => {
      dismissNotice();
      act.onClick?.();
    });
    bar.append(btn);
  }
  if (shortcut) {
    const hint = document.createElement('span');
    hint.className = 'kpn-hint';
    hint.textContent = shortcut;
    bar.append(hint);
  }

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'kpn-close';
  close.setAttribute('aria-label', 'Dismiss notice');
  close.textContent = '×';
  close.addEventListener('click', dismissNotice);

  host.append(led, copy, bar, close);
  host.hidden = false;
  requestAnimationFrame(() => host.classList.add('open'));

  noticeRemaining = duration;
  noticeStartedAt = performance.now();
  if (duration > 0 && !noticeHovered) {
    noticeTimer = setTimeout(dismissNotice, duration);
  }
}

/* ---------- Coordinated source switching ---------- */
function switchSource(to, opts = {}) {
  const kp = K();
  const meta = SOURCES[to];
  if (!kp || !meta) return false;

  // If the target upper unit is not on the stack, explain and offer a one-press fix
  if (!isUnitOnStack(meta.id)) {
    notify({
      tone: 'warn',
      title: meta.name + " isn't on the stack.",
      body: 'Add it to the stack to play from it.',
      actions: [{
        label: 'Add ' + meta.name + ' & Play',
        primary: true,
        onClick: () => {
          addUnitWithOrderRule(meta.id);
          // Re-added units start powered off; user explicitly asked to add & play
          setTimeout(() => switchSource(to, { start: true, scroll: true }), 80);
        },
      }],
    });
    return false;
  }

  // Ensure target source is powered on when explicitly starting
  if (to === 'tv' && !isTvPowerOn()) {
    setTvPower(true);
  }

  kp.select(to, opts.start !== false);

  if (opts.scroll) {
    kp.goTo(meta.id);
  }
  return true;
}

function handleStackSelect(e) {
  const d = e.detail || {};
  const kp = K();
  if (!kp) return;
  const toMeta = SOURCES[d.to];
  const fromMeta = SOURCES[d.from];
  if (!toMeta) return;

  dispatchEvent(new Event('stack:state'));

  if (!bootReady || suppressNextSelectNotice) {
    suppressNextSelectNotice = false;
    return;
  }

  const stopped = [];
  if (d.to !== 'radio' && d.wasRadio) stopped.push('Radio stopped');
  if (d.to !== 'tape' && d.wasTape) stopped.push('Cassette stopped');
  if (d.to !== 'aux' && d.wasTurntable) stopped.push('Record Player stopped');
  if (d.to !== 'tv' && d.wasTvSound && isUnitOnStack('vt-m5')) stopped.push('TV muted');

  const changed = d.from !== d.to || stopped.length > 0 || d.ampWasOff;
  if (!changed) return;

  const notes = [];
  if (d.ampWasOff) notes.push('Amp powered on');
  if (stopped.length) notes.push(stopped.join(', '));
  else if (d.to !== 'tv' && isUnitOnStack('vt-m5') && isTvPowerOn() && isTvMuted()) notes.push('TV muted (picture kept)');

  const ampOnStack = isUnitOnStack('ta-m5');
  const ampMuted = ampOnStack && !!kp.amp?.getState?.().mute;

  // Build undo handler back to previous source
  const prevSource = d.from;
  const prevWasActive = (prevSource === 'radio' && d.wasRadio) ||
                        (prevSource === 'tape' && d.wasTape) ||
                        (prevSource === 'aux' && d.wasTurntable) ||
                        (prevSource === 'tv' && d.wasTvSound);

  lastUndo = () => {
    suppressNextSelectNotice = true;
    kp.select(prevSource, prevWasActive);
    notify({
      tone: 'info',
      title: 'Switched back to ' + (fromMeta?.name || prevSource) + '.',
      body: toMeta.name + (d.to === 'tv' ? ' muted.' : ' stopped.'),
      duration: 3600,
    });
  };

  const actions = [];
  if (ampMuted) {
    notes.push('Amp is muted');
    actions.push({
      label: 'Unmute Amp',
      kbd: 'M',
      primary: true,
      onClick: () => {
        kp.amp.setMute(false);
        dispatchEvent(new Event('stack:state'));
        notify({ tone: 'ok', title: 'Amp unmuted.', body: toMeta.name + ' is now audible.', duration: 3200 });
      },
    });
  }
  if (fromMeta && d.from !== d.to) {
    actions.push({
      label: 'Back to ' + fromMeta.name,
      kbd: 'U',
      onClick: () => undo(),
    });
  }

  const headline = d.to === 'tv' ? 'TV sound on.' : toMeta.name + ' on.';
  notify({
    tone: ampMuted ? 'warn' : 'ok',
    title: headline,
    body: notes.length ? notes.join(' · ') + '.' : 'Only one source plays at a time.',
    actions,
    shortcut: '1–4 sources',
  });
}

function undo() {
  if (typeof lastUndo === 'function') {
    const fn = lastUndo;
    lastUndo = null;
    fn();
    return true;
  }
  notify({ tone: 'info', title: 'Nothing to undo yet.', body: 'Press 1–4 to switch between sources.', duration: 2800 });
  return false;
}

function toggleStandby() {
  const kp = K();
  if (!kp) return;
  const active = kp.source || 'tv';

  // Check if any source is currently playing/audible
  const radioLive = kp.radio?.getState?.().playing || kp.radio?.getState?.().want;
  const tapeLive = kp.tape?.getState?.().playing;
  const ttLive = kp.turntable?.getState?.().playing;
  const tvLive = isTvPowerOn() && !isTvMuted() && active === 'tv';

  if (radioLive || tapeLive || ttLive || tvLive) {
    lastStandbySource = radioLive ? 'radio' : tapeLive ? 'tape' : ttLive ? 'aux' : 'tv';
    if (radioLive) kp.radio.pause();
    if (tapeLive) kp.tape.pause();
    if (ttLive) kp.turntable.pause();
    if (tvLive) setTvMute(true);
    dispatchEvent(new Event('stack:state'));
    const name = SOURCES[lastStandbySource]?.name || 'Stack';
    notify({
      tone: 'info',
      title: name + ' in standby.',
      body: lastStandbySource === 'tv' ? 'TV muted while picture stays on.' : 'Audio paused.',
      actions: [{ label: 'Resume ' + name, kbd: 'S', primary: true, onClick: () => toggleStandby() }],
    });
  } else {
    const target = lastStandbySource || active || 'tv';
    dismissNotice(); // the standby notice is out of date the moment sound returns
    switchSource(target, { start: true });
  }
}

function toggleMute() {
  const kp = K();
  if (!kp) return;
  if (isUnitOnStack('ta-m5') && kp.amp) {
    const s = kp.amp.getState();
    if (!s.power) {
      notify({
        tone: 'warn',
        title: 'Amp is off.',
        body: 'Turn the amp on to control master mute.',
        actions: [{
          label: 'Power On Amp',
          primary: true,
          onClick: () => { kp.amp.setPower(true); kp.amp.setMute(false); dispatchEvent(new Event('stack:state')); },
        }],
      });
      return;
    }
    const next = !s.mute;
    kp.amp.setMute(next);
    dispatchEvent(new Event('stack:state'));
    notify({
      tone: next ? 'warn' : 'ok',
      title: next ? 'TA-M5 Amp muted.' : 'TA-M5 Amp unmuted.',
      body: next ? 'All stack sound is muted.' : 'Sound restored.',
      actions: [{ label: next ? 'Unmute' : 'Mute', kbd: 'M', onClick: () => toggleMute() }],
      duration: 3600,
    });
    return;
  }
  const next = !isTvMuted();
  setTvMute(next);
  dispatchEvent(new Event('stack:state'));
  notify({
    tone: next ? 'warn' : 'ok',
    title: next ? 'TV muted.' : 'TV sound on.',
    body: next ? 'Picture stays on.' : 'Audio restored.',
    actions: [{ label: next ? 'Unmute' : 'Mute', kbd: 'M', onClick: () => toggleMute() }],
    duration: 3600,
  });
}

function toggleUnitPower(id = inViewUnit) {
  const kp = K();
  if (!kp || !id || !UNIT_META[id]) return;
  const meta = UNIT_META[id];

  if (id === 'vt-m5') {
    if (!isUnitOnStack('vt-m5')) {
      notify({ tone: 'warn', title: "VT-M5 isn't on the stack.", body: 'Add it from the left menu or remote first.', actions: [{ label: 'Add VT-M5', primary: true, onClick: () => addUnitWithOrderRule('vt-m5') }] });
      return;
    }
    const next = !isTvPowerOn();
    setTvPower(next);
    dispatchEvent(new Event('stack:state'));
    notify({
      tone: 'info',
      title: 'TV ' + (next ? 'powered on.' : 'powered off.'),
      actions: [{ label: next ? 'Turn Off' : 'Turn On', kbd: 'O', onClick: () => toggleUnitPower('vt-m5') }],
      duration: 3200,
    });
    return;
  }

  if (!isUnitOnStack(id)) {
    notify({
      tone: 'warn',
      title: meta.code + " isn't on the stack.",
      body: 'Add it from the left stack menu first.',
      actions: [{ label: 'Add ' + meta.code, primary: true, onClick: () => addUnitWithOrderRule(id) }],
    });
    return;
  }

  const map = { 'st-m5': kp.radio, 'tc-m5': kp.tape, 'sl-m5': kp.turntable, 'ta-m5': kp.amp, 'ge-m5': kp.eq };
  const unit = map[id];
  if (!unit) return;
  const wasOn = !!unit.getState?.().power;
  const next = !wasOn;
  if (!next) {
    if (typeof unit.stop === 'function') unit.stop();
    else if (typeof unit.pause === 'function') unit.pause();
  }
  if (typeof unit.setPower === 'function') unit.setPower(next);
  dispatchEvent(new Event('stack:state'));
  notify({
    tone: 'info',
    title: meta.code + ' ' + meta.name + (next ? ' powered on.' : ' powered off.'),
    body: next && meta.role === 'source' ? 'Press ' + meta.key + ' to play ' + meta.name + '.' : '',
    actions: [{ label: next ? 'Turn Off' : 'Turn On', kbd: 'O', onClick: () => toggleUnitPower(id) }],
    duration: 3400,
  });
}

/* ---------- Side-menu row action: one extra icon button per ON STACK row ----------
   TV and Amp: mute / unmute (speaker icon). Radio, Cassette, Record Player: play / pause.
   Starting playback goes through switchSource so only one source plays at a time. */
const ROW_SOURCE = { 'vt-m5': 'tv', 'st-m5': 'radio', 'tc-m5': 'tape', 'sl-m5': 'aux' };

function getUnitAction(id) {
  const kp = K();
  if (!kp || !isUnitOnStack(id)) return null;
  const st = getUnitState(id);
  if (!st.power) return null;
  if (id === 'vt-m5') return { kind: 'mute', active: !!st.muted, label: st.muted ? 'Unmute TV' : 'Mute TV' };
  if (id === 'ta-m5') return { kind: 'mute', active: !!st.muted, label: st.muted ? 'Unmute Amp' : 'Mute Amp' };
  const names = { 'st-m5': 'Radio', 'tc-m5': 'Cassette', 'sl-m5': 'Record Player' };
  if (names[id]) {
    let playing = !!st.playing;
    if (id === 'st-m5') playing = playing && kp.source === 'radio';
    return { kind: 'play', active: playing, label: (playing ? 'Pause ' : 'Play ') + names[id] };
  }
  return null; // Equalizer: no single extra action worth a button
}

function runUnitAction(id) {
  const kp = K();
  const act = getUnitAction(id);
  if (!kp || !act) return;
  if (act.kind === 'mute' && id === 'ta-m5') {
    kp.amp?.setMute?.(!kp.amp.getState().mute);
    dispatchEvent(new Event('stack:state'));
    return;
  }
  if (act.kind === 'mute' && id === 'vt-m5') {
    if (!isTvMuted()) {
      setTvMute(true);
      dispatchEvent(new Event('stack:state'));
    } else if (kp.source !== 'tv') {
      switchSource('tv', { start: true }); // brings TV sound back and stops the other source
    } else {
      setTvMute(false);
      dispatchEvent(new Event('stack:state'));
    }
    return;
  }
  if (act.kind === 'play') {
    if (act.active) {
      if (id === 'st-m5') kp.radio?.pause?.();
      else if (id === 'tc-m5') kp.tape?.pause?.();
      else if (id === 'sl-m5') kp.turntable?.pause?.();
      dispatchEvent(new Event('stack:state'));
    } else {
      switchSource(ROW_SOURCE[id], { start: true });
    }
  }
}

/* ---------- Guidance hooks on existing hardware controls (capture phase, no unit edits) ---------- */
function attachGuidanceHooks() {
  const kp = K();
  if (!kp) return;

  // 1. ST-M5 Radio: clicking transport/tuning while Radio power is OFF does nothing by default -> guide user
  if (kp.radio?.el) {
    kp.radio.el.addEventListener('click', e => {
      const btn = e.target?.closest?.('[data-control]');
      if (!btn) return;
      const ctrl = btn.dataset.control;
      const rs = kp.radio.getState();

      if (!rs.power && ctrl !== 'power') {
        e.stopPropagation();
        e.preventDefault();
        notify({
          tone: 'warn',
          title: 'ST-M5 Radio is off.',
          body: 'Turn Radio power on before playing or tuning stations.',
          actions: [{
            label: 'Turn On & Play',
            kbd: '2',
            primary: true,
            onClick: () => switchSource('radio', { start: true }),
          }],
        });
        return;
      }

      // Clicking Play when already powered on -> immediately coordinate stopping other sources
      if (rs.power && ctrl === 'play' && !rs.playing && !rs.want) {
        setTimeout(() => {
          if (kp.radio.getState().want || kp.radio.getState().playing) {
            kp.select('radio', false);
          }
        }, 20);
      }
    }, true);
  }

  // 2. TA-M5 Amp: clicking source buttons while Amp is OFF or target unit is not on stack -> guide user
  const taSlot = kp.slots?.['ta-m5'];
  if (taSlot) {
    taSlot.addEventListener('click', e => {
      const btn = e.target?.closest?.('.amp-btn');
      const s = btn?.dataset?.btn;
      if (!['tv', 'radio', 'tape', 'aux'].includes(s)) return;
      const meta = SOURCES[s];
      const ampState = kp.amp.getState();

      if (!isUnitOnStack(meta.id)) {
        e.stopImmediatePropagation();
        e.preventDefault();
        notify({
          tone: 'warn',
          title: meta.name + " isn't on the stack.",
          body: 'Add ' + meta.name + ' to the stack before selecting ' + s.toUpperCase() + ' on the amp.',
          actions: [{
            label: 'Add ' + meta.name + ' & Play',
            primary: true,
            onClick: () => {
              addUnitWithOrderRule(meta.id);
              setTimeout(() => switchSource(s, { start: true, scroll: true }), 80);
            },
          }],
        });
        return;
      }

      if (!ampState.power) {
        e.stopImmediatePropagation();
        e.preventDefault();
        notify({
          tone: 'warn',
          title: 'Amp is off.',
          body: 'Power the amp on so ' + meta.name + ' can play through the speakers.',
          actions: [{
            label: 'Power On & Play ' + meta.name,
            kbd: meta.key,
            primary: true,
            onClick: () => {
              kp.amp.setPower(true);
              switchSource(s, { start: true });
            },
          }],
        });
      }
    }, true);
  }

  // 3. VT-M5 TV: clicking Play/Pause (#run) while TV power is OFF or while TV is muted
  const controls = $('#controls');
  if (controls) {
    controls.addEventListener('click', e => {
      const run = e.target?.closest?.('#run');
      if (!run) return;
      if (!isTvPowerOn()) {
        notify({
          tone: 'warn',
          title: 'TV is off.',
          body: 'Flip the POWER lever up to turn the tube on.',
          actions: [{
            label: 'Power On TV',
            kbd: '1',
            primary: true,
            onClick: () => switchSource('tv', { start: true }),
          }],
        });
        return;
      }
      if (isTvMuted() && !isTvPlaying()) {
        notify({
          tone: 'info',
          title: 'TV picture playing — sound is muted.',
          body: 'Restore TV sound to hear it (this will stop any other source).',
          actions: [{
            label: 'Restore TV Sound',
            kbd: '1',
            primary: true,
            onClick: () => switchSource('tv', { start: true }),
          }],
        });
      }
    }, true);
  }
}

/* ---------- Keyboard shortcuts (never fire in inputs, never clash with T / L / P / Esc) ---------- */
function isTypingTarget(e) {
  const path = typeof e.composedPath === 'function' ? e.composedPath() : [e.target];
  for (const el of path) {
    if (!el || !el.tagName) continue;
    const tag = el.tagName.toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (el.isContentEditable) return true;
  }
  return false;
}

addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if (isTypingTarget(e)) return;

  const k = e.key;
  const low = k.toLowerCase();

  if (k === '1') { e.preventDefault(); switchSource('tv', { start: true }); return; }
  if (k === '2') { e.preventDefault(); switchSource('radio', { start: true }); return; }
  if (k === '3') { e.preventDefault(); switchSource('tape', { start: true }); return; }
  if (k === '4') { e.preventDefault(); switchSource('aux', { start: true }); return; }
  if (low === 's') { e.preventDefault(); toggleStandby(); return; }
  if (low === 'm') { e.preventDefault(); toggleMute(); return; }
  if (low === 'o') { e.preventDefault(); toggleUnitPower(inViewUnit); return; }
  if (low === 'u') { e.preventDefault(); undo(); return; }
  if (low === 'n') { e.preventDefault(); dispatchEvent(new CustomEvent('stack:nav-toggle')); return; }
  if (k === '?') { e.preventDefault(); dispatchEvent(new CustomEvent('stack:nav-open', { detail: { tips: true } })); return; }
});

/* ---------- Boot ---------- */
addEventListener('stack:select', handleStackSelect);
addEventListener('stack:order', () => dispatchEvent(new Event('stack:state')));
addEventListener('stack:sl-rule', e => {
  const d = e.detail || {};
  const offId = d.offending?.[0];
  const offMeta = UNIT_META[offId];
  const offName = (d.offending || []).map(id => UNIT_META[id]?.name || id).join(', ');
  const cur = K()?.activeOrder || [];
  const fixed = Array.isArray(d.fixed) ? d.fixed : [...cur.filter(x => x !== 'sl-m5'), 'sl-m5'];
  const alreadyUnder = JSON.stringify(fixed) === JSON.stringify(cur);
  notify({
    tone: 'warn',
    title: 'Nothing can sit on top of Record Player.',
    body: alreadyUnder
      ? 'Record Player always stays on top (or alone) so the platter stays clear.'
      : 'Keep Record Player on top and place ' + offName + ' underneath it.',
    actions: [{
      label: alreadyUnder ? 'Keep Record Player on Top' : 'Place ' + offName + ' Under Record Player',
      primary: true,
      onClick: () => {
        if (!alreadyUnder) K()?.setStackOrder?.(fixed);
      },
    }],
    duration: 6500,
  });
});

addEventListener('stack:sl-under', e => {
  const id = e.detail?.id;
  const meta = UNIT_META[id];
  if (!meta) return;
  notify({
    tone: 'info',
    title: meta.name + ' placed under Record Player.',
    body: 'Record Player stays on top of the stack. ' + meta.name + ' starts powered off.',
    actions: [{
      label: 'Go to ' + meta.name,
      onClick: () => K()?.goTo?.(id),
    }],
    duration: 4600,
  });
});

function init() {
  attachGuidanceHooks();
  // Wait briefly after initial page settle so boot-time state sync doesn't spam a toast
  setTimeout(() => { bootReady = true; }, 1200);
}

if (document.readyState === 'loading') addEventListener('DOMContentLoaded', init);
else init();

window.KPStackSources = {
  SOURCES,
  UNIT_META,
  SHORTCUTS,
  isUnitOnStack,
  getUnitState,
  switchSource,
  toggleStandby,
  toggleMute,
  toggleUnitPower,
  getUnitAction,
  runUnitAction,
  addUnitWithOrderRule,
  undo,
  notify,
  dismissNotice,
  getInViewUnit: () => inViewUnit,
  setInViewUnit: id => { inViewUnit = id || 'vt-m5'; },
};
