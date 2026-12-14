// OmaKarDeck 0.6.4 · exchange session engine for the market tape. One generic engine + one config per exchange. Static tables, no network.
// All time math runs in the exchange's own timezone through Intl (DST-safe), so the US / EU DST offset gaps are handled.
// state: 'open' (green) · 'pre' | 'after' | 'lunch' (amber) · 'closed' (dim red).
// Sources (official):
//   NYSE  nyse.com/markets/hours-calendars. PRE 4:00–9:30, OPEN 9:30–16:00, AFTER 16:00–20:00 ET; early close 13:00, late session ends 17:00.
//   HKEX  hkex.com.hk trading hours (securities market) + HKEX Calendar. Pre-open 9:00–9:30, morning 9:30–12:00, afternoon 13:00–16:00 HKT.
//         Half days (eves of Christmas, New Year, Lunar New Year): no afternoon session, closes at 12:00.
//   LSE   londonstockexchange.com business days + Millennium Exchange business parameters. SETS continuous 8:00–16:30 London; half days close 12:30.
//   XETRA cashmarket.deutsche-boerse.com continuous trading + trading calendars 2026 / 2027. 9:00–17:30 Frankfurt; 30 Dec 2026 early close (closing auction from 14:00).
const NYSE = {
  id: 'NYSE', tz: 'America/New_York', start: 240,
  hol: {
    '2026-01-01': "NEW YEAR'S", '2026-01-19': 'MLK DAY', '2026-02-16': "WASHINGTON'S BIRTHDAY", '2026-04-03': 'GOOD FRIDAY', '2026-05-25': 'MEMORIAL DAY',
    '2026-06-19': 'JUNETEENTH', '2026-07-03': 'INDEPENDENCE DAY', '2026-09-07': 'LABOR DAY', '2026-11-26': 'THANKSGIVING', '2026-12-25': 'CHRISTMAS',
    '2027-01-01': "NEW YEAR'S", '2027-01-18': 'MLK DAY', '2027-02-15': "WASHINGTON'S BIRTHDAY", '2027-03-26': 'GOOD FRIDAY', '2027-05-31': 'MEMORIAL DAY',
    '2027-06-18': 'JUNETEENTH', '2027-07-05': 'INDEPENDENCE DAY', '2027-09-06': 'LABOR DAY', '2027-11-25': 'THANKSGIVING', '2027-12-24': 'CHRISTMAS',
  },
  half: { '2026-11-27': 'EARLY CLOSE 1:00 PM', '2026-12-24': 'EARLY CLOSE 1:00 PM', '2027-11-26': 'EARLY CLOSE 1:00 PM' },
  day: half => [[0, 240, 'closed', 'CLOSED', 'PRE-MKT IN'], [240, 570, 'pre', 'PRE-MARKET', 'OPENS IN'],
    half ? [570, 780, 'open', 'OPEN', 'CLOSES IN'] : [570, 960, 'open', 'OPEN', 'CLOSES IN'],
    half ? [780, 1020, 'after', 'AFTER-HOURS', 'ENDS IN'] : [960, 1200, 'after', 'AFTER-HOURS', 'ENDS IN'],
    [half ? 1020 : 1200, 1440, 'closed', 'CLOSED', 'PRE-MKT IN']],
};
const HKEX = {
  id: 'HKEX', tz: 'Asia/Hong_Kong', start: 540,
  hol: {
    '2026-01-01': "NEW YEAR'S", '2026-02-17': 'LUNAR NEW YEAR', '2026-02-18': 'LUNAR NEW YEAR', '2026-02-19': 'LUNAR NEW YEAR', '2026-04-03': 'GOOD FRIDAY',
    '2026-04-06': 'CHING MING', '2026-04-07': 'EASTER MONDAY', '2026-05-01': 'LABOUR DAY', '2026-05-25': "BUDDHA'S BIRTHDAY", '2026-06-19': 'TUEN NG',
    '2026-07-01': 'HKSAR DAY', '2026-09-26': 'MID-AUTUMN', '2026-10-01': 'NATIONAL DAY', '2026-10-19': 'CHUNG YEUNG', '2026-12-25': 'CHRISTMAS', '2026-12-26': 'BOXING DAY',
    '2027-01-01': "NEW YEAR'S", '2027-02-08': 'LUNAR NEW YEAR', '2027-02-09': 'LUNAR NEW YEAR', '2027-03-26': 'GOOD FRIDAY', '2027-03-29': 'EASTER MONDAY',
    '2027-04-05': 'CHING MING', '2027-05-13': "BUDDHA'S BIRTHDAY", '2027-06-09': 'TUEN NG', '2027-07-01': 'HKSAR DAY', '2027-09-16': 'MID-AUTUMN',
    '2027-10-01': 'NATIONAL DAY', '2027-10-08': 'CHUNG YEUNG', '2027-12-27': 'CHRISTMAS',
  },
  half: { '2026-02-16': 'HALF DAY', '2026-12-24': 'HALF DAY', '2026-12-31': 'HALF DAY', '2027-02-05': 'HALF DAY', '2027-12-24': 'HALF DAY', '2027-12-31': 'HALF DAY' },
  day: half => [[0, 540, 'closed', 'CLOSED', 'PRE-OPEN IN'], [540, 570, 'pre', 'PRE-OPEN', 'OPENS IN'], [570, 720, 'open', 'OPEN', half ? 'CLOSES IN' : 'LUNCH IN'],
    ...(half ? [[720, 1440, 'closed', 'CLOSED', 'PRE-OPEN IN']] : [[720, 780, 'lunch', 'LUNCH BREAK', 'REOPENS IN'], [780, 960, 'open', 'OPEN', 'CLOSES IN'], [960, 1440, 'closed', 'CLOSED', 'PRE-OPEN IN']])],
};
const LSE = {
  id: 'LSE', tz: 'Europe/London', start: 480,
  // LSE's business-days page lists from 24 Dec 2026 on; the earlier 2026 closures are the England & Wales bank holidays (gov.uk/bank-holidays).
  hol: {
    '2026-01-01': "NEW YEAR'S", '2026-04-03': 'GOOD FRIDAY', '2026-04-06': 'EASTER MONDAY', '2026-05-04': 'MAY BANK HOLIDAY', '2026-05-25': 'SPRING BANK HOLIDAY',
    '2026-08-31': 'SUMMER BANK HOLIDAY', '2026-12-25': 'CHRISTMAS', '2026-12-28': 'BOXING DAY',
    '2027-01-01': "NEW YEAR'S", '2027-03-26': 'GOOD FRIDAY', '2027-03-29': 'EASTER MONDAY', '2027-05-03': 'MAY BANK HOLIDAY', '2027-05-31': 'SPRING BANK HOLIDAY',
    '2027-08-30': 'SUMMER BANK HOLIDAY', '2027-12-27': 'CHRISTMAS', '2027-12-28': 'BOXING DAY',
  },
  half: { '2026-12-24': 'EARLY CLOSE 12:30 PM', '2026-12-31': 'EARLY CLOSE 12:30 PM', '2027-12-24': 'EARLY CLOSE 12:30 PM', '2027-12-31': 'EARLY CLOSE 12:30 PM' },
  day: half => [[0, 480, 'closed', 'CLOSED', 'OPENS IN'], half ? [480, 750, 'open', 'OPEN', 'CLOSES IN'] : [480, 990, 'open', 'OPEN', 'CLOSES IN'], [half ? 750 : 990, 1440, 'closed', 'CLOSED', 'OPENS IN']],
};
const XETRA = {
  id: 'XETRA', tz: 'Europe/Berlin', start: 540,
  // 24 and 31 Dec are "settlement days" with no trading. 2027 calendar marks 6, 17, 27 May and 30 Dec "trading hours may differ" without times: treated as normal days.
  hol: {
    '2026-01-01': "NEW YEAR'S", '2026-04-03': 'GOOD FRIDAY', '2026-04-06': 'EASTER MONDAY', '2026-05-01': 'LABOUR DAY', '2026-12-24': 'CHRISTMAS EVE', '2026-12-25': 'CHRISTMAS', '2026-12-31': "NEW YEAR'S EVE",
    '2027-01-01': "NEW YEAR'S", '2027-03-26': 'GOOD FRIDAY', '2027-03-29': 'EASTER MONDAY', '2027-12-24': 'CHRISTMAS EVE', '2027-12-31': "NEW YEAR'S EVE",
  },
  half: { '2026-12-30': 'EARLY CLOSE 2:00 PM' },
  day: half => [[0, 540, 'closed', 'CLOSED', 'OPENS IN'], half ? [540, 840, 'open', 'OPEN', 'CLOSES IN'] : [540, 1050, 'open', 'OPEN', 'CLOSES IN'], [half ? 840 : 1050, 1440, 'closed', 'CLOSED', 'OPENS IN']],
};
export const EXCHANGES = { NYSE, HKEX, LSE, XETRA };

