// A small macro view of the stylus. It opens as the arm descends and follows the diamond down, reaching the touchdown
// frame at the instant the stylus meets the groove (the arm's contact, when the music starts); then it leaves. It hangs over the wall above the deck, takes no pointer events and covers no control.
import { plateUrl } from '../../plates.js';

const COLS = 8, W = 576, H = 298, LAND = 40, UP = 2.6; // UP: the arm's lifted pitch, as in arm-motion.js
const ROWS = Math.ceil(LAND / COLS);

export function createStylusView(host, canvas, plateBase) {
  const g = canvas.getContext('2d');
  let land = null, wait = null, on = false, last = -1;
  const sheet = async () => { const im = new Image(); im.src = plateUrl(`${plateBase}stylus-land.webp`); await im.decode(); land = await createImageBitmap(im); };
  const paint = i => {
    if (i === last) return; last = i;
    const fw = land.width / COLS, fh = land.height / ROWS;
    g.drawImage(land, i % COLS * fw, Math.floor(i / COLS) * fh, fw, fh, 0, 0, canvas.width, canvas.height);
  };
  return {
    get visible() { return on; },
    load() { return wait ||= sheet().catch(() => { wait = null; }); },
    show() { on = true; last = -1; },
    hide() { on = false; host.classList.remove('is-open'); },
    frame(dt, arm) {
      if (!on || !land) return;
      if (arm.phase === 'lower') {
        const h = 230 * Math.sin(arm.pitch * Math.PI / 180);
        if (h > 7.5) return;
        // the descent runs from the lifted pitch down to 0 at contact, so the last landing frame lands on contact
        paint(Math.round(Math.min(1, Math.max(0, 1 - arm.pitch / UP)) * (LAND - 1)));
        host.classList.add('is-open');
      } else if (on) { paint(LAND - 1); this.hide(); }
    },
  };
}
