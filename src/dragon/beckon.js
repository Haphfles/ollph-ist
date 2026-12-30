// A ring round the My dragon icon, every now and then, for somebody who has not found it yet. Once it has been opened it keeps quiet for a week.
const any = (a, b) => a + Math.random() * (b - a), KEY = 'ollpheist-mine', WEEK = 6048e5;
export class Beckon {
  // rest: the icon in the menu, fly: the one that looks in while he is playing. first: a longer wait at the start, so that he can find his feet
  constructor(rest, fly, kept) { this.el = { rest, fly }; this.kept = kept; this.known = Date.now() - (+kept(KEY) || 0) < WEEK; this.wait = { rest: 7, fly: any(70, 120) }; this.left = 0; this.at = null; }
  found() { this.known = true; this.kept(KEY, Date.now()); this.end(); }
  end() { if (this.at) this.el[this.at].classList.remove('call'); this.at = null; this.left = 0; }
  // at: where he is looking, 'rest' or 'fly', or nothing when it would be in the way
  update(dt, at) {
    if (this.at && this.at !== at) { /* cut short, so it may come back a little sooner */ this.wait[this.at] = this.at === 'fly' ? any(30, 60) : 8; this.end(); }
    if (this.known || !at) return; if (this.at) { if ((this.left -= dt) <= 0) this.end(); return; }
    if ((this.wait[at] -= dt) > 0) return; this.at = at; this.left = at === 'fly' ? 8 : 4.8; this.wait[at] = at === 'fly' ? any(200, 340) : any(22, 40); this.el[at].classList.add('call');
  }
}