const fmts = {};
const pad = n => String(n).padStart(2, '0');
const key = (y, m, d) => y + '-' + pad(m) + '-' + pad(d);
// wall clock of an instant in tz: { y, m, d, min, sec, k }
function local(tz, ms) {
  const f = fmts[tz] ||= new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const o = {}; for (const p of f.formatToParts(ms)) o[p.type] = p.value;
  const y = +o.year, m = +o.month, d = +o.day;
  return { y, m, d, min: +o.hour * 60 + +o.minute, sec: +o.second, k: key(y, m, d) };
}
const dow = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
const trading = (x, y, m, d) => { const w = dow(y, m, d); return w !== 0 && w !== 6 && !x.hol[key(y, m, d)]; };
// instant of a wall-clock minute on a calendar day in tz (converges on the zone offset)
function at(tz, y, m, d, min) {
  const want = Date.UTC(y, m - 1, d, 0, min); let t = want;
  for (let i = 0; i < 3; i++) { const e = local(tz, t); t += want - Date.UTC(e.y, e.m - 1, e.d, 0, e.min, e.sec); }
  return t;
}
function nextDay(y, m, d) { const u = new Date(Date.UTC(y, m - 1, d + 1)); return [u.getUTCFullYear(), u.getUTCMonth() + 1, u.getUTCDate()]; }
// start of the first session on the next trading day after (y, m, d)
function nextStart(x, y, m, d) { for (let i = 0; i < 12; i++) { [y, m, d] = nextDay(y, m, d); if (trading(x, y, m, d)) return at(x.tz, y, m, d, x.start); } }
const dur = ms => { const t = Math.max(1, Math.ceil(ms / 60000)), hh = Math.floor(t / 60), mm = t % 60; return hh ? hh + 'H' + (mm ? ' ' + mm + 'M' : '') : mm + 'M'; };

