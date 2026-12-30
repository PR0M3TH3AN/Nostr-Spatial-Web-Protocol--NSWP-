type Bounds = [low: number[], high: number[]];
const boundsOf = (p: ArrayLike<number>): Bounds => {
  const low = [0, 0, 0], high = [0, 0, 0];
  for (let i = 0; i < p.length; i++) { low[i % 3] = Math.min(low[i % 3]!, p[i]!); high[i % 3] = Math.max(high[i % 3]!, p[i]!); }
  return [low, high];
};
/**
 * Makes a simpler shape of a plant as tall and as wide as the full one, so that one blends into the other inside a single outline. Each half
 * is stretched from the stem on its own, so the foot stays where it is.
 */
export function fitOutline(position: { [i: number]: number; length: number }, full: ArrayLike<number>) {
  const is = boundsOf(position), to = boundsOf(full);
  const by = is.map((side, s) => side.map((v, i) => Math.abs(v) > 1e-3 ? Math.min(2, Math.max(.5, to[s]![i]! / v)) : 1));
  for (let i = 0; i < position.length; i++) position[i] = position[i]! * by[position[i]! < 0 ? 0 : 1]![i % 3]!;
}
