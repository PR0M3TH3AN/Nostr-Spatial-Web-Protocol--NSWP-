// How the browser itself says it draws a picture, from the answer of nswp.gpuTime (BitBrowser's docs/gpu-time.md): exactly
// the names and the limits BitPulse has for it. A figure that can't be right is one that isn't known.
const whole = (x: unknown, most: number, least = 0) => (Number.isSafeInteger(x) && (x as number) >= least && (x as number) <= most ? (x as number) : null);

export type Drawing = {
  /** How much softer the edges of the view were asked of the driver: 0 off, 3 the most. */ foveation: number | "refused" | null;
  /** What the driver holds. Null while off. */ foveationDriver: number | null;
  /** Percent of a fine pattern left at the edge of a test picture. */ foveationTest: number | null;
  /** How wide a point is drawn at that edge, percent. */ pointTest: number | null;
};
/** Nothing where the browser says none of the four. */
export function drawingOf(said: Record<string, unknown> | null): Drawing | null {
  if (!said) return null;
  const drawing: Drawing = {
    foveation: said.foveation === "refused" ? "refused" : whole(said.foveation, 3), foveationDriver: whole(said.foveationDriver, 3),
    foveationTest: whole(said.foveationTest, 100), pointTest: whole(said.pointTest, 400, 1),
  };
  return Object.values(drawing).some((x) => x !== null) ? drawing : null;
}
