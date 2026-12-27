// Mechanical sounds, synthesised: short noise strikes plus the ring of the metal they hit.
let noise;
const VOICES = {
  // [start s, centre Hz, Q, length s, level] strikes, then [start s, Hz, decay s, level] rings
  snap: { hit: [[0, 4200, 1.2, .006, .3], [.019, 2700, 1.1, .014, .85]], ring: [[.019, 1180, .028, .2], [.019, 3150, .034, .16], [.019, 5350, .02, .09]] },
  power: { hit: [[0, 2300, 1, .008, .35], [.031, 1250, .8, .024, 1]], ring: [[.031, 142, .11, .62], [.031, 318, .07, .3], [.031, 1640, .03, .14], [.031, 2850, .022, .07]] },
  press: { hit: [[0, 1900, 1.1, .01, .7]], ring: [[0, 420, .035, .3], [0, 2250, .018, .12]] },
  release: { hit: [[0, 3100, 1.3, .007, .38]], ring: [[0, 760, .02, .12], [0, 3600, .012, .06]] },
  tick: { hit: [[0, 3900, 1.6, .005, .42]], ring: [[0, 1950, .012, .12]] },
  notch: { hit: [[0, 4600, 2, .003, .1]], ring: [] },
  clunk: { hit: [[0, 1600, .7, .012, .7], [.028, 900, .6, .03, 1]], ring: [[.028, 180, .16, .7], [.028, 410, .09, .38], [.028, 1480, .04, .16], [.028, 2600, .025, .08]] },
};
export function mech(ac, kind, t = ac.currentTime + .002) {
  window.__kpMech = (window.__kpMech || 0) + 1; // click-sound.js: lets the shared click module skip controls that already sound
  if (!noise) {
    noise = new AudioBuffer({ length: 24000, sampleRate: 48000 });
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const out = (level, at, len) => { const g = new GainNode(ac, { gain: 0 }); g.gain.setValueAtTime(level, at); g.gain.exponentialRampToValueAtTime(.0004, at + len); g.connect(ac.destination); return g; };
  for (const [s, f, Q, len, level] of VOICES[kind].hit) {
    const n = new AudioBufferSourceNode(ac, { buffer: noise }), b = new BiquadFilterNode(ac, { type: 'bandpass', frequency: f, Q });
    n.connect(b).connect(out(level * .6, t + s, len * 2.5));
    n.start(t + s, Math.random() * .4, len * 3);
  }
  for (const [s, f, len, level] of VOICES[kind].ring) {
    const o = new OscillatorNode(ac, { frequency: f * (.985 + Math.random() * .03) }); // no two throws sound identical
    o.connect(out(level * .42, t + s, len * 2.5));
    o.start(t + s); o.stop(t + s + len * 3);
  }
}
