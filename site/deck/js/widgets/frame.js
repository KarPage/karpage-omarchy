import { h, setChip } from '../util.js';

// Link frame: shows an allowed site in an iframe. Sites decide where they may be framed;
// karpage.app only allows https://apps.karpage.com, so anywhere else we show a link card instead.
export const meta = { title: 'Kar Page', serial: 'KP-0004', chip: true };
const ALLOW = ['karpage.app', 'www.karpage.app'];                 // must match frame-src in the CSP
const ANCESTORS = { 'karpage.app': ['https://apps.karpage.com'], 'www.karpage.app': ['https://apps.karpage.com'] };

export function mount(body, { cfg, panel }) {
  const st = panel.querySelector('.chip-st');
  panel.querySelector('.ttl').textContent = cfg.frame.label;
  let u; try { u = new URL(cfg.frame.url); } catch {}
  const open = () => window.open(cfg.frame.url, '_blank', 'noopener,noreferrer');
  const card = (title, text) => { body.append(h('div', { class: 'optin' }, h('h3', null, title), h('p', null, text), h('button', { class: 'kc', onclick: open }, 'Open ' + (u?.host || 'link') + ' ↗'), h('span', { class: 'fine' }, 'Iframe · allowlisted origins only'))); };
  if (!u || !ALLOW.includes(u.host)) { setChip(st, 'off', 'Link only'); card(cfg.frame.label, 'This site is not on the frame allowlist (CSP frame-src), so it opens in a new tab.'); return {}; }
  const anc = ANCESTORS[u.host];
  if (anc && !anc.includes(location.origin)) { setChip(st, 'off', 'Link only'); card(cfg.frame.label, `${u.host} only allows being embedded on ${anc.join(', ')}. On this copy the panel opens it in a new tab instead.`); return {}; }
  setChip(st, 'live', 'Embed'); panel.classList.add('embedded');   // 0.3.6: app fills the panel edge to edge, no header / gutters
  body.append(h('div', { class: 'framebox' }, h('iframe', { src: u.href, title: cfg.frame.label, loading: 'lazy', referrerpolicy: 'strict-origin-when-cross-origin', sandbox: 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox' })));
  return {};
}
