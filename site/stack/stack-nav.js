// KarPage Stack: polished left-side navigation rail, stack manager, guide, and KarPage Labs footer.
import { mech } from './sound.js';

const ALL_UNITS = ['vt-m5', 'st-m5', 'ge-m5', 'ta-m5', 'tc-m5', 'sl-m5'];
// Fixed numbers for the NOT ON STACK rows, counted from the bottom of the stack up.
const STACK_NUMBER = { 'vt-m5': 1, 'st-m5': 2, 'ge-m5': 3, 'ta-m5': 4, 'tc-m5': 5, 'sl-m5': 6 };
const K = () => window.KPStack;
const S = () => window.KPStackSources;

const BUG_URL = 'https://github.com/KarPage/karpage-omarchy/issues/new?title=' +
  encodeURIComponent('[KarPage Stack] ') +
  '&body=' +
  encodeURIComponent('What happened:\n\nWhat you expected:\n\nBrowser / OS:\n');

const LABELS = {
  'sl-m5': { code: 'SL-M5', name: 'Record Player', rail: 'VINYL' },
  'tc-m5': { code: 'TC-M5', name: 'Cassette',      rail: 'DECK' },
  'ta-m5': { code: 'TA-M5', name: 'Amp',           rail: 'AMP' },
  'ge-m5': { code: 'GE-M5', name: 'Equalizer',     rail: 'EQ' },
  'st-m5': { code: 'ST-M5', name: 'Radio',         rail: 'RADIO' },
  'vt-m5': { code: 'VT-M5', name: 'TV',            rail: 'TV' },
};

// Crisp 14x14 industrial geometric icons (square corners, 1.4px stroke)
const ICONS = {
  'vt-m5': '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="1.5" y="2.5" width="13" height="10"/><rect x="3.5" y="4.5" width="6.5" height="6"/><line x1="12" y1="5" x2="12" y2="5.01" stroke-width="2"/><line x1="12" y1="8" x2="12" y2="8.01" stroke-width="2"/><line x1="4" y1="14" x2="12" y2="14"/></svg>',
  'st-m5': '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="1.5" y="5" width="13" height="8.5"/><line x1="3.5" y1="5" x2="11.5" y2="1.5"/><rect x="3.5" y="7.2" width="5.5" height="3.2"/><circle cx="11.8" cy="9.2" r="1.4"/></svg>',
  'ge-m5': '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><line x1="3.5" y1="2.5" x2="3.5" y2="13.5"/><line x1="8" y1="2.5" x2="8" y2="13.5"/><line x1="12.5" y1="2.5" x2="12.5" y2="13.5"/><rect x="2" y="5" width="3" height="2" fill="currentColor"/><rect x="6.5" y="9" width="3" height="2" fill="currentColor"/><rect x="11" y="4" width="3" height="2" fill="currentColor"/></svg>',
  'ta-m5': '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="1.5" y="3" width="13" height="10"/><path d="M3.5 9.5a3 3 0 0 1 5 0"/><line x1="6" y1="9.5" x2="7.5" y2="6.5"/><circle cx="11.8" cy="8" r="1.6"/></svg>',
  'tc-m5': '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="1.5" y="3.5" width="13" height="9"/><circle cx="5.4" cy="8" r="1.6"/><circle cx="10.6" cy="8" r="1.6"/><line x1="5.4" y1="9.6" x2="10.6" y2="9.6"/></svg>',
  'sl-m5': '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="1.5" y="2.5" width="13" height="11"/><circle cx="6.8" cy="8" r="3.6"/><circle cx="6.8" cy="8" r=".8" fill="currentColor"/><polyline points="12.4,4.5 12.4,9.5 10.6,11"/></svg>',
};

const UNIT_TIPS = [
  {
    id: 'vt-m5',
    name: 'TV',
    text: 'Live presets across USA, World, Sports & Motorsport, Fashion, Ambient, Music, Cams, India, and Live Streams — plus paste any YouTube link on CH 80. Flip Display for TV, Oscilloscope, or Split CRT.',
  },
  {
    id: 'st-m5',
    name: 'Radio',
    text: 'Global internet radio stations across genres, rotary tuning dial, live station readout, and finish switcher.',
  },
  {
    id: 'ge-m5',
    name: 'Equalizer',
    text: '10-band stereo graphic EQ (±12 dB faders), live spectrum analyzer, saved presets, and bypass switch.',
  },
  {
    id: 'ta-m5',
    name: 'Amp',
    text: 'Live VU meters, master volume, bass, treble, balance, mute, and 4-source selector.',
  },
  {
    id: 'tc-m5',
    name: 'Cassette',
    text: 'Save your favorite YouTube songs, videos, and playlists as tapes. Paste a link, keep it on a preset, and play it whenever you want. The amp powers on and its needles move while a tape plays.',
  },
  {
    id: 'sl-m5',
    name: 'Record Player',
    text: 'Direct-drive vinyl deck with 33/45 RPM speed, record crate, and Top View to watch the platter and tonearm from above.',
  },
];

