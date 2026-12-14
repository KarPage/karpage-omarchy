// OmaKarDeck 0.6.2 · macro calendar for the market tape. Static table, no network. Past dates drop out by themselves.
// FOMC: decision day (second day of each meeting), federalreserve.gov/monetarypolicy/fomccalendars.htm (page updated 2026-12-09). HIGH.
// CPI and jobs (NFP): bls.gov/schedule/news_release/cpi.htm and empsit.htm. HIGH.
// PCE (Personal Income and Outlays) and GDP: BEA release schedule, apps.bea.gov/API/signup/release_dates.json (updated 2026-12-10). MED.
// Dates are US Eastern calendar days.
const FOMC = '2026-12-09 2027-01-27 2027-03-17 2027-04-28 2027-06-09 2027-07-28 2027-09-15 2027-10-27 2027-11-17'.split(' ');
const CPI = '2026-12-10 2027-01-13 2027-02-11 2027-03-10 2027-04-13 2027-05-12 2027-06-10 2027-07-14 2027-08-11 2027-09-14 2027-10-14 2027-11-10 2027-12-10'.split(' ');
const NFP = '2026-12-04 2027-01-08 2027-02-05 2027-03-05 2027-04-02 2027-05-07 2027-06-04 2027-07-02 2027-08-06 2027-09-03 2027-10-08 2027-11-05 2027-12-03'.split(' ');
const PCE = '2026-12-23 2027-01-28 2027-02-25 2027-03-31 2027-04-29 2027-05-27 2027-06-25 2027-07-29 2027-08-25 2027-09-30 2027-10-28 2027-11-24 2027-12-22'.split(' ');
const GDP = PCE;   // BEA releases GDP on the same mornings as Personal Income and Outlays in this schedule
const KINDS = [['FOMC', FOMC, 'HIGH'], ['CPI', CPI, 'HIGH'], ['NFP', NFP, 'HIGH'], ['PCE', PCE, 'MED'], ['GDP', GDP, 'MED']];
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const dayNum = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
// Next n events from today (US Eastern) on, soonest first: [{ k, date, label: 'JAN 27', days, impact }]
export function nextEvents(n = 4, now = Date.now()) {
  const today = fmt.format(now), t0 = dayNum(today), out = [];
  for (const [k, list, impact] of KINDS) for (const date of list) if (date >= today) {
    const u = new Date(dayNum(date) * 864e5);
    out.push({ k, date, label: MON[u.getUTCMonth()] + ' ' + u.getUTCDate(), days: dayNum(date) - t0, impact });
  }
  return out.sort((a, b) => a.days - b.days || KINDS.findIndex(x => x[0] === a.k) - KINDS.findIndex(x => x[0] === b.k)).slice(0, n);
}
export const countdown = d => d <= 0 ? 'TODAY' : d === 1 ? 'TMRW' : d + 'D';
