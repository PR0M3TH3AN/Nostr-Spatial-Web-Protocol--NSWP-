/**
 * The kit's own boards that a visitor reads: its panels, keyboard, library, crossing card and a talk's. They name themselves here,
 * hung or put away, so that nothing said comes up over one (board-read.ts).
 * Nothing but this list, so that a part with a board brings nothing else into a page.
 */
import type { Object3D, Raycaster } from "three";

const kitBoards = new Set<Object3D>();
/** Count this among what a visitor reads, while it is drawn. Returns how to stop. */
export function kitBoard(board: Object3D): () => void {
  kitBoards.add(board);
  return () => void kitBoards.delete(board);
}
export const kitBoardsNow = (): Iterable<Object3D> => kitBoards;

/** The visitor's menu with its arch, and a crossing's card: what a trigger reaches whatever tool of the kit's is out. */
type KitFront = { pick(raycaster: Raycaster): string | null };
const kitFronts = new Set<KitFront>();
/** Count this among them. Returns how to stop. */
export function kitFront(front: KitFront): () => void {
  kitFronts.add(front);
  return () => void kitFronts.delete(front);
}
/** Whether this ray is on one of them: the press is theirs, and no tool takes it (comment-tool.ts). */
export function onKitFront(raycaster: Raycaster): boolean {
  for (const front of kitFronts) if (front.pick(raycaster)) return true;
  return false;
}
