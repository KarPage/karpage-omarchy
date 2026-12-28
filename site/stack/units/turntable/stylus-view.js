// A small macro view of the stylus. It opens as the arm descends, follows the diamond into the groove, lingers over the
// lead-in and leaves. It hangs over the wall above the deck, takes no pointer events and covers no control.
const COLS = { land: 8, loop: 6 }, W = 576, H = 298, LAND = 40, LOOP = 24, LINGER = 5.2;

export function createStylusView(host, canvas, plateBase) {
  const g = canvas.getContext('2d');
  let sheets = null, wait = null, on = false, clock = 0, down = 0, last = '';
  const sheet = async name => { const im = new Image(); im.src = `${plateBase}stylus-${name}.webp`; await im.decode(); return createImageBitmap(im); };
  const paint = (name, i) => {
    const key = name + i; if (key === last || !sheets) return; last = key;
    g.drawImage(sheets[name], i % COLS[name] * W, Math.floor(i / COLS[name]) * H, W, H, 0, 0, W, H);
  };
  return {
    get visible() { return on; },
    load() { return wait ||= Promise.all([sheet('land'), sheet('loop')]).then(([land, loop]) => { sheets = { land, loop }; }).catch(() => { wait = null; }); },
    show() { on = true; down = clock = 0; last = ''; },
    hide() { on = false; host.classList.remove('is-open'); },
    frame(dt, arm) {
      if (!on || !sheets) return;
      if (arm.phase === 'lower') {
        const h = 230 * Math.sin(arm.pitch * Math.PI / 180);
        if (h > 7.5) return;
        paint('land', Math.round(.72 * (1 - Math.sqrt(Math.min(1, h / 5.2))) * (LAND - 1)));
        host.classList.add('is-open');
      } else if (arm.phase === 'settle') paint('land', Math.min(LAND - 1, Math.round((.72 + .28 * arm.t / .9) * (LAND - 1))));
      else if (arm.phase === 'playing') {
        clock += dt; down += dt;
        paint('loop', Math.floor(clock * 24) % LOOP);
        if (down > LINGER) this.hide();
      }
    },
  };
}
