// Sunrise / sunset from the NOAA solar equations (geometric zenith 90.833°, so refraction and the
// sun's radius are included). Pure maths, no network, no library. Accurate to about a minute.
const rad = Math.PI / 180, deg = 180 / Math.PI;
const norm = (x, m) => ((x % m) + m) % m;

// Julian day at 00:00 UTC of the UTC calendar date that holds `ms`
function julianDay(ms) {
  return Math.floor(ms / 864e5) + 2440587.5;
}

// Solar declination (deg) and equation of time (minutes) at Julian day jd
function solar(jd) {
  const T = (jd - 2451545) / 36525;
  const L0 = norm(280.46646 + T * (36000.76983 + 0.0003032 * T), 360);
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = Math.sin(M * rad) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * M * rad) * (0.019993 - 0.000101 * T) + Math.sin(3 * M * rad) * 0.000289;
  const omega = 125.04 - 1934.136 * T;
  const lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(omega * rad);
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(omega * rad);
  const decl = Math.asin(Math.sin(eps * rad) * Math.sin(lambda * rad)) * deg;
  const y = Math.tan(eps / 2 * rad) ** 2;
  const eqt = 4 * deg * (y * Math.sin(2 * L0 * rad) - 2 * e * Math.sin(M * rad) + 4 * e * y * Math.sin(M * rad) * Math.cos(2 * L0 * rad) - 0.5 * y * y * Math.sin(4 * L0 * rad) - 1.25 * e * e * Math.sin(2 * M * rad));
  return { decl, eqt };
}

// Minutes from 00:00 UTC for solar noon / sunrise / sunset on the UTC day that holds `utcMidnight`.
// Returns { noon, rise, set, polar } with polar = 'day' | 'night' | null. rise/set are null at polar days/nights.
function utcEvents(utcMidnight, lat, lon) {
  // iterate twice: first at solar noon estimate, then at the event itself
  let noon = 720 - 4 * lon;
  for (let i = 0; i < 2; i++) { const s = solar(julianDay(utcMidnight) + noon / 1440); noon = 720 - 4 * lon - s.eqt; }
  const out = { noon, rise: null, set: null, polar: null };
  for (const kind of ['rise', 'set']) {
    let t = noon + (kind === 'rise' ? -360 : 360);
    let ha = null;
    for (let i = 0; i < 3; i++) {
      const s = solar(julianDay(utcMidnight) + t / 1440);
      const cosH = Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(s.decl * rad)) - Math.tan(lat * rad) * Math.tan(s.decl * rad);
      if (cosH > 1 || cosH < -1) { ha = null; break; }
      ha = Math.acos(cosH) * deg;
      t = 720 - 4 * (lon + (kind === 'rise' ? ha : -ha)) - s.eqt;
    }
    if (ha == null) {
      const s = solar(julianDay(utcMidnight) + noon / 1440);
      // cosH > 1: sun never reaches the horizon (polar night); < -1: never sets (polar day)
      const cosH = Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(s.decl * rad)) - Math.tan(lat * rad) * Math.tan(s.decl * rad);
      out.polar = cosH > 1 ? 'night' : 'day';
      return out;
    }
    out[kind] = t;
  }
  return out;
}

// Local calendar date (y, m, d) of instant `ms` in zone `tz`, via Intl.
const dtf = new Map();
export function zoned(tz, ms) {
  let f = dtf.get(tz);
  if (!f) dtf.set(tz, f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short', timeZoneName: 'short' }));
  const o = {}; for (const p of f.formatToParts(ms)) o[p.type] = p.value;
  return { y: +o.year, m: +o.month, d: +o.day, hh: +o.hour % 24, mm: +o.minute, ss: +o.second, wd: o.weekday, abbr: o.timeZoneName };
}
// UTC offset in minutes of `tz` at instant ms
export function offsetMin(tz, ms) {
  const z = zoned(tz, ms);
  return Math.round((Date.UTC(z.y, z.m - 1, z.d, z.hh, z.mm, z.ss) - Math.floor(ms / 1000) * 1000) / 60000);
}

// Sunrise/sunset for the LOCAL calendar day (in `tz`) that contains `ms`.
// Returns { rise, set, polar, dayLen } where rise/set are absolute ms (or null), dayLen minutes (or null).
export function sunTimes(tz, lat, lon, ms) {
  const z = zoned(tz, ms);
  const localMidnightAsUTC = Date.UTC(z.y, z.m - 1, z.d);          // wall-clock midnight expressed as a UTC stamp
  // absolute time of local midnight: subtract the offset at that moment (two passes for DST edges)
  let midnight = localMidnightAsUTC - offsetMin(tz, localMidnightAsUTC) * 60000;
  midnight = localMidnightAsUTC - offsetMin(tz, midnight) * 60000;
  // events are computed on UTC days; the local day can straddle two UTC days, so scan the UTC day of local
  // midnight and its neighbours and keep the events whose local date matches.
  const want = `${z.y}-${z.m}-${z.d}`;
  const found = { rise: [], set: [] }; let polar = null;
  const base = Math.floor(midnight / 864e5) * 864e5;
  for (let k = -1; k <= 1; k++) {
    const day = base + k * 864e5;
    const ev = utcEvents(day, lat, lon);
    if (ev.polar) { const lz = zoned(tz, day + ev.noon * 60000); if (`${lz.y}-${lz.m}-${lz.d}` === want) polar = ev.polar; continue; }
    for (const kind of ['rise', 'set']) {
      const t = day + ev[kind] * 60000;
      const lz = zoned(tz, t);
      if (`${lz.y}-${lz.m}-${lz.d}` === want) found[kind].push(t);
    }
  }
  const rise = found.rise.length ? Math.min(...found.rise) : null;
  const set = found.set.length ? Math.max(...found.set) : null;
  let dayLen = null;
  if (rise != null && set != null) dayLen = (set - rise) / 60000;
  else if (polar) dayLen = polar === 'day' ? 1440 : 0;
  return { rise, set, polar: rise == null && set == null ? polar : null, dayLen };
}

// 'day' | 'night' at instant ms
export function dayNight(tz, lat, lon, ms) {
  const s = sunTimes(tz, lat, lon, ms);
  if (s.polar) return s.polar;
  if (s.rise != null && s.set != null) return ms >= s.rise && ms < s.set ? 'day' : 'night';
  return s.rise != null ? (ms >= s.rise ? 'day' : 'night') : (ms < s.set ? 'day' : 'night');
}
