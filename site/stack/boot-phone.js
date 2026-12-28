// Phone layout gate, same test as KP Radio: the short side decides, so landscape phones stay mobile.
(function () {
  if (Math.min(innerWidth, innerHeight) > 520) return;
  const html = document.documentElement;
  html.dataset.layout = 'mobile';
  html.dataset.phoneBoot = '1';
  html.style.background = '#1a1410';
  const UNIT_X = 42, UNIT_W = 1836, SHELF_Y = 870, LIP = 92, SIDE_REMOTE = 320;
  const landscape = innerWidth > innerHeight;
  const w = innerWidth - (landscape ? SIDE_REMOTE : 0);
  const scale = (w - 4) / UNIT_W;
  // Portrait dock is measured later from the remote. This guess keeps the first frame near the settled seat.
  const dock = landscape ? 0 : Math.round(Math.min(innerHeight * 0.5, Math.max(280, innerHeight * 0.48)));
  html.style.setProperty('--phone-scale', String(scale));
  html.style.setProperty('--phone-tx', (2 - UNIT_X * scale) + 'px');
  html.style.setProperty('--phone-ty', (innerHeight - dock - (SHELF_Y + LIP) * scale) + 'px');

  // Reveal only if the phone chrome is still hidden. mobile.js seats the layout first on a slow phone.
  const revealIfHidden = () => {
    if (html.dataset.layout === 'mobile' && html.dataset.phoneBoot && !html.dataset.phoneReady) {
      html.dataset.phoneReady = '1';
    }
  };
  const fromMobile = src => typeof src === 'string' && src.indexOf('/stack/mobile.js') !== -1;
  addEventListener('error', e => {
    const t = e.target;
    if (t && t.tagName === 'SCRIPT' && fromMobile(t.src)) revealIfHidden();
    else if (!t || t === window || t === document) revealIfHidden();
  }, true);
  const revealLaterIfHidden = () => setTimeout(revealIfHidden, 0);
  addEventListener('DOMContentLoaded', revealLaterIfHidden);
  addEventListener('load', revealLaterIfHidden);
  setTimeout(revealIfHidden, 12000);
})();
