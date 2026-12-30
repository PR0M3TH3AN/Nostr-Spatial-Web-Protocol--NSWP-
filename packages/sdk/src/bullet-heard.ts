/**
 * How a bullet's sounds reach this visitor's ears (protocol/17-items.md, "A bullet"): how loud, how dull and how late
 * each is from where it happened. The sounds themselves are the item's own, for its shot, and the kit's (bullet-sounds.ts).
 * play.ts says what happened and where; nothing here decides anything of a flight.
 */
import type { MadeOf } from "./bullets.js";
import { createBulletSounds, type BulletSound } from "./bullet-sounds.js";
import type { ForeignSound, Sounds } from "./sound.js";

/** Metres a second. */
export const SOUND_SPEED = 343;
/** How near a bullet must pass to be heard passing, in metres, and how far off its shooter must be for it. */
export const PASSING = { near: 5, from: 8 } as const;
/** A shot is heard so far, in metres; what it strikes and the case, so far. */
export const SHOT_CARRIES = { shot: 700, strikes: 70, case: 9 } as const;

const smooth = (x: number, from: number, to: number): number => {
  const k = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return k * k * (3 - 2 * k);
};
/** Close by a shot is all crack and weight; from some 60 m on what is left is its thump, duller and quieter as it goes. */
export function shotFrom(metres: number): { near: number; far: number; cutoff: number; after: number } {
  const d = Math.max(0, metres);
  return {
    near: (1 / (1 + (d / 22) ** 1.4)) * (1 - smooth(d, 90, 220)),
    far: smooth(d, 18, 70) * (0.5 / (1 + d / 150)) * (1 - smooth(d, 450, SHOT_CARRIES.shot)),
    cutoff: Math.round(18000 * Math.exp(-d / 48) + 700),
    after: d / SOUND_SPEED,
  };
}

/** Where something happened, from this visitor's ears: how far, and to which side, -1 to 1. */
export interface Heard {
  distance: number;
  pan: number;
}

export interface BulletHeard {
  /** Get the kit's own sounds ready, a little at a time: somebody holds something that sends bullets. Until then they aren't heard. */
  ready(): void;
  /**
   * A shot: the item's own sound of it, from there, or this visitor's own with null. `place`: whether the sky is over
   * whoever shot; null where the world's own echo answers.
   */
  shot(sound: ForeignSound, from: Heard | null, place: "open" | "closed" | null): void;
  /** Its case, on what lies under them. */
  falls(on: MadeOf, from: Heard | null): void;
  strikes(on: MadeOf, from: Heard): void;
  /** A bullet faster than sound went past, this near. */
  passes(from: Heard): void;
  /** The switch of the lamp or the laser in this visitor's own hand. */
  clicks(what: "switch" | "laser"): void;
  /** What was played last, for a test. */
  readonly said: string[];
}

export function createBulletHeard(sounds: Pick<Sounds, "playForeign" | "context">, random: () => number = Math.random): BulletHeard {
  const set = createBulletSounds(sounds.context);
  const said: string[] = [];
  const play = (name: BulletSound, from: Heard | null, how: { gain?: number; cutoff?: number; after?: number; rate?: number; crowd?: boolean }): void => {
    const sound = set.get(name);
    if (!sound) return;
    said.push(name);
    if (said.length > 24) said.shift();
    sounds.playForeign(sound, from ?? undefined, { rate: anyRate(), ...how });
  };
  /** No two are quite the same: by chance up to 3 % higher or lower. */
  const anyRate = (): number => 1 + (random() * 2 - 1) * 0.03;
  return {
    said,
    ready: () => set.ready(),
    shot(sound, from, place) {
      const d = from?.distance ?? 0;
      if (d > SHOT_CARRIES.shot) return;
      const { near, far, cutoff, after } = shotFrom(d);
      if (near > 0.02) {
        said.push("shot");
        sounds.playForeign(sound, from ?? undefined, { rate: anyRate(), after, crowd: true, ...(from ? { gain: near, cutoff } : {}) });
      }
      if (far > 0.02) play("far", from, { gain: far, cutoff: Math.max(500, 2600 - d * 4), after, crowd: true });
      if (place && d < 160) play(place, from, { gain: from ? 1 / (1 + d / 60) : 1, cutoff: Math.max(700, 9000 - d * 60), after, crowd: true });
    },
    falls(on, from) {
      const d = from?.distance ?? 1.6;
      if (on === "water" || d > SHOT_CARRIES.case) return;
      play(on === "ground" ? "case-soft" : "case", from, { gain: 1 / (1 + (d / 3) ** 2), cutoff: on === "wood" ? 4200 : 14000, after: 0.5 + random() * 0.2 });
    },
    strikes(on, from) {
      const d = from.distance;
      if (d > SHOT_CARRIES.strikes) return;
      play(on, from, { gain: (1 / (1 + (d / 9) ** 1.5)) * (1 - smooth(d, 40, SHOT_CARRIES.strikes)), cutoff: Math.round(14000 * Math.exp(-d / 30) + 900), after: d / SOUND_SPEED, crowd: true });
    },
    passes(from) {
      play("past", from, { gain: 1 / (1 + (from.distance / 3) ** 2) + 0.12, cutoff: 16000, after: from.distance / SOUND_SPEED, crowd: true });
    },
    clicks: (what) => play(what, null, {}),
  };
}
