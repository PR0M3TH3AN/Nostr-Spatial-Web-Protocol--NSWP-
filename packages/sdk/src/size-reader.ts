/**
 * Reading a visitor's size in a headset, without asking them to pose (docs/plans/docent-figure.md, phase 2, "Reading a
 * player's size"). It reads only what a headset already gives the page: where the head is and which way it turns,
 * and where the hands are. Nothing here draws anything, and nothing is sent: what to do with a reading is the
 * caller's (presence.ts says it to the room and keeps it, where "Drawn at my own size" is on).
 *
 * - **The eye height:** the head's height above the floor, counted only while it is upright (pitched within 25°,
 *   rolled within 15°) and steady (rising or falling under 0.1 m a second), as people stand at ease. The 90th
 *   percentile of the last minute of those, in 1 cm steps: a crouch or a look at the floor doesn't shrink anyone, and
 *   a moment on tiptoe doesn't grow them.
 * - **The reach:** from where a shoulder would be (placed from the head as the Docent's are from its eye) to the
 *   wrist: where the hand grips, less the hand's own length to its grip (the Docent puts its palm on the grip). The 95th percentile over the visit: it never shrinks, as people reach out often
 *   and rarely all the way. Until a longer one is seen, a person's proportion of their eye height.
 * - **Seated:** a reach long for how low the head is (over 0.42 of the eye height; a standing person's is about
 *   0.35) is someone seated. Their standing eye is then taken from their reach.
 *
 * The first reading comes after 5 seconds of samples. After it, a change is said only past 3 cm, and no oftener than
 * once in 5 seconds: their Docent never jumps each time the estimate moves.
 */
import type { PlayerSize } from "@nswp/core";

/** How a reader reads, as the plan has it: here so that tests can say them in one place. */
export const SIZE_READING = {
  /** Upright and steady enough to count. */
  pitch: 25,
  roll: 15,
  steady: 0.1,
  /** How long the eye's samples are kept, and how many a second are kept. */
  windowSeconds: 60,
  perSecond: 10,
  /** The first reading, after so many seconds of samples. */
  firstSeconds: 5,
  /** The percentiles read. */
  eyeAt: 0.9,
  reachAt: 0.95,
  /** A person's reach is about this share of their eye height (0.33 of their height, their eye 0.936 of it). */
  proportion: 0.353,
  /** A reach over this share of the eye height is someone seated. */
  seated: 0.42,
  /**
   * Where a shoulder is, from the eye: down and to the side, as shares of the eye height. As the Docent's own sit at
   * the eye height worlds stand people at (0.36 m down and 0.28 m out of 1.6), so that the reach read is the arm its
   * Docent needs: measured from the shoulders of a person it would be wider, and a Docent's hand held all the way
   * out fell short of the visitor's (the trial, 2026-11-30: 7 to 13 cm).
   */
  shoulderDown: 0.23,
  shoulderOut: 0.17,
  /**
   * From where the hand grips back to the wrist, in metres. A hand is read where it grips (WebXR's grip space, the
   * middle of the curled fingers), and the Docent puts its palm there: its palm node is 6.35 cm on along the hand
   * and 3 cm out of the palm, so a straight arm's grip is this much past its wrist.
   */
  wrist: 0.064,
  /** A change smaller than this is not said, and none oftener than this. */
  changeMetres: 0.03,
  changeSeconds: 5,
} as const;

export interface SizeReader {
  /**
   * One frame in a headset, `dt` seconds after the last. `eye` is the head's height above the floor its visitor stands
   * on; `head` where it is and `turn` which way it faces, as a quaternion [x, y, z, w]; `hands` where each hand's grip
   * is ([left, right], WebXR's grip space; null where it isn't tracked), all in the same space as `head`.
   */
  sample(eye: number, head: readonly [number, number, number], turn: readonly [number, number, number, number], hands: readonly ([number, number, number] | null)[], dt: number): void;
  /** The size read so far, or what it began from; null until there is either. */
  readonly size: PlayerSize | null;
  /** Called with each change worth saying. Returns how to stop. */
  onChange(fn: (size: PlayerSize) => void): () => void;
}

/** A count of samples in 1 cm steps, and a percentile of it. */
const sizeSteps = () => {
  const bins = new Map<number, number>();
  let count = 0;
  return {
    add(v: number) {
      const b = Math.round(v * 100);
      bins.set(b, (bins.get(b) ?? 0) + 1);
      count++;
    },
    remove(v: number) {
      const b = Math.round(v * 100);
      const n = (bins.get(b) ?? 0) - 1;
      if (n > 0) bins.set(b, n);
      else bins.delete(b);
      count--;
    },
    get count() {
      return count;
    },
    at(share: number): number | null {
      if (!count) return null;
      const want = Math.ceil(count * share);
      let seen = 0;
      for (const b of [...bins.keys()].sort((x, y) => x - y)) {
        seen += bins.get(b)!;
        if (seen >= want) return b / 100;
      }
      return null;
    },
  };
};