let navEl = null;
let railCodeEl = null;
let railLedEl = null;
let headSrcEl = null;
let listEl = null;
let offWrapEl = null;
let offListEl = null;
let tipsBodyEl = null;
let tipsToggleEl = null;

let isOpen = false;
let drawn = '';
let tipsOpen = false;
let inViewId = 'vt-m5';

function clickSound(kind = 'press') {
  try {
    const ac = K()?.context;
    if (ac) {
      if (ac.state === 'suspended') ac.resume();
      mech(ac, kind);
    }
  } catch { /* audio not ready */ }
}

function getOrder() {
  const kp = K();
  if (Array.isArray(kp?.activeOrder)) return [...kp.activeOrder];
  return ['vt-m5', ...(kp?.activeUpperOrder || [])];
}

function updateRailWidth() {
  if (!navEl) return;
  // Keep the collapsed rail neatly inside the left studio wall gap whenever space allows
  const stage = document.getElementById('stage');
  let gap = 28;
  const visible = [...document.querySelectorAll('.deck-unit, #unit')].find(el => {
    const cs = getComputedStyle(el);
    return !el.hidden && cs.display !== 'none' && el.getBoundingClientRect().height > 10;
  });
  if (visible) {
    gap = Math.max(0, visible.getBoundingClientRect().left);
  } else if (stage) {
    const m = new DOMMatrix(stage.style.transform);
    gap = Math.max(0, (m.e || 0) + 42 * (m.a || 1));
  }
  const w = gap >= 26 ? Math.min(34, Math.floor(gap - 3)) : 24;
  navEl.style.setProperty('--kpn-rail-w', w + 'px');
}

