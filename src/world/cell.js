// Reads the packed squares of the real map: used by the workers that build the ground, and by the map he picks places on. Nothing here may
// import three.js, because import maps do not reach workers.
const inflate = async s => new Uint8Array(await new Response(s.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
let packs = null; // many squares share one file: ask for just the bytes of this one
async function piece(base, name) { packs ||= fetch(base + 'index.json').then(r => r.json()); const e = (await packs)[name]; if (!e) return null; const [p, o, n] = e, r = await fetch(base + p + '.bin', { headers: { Range: `bytes=${o}-${o + n - 1}` } }); if (!r.ok) return null; const b = await r.arrayBuffer(); return r.status === 206 ? b : b.slice(o, o + n); }
export async function open(base, name) {
  const f = await piece(base, name); if (!f) return null; const d = await inflate(new Blob([f]).stream()); return name === 'marks' ? JSON.parse(new TextDecoder().decode(d)) : parse(d);
}
// a column is stored as it is, or (in the slim copy made for uploading) in one of three tighter ways: 1 small signs, 2 the same with the first
// point of every line kept apart, 3 house positions as steps from one 32 m square to the next (4 marks its second half)
export function parse(d) {
  const n = new DataView(d.buffer, d.byteOffset).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(d.subarray(4, 4 + n))), o = { J }; let q = 4 + n;
  const two = m => { const a = new Uint16Array(m); for (let i = 0; i < m; i++) a[i] = d[q + i] | d[q + m + i] << 8; q += m * 2; return a; }, un = v => v >>> 1 ^ -(v & 1);
  for (const [k, t, m, how, by, by2] of J.f) {
    const s = +t[1]; if (!how) { if (s === 1) { o[k] = d.subarray(q, q + m); q += m; } else if (s === 2) { const a = two(m); o[k] = t[0] === 'i' ? new Int16Array(a.buffer) : a; } else { o[k] = new Int32Array(d.slice(q, q + m * 4).buffer); q += m * 4; } }
    else if (how === 1) { const a = two(m), b = o[k] = new Int16Array(m); for (let i = 0; i < m; i++) b[i] = un(a[i]); }
    else if (how === 2) { const L = o[by], a = two(L.length), r = two(m - L.length), b = o[k] = new Int16Array(m); for (let i = 0, p = 0, j = 0; i < L.length; i++) for (let c = 0; c < L[i]; c++) b[p++] = un(c ? r[j++] : a[i]) * by2; }
    else if (how === 3) { const x = o[k] = new Uint16Array(m), z = o['r.z'] = new Uint16Array(m), X = q, Z = q + m; q += 2 * m; const D = two(m); let c = 0; for (let i = 0; i < m; i++) { c = c + D[i] & 1023; let u = 0, v = 0; for (let b = 0; b < 5; b++) { u |= (c >> 2 * b & 1) << b; v |= (c >> 2 * b + 1 & 1) << b; } x[i] = u << 7 | d[X + i]; z[i] = v << 7 | d[Z + i]; } }
  }
  if (J.c) { o.at = {}; for (const k in J.c) { const a = o.at[k] = new Int32Array(65); for (let i = 0; i < 64; i++) a[i + 1] = a[i] + J.c[k][i]; } } return o;
}
