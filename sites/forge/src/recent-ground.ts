// Each field reader belongs to one recipe snapshot. Keep its small working
// set weakly, so leaving a world cannot keep its terrain alive.
type Sample = (x: number, y: number, z: number) => number;
const recent = new WeakMap<Sample, Float64Array>();

export function groundSample(read: Sample, x: number, y: number, z: number) {
  let points = recent.get(read);
  if (!points) {
    points = new Float64Array(128 * 4).fill(NaN);
    recent.set(read, points);
  }
  // Hash to a slot only. Check all three original coordinates before reuse.
  const slot = ((Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 25) * 4;
  if (points[slot] === x && points[slot+1] === y && points[slot+2] === z) return points[slot+3];
  const value = read(x, y, z);
  points[slot] = x;
  points[slot+1] = y;
  points[slot+2] = z;
  points[slot+3] = value;
  return value;
}
