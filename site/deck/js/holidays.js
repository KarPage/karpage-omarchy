// US federal holidays plus common observances, computed locally (same rules as Oma Year's Planner.holidaysForYear).
const pad = n => String(n).padStart(2, '0');
const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const dim = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const wd = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
const nth = (y, m, dow, n) => ymd(y, m, 1 + (dow - wd(y, m, 1) + 7) % 7 + (n - 1) * 7);
const last = (y, m, dow) => { const d = dim(y, m); return ymd(y, m, d - (wd(y, m, d) - dow + 7) % 7); };
const addDays = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()); };
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return ymd(y, Math.floor((h + l - 7 * m + 114) / 31), ((h + l - 7 * m + 114) % 31) + 1);
}
const cache = new Map();
export function holidaysForYear(y) {
  if (cache.has(y)) return cache.get(y);
  const out = new Map();   // iso -> [{name, kind}]
  const push = (iso, name, kind) => { if (!iso.startsWith(String(y))) return; if (!out.has(iso)) out.set(iso, []); if (!out.get(iso).some(x => x.name === name)) out.get(iso).push({ name, kind }); };
  const fed = (iso, name) => { push(iso, name, 'federal'); const [yy, mm, dd] = iso.split('-').map(Number); const w = wd(yy, mm, dd); if (w === 6) push(addDays(iso, -1), name + ' (observed)', 'observed'); if (w === 0) push(addDays(iso, 1), name + ' (observed)', 'observed'); };
  fed(ymd(y, 1, 1), "New Year's Day"); fed(ymd(y + 1, 1, 1), "New Year's Day");
  push(nth(y, 1, 1, 3), 'MLK Day', 'federal');
  push(nth(y, 2, 1, 3), "Presidents' Day", 'federal');
  push(last(y, 5, 1), 'Memorial Day', 'federal');
  fed(ymd(y, 6, 19), 'Juneteenth');
  fed(ymd(y, 7, 4), 'Independence Day');
  push(nth(y, 9, 1, 1), 'Labor Day', 'federal');
  push(nth(y, 10, 1, 2), "Columbus / Indigenous Peoples' Day", 'federal');
  fed(ymd(y, 11, 11), 'Veterans Day');
  push(nth(y, 11, 4, 4), 'Thanksgiving', 'federal');
  fed(ymd(y, 12, 25), 'Christmas');
  push(ymd(y, 2, 14), "Valentine's Day", 'observance');
  push(easter(y), 'Easter', 'observance');
  push(nth(y, 5, 0, 2), "Mother's Day", 'observance');
  push(nth(y, 6, 0, 3), "Father's Day", 'observance');
  push(ymd(y, 10, 31), 'Halloween', 'observance');
  push(ymd(y, 12, 31), "New Year's Eve", 'observance');
  cache.set(y, out);
  return out;
}
