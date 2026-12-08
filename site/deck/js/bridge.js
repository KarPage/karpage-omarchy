// Optional OmaRaptor bridge client (Omarchy package only). Auto-detected; never required.
// Same-origin /api/bridge exists only when the package's local server was installed with --raptor-bridge.
let found = null;
export async function detect(cfg) {
  if (cfg.bridge.mode === 'off') return null;
  const tryOne = async (url, token) => {
    if (!url || !token) return null;
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 1500);
    try {
      const r = await fetch(url + '/v1/status', { headers: { authorization: 'Bearer ' + token }, signal: ctl.signal, cache: 'no-store' });
      return r.ok ? { url, token } : null;
    } catch { return null; } finally { clearTimeout(tm); }
  };
  try {
    const r = await fetch('/api/bridge', { cache: 'no-store' });
    if (r.ok) { const j = await r.json(); found = await tryOne(j.url, j.token); if (found) return found; }
  } catch {}
  found = await tryOne(cfg.bridge.url, cfg.bridge.token);
  return found;
}
export async function call(b, path, body) {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 2000);
  try {
    const r = await fetch(b.url + path, {
      method: body ? 'POST' : 'GET', cache: 'no-store', signal: ctl.signal,
      headers: body ? { authorization: 'Bearer ' + b.token, 'content-type': 'application/json' } : { authorization: 'Bearer ' + b.token },
      body: body ? JSON.stringify(body) : undefined,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status);
    return j;
  } finally { clearTimeout(tm); }
}
