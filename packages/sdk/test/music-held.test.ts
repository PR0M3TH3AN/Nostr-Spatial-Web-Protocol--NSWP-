// An instrument in its player's hands (NSWP-18, "An instrument": `held`): the string a note is on, where it is
// stopped, the bow turned at each note, a breath before a phrase, rested while it waits, and each stand-in by its name.
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { bowModel, bowThrough, heldModel, heldMoment, heldPose, INSTRUMENTS, stopAlong, stringFor, type HeldBody, type Performer } from "../src/music.js";

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** A seated body as the kit's Docent sits (its joints read from the trial, `trials/played.mjs`), in its own space. */
const BODY: HeldBody = { neck: v(0, 1.385, 0), eye: v(0.05, 1.55, 0.25), shoulder: { left: v(0.276, 1.245, -0.015), right: v(-0.276, 1.245, -0.015) }, knee: { left: v(0.152, 0.737, 0.35), right: v(-0.152, 0.737, 0.35) }, reach: 0.5, floor: 0.268, unit: 1 };
const part = (notes: [number, number, number][]): Performer => ({ id: "p", notes, syllables: [] }) as unknown as Performer;
const violin = INSTRUMENTS.violin!.held!;
const oboe = INSTRUMENTS.oboe!.held!;

describe("an instrument in its player's hands", () => {
  it("a bowed note on the highest open string at or below it, stopped further from the nut the higher it is", () => {
    expect(stringFor(violin, 55)).toEqual({ string: 0, up: 0 });
    expect(stringFor(violin, 61)).toEqual({ string: 0, up: 6 });
    expect(stringFor(violin, 62)).toEqual({ string: 1, up: 0 });
    expect(stringFor(violin, 88)).toEqual({ string: 3, up: 12 });
    // Below its lowest string: on that string, open.
    expect(stringFor(violin, 50)).toEqual({ string: 0, up: 0 });
    // An octave up is half the string: halfway from the nut to the bridge.
    const nut = stopAlong(violin, 0);
    const bridge = 0.27 * 0.6;
    expect(stopAlong(violin, 12)).toBeCloseTo((nut + bridge) / 2, 6);
    expect(stopAlong(violin, 5)).toBeLessThan(nut);
  });

  it("its bow turned at each note: down through one, up through the next", () => {
    const f = part([
      [0, 1, 67],
      [1, 1, 69],
      [2, 1, 71],
    ]);
    const frogAt = (t: number) => heldPose(violin, BODY, f, t).right.at.clone();
    const way = (a: number, b: number) => Math.sign(frogAt(b).x - frogAt(a).x);
    // Each note the frog moves one way along the bow, then back: opposite ways in two notes running.
    expect(way(0.1, 0.8)).toBe(-way(1.1, 1.8));
    expect(way(1.1, 1.8)).toBe(-way(2.1, 2.8));
    const pose = heldPose(violin, BODY, f, 0.5);
    expect(pose.doing).toBe("playing");
    expect(pose.string).toBe(1);
    expect(pose.bow).not.toBeNull();
    expect(pose.contact).not.toBeNull();
  });

  it("waiting, or through a long rest, it rests its instrument on its knee and its bow on the other", () => {
    const f = part([
      [0, 1, 67],
      [10, 1, 69],
    ]);
    const up = heldPose(violin, BODY, f, 0.5);
    for (const rest of [heldPose(violin, BODY, null, null), heldPose(violin, BODY, f, 5)]) {
      expect(rest.doing).toBe("resting");
      expect(rest.contact).toBeNull();
      expect(rest.instrument.at.y).toBeLessThan(up.instrument.at.y - 0.3);
    }
    // A short gap between notes: still up, its bow lifted off the string.
    const gap = heldPose(violin, BODY, part([[0, 1, 67], [1.6, 1, 69]]), 1.3);
    expect(gap.doing).toBe("up");
    expect(gap.contact!.distanceTo(up.contact!)).toBeGreaterThan(0.01);
  });

  it("a wind breathes before each phrase, its bell higher for a higher note, its reed at the lips", () => {
    const f = part([
      [1, 1, 60],
      [2, 1, 62],
      [3.6, 1, 84],
    ]);
    // A phrase begins at 1 and at 3.6 (after a 0.6 s gap): a breath in the 0.6 s before each.
    expect(heldMoment(f, 3.3).phraseIn).toBeCloseTo(0.3, 6);
    expect(heldPose(oboe, BODY, f, 3.5).breath).toBeGreaterThan(0.8);
    expect(heldPose(oboe, BODY, f, 2.5).breath).toBeLessThan(0.4);
    const low = heldPose(oboe, BODY, f, 1.5);
    const high = heldPose(oboe, BODY, f, 4);
    const down = (p: typeof low) => new THREE.Vector3(0, 1, 0).applyQuaternion(p.instrument.turn).y;
    expect(down(high)).toBeGreaterThan(down(low));
    expect(low.instrument.at.distanceTo(BODY.eye)).toBeLessThan(0.15);
    expect(heldPose(oboe, BODY, null, null).doing).toBe("resting");
  });

  it("a bow drawn from the palm through the string, its hair on it; none where the string is further than the bow is long", () => {
    const frog = v(-0.2, 1.1, 0.3);
    const contact = v(0.1, 1.2, 0.35);
    const placed = bowThrough(frog, contact, v(0, 1, 0), 0.75, 1)!;
    const along = v(0, 1, 0).applyQuaternion(placed.turn);
    const hair = placed.at.clone().add(v(0, 0, -0.014).applyQuaternion(placed.turn));
    const toContact = contact.clone().sub(hair);
    expect(toContact.clone().sub(along.clone().multiplyScalar(toContact.dot(along))).length()).toBeLessThan(1e-6);
    expect(bowThrough(frog, v(2, 1, 0), v(0, 1, 0), 0.75, 1)).toBeNull();
  });

  it("each stand-in named by its instrument, so the artist's model replaces it: held-<id>, its bow bow-<id>", () => {
    for (const id of ["violin", "viola", "cello", "contrabass", "oboe"]) {
      expect(heldModel(INSTRUMENTS[id]!)!.name).toBe(`held-${id}`);
      expect(bowModel(INSTRUMENTS[id]!)?.name ?? null).toBe(id === "oboe" ? null : `bow-${id}`);
    }
    expect(heldModel(INSTRUMENTS["church-organ"]!)).toBeNull();
  });
});
