/**
 * How large a board is and where it stands, for whoever asks if it is read (board-read.ts) or covered (held-clear.ts). One
 * board at a time: the box and the way into it are those of the last one measured.
 */
import * as THREE from "three";

/** The box round what is drawn of the board measured, in its own space, and the way into that space. */
export const boardBox = new THREE.Box3();
export const boardBack = new THREE.Matrix4();
const boardPartIn = new THREE.Matrix4();
const boardPart = new THREE.Box3();
const boardNearest = new THREE.Vector3();

/** Measure a board. False where nothing of it is drawn. */
export function measureBoard(board: THREE.Object3D): boolean {
  boardBox.makeEmpty();
  board.updateWorldMatrix(true, true);
  boardBack.copy(board.matrixWorld).invert();
  board.traverseVisible((o) => {
    const g = (o as THREE.Mesh).geometry;
    if (!g) return;
    if (!g.boundingBox) g.computeBoundingBox();
    if (g.boundingBox && !g.boundingBox.isEmpty()) boardBox.union(boardPart.copy(g.boundingBox).applyMatrix4(boardPartIn.multiplyMatrices(boardBack, o.matrixWorld)));
  });
  return !boardBox.isEmpty();
}

/** Whether it is drawn: itself and everything it hangs in, up to a scene. */
export function boardDrawn(board: THREE.Object3D): boolean {
  for (let o: THREE.Object3D | null = board; o; o = o.parent) {
    if (!o.visible) return false;
    if ((o as THREE.Scene).isScene) return true;
  }
  return false;
}

/** Drawn, and its nearest part within these metres of `head`, or within `widths` of its own width; measured, if so. */
export function boardNear(board: THREE.Object3D, head: THREE.Vector3, metres: number, widths = 0): boolean {
  if (!boardDrawn(board) || !measureBoard(board)) return false;
  return boardBox.clampPoint(boardNearest.copy(head).applyMatrix4(boardBack), boardNearest).applyMatrix4(board.matrixWorld).distanceTo(head) <= Math.max(metres, widths * (boardBox.max.x - boardBox.min.x) * board.matrixWorld.getMaxScaleOnAxis());
}
