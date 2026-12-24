/**
 * Which hand a headset's pointing follows when both point at once: the lead hand (docs/backlog/two-hands-one-aim.md).
 *
 * With both controllers (or both hands) pointing, a page that walked its hands in order and kept the last one's target
 * lit the right hand's row, panel or door while the left was the one pressing (Worlds, in COMBATRIG, 2026-12-16): the
 * press itself picked by its own ray, so what was lit and what was pressed differed. The lead hand is the one that last
 * pressed, or the other hand once it is clearly moved: more than `LEAD_HAND.degrees` or `LEAD_HAND.metres` within
 * `LEAD_HAND.withinS`. An arm that is held up or hangs sways by a few degrees and never takes it (it did, at 2 degrees
 * and 2 cm: 53 times in 20 seconds; BitPortal, 2026-12-23), and walking or turning with a stick, which carries both
 * alike, is no movement of a hand. It goes over by a movement at most once in `LEAD_HAND.restS`; one made
 * in that time counts at its end. A press takes it at once, and a hand no longer shown gives it up at once. A page aims
 * with the lead hand first and the other wherever the lead is on nothing to press (the floor is nothing), and lights one
 * target: the first found.
 *
 *   const lead = createLeadHand();
 *   controller.addEventListener("selectstart", () => lead.pressed(i));
 *   // each frame, in XR:
 *   for (const i of lead.order(controllers.map((c) => (c.visible ? poseOf(c) : null)), seconds)) { ... first found wins }
 *
 * Plain numbers in and out: our worlds' page, the template's and a test ask the same thing.
 */
export const LEAD_HAND = { degrees: 10, metres: 0.08, withinS: 0.5, restS: 1 } as const;

/** Where a hand is: its ray's start and the way it points (any length; only its direction is read). */
export interface HandPose {
  at: readonly [number, number, number];
  toward: readonly [number, number, number];
}

export interface LeadHand {
  /** A press by `hand` (its index): it leads from now. */
  pressed(hand: number): void;
  /** `hand` was given what the lead had, as that one left it: it leads, and the other takes it back by a movement at once. */
  given(hand: number): void;
  /**
   * Each frame: where each hand is (null for one not tracked or not shown) and the time, in seconds. Returns the hands to
   * aim with, the lead first, then the others in order; untracked hands are left out.
   */
  order(hands: readonly (HandPose | null)[], now: number): number[];
  /** The hand that leads now, or null before any has pressed or moved. */
  readonly lead: number | null;
}

const angleBetween = (a: readonly number[], b: readonly number[]): number => {
  const la = Math.hypot(a[0]!, a[1]!, a[2]!);
  const lb = Math.hypot(b[0]!, b[1]!, b[2]!);
  if (la === 0 || lb === 0) return 0;
  const cos = (a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!) / (la * lb);
  return (Math.acos(Math.min(1, Math.max(-1, cos))) * 180) / Math.PI;
};

export function createLeadHand(o: { degrees?: number; metres?: number; withinS?: number; restS?: number } = {}): LeadHand {
  const degrees = o.degrees ?? LEAD_HAND.degrees;
  const metres = o.metres ?? LEAD_HAND.metres;
  const withinS = o.withinS ?? LEAD_HAND.withinS;
  const restS = o.restS ?? LEAD_HAND.restS;
  let lead: number | null = null;
  // Where each other hand was when last looked at afresh, with where the lead was then: moved past the limits from there,
  // it takes the lead.
  type Seen = { pose: HandPose; of: HandPose | null; t: number };
  const since = new Map<number, Seen>();
  /** Where each was the frame before: looked at afresh from there, so a quick movement is never missed between two looks. */
  const before = new Map<number, Seen>();
  let tookAt = -Infinity;
  let pressedNow = false;
  /** Moved clearly while the lead rested: it takes it when that is over. */
  let next: number | null = null;
  const apart = (a: HandPose, b: HandPose) => Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2]);
  const take = (hand: number, now: number) => {
    [lead, tookAt, next] = [hand, now, null];
    since.clear();
    before.clear();
  };
  return {
    pressed(hand) {
      take(hand, tookAt);
      pressedNow = true;
    },
    given(hand) {
      if (hand !== lead) take(hand, tookAt);
    },
    order(hands, now) {
      const shown = hands.flatMap((p, i) => (p ? [i] : []));
      for (const i of [...since.keys()]) if (!hands[i]) since.delete(i), before.delete(i);
      if (pressedNow) [tookAt, pressedNow] = [now, false];
      if (lead !== null && !hands[lead]) lead = next = null;
      if (next !== null && !hands[next]) next = null;
      if (lead === null && shown.length > 0) lead = shown[shown.length - 1]!;
      const its = lead === null ? null : hands[lead]!;
      for (const i of shown) {
        if (i === lead) continue;
        const pose = hands[i]!;
        let was = since.get(i);
        if (was && now - was.t > withinS) was = before.get(i);
        if (!was || now - was.t > withinS) was = { pose, of: its, t: now };
        since.set(i, was);
        before.set(i, { pose, of: its, t: now });
        if (apart(pose, was.pose) <= metres && angleBetween(pose.toward, was.pose.toward) <= degrees) continue;
        // Walked or turned with a stick, both went, and what they are to each other is as it was: carried, not moved.
        const carried =
          its && was.of && (apart(its, was.of) > metres / 2 || angleBetween(its.toward, was.of.toward) > degrees / 2) &&
          Math.abs(apart(pose, its) - apart(was.pose, was.of)) < metres &&
          Math.abs(pose.at[1] - its.at[1] - was.pose.at[1] + was.of.at[1]) < metres &&
          Math.abs(angleBetween(pose.toward, its.toward) - angleBetween(was.pose.toward, was.of.toward)) < degrees;
        if (!carried) next = i;
      }
      if (next !== null && now - tookAt >= restS) take(next, now);
      return lead === null ? shown : [lead, ...shown.filter((i) => i !== lead)];
    },
    get lead() {
      return lead;
    },
  };
}
