// Every sound the SL-M5's mechanism makes, synthesised. Nothing here is sampled.
// Mechanical noises come from the deck itself; whatever the stylus hears goes down the signal path to the amplifier.
export function createArmSound(ctx, line) {
  if (!ctx) return new Proxy({}, { get: () => () => {} });
  let white, groove, bed = null, mech, pick;
  const rnd = Math.random;

  function setup() {
    if (mech) return;
    mech = new GainNode(ctx, { gain: .95 }); mech.connect(ctx.destination);
    pick = new GainNode(ctx, { gain: 1 }); pick.connect(line || ctx.destination);
    const sr = ctx.sampleRate;
    white = ctx.createBuffer(1, sr * 2, sr);
    const w = white.getChannelData(0); for (let i = 0; i < w.length; i++) w[i] = rnd() * 2 - 1;
    groove = pressing(sr);
  }
  // Three turns of silent groove at 33 1/3: vinyl hush, motor rumble, a once-per-turn swell, ticks and pops.
  function pressing(sr) {
    const turn = Math.round(sr * 1.8), n = turn * 3, b = ctx.createBuffer(2, n, sr), L = b.getChannelData(0), R = b.getChannelData(1);
    for (const [c, d] of [L, R].entries()) {
      let p0 = 0, p1 = 0, p2 = 0, lo = 0;
      const warm = 9000;
      for (let i = -warm; i < n; i++) {
        const x = rnd() * 2 - 1;
        p0 = .99765 * p0 + x * .0990460; p1 = .963 * p1 + x * .2965164; p2 = .57 * p2 + x * 1.0526913;
        const pink = (p0 + p1 + p2 + x * .1848) * .055; lo += (x - lo) * .0016;
        if (i >= 0) { const a = i / turn * 2 * Math.PI; d[i] = pink * (.052 + .016 * Math.sin(a + c * .5) + .008 * Math.sin(a * 3)) + lo * .11 + .0035 * Math.sin(2 * Math.PI * Math.round(27.8 * 5.4) / n * i); }
      }
      for (let i = 0; i < 2400; i++) { const k = i / 2400; d[i] = d[i] * k + d[n - 2400 + i] * (1 - k); } // seamless loop
    }
    const pop = (at, amp, f, len, pan) => {
      const m = Math.round(sr * len), ph = rnd() * 6.28;
      for (let i = 0; i < m; i++) {
        const e = Math.exp(-i / (m * .2)), s = amp * e * (Math.sin(ph + 2 * Math.PI * f * i / sr) * .7 + (rnd() * 2 - 1) * .5), k = (at + i) % n;
        L[k] += s * (1 - pan * .8); R[k] += s * (1 + pan * .8);
      }
    };
    for (let i = 0; i < 210; i++) pop(Math.floor(rnd() * n), .009 + .035 * rnd() ** 4, 2600 + 5200 * rnd(), .0006 + .0016 * rnd(), rnd() * 2 - 1);
    for (let i = 0; i < 26; i++) pop(Math.floor(rnd() * n), .05 + .11 * rnd() ** 2, 1300 + 2600 * rnd(), .0016 + .003 * rnd(), rnd() * 1.4 - .7);
    // two scuffs that come round on every turn, the way they do on a record that is loved
    for (const [at, amp] of [[.31, .085], [.335, .05], [.78, .062]]) for (let t = 0; t < 3; t++) pop(Math.floor((t + at) * turn), amp * (.8 + .4 * rnd()), 1700, .0035, .2);
    return b;
  }

  const env = (to, t, pts) => { const g = new GainNode(ctx, { gain: 0 }); g.gain.setValueAtTime(.00001, t); for (const [dt, v, lin] of pts) g.gain[lin ? 'linearRampToValueAtTime' : 'exponentialRampToValueAtTime'](Math.max(.00001, v), t + dt); g.connect(to); return g; };
  function hiss(to, t, len, type, f0, f1, q, pts) {
    const s = new AudioBufferSourceNode(ctx, { buffer: white, loop: true }), f = new BiquadFilterNode(ctx, { type, frequency: f0, Q: q });
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len);
    s.connect(f).connect(env(to, t, pts)); s.start(t, rnd()); s.stop(t + len + .05);
  }
  function tone(to, t, len, f0, f1, level, attack = .004) {
    const o = new OscillatorNode(ctx, { frequency: f0 }); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len * .8);
    o.connect(env(to, t, [[attack, level, 1], [len, .00001]])); o.start(t); o.stop(t + len + .02);
  }
  const at = fn => (...a) => { try { if (ctx.state === 'suspended') ctx.resume(); setup(); fn(ctx.currentTime + .004, ...a); } catch (e) { console.warn('SL-M5 sound', e); } };

  function bedStop(t, fade) {
    if (!bed) return; const b = bed; bed = null;
    b.g.gain.cancelScheduledValues(t); b.g.gain.setTargetAtTime(0, t, fade / 3); b.s.stop(t + fade * 2);
  }
  return {
    warm: at(() => {}),
    /** Cue lever over centre, then the piston breathing upward. */
    cue: at((t, len = .95) => {
      hiss(mech, t, .012, 'bandpass', 3400, 2300, 1.4, [[.001, .34, 1], [.012, .0004]]);
      hiss(mech, t + .052, .03, 'bandpass', 1500, 900, 1.1, [[.002, .42, 1], [.03, .0004]]);
      tone(mech, t + .052, .085, 196, 122, .13); tone(mech, t + .052, .03, 1720, 1600, .03, .001);
      hiss(mech, t + .09, len, 'bandpass', 420, 980, .9, [[.18, .105, 1], [len * .75, .07, 1], [len, .0004]]);
      tone(mech, t + len + .02, .07, 128, 84, .055);
    }),
    /** Jewel bearings: more felt than heard. */
    swing: at((t, len = 2.3) => {
      hiss(mech, t, len, 'bandpass', 260, 420, .7, [[len * .45, .088, 1], [len, .0004]]);
      hiss(mech, t + len * .1, len * .8, 'bandpass', 2300, 3100, 2.5, [[len * .4, .015, 1], [len * .8, .0002]]);
    }),
    lower: at((t, len = 2.3) => {
      hiss(mech, t, .012, 'bandpass', 2900, 2100, 1.4, [[.001, .20, 1], [.012, .0004]]);
      tone(mech, t + .002, .06, 170, 118, .07);
      hiss(mech, t + .05, len, 'bandpass', 760, 330, .9, [[.3, .08, 1], [len * .8, .038, 1], [len, .0003]]);
    }),
    /** Diamond meets lacquer: a soft low thud in the speakers, a scrape as it finds the groove, then the surface opens up. */
    contact: at((t, rate = 1) => {
      tone(pick, t, .19, 88, 41, .33, .007); tone(pick, t + .004, .10, 152, 74, .14, .005); tone(pick, t + .062, .15, 62, 38, .15, .008);
      hiss(pick, t, .035, 'lowpass', 1500, 420, .6, [[.002, .15, 1], [.035, .0004]]);
      hiss(pick, t + .016, .11, 'bandpass', 2400, 3600, 1.2, [[.012, .050, 1], [.11, .0004]]);
      tone(mech, t, .05, 240, 150, .035);
      for (let i = 0; i < 9; i++) hiss(pick, t + .05 + rnd() ** 1.6 * .55, .004, 'bandpass', 2200 + rnd() * 3200, 1800, 1.5, [[.0006, .10 + .22 * rnd() ** 2, 1], [.004, .0004]]);
      bedStop(t, .05);
      const s = new AudioBufferSourceNode(ctx, { buffer: groove, loop: true, playbackRate: rate }), tilt = new BiquadFilterNode(ctx, { type: 'highshelf', frequency: 5200, gain: 2.5 });
      const g = new GainNode(ctx, { gain: 0 }); g.gain.setValueAtTime(0, t + .01); g.gain.linearRampToValueAtTime(2.3, t + .13); g.gain.setTargetAtTime(1.8, t + .3, .8);
      s.connect(tilt).connect(g).connect(pick); s.start(t, rnd() * 1.2); bed = { s, g };
    }),
    /** The music arrives and the surface falls back behind it. */
    music: at(t => { if (bed) bed.g.gain.setTargetAtTime(.36, t, .9); }),
    rate: at((t, r) => { if (bed) bed.s.playbackRate.setTargetAtTime(r, t, .12); }),
    /** Stylus leaves the groove. */
    unground: at((t, len = .95) => {
      hiss(mech, t, .012, 'bandpass', 3400, 2300, 1.4, [[.001, .30, 1], [.012, .0004]]); tone(mech, t + .04, .08, 190, 120, .11);
      hiss(pick, t + .05, .05, 'bandpass', 1900, 3600, 1.4, [[.004, .12, 1], [.05, .0004]]); tone(pick, t + .05, .11, 104, 58, .17, .005);
      bedStop(t + .055, .07);
      hiss(mech, t + .09, len, 'bandpass', 420, 980, .9, [[.18, .09, 1], [len, .0004]]);
    }),
    /** Wand settles into the cradle. */
    park: at(t => { tone(mech, t, .07, 168, 104, .10); hiss(mech, t, .02, 'bandpass', 1250, 800, 1, [[.002, .16, 1], [.02, .0004]]); hiss(mech, t + .034, .01, 'bandpass', 2700, 2300, 1.6, [[.001, .07, 1], [.01, .0004]]); }),
    silence: at(t => bedStop(t, .12)),
  };
}
