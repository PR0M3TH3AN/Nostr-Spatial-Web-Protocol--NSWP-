/**
 * A door's title: its sign, as something to point at and press (docs/plans/door-title-and-world-details.md, "The door
 * title"). Pointed at from near enough it lights, with a line of its accent round it and what a press does over it;
 * a press opens what the place says of itself (door-details.ts), and never goes through the door.
 *
 * What a ray meets is the sign's own rectangle, turned to the visitor as the sign is. The light round it is drawn only
 * while it is lit: a door nobody points at costs nothing more than it did.
 */
import * as THREE from "three";
import { DOOR_ABOUT } from "./door-controls.js";
import { PORTAL_SIGN_HEIGHT } from "./gate-size.js";

export const DOOR_TITLE = {
  /** How far the light reaches past the sign on every side, in metres. */
  edge: 0.05,
  /** The line over the sign that says what a press does (under it, the door's keystone would cover it): its height, in metres. */
  line: 0.17,
  /** Canvas pixels to a metre: the sign's own (1024 px over 2.2 m), so both are as sharp. */
  scale: 1024 / 2.2,
} as const;

export interface DoorTitle {
  /** Stands where the sign does. */
  group: THREE.Group;
  /** What to test rays against. */
  target: THREE.Object3D;
  /** The sign's size now, in metres. */
  fit(w: number, h: number): void;
  /** Lit (1) or not (0), eased there. */
  light(lit: number, dt: number): void;
  dispose(): void;
}

/** A sprite to test rays with: the sign's rectangle as three turns a sprite, with nothing drawn. */
let titleProbe: THREE.Sprite | null = null;
const titleMet: THREE.Intersection[] = [];

export function createDoorTitle(color: THREE.Color, textColor: string): DoorTitle {
  const group = new THREE.Group();
  group.name = "door-title";
  group.position.y = PORTAL_SIGN_HEIGHT;
  const target = new THREE.Object3D();
  target.name = "door-title-target";
  target.raycast = (raycaster, met) => {
    if (!raycaster.camera) return;
    titleProbe ??= new THREE.Sprite();
    titleProbe.matrixWorld.copy(target.matrixWorld);
    titleMet.length = 0;
    titleProbe.raycast(raycaster, titleMet);
    for (const m of titleMet) met.push({ ...m, object: target });
  };
  group.add(target);
  let lit: THREE.Sprite | null = null;
  let shown = 0;
  const put = () => {
    if (!lit) return;
    lit.material.map?.dispose();
    lit.material.dispose();
    lit.removeFromParent();
    lit = null;
  };
  const make = () => {
    const { edge, line, scale } = DOOR_TITLE;
    const w = target.scale.x + 2 * edge;
    const h = target.scale.y + 2 * edge + line;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const g = canvas.getContext("2d")!;
    const accent = `#${color.getHexString()}`;
    g.beginPath();
    g.roundRect(4, 4, canvas.width - 8, canvas.height - 8, 44);
    // Dark first, so that its words read over a bright place, then a breath of the accent.
    g.fillStyle = "rgba(10,12,18,0.82)";
    g.fill();
    g.globalAlpha = 0.16;
    g.fillStyle = accent;
    g.fill();
    g.globalAlpha = 1;
    g.lineWidth = 8;
    g.strokeStyle = accent;
    g.stroke();
    g.font = "600 44px system-ui, sans-serif";
    g.fillStyle = textColor;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(DOOR_ABOUT, canvas.width / 2, (edge * 0.6 + line / 2) * scale, canvas.width - 80);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    lit = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 }));
    lit.name = "door-title-lit";
    lit.raycast = () => {};
    lit.scale.set(w, h, 1);
    // Its lower edge `edge` under the sign's: hung from there, and just behind the sign from the front of the door.
    lit.center.set(0.5, (target.scale.y / 2 + edge) / h);
    lit.position.z = -0.03;
    group.add(lit);
  };
  return {
    group,
    target,
    fit(w, h) {
      if (target.scale.x === w && target.scale.y === h) return;
      target.scale.set(w, h, 1);
      // Drawn for the size it had: again, for this one, when it is next lit.
      put();
    },
    light(to, dt) {
      if (to > 0 && !lit) make();
      if (!lit) return;
      shown += (to - shown) * Math.min(1, dt * 14);
      if (to === 0 && shown < 0.02) {
        shown = 0;
        return put();
      }
      lit.material.opacity = shown;
    },
    dispose: put,
  };
}