function buildNav() {
  if (navEl) return navEl;
  navEl = document.createElement('nav');
  navEl.id = 'kp-nav';
  navEl.setAttribute('aria-label', 'Stack navigation');

  // Collapsed vertical rail
  const rail = document.createElement('button');
  rail.type = 'button';
  rail.className = 'kpn-rail';
  rail.setAttribute('aria-expanded', 'false');
  rail.title = 'Open stack menu (N)';

  railLedEl = document.createElement('i');
  railLedEl.className = 'kpn-rail-led';
  railLedEl.setAttribute('aria-hidden', 'true');

  railCodeEl = document.createElement('span');
  railCodeEl.className = 'kpn-rail-code';
  railCodeEl.textContent = 'TV';

  const chev = document.createElement('span');
  chev.className = 'kpn-rail-chev';
  chev.textContent = '›';
  chev.setAttribute('aria-hidden', 'true');

  rail.append(railLedEl, railCodeEl, chev);
  rail.addEventListener('click', () => { clickSound('press'); setOpen(true); });

  // Expanded drawer
  const drawer = document.createElement('div');
  drawer.className = 'kpn-drawer';

  // Top: KarPage branding (reusing remote mark) linking to apps.karpage.com + collapse button
  const head = document.createElement('div');
  head.className = 'kpn-head';

  const brand = document.createElement('a');
  brand.className = 'kpn-brand';
  brand.href = '/';
  brand.target = '_blank';
  brand.rel = 'noopener noreferrer';
  brand.title = 'Back to apps.karpage.com';
  brand.addEventListener('click', () => clickSound('tick'));

  const logo = document.createElement('img');
  logo.className = 'kpn-logo';
  logo.src = '/stack/karpage-light.svg';
  logo.alt = 'KarPage';
  logo.draggable = false;

  const brandText = document.createElement('span');
  brandText.className = 'kpn-brand-text';
  const brandTitle = document.createElement('b');
  brandTitle.textContent = 'KARPAGE STACK';
  headSrcEl = document.createElement('small');
  headSrcEl.className = 'kpn-head-src';
  headSrcEl.textContent = 'SOURCE · TV';
  brandText.append(brandTitle, headSrcEl);
  brand.append(logo, brandText);

  const collapse = document.createElement('button');
  collapse.type = 'button';
  collapse.className = 'kpn-collapse';
  collapse.setAttribute('aria-label', 'Collapse stack menu');
  collapse.title = 'Collapse (N)';
  collapse.textContent = '‹';
  collapse.addEventListener('click', () => { clickSound('press'); setOpen(false); });
  head.append(brand, collapse);

  // Scrollable body (so tips + unit list never overflow small viewports)
  const body = document.createElement('div');
  body.className = 'kpn-body';

  const onSec = document.createElement('div');
  onSec.className = 'kpn-sec-head';
  onSec.innerHTML = '<span>ON STACK</span><span>REORDER · REMOVE</span>';

  listEl = document.createElement('div');
  listEl.className = 'kpn-list';

  offWrapEl = document.createElement('div');
  offWrapEl.className = 'kpn-section';
  const offLabel = document.createElement('div');
  offLabel.className = 'kpn-sec-label';
  offLabel.innerHTML = '<span>NOT ON STACK</span><span>STARTS OFF</span>';
  offListEl = document.createElement('div');
  offListEl.className = 'kpn-off-list';
  offWrapEl.append(offLabel, offListEl);

  const quick = document.createElement('div');
  quick.className = 'kpn-quick';
  const qStandby = makeQuickBtn('STBY', 'S', 'Standby / Resume (S)', () => { clickSound('press'); S()?.toggleStandby(); });
  const qMute = makeQuickBtn('MUTE', 'M', 'Mute / Unmute (M)', () => { clickSound('press'); S()?.toggleMute(); });
  const qTv = makeQuickBtn('TV', '1', 'Go to TV (or Shelf)', () => {
    clickSound('press');
    const kp = K();
    if (getOrder().includes('vt-m5')) kp?.goTo?.('vt-m5');
    else kp?.goTo?.();
  });
  quick.append(qStandby, qMute, qTv);

  // Collapsible Tips & Guide
  tipsToggleEl = document.createElement('button');
  tipsToggleEl.type = 'button';
  tipsToggleEl.className = 'kpn-tips-toggle';
  tipsToggleEl.setAttribute('aria-expanded', 'false');
  tipsToggleEl.innerHTML = '<span>GUIDE &amp; SHORTCUTS</span><span class="kpn-tips-chev">+</span>';
  tipsToggleEl.addEventListener('click', () => { clickSound('tick'); setTipsOpen(!tipsOpen); });

  tipsBodyEl = document.createElement('div');
  tipsBodyEl.className = 'kpn-tips';
  tipsBodyEl.hidden = true;

  const intro = document.createElement('div');
  intro.className = 'kpn-tip-intro';
  intro.innerHTML = '<b>Everything is functional.</b> Click the buttons, turn the knobs, and move the faders. Click a knob or fader once to engage it, adjust with pointer or wheel, then click again or press Esc to release.';

  const featList = document.createElement('div');
  featList.className = 'kpn-feat-list';
  for (const item of UNIT_TIPS) {
    const row = document.createElement('div');
    row.className = 'kpn-feat';
    const headRow = document.createElement('div');
    headRow.className = 'kpn-feat-head';
    const ico = document.createElement('span');
    ico.className = 'kpn-ico';
    ico.innerHTML = ICONS[item.id] || '';
    const nm = document.createElement('b');
    nm.textContent = item.name;
    headRow.append(ico, nm);
    const p = document.createElement('p');
    p.textContent = item.text;
    row.append(headRow, p);
    featList.append(row);
  }

  const scHead = document.createElement('div');
  scHead.className = 'kpn-sub-label';
  scHead.textContent = 'KEYBOARD SHORTCUTS';

  const keysGrid = document.createElement('div');
  keysGrid.className = 'kpn-keys';
  const shortcuts = S()?.SHORTCUTS || [];
  for (const sc of shortcuts) {
    const k = document.createElement('kbd');
    k.textContent = sc.key;
    const d = document.createElement('span');
    d.textContent = sc.label + ' — ' + sc.desc;
    keysGrid.append(k, d);
  }
  const tk = document.createElement('kbd');
  tk.textContent = 'T';
  const td = document.createElement('span');
  td.textContent = 'Remote console — Open channel log & link input';
  keysGrid.append(tk, td);

  tipsBodyEl.append(intro, featList, scHead, keysGrid);

  body.append(onSec, listEl, offWrapEl, quick, tipsToggleEl, tipsBodyEl);

  // Bottom footer: KarPage Labs note + Report a bug button
  const foot = document.createElement('div');
  foot.className = 'kpn-foot';

  const about = document.createElement('p');
  about.className = 'kpn-about';
  about.textContent = 'KarPage Stack brings six units that look and feel like real hi-fi gear together in one tower you can play with.';

  const footActions = document.createElement('div');
  footActions.className = 'kpn-foot-actions';

  const homeLink = document.createElement('a');
  homeLink.className = 'kpn-foot-link';
  homeLink.href = '/';
  homeLink.target = '_blank';
  homeLink.rel = 'noopener noreferrer';
  homeLink.textContent = 'apps.karpage.com ↗';
  homeLink.addEventListener('click', () => clickSound('tick'));

  const bugBtn = document.createElement('a');
  bugBtn.className = 'kpn-bug-btn';
  bugBtn.href = BUG_URL;
  bugBtn.target = '_blank';
  bugBtn.rel = 'noopener noreferrer';
  bugBtn.title = 'Open a new GitHub issue on KarPage/karpage-omarchy';
  bugBtn.textContent = 'Report a bug';
  bugBtn.addEventListener('click', () => clickSound('press'));

  footActions.append(homeLink, bugBtn);
  foot.append(about, footActions);

  drawer.append(head, body, foot);
  navEl.append(rail, drawer);
  document.body.append(navEl);
  updateRailWidth();
  return navEl;
}

