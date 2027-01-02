// Writes a packed file (room.bin, clips.bin …) so that gzip makes it smaller, for the preview: the server of a website sends gzip
// anyway. Nothing is lost: the page gets the very same bytes back, see loose() in site/js/tight.js. The app keeps the plain files.
// Each block of the numbers is written as the difference to what the numbers before it suggest, first all low bytes, then all high ones.
import { BLOCK, MARK, loose } from '../site/js/tight.js';
const bits = (c, n) => {
  let s = 0;
  for (let i = 0; i < 256; i++) if (c[i]) s -= c[i] * Math.log2(c[i] / n);
  return s;
};
/** The differences of one block. wide: bytes a number has, back: how many bytes ago the one before it is, twice: goes on in a straight line. */
function apart(view, from, to, wide, back, twice, out) {
  const n = Math.floor((to - from) / wide);
  for (let i = 0; i < n; i++) {
    const p = from + i * wide,
      a = p >= back ? view(p - back) : 0,
      b = twice && p >= 2 * back ? view(p - 2 * back) : a;
    const d = view(p) - (twice ? 2 * a - b : a);
    for (let k = 0; k < wide; k++) out[k * n + i] = d >> (8 * k);
  }
  return n * wide;
}
/** How many bits it takes, about. Every byte place has its own count. */
function cost(out, used, wide) {
  const n = used / wide;
  let s = 0;
  for (let k = 0; k < wide; k++) {
    const c = new Uint32Array(256);
    for (let i = k * n; i < (k + 1) * n; i++) c[out[i]]++;
    s += bits(c, n);
  }
  return s;
}
export function tight(file) {
  const src = new Uint8Array(file.buffer, file.byteOffset, file.length),
    dv = new DataView(src.buffer, src.byteOffset, src.length),
    head = 4 + dv.getUint32(0, true),
    V = { 1: (p) => src[p], 2: (p) => dv.getUint16(p, true), 4: (p) => dv.getInt32(p, true) },
    tmp = new Uint8Array(BLOCK),
    plans = [],
    body = new Uint8Array(src.length - head);
  for (let from = head; from < src.length; from += BLOCK) {
    const to = Math.min(src.length, from + BLOCK),
      some = Math.min(to, from + BLOCK / 8);
    const all = [];
    const c = new Uint32Array(256);
    for (let i = from; i < some; i++) c[src[i]]++;
    all.push([bits(c, some - from), 0, 0, 0]);
    for (const wide of [1, 2, 4])
      // near ones all, and far ones where a movement has the same bone again: eight bytes for each bone
      for (let back = wide; back <= [0, 16, 480, 0, 64][wide]; back += back < 32 ? wide : 8)
        for (const twice of [0, 1]) all.push([cost(tmp, apart(V[wide], from, some, wide, back, twice, tmp), wide), wide, back, twice]);
    for (const wide of [2, 4]) all.push([cost(tmp, apart(V[wide], from, some, wide, 1 << 30, 0, tmp), wide), wide, 0, 0]);
    let best = null;
    for (const [, wide, back, twice] of all.sort((a, b) => a[0] - b[0]).slice(0, 8)) {
      const out = new Uint8Array(to - from);
      let used = 0,
        s;
      if (wide) used = apart(V[wide], from, to, wide, back || 1 << 30, twice, out);
      out.set(src.subarray(from + used, to), used);
      if (wide) s = cost(out, used, wide);
      else {
        const h = new Uint32Array(256);
        for (const x of out) h[x]++;
        s = bits(h, out.length);
      }
      if (!best || s < best.s) best = { s, out, plan: wide | (twice << 3) | (back << 4) };
    }
    plans.push(best.plan);
    body.set(best.out, from - head);
  }
  const p = new Uint8Array(new Uint32Array([MARK, src.length, head, ...plans]).buffer),
    made = Buffer.concat([p, src.subarray(0, head), body]);
  const same = new Uint8Array(loose(made.buffer.slice(made.byteOffset, made.byteOffset + made.length)));
  if (Buffer.compare(Buffer.from(same), Buffer.from(src))) throw new Error('A packed file doesn’t come back as it was.');
  return made;
}
