/** Floor division of whole numbers, exact for any safe integers (negative ones too). */
export function idiv(n: number, d: number): number {
  let q = Math.floor(n / d);
  if (q * d > n) q--;
  else if ((q + 1) * d <= n) q++;
  return q;
}

/** A 32-bit hash of (seed, i, j, octave): the noise's lattice values. */
function lattice(seed: number, i: number, j: number, octave: number): number {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(i, 0xc2b2ae35) ^ Math.imul(j, 0x27d4eb2f) ^ Math.imul(octave + 1, 0x165667b1);
  // Math.imul uses only 32 bits. Fold higher lattice bits into the
  // hash too, preserving every legacy lattice value (including negatives).
  if(i!==(i|0))h^=Math.imul((i-(i|0))/4294967296,0x27d4eb2d);
  if(j!==(j|0))h^=Math.imul((j-(j|0))/4294967296,0x165667b5);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}

/** One octave of value noise at (x, z) mm, lattice spacing `l` mm: 0 to 65535, smooth between lattice points. */
export function valueNoise(seed: number, x: number, z: number, l: number, octave: number): number {
  const i = idiv(x, l);
  const j = idiv(z, l);
  const tx = x - i * l;
  const tz = z - j * l;
  // A whole-number smoothstep: 0 to l.
  const sx = idiv(tx * tx * (3 * l - 2 * tx), l * l);
  const sz = idiv(tz * tz * (3 * l - 2 * tz), l * l);
  const v = (a: number, b: number) => lattice(seed, a, b, octave) >>> 16;
  const top = v(i, j) + idiv((v(i + 1, j) - v(i, j)) * sx, l);
  const bottom = v(i, j + 1) + idiv((v(i + 1, j + 1) - v(i, j + 1)) * sx, l);
  return top + idiv((bottom - top) * sz, l);
}
