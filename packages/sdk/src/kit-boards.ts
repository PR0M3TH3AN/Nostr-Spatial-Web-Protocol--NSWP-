/**
 * The kit's own boards that a visitor reads: its panels, keyboard, library and crossing card. They name themselves here,
 * hung or put away, so what must not come up over one (the first-time hint for the wrist's menu, arm-hint.ts) can ask.
 * Nothing but this list, so that a part with a board brings nothing else into a page.
 */
import type { Object3D } from "three";

const kitBoards = new Set<Object3D>();
/** Count this among what a visitor reads, while it is drawn. Returns how to stop. */
export function kitBoard(board: Object3D): () => void {
  kitBoards.add(board);
  return () => void kitBoards.delete(board);
}
export const kitBoardsNow = (): Iterable<Object3D> => kitBoards;
