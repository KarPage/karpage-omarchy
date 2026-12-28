// ST-M5 Radio Browser directory. Path allowlist only; no caller-supplied URL.
import { cachedText, fail, methodOk, query, send } from '../_util.mjs';

const HOSTS = ['de1', 'de2', 'fi1'].map(h => 'https://' + h + '.api.radio-browser.info');
const PATH = /^\/json\/(countries|stations\/[A-Za-z0-9/_-]*)(\?[A-Za-z0-9=&_.%-]*)?$/;

export default async function handler(req, res) {
  if (!methodOk(req, res)) return;
  const q = query(req);
  const p = q.get('path') || '';
  const h = Number(q.get('host'));
  if (!PATH.test(p) || p.length > 300) return fail(res, 400);
  const order = Number.isInteger(h) && h >= 0 && h < 3 ? [h, (h + 1) % 3, (h + 2) % 3] : [0, 1, 2];
  for (const i of order) {
    try {
      const hit = await cachedText('rb:' + i + ':' + p, 10 * 60e3, async () => {
        const r = await fetch(HOSTS[i] + p, { headers: { 'User-Agent': 'KarPageStack/1.0', Accept: 'application/json' }, signal: AbortSignal.timeout(9000) });
        if (!r.ok) throw new Error('rb');
        return { status: 200, body: await r.text() };
      });
      return send(res, 200, hit.body, 'application/json; charset=utf-8');
    } catch { /* try the next mirror */ }
  }
  fail(res, 502);
}
