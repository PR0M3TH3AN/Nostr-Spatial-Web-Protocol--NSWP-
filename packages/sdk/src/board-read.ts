/**
 * Whether somebody in a headset is reading a board, and where a said line goes so that it is never over it.
 *
 * What the kit says comes up low ahead of the eyes (said-line.ts), which is where a lectern or a panel close by is read.
 * It covered a row of Cyberspace's search panel (BitPortal's session, 2026-12-22), and the room's notice covered it for ten
 * seconds. So while a board is read, every line comes at once as ever, but over the board's top edge, clear of any other
 * board there (a keyboard has its panel behind it); under a board too tall for that. Only the first-time hint for the
 * wrist's menu waits as well (arm-hint.ts).
 *
 * The console owns it (console.ts). A world names its own boards there (`createConsole`'s `reading`); the kit's panels,
 * keyboard, library, crossing card and a talk's panel name themselves (kit-boards.ts). Boards drawn together as one mesh
 * are named by a `readingPlace` each. Nothing is looked at while nothing is said.
 */
import * as THREE from "three";
import { kitBoardsNow } from "./kit-boards.js";
import { SAID_LINE } from "./said-line.js";

/** First guesses, all of them. */
export const BOARD_READ = {
  /** A board whose nearest part is further than this, in metres, isn't being read. */
  near: 2.5,
  /** Degrees: how near a board is to the way the eyes face, or to where a line would hang, to be read or in its way. */
  gaze: 20,
  line: 14,
  /** Seconds between two looks at the boards, and that a line stays by a board after the eyes have left it. */
  lookS: 0.1,
  keepS: 0.5,
  /** How far off the board's edge the line is, in metres; how far over level that may be, and how far under, in degrees. */
  off: 0.03,
  high: 20,
  low: 40,
} as const;

/** One flat piece for every place, a metre each way. */
const PLACE_FLAT = new THREE.PlaneGeometry(1, 1);
/** A place people read, that nothing draws: no mesh, so it costs a frame nothing. */
class ReadingPlace extends THREE.Object3D {
  readonly geometry = PLACE_FLAT;
}
/**
 * Where a board stands, for one that is no object of its own: many drawn as one mesh, whose box would be the whole place.
 * `width` and `height` in metres. Put it where the board is, facing as it faces (+z toward the reader), in the scene or in
 * what the board moves with, and name it as any board. It is never drawn. Taken out of the scene, or hidden, it no longer
 * counts.
 */
export function readingPlace(width: number, height: number): THREE.Object3D {
  const place = new ReadingPlace();
  place.name = "nswp-reading-place";
  place.scale.set(width, height, 1);
  return place;
}

type Board = THREE.Object3D;
type Boards = Iterable<Board | null | undefined>;

const back = new THREE.Matrix4();
const own = new THREE.Matrix4();
const one = new THREE.Box3();
const box = new THREE.Box3();
const spot = new THREE.Vector3();
const way = new THREE.Vector3();
const level = new THREE.Vector3();
const inside = new THREE.Vector3();

/** The box round what is drawn of `board`, in its own space (`box`), with the way into that space (`back`). */
function measure(board: Board): boolean {
  box.makeEmpty();
  board.updateWorldMatrix(true, true);
  back.copy(board.matrixWorld).invert();
  board.traverseVisible((o) => {
    const g = (o as THREE.Mesh).geometry;
    if (!g) return;
    if (!g.boundingBox) g.computeBoundingBox();
    if (g.boundingBox && !g.boundingBox.isEmpty()) box.union(one.copy(g.boundingBox).applyMatrix4(own.multiplyMatrices(back, o.matrixWorld)));
  });
  return !box.isEmpty();
}

/** Whether it is drawn: itself and everything it hangs in, up to a scene. */
function drawn(board: Board): boolean {
  for (let o: THREE.Object3D | null = board; o; o = o.parent) {
    if (!o.visible) return false;
    if ((o as THREE.Scene).isScene) return true;
  }
  return false;
}

/** How far the measured board is off the way `to` (a unit vector) from `head`, in degrees, by its part nearest that way. */
function offWay(board: Board, head: THREE.Vector3, to: THREE.Vector3): number {
  // The point of the way as far off as the board, brought on to the board, and again: near enough for a flat thing.
  let far = head.distanceTo(box.getCenter(spot).applyMatrix4(board.matrixWorld));
  for (let i = 0; i < 3; i++) {
    spot.copy(head).addScaledVector(to, far).applyMatrix4(back);
    box.clampPoint(spot, spot).applyMatrix4(board.matrixWorld);
    far = spot.distanceTo(head);
  }
  return far < 1e-4 ? 0 : THREE.MathUtils.radToDeg(spot.sub(head).angleTo(to));
}