function makeQuickBtn(label, kbd, title, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'kpn-qbtn';
  b.title = title;
  b.textContent = label;
  if (kbd) {
    const k = document.createElement('kbd');
    k.textContent = kbd;
    b.append(k);
  }
  b.addEventListener('click', onClick);
  return b;
}

function setOpen(next) {
  isOpen = !!next;
  if (!navEl) return;
  navEl.classList.toggle('open', isOpen);
  const rail = navEl.querySelector('.kpn-rail');
  if (rail) rail.setAttribute('aria-expanded', String(isOpen));
  if (isOpen) render();
}

function setTipsOpen(next) {
  tipsOpen = !!next;
  if (!tipsBodyEl || !tipsToggleEl) return;
  tipsBodyEl.hidden = !tipsOpen;
  tipsToggleEl.setAttribute('aria-expanded', String(tipsOpen));
  const c = tipsToggleEl.querySelector('.kpn-tips-chev');
  if (c) c.textContent = tipsOpen ? '−' : '+';
}

/* ---------- Reorder & toggle helpers (free ordering; SL-M5 topmost rule enforced by KPStack) ---------- */
function moveUnit(id, delta) {
  clickSound('press');
  const kp = K();
  if (!kp) return;
  const order = getOrder();
  const idx = order.indexOf(id);
  if (idx < 0) return;
  const swap = idx + delta;
  if (swap < 0 || swap >= order.length) return;
  [order[idx], order[swap]] = [order[swap], order[idx]];
  // Let KPStack enforce the Record Player topmost rule so violations trigger the friendly warning + 1-press fix
  kp.setStackOrder(order);
  render();
}

function toggleUnit(id) {
  clickSound('press');
  const kp = K();
  if (!kp) return;
  const order = getOrder();
  const meta = LABELS[id];
  if (order.includes(id)) {
    kp.setStackOrder(order.filter(x => x !== id));
    render();
    S()?.notify?.({
      tone: 'info',
      title: (meta?.name || id) + ' removed from stack.',
      body: 'Toggle it back on anytime (starts powered off).',
      actions: [{
        label: 'Add ' + (meta?.name || id) + ' Back',
        onClick: () => {
          S()?.addUnitWithOrderRule?.(id);
          render();
        },
      }],
      duration: 4200,
    });
  } else {
    const res = S()?.addUnitWithOrderRule?.(id) || {};
    render();
    if (res.placedUnderSl) {
      S()?.notify?.({
        tone: 'info',
        title: (meta?.name || id) + ' placed under Record Player.',
        body: 'Record Player stays on top of the stack. ' + (meta?.name || id) + ' starts powered off.',
        actions: [{
          label: 'Go to ' + (meta?.name || id),
          onClick: () => K()?.goTo?.(id),
        }],
        duration: 4400,
      });
    } else {
      S()?.notify?.({
        tone: 'info',
        title: (meta?.name || id) + ' added to stack.',
        body: 'Starts powered off by default.',
        actions: [{
          label: 'Go to ' + (meta?.name || id),
          onClick: () => K()?.goTo?.(id),
        }],
        duration: 3800,
      });
    }
  }
}

