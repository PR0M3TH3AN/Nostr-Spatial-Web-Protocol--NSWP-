// Plan geometry shared by the editor and the lighting worker. Coordinates are in millimetres.
export type Point = [number, number];

export function contains(rim: Point[], x: number, z: number, radius = 0) {
  let inside = false;
  for (let i = 0, j = rim.length - 1; i < rim.length; j = i++) {
    const a = rim[j],
      b = rim[i];
    if (a[1] > z !== b[1] > z && x < a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1])) inside = !inside;
    if (!radius) continue;
    const u = b[0] - a[0],
      v = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * v) / (u * u + v * v || 1)));
    if ((x - a[0] - u * t) ** 2 + (z - a[1] - v * t) ** 2 < radius * radius) return true;
  }
  return inside;
}
