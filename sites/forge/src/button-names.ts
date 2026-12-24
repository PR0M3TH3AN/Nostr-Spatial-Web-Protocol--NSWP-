// What each controller button does right now, in one table: what a press runs, and the word beside the hand. Nothing here knows the
// Forge; its own lines are in hand-buttons.ts, so the kit can take this file and hand-names.ts as they are.
export type Hand = "left" | "right";
export type ControllerPart = "trigger" | "grip" | "stick" | "lower" | "upper";
/** `does` is what the press runs, `word` what the person reads: one or two words, sixteen letters at most. */
export interface ButtonLine { does: string; word: string }
/** A part left out: no say here, what lies under it stands. `null`: it does nothing now. */
export type HandLines = Partial<Record<ControllerPart, ButtonLine | null>>;
export const parts: readonly ControllerPart[] = ["trigger", "grip", "stick", "lower", "upper"];
export type ButtonTable = Record<Hand, HandLines>;

/** The letter on the button itself, for the part under a thumb. */
export const letter = (hand: Hand, part: ControllerPart) =>
  part === "lower" ? (hand === "right" ? "A" : "X") : part === "upper" ? (hand === "right" ? "B" : "Y") : "";

/** The kit's standing lines, then the world's, then what the kit takes right now: a later one wins, and its press with it. */
export function layered(...tables: readonly Partial<ButtonTable>[]): ButtonTable {
  const out: ButtonTable = { left: {}, right: {} };
  for (const t of tables) for (const hand of ["left", "right"] as const) for (const part of parts) {
    const line = t[hand]?.[part];
    if (line !== undefined) out[hand][part] = line;
  }
  return out;
}

export const line = (does: string, word: string): ButtonLine => ({ does, word });

/**
 * What the kit's own movement does when nobody else has a say. In the kit these come from the movement code itself. With one
 * controller its stick does both.
 */
export function standing(o: { moveHand: Hand; steps: boolean; both: boolean; still: boolean; jump: boolean }): ButtonTable {
  const jump = o.jump ? line("kit:jump", "Jump") : null, t: ButtonTable = { left: { lower: jump }, right: { lower: jump } };
  const go = o.steps ? "Step" : "Walk", other = o.moveHand === "left" ? "right" : "left";
  t[o.moveHand].stick = o.still ? null : line("kit:walk", go);
  t[other].stick = o.still ? null : line("kit:turn", "Turn");
  if (!o.still && !o.both) t.left.stick = t.right.stick = line("kit:walk", go + ", turn");
  return t;
}
