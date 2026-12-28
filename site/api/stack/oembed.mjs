// YouTube oEmbed titles for TC-M5 tapes and the SL-M5 crate. Id or playlist id only.
import { fail, methodOk, query, send } from './_util.mjs';

const VIDEO = /^[\w-]{11}$/;
const LIST = /^[\w-]{10,64}$/;

export default async function handler(req, res) {
  if (!methodOk(req, res)) return;
  const q = query(req);
  const v = q.get('v') || '';
  const list = q.get('list') || '';
  if (!(VIDEO.test(v) || (!v && LIST.test(list)))) return fail(res, 400);
  const target = 'https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/' + (v ? 'watch?v=' + v : 'playlist?list=' + list));
  try {
    const r = await fetch(target, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return fail(res, 502);
    send(res, 200, await r.text(), 'application/json; charset=utf-8', 'private, max-age=86400');
  } catch {
    fail(res, 502);
  }
}
