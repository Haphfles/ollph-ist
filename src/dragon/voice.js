// His voice, made from nothing: a torn, flapping throat, two notes that never agree, a chest you feel more than hear, and hot breath over the top.
const curve = k => { const c = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const v = i / 512 - 1; c[i] = Math.tanh(v * k + .18 * v * v * k) / Math.tanh(k * 1.18); } return c; };
const line = (p, T, L, dur) => { p.setValueAtTime(L[0][1], T); for (const [t, v] of L.slice(1)) p.linearRampToValueAtTime(v, T + t * dur); };
export class Voice {
  constructor(x, N, dest = x.destination, room = null) {
    this.x = x; this.N = N; this.last = -99; const c = x.createDynamicsCompressor(); c.threshold.value = -15; c.ratio.value = 5; c.attack.value = .006; c.release.value = .22; const g = this.out = x.createGain(); g.gain.value = .7; g.connect(c).connect(dest); if (room) { const w = x.createGain(); w.gain.value = .55; g.connect(w).connect(room); }
  }
  // a throat: folds that slap together unevenly, driven hard, then shaped by the size of the mouth
  throat(T, dur, f0, rough, mouth, env, gain) {
    { const k = this.k, m = L => L.map(([t, v]) => [t, v * k]); if (k !== 1) { f0 = m(f0); rough = m(rough); mouth = mouth.map(([F, q, g]) => [m(F), q, g]); dur /= k ** .8; gain *= .8; } }
    const x = this.x, sum = x.createGain(), drive = x.createWaveShaper(), amp = x.createGain(), end = T + dur + .1, src = []; sum.gain.value = .42; drive.curve = curve(5); drive.oversample = '2x';
    const flap = x.createGain(); flap.gain.value = .55; for (const [m, d] of [[1, .32], [.53, .22]]) { const o = x.createOscillator(), a = x.createGain(); o.type = 'sawtooth'; line(o.frequency, T, rough.map(([t, v]) => [t, v * m]), dur); a.gain.value = d; o.connect(a).connect(flap.gain); src.push(o); }
    // the same note slightly out with itself, and a sour one above it
    for (const [m, g, type] of [[1, 1, 'sawtooth'], [1.013, .8, 'sawtooth'], [.5, .9, 'square'], [1.414, .42, 'sawtooth'], [2.12, .2, 'sawtooth']]) { const o = x.createOscillator(), a = x.createGain(); o.type = type; line(o.frequency, T, f0.map(([t, v]) => [t, v * m]), dur); a.gain.value = g; o.connect(a).connect(sum); src.push(o); }
    { const n = x.createBufferSource(), a = x.createGain(), lp = x.createBiquadFilter(); n.buffer = this.N; n.loop = true; n.playbackRate.value = .5; lp.type = 'lowpass'; lp.frequency.value = 1500; a.gain.value = 1.5; n.connect(lp).connect(a).connect(sum); src.push(n); }
    sum.connect(flap).connect(drive); for (const [F, q, g] of mouth) { const b = x.createBiquadFilter(), a = x.createGain(); b.type = 'bandpass'; b.Q.value = q; line(b.frequency, T, F, dur); a.gain.value = g; drive.connect(b).connect(a).connect(amp); }
    amp.gain.setValueAtTime(0, T); for (const [t, v] of env) amp.gain.linearRampToValueAtTime(v * gain, T + t * dur); amp.connect(this.out); for (const o of src) { o.start(T, ...(o.buffer ? [Math.random() * 2] : [])); o.stop(end); }
  }
  hiss(T, dur, f, f1, q, g, att) { const x = this.x, s = x.createBufferSource(), b = x.createBiquadFilter(), a = x.createGain(); s.buffer = this.N; s.loop = true; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f, T); b.frequency.exponentialRampToValueAtTime(f1, T + dur); a.gain.setValueAtTime(0, T); a.gain.linearRampToValueAtTime(g, T + att); a.gain.exponentialRampToValueAtTime(1e-4, T + dur); s.connect(b).connect(a).connect(this.out); s.start(T, Math.random() * 2); s.stop(T + dur + .05); }
  chest(T, dur, f, f1, g) { const x = this.x, o = x.createOscillator(), a = x.createGain(); o.frequency.setValueAtTime(f, T); o.frequency.exponentialRampToValueAtTime(f1, T + dur); a.gain.setValueAtTime(0, T); a.gain.linearRampToValueAtTime(g, T + .06); a.gain.exponentialRampToValueAtTime(1e-4, T + dur); o.connect(a).connect(this.out); o.start(T); o.stop(T + dur + .05); }
  // the full roar if he has been quiet for a while, a short snarl if not
  k = 1; // how small the throat is: a hatchling sits nearly an octave higher
  roar(now = this.x.currentTime) {
    const T = now + .01, r = .94 + Math.random() * .12, full = now - this.last > 3.2; this.last = now;
    if (!full) { this.throat(T, .75, [[0, 62 * r], [.25, 74 * r], [1, 40 * r]], [[0, 31], [1, 17]], [[[[0, 260], [.3, 430], [1, 210]], 2.6, 1.5], [[[0, 760], [.3, 1050], [1, 560]], 4, .8], [[[0, 2300], [1, 1700]], 3, .22]], [[.06, 1], [.5, .8], [1, 0]], .8); this.chest(T, .7, 58, 34, .6); return; }
    // drawn breath, then the whole animal behind it, sinking as it empties
    this.hiss(T, .30, 420, 1500, 1.4, .22, .24); const S = T + .16, d = 2.5; this.throat(S, d, [[0, 44 * r], [.10, 78 * r], [.30, 70 * r], [.62, 52 * r], [1, 27 * r]], [[0, 24], [.12, 37], [.6, 27], [1, 11]], [[[[0, 190], [.14, 500], [.5, 390], [1, 170]], 2.2, 1.7], [[[0, 520], [.14, 1180], [.5, 840], [1, 430]], 3.6, .95], [[[0, 1900], [.14, 2750], [1, 1500]], 3, .30]], [[.05, .75], [.14, 1], [.45, .85], [.75, .5], [1, 0]], 1);
    this.throat(S + .05, d * .8, [[0, 29 * r], [.2, 38 * r], [1, 21 * r]], [[0, 13], [1, 7]], [[[[0, 120], [.2, 230], [1, 100]], 1.6, 1.8]], [[.12, 1], [.6, .7], [1, 0]], .75); this.chest(S, 1.5, 64, 30, .9); this.hiss(S + .03, 1.7, 2600, 1100, .8, .16, .12); this.hiss(S + 1.5, 1.7, 520, 210, 1.2, .20, .5);
  }
  // while the fire pours out the throat keeps growling under it
  hold(on) {
    const x = this.x, T = x.currentTime; if (!this.h) { const g = x.createGain(), d = x.createWaveShaper(), s = x.createGain(), f = x.createGain(); g.gain.value = 0; d.curve = curve(4); s.gain.value = .4; f.gain.value = .5; for (const [w, a] of [[34, 1], [34.7, .8], [48.4, .4], [17.2, .8]]) { const o = x.createOscillator(), k = x.createGain(); o.type = 'sawtooth'; o.frequency.value = w; k.gain.value = a; o.connect(k).connect(s); o.start(); } for (const [w, a] of [[19, .3], [7.3, .22]]) { const o = x.createOscillator(), k = x.createGain(); o.type = 'sawtooth'; o.frequency.value = w; k.gain.value = a; o.connect(k).connect(f.gain); o.start(); } s.connect(f).connect(d); for (const [w, q, a] of [[150, 1.4, 1.1], [390, 2.4, .7], [980, 3, .26]]) { const b = x.createBiquadFilter(), k = x.createGain(); b.type = 'bandpass'; b.frequency.value = w; b.Q.value = q; k.gain.value = a; d.connect(b).connect(k).connect(g); } g.connect(this.out); this.h = g; }
    this.h.gain.setTargetAtTime(on ? .62 / this.k : 0, T, on ? .25 : .12); if (this.was && !on) { this.hiss(T, .9, 700, 240, 1.1, .20, .05); this.chest(T, .5, 46, 30, .35); } this.was = on;
  }
}
