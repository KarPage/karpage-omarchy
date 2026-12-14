// Build mode: reorder / resize / add / remove components and edit zones, symbols, feeds, links.
import { h, $$, bus } from './util.js';
import { TYPES, DEFAULTS, THEMES, sanitize, exportJSON, importJSON, getFinnhubKey, setFinnhubKey } from './config.js';
import { FEED_TAGS } from './widgets/news.js';

const NAMES = { clock: ['Clock', 'Digital · date'], world: ['World clocks', 'Any IANA zone'], markets: ['Ticker tiles', 'Crypto · xStocks'], chart: ['Chart', 'Follows selection'], news: ['News ticker', 'Allowlisted feeds'], golf: ['Music station', 'YouTube · audio · Raptor'], x: ['X feed', 'Embed · opt-in'], frame: ['Link frame', 'Kar Page'], todo: ['Oma Year checks', 'Read-only reminders'] };
const FEED_NAMES = { bbc: 'BBC World', nyt: 'NYT World', guardian: 'Guardian World', aljazeera: 'Al Jazeera', npr: 'NPR', ars: 'Ars Technica', verge: 'The Verge', hn: 'Hacker News', techcrunch: 'TechCrunch', coindesk: 'CoinDesk', cointelegraph: 'Cointelegraph' };

