// Four half-metre sheets. Work in integer texels on a torus, including the
// neighbours used for the slopes. No padding or cross-talk between mip chains.
export const side = 256;
const mask = side - 1, area = side * side;
const tau = Math.PI * 2;
const at = (x: number, y: number) => (y & mask) * side + (x & mask);
const byte = (s: number) => Math.max(0, Math.min(255, Math.round(128 + 127 * s)));

export function fineTiles() {
  const pixels = new Uint8Array(area * 4 * 4);
  const height = new Float32Array(area);
  let seed = 0x471506;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  // Red and green store signed slopes, blue a small pigment variation,
  // alpha how polished the spot is. Slopes filter to flat at a distance.
  function pack(layer: number, relief: number, polish: number) {
    let mean = 0;
    for (const h of height) mean += h / area;
    for (let y = 0; y < side; ++y) for (let x = 0; x < side; ++x) {
      const i = at(x, y), p = 4 * (layer * area + i);
      const h = height[i] - mean;
      pixels[p] = byte((height[at(x+1,y)] - height[at(x-1,y)]) * relief);
      pixels[p+1] = byte((height[at(x,y+1)] - height[at(x,y-1)]) * relief);
      pixels[p+2] = byte(h);
      pixels[p+3] = byte(h * polish + .12 * (random() - .5));
    }
  }

  // Wood. Fibres wander together, with short dark splits following a ring.
  const rows = Float32Array.from({length:side}, () => random() - .5);
  for (let y = 0; y < side; ++y) for (let x = 0; x < side; ++x) {
    const u = tau*x/side, v = tau*y/side;
    const t = y + 2.2*Math.sin(u + Math.sin(2*v)) + .55*Math.sin(4*u + v);
    const j = Math.floor(t), f = t-j;
    const grain = rows[j & mask]*(1-f) + rows[(j+1) & mask]*f;
    height[at(x,y)] = grain * (.73 + .32*Math.sin(5*u + 9*v))
      - .36 * Math.max(0, Math.cos(t*tau*29/side))**6 + .1*(random()-.5);
  }
  pack(0, .8, 1.4);

  // Mineral pores. Scatter shallow pits with worn lips over much finer grit.
  for (let i = 0; i < area; i++) height[i] = .24*(random()-.5);
  for (let i = 0; i < 2200; i++) {
    const cx = random()*side, cy = random()*side, r = .75+2.3*random()**3;
    for (let y = Math.floor(cy-r); y <= cy+r; y++) for (let x = Math.floor(cx-r); x <= cx+r; x++) {
      const q = ((x-cx)**2 + (y-cy)**2)/(r*r);
      if (q < 1) height[at(x,y)] += (1-q)*(1.25*q-.78);
    }
  }
  pack(1, .86, 1.15);

  // Brushed metal. Fine parallel strokes, interrupted by occasional longer
  // scoring across the brush direction. Fractional positions soften the cut.
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++)
    height[at(x,y)] = .36*rows[y] + .1*(random()-.5);
  for (let i = 0; i < 600; i++) {
    const x = Math.floor(random()*side), y = random()*side;
    const length = 8 + Math.floor(83*random()), slope = (random()-.5)*(i%9 ? .055 : .64);
    for (let j = 0; j < length; j++) {
      const t = y + slope*j, k = Math.floor(t), f = t-k;
      const cut = .43*Math.sin(Math.PI*j/length);
      height[at(x+j,k)] -= (1-f)*cut;
      height[at(x+j,k+1)] -= f*cut;
    }
  }
  pack(2, .65, 2.0);

  // Cloth. The warp and weft take turns passing over one another.
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const u = tau*x/8, v = tau*y/8;
    height[at(x,y)] = .2*(Math.cos(2*u)+Math.cos(2*v))
      + .34*Math.cos(u)*Math.cos(v)*(Math.cos(2*u)-Math.cos(2*v)) + .1*(random()-.5);
  }
  pack(3, .72, 1.35);
  return pixels;
}
