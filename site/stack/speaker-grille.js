// Default home landing drops a little, down to the middle of the credenza woofer.
// Adds room below the page (see speaker-grille.css) and keeps "home" at the new bottom.
const html = document.documentElement;
const stage = document.querySelector('#stage');
const TARGET = 1559;   // stage y of the woofer centre (grille top 1275 + driver top 24 + 260)
const KEEP_TOP = 150;  // never push the VT-M5 faceplate top (stage y 168) off a short window
let drop = 0;
const px = v => parseFloat(v) || 0;
function apply(scrollHome) {
  if (html.dataset.layout === 'mobile') return; // a phone has no speaker cabinet: the shelf rests on the remote
  const m = new DOMMatrix(stage.style.transform); const scale = m.a || 1;
  const lift = px(html.style.getPropertyValue('--lift'));
  const baseBottom = (innerHeight - m.f) / scale;            // stage y at the bottom of the original home view
  const maxBottom = KEEP_TOP + innerHeight / scale;
  const target = Math.min(TARGET, Math.max(baseBottom, maxBottom));
  const next = Math.max(0, Math.round((target - baseBottom) * scale));
  const homeBefore = html.scrollHeight - innerHeight;
  const atHome = Math.abs(scrollY - homeBefore) < 3 || Math.abs(scrollY - (homeBefore - drop)) < 3;
  if (next !== drop) { drop = next; html.style.setProperty('--kp-drop', drop + 'px'); }
  if (drop && (scrollHome || atHome)) {
    const home = html.scrollHeight - innerHeight;
    if (Math.abs(scrollY - home) > 1) scrollTo({ top: home, behavior: 'instant' });
  }
}
const later = () => requestAnimationFrame(() => apply(false));
addEventListener('DOMContentLoaded', () => {
  apply(true);
  new MutationObserver(later).observe(stage, { attributes: true, attributeFilter: ['style'] });
  addEventListener('resize', later);
  setTimeout(() => apply(false), 400);
});
if (document.readyState !== 'loading') { apply(true); }