// Session of exchange id at an instant: { id, state, label, next: 'PRE-MKT IN 2H 5M', verb: 'PRE-MKT IN', end: ms of the next change, note: '' | 'EARLY CLOSE 1:00 PM' | 'HALF DAY' }
export function session(id, now = Date.now(), deep = true) {
  const x = EXCHANGES[id], e = local(x.tz, now), { y, m, d, min } = e;
  const note = x.half[e.k] || '';
  let state, label, to, verb;
  if (!trading(x, y, m, d)) {
    state = 'closed'; label = x.hol[e.k] ? 'CLOSED · ' + x.hol[e.k] : 'CLOSED'; to = nextStart(x, y, m, d); verb = x.day(false)[0][4];
  } else {
    const ph = x.day(!!note), p = ph.find(p => min < p[1]);
    [state, label, verb] = [p[2], p[3], p[4]];
    to = p[1] < 1440 ? at(x.tz, y, m, d, p[1]) : nextStart(x, y, m, d);
  }
  return { id, state, label, next: verb + ' ' + dur(to - now), verb, end: to, note, to: deep ? session(id, to + 1000, false).state : undefined };
}
// Europe frame segment: open if LSE or XETRA is open, else closed.
export function europeState(now = Date.now()) { return session('LSE', now).state === 'open' || session('XETRA', now).state === 'open' ? 'open' : 'closed'; }
