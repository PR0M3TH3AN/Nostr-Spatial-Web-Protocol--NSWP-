/**
 * Which button does what, by the hand that holds it, in a headset (docs/backlog/hands-everywhere-and-hand-swap.md,
 * part 3; the owner, 2026-12-09: "The dart guns reload also seems missing from the buttons"). While a thing that does
 * something is held, its presses are its holding hand's: the trigger is the first ("Fire"), and B, or Y on the left,
 * the second ("Reload"; the owner's choice of 2026-12-01). The held hand closes round the thing and its controller
 * isn't drawn, so nothing in view said so.
 *
 * A small tag just above the holding hand says it, in the menu's look:
 *
 *     Trigger  Fire
 *     B        Reload
 *
 * Shown for a few seconds each time such a thing is taken up (or goes to the other hand), and again whenever the
 * thumb rests on that hand's B or Y (the controller feels a touch before a press), for a moment after it leaves.
 * Otherwise it is away: nothing stays in view. It turns to face the visitor, and moves with the hand.
 *
 *   const tag = createHeldTag();
 *   scene.add(tag.group);
 *   // each frame: tag.update(dt, { grip, side, does, touching, camera, accent })
 */
import * as THREE from "three";

export const HELD_TAG = {
  /** How long it shows when a thing is taken up, or changes hands, in seconds. */
  firstS: 5,
  /** How long it stays once the thumb has left B or Y, in seconds. */
  afterTouchS: 1.2,
  /** How long it takes to come and go, in seconds. */
  fadeS: 0.2,
  /** How wide it is, in metres. */
  width: 0.1,
  /** How far above the holding hand's grip, in metres. */
  above: 0.11,
} as const;

/** What the thing in hand does on each press (`play.does`). */
export interface HeldDoes {
  use?: string | null;
  second?: string | null;
}

/** The tag's lines, by the hand that holds it: [the control, what it does]. None where the thing does nothing. */
export function heldTagLines(does: HeldDoes | null, side: "left" | "right"): [string, string][] {
  if (!does) return [];
  const lines: [string, string][] = [];
  if (does.use) lines.push(["Trigger", does.use]);
  if (does.second) lines.push([side === "left" ? "Y" : "B", does.second]);
  return lines;
}

/** Where the tag stands: what it last said, how long it has left, and how far it has come in. */
export interface HeldTagState {
  key: string;
  left: number;
  k: number;
}
export const HELD_TAG_START: HeldTagState = { key: "", left: 0, k: 0 };

/**
 * One frame of it: `key` names what is held and in which hand ("" for nothing that does something), `touching` whether
 * the holding hand's thumb is on its B or Y. Shown on a new key for `firstS`, and while touching and `afterTouchS`
 * after; faded in and out over `fadeS`.
 */
export function stepHeldTag(s: HeldTagState, o: { dt: number; key: string; touching: boolean }): HeldTagState {
  const dt = Math.max(0, Number.isFinite(o.dt) ? o.dt : 0);
  if (!o.key) return { key: "", left: 0, k: Math.max(0, s.k - dt / HELD_TAG.fadeS) };
  let left = o.key !== s.key ? HELD_TAG.firstS : Math.max(0, s.left - dt);
  if (o.touching) left = Math.max(left, HELD_TAG.afterTouchS);
  const want = left > 0 ? 1 : 0;
  // A thing changing hands moves the tag at once: it comes in from nothing at its new place.
  const from = o.key !== s.key ? 0 : s.k;
  const k = want ? Math.min(1, from + dt / HELD_TAG.fadeS) : Math.max(0, from - dt / HELD_TAG.fadeS);
  return { key: o.key, left, k };
}

export interface HeldTag {
  /** Add this to the scene. */
  readonly group: THREE.Group;
  /**
   * Each frame, in a headset: the holding hand's grip and side, what the thing does, whether the thumb is on B or Y,
   * the camera it faces, and the accent. `grip` null (nothing held, or not presenting) puts it away.
   */
  update(dt: number, o: { grip: THREE.Object3D | null; side: "left" | "right" | null; does: HeldDoes | null; touching: boolean; camera: THREE.Camera; accent?: string }): void;
  /** Puts it over the hand again, as that is now: right before a picture, when whatever carries the hand has moved on. */
  place(): void;
  /** What it shows now, for tests: its lines, the hand, and how far it has come in (0 away, 1 shown). */
  readonly shown: { lines: [string, string][]; side: "left" | "right" | null; k: number };
  dispose(): void;
}

