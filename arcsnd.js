// The sounds of the three arcade cabinets, made on the spot like an old sound chip would: pulse waves, a triangle and
// noise, through a small cabinet speaker. No audio files. Every tune is in C minor, the key of the room's own music.
//   const s = makeSnd("kong"); s.jump(); s.roll(0.4, -0.2)      (a loop such as roll() falls silent by itself when
//   nobody calls it for a moment: a paused game, a closed menu or walking away needs nothing else)
// They follow the sounds switch and the sounds volume: LORE.fx() gives the audio context and that volume's gain, or null.
const src = () => { const L = window.LORE; return L && L.fx ? L.fx() : null };
const N = k => 261.626 * Math.pow(2, k / 12);                      // (0 is middle C)
let B = null;                                                      // the cabinet: speaker, waves, noise, loops
function cab() {
  const x = src(); if (!x) return null;
  if (B && B.ac === x.ac) { B.t = x.t; return B }
  const ac = x.ac, inp = ac.createGain(), hp = ac.createBiquadFilter(), pk = ac.createBiquadFilter(), lp = ac.createBiquadFilter(), co = ac.createDynamicsCompressor(), out = ac.createGain();
  hp.type = "highpass"; hp.frequency.value = 55; pk.type = "peaking"; pk.frequency.value = 1500; pk.Q.value = 0.7; pk.gain.value = 2.5;
  lp.type = "lowpass"; lp.frequency.value = 6800; lp.Q.value = 0.5;
  co.threshold.value = -16; co.knee.value = 10; co.ratio.value = 5; co.attack.value = 0.003; co.release.value = 0.14; out.gain.value = 0.56;
  inp.connect(hp); hp.connect(pk); pk.connect(lp); lp.connect(co); co.connect(out); out.connect(x.out);
  const pulse = d => { const n = 40, re = new Float32Array(n), im = new Float32Array(n); for (let i = 1; i < n; i++) { re[i] = Math.sin(2 * Math.PI * i * d) / (i * Math.PI); im[i] = (1 - Math.cos(2 * Math.PI * i * d)) / (i * Math.PI) } return ac.createPeriodicWave(re, im, { disableNormalization: true }) };
  // noise the old way: a random step held for a few samples, so it's grainy and gets a pitch when played slower
  const nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), q = nb.getChannelData(0); for (let i = 0, v = 0; i < q.length; i++) { if (i % 3 === 0) v = Math.random() < 0.5 ? -0.5 : 0.5; q[i] = v }
  B = { ac, inp, nb, t: x.t, w: { p50: pulse(0.5), p25: pulse(0.25), p12: pulse(0.125) }, loops: {} };
  return B;
}
const now = b => (b.t !== undefined ? b.t : b.ac.currentTime);
const panTo = (b, v) => { if (!b.ac.createStereoPanner) return b.inp; const p = b.ac.createStereoPanner(); p.pan.value = Math.max(-0.6, Math.min(0.6, v)); p.connect(b.inp); return p };
// one note. f: pitch, to: slides there, d: length, v: loudness, w: wave (p50 p25 p12 tri saw), at: seconds from now, hold: part of d at full level
function tone({ f, to, d = 0.1, v = 0.2, w = "p25", at = 0, pan = 0, hold = 0.3, vib = 0, a = 0.003 }) {
  const b = cab(); if (!b) return;
  const t = now(b) + at, o = b.ac.createOscillator(), g = b.ac.createGain();
  if (b.w[w]) o.setPeriodicWave(b.w[w]); else o.type = w === "saw" ? "sawtooth" : "triangle";
  o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  if (vib) { const l = b.ac.createOscillator(), lg = b.ac.createGain(); l.frequency.value = 17; lg.gain.value = f * vib; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + d + 0.02) }
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, t + Math.max(a, d * hold)); g.gain.exponentialRampToValueAtTime(v * 0.004, t + d); g.gain.linearRampToValueAtTime(0, t + d + 0.01);
  o.connect(g); g.connect(pan ? panTo(b, pan) : b.inp); o.start(t); o.stop(t + d + 0.02);
}
// a burst of noise. r: how fast it's played (its pitch), to: slides there, f: lowpass
function hiss({ r = 1, to, d = 0.1, v = 0.2, at = 0, pan = 0, f = 0, hold = 0.1 }) {
  const b = cab(); if (!b) return;
  const t = now(b) + at, s = b.ac.createBufferSource(), g = b.ac.createGain(); let n = s;
  s.buffer = b.nb; s.loop = true; s.playbackRate.setValueAtTime(r, t); if (to) s.playbackRate.exponentialRampToValueAtTime(to, t + d);
  if (f) { n = b.ac.createBiquadFilter(); n.type = "lowpass"; n.frequency.value = f; s.connect(n) }
  g.gain.setValueAtTime(v, t); g.gain.setValueAtTime(v, t + d * hold); g.gain.exponentialRampToValueAtTime(v * 0.004, t + d); g.gain.linearRampToValueAtTime(0, t + d + 0.01);
  n.connect(g); g.connect(pan ? panTo(b, pan) : b.inp); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.02);
}
// a tune: [note, steps] pairs, null rests; step is the length of one
const tune = (notes, step, o = {}) => { let at = o.at || 0; for (const [k, n] of notes) { if (k !== null) tone({ d: step * n * (o.len || 0.92), v: 0.16, ...o, f: N(k), at }); at += step * n } return at };
// a loop that lives only as long as it's being asked for
function loop(name, make) {
  const b = cab(); if (!b) return null; let L = b.loops[name];
  if (!L) { const g = b.ac.createGain(); g.gain.value = 0; const p = b.ac.createStereoPanner ? b.ac.createStereoPanner() : null; if (p) { g.connect(p); p.connect(b.inp) } else g.connect(b.inp); L = b.loops[name] = make(b, g); L.g = g; L.p = p }
  L.b = b; return L;
}
const keep = (L, v, pan) => { const t = now(L.b), g = L.g.gain; g.cancelScheduledValues(t); g.setTargetAtTime(v, t, 0.03); g.setTargetAtTime(0, t + 0.2, 0.05); if (L.p && pan !== undefined) L.p.pan.setTargetAtTime(Math.max(-0.6, Math.min(0.6, pan)), t, 0.05) };
const glide = (L, p, v, k = 0.03) => p.setTargetAtTime(v, now(L.b), k);

