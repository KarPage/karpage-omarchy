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

// ---- 0.7.1 · CME Globex futures session (equity-index + energy). Rules live in New York time (CME publishes Chicago time; ET = CT + 1 h all year, so the
// same table holds); every boundary is a real instant found through Intl, so the DST weekends are right. Shown in the deck's local zone (PT).
// OVERNIGHT Sun-Thu 18:00 -> 09:30 ET · DAY 09:30 -> 16:00 · LATE 16:00 -> 17:00 · BREAK Mon-Thu 17:00 -> 18:00 · CLOSED Fri 17:00 -> Sun 18:00.
// New Year's Day 2027 is modelled below. Other exchange holidays (2027: Good Friday Mar 26, Dec 25) are not modelled; the frame then reads OVERNIGHT / DAY on those days.
export const PT = 'America/Los_Angeles';
const FUT_ET = 'America/New_York';
const FUT_DAY = {
  sat: [[0, 1440, 'closed']], sun: [[0, 1080, 'closed'], [1080, 1440, 'overnight']],
  mid: [[0, 570, 'overnight'], [570, 960, 'day'], [960, 1020, 'late'], [1020, 1080, 'break'], [1080, 1440, 'overnight']],
  fri: [[0, 570, 'overnight'], [570, 960, 'day'], [960, 1020, 'late'], [1020, 1440, 'closed']],
};
const FUT_WORD = { overnight: 'OVERNIGHT', day: 'DAY', late: 'LATE', break: 'BREAK', closed: 'CLOSED' };
const FUT_VERB = { day: 'DAY IN', late: 'LATE IN', break: 'BREAK IN', overnight: 'OPENS IN', closed: 'CLOSES IN' };
function futSegments(now) {
  const e = local(FUT_ET, now), out = [];
  for (let i = -2; i <= 9; i++) {
    const u = new Date(Date.UTC(e.y, e.m - 1, e.d + i)), y = u.getUTCFullYear(), m = u.getUTCMonth() + 1, d = u.getUTCDate(), w = u.getUTCDay();
    for (const p of FUT_DAY[w === 6 ? 'sat' : w === 0 ? 'sun' : w === 5 ? 'fri' : 'mid']) {
      const a = at(FUT_ET, y, m, d, p[0]), b = at(FUT_ET, y, m, d, p[1]), last = out.at(-1);
      if (last && last.state === p[2] && last.end === a) last.end = b; else out.push({ state: p[2], start: a, end: b });
    }
  }
  return futWithHoliday(out);
}
// CME Globex equity-index and energy futures close Thursday, Dec 31, 2026 at 17:00 ET
// and remain closed for New Year's Day until Sunday, Jan 3, 2027 at 18:00 ET.
const FUT_NY_START = Date.parse('2026-12-31T17:00:00-05:00');
const FUT_NY_END = Date.parse('2027-01-03T18:00:00-05:00');
function futWithHoliday(out) {
  const start = FUT_NY_START, end = FUT_NY_END;
  if (!out.length || out[out.length - 1].end <= start || out[0].start >= end) return out;
  const result = [];
  const push = (a, b, state) => {
    if (a >= b) return;
    const last = result[result.length - 1];
    if (last && last.state === state && last.end === a) last.end = b;
    else result.push({ state, start: a, end: b });
  };
  for (const g of out) {
    push(g.start, Math.min(g.end, start), g.state);
    push(Math.max(g.start, start), Math.min(g.end, end), 'closed');
    push(Math.max(g.start, end), g.end, g.state);
  }
  return result;
}

const ptf = {};
function ptParts(ms) {
  const f = ptf.h ||= new Intl.DateTimeFormat('en-US', { timeZone: PT, hourCycle: 'h23', weekday: 'short', hour: '2-digit', minute: '2-digit' });
  const o = {}; for (const p of f.formatToParts(ms)) o[p.type] = p.value;
  const H = +o.hour; return { wd: o.weekday.toUpperCase(), h: H % 12 || 12, mm: o.minute, ap: H < 12 ? 'A' : 'P' };
}
// 6:30A, 1:00P
export const ptClock = ms => { const t = ptParts(ms); return t.h + ':' + t.mm + t.ap; };
// 6:30A-1:00P, or 2-3P when both are on the hour in the same half of the day
export function ptRange(a, b) {
  const x = ptParts(a), y = ptParts(b);
  return x.mm === '00' && y.mm === '00' && x.ap === y.ap ? x.h + '–' + y.h + y.ap : ptClock(a) + '–' + ptClock(b);
}
// 5:00P, or MON 1:00A when it is more than ~20 h away
export const ptStamp = (ms, now = Date.now()) => (ms - now > 20 * 3600e3 ? ptParts(ms).wd + ' ' : '') + ptClock(ms);
export function futSession(now = Date.now()) {
  const segs = futSegments(now), i = segs.findIndex(g => now >= g.start && now < g.end), g = segs[i], nx = segs[i + 1];
  const word = FUT_WORD[g.state];
  const hours = g.state === 'closed' ? 'OPENS ' + ptParts(g.end).wd + ' ' + ptClock(g.end) + ' PT' : word + ' ' + ptRange(g.start, g.end) + ' PT';
  return { state: g.state, word, start: g.start, end: g.end, next: nx.state, verb: FUT_VERB[nx.state], hours, left: g.end - now };
}