const PX = 512;
const LINE = 92;
const PAD = 26;

/** The tag above the holding hand, in a headset. */
export function createHeldTag(): HeldTag {
  const group = new THREE.Group();
  group.name = "nswp-held-tag";
  group.visible = false;
  const canvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
  const texture = canvas ? new THREE.CanvasTexture(canvas) : null;
  if (texture) texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false, opacity: 0 });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  // Over what the hand holds, as the menu is over the world.
  plane.renderOrder = 10;
  group.add(plane);
  let state = HELD_TAG_START;
  let lines: [string, string][] = [];
  let side: "left" | "right" | null = null;
  let drawn = "";
  const at = new THREE.Vector3();
  const eye = new THREE.Vector3();
  let over: { grip: THREE.Object3D; camera: THREE.Camera } | null = null;
  // Just above the hand, turned to face the eye.
  const place = (): void => {
    if (!group.visible || !over) return;
    over.grip.getWorldPosition(at);
    at.y += HELD_TAG.above;
    if (group.parent) group.parent.worldToLocal(group.position.copy(at));
    else group.position.copy(at);
    over.camera.getWorldPosition(eye);
    group.lookAt(eye);
    group.updateMatrixWorld();
  };

  const draw = (accent: string) => {
    const sig = JSON.stringify([lines, accent]);
    if (!canvas || !texture || sig === drawn) return;
    drawn = sig;
    const h = PAD * 2 + LINE * lines.length;
    canvas.width = PX;
    canvas.height = h;
    const g = canvas.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, PX, h);
    // The menu's glass, rounded.
    g.fillStyle = "rgba(10, 16, 24, 0.86)";
    g.beginPath();
    g.roundRect(0, 0, PX, h, 30);
    g.fill();
    g.strokeStyle = accent;
    g.lineWidth = 4;
    g.stroke();
    g.textBaseline = "middle";
    lines.forEach(([control, what], i) => {
      const y = PAD + LINE * i + LINE / 2;
      // The control, as a key in the accent; what it does beside it.
      g.font = "600 44px system-ui, sans-serif";
      const w = Math.max(70, g.measureText(control).width + 34);
      g.fillStyle = accent;
      g.beginPath();
      g.roundRect(PAD, y - 34, w, 68, 18);
      g.fill();
      g.fillStyle = "#0a1018";
      g.fillText(control, PAD + 17, y + 2);
      g.font = "500 48px system-ui, sans-serif";
      g.fillStyle = "#eef5fb";
      g.fillText(what, PAD + w + 24, y + 2);
    });
    texture.needsUpdate = true;
    plane.scale.set(HELD_TAG.width, (HELD_TAG.width * h) / PX, 1);
  };

  return {
    group,
    update(dt, o) {
      const now = o.grip && o.side ? heldTagLines(o.does, o.side) : [];
      const key = now.length ? `${o.side}|${JSON.stringify(now)}` : "";
      state = stepHeldTag(state, { dt, key, touching: !!o.touching && now.length > 0 });
      if (now.length) {
        lines = now;
        side = o.side;
      }
      material.opacity = state.k;
      group.visible = state.k > 0.001 && !!o.grip;
      if (!group.visible || !o.grip) return;
      draw(o.accent ?? "#ffb65c");
      over = { grip: o.grip, camera: o.camera };
      place();
    },
    place,
    get shown() {
      return { lines: state.k > 0 ? lines : [], side: state.k > 0 ? side : null, k: Math.round(state.k * 1000) / 1000 };
    },
    dispose() {
      over = null;
      group.removeFromParent();
      plane.geometry.dispose();
      material.dispose();
      texture?.dispose();
    },
  };
}