const coin = () => { tone({ f: N(12), d: 0.05, v: 0.13, w: "p50" }); tone({ f: N(15), d: 0.05, v: 0.13, w: "p50", at: 0.05 }); tone({ f: N(22), d: 0.2, v: 0.13, w: "p50", at: 0.1 }) };
const record = () => { tune([[12, 1], [15, 1], [19, 1], [22, 1], [24, 1], [19, 1], [24, 4]], 0.075, { w: "p25", v: 0.15 }); tune([[0, 2], [7, 2], [3, 2], [12, 4]], 0.075, { w: "tri", v: 0.19 }) };

const KIT = {
  kong: () => { let foot = 0; return {
    start() { coin(); tune([[0, 1], [0, 1], [7, 1], [3, 1], [5, 2], [7, 2]], 0.08, { at: 0.26, w: "p50", v: 0.12 }); tune([[-12, 2], [-5, 2], [-12, 2], [-5, 2]], 0.08, { at: 0.26, w: "tri", v: 0.2 }) },
    step(pan) { foot ^= 1; tone({ f: N(foot ? 0 : -2), to: N(foot ? -5 : -7), d: 0.04, v: 0.085, w: "p25", pan }) },
    climb(pan) { foot ^= 1; tone({ f: N(foot ? 12 : 15), d: 0.04, v: 0.085, w: "p12", pan }) },
    jump(pan) { tone({ f: N(3), to: N(20), d: 0.2, v: 0.12, w: "p50", pan, hold: 0.5 }) },
    land(pan) { tone({ f: 170, to: 80, d: 0.06, v: 0.2, w: "tri", pan }); hiss({ r: 0.35, d: 0.04, v: 0.05, pan }) },
    toss() { tone({ f: 120, to: 62, d: 0.2, v: 0.19, w: "p25", pan: -0.45, vib: 0.12, hold: 0.4 }); hiss({ r: 0.16, to: 0.07, d: 0.2, v: 0.22, pan: -0.45, f: 1200 }) },   // (Kong's grunt)
    thunk(pan, near) { tone({ f: 210, to: 88, d: 0.1, v: 0.16 + 0.16 * near, w: "tri", pan }); hiss({ r: 0.3, to: 0.12, d: 0.06, v: 0.05 + 0.08 * near, pan, f: 2400 }) },
    roll(v, pan, sp) { const L = loop("roll", (b, g) => { const s = b.ac.createBufferSource(), f = b.ac.createBiquadFilter(), am = b.ac.createGain(), o = b.ac.createOscillator(), og = b.ac.createGain(); s.buffer = b.nb; s.loop = true; s.playbackRate.value = 0.12; f.type = "lowpass"; f.frequency.value = 620; am.gain.value = 0.6; o.frequency.value = 11; og.gain.value = 0.4; o.connect(og); og.connect(am.gain); s.connect(f); f.connect(am); am.connect(g); s.start(now(b)); o.start(now(b)); return { o } }); if (L) { keep(L, v * v * 0.27, pan); glide(L, L.o.frequency, 8 + sp * 0.12, 0.1) } },
    point(pan) { tone({ f: N(19), d: 0.06, v: 0.12, w: "p25", pan }); tone({ f: N(24), d: 0.16, v: 0.12, w: "p25", pan, at: 0.06 }) },
    die(pan) { hiss({ r: 0.5, to: 0.15, d: 0.18, v: 0.22, pan }); [12, 10, 7, 5, 3, 0, -2, -5].forEach((k, i) => tone({ f: N(k), to: N(k - 2), d: 0.09, v: 0.13, w: "p50", at: 0.12 + i * 0.085, pan })); tone({ f: 140, to: 50, d: 0.22, v: 0.3, w: "tri", at: 0.84, pan }) },
    win() { [0, 3, 7, 10, 12, 15, 19, 22, 24, 27, 31].forEach((k, i) => tone({ f: N(k), d: 0.13, v: 0.15, w: "p25", at: i * 0.055, pan: 0.3 })); tune([[24, 2], [22, 2], [24, 5]], 0.09, { at: 0.66, w: "p50", v: 0.15 }); tune([[-12, 2], [-2, 2], [0, 5]], 0.09, { at: 0.66, w: "tri", v: 0.2 }) },
    level() { tune([[0, 1], [7, 1], [12, 2]], 0.08, { w: "p50", v: 0.12 }) },
    over() { tune([[7, 2], [3, 2], [5, 2], [2, 2], [0, 5]], 0.11, { w: "p50", v: 0.13 }); tune([[-5, 4], [-10, 4], [-12, 5]], 0.11, { w: "tri", v: 0.2 }) }, record } },

  invaders: () => { let beat = 0; const LOW = [-24, -21, -26, -17]; return {
    start() { coin(); tune([[-12, 1], [0, 1], [-9, 1], [3, 1], [-5, 1], [7, 1], [12, 3]], 0.07, { at: 0.26, w: "p12", v: 0.14 }) },
    march() { const k = LOW[beat++ % 4]; tone({ f: N(k), to: N(k - 1), d: 0.1, v: 0.2, w: "tri", hold: 0.5 }); tone({ f: N(k), d: 0.06, v: 0.045, w: "p50" }) },
    down() { tone({ f: N(-12), to: N(-19), d: 0.12, v: 0.09, w: "p25" }) },
    shoot(pan) { tone({ f: 1500, to: 240, d: 0.17, v: 0.1, w: "p25", pan, hold: 0.2 }) },
    hit(r, pan) { const k = [15, 12, 7, 3][r]; hiss({ r: 0.8, to: 0.2, d: 0.13, v: 0.14, pan }); tone({ f: N(k + 12), to: N(k - 9), d: 0.13, v: 0.1, w: "p50", pan }) },
    bomb(pan) { tone({ f: 760, to: 330, d: 0.2, v: 0.035, w: "tri", pan, hold: 0.5 }) },
    zap(pan) { hiss({ r: 1.4, to: 0.5, d: 0.08, v: 0.1, pan }); tone({ f: N(31), to: N(19), d: 0.07, v: 0.07, w: "p12", pan }) },
    ufo(pan) { const L = loop("ufo", (b, g) => { const o = b.ac.createOscillator(), l = b.ac.createOscillator(), lg = b.ac.createGain(); o.setPeriodicWave(b.w.p25); o.frequency.value = N(13.5); l.type = "square"; l.frequency.value = 6.5; lg.gain.value = N(13.5) * 0.14; l.connect(lg); lg.connect(o.frequency); o.connect(g); o.start(now(b)); l.start(now(b)); return {} }); if (L) keep(L, 0.05, pan) },
    ufoHit(pan) { hiss({ r: 0.7, to: 0.15, d: 0.25, v: 0.18, pan }); [12, 19, 15, 22, 24, 31].forEach((k, i) => tone({ f: N(k), d: 0.08, v: 0.12, w: "p25", at: 0.05 + i * 0.06, pan })) },
    die(pan) { hiss({ r: 0.55, to: 0.05, d: 0.95, v: 0.34, pan, hold: 0.25 }); tone({ f: 300, to: 38, d: 0.7, v: 0.2, w: "p50", pan, vib: 0.2 }); tone({ f: 110, to: 34, d: 0.8, v: 0.3, w: "tri", pan }) },
    wave() { tune([[0, 1], [3, 1], [7, 1], [12, 1], [15, 1], [12, 1], [19, 3]], 0.07, { w: "p12", v: 0.14 }); tune([[-12, 3], [-5, 3], [0, 3]], 0.07, { w: "tri", v: 0.19 }) },
    over() { tune([[12, 1], [10, 1], [7, 1], [8, 1], [7, 1], [3, 1], [2, 1], [0, 5]], 0.12, { w: "p12", v: 0.15 }); tune([[-12, 4], [-17, 3], [-12, 5]], 0.12, { w: "tri", v: 0.2 }) }, record } },

  racer: () => { let run = 0; return {
    start() { run = 0; coin(); tone({ f: N(0), d: 0.1, v: 0.13, w: "p50", at: 0.36 }); tone({ f: N(0), d: 0.1, v: 0.13, w: "p50", at: 0.62 }); tone({ f: N(12), d: 0.34, v: 0.14, w: "p50", at: 0.88, hold: 0.6 }) },
    // the motor: es is the speed (about 0.3 to 1.5); it pulls away from standing still and climbs through its gears, so its
    // note keeps rising and dropping back
    motor(sp, steer, off, dt) {
      run += dt; const es = sp * (1 - 0.85 * Math.exp(-run / 1.1));
      const L = loop("motor", (b, g) => { const o = b.ac.createOscillator(), o2 = b.ac.createOscillator(), g2 = b.ac.createGain(), f = b.ac.createBiquadFilter(); o.setPeriodicWave(b.w.p25); o2.type = "sawtooth"; g2.gain.value = 0.55; f.type = "lowpass"; f.frequency.value = 700; f.Q.value = 1.2; o.connect(f); o2.connect(g2); g2.connect(f); f.connect(g); o.start(now(b)); o2.start(now(b)); return { o, o2, f } });
      if (!L) return;
      const u = Math.max(0, es - 0.08) * 8, gear = Math.min(10, Math.floor(u)), r = Math.min(1.2, u - gear), hz = (54 + gear * 5) * (1 + r * 0.55) * (1 + 0.012 * Math.sin(now(L.b) * 31)) * (1 - Math.abs(steer) * 0.03);
      glide(L, L.o.frequency, hz, 0.05); glide(L, L.o2.frequency, hz * 0.503, 0.05); glide(L, L.f.frequency, 420 + es * 520, 0.08); keep(L, off ? 0.09 : 0.115, 0);
    },
    dirt(v) { const L = loop("dirt", (b, g) => { const s = b.ac.createBufferSource(), f = b.ac.createBiquadFilter(), am = b.ac.createGain(), o = b.ac.createOscillator(), og = b.ac.createGain(); s.buffer = b.nb; s.loop = true; s.playbackRate.value = 0.2; f.type = "lowpass"; f.frequency.value = 900; am.gain.value = 0.55; o.type = "square"; o.frequency.value = 19; og.gain.value = 0.45; o.connect(og); og.connect(am.gain); s.connect(f); f.connect(am); am.connect(g); s.start(now(b)); o.start(now(b)); return {} }); if (L) keep(L, 0.3 * v, 0) },
    tyres(v, pan) { const L = loop("tyres", (b, g) => { const s = b.ac.createBufferSource(), f = b.ac.createBiquadFilter(); s.buffer = b.nb; s.loop = true; s.playbackRate.value = 0.9; f.type = "bandpass"; f.frequency.value = 1250; f.Q.value = 9; s.connect(f); f.connect(g); s.start(now(b)); return {} }); if (L) keep(L, 0.3 * v, pan) },
    pass(pan) { hiss({ r: 0.9, to: 0.3, d: 0.26, v: 0.09, pan, hold: 0.3 }); tone({ f: 330, to: 175, d: 0.26, v: 0.07, w: "p25", pan, hold: 0.4 }) },
    crash(pan) { run = Math.min(run, 0.5); hiss({ r: 0.7, to: 0.1, d: 0.5, v: 0.34, pan, hold: 0.15 }); hiss({ r: 1.6, d: 0.12, v: 0.12, pan, at: 0.05 }); tone({ f: 190, to: 45, d: 0.35, v: 0.3, w: "tri", pan }); tone({ f: 620, to: 110, d: 0.3, v: 0.1, w: "p12", pan, vib: 0.25 }) },
    die() { hiss({ r: 0.5, to: 0.05, d: 1.0, v: 0.32, hold: 0.25, at: 0.12 }); tone({ f: 150, to: 30, d: 0.95, v: 0.16, w: "p25", at: 0.1, hold: 0.7 }) },
    over() { tune([[12, 2], [7, 2], [10, 2], [5, 2], [3, 1], [2, 1], [0, 5]], 0.095, { w: "p25", v: 0.14 }); tune([[-12, 4], [-14, 4], [-12, 6]], 0.095, { w: "tri", v: 0.2 }) }, record } }
};
// (a name a game doesn't have, or a browser that refuses something, is never a reason for the game to stop)
export function makeSnd(kind) { const k = KIT[kind](), o = {}; for (const n of Object.keys(k)) o[n] = (...a) => { try { k[n](...a) } catch (e) {} }; return o }
