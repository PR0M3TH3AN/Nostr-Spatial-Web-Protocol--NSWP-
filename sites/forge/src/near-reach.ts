// How far the fine detail of walls, floors and things reaches (docs/forge-standard.md, "What speed may not take"): late pictures take from
// its far end, never from its strength near by.

/** Metres up to which it is all there, on every device and however late the pictures are. */
export const nearFull = 1.6;
/** Metres to where the last of it is gone: in time, and with pictures late for long. Beyond `nearFull` even then, or a line would show there. */
const far = 3, late = 2.2;
/** Metres its far end moves in a second, so slowly that nobody sees it go. */
const pace = 0.2;

const smooth = (from: number, to: number, at: number) => {
  const t = Math.min(1, Math.max(0, (at - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Where its far end belongs under so much strain (FrameBudget's `pressure`). What is farther off gives way first: this only in the last half. */
export const reachUnder = (pressure: number) => far - (far - late) * smooth(0.5, 1, pressure);

/** One picture further on the way there. */
export function reachNext(now: number, pressure: number, ms: number) {
  const step = (pace * Math.min(40, Math.max(0, ms))) / 1000;
  return now + Math.min(step, Math.max(-step, reachUnder(pressure) - now));
}

/** How much of it is there, for the shader: `range` is its reach and its strength. */
export const nearFade = (range: string, distance: string, reach = range + ".x") => `(1.-smoothstep(${nearFull.toFixed(1)},${reach},${distance}))*${range}.y`;
/** The same as a number. */
export const nearGain = (distance: number, reach: number) => 1 - smooth(nearFull, reach, distance);
