// How the browser itself says it drew a picture, from the answer of nswp.gpuTime (BitBrowser's docs/gpu-time.md). `drawing` has
// exactly the names and the limits BitPulse has for it. A figure that can't be right is one that isn't known.
const whole = (x: unknown, most: number, least = 0) => (Number.isSafeInteger(x) && (x as number) >= least && (x as number) <= most ? (x as number) : null);
const one = <T>(of: readonly T[], x: unknown) => (of.includes(x as T) ? (x as T) : null);

export type Drawing = {
  /** How much softer the edges of the view were asked of the driver: 0 off, 3 the most. */ foveation: number | "refused" | null;
  /** What the driver holds. Null while off. */ foveationDriver: number | null;
  /** Percent of a fine pattern left at the edge of a test picture. */ foveationTest: number | null;
  /** How wide a point is drawn at that edge, percent. */ pointTest: number | null;
};
/** One turn's answer: how it was drawn, and what else tells whether two turns compare. */
export type TurnDrawn = { drawing: Drawing; samples: 1 | 2 | 4 | null; resolve: "inPlace" | "copy" | null; interrupted: number | null; stale: number | null };

export function turnDrawn(said: Record<string, unknown> | null): TurnDrawn | null {
  if (!said) return null;
  return {
    drawing: { foveation: said.foveation === "refused" ? "refused" : whole(said.foveation, 3), foveationDriver: whole(said.foveationDriver, 3), foveationTest: whole(said.foveationTest, 100), pointTest: whole(said.pointTest, 400, 1) },
    samples: one([1, 2, 4] as const, said.samples), resolve: one(["inPlace", "copy"] as const, said.resolve),
    interrupted: whole(said.interrupted, 60000), stale: whole(said.stale, 1e6),
  };
}
