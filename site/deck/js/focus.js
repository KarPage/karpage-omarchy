// OmaKarDeck 0.6.5 · market-tape focus: pure helpers (no DOM) shared by js/tape.js and tests/focus.test.mjs.
// Market focus (NY | EU | HK) decides which market owns the main frame tint + the full-size session section; the other two shrink into the compact WORLD group.
// Symbol focus (a 04 MARKETS row) refocuses the whole bar on that symbol: price, change, a full stat set, and the session it trades in.

export const num = (v, d = 2) => v == null || !isFinite(v) ? '--' : v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
export const sgn = p => p == null || !isFinite(p) ? '--' : (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p).toFixed(2) + '%';
export const fin = v => typeof v === 'number' && isFinite(v);

import { session, europeState } from './session.js';

export const MARKETS = ['NY', 'EU', 'HK'];
const GROUPS = { NY: ['NYSE'], EU: ['LSE', 'XETRA'], HK: ['HKEX'] };
const NAME = { NY: 'NYSE', EU: 'EU', HK: 'HK' }, TAG = { NY: 'NYSE', EU: 'LDN·FRA', HK: 'HK' }, EX = { LSE: 'LDN', XETRA: 'FRA' };
export const REGIONAL = { FTSE: '^FTSE', DAX: '^GDAXI', HSI: '^HSI' };
export const REGION_ITEMS = { NY: [], EU: ['FTSE', 'DAX'], HK: ['HSI'] };
export const SOON_MS = 5 * 60000;   // final stretch before a state change: the segment and tag flash
export const WARN_MS = 30 * 60000;  // 0.7.6: NYSE only, regular session open: calm amber from 30 min before the close until SOON_MS takes over
export const STATE_COLOR = { open: '#2dff7a', pre: '#ffc23a', after: '#ffc23a', lunch: '#ffc23a', closed: '#c8584e' };

// frame slots: the focused market owns the main (left two-thirds) slot; the other two take the right-end slots (top, bottom) in NY, EU, HK order
export function slots(m) { const f = MARKETS.includes(m) ? m : 'NY'; const [a, b] = MARKETS.filter(k => k !== f); return { m: f, a, b }; }

// pinned block of one market at an instant: name / tag, state words (full for the big left block, short for the corner tags), tone (frame state colour),
// the next change { end, verb } for the live countdown. Europe merges LSE + XETRA; when they differ it shows both states and counts to the earlier change.
const sesText = x => x.note ? x.label + ' · ' + x.note : x.label;
const word = x => x.label.split(' · ')[0];
export function marketInfo(m, now = Date.now()) {
  m = MARKETS.includes(m) ? m : 'NY';
  const ss = GROUPS[m].map(id => session(id, now)), a = ss[0], same = ss.every(x => x.state === a.state), first = ss.reduce((x, y) => y.end < x.end ? y : x);
  const both = f => ss.map(x => EX[x.id] + ' ' + f(x)).join(' · ');
  return { m, name: NAME[m], tag: TAG[m], tone: m === 'EU' ? europeState(now) : a.state,
    full: same ? sesText(a) : both(word), short: same ? word(a) : both(word), verb: first.verb.replace('ENDS IN', 'AH ENDS IN'), end: first.end,
    next: m === 'EU' ? europeState(first.end + 1000) : first.to, soon: first.end - now <= SOON_MS, closing: m === 'NY' && a.state === 'open' };
}
// live countdown, T-minus style with a leading minus: −mm:ss under one hour, otherwise −7H25M (hms: −8:25:04 for the big block)
const p2 = n => String(n).padStart(2, '0');
export function cd(ms, hms = false) {
  const t = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(t / 3600), mm = Math.floor(t % 3600 / 60), ss = t % 60;
  return '−' + (h < 1 ? p2(mm) + ':' + p2(ss) : hms ? h + ':' + p2(mm) + ':' + p2(ss) : h + 'H' + p2(mm) + 'M');
}

// Yahoo symbol of a 04 MARKETS row (crypto trades as XXX-USD, share classes use a dash); BTC keeps the tape's own stats
export const yahooSym = f => f.src === 'yahoo' || f.src === 'ystock' ? f.pair : f.stock ? f.sym.replace(/\./g, '-') : f.sym + '-USD';
export const wantY = (m, f) => f ? (f.sym === 'BTC' ? [] : [f.y]) : REGION_ITEMS[m].map(k => REGIONAL[k]);
// quote keys of the loop in order: a symbol focus shows only that symbol; a regional focus puts its indices first
export const itemKeys = (m, f, base) => f ? ['@'] : [...REGION_ITEMS[m], ...base];
// second click on the focused row returns to the default bar
export const toggleSym = (cur, f) => cur && cur.sym === f.sym ? null : f;

// full stat set for a focused symbol: [{ lab, val, tone }]; a stat that is missing hides its cell
export function focusCells(p, s, crypto) {
  const out = []; if (!fin(p) || !s) return out;
  const d = v => v >= 1000 ? 0 : v >= 1 ? 2 : 4;
  const maPct = fin(s.ma) && s.ma > 0 ? (p / s.ma - 1) * 100 : null, athPct = fin(s.ath) && s.ath > 0 ? (p / s.ath - 1) * 100 : null;
  if (maPct != null) out.push({ lab: (s.maKind || '200D') + ' MA', val: num(s.ma, d(s.ma)) + ' ' + sgn(maPct), tone: maPct >= 0 ? 'up' : 'dn' });
  if (athPct != null) out.push({ lab: 'ATH ' + num(s.ath, d(s.ath)), val: athPct > -0.05 ? '0.00%' : sgn(athPct), tone: athPct > -0.05 ? 'hot' : athPct > -10 ? 'up' : athPct > -20 ? 'warn' : 'dn' });
  if (fin(s.hi52) && fin(s.lo52) && s.hi52 > s.lo52) {
    const pos = Math.max(0, Math.min(100, (p - s.lo52) / (s.hi52 - s.lo52) * 100));
    out.push({ lab: '52W RANGE', val: num(s.lo52, d(s.lo52)) + '–' + num(s.hi52, d(s.hi52)), tone: 'dim' });
    out.push({ lab: '52W POS', val: Math.round(pos) + '%', tone: pos >= 50 ? 'up' : 'dn' });
  }
  if (crypto && maPct != null) out.push({ lab: 'CYCLE', val: athPct != null && athPct >= -5 ? 'ATH ZONE' : maPct < 0 ? 'BEAR' : 'BULL', tone: athPct != null && athPct >= -5 ? 'hot' : maPct < 0 ? 'dn' : 'up' });
  else if (!crypto && athPct != null) out.push({ lab: 'REGIME', val: athPct > -10 ? 'BULL' : athPct > -20 ? 'CORRECTION' : 'BEAR', tone: athPct > -10 ? 'up' : athPct > -20 ? 'warn' : 'dn' });
  return out;
}