/** Start reading. `from`: a size kept or carried, said from the first moment and replaced once a reading differs. */
export function createSizeReader(from: PlayerSize | null = null): SizeReader {
  const R = SIZE_READING;
  const eyes = sizeSteps();
  const kept: { at: number; eye: number }[] = [];
  const reaches = sizeSteps();
  let clock = 0;
  let since = 0;
  let lastEye: number | null = null;
  /** How many seconds of samples have counted toward the eye. */
  let counted = 0;
  let said: PlayerSize | null = from;
  let saidAt = -Infinity;
  const fns = new Set<(size: PlayerSize) => void>();

  /** How far a head is pitched and rolled, in degrees, from its quaternion. */
  const tilt = (q: readonly [number, number, number, number]) => {
    const [x, y, z, w] = q;
    // The head's up, turned: how far it leans from straight up, forward-back (pitch) and to the side (roll).
    const upX = 2 * (x * y - w * z);
    const upY = 1 - 2 * (x * x + z * z);
    const upZ = 2 * (y * z + w * x);
    const deg = (a: number) => (Math.abs(a) * 180) / Math.PI;
    return { pitch: deg(Math.atan2(upZ, upY)), roll: deg(Math.atan2(upX, upY)) };
  };
  /** The head's heading's left, flat: which way is the visitor's left. */
  const leftOf = (q: readonly [number, number, number, number]): [number, number] => {
    const [x, y, z, w] = q;
    // The head faces -Z; its left is -X turned by it.
    const lx = -(1 - 2 * (y * y + z * z));
    const lz = -(2 * (x * z - w * y));
    const n = Math.hypot(lx, lz) || 1;
    return [lx / n, lz / n];
  };

  const reading = (): PlayerSize | null => {
    if (counted < R.firstSeconds) return null;
    const standing = eyes.at(R.eyeAt);
    if (standing === null) return null;
    const read = reaches.count >= R.perSecond * 3 ? reaches.at(R.reachAt) : null;
    const reach = Math.max(R.proportion * standing, read ?? 0);
    // A reach long for how low the head is: seated, and standing as tall as their reach says.
    if (read !== null && read > R.seated * standing) return { eye: Math.round((read / R.proportion) * 100) / 100, reach: Math.round(read * 100) / 100, sitting: true };
    return { eye: Math.round(standing * 100) / 100, reach: Math.round(reach * 100) / 100, sitting: false };
  };

  return {
    sample(eye, head, turn, hands, dt) {
      clock += dt;
      since += dt;
      if (since < 1 / R.perSecond - 1e-6) return;
      const step = since;
      since = 0;
      // The eye: upright and steady.
      const { pitch, roll } = tilt(turn);
      const rising = lastEye === null ? 0 : Math.abs(eye - lastEye) / step;
      lastEye = eye;
      if (Number.isFinite(eye) && eye > 0 && pitch <= R.pitch && roll <= R.roll && rising < R.steady) {
        eyes.add(eye);
        kept.push({ at: clock, eye });
        counted += step;
      }
      while (kept.length && kept[0]!.at < clock - R.windowSeconds) eyes.remove(kept.shift()!.eye);
      // The reach: each hand from its own shoulder, placed from the head.
      const standing = eyes.at(R.eyeAt) ?? eye;
      const [lx, lz] = leftOf(turn);
      hands.forEach((hand, i) => {
        if (!hand) return;
        const side = i === 0 ? 1 : -1;
        const shoulder = [head[0] + lx * side * R.shoulderOut * standing, head[1] - R.shoulderDown * standing, head[2] + lz * side * R.shoulderOut * standing];
        const d = Math.hypot(hand[0] - shoulder[0]!, hand[1] - shoulder[1]!, hand[2] - shoulder[2]!) - R.wrist;
        if (d > 0.1 && d < 1.2) reaches.add(d);
      });
      // Worth saying: the first reading, or one past the change, no oftener than the wait.
      const now = reading();
      if (!now) return;
      const differs = !said || Math.abs(now.eye - said.eye) > R.changeMetres || Math.abs(now.reach - said.reach) > R.changeMetres || now.sitting !== said.sitting;
      if (!differs || clock - saidAt < R.changeSeconds) return;
      said = now;
      saidAt = clock;
      for (const fn of [...fns]) fn(now);
    },
    get size() {
      return said;
    },
    onChange(fn) {
      fns.add(fn);
      return () => void fns.delete(fn);
    },
  };
}