/* ---------- Scroll tracking: which unit is currently in view ---------- */
function detectInView() {
  const order = getOrder();
  if (!order.length) {
    if (inViewId !== '') {
      inViewId = '';
      S()?.setInViewUnit?.('');
      updateRailAndHighlight();
    }
    return;
  }
  const ids = [...order].reverse();
  const vh = window.innerHeight || 800;
  const center = vh * 0.48;
  let bestId = order.includes(inViewId) ? inViewId : ids[0];
  let bestScore = -1;

  for (const id of ids) {
    const el = id === 'vt-m5' ? document.getElementById('unit') : document.getElementById(id);
    if (!el || el.hidden) continue;
    const r = el.getBoundingClientRect();
    if (r.height <= 0) continue;
    const visTop = Math.max(0, r.top);
    const visBot = Math.min(vh, r.bottom);
    const overlap = Math.max(0, visBot - visTop);
    if (overlap <= 0) continue;
    const coversCenter = r.top <= center && r.bottom >= center ? 1000 : 0;
    const score = coversCenter + overlap;
    if (score > bestScore) {
      bestScore = score;
      bestId = id;
    }
  }

  if (bestId !== inViewId) {
    inViewId = bestId;
    S()?.setInViewUnit?.(inViewId);
    updateRailAndHighlight();
  }
}

function updateRailAndHighlight() {
  if (!navEl) return;
  if (!inViewId) {
    if (railCodeEl) railCodeEl.textContent = 'SHELF';
    if (railLedEl) railLedEl.dataset.state = 'off';
  } else {
    const meta = LABELS[inViewId] || LABELS['vt-m5'];
    if (railCodeEl) railCodeEl.textContent = meta.rail;
    const st = S()?.getUnitState?.(inViewId) || { state: 'off' };
    if (railLedEl) railLedEl.dataset.state = st.state;
  }

  if (listEl) {
    for (const row of listEl.querySelectorAll('.kpn-row')) {
      row.classList.toggle('in-view', row.dataset.unit === inViewId);
    }
  }
}

/* ---------- Render expanded list & states ---------- */

function powerText(st) {
  const map = { OFF: 'Power off', ON: 'Power on', PLAYING: 'Playing', STANDBY: 'Standby', MUTED: 'Muted', TUNING: 'Tuning', BYPASS: 'Bypass' };
  const raw = String(st?.label || 'OFF').toUpperCase();
  return map[raw] || raw.charAt(0) + raw.slice(1).toLowerCase();
}

