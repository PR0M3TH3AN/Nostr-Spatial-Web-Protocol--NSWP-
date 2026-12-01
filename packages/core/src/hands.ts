/**
 * How closed a visitor's hands are, as a headset reads them (docs/plans/docent-figure.md, phase 2, "The hands close
 * as the visitor's do"): what the Docent others see closes its own hands to. The same four numbers whatever the
 * input: from a controller, its trigger and squeeze; from a tracked hand, its pinch and the curl of its other fingers.
 */
export interface HandClosed {
  /** The trigger, or a tracked hand's pinch: 0 open to 1 fully. */
  trigger: number;
  /** The squeeze (the grip button), or how far a tracked hand's other three fingers are curled: 0 to 1. */
  squeeze: number;
}

export interface HandsClosed {
  left: HandClosed;
  right: HandClosed;
}

/** Both hands open: what a visitor with no hands tracked is. */
export const HANDS_OPEN: HandsClosed = { left: { trigger: 0, squeeze: 0 }, right: { trigger: 0, squeeze: 0 } };

/** A share as it is said: in tenths, 0 to 9 (anything from 0.95 up is 9, fully closed as said). */
const handStep = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? Math.min(9, Math.max(0, Math.round(v * 10))) : 0);

/** Hands as they are kept and said: each number in tenths, 0 to 0.9. */
export function cleanHands(input: unknown): HandsClosed {
  const side = (h: unknown): HandClosed => {
    const o = h && typeof h === "object" ? (h as Record<string, unknown>) : {};
    return { trigger: handStep(o.trigger) / 10, squeeze: handStep(o.squeeze) / 10 };
  };
  const o = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  return { left: side(o.left), right: side(o.right) };
}

/**
 * How closed a visitor's hands are, as they say it to a room (the word `hands`, protocol/06-rooms.md): four digits
 * in tenths, the left trigger, the left squeeze, the right trigger and the right squeeze, as in "hands:0009" for the
 * right hand's grip squeezed. Null (no hands tracked, or out of a headset) is "hands:0000".
 */
export function buildHands(hands: HandsClosed | null): string {
  const h = cleanHands(hands ?? HANDS_OPEN);
  return `hands:${[h.left.trigger, h.left.squeeze, h.right.trigger, h.right.squeeze].map((v) => Math.round(v * 10)).join("")}`;
}

/** Read it: the hands, or null for anything that isn't the word. */
export function parseHands(text: unknown): HandsClosed | null {
  if (typeof text !== "string") return null;
  const m = /^hands:([0-9])([0-9])([0-9])([0-9])$/.exec(text);
  if (!m) return null;
  const [lt, ls, rt, rs] = m.slice(1).map((d) => Number(d) / 10) as [number, number, number, number];
  return { left: { trigger: lt, squeeze: ls }, right: { trigger: rt, squeeze: rs } };
}

/** Whether a hand is closed at all, as said: one step or more on either number. */
export function handsClosedAny(h: HandsClosed): boolean {
  return [h.left.trigger, h.left.squeeze, h.right.trigger, h.right.squeeze].some((v) => v > 0);
}
