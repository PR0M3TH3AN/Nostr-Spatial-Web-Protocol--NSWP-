/**
 * A visitor's size, as a headset reads it (docs/plans/docent-figure.md, phase 2): what the Docent others see is
 * fitted to. The person's own measurements, never a file's factors, so each figure fits itself to them.
 */
export interface PlayerSize {
  /** The height of their eyes above the floor, standing, in metres. */
  eye: number;
  /** How far their wrist reaches from their shoulder, in metres. */
  reach: number;
  /** Seated: in a world's seat, or taken as seated in their own room. */
  sitting: boolean;
}

/**
 * What a size may be, whatever draws it: a sanity bound, not a figure's. Each figure fits itself within what it can
 * draw (the Docent's `docentFit`); a size outside these is not read at all.
 */
export const SIZE_LIMITS = { eye: [0.5, 2.5], reach: [0.2, 1.2] } as const;

/** A size as it is kept and said: to the centimetre, within `SIZE_LIMITS`. Null for anything that isn't one. */
export function cleanPlayerSize(input: unknown): PlayerSize | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const { eye, reach, sitting } = input as Record<string, unknown>;
  const within = (n: unknown, [lo, hi]: readonly [number, number]) => typeof n === "number" && Number.isFinite(n) && n >= lo && n <= hi;
  if (!within(eye, SIZE_LIMITS.eye) || !within(reach, SIZE_LIMITS.reach)) return null;
  return { eye: Math.round((eye as number) * 100) / 100, reach: Math.round((reach as number) * 100) / 100, sitting: sitting === true };
}

/**
 * A visitor's size as they say it to a room (the word `size`, protocol/06-rooms.md): their standing eye height and
 * their reach in metres, and `1` while seated, as in "size:1.62,0.58,0". `size:` alone is none: they turned "Drawn at
 * my own size" off, or left their headset.
 */
export function buildSize(size: PlayerSize | null): string {
  const s = size ? cleanPlayerSize(size) : null;
  return s ? `size:${s.eye.toFixed(2)},${s.reach.toFixed(2)},${s.sitting ? 1 : 0}` : "size:";
}

/** Read it: the size, `""` for none, or null for anything that isn't the word. */
export function parseSize(text: unknown): PlayerSize | "" | null {
  if (typeof text !== "string" || !text.startsWith("size:") || text.length > 40) return null;
  if (text === "size:") return "";
  const m = /^size:(\d\.\d\d),(\d\.\d\d),([01])$/.exec(text);
  return m ? cleanPlayerSize({ eye: Number(m[1]), reach: Number(m[2]), sitting: m[3] === "1" }) : null;
}