// ---- 0.7.40 (Nik, Dec 16, 2026) · futures margin warning clock for the FUT strip.
// Most widely used retail schedule (NinjaTrader, Tradovate, AMP, Optimus, Ironbeam, EdgeClear): reduced day-trade margin runs from the
// 18:00 ET open until 15 min before the 17:00 ET daily close, i.e. it ends 16:45 ET = 1:45 PM PT; exchange (initial / overnight) margin is
// required 16:45-17:00 ET = 1:45-2:00 PM PT. Day-trade margin returns when Globex reopens at 18:00 ET = 3:00 PM PT (Sun-Thu).
// Built on futSession(), so ET rules + Intl keep DST right; labels in PT.
export const MARGIN_WARN_MS = 30 * 60000;   // amber warning starts 30 min before day margin ends (1:15 PM PT)
export const MARGIN_FINAL_MS = 5 * 60000;   // fast red pulse for the last 5 min before day margin ends (1:40 PM PT)
const SUN_PRE_MIN = 12 * 60;                // Sunday pre-open look: from 12:00 PT Sunday until the 3:00 PM PT open
export function futMargin(now = Date.now()) {
  const f = futSession(now), e = local(FUT_ET, now);
  const at1645 = at(FUT_ET, e.y, e.m, e.d, 16 * 60 + 45), at1700 = at(FUT_ET, e.y, e.m, e.d, 17 * 60);
  const endTxt = ptClock(at1645) + ' PT';
  let tone, tag = 'FUTURES', st, hr, cdEnd, cdLeft = false;
  if (f.state === 'closed') {
    const sun = local(PT, now), pre = dow(sun.y, sun.m, sun.d) === 0 && sun.min >= SUN_PRE_MIN;
    tone = pre ? 'preopen' : 'closed'; st = pre ? 'PRE-OPEN · OPENS' : 'CLOSED · OPENS';
    hr = ptParts(f.end).wd + ' ' + ptClock(f.end) + ' PT'; cdEnd = f.end;
  } else if (f.state === 'break') {
    tone = 'break'; st = 'CLOSED · DAILY BREAK'; hr = ptRange(f.start, f.end) + ' PT · OPENS ' + ptClock(f.end) + ' PT'; cdEnd = f.end;
  } else if (f.state === 'late' && now >= at1645) {
    tone = 'margin'; st = 'OVERNIGHT MARGIN'; hr = (dow(e.y, e.m, e.d) === 5 ? 'WEEKEND CLOSE ' : 'FUTURES CLOSE ') + ptClock(at1700) + ' PT'; cdEnd = at1700;
  } else if ((f.state === 'day' || f.state === 'late') && at1645 - now <= MARGIN_FINAL_MS) {
    tone = 'final'; st = 'CLOSE TRADES · DAY MARGIN ENDS ' + endTxt; hr = ''; cdEnd = at1645;
  } else if ((f.state === 'day' || f.state === 'late') && at1645 - now <= MARGIN_WARN_MS) {
    tone = 'warn'; st = 'DAY MARGIN ENDS ' + endTxt; hr = 'CLOSE TRADES'; cdEnd = at1645;
  } else if (f.state === 'day' || f.state === 'late') {
    tone = 'day'; st = 'OPEN · DAY MARGIN'; hr = 'ENDS ' + endTxt; cdEnd = at1645;
  } else {
    tone = 'overnight'; tag = 'FUTURES MARKETS'; st = 'OPEN OVERNIGHT · DAY MARGIN'; hr = ptRange(f.start, f.end).replace(':00', '') + ' PT'; cdEnd = f.end; cdLeft = true;
  }
  return { tone, tag, st, hr, cdEnd, cdLeft, left: cdEnd - now, session: f.state };
}
