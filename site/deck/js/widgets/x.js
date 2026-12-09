import { h, setChip } from '../util.js';

// Opt-in only. Nothing from X loads until the user presses ENABLE (saved in config).
export const meta = { title: 'X · feed', serial: 'X-0003', chip: true };
let scriptP;
function loadWidgets() {
  return scriptP ||= new Promise((res, rej) => {
    const s = h('script', { src: 'https://platform.twitter.com/widgets.js', async: true, charset: 'utf-8' });
    s.onload = () => res(window.twttr); s.onerror = () => { scriptP = null; rej(new Error('blocked')); };
    document.head.append(s);
  });
}
export function mount(body, { cfg, panel, save }) {
  const st = panel.querySelector('.chip-st');
  const handle = cfg.x.handle;
  // x.com forbids framing, so the signed-in X (home feed, reply, post) lives in its own small window; it keeps this browser profile's X login.
  const openXWin = () => window.open('https://x.com/home', 'omakardeck-x', 'popup=yes,width=520,height=940,noopener,noreferrer');
  const openX = () => window.open('https://x.com/' + encodeURIComponent(handle), '_blank', 'noopener,noreferrer');
  if (!cfg.x.enabled) {
    setChip(st, 'off', 'Off · opt-in');
    body.append(h('div', { class: 'optin' },
      h('h3', null, 'X feed is off'),
      h('p', null, 'Turning it on loads X’s own timeline widget for @' + handle + '. That is third-party code from X, which can set X cookies and track this page. It may only show posts if you are signed in to X in this browser.'),
      h('div', { class: 'row' },
        h('button', { class: 'kc warn', onclick: () => { cfg.x.enabled = true; save(true); } }, 'Enable X feed'),
        h('button', { class: 'kc', onclick: openX }, 'Open x.com ↗')),
      h('span', { class: 'fine' }, 'Change the account in build mode (E → LINKS)')));
    return {};
  }
  setChip(st, 'connecting', 'Loading X');
  const host = h('div', { class: 'xhost' });
  body.append(host, h('div', { class: 'xfoot' }, h('span', null, 'X embed · third-party · opt-in'), h('button', { title: 'x.com cannot be embedded (X-Frame-Options: SAMEORIGIN). Opens a small X window that uses this browser profile, so you stay signed in there.', onclick: openXWin }, 'Open X window'), h('button', { onclick: () => { cfg.x.enabled = false; save(true); } }, 'Turn off')));
  host.append(h('a', { class: 'twitter-timeline', href: 'https://twitter.com/' + handle, 'data-theme': 'dark', 'data-chrome': 'noheader nofooter noborders transparent', 'data-dnt': 'true' }, 'Posts by @' + handle));
  let done = false;
  loadWidgets().then(tw => tw?.widgets?.load(host)).catch(() => {});
  const t = setTimeout(() => {
    if (host.querySelector('iframe')) { done = true; setChip(st, 'live', 'X embed'); return; }
    setChip(st, 'error', 'X did not load');
    host.replaceChildren(h('div', { class: 'optin' }, h('h3', null, 'X didn’t load'),
      h('p', null, 'X’s widget was blocked or showed nothing. Sign in to X in this browser, or allow third-party cookies for x.com, then reload.'),
      h('button', { class: 'kc', onclick: openX }, 'Open x.com ↗')));
  }, 9000);
  return { unmount() { clearTimeout(t); } };
}
