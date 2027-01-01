// 0.7.2: shared Open-Meteo weather (free, no key). One batched call per refresh for all requested points,
// cached ~15 min per rounded coordinate in sessionStorage. Fails silently: callers get null and hide the value.
const TTL = 9e5, KEY = 'okd.wx.';
const mem = new Map();      // key -> { t, temp (C), code }
const pend = new Map();     // key -> [lat, lon]
const subs = new Set();
let timer = 0, flight = null;
const rk = (la, lo) => la.toFixed(2) + ',' + lo.toFixed(2);

export const WX_TEXT = { 0: 'CLEAR', 1: 'MAINLY CLEAR', 2: 'PARTLY CLOUDY', 3: 'OVERCAST', 45: 'FOG', 48: 'FOG', 51: 'DRIZZLE', 53: 'DRIZZLE', 55: 'DRIZZLE', 56: 'FREEZING DRIZZLE', 57: 'FREEZING DRIZZLE', 61: 'RAIN', 63: 'RAIN', 65: 'HEAVY RAIN', 66: 'FREEZING RAIN', 67: 'FREEZING RAIN', 71: 'SNOW', 73: 'SNOW', 75: 'HEAVY SNOW', 77: 'SNOW', 80: 'SHOWERS', 81: 'SHOWERS', 82: 'HEAVY SHOWERS', 85: 'SNOW SHOWERS', 86: 'SNOW SHOWERS', 95: 'THUNDERSTORM', 96: 'THUNDERSTORM', 99: 'THUNDERSTORM' };
// tiny condition glyph: sun, part cloud, cloud, fog, rain, snow, storm

function load(k) {
  if (mem.has(k)) return mem.get(k);
  try { const c = JSON.parse(sessionStorage.getItem(KEY + k)); if (c) { mem.set(k, c); return c; } } catch {}
  return null;
}
export function wxGet(lat, lon) {
  if (lat == null || lon == null || !isFinite(lat) || !isFinite(lon)) return null;
  const c = load(rk(+lat, +lon));
  return c && Date.now() - c.t < TTL * 2 ? c : null;
}
export function wxBoth(c) {   // "4°C · 39°F"
  if (!c) return '';
  return Math.round(c.temp) + '°C · ' + Math.round(c.temp * 9 / 5 + 32) + '°F';
}
// 0.7.3: temperature colour band shared by the radio and World Clocks: below 0 °C icy blue, 0-20 cream, above 20 amber (rounded as shown)
export const wxTone = t => { t = Math.round(t); return t < 0 ? 'cold' : t > 20 ? 'warm' : 'mild'; };
export function wxSub(fn) { subs.add(fn); }
const notify = () => { for (const f of subs) { try { f(); } catch {} } };

async function flush() {
  if (flight || !pend.size) return;
  const batch = [...pend.entries()]; pend.clear();
  flight = (async () => {
    try {
      const u = 'https://api.open-meteo.com/v1/forecast?current=temperature_2m,weather_code,is_day,wind_speed_10m&latitude=' + batch.map(b => b[1][0]).join(',') + '&longitude=' + batch.map(b => b[1][1]).join(',');
      const j = await (await fetch(u, { signal: AbortSignal.timeout(9000) })).json();
      const arr = Array.isArray(j) ? j : [j];
      arr.forEach((r, i) => {
        const cu = r?.current; if (!batch[i] || !cu || cu.temperature_2m == null) return;
        const v = { t: Date.now(), temp: cu.temperature_2m, code: cu.weather_code, day: cu.is_day !== 0, wind: typeof cu.wind_speed_10m === "number" ? cu.wind_speed_10m : null };
        mem.set(batch[i][0], v); try { sessionStorage.setItem(KEY + batch[i][0], JSON.stringify(v)); } catch {}
      });
      notify();
    } catch {}
  })();
  await flight; flight = null;
  if (pend.size) flush();
}
// ask for a point; fetches only if missing or older than 15 min
export function wxNeed(lat, lon) {
  if (lat == null || lon == null || !isFinite(lat) || !isFinite(lon)) return;
  lat = +lat; lon = +lon;
  const k = rk(lat, lon), c = load(k);
  if (c && Date.now() - c.t < TTL) return;
  pend.set(k, [lat, lon]);
  clearTimeout(timer); timer = setTimeout(flush, 60);   // gather requests from all modules into one call
}