export function openEditor(cfg0, apply, onClose, toast) {
  const cfg = structuredClone(cfg0);
  const portrait = matchMedia('(orientation: portrait)').matches;
  const wk = portrait ? 'pw' : 'w', hk = portrait ? 'ph' : 'h';
  const pane = h('div', { class: 'pane' });
  const tabs = ['Layout', 'Zones', 'Symbols', 'News', 'Links', 'System'];
  let tab = 'Layout';
  const tabBtns = tabs.map(t => h('button', { class: 'kc', 'aria-pressed': String(t === tab), onclick: () => { tab = t; tabBtns.forEach(b => b.setAttribute('aria-pressed', String(b.textContent === t))); draw(); } }, t));
  const file = h('input', { type: 'file', accept: 'application/json', hidden: true, onchange: async () => { try { Object.assign(cfg, await importJSON(file.files[0])); draw(); toast('Imported · press Done to apply'); } catch (e) { toast('Import failed · ' + e.message); } file.value = ''; } });
  const dlg = h('dialog', { 'aria-label': 'Build mode' },
    h('div', { class: 'ph' }, h('span', { class: 'ix' }, '+'), h('span', { class: 'ttl' }, 'Build mode · components'), h('span', { class: 'sp' }), h('span', { class: 'ser' }, (portrait ? 'PORTRAIT' : 'LANDSCAPE') + ' LAYOUT · SAVED ON THIS DEVICE')),
    h('div', { class: 'tabs' }, tabBtns), pane,
    h('div', { class: 'dfoot' },
      h('button', { class: 'kc', onclick: () => exportJSON(sanitize(cfg)) }, 'Export'),
      h('button', { class: 'kc', onclick: () => file.click() }, 'Import'), file,
      h('button', { class: 'kc danger', onclick: () => { if (confirm('Reset everything to the defaults?')) { Object.assign(cfg, structuredClone(DEFAULTS)); draw(); } } }, 'Reset'),
      h('span', { class: 'sp' }), 'Esc cancels',
      h('button', { class: 'kc', onclick: () => dlg.close() }, 'Cancel'),
      h('button', { class: 'kc on', onclick: () => { apply(sanitize(cfg)); dlg.close(); toast('Layout saved'); } }, 'Done')));
  dlg.addEventListener('close', () => { dlg.remove(); onClose(); });
  document.body.append(dlg);
  const btn = (label, fn, extra = {}) => h('button', { class: 'kc sm', onclick: () => { fn(); draw(); }, ...extra }, label);
  const field = (val, on, attrs = {}) => h('input', { class: 'fld', value: val ?? '', oninput: e => on(e.target.value), ...attrs });

  function draw() {
    const keepFocus = document.activeElement?.dataset?.k;
    if (tab === 'Layout') {
      const missing = TYPES.filter(t => !cfg.layout.some(l => l.t === t));
      const modes = [['auto', 'Auto'], ['center', 'Centre tile'], ['mobile', 'Phone'], ['standard', 'Standard']].map(([k, lab]) => btn(lab, () => { cfg.layoutMode = k; }, { 'aria-pressed': String((cfg.layoutMode || 'auto') === k), 'data-k': 'lm' + k }));
      pane.replaceChildren(
        h('h4', null, 'Layout mode'),
        h('div', { class: 'frow', style: { gridTemplateColumns: 'repeat(4, auto) 1fr' } }, ...modes, h('span', { class: 'note' }, 'Auto picks the near-square Centre tile layout when the window is roughly square (aspect 0.8–1.25); otherwise the standard wide / portrait layout.')),
        h('h4', null, 'On the deck · order = reading order (' + (portrait ? 'portrait' : 'landscape') + ' sizes)'),
        ...cfg.layout.map((l, i) => h('div', { class: 'lrow' }, h('span', { class: 'tidx' }, String(i + 1).padStart(2, '0')),
          h('span', { class: 'nm' }, h('b', null, NAMES[l.t][0]), h('span', null, NAMES[l.t][1])),
          h('span', { class: 'ctl' },
            btn('↑', () => i && cfg.layout.splice(i - 1, 0, cfg.layout.splice(i, 1)[0]), { 'aria-label': 'Move up', 'data-k': 'u' + i, disabled: !i }),
            btn('↓', () => i < cfg.layout.length - 1 && cfg.layout.splice(i + 1, 0, cfg.layout.splice(i, 1)[0]), { 'aria-label': 'Move down', 'data-k': 'd' + i, disabled: i === cfg.layout.length - 1 }),
            ' W', btn('−', () => l[wk] = Math.max(portrait ? 3 : 2, l[wk] - 1), { 'data-k': 'w-' + i }), String(l[wk]).padStart(2, '0'), btn('+', () => l[wk] = Math.min(12, l[wk] + 1), { 'data-k': 'w+' + i }),
            ' H', btn('−', () => l[hk] = Math.max(1, l[hk] - 1), { 'data-k': 'h-' + i }), String(l[hk]).padStart(2, '0'), btn('+', () => l[hk] = Math.min(10, l[hk] + 1), { 'data-k': 'h+' + i }),
            btn('✕', () => cfg.layout.splice(i, 1), { 'aria-label': 'Remove ' + NAMES[l.t][0], class: 'kc sm danger', 'data-k': 'x' + i })))),
        h('h4', null, 'Add a component'),
        missing.length ? h('div', { class: 'optin row', style: { padding: 0, margin: 0, maxWidth: 'none', flexDirection: 'row', flexWrap: 'wrap' } }, missing.map(t => btn('+ ' + NAMES[t][0], () => cfg.layout.push({ ...DEFAULTS.layout.find(d => d.t === t) })))) : h('p', { class: 'note' }, 'Every component is on the deck.'),
        h('p', { class: 'note' }, 'Coming later: to-dos · reminders · calendar (ICS) · your own widget (plugin API).'));
    } else if (tab === 'Zones') {
      pane.replaceChildren(h('h4', null, 'World clocks · up to 12 · IANA time zone names (e.g. Europe/Sofia)'),
        ...cfg.zones.map((z, i) => h('div', { class: 'frow', style: { gridTemplateColumns: '1.5rem 1fr 1.4fr auto auto auto auto' } }, h('span', { class: 'tidx' }, String(i + 1).padStart(2, '0')),
          field(z.label, v => z.label = v, { 'aria-label': 'City label', maxlength: 24 }), field(z.tz, v => z.tz = v.trim(), { 'aria-label': 'Time zone', list: 'tzlist' }),
          h('label', { class: 'ck' }, h('input', { type: 'checkbox', checked: z.friend, onchange: e => z.friend = e.target.checked }), 'Friend'),
          btn('↑', () => i && cfg.zones.splice(i - 1, 0, cfg.zones.splice(i, 1)[0]), { disabled: !i }), btn('↓', () => cfg.zones.splice(i + 1, 0, cfg.zones.splice(i, 1)[0]), { disabled: i === cfg.zones.length - 1 }), btn('✕', () => cfg.zones.splice(i, 1), { class: 'kc sm danger' }))),
        cfg.zones.length < 12 ? btn('+ Add zone', () => cfg.zones.push({ label: 'UTC', tz: 'UTC', friend: false })) : null,
        h('datalist', { id: 'tzlist' }, (Intl.supportedValuesOf?.('timeZone') || []).map(z => h('option', { value: z }))),
        h('p', { class: 'note' }, 'Invalid zones are dropped when you press Done. Local time comes from this device.'));
    } else if (tab === 'Symbols') {
      pane.replaceChildren(h('h4', null, 'Ticker tiles · Kraken pairs (e.g. BTC/USD, ETH/EUR, NVDAx/USD for tokenized stocks)'),
        ...cfg.symbols.map((s, i) => h('div', { class: 'frow', style: { gridTemplateColumns: '1.5rem .7fr 1fr 1fr auto auto auto auto' } }, h('span', { class: 'tidx' }, String(i + 1).padStart(2, '0')),
          field(s.sym, v => s.sym = v.toUpperCase(), { 'aria-label': 'Symbol', maxlength: 8 }), field(s.name, v => s.name = v, { 'aria-label': 'Name', maxlength: 24 }), field(s.pair, v => { s.pair = v.trim(); s.stock = /x\//.test(s.pair); }, { 'aria-label': 'Kraken pair' }),
          h('label', { class: 'ck' }, h('input', { type: 'checkbox', checked: s.stock, onchange: e => s.stock = e.target.checked }), 'xStock'),
          btn('↑', () => i && cfg.symbols.splice(i - 1, 0, cfg.symbols.splice(i, 1)[0]), { disabled: !i }), btn('↓', () => cfg.symbols.splice(i + 1, 0, cfg.symbols.splice(i, 1)[0]), { disabled: i === cfg.symbols.length - 1 }), btn('✕', () => cfg.symbols.splice(i, 1), { class: 'kc sm danger' }))),
        cfg.symbols.length < 16 ? btn('+ Add symbol', () => cfg.symbols.push({ sym: 'DOGE', name: 'Dogecoin', pair: 'DOGE/USD', stock: false })) : null,
        h('p', { class: 'note' }, 'xStocks are Kraken tokenized stocks: they trade 24/7 and track the share price, but are not official exchange quotes. Real quotes with your own free Finnhub key: optional, entered here and kept on this device only.'),
        h('div', { class: 'frow', style: { gridTemplateColumns: '10rem 1fr' } }, h('span', { class: 'note' }, 'Finnhub key (optional)'), h('input', { class: 'fld', type: 'password', autocomplete: 'off', spellcheck: 'false', value: getFinnhubKey(), placeholder: 'Free key from finnhub.io · stays on this device, never exported', onchange: e => { setFinnhubKey(e.target.value); bus.emit('finnhub'); } })));
    } else if (tab === 'News') {
      pane.replaceChildren(h('h4', null, 'Feeds · up to 8 · fetched by the tiny news proxy (allowlist only)'),
        h('div', { class: 'frow', style: { gridTemplateColumns: 'repeat(3, 1fr)' } }, Object.keys(FEED_TAGS).map(id => h('label', { class: 'ck' }, h('input', { type: 'checkbox', checked: cfg.feeds.includes(id), onchange: e => { cfg.feeds = e.target.checked ? [...new Set([...cfg.feeds, id])].slice(0, 8) : cfg.feeds.filter(f => f !== id); } }), FEED_NAMES[id] + ' · ' + FEED_TAGS[id]))),
        h('div', { class: 'frow', style: { gridTemplateColumns: '10rem 1fr' } }, h('span', { class: 'note' }, 'Proxy URL'), field(cfg.newsProxy, v => cfg.newsProxy = v.trim(), { 'aria-label': 'News proxy URL' })),
        h('p', { class: 'note' }, 'Default /api/rss (same site). Self-hosters can point this at their own copy of api/rss.js.'));
    } else if (tab === 'Links') {
      pane.replaceChildren(h('h4', null, 'Link frame'),
        h('div', { class: 'frow', style: { gridTemplateColumns: '10rem 1fr 1fr' } }, h('span', { class: 'note' }, 'Label · URL'), field(cfg.frame.label, v => cfg.frame.label = v, { maxlength: 24 }), field(cfg.frame.url, v => cfg.frame.url = v.trim(), { 'aria-label': 'Frame URL' })),
        h('h4', null, 'X feed (third-party, opt-in)'),
        h('div', { class: 'frow', style: { gridTemplateColumns: '10rem 1fr auto' } }, h('span', { class: 'note' }, 'Account @'), field(cfg.x.handle, v => cfg.x.handle = v.replace(/^@/, '').trim(), { maxlength: 15 }), h('label', { class: 'ck' }, h('input', { type: 'checkbox', checked: cfg.x.enabled, onchange: e => cfg.x.enabled = e.target.checked }), 'Load X widget')),
        h('h4', null, 'OmaRaptor bridge (Omarchy package only)'),
        h('div', { class: 'frow', style: { gridTemplateColumns: '10rem auto 1fr 1fr' } }, h('span', { class: 'note' }, 'Bridge'),
          h('label', { class: 'ck' }, h('input', { type: 'checkbox', checked: cfg.bridge.mode !== 'off', onchange: e => cfg.bridge.mode = e.target.checked ? 'auto' : 'off' }), 'Auto-detect'),
          field(cfg.bridge.url, v => cfg.bridge.url = v.trim(), { placeholder: 'http://127.0.0.1:5179 (hosted deck only)' }), field(cfg.bridge.token, v => cfg.bridge.token = v.trim(), { placeholder: 'Token (hosted deck only)', type: 'password' })),
        h('p', { class: 'note' }, 'The local package finds the bridge by itself. Only the hosted apps.karpage.com deck needs the URL and token from ~/.config/omakardeck/bridge.token.'));
    } else {
      pane.replaceChildren(h('h4', null, 'Theme'), h('div', { class: 'optin row', style: { padding: 0, margin: 0, maxWidth: 'none', flexDirection: 'row' } }, THEMES.map(t => h('button', { class: 'kc', 'aria-pressed': String(cfg.theme === t), onclick: () => { cfg.theme = t; document.documentElement.dataset.theme = t; draw(); } }, t))),
        h('h4', null, 'Clock'),
        h('div', { class: 'frow', style: { gridTemplateColumns: 'repeat(4, auto) 1fr' } },
          h('label', { class: 'ck' }, h('input', { type: 'checkbox', checked: cfg.clock.hour12, onchange: e => cfg.clock.hour12 = e.target.checked }), '12-hour'),
          h('label', { class: 'ck' }, h('input', { type: 'checkbox', checked: cfg.clock.seconds, onchange: e => cfg.clock.seconds = e.target.checked }), 'Seconds'),
          h('label', { class: 'ck' }, h('input', { type: 'checkbox', checked: cfg.clock.blink, onchange: e => cfg.clock.blink = e.target.checked }), 'Blink colon'),
          h('label', { class: 'ck' }, h('input', { type: 'checkbox', checked: cfg.wakeLock, onchange: e => cfg.wakeLock = e.target.checked }), 'Keep screen awake')),
        h('h4', null, 'Data sources'),
        h('p', { class: 'note' }, 'Kraken public WebSocket + OHLC (prices, no key) · your news proxy (headlines) · YouTube (only when you play a YouTube link) · X (only if you enable it) · OmaRaptor bridge (127.0.0.1, package only). Nothing else. No analytics.'));
    }
    if (keepFocus) $$('[data-k]', pane).find(b => b.dataset.k === keepFocus && !b.disabled)?.focus();
  }
  draw();
  dlg.showModal();
  tabBtns[0].focus();
}
