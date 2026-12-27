// ST-M5 station weather. Numeric latitude and longitude only.
import { cachedText, fail, methodOk, query, send } from '../_util.mjs';

const NUM = /^-?\d{1,3}(\.\d+)?$/;

export default async function handler(req, res) {
  if (!methodOk(req, res)) return;
  const q = query(req);
  const lat = (q.get('latitude') || '').split(',');
  const lon = (q.get('longitude') || '').split(',');
  const coord = (v, lim) => NUM.test(v) && Math.abs(Number(v)) <= lim;
  if (!lat.length || lat.length > 20 || lat.length !== lon.length || !lat.every(v => coord(v, 90)) || !lon.every(v => coord(v, 180))) return fail(res, 400);
  const target = 'https://api.open-meteo.com/v1/forecast?current=temperature_2m,weather_code,is_day&latitude=' + lat.join(',') + '&longitude=' + lon.join(',');
  try {
    const hit = await cachedText('wx:' + target, 15 * 60e3, async () => {
      const r = await fetch(target, { signal: AbortSignal.timeout(9000) });
      if (!r.ok) throw new Error('wx');
      return { status: 200, body: await r.text() };
    });
    send(res, 200, hit.body, 'application/json; charset=utf-8');
  } catch {
    fail(res, 502);
  }
}
