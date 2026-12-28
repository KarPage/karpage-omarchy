// KarPage Stack console weather. Fixed Los Angeles lookup. No caller-supplied URL.
import { cachedText, fail, methodOk, send } from './stack/_util.mjs';

const TARGET = 'https://api.open-meteo.com/v1/forecast?latitude=34.0522&longitude=-118.2437&current=temperature_2m,weather_code&temperature_unit=fahrenheit';

export default async function handler(req, res) {
  if (!methodOk(req, res)) return;
  try {
    const hit = await cachedText('la-wx', 15 * 60e3, async () => {
      const r = await fetch(TARGET, { signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error('weather');
      return { status: r.status, body: await r.text() };
    });
    send(res, hit.status, hit.body, 'application/json; charset=utf-8');
  } catch {
    fail(res, 502);
  }
}
