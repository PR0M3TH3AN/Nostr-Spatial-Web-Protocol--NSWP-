/**
 * What is held in a hand never covers a card or a key: while it is between an eye and one of the kit's boards (a panel, the
 * keyboard, a buying card, a talk's; kit-boards.ts), it is drawn faint, and the board is read through it. It stays in the
 * hand, where it was, and does what it does. For a Bag item, a world's own held thing (presence.ts) and whatever a hand
 * picked up (input.ts), at a desk and in a headset. The hands themselves stay as they are, drawn last.
 */
import * as THREE from "three";
import { boardBack, boardBox, boardNear } from "./board-measure.js";
import { drawnFaint, isDrawnOver } from "./held-over.js";
import { kitBoardsNow } from "./kit-boards.js";

/** First guesses, all of them. */
export const HELD_CLEAR = {
  /** How much of the thing is still seen. */
  share: 0.18,
  /** Seconds between two looks, that it stays faint after it is out of the way, and that turning faint or solid takes. */
  lookS: 0.1,
  keepS: 0.3,
  turnS: 0.12,
  /** Metres round a board that count as the board. */
  edge: 0.02,
  /** A board whose nearest part is further than this, in metres, isn't being read (board-read.ts, `BOARD_READ.near`). */
  near: 2.5,
  /** Unless it is a wide one: that is read, and its keys are pressed, from this many times its own width. */
  widths: 2.5,
} as const;

const heldCorner = new THREE.Vector3();
const heldEye = new THREE.Vector3();
const heldIntoBoard = new THREE.Matrix4();

const heldWithin = (o: THREE.Object3D, root: THREE.Object3D): boolean => {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p === root) return true;
  return false;
};

/** Whether `thing` is before the board (its box, and the way into its space) for an eye there: any part of it, by the box round each. */
export function heldCovers(thing: THREE.Object3D, box: THREE.Box3, back: THREE.Matrix4, from: THREE.Vector3): boolean {
  heldEye.copy(from).applyMatrix4(back);
  const flat = (box.min.z + box.max.z) / 2;
  const off = heldEye.z - flat;
  if (Math.abs(off) < 0.01) return false;
  // The edge in the board's own measure.
  const { edge } = HELD_CLEAR;
  const e = back.elements;
  const ex = edge * Math.hypot(e[0]!, e[4]!, e[8]!);
  const ey = edge * Math.hypot(e[1]!, e[5]!, e[9]!);
  let found = false;
  thing.traverseVisible((o) => {
    const part = o as THREE.Mesh;
    const g = part.geometry;
    if (found || !g || !part.material) return;
    if (!g.boundingBox) g.computeBoundingBox();
    const b = g.boundingBox;
    if (!b || b.isEmpty()) return;
    // Drawn over the world, it is over the board however far off it is held (held-over.ts).
    let before = [part.material].flat().some(isDrawnOver);
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    heldIntoBoard.multiplyMatrices(back, o.matrixWorld);
    for (let i = 0; i < 8; i++) {
      heldCorner.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(heldIntoBoard);
      // How far from the eye to the board's plane this corner is: 1 is on the board, 0 or less beside or behind the eye.
      const far = (heldEye.z - heldCorner.z) / off;
      if (far <= 0.01) continue;
      if (far < 1) before = true;
      const x = heldEye.x + (heldCorner.x - heldEye.x) / far;
      const y = heldEye.y + (heldCorner.y - heldEye.y) / far;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    found = before && x1 > box.min.x - ex && x0 < box.max.x + ex && y1 > box.min.y - ey && y0 < box.max.y + ey;
  });
  return found;
}

export interface HeldClear {
  /** Each frame, with what is held, once it is where it will be drawn. What is no longer among them is solid again. */
  tend(dt: number, things: Iterable<THREE.Object3D | null | undefined>): void;
  /** Whether this is faint now, or turning so. */
  faint(thing: THREE.Object3D): boolean;
}

/** What it needs of the renderer: whether a session stands, its eyes, and making programs early where it can. */
interface Renderer {
  xr: { readonly isPresenting: boolean; getCamera?(): { readonly cameras: readonly THREE.Camera[] } };
  compile?(scene: THREE.Object3D, camera: THREE.Camera, target?: THREE.Scene | null): unknown;
}

export function createHeldClear(o: { renderer: Renderer; camera: THREE.Camera }): HeldClear {
  type Now = { share: number; until: number; warmed: boolean };
  const now = new Map<THREE.Object3D, Now>();
  const eyes = [new THREE.Vector3(), new THREE.Vector3()];
  const things: THREE.Object3D[] = [];
  let clock = 0;
  let looked = -Infinity;

  /** Its programs are made as soon as a board is up beside it, not in the frame it first comes before one. */
  const warm = (thing: THREE.Object3D, n: Now): void => {
    n.warmed = true;
    let scene: THREE.Object3D = thing;
    while (scene.parent) scene = scene.parent;
    if (!(scene as THREE.Scene).isScene || !o.renderer.compile) return;
    drawnFaint(thing, HELD_CLEAR.share);
    try {
      o.renderer.compile(thing, o.camera, scene as THREE.Scene);
    } finally {
      drawnFaint(thing, 1);
    }
  };
  const look = (): void => {
    const cameras = (o.renderer.xr.isPresenting && o.renderer.xr.getCamera?.().cameras) || [];
    if (cameras.length) cameras.slice(0, 2).forEach((c, i) => eyes[i]!.setFromMatrixPosition(c.matrixWorld));
    else o.camera.getWorldPosition(eyes[0]!);
    const seeing = eyes.slice(0, Math.max(1, Math.min(2, cameras.length)));
    let placed = false;
    for (const board of kitBoardsNow()) {
      if (!boardNear(board, eyes[0]!, HELD_CLEAR.near, HELD_CLEAR.widths)) continue;
      if (!placed) for (const t of things) t.updateWorldMatrix(true, true);
      placed = true;
      for (const t of things) {
        // A board in the hand is no thing before a board.
        if (heldWithin(board, t) || heldWithin(t, board)) continue;
        const n = now.get(t)!;
        if (!n.warmed) warm(t, n);
        if (seeing.some((at) => heldCovers(t, boardBox, boardBack, at))) n.until = clock + HELD_CLEAR.keepS;
      }
    }
  };

  return {
    tend(dt, held) {
      clock += dt;
      things.length = 0;
      for (const t of held) if (t && !things.includes(t)) things.push(t);
      for (const t of now.keys()) {
        if (things.includes(t)) continue;
        drawnFaint(t, null);
        now.delete(t);
      }
      if (!things.length) return;
      for (const t of things) if (!now.has(t)) now.set(t, { share: 1, until: -Infinity, warmed: false });
      if (clock - looked >= HELD_CLEAR.lookS) {
        looked = clock;
        look();
      }
      const step = (dt / HELD_CLEAR.turnS) * (1 - HELD_CLEAR.share);
      for (const [t, n] of now) {
        const was = n.share;
        n.share = clock < n.until ? Math.max(HELD_CLEAR.share, n.share - step) : Math.min(1, n.share + step);
        if (n.share < 1 || was < 1) drawnFaint(t, n.share);
      }
    },
    faint: (t) => (now.get(t)?.share ?? 1) < 1,
  };
}
