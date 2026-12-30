// How sharp the picture is drawn. It gives way when the machine cannot keep up, and comes back as soon as it can.
// A single hiccup (a town arriving, a tab left and come back to) is not slowness, and what counts as slow depends on the screen he is seen on.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), N = 40;
export class Sharp {
  constructor(lo, hi) { this.lo = lo; this.hi = hi; this.k = 1; this.tick = 0; this.D = []; this.clear(); this.wait = 3; this.top = hi; this.topT = 0; this.trial = 0; this.base = null; }
  clear(n = 12) { this.R = []; this.skip = n; this.bad = this.good = 0; }
  // every beat of the screen, drawn on or not: how often it can show something new
  beat(d) { if (d < 3 || d > 120) return; const D = this.D; D.push(d); if (D.length < 60) return; const s = [...D].sort((a, b) => a - b), q = s[8], L = s.filter(v => v >= q * .8 && v < q * 1.25), e = L.reduce((a, b) => a + b, 0) / L.length; this.seen = e; D.length = 0; if (!this.tick || e < this.tick * .93) { if (this.tick) this.clear(); this.tick = Math.min(e, 16.7); /* a slower screen than that has to prove it, below */ } else if (e < this.tick * 1.07) this.tick += (e - this.tick) * .3; }
  // one picture for every beat, or every second or third on a quick screen
  get every() { return this.tick ? Math.max(1, Math.ceil(12.5 / this.tick)) : 1; }
  get gate() { return this.tick ? (this.every - .35) * this.tick : 14.2; }
  set(k) { k = clamp(k, this.lo, this.hi); if (Math.abs(k - this.k) < .002) return false; this.k = k; this.clear(); return true; }
  // after every picture. true: draw at another size from now on
  frame(raw) {
    if (!this.tick || raw > 120) { if (raw > 400) this.clear(30); return false; } if (this.skip-- > 0) return false; const R = this.R; R.push(raw); if (R.length < N) return false; R.sort((a, b) => a - b); let s = 0; for (let i = 0; i < N - 2; i++) s += R[i]; const ms = s / (N - 2), goal = this.every * this.tick, load = ms / goal; R.length = 0; this.topT -= ms * N / 1000; if (this.topT < 0) this.top = this.hi;
    if (load > 1.06) { this.good = 0; if (++this.bad < (load > 1.4 ? 1 : 2)) return false; this.bad = 0;
      if (this.trial) { /* the last step up was one too many */ const to = this.trial; this.trial = 0; this.top = to; this.topT = 4 * this.wait; this.wait = Math.min(12, this.wait * 2); return this.set(to); }
      this.base ||= { ms, k: this.k }; if (this.k <= this.lo + .002) { /* as low as it goes: if that has not helped, it was never the picture that held things up */ if (ms > this.base.ms * .95) { const to = this.base.k; this.base = null; this.tick = Math.max(this.tick, this.seen || 0); return this.set(to); } return false; } return this.set(this.k * (load > 1.4 ? .86 : .93)); }
    this.bad = 0; if (load > 1.03) return false; this.base = null; if (this.trial && this.good > 1) { this.trial = 0; this.wait = Math.max(3, this.wait - 1); } if (++this.good < this.wait || this.k >= this.top - .002) return false; this.trial = this.k; return this.set(Math.min(this.top, this.k * 1.07));
  }
}
