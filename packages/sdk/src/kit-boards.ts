/**
 * The kit's own boards that a visitor reads: its panels, keyboard, library, crossing card and a talk's. They name themselves here,
 * hung or put away, so that nothing said comes up over one (board-read.ts).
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
