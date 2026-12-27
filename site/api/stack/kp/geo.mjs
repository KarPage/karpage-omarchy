// ST-M5 capital geocoding. Place name plus ISO country code only.
import { cachedText, fail, methodOk, query, send } from '../_util.mjs';

export default async function handler(req, res) {
  if (!methodOk(req, res)) return;
  const q = query(req);
  const name = (q.get('name') || '').slice(0, 80);
  const cc = q.get('countryCode') || '';
  if (!name || !/^[A-Z]{2}$/.test(cc)) return fail(res, 400);
  const target = 'https://geocoding-api.open-meteo.com/v1/search?count=5&language=en&format=json&name=' + encodeURIComponent(name) + '&countryCode=' + cc;
  try {
    const hit = await cachedText('geo:' + target, 24 * 3600e3, async () => {
      const r = await fetch(target, { signal: AbortSignal.timeout(9000) });
      if (!r.ok) throw new Error('geo');
      return { status: 200, body: await r.text() };
    });
    send(res, 200, hit.body, 'application/json; charset=utf-8');
  } catch {
    fail(res, 502);
  }
}
