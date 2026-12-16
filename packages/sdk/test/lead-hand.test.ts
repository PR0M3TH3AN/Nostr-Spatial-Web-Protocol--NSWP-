// The lead hand (lead-hand.ts): which hand a headset's pointing follows when both point (docs/backlog/two-hands-one-aim.md).
import { describe, expect, it } from "vitest";
import { createLeadHand, type HandPose } from "../src/lead-hand.js";

const pose = (x: number, toward: [number, number, number] = [0, 0, -1]): HandPose => ({ at: [x, 1.2, -0.3], toward });
const left = pose(-0.2);
const right = pose(0.2);

describe("the lead hand", () => {
  it("before anything: the last hand shown, as pages did, then the other", () => {
    const lead = createLeadHand();
    expect(lead.order([left, right], 0)).toEqual([1, 0]);
    expect(lead.order([left, null], 0.1)).toEqual([0]);
    expect(lead.order([null, null], 0.2)).toEqual([]);
  });

  it("follows the hand that last pressed, though the other is later in the loop", () => {
    const lead = createLeadHand();
    lead.order([left, right], 0);
    lead.pressed(0);
    expect(lead.order([left, right], 0.016)).toEqual([0, 1]);
    lead.pressed(1);
    expect(lead.order([left, right], 0.032)).toEqual([1, 0]);
  });

  it("goes to the other hand when it moves of itself: past 2 cm, or past 2 degrees", () => {
    const lead = createLeadHand();
    lead.pressed(0);
    lead.order([left, right], 0);
    // The right moves 3 cm: it leads.
    expect(lead.order([left, pose(0.23)], 0.1)).toEqual([1, 0]);
    // The left turns 3 degrees: it leads again.
    const turned: [number, number, number] = [Math.sin((3 * Math.PI) / 180), 0, -Math.cos((3 * Math.PI) / 180)];
    expect(lead.order([pose(-0.2, turned), pose(0.23)], 0.2)).toEqual([0, 1]);
  });

  it("never goes to a hand held still: a tracker's shake, or a slow drift over seconds", () => {
    const lead = createLeadHand();
    lead.pressed(0);
    // A millimetre of shake every frame, and a centimetre of drift each second, for ten seconds.
    for (let f = 0; f <= 600; f++) {
      const t = f / 60;
      const shake = (f % 2 ? 1 : -1) * 0.001;
      expect(lead.order([left, pose(0.2 + 0.01 * t + shake)], t)[0]).toBe(0);
    }
  });

  it("the lead moving is pointing: it keeps the lead, however far it goes", () => {
    const lead = createLeadHand();
    lead.pressed(1);
    lead.order([left, right], 0);
    for (let f = 1; f <= 60; f++) expect(lead.order([left, pose(0.2 + f * 0.01)], f / 60)[0]).toBe(1);
  });

  it("a lead hand no longer shown gives the lead up; it is taken by pressing again", () => {
    const lead = createLeadHand();
    lead.pressed(0);
    expect(lead.order([null, right], 0)).toEqual([1]);
    expect(lead.order([left, right], 0.1)).toEqual([1, 0]);
    lead.pressed(0);
    expect(lead.order([left, right], 0.2)).toEqual([0, 1]);
  });
});
