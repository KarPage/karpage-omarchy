// Read-only Oma Year data bridge client. Same-origin /api/omayear exists only when the local package was
// installed with --omayear-bridge. Hosted site: not present -> plain year calendar.
export async function loadPlanner() {
  let info;
  try {
    const r = await fetch('/api/omayear', { cache: 'no-store' });
    if (!r.ok) return { state: 'none', plans: null };
    info = await r.json();
  } catch { return { state: 'none', plans: null }; }
  if (!info?.url || !info?.token) return { state: 'none', plans: null };
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 2500);
  try {
    const r = await fetch(info.url + '/v1/planner', { headers: { authorization: 'Bearer ' + info.token }, signal: ctl.signal, cache: 'no-store' });
    if (!r.ok) return { state: 'error', plans: null };
    const j = await r.json();
    const plans = Array.isArray(j.plans) ? j.plans.filter(p => p && typeof p.title === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.start) && /^\d{4}-\d{2}-\d{2}$/.test(p.end)) : [];
    return { state: plans.length ? 'live' : 'empty', plans };
  } catch { return { state: 'error', plans: null }; } finally { clearTimeout(tm); }
}
