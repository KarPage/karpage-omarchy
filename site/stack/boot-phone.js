// Phone layout gate, same test as KP Radio: the short side decides, so landscape phones stay mobile.
(function () {
  if (Math.min(innerWidth, innerHeight) > 520) return;
  const html = document.documentElement;
  html.dataset.layout = 'mobile';
  html.dataset.phoneBoot = '1';
  html.style.background = '#1a1410';
  // Reveal even if mobile.js never runs. Later resizes into the phone layout skip this boot hide.
  setTimeout(function () { html.dataset.phoneReady = '1'; }, 1200);
  const UNIT_X = 42, UNIT_W = 1836, SHELF_Y = 870, LIP = 92, SIDE_REMOTE = 320;
  const landscape = innerWidth > innerHeight;
  const w = innerWidth - (landscape ? SIDE_REMOTE : 0);
  const scale = (w - 4) / UNIT_W;
  // Portrait dock is measured later from the remote. This guess keeps the first frame near the settled seat.
  const dock = landscape ? 0 : Math.round(Math.min(innerHeight * 0.5, Math.max(280, innerHeight * 0.48)));
  html.style.setProperty('--phone-scale', String(scale));
  html.style.setProperty('--phone-tx', (2 - UNIT_X * scale) + 'px');
  html.style.setProperty('--phone-ty', (innerHeight - dock - (SHELF_Y + LIP) * scale) + 'px');
})();
