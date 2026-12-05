/**
 * THE ROOM A PERFORMANCE IS IN (the owner: "can we somehow make the singing skill aware if its room? Like this
 * large open playground doesent need reverb but in the church it should be aware that it needs reverb. And we
 * probably need to make the distance they can be heard from larger so in the church they can be heard from the back").
 *
 * A venue says its acoustics as data (in its stage layout): how long its echo lasts, how much of it a listener hears,
 * and how far back a performer is still heard well.
 * - **How far they carry** is the performers' own: each voice's distance fall-off is set so it is about −12 dB at
 *   `heardTo` metres (in the open playground 25 m; in a cathedral 80 m, so the back of the nave hears the choir).
 * - **The echo** is the world's, one for every sound in the place (kit 0.130.0: `ctx.acoustics`, heard on everything
 *   that goes into `ctx.audio`). The performers bring none of their own. A world that puts on a performance in a venue
 *   gives the kit the venue's echo (`kitAcoustics`), and tells the choir it is on, so its voices carry far enough for
 *   the echo to be heard at the back (`Choir.start`, `echo`).
 */

export interface Acoustics {
  /** Seconds the echo takes to die away by 60 dB (RT60): 0 for open air. */
  reverbSeconds: number;
  /** How much of the echo a listener hears beside the direct sound, 0 to 1. */
  wet: number;
  /** How far back (metres) a performer is still heard well: about −12 dB there. */
  heardTo: number;
}

/** Venues as they usually are; a world may give its own numbers. */
export const ACOUSTICS = {
  open: { reverbSeconds: 0, wet: 0, heardTo: 25 },
  room: { reverbSeconds: 0.8, wet: 0.15, heardTo: 15 },
  hall: { reverbSeconds: 2.2, wet: 0.3, heardTo: 40 },
  cathedral: { reverbSeconds: 5.5, wet: 0.45, heardTo: 80 },
} as const satisfies Record<string, Acoustics>;

/** Where a voice's level starts to fall, metres. */
export const NEAR = 2;
/** The level at `heardTo`, as a gain: −12 dB. */
export const AT_HEARD_TO = 10 ** (-12 / 20);

/**
 * The inverse distance model's rolloff for a voice to be at −12 dB at `heardTo`: gain = NEAR / (NEAR + k (d − NEAR)),
 * so k = NEAR (1/g − 1) / (heardTo − NEAR).
 */
export function rolloffFor(heardTo: number): number {
  const d = Math.max(NEAR + 1, heardTo);
  return (NEAR * (1 / AT_HEARD_TO - 1)) / (d - NEAR);
}

/** A voice's level at `d` metres in this room (the inverse model), for tests and a world's own sounds. */
export const levelAt = (a: Acoustics, d: number): number => NEAR / (NEAR + rolloffFor(a.heardTo) * (Math.max(NEAR, d) - NEAR));

/** Sets a panner's distance fall-off for the room. */
export function placeInRoom(p: PannerNode, a: Acoustics): void {
  p.distanceModel = "inverse";
  p.refDistance = NEAR;
  p.rolloffFactor = rolloffFor(a.heardTo);
  p.maxDistance = Math.max(1000, a.heardTo * 4);
}

/**
 * The venue's echo as the kit takes it (a world.json's `acoustics`, and `ctx.acoustics`): its `reverb`'s `decay`
 * (seconds) and `wet` (0 to 1). Null for open air, which has none.
 */
export function kitAcoustics(a: Acoustics): { reverb: { decay: number; wet: number } } | null {
  return a.reverbSeconds > 0 && a.wet > 0 ? { reverb: { decay: a.reverbSeconds, wet: a.wet } } : null;
}
