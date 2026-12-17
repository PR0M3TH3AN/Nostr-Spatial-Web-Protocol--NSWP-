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
import { hypot, hypot3 } from "@nswp/core";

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
   * Where a shoulder is from the eye, in metres, as the kit's Docent has it at its own size (its eye at 1.567 m): out
   * to the side, down, and back, its eye being a screen on the front of its head. Scaled as its body is for the eye
   * height read (`sizeBody`), so that the reach read is the arm its Docent needs to put its palm on the grip. From
   * beside the head, as before slice 3, its palms fell 5 cm short in the headset trial.
   */
  shoulder: { out: 0.276, down: 0.355, back: 0.243 },
  /**
   * How the Docent's body is scaled for an eye height (`docentFit`): its legs alone make eye heights from `legs[0]`
   * to `legs[1]`; past them the whole body is scaled, within `body`.
   */
  legs: [1.418, 1.738],
  body: [0.92, 1.075],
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

/** One frame's readings, as `sample` takes them. */
export interface SizeSample {
  eye: number;
  head: readonly [number, number, number];
  turn: readonly [number, number, number, number];
  hands: readonly ([number, number, number] | null)[];
}

export interface SizeReader {
  /**
   * One frame in a headset, `dt` seconds after the last. `eye` is the head's height above the floor its visitor stands
   * on; `head` where it is and `turn` which way it faces, as a quaternion [x, y, z, w]; `hands` where each hand's grip
   * is ([left, right], WebXR's grip space; null where it isn't tracked), all in the same space as `head`.
   */
  sample(eye: number, head: readonly [number, number, number], turn: readonly [number, number, number, number], hands: readonly ([number, number, number] | null)[], dt: number): void;
  /**
   * The same frame, its readings asked of `read` only when one is taken (ten a second): a frame between is only
   * counted, with nothing worked out for it.
   */
  sampleWhenDue(dt: number, read: () => SizeSample): void;
  /** The size read so far, or what it began from; null until there is either. */
  readonly size: PlayerSize | null;
  /** Called with each change worth saying. Returns how to stop. */
  onChange(fn: (size: PlayerSize) => void): () => void;
}

/** The Docent's body scale for an eye height, as its fit has it (`SIZE_READING.legs`, `.body`). */
export function sizeBody(eye: number): number {
  const R = SIZE_READING;
  const legsEye = Math.min(R.legs[1], Math.max(R.legs[0], eye));
  return Math.min(R.body[1], Math.max(R.body[0], eye / legsEye));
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
    const n = hypot(lx, lz) || 1;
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
      const step = sizeDue(dt);
      if (step > 0) sizeTake(eye, head, turn, hands, step);
    },
    sampleWhenDue(dt, read) {
      const step = sizeDue(dt);
      if (step <= 0) return;
      const r = read();
      sizeTake(r.eye, r.head, r.turn, r.hands, step);
    },
    get size() {
      return said;
    },
    onChange(fn) {
      fns.add(fn);
      return () => void fns.delete(fn);
    },
  };
  /** A frame counted: the time since the last reading where one is due now, else 0. */
  function sizeDue(dt: number): number {
    clock += dt;
    since += dt;
    if (since < 1 / R.perSecond - 1e-6) return 0;
    const step = since;
    since = 0;
    return step;
  }
  /** A reading taken, `step` seconds after the last. */
  function sizeTake(eye: number, head: readonly [number, number, number], turn: readonly [number, number, number, number], hands: readonly ([number, number, number] | null)[], step: number): void {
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
    const k = sizeBody(standing);
    hands.forEach((hand, i) => {
      if (!hand) return;
      const side = i === 0 ? 1 : -1;
      // Out to its side, down, and back. Back is the left turned a quarter: (lz, -lx), so +Z for a head facing -Z.
      const out = R.shoulder.out * k * side;
      const back = R.shoulder.back * k;
      const shoulder = [head[0] + lx * out + lz * back, head[1] - R.shoulder.down * k, head[2] + lz * out - lx * back];
      const d = hypot3(hand[0] - shoulder[0]!, hand[1] - shoulder[1]!, hand[2] - shoulder[2]!) - R.wrist;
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
  }
}
