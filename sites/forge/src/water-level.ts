/** The height of water painted at a point: 65 mm below the ground, or the surface that is already in place there. */
export function paintedLevel(ground: number, there: number, sea: number | undefined, depth: number) {
  const y = ground - 65;
  // Where the seabed already lies deeper than the river's own, the river has ended: it builds no ridge out there.
  return there === sea && y <= there - depth ? y : Math.max(y, there);
}
