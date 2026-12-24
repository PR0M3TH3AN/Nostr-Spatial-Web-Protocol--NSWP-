/**
 * What a hand is on, on the keyboard in a headset (keyboard.ts): the light a menu's row has (`SHEET_LOOK.aimed`) on the
 * key each hand points at, and a stronger one on a key that is pressed. One small shape over the board, one draw, so that a hand crossing the keys sends
 * no picture of the board anew. It is there only while a hand is on a key.
 */
import * as THREE from "three";
import { SHEET_LOOK } from "./ui/sheet-look.js";

/** A key's place on the board in the board's own units from the middle, y upwards, and whether it is pressed. */
export interface KeyMark {
  x: number;
  y: number;
  w: number;
  h: number;
  pressed: boolean;
}

export interface KeyMarks {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  /** `look`: how round the keys are and how wide the light's edge is, in the same units. */
  show(marks: readonly KeyMark[], look?: { round: number; edge: number }): void;
  dispose(): void;
}

/** Two hands, each on one key with another just let go. */
const MARKS_MOST = 4;
const MARK_CORNER = 5; // points to a corner
/** How strong the light on a pressed key is; on one only pointed at it is `SHEET_LOOK.aimed.fill`. */
const MARK_PRESSED = 0.62;

/** In the units the keys are placed in: the keyboard scales it to what they are drawn on. */
export function createKeyMarks(): KeyMarks {
  const round = MARK_CORNER * 4;
  const each = round * 3 + 1; // the edge's outside and inside, and the face with its middle
  const place = new THREE.BufferAttribute(new Float32Array(MARKS_MOST * each * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const colour = new THREE.BufferAttribute(new Float32Array(MARKS_MOST * each * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const index: number[] = [];
  for (let m = 0; m < MARKS_MOST; m++)
    for (let i = 0; i < round; i++) {
      const at = m * each;
      const next = (i + 1) % round;
      index.push(at + round * 3, at + round * 2 + i, at + round * 2 + next); // the face first, under its edge
      index.push(at + i, at + next, at + round + i, at + next, at + round + next, at + round + i);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", place).setAttribute("color", colour).setIndex(index);
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "nswp-key-marks";
  mesh.renderOrder = 0.5;
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.raycast = () => {};
  let shown = "";
  return {
    mesh,
    show(marks, { round: keyRound, edge: keyEdge } = { round: 0, edge: 0 }) {
      const some = marks.slice(0, MARKS_MOST);
      const now = some.map((k) => `${k.x},${k.y},${k.w},${k.h},${k.pressed}`).join(" ") + keyRound;
      if (now === shown) return;
      shown = now;
      mesh.visible = some.length > 0;
      some.forEach((k, m) => {
        const ring = (from: number, inset: number, [r, g, b]: readonly number[], a: number) => {
          const radius = Math.max(1, keyRound - inset);
          for (let i = 0; i < round; i++) {
            const corner = Math.floor(i / MARK_CORNER); // top right, top left, bottom left, bottom right
            const angle = ((corner + (i % MARK_CORNER) / (MARK_CORNER - 1)) * Math.PI) / 2;
            const cx = corner === 0 || corner === 3 ? k.x + k.w - inset - radius : k.x + inset + radius;
            const cy = corner < 2 ? k.y - inset - radius : k.y - k.h + inset + radius;
            const v = m * each + from + i;
            place.setXYZ(v, cx + radius * Math.cos(angle), cy + radius * Math.sin(angle), 0);
            colour.setXYZW(v, r!, g!, b!, a);
          }
        };
        const L = SHEET_LOOK.aimed;
        const face = k.pressed ? MARK_PRESSED : L.fill;
        ring(0, 0, [1, 1, 1], L.edge);
        ring(round, keyEdge, [1, 1, 1], L.edge);
        ring(round * 2, 0, [1, 1, 1], face);
        const middle = m * each + round * 3;
        place.setXYZ(middle, k.x + k.w / 2, k.y - k.h / 2, 0);
        colour.setXYZW(middle, 1, 1, 1, face);
      });
      geometry.setDrawRange(0, some.length * round * 9);
      place.needsUpdate = colour.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
