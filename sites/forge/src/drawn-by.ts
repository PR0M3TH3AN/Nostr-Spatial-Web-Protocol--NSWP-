// How the browser itself says it draws a picture, from the answer of nswp.gpuTime (BitBrowser's docs/gpu-time.md): exactly
// the names and the limits BitPulse has for it. A figure that can't be right is one that isn't known.
const whole = (x: unknown, most: number, least = 0) => (Number.isSafeInteger(x) && (x as number) >= least && (x as number) <= most ? (x as number) : null);

export type Drawing = {
  /** How much softer the edges of the view were asked of the driver: 0 off, 3 the most. */ foveation: number | "refused" | null;
  /** Requested strength if the enable bit was confirmed. Null while off or unknown. */ foveationDriver: number | null;
  /** Percent of a fine pattern left at the edge of a test picture. */ foveationTest: number | null;
  /** How wide a point is drawn at that edge, percent. */ pointTest: number | null;
};
function reading(said: Record<string, unknown>): Drawing {
  // A refused framebuffer never reached the texture query. Older BitBrowser builds also
  // returned zero with "not sent" (32768) when ANGLE rejected the question (GPU time docs).
  const driver = whole(said.foveationDriver, 3), why = whole(said.foveationWhy, 65535) ?? 0;
  const unknown = said.foveation === "refused" || (why & (512 | 1024)) !== 0 || (driver === 0 && why === 32768);
  return {
    foveation: said.foveation === "refused" ? "refused" : whole(said.foveation, 3), foveationDriver: unknown ? null : driver,
    foveationTest: whole(said.foveationTest, 100), pointTest: whole(said.pointTest, 400, 1),
  };
}
/** Nothing where the browser says none of the four. */
export function drawingOf(said: Record<string, unknown> | null): Drawing | null {
  if (!said) return null;
  const drawing = reading(said);
  return Object.values(drawing).some((x) => x !== null) ? drawing : null;
}

export type TurnDrawn = { drawing: Drawing; samples: 1 | 2 | 4 | null; resolve: "inPlace" | "copy" | null; interrupted: number | null; stale: number | null };
/** A reply without drawing readings can still tell us the smoothing path. */
export function turnDrawn(said: Record<string, unknown> | null): TurnDrawn | null {
  if (!said) return null;
  const { samples, resolve } = said;
  return {
    drawing: reading(said),
    samples: samples === 1 || samples === 2 || samples === 4 ? samples : null,
    resolve: resolve === "inPlace" || resolve === "copy" ? resolve : null,
    interrupted: whole(said.interrupted, 60000), stale: whole(said.stale, 4000),
  };
}
