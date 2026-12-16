/**
 * Which hand a headset's pointing follows when both point at once: the lead hand (docs/backlog/two-hands-one-aim.md).
 *
 * With both controllers (or both hands) pointing, a page that walked its hands in order and kept the last one's target
 * lit the right hand's row, panel or door while the left was the one pressing (Worlds, in COMBATRIG, 2026-12-16): the
 * press itself picked by its own ray, so what was lit and what was pressed differed. The lead hand is the one that last
 * pressed, or the other hand once it moves of itself, more than `LEAD_HAND.degrees` or `LEAD_HAND.metres` within
 * `LEAD_HAND.withinS`: a hand held still (its slow drift, a tracker's shake) never takes it. A page aims with the lead
 * hand first and the other only where the lead points at nothing, and lights one target: the first found.
 *
 *   const lead = createLeadHand();
 *   controller.addEventListener("selectstart", () => lead.pressed(i));
 *   // each frame, in XR:
 *   for (const i of lead.order(controllers.map((c) => (c.visible ? poseOf(c) : null)), seconds)) { ... first found wins }
 *
 * Plain numbers in and out: our worlds' page, the template's and a test ask the same thing.
 */
export const LEAD_HAND = { degrees: 2, metres: 0.02, withinS: 0.5 } as const;

/** Where a hand is: its ray's start and the way it points (any length; only its direction is read). */
export interface HandPose {
  at: readonly [number, number, number];
  toward: readonly [number, number, number];
}

export interface LeadHand {
  /** A press by `hand` (its index): it leads from now. */
  pressed(hand: number): void;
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

export function createLeadHand(o: { degrees?: number; metres?: number; withinS?: number } = {}): LeadHand {
  const degrees = o.degrees ?? LEAD_HAND.degrees;
  const metres = o.metres ?? LEAD_HAND.metres;
  const withinS = o.withinS ?? LEAD_HAND.withinS;
  let lead: number | null = null;
  // Where each hand was when last looked at afresh, and when: a hand moved past the limits from there takes the lead.
  const since = new Map<number, { pose: HandPose; t: number }>();
  return {
    pressed(hand) {
      lead = hand;
      since.clear();
    },
    order(hands, now) {
      const shown = hands.flatMap((p, i) => (p ? [i] : []));
      for (const i of [...since.keys()]) if (!hands[i]) since.delete(i);
      if (lead !== null && !hands[lead]) lead = null;
      for (const i of shown) {
        const pose = hands[i]!;
        const was = since.get(i);
        // The lead's own place is kept up to date: it moving is it pointing, not taking anything.
        if (!was || i === lead || now - was.t > withinS) {
          since.set(i, { pose, t: now });
          continue;
        }
        const moved = Math.hypot(pose.at[0] - was.pose.at[0], pose.at[1] - was.pose.at[1], pose.at[2] - was.pose.at[2]);
        if (moved > metres || angleBetween(pose.toward, was.pose.toward) > degrees) {
          lead = i;
          since.clear();
          for (const j of shown) since.set(j, { pose: hands[j]!, t: now });
          break;
        }
      }
      if (lead === null && shown.length > 0) lead = shown[shown.length - 1]!;
      return lead === null ? shown : [lead, ...shown.filter((i) => i !== lead)];
    },
    get lead() {
      return lead;
    },
  };
}