function render() {
  if (!navEl) return;
  const kp = K();
  const srcApi = S();
  if (!kp || !srcApi) return;

  const order = getOrder();
  const topToBottom = [...order].reverse();

  // Redraw only when something changed: replacing a row mid-press would swallow the click
  const now = JSON.stringify([order, kp.source, inViewId, ALL_UNITS.map(id => [srcApi.getUnitState(id), srcApi.getUnitAction?.(id)])]);
  if (now === drawn) return;
  drawn = now;
  const held = document.activeElement?.closest?.('#kp-nav [data-unit]') && document.activeElement;
  const heldAt = held && [held.closest('[data-unit]').dataset.unit, held.classList[0]];

  const activeSrc = kp.source || 'tv';
  const activeMeta = srcApi.SOURCES?.[activeSrc];
  if (headSrcEl) {
    headSrcEl.textContent = order.length
      ? 'SOURCE · ' + (activeMeta ? activeMeta.name.toUpperCase() : activeSrc.toUpperCase())
      : 'EMPTY SHELF';
  }

  listEl.innerHTML = '';
  if (!topToBottom.length) {
    const empty = document.createElement('div');
    empty.className = 'kpn-empty';
    empty.textContent = 'Empty shelf. Pick a unit below to put it back.';
    listEl.append(empty);
  } else {
    for (const id of topToBottom) {
      const meta = LABELS[id];
      const st = srcApi.getUnitState(id);
      const row = document.createElement('div');
      row.className = 'kpn-row' + (id === inViewId ? ' in-view' : '');
      row.dataset.unit = id;

      const main = document.createElement('button');
      main.type = 'button';
      main.className = 'kpn-row-main';
      main.title = 'Scroll to ' + meta.name + ' (' + meta.code + ')';
      main.addEventListener('click', () => {
        clickSound('tick');
        kp.goTo(id);
      });

      const pip = document.createElement('i');
      pip.className = 'kpn-pip';
      pip.dataset.state = st.state;
      pip.setAttribute('aria-hidden', 'true');

      const ico = document.createElement('span');
      ico.className = 'kpn-ico';
      ico.setAttribute('aria-hidden', 'true');
      ico.innerHTML = ICONS[id] || '';

      const textWrap = document.createElement('span');
      textWrap.className = 'kpn-name-wrap';
      const nameEl = document.createElement('span');
      nameEl.className = 'kpn-name';
      nameEl.textContent = meta.name;
      const codeEl = document.createElement('span');
      codeEl.className = 'kpn-code';
      codeEl.textContent = meta.code;
      textWrap.append(nameEl, codeEl);

      // Status text is replaced by the icon buttons (power, plus one action button per row).
      main.append(pip, ico, textWrap);

      const ops = document.createElement('div');
      ops.className = 'kpn-row-ops';

      const idx = order.indexOf(id);
      const atTop = idx >= order.length - 1;
      const atBottom = idx <= 0;
      const belowSl = idx + 1 < order.length && order[idx + 1] === 'sl-m5';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'kpn-op' + (belowSl ? ' sl-guard' : '');
      upBtn.textContent = '↑';
      upBtn.disabled = atTop;
      upBtn.title = belowSl ? 'Record Player stays on top (click for details)' : 'Move ' + meta.name + ' up';
      upBtn.setAttribute('aria-label', 'Move ' + meta.name + ' up');
      upBtn.addEventListener('click', () => moveUnit(id, 1));

      const dnBtn = document.createElement('button');
      dnBtn.type = 'button';
      dnBtn.className = 'kpn-op' + (id === 'sl-m5' && !atBottom ? ' sl-guard' : '');
      dnBtn.textContent = '↓';
      dnBtn.disabled = atBottom;
      dnBtn.title = id === 'sl-m5' ? 'Record Player stays on top (click for details)' : 'Move ' + meta.name + ' down';
      dnBtn.setAttribute('aria-label', 'Move ' + meta.name + ' down');
      dnBtn.addEventListener('click', () => moveUnit(id, -1));

      const togBtn = document.createElement('button');
      togBtn.type = 'button';
      togBtn.className = 'kpn-tog on';
      togBtn.setAttribute('aria-pressed', 'true');
      togBtn.title = 'Remove ' + meta.name + ' from stack';
      togBtn.setAttribute('aria-label', 'Remove ' + meta.name + ' from stack');
      togBtn.textContent = '×';
      togBtn.classList.add('remove');
      togBtn.addEventListener('click', () => toggleUnit(id));

      ops.append(upBtn, dnBtn, togBtn);

      const pwrBtn = document.createElement('button');
      pwrBtn.type = 'button';
      pwrBtn.className = 'kpn-pwr';
      const pwrOn = !!st?.power;
      pwrBtn.dataset.on = pwrOn ? '1' : '0';
      pwrBtn.setAttribute('aria-pressed', pwrOn ? 'true' : 'false');
      const pwrLabel = (pwrOn ? 'Turn off ' : 'Turn on ') + meta.name;
      pwrBtn.title = pwrLabel;
      pwrBtn.setAttribute('aria-label', pwrLabel);
      pwrBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3.2v8.4"/><path d="M7.1 6.2a7.2 7.2 0 1 0 9.8 0"/></svg>';
      pwrBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        S()?.toggleUnitPower?.(id);
      });

      // One extra icon button per row: speaker mute for TV/Amp, play/pause for Radio/Cassette/Record Player.
      // The slot is always present so the power buttons stay in one aligned column.
      const actSlot = document.createElement('span');
      actSlot.className = 'kpn-act-slot';
      const act = srcApi.getUnitAction?.(id);
      if (act) {
        const actBtn = document.createElement('button');
        actBtn.type = 'button';
        actBtn.className = 'kpn-act kpn-act-' + act.kind;
        actBtn.dataset.active = act.active ? '1' : '0';
        actBtn.setAttribute('aria-pressed', act.active ? 'true' : 'false');
        actBtn.title = act.label;
        actBtn.setAttribute('aria-label', act.label);
        if (act.kind === 'mute') {
          actBtn.innerHTML = act.active
            ? '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path class="fill" d="M4 9.2h3.4L12 5.4v13.2l-4.6-3.8H4z"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5"/></svg>'
            : '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path class="fill" d="M4 9.2h3.4L12 5.4v13.2l-4.6-3.8H4z"/><path d="M15.2 9.2a4 4 0 0 1 0 5.6M17.8 6.8a7.4 7.4 0 0 1 0 10.4"/></svg>';
        } else {
          actBtn.innerHTML = act.active
            ? '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path class="fill" d="M7 5.5h3.4v13H7zM13.6 5.5H17v13h-3.4z"/></svg>'
            : '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path class="fill" d="M8 5.5l10.5 6.5L8 18.5z"/></svg>';
        }
        actBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          S()?.runUnitAction?.(id);
        });
        actSlot.append(actBtn);
      }

      row.append(main, actSlot, pwrBtn, ops);
      listEl.append(row);
    }
  }

  // Off-stack units: single-click toggle to add back
  const missing = [...ALL_UNITS].reverse().filter(id => !order.includes(id));
  offWrapEl.hidden = missing.length === 0;
  offListEl.innerHTML = '';
  for (const id of missing) {
    const meta = LABELS[id];
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'kpn-off-row';
    row.title = 'Add ' + meta.name + ' (' + meta.code + ') to stack (starts off)';
    row.setAttribute('aria-label', 'Add ' + meta.name + ' to stack');
    row.addEventListener('click', () => toggleUnit(id));

    const info = document.createElement('div');
    info.className = 'kpn-off-info';
    const num = document.createElement('span');
    num.className = 'kpn-off-num';
    num.setAttribute('aria-hidden', 'true');
    num.textContent = String(STACK_NUMBER[id] ?? '');
    const ico = document.createElement('span');
    ico.className = 'kpn-ico';
    ico.setAttribute('aria-hidden', 'true');
    ico.innerHTML = ICONS[id] || '';
    const nm = document.createElement('span');
    nm.className = 'kpn-name';
    nm.textContent = meta.name;
    const plus = document.createElement('span');
    plus.className = 'kpn-off-plus';
    plus.setAttribute('aria-hidden', 'true');
    plus.textContent = '+';
    const cd = document.createElement('span');
    cd.className = 'kpn-code';
    cd.textContent = meta.code;
    info.append(num, ico, nm, plus, cd);

    row.append(info);
    offListEl.append(row);
  }
  if (heldAt) listEl.querySelector('[data-unit="' + heldAt[0] + '"] .' + heldAt[1])?.focus({ preventScroll: true }); // keep the keyboard where it was

  updateRailAndHighlight();
}

