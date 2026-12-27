/**
 * How far something is, on a row that is only read (`UiAction.progress`): one rule for the flat menu, the headset's, a
 * client drawing a world's rows, and a world that draws rows itself.
 */

/** Not known how far: a light goes along the bar, a step at a time, no more often than an open headset menu is looked at again. */
const FAR_STEP_MS = 600;
const FAR_STEPS = 8;
const FAR_WIDE = 0.3;

/** 0 to 1 in whole hundredths, never rounded up to done; null where how far isn't known. */
export function cleanProgress(at: unknown): number | null {
  return typeof at === "number" && Number.isFinite(at) ? Math.floor(Math.min(1, Math.max(0, at)) * 100 + 1e-9) / 100 : null;
}

/**
 * Which part of the bar is lit, as fractions of its width, and how strongly. `progress` as a row has it: null goes along,
 * and stands still, the whole bar at half strength, for someone who asked for less motion.
 */
export function litProgress(progress: number | null, motion: boolean, now = Date.now()): { from: number; to: number; strength: number } {
  if (progress !== null) return { from: 0, to: progress, strength: 1 };
  if (!motion) return { from: 0, to: 1, strength: 0.5 };
  const from = ((Math.floor(now / FAR_STEP_MS) % FAR_STEPS) / (FAR_STEPS - 1)) * (1 - FAR_WIDE);
  return { from, to: from + FAR_WIDE, strength: 1 };
}
