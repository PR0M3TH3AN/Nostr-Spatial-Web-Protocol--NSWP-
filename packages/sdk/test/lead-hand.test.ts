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

  /** Turned down by so many degrees, `x` metres to the side. */
  const down = (degrees: number, x = 0): HandPose => pose(x, [0, -Math.sin((degrees * Math.PI) / 180), -Math.cos((degrees * Math.PI) / 180)]);

  it("goes to the other hand when it is clearly moved: past 8 cm, or past 10 degrees, within half a second", () => {
    for (const [moved, takes] of [[pose(0.27), false], [pose(0.29), true], [{ ...right, toward: down(9).toward }, false], [{ ...right, toward: down(11).toward }, true]] as [HandPose, boolean][]) {
      const lead = createLeadHand();
      lead.pressed(0);
      for (let t = 0; t < 2; t += 1 / 72) lead.order([left, right], t);
      expect(lead.order([left, moved], 2.1)).toEqual(takes ? [1, 0] : [0, 1]);
    }
    // A turn of 30 degrees over 0.8 s is noticed on its way.
    const lead = createLeadHand();
    lead.pressed(0);
    let when = -1;
    for (let t = 0; t < 4 && when < 0; t += 1 / 72) if (lead.order([down(10), down(60 - 30 * Math.min(1, Math.max(0, t - 2) / 0.8))], t)[0] === 1) when = t - 2;
    expect(when).toBeGreaterThan(0.2);
    expect(when).toBeLessThan(0.5);
  });

  /** BitPortal's movements (2026-12-23): two arms that only sway, one at a board, one hanging. When the lead changed. */
  const swaying = (lead: ReturnType<typeof createLeadHand>, S: number, seconds = 20) => {
    lead.pressed(0);
    const at: number[] = [];
    let was = 0;
    for (let t = 0; t < seconds; t += 1 / 72) {
      const first = lead.order([down(10 + S * Math.sin(5 * t), 0.02 * Math.sin(3 * t)), down(60 + S * Math.sin(4 * t), 0.02 * Math.sin(2.5 * t))], t)[0]!;
      if (first !== was) at.push(t);
      was = first;
    }
    return at;
  };
  it("never goes over while both arms only sway, and at most once a second however much they do", () => {
    expect(swaying(createLeadHand({ degrees: 2, metres: 0.02, restS: 0 }), 3).length).toBeGreaterThan(20);
    for (const S of [1, 3, 6]) expect(swaying(createLeadHand(), S), `${S} degrees`).toEqual([]);
    const much = swaying(createLeadHand(), 15);
    expect(much.length).toBeGreaterThan(0);
    for (let i = 1; i < much.length; i++) expect(much[i]! - much[i - 1]!).toBeGreaterThanOrEqual(0.99);
  });

  it("a movement within a second of the last change counts at that second's end; a press at once", () => {
    const lead = createLeadHand();
    lead.pressed(0);
    lead.order([left, right], 0);
    // Moved over a third of a second, and still from then on.
    const when = (from: number, hand: number, move: (t: number) => (HandPose | null)[]) => {
      for (let t = from; t < from + 3; t += 1 / 72) if (lead.order(move(t), t)[0] === hand) return t;
      return -1;
    };
    expect(when(1 / 72, 1, (t) => [left, pose(0.2 + Math.min(0.3, t))])).toBeCloseTo(1, 1);
    lead.pressed(0);
    expect(lead.order([left, pose(0.5)], 1.1)).toEqual([0, 1]);
    lead.pressed(1);
    expect(lead.order([left, pose(0.5)], 1.12)).toEqual([1, 0]);
    // No longer shown, it gives it up at once.
    expect(lead.order([left, null], 1.14)).toEqual([0]);
  });

  it("walking or turning with a stick is no hand moving, however the arms sway meanwhile", () => {
    for (const [perSecond, turn, S] of [[3, 0, 0], [3, 0, 3], [0, 30, 3], [1.5, 30, 3], [3, 45, 3]] as [number, number, number][]) {
      const lead = createLeadHand();
      lead.pressed(0);
      for (let t = 0; t < 20; t += 1 / 72) {
        // A turn at once every second, about the body between the hands.
        const a = (Math.floor(t) * turn * Math.PI) / 180;
        const carried = (x: number, degrees: number): HandPose => {
          const d = (degrees * Math.PI) / 180;
          const h = Math.cos(d);
          return { at: [x * Math.cos(a) - 0.3 * Math.sin(a), 1.2, -0.3 * Math.cos(a) - x * Math.sin(a) - perSecond * t], toward: [-Math.sin(a) * h, -Math.sin(d), -Math.cos(a) * h] };
        };
        expect(lead.order([carried(-0.2, 10 + S * Math.sin(5 * t)), carried(0.2, 60 + S * Math.sin(4 * t))], t)[0], `${perSecond} m/s, ${turn} degrees, sway ${S}, at ${t.toFixed(2)} s`).toBe(0);
      }
    }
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

  it("the lead given to the other without a movement is taken back by one, with no wait as after a movement", () => {
    const lead = createLeadHand();
    lead.pressed(1);
    lead.order([left, right], 0);
    lead.order([left, right], 2);
    lead.given(0);
    expect(lead.order([left, pose(0.5)], 2.1)[0]).toBe(0);
    expect(lead.order([left, pose(0.35)], 2.2)[0]).toBe(1);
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