function init() {
  buildNav();
  detectInView();
  render();
  updateRailWidth();

  let rafScroll = 0;
  addEventListener('scroll', () => {
    if (rafScroll) return;
    rafScroll = requestAnimationFrame(() => {
      rafScroll = 0;
      detectInView();
    });
  }, { passive: true });
  addEventListener('resize', () => { detectInView(); updateRailWidth(); }, { passive: true });

  const stage = document.getElementById('stage');
  if (stage) new MutationObserver(updateRailWidth).observe(stage, { attributes: true, attributeFilter: ['style'] });

  addEventListener('stack:state', render);
  addEventListener('stack:order', () => { detectInView(); render(); updateRailWidth(); });
  addEventListener('stack:nav-toggle', () => { clickSound('press'); setOpen(!isOpen); });
  addEventListener('stack:nav-open', e => {
    clickSound('press');
    setOpen(true);
    if (e.detail?.tips) setTipsOpen(true);
  });
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && isOpen) { clickSound('tick'); setOpen(false); }
  });

  addEventListener('pointerdown', e => {
    if (isOpen && navEl && !navEl.contains(e.target)) setOpen(false);
  }, true);

  setInterval(() => {
    if (isOpen) render();
    else updateRailAndHighlight();
  }, 650);
}

if (document.readyState === 'loading') addEventListener('DOMContentLoaded', init);
else init();

window.KPStackNav = {
  open: () => setOpen(true),
  close: () => setOpen(false),
  toggle: () => setOpen(!isOpen),
  openTips: () => { setOpen(true); setTipsOpen(true); },
  render,
  detectInView,
};
