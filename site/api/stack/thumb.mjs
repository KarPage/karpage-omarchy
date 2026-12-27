// TC-M5 cassette label art. Video id only; fetches i.ytimg.com.
import { fail, methodOk, query, send } from './_util.mjs';

const VIDEO = /^[\w-]{11}$/;
const FALLBACK = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 3"><path fill="#8c2f24" d="M0 0h4v3H0z"/></svg>';

export default async function handler(req, res) {
  if (!methodOk(req, res)) return;
  const v = query(req).get('v') || '';
  if (!VIDEO.test(v)) return fail(res, 400);
  try {
    const r = await fetch('https://i.ytimg.com/vi/' + v + '/hqdefault.jpg', { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return send(res, 200, FALLBACK, 'image/svg+xml', 'private, max-age=86400');
    send(res, 200, Buffer.from(await r.arrayBuffer()), 'image/jpeg', 'private, max-age=86400');
  } catch {
    fail(res, 502);
  }
}