/** Drawn, and near enough to read; measured, if so. */
function near(board: Board, head: THREE.Vector3): boolean {
  if (!drawn(board) || !measure(board)) return false;
  return box.clampPoint(inside.copy(head).applyMatrix4(back), inside).applyMatrix4(board.matrixWorld).distanceTo(head) <= BOARD_READ.near;
}

function* all(boards: Boards): Generator<Board> {
  for (const b of boards) if (b) yield b;
  yield* kitBoardsNow();
}

/**
 * The board somebody at `head`, facing `facing`, is reading, or that a line would hang over; null for none. Of several, the
 * one they look at most squarely, but `was` for as long as it still is one of them: no flicker between two.
 */
export function boardRead(boards: Boards, head: THREE.Vector3, facing: THREE.Vector3, was: Board | null = null): Board | null {
  level.set(facing.x, 0, facing.z);
  if (level.lengthSq() < 1e-8) level.set(0, 0, -1);
  // The middle of a line, a little under its top edge.
  way.copy(level.normalize()).multiplyScalar(SAID_LINE.ahead).setY(-SAID_LINE.below - 0.04).normalize();
  let found: Board | null = null;
  let least = Infinity;
  for (const board of all(boards)) {
    if (!near(board, head)) continue;
    const gaze = offWay(board, head, facing);
    if (gaze > BOARD_READ.gaze && offWay(board, head, way) > BOARD_READ.line) continue;
    if (board === was) return was;
    if (gaze < least) [least, found] = [gaze, board];
  }
  return found;
}

/** The middle of the highest (`most` 1) or lowest (-1) edge of a measured board, in the room. */
function edge(board: Board, most: 1 | -1, into: THREE.Vector3): THREE.Vector3 {
  const corner = (i: number) => spot.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(board.matrixWorld);
  let end = -Infinity;
  for (let i = 0; i < 8; i++) end = Math.max(end, corner(i).y * most);
  // The middle of the corners there: two of a board that leans, four of one that stands straight.
  let n = 0;
  into.set(0, 0, 0);
  for (let i = 0; i < 8; i++) if (corner(i).y * most > end - 0.005) into.add(spot), n++;
  into.divideScalar(n);
  into.y = end * most;
  return into;
}

/**
 * Where a line goes by `board`: its lower edge over the board's top (true), or its top under the board's lower edge
 * (false) where the top is too high to look up to. Where both are out of view, a wall of text close by, it is on the board,
 * as high as may be. Null once nothing of the board is drawn.
 */
export function byBoard(board: Board, head: THREE.Vector3, into: THREE.Vector3): boolean | null {
  if (!drawn(board) || !measure(board)) return null;
  const rise = (at: THREE.Vector3, deg: number) => head.y + Math.tan(THREE.MathUtils.degToRad(deg)) * Math.hypot(at.x - head.x, at.z - head.z);
  edge(board, 1, into).y += BOARD_READ.off;
  if (into.y <= rise(into, BOARD_READ.high)) return true;
  const under = edge(board, -1, new THREE.Vector3());
  under.y -= BOARD_READ.off;
  if (under.y >= rise(under, -BOARD_READ.low)) {
    into.copy(under);
    return false;
  }
  into.y = rise(into, BOARD_READ.high);
  return true;
}

/** The board a line goes by so that it is over none: `board`, or the one it would land on there, and so on. */
export function clearBoard(boards: Boards, board: Board, head: THREE.Vector3): Board {
  const at = new THREE.Vector3();
  const to = new THREE.Vector3();
  const tried = new Set<Board>([board]);
  let by = board;
  for (let k = 0; k < 4; k++) {
    // The middle of a line of a row or two there: it grows with the distance, as it does in view.
    const up = byBoard(by, head, at);
    if (up === null) return board;
    at.y += (up ? 0.05 : -0.05) * (Math.hypot(at.x - head.x, at.z - head.z) / SAID_LINE.ahead);
    to.copy(at).sub(head).normalize();
    let hit: Board | null = null;
    for (const other of all(boards)) if (!hit && !tried.has(other) && near(other, head) && offWay(other, head, to) < 2) hit = other;
    if (!hit) return by;
    tried.add((by = hit));
  }
  return by;
}
