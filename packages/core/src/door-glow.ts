/**
 * A door's light from its own picture (docs/plans/door-glow-from-its-picture.md; the owner, 2026-12-05: "can the glow
 * of light from the doors be colored by the average sample of the 360 image?"): the average colour of the far room in
 * a door's picture, lifted to a light colour, so the room's light seems to fall round the door. Pure, so every engine
 * that draws a door can take the same colour from the same numbers.
 */

/** The lift: never dark, a dim colour never muddy, and a near-grey picture a soft white. */
export const DOOR_GLOW = {
  /** Lightness becomes `base + share × its own`. */
  lightness: { base: 0.55, share: 0.25 },
  /** Saturation becomes its own × `times`, at least `least` and at most `most`… */
  saturation: { times: 1.4, least: 0.35, most: 0.9 },
  /** …except under `grey`: a near-grey picture keeps its own, and glows a soft white. */
  grey: 0.08,
} as const;

const toSrgb = (c: number): number => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
const clamp01 = (n: number): number => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

/**
 * The light colour a door takes from its picture's average, given in linear light (0 to 1 each): `"#rrggbb"`. Null for
 * anything that isn't three numbers.
 */
export function doorGlowOf(average: readonly number[]): string | null {
  if (!Array.isArray(average) || average.length !== 3 || !average.every((n) => typeof n === "number" && Number.isFinite(n))) return null;
  const [r, g, b] = average.map((c) => toSrgb(clamp01(c))) as [number, number, number];
  // Hue, saturation and lightness of that colour.
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  // The lift.
  const L = DOOR_GLOW.lightness.base + DOOR_GLOW.lightness.share * l;
  const S = s < DOOR_GLOW.grey ? s : Math.min(DOOR_GLOW.saturation.most, Math.max(DOOR_GLOW.saturation.least, s * DOOR_GLOW.saturation.times));
  // And back.
  const q = L < 0.5 ? L * (1 + S) : L + S - L * S;
  const p = 2 * L - q;
  const channel = (t: number): number => {
    const u = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
    if (u < 1 / 6) return p + (q - p) * 6 * u;
    if (u < 1 / 2) return q;
    if (u < 2 / 3) return p + (q - p) * (2 / 3 - u) * 6;
    return p;
  };
  const hex = (c: number) => Math.round(clamp01(c) * 255).toString(16).padStart(2, "0");
  return `#${hex(channel(h + 1 / 3))}${hex(channel(h))}${hex(channel(h - 1 / 3))}`;
}
