// The dragon on the My dragon button, from the side: one line drawing that grows up. k is 0 for a hatchling (big head, short neck, a stub of a wing) and 1 for a grown one (long neck, swept horn, great wing).
const mix = (a, b, k) => a + (b - a) * k, n = v => +v.toFixed(2);
// his outline from the snout, under the jaw and round: [x, y] young, [x, y] grown, and how round the corner is at each age
const BODY = [[21.2, 9.2, 22.4, 6.6, .45, .2], [18.4, 12.4, 18.6, 7.9, .4, .2], [15.6, 12.6, 17.0, 8.2, .3, .3], [16.6, 16.8, 16.2, 14.2, .4, .4], [17.4, 21.2, 17.6, 21.4, .2, .1], [14.4, 21.2, 14.8, 21.4, .2, .1], [13.2, 19.4, 13.2, 17.2, .4, .4], [12.0, 21.2, 11.4, 21.4, .2, .1], [7.6, 21.2, 8.2, 21.4, .3, .1], [6.6, 18.8, 7.4, 17.4, .3, .3], [4.0, 20.6, 3.4, 20.4, .45, .45], [2.4, 16.8, 1.2, 14.6, .1, .02], [4.8, 17.6, 4.2, 17.0, .45, .45], [6.8, 14.2, 7.6, 13.2, .4, .4], [10.0, 12.6, 12.6, 12.0, .35, .4], [9.0, 8.4, 14.2, 6.6, .45, .4], [10.4, 5.0, 15.0, 4.3, .2, .1], [9.6, 2.4, 11.8, 1.6, .15, .02], [14.8, 3.8, 17.6, 3.4, .45, .2]];
// the wing: shoulder, wrist, tip, a point of the ragged edge, and back to his side
const WING = [[9.7, 12.9, 12.2, 12.1], [7.0, 9.0, 8.8, 2.4], [2.2, 10.6, 1.2, 7.6], [4.7, 12.2, 4.4, 9.6], [6.9, 14.2, 7.9, 13.1]];
export function face(k) {
  const P = BODY.map(p => [mix(p[0], p[2], k), mix(p[1], p[3], k), mix(p[4], p[5], k)]), N = P.length, to = (a, b, t) => n(mix(a[0], b[0], t)) + ' ' + n(mix(a[1], b[1], t));
  const body = P.map((p, i) => (i ? 'L' : 'M') + to(p, P[(i + N - 1) % N], p[2]) + 'Q' + n(p[0]) + ' ' + n(p[1]) + ' ' + to(p, P[(i + 1) % N], p[2])).join('') + 'Z';
  const W = WING.map(p => [mix(p[0], p[2], k), mix(p[1], p[3], k)]), q = i => n(W[i][0]) + ' ' + n(W[i][1]), dip = (a, b) => `Q${n((W[a][0] + W[b][0]) / 2 + .7)} ${n((W[a][1] + W[b][1]) / 2 - .9)} ${q(b)}`;
  return `<path d="${body}"/><path d="M${q(0)}L${q(1)}L${q(2)}${dip(2, 3)}${dip(3, 4)}"/><path stroke-width="${n(mix(2.3, 1.2, k))}" d="M${n(mix(15.2, 17.6, k))} ${n(mix(8, 5.7, k))}v.01"/>`;
}