// 0.7.2: condition icons, thin-line hairline strokes like the deck's sun/moon marks (sharp joins, no fills except the bolt).
const NS = 'http://www.w3.org/2000/svg';
const E = (tag, a) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
export function wxKind(code) {
  const c = code ?? -1;
  if (c <= 0) return 'clear';
  if (c <= 2) return 'part';
  if (c === 3) return 'cloud';
  if (c === 45 || c === 48) return 'fog';
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return 'rain';
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'snow';
  if (c >= 95) return 'storm';
  return 'cloud';
}
const CLOUD = 'M4.2 11.2H11.6A2.3 2.3 0 0 0 11.8 6.6A3.3 3.3 0 0 0 5.5 6.1A2.6 2.6 0 0 0 4.2 11.2Z';
export function wxIcon(code, day = true) {
  const k = wxKind(code), night = !day;
  const s = E('svg', { class: 'wx-ic wx-' + k + (night ? ' wx-night' : ''), viewBox: '0 0 16 16', 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.1', 'stroke-linejoin': 'miter', 'stroke-linecap': 'butt' });
  const L = (x1, y1, x2, y2) => s.append(E('line', { x1, y1, x2, y2 }));
  const sun = (cx, cy, r, r0, r1, n = 8) => { s.append(E('circle', { cx, cy, r, class: 'wx-sun' })); for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n, c = Math.cos(a), q = Math.sin(a); const l = E('line', { x1: (cx + c * r0).toFixed(2), y1: (cy + q * r0).toFixed(2), x2: (cx + c * r1).toFixed(2), y2: (cy + q * r1).toFixed(2), class: 'wx-sun' }); s.append(l); } };
  const moon = (dx = 0, dy = 0, sc = 1) => s.append(E('path', { class: 'wx-moon', d: 'M' + (9.6 * sc + dx) + ' ' + (2.2 * sc + dy) + 'A' + (5.2 * sc) + ' ' + (5.2 * sc) + ' 0 1 0 ' + (13.6 * sc + dx) + ' ' + (9.4 * sc + dy) + 'A' + (4.1 * sc) + ' ' + (4.1 * sc) + ' 0 0 1 ' + (9.6 * sc + dx) + ' ' + (2.2 * sc + dy) + 'Z' }));
  const cloud = (dy = 0, dx = 0) => s.append(E('path', { d: CLOUD, transform: 'translate(' + dx + ' ' + dy + ')' }));
  if (k === 'clear') { if (night) moon(0.2, 0.6, 1); else sun(8, 8, 2.4, 4.3, 6.4); }
  else if (k === 'part') { if (night) moon(-2.6, -1.4, 0.72); else sun(5.2, 4.8, 1.8, 3.1, 4.3); cloud(2.2, 1.2); }
  else if (k === 'cloud') cloud(0.6);
  else if (k === 'fog') { cloud(-2.2); L(3, 11.6, 13, 11.6); L(4.5, 13.8, 11.5, 13.8); }
  else if (k === 'rain') { cloud(-2.4); L(5.2, 11.4, 4.4, 13.8); L(8.2, 11.4, 7.4, 13.8); L(11.2, 11.4, 10.4, 13.8); }
  else if (k === 'snow') { cloud(-2.4); for (const x of [5.2, 8.2, 11.2]) { L(x - 0.9, 12.6, x + 0.9, 12.6); L(x, 11.7, x, 13.5); } }
  else if (k === 'storm') { cloud(-2.6); s.append(E('path', { class: 'wx-bolt', d: 'M8.8 10.4 6.4 13.2H8.2L7.4 15.4 10.2 12.3H8.4Z' })); }
  return s;
}
