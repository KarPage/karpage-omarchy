// 0.6.20: NYMEX WTI crude (CL) front-month contract, computed from the exchange rule (NYMEX ch. 200, 200102.F).
// Trading ends on the 3rd business day before the 25th calendar day of the month before delivery; if that 25th is not a business day,
// the 3rd business day before the last business day preceding it. Business days skip weekends and NYMEX full-day closures (New Year's Day, Good Friday, Christmas).
const CODES = 'FGHJKMNQUVXZ', MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const DAY = 86400000;
const iso = t => new Date(t).toISOString().slice(0, 10);
const easter = y => { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), hh = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - hh - k) % 7, m = Math.floor((a + 11 * hh + 22 * l) / 451); const mo = Math.floor((hh + l - 7 * m + 114) / 31), da = (hh + l - 7 * m + 114) % 31 + 1; return Date.UTC(y, mo - 1, da); };
const hol = new Map();
function holidays(y) {
  if (!hol.has(y)) { const s = new Set([iso(Date.UTC(y, 0, 1)), iso(easter(y) - 2 * DAY)]);
    // Christmas: Dec 25, or Friday Dec 24 when the 25th is a Saturday
    const x = Date.UTC(y, 11, 25); s.add(iso(new Date(x).getUTCDay() === 6 ? x - DAY : x)); hol.set(y, s); }
  return hol.get(y);
}
const biz = t => { const d = new Date(t).getUTCDay(); return d !== 0 && d !== 6 && !holidays(new Date(t).getUTCFullYear()).has(iso(t)); };
const prevBiz = t => { do { t -= DAY; } while (!biz(t)); return t; };
// last trading day (UTC midnight ms) of the CL contract delivered in month mi (0-11) of year y
export function clLastTrade(y, mi) {
  let py = y, pm = mi - 1; if (pm < 0) { pm = 11; py--; }
  const d25 = Date.UTC(py, pm, 25);
  let t = biz(d25) ? d25 : prevBiz(d25);
  for (let i = 0; i < 3; i++) t = prevBiz(t);
  return t;
}
// today's date in New York as UTC midnight ms
const nyDay = now => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(now).map(x => [x.type, x.value])); return Date.UTC(+p.year, +p.month - 1, +p.day); };
// front month as of now: the nearest delivery month whose last trading day has not passed (it stays front through its last trading day)
export function clFront(now = new Date()) {
  const today = nyDay(now), d = new Date(today);
  for (let k = 0; k < 4; k++) {
    const mi = (d.getUTCMonth() + k) % 12, y = d.getUTCFullYear() + Math.floor((d.getUTCMonth() + k) / 12);
    const lt = clLastTrade(y, mi);
    if (lt >= today) return { code: 'CL' + CODES[mi] + String(y).slice(-2), mon: MON[mi] + " '" + String(y).slice(-2), last: iso(lt), days: Math.round((lt - today) / DAY) };
  }
  return null;
}
