/**
 * When the first-time hint for the menu on the wrist (`FIND_ARM_LINE`) is said in a headset: not over what somebody is
 * reading. It comes up low ahead of the eyes, which is where a lectern close by is read (BitPortal's session,
 * 2026-12-22: it covered a row of Cyberspace's search panel). So it waits until no board has been in the middle of the
 * view for half a second. In front of one all the while, it comes after half a minute all the same, above the board: it is
 * how the menu is found. Somebody who opens the menu first has found it, and never hears it. It follows the owner's rule
 * for everything of this kind: "they should be there when the user needs them and gone when they are not needed or might
 * get in the way".
 *
 * The console owns it (console.ts). A world names its own boards there (`createConsole`'s `reading`); the kit's panels,
 * keyboard, library and crossing card name themselves (kit-boards.ts).
 */
import * as THREE from "three";
import { kitBoardsNow } from "./kit-boards.js";
import { SAID_LINE } from "./said-line.js";

/** First guesses, all of them. */
export const ARM_HINT = {
  /** A board whose nearest part is further than this, in metres, isn't being read. */
  near: 2.5,
  /** Seconds with nothing being read before the hint comes, and the longest it waits for that. */
  clearS: 0.5,
  waitS: 30,
  /** Degrees: how near a board is to the way the eyes face, or to where the hint would hang, to be in its way. */
  gaze: 20,
  hint: 14,
  /** Seconds between two looks at the boards. */
  lookS: 0.1,
  /** Said above a board: how far over its top edge, in metres, and how far over level it may go, in degrees. */
  over: 0.03,
  high: 20,
} as const;

const back = new THREE.Matrix4();
const own = new THREE.Matrix4();
const one = new THREE.Box3();
/** The box round what is drawn of `board`, in its own space. */
function boardBox(board: THREE.Object3D, into: THREE.Box3): THREE.Box3 {
  into.makeEmpty();
  board.updateWorldMatrix(true, true);
  back.copy(board.matrixWorld).invert();
  board.traverseVisible((o) => {
    const g = (o as THREE.Mesh).geometry;
    if (!g) return;
    if (!g.boundingBox) g.computeBoundingBox();
    if (g.boundingBox && !g.boundingBox.isEmpty()) into.union(one.copy(g.boundingBox).applyMatrix4(own.multiplyMatrices(back, o.matrixWorld)));
  });
  return into;
}

/** Whether it is drawn: itself and everything it hangs in, up to a scene. */
function drawn(board: THREE.Object3D): boolean {
  let o: THREE.Object3D | null = board;
  for (; o; o = o.parent) {
    if (!o.visible) return false;
    if ((o as THREE.Scene).isScene) return true;
  }
  return false;
}

const box = new THREE.Box3();
const spot = new THREE.Vector3();
const way = new THREE.Vector3();
const level = new THREE.Vector3();
const inside = new THREE.Vector3();
/** How far `board` is off the way `to` (a unit vector) from `head`, in degrees, by the part of it nearest that way. */
function offWay(board: THREE.Object3D, head: THREE.Vector3, to: THREE.Vector3): number {
  // The point of the way as far off as the board, brought on to the board, twice: near enough for a flat thing.
  let far = head.distanceTo(box.getCenter(spot).applyMatrix4(board.matrixWorld));
  for (let i = 0; i < 3; i++) {
    spot.copy(head).addScaledVector(to, far).applyMatrix4(back);
    box.clampPoint(spot, spot).applyMatrix4(board.matrixWorld);
    far = spot.distanceTo(head);
  }
  return far < 1e-4 ? 0 : THREE.MathUtils.radToDeg(spot.sub(head).angleTo(to));
}

/** The board somebody at `head`, facing `facing`, is reading, or that the hint would hang over; null for none. */
export function boardRead(boards: Iterable<THREE.Object3D | null | undefined>, head: THREE.Vector3, facing: THREE.Vector3): THREE.Object3D | null {
  level.set(facing.x, 0, facing.z);
  if (level.lengthSq() < 1e-8) level.set(0, 0, -1);
  // The middle of the hint, a little under its top edge.
  way.copy(level.normalize()).multiplyScalar(SAID_LINE.ahead).setY(-SAID_LINE.below - 0.04).normalize();
  let found: THREE.Object3D | null = null;
  let least = Infinity;
  const look = (board: THREE.Object3D | null | undefined) => {
    if (!board || !drawn(board) || boardBox(board, box).isEmpty()) return;
    // `back` is this board's own now, as boardBox left it.
    if (box.clampPoint(inside.copy(head).applyMatrix4(back), inside).applyMatrix4(board.matrixWorld).distanceTo(head) > ARM_HINT.near) return;
    const gaze = offWay(board, head, facing);
    if (gaze > ARM_HINT.gaze && offWay(board, head, way) > ARM_HINT.hint) return;
    if (gaze < least) [least, found] = [gaze, board];
  };
  for (const board of boards) look(board);
  for (const board of kitBoardsNow()) look(board);
  return found;
}

/** Where the hint's lower edge goes over `board`: the middle of its top edge, never so high that it is out of view. */
export function overBoard(board: THREE.Object3D, head: THREE.Vector3, into: THREE.Vector3): THREE.Vector3 {
  boardBox(board, box);
  const corner = (i: number) => spot.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(board.matrixWorld);
  let top = -Infinity;
  for (let i = 0; i < 8; i++) top = Math.max(top, corner(i).y);
  // The middle of the corners at its top: two of a board that leans, four of one that stands straight.
  let n = 0;
  into.set(0, 0, 0);
  for (let i = 0; i < 8; i++) if (corner(i).y > top - 0.005) into.add(spot), n++;
  into.divideScalar(n);
  const off = Math.hypot(into.x - head.x, into.z - head.z);
  into.y = Math.min(top + ARM_HINT.over, head.y + Math.tan(THREE.MathUtils.degToRad(ARM_HINT.high)) * off);
  return into;
}

export interface ArmHint {
  /**
   * Each frame, at `now` (seconds), until it is `done`: whether to say the hint now. `reading` is whether a board is being
   * read, and `busy` while another line is up, which the hint never takes the place of.
   */
  frame(now: number, reading: boolean, busy: boolean): boolean;
  /** Out of the headset: the waiting begins again next time. */
  away(): void;
  /** The menu was opened, or the hint said on another visit: nothing more to say. */
  stop(): void;
  readonly done: boolean;
}

export function createArmHint(): ArmHint {
  let done = false;
  /** Since when nothing has been read, and since when the hint has waited. */
  let clear: number | null = null;
  let first: number | null = null;
  return {
    get done() {
      return done;
    },
    stop() {
      done = true;
    },
    away() {
      clear = first = null;
    },
    frame(now, reading, busy) {
      if (done) return false;
      first ??= now;
      if (reading) clear = null;
      else clear ??= now;
      const due = (clear !== null && now - clear >= ARM_HINT.clearS) || now - first >= ARM_HINT.waitS;
      if (!due || busy) return false;
      return (done = true);
    },
  };
}
