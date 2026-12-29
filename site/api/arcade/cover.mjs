// Same-origin cover proxy so the share canvas can export images. No open redirect.
import { cached, fail, methodOk, query, send } from './_util.mjs';

const IGDB = /^[A-Za-z0-9_-]{4,80}$/;

function commonsUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (u.hostname !== 'commons.wikimedia.org' && u.hostname !== 'upload.wikimedia.org') return null;
  if (u.hostname === 'commons.wikimedia.org' && !u.pathname.startsWith('/wiki/Special:FilePath/')) return null;
  u.protocol = 'https:';
  return u.toString();
}

export default async function handler(req, res) {
  if (!methodOk(req, res)) return;
  const src = query(req).get('src') || '';
  const id = query(req).get('id') || '';
  let url = null;
  if (src === 'igdb' && IGDB.test(id)) url = 'https://images.igdb.com/igdb/image/upload/t_cover_big/' + id + '.jpg';
  if (src === 'commons') url = commonsUrl(id);
  if (!url) return fail(res, 400);
  try {
    const hit = await cached('cover:' + url, 7 * 24 * 60 * 60e3, async () => {
      const r = await fetch(url, { headers: { 'User-Agent': 'KarPageArcade/1.0 (https://apps.karpage.com/arcade)' }, signal: AbortSignal.timeout(8000), redirect: 'follow' });
      if (!r.ok) throw new Error('cover');
      const type = r.headers.get('content-type') || 'image/jpeg';
      if (!/^image\//.test(type)) throw new Error('type');
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length > 2_500_000) throw new Error('big');
      return { type, buf };
    });
    send(res, 200, hit.buf, hit.type, 'public, max-age=86400');
  } catch {
    fail(res, 502);
  }
}
