/**
 * What shows that a hand in a headset points at something it can press: a short line from the hand, fading to nothing,
 * and a small dot on the thing itself. There while a press would do something now, or while an open menu is near and
 * they show the way to it (menu-aim.ts), gone otherwise (the owner,
 * 2026-12-21: "they should be there when the user needs them and gone when they are not needed or might get in the
 * way"). Never a line that runs to the thing, a ring, or anything on the floor.
 *
 * `pointsTo` is the rule, in plain facts, so every page asks the same thing. `createPressPointer` draws it: two small
 * shapes, no light, nothing drawn while there is nothing to press.
 *
 *   const pointer = createPressPointer(scene);
 *   // each frame, in XR, after aiming with the lead hand:
 *   pointer.update(dt, camera, hit && pointsTo(facts) ? { from: raycaster.ray.origin, hit, down } : null);
 */
import * as THREE from "three";
import type { PressDoes } from "@nswp/core";

/** How it looks and how long it takes. First guesses at the Quest's own: here together, to be changed after a headset has shown them. */
export const PRESS_POINTER = {
  /** The line, in metres: it begins this far in front of where the hand's ray does, its tip, and has faded out by `ends`. */
  begins: 0,
  ends: 0.28,
  /** Its width at the hand and where it fades out, in metres. */
  width: [0.005, 0.0015],
  lineAlpha: 0.85,
  /** The dot on a thing to press, in degrees across as the eye sees it at any distance, and its size while the trigger is down. */
  dot: 0.9,
  pressed: 0.65,
  /** It is a see-through disc, so that a word under it can be read, with a small bright middle: how much of it the middle is, and how solid the rest. */
  middle: 0.34,
  veil: 0.26,
  /** On an empty place of a menu, and on the edge of one near by, a plain filled dot: its degrees across, and how clear. */
  quiet: { dot: 0.6, clear: 0.75 },
  /** The way to a menu near by: how clear the line is, of what it is on one. */
  near: 0.4,
  /** Nearer than this, in metres, a finger is at the thing: the dot alone. */
  touching: 0.12,
  /** Seconds to come and go, and to wait after leaving, so an edge doesn't flicker. */
  fade: 0.1,
  hold: 0.1,
  /** Metres a second: faster than this over the ground, nothing in the world shows. */
  moving: 0.6,
} as const;

/** Where a ray met something, and the way that surface faces, in the scene's own space. */
export interface RayHit {
  point: THREE.Vector3;
  facing: THREE.Vector3;
}

const hits = new WeakMap<THREE.Raycaster, RayHit>();
const turn = new THREE.Matrix3();
/** Kept by whatever picks with a ray, as it finds its thing: where it was met. `lastHit` gives the last one back: read it straight after the pick. */
export function noteHit(raycaster: THREE.Raycaster, hit: THREE.Intersection): void {
  let kept = hits.get(raycaster);
  if (!kept) hits.set(raycaster, (kept = { point: new THREE.Vector3(), facing: new THREE.Vector3() }));
  kept.point.copy(hit.point);
  const toward = raycaster.ray.direction;
  if (hit.face) kept.facing.copy(hit.face.normal).applyMatrix3(turn.getNormalMatrix(hit.object.matrixWorld)).normalize();
  if (!hit.face || !(kept.facing.lengthSq() > 0.5)) kept.facing.copy(toward).negate();
  // The side the ray came from: a sheet seen from behind has its dot on that side.
  if (kept.facing.dot(toward) > 0) kept.facing.negate();
}
export const lastHit = (raycaster: THREE.Raycaster): RayHit | null => hits.get(raycaster) ?? null;

/** What a page knows of the hand that leads, as it aims. */
export interface PointingFacts {
  /** What a press of its trigger would do now (`pressOf`). */
  press: PressDoes;
  /** The menu, the keyboard or a card is up: only those are pointed at. */
  menuOpen: boolean;
  /** How fast they are moving over the ground, in metres a second. */
  speed: number;
  /** The world says no for now: a fight, hands on the controls. Its menus still show. */
  quiet?: boolean;
}

/** Whether the line and dot show: on what a press would act on now, and never where they would be in the way. */
export function pointsTo(f: PointingFacts): boolean {
  if (f.press.does === "panel") return true;
  if (f.menuOpen || f.quiet || f.speed > PRESS_POINTER.moving) return false;
  // A press on a thing out of reach takes them to it first: not something to press from here.
  if (f.press.does === "mean") return !f.press.walk;
  return f.press.does === "person" || f.press.does === "door" || f.press.does === "title" || f.press.does === "gate";
}

/** What the line and dot are to show (menu-aim.ts gives it whole; a page with no menus of the kit's, just the first three). */
export interface PointedAt {
  from: THREE.Vector3;
  hit: RayHit;
  down: boolean;
  /** On a button (the usual), on an empty place, or on the edge of a menu the hand points beside: small and quiet, the last with a faint line. */
  says?: "button" | "empty" | "near";
  /** How much of it there is, 0 to 1: it fades in as a hand comes near. */
  clear?: number;
  /** The way the line lies, where that isn't to the dot. */
  along?: THREE.Vector3;
}

export interface PressPointer {
  readonly group: THREE.Group;
  /** Each frame: where the hand is and what its ray met, or null for nothing to press. */
  update(dt: number, camera: THREE.Camera, on: PointedAt | null): void;
  /** At once, with no fade: the headset is off, or a crossing has begun. */
  hide(): void;
  dispose(): void;
}

/** One shape with its own clearness at each corner, so it is soft at the edges with no picture and no shader of its own. */
function soft(at: number[], shade: number[], index: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(shade, 4));
  g.setIndex(index);
  return g;
}

/** The line, lying along z from the hand: brightest at the tip, rounded there, nothing at its end. */
function lineShape(): THREE.BufferGeometry {
  const { begins, ends, width } = PRESS_POINTER;
  const steps = 10;
  const at: number[] = [];
  const shade: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    const half = ((width[0] + (width[1] - width[0]) * k) / 2) * (i === 0 ? 0.3 : 1);
    const clear = (1 - k) ** 1.4;
    for (const [x, a] of [[-half, 0], [0, clear], [half, 0]] as const) {
      at.push(x, 0, begins + (ends - begins) * k);
      shade.push(1, 1, 1, a);
    }
    if (i < steps) for (const j of [i * 3, i * 3 + 1]) index.push(j, j + 1, j + 3, j + 1, j + 4, j + 3);
  }
  return soft(at, shade, index);
}

/** How far out from the middle, how light, how solid. */
type DotStep = readonly [number, number, number];
/** The quiet dot: white and filled, with a thin dark edge, soft on its outer side, so it is seen on a bright thing too. */
const quietDot = (): DotStep[] => [[0.46, 1, 1], [0.5, 1, 1], [0.52, 0, 0.8], [0.58, 0, 0.7], [0.68, 0, 0]];
/**
 * The dot on a thing to press: the same, small, in the middle of a see-through white disc that only fades outward. The
 * disc has no edge of its own: a ring is the grab mark's alone (docs/backlog/what-you-can-touch.md).
 */
const buttonDot = (): DotStep[] => {
  const [m, v] = [PRESS_POINTER.middle / 2, PRESS_POINTER.veil];
  return [[m * 0.92, 1, 1], [m, 1, 1], [m * 1.06, 0, 0.7], [m * 1.3, 0, 0.45], [m * 1.5, 1, v], [0.4, 1, v * 0.85], [0.5, 1, v * 0.4], [0.58, 1, 0]];
};

/** A dot, one across, by its steps outward. */
function dotShape(rings: readonly DotStep[]): THREE.BufferGeometry {
  const around = 28;
  const at = [0, 0, 0];
  const shade = [1, 1, 1, 1];
  const index: number[] = [];
  rings.forEach(([out, light, solid], r) => {
    for (let i = 0; i < around; i++) {
      const a = (i / around) * Math.PI * 2;
      at.push(Math.cos(a) * out, Math.sin(a) * out, 0);
      shade.push(light, light, light, solid);
      const [me, next] = [1 + r * around + i, 1 + r * around + ((i + 1) % around)];
      if (r === 0) index.push(0, me, next);
      else index.push(me - around, me, next, me - around, next, next - around);
    }
  });
  return soft(at, shade, index);
}

export function createPressPointer(parent: THREE.Object3D): PressPointer {
  const material = () => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, side: THREE.DoubleSide, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
  const group = new THREE.Group();
  group.name = "nswp-press-pointer";
  const line = new THREE.Mesh(lineShape(), material());
  const [onButton, onNothing] = [dotShape(buttonDot()), dotShape(quietDot())];
  const dot = new THREE.Mesh(onButton, material());
  line.name = "nswp-press-line";
  dot.name = "nswp-press-dot";
  for (const m of [line, dot]) {
    m.frustumCulled = false;
    m.renderOrder = 40;
    m.raycast = () => {}; // never in the way of a ray itself
    group.add(m);
  }
  group.visible = false;
  parent.add(group);
  let shown = 0;
  let left = Infinity;
  /** The dot's, in degrees. */
  let size: number = PRESS_POINTER.dot;
  let withLine = 1;
  let lineClear = 1;
  let dotClear = 1;
  const eye = new THREE.Vector3();
  const from = new THREE.Vector3();
  const point = new THREE.Vector3();
  const facing = new THREE.Vector3();
  const way = new THREE.Vector3();
  const [x, y, z] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const basis = new THREE.Matrix4();
  const front = new THREE.Vector3(0, 0, 1);
  return {
    group,
    update(dt, camera, on) {
      const step = PRESS_POINTER.fade > 0 ? dt / PRESS_POINTER.fade : 1;
      if (on) {
        left = 0;
        from.copy(on.from);
        point.copy(on.hit.point);
        facing.copy(on.hit.facing);
        const quiet = on.says === "empty" || on.says === "near";
        // Out of sight, it comes up as it is to be: only a change while it is seen is eased.
        const ease = shown > 0 ? Math.min(1, step) : 1;
        dot.geometry = quiet ? onNothing : onButton;
        size += ((on.down ? PRESS_POINTER.pressed : 1) * (quiet ? PRESS_POINTER.quiet.dot : PRESS_POINTER.dot) - size) * ease;
        dotClear += ((quiet ? PRESS_POINTER.quiet.clear : 1) * (on.clear ?? 1) - dotClear) * ease;
        lineClear += ((on.says === "near" ? PRESS_POINTER.near : 1) * (on.clear ?? 1) - lineClear) * ease;
      } else left += dt;
      shown = Math.min(1, Math.max(0, shown + (left <= PRESS_POINTER.hold ? step : -step)));
      group.visible = shown > 0;
      if (!group.visible) return;
      camera.getWorldPosition(eye);
      const far = z.copy(point).sub(from).length();
      const wants = far > PRESS_POINTER.touching ? 1 : 0;
      withLine += (wants - withLine) * Math.min(1, step);
      if (far > 1e-4) {
        // Along the ray, and turned about it to face the eye: a ribbon seen flat on from anywhere.
        z.divideScalar(far);
        if (on?.along) way.copy(on.along).normalize();
        else if (on) way.set(0, 0, 0);
        if (way.lengthSq() > 0.5) z.copy(way);
        x.crossVectors(z, y.copy(eye).sub(from)).normalize();
        if (x.lengthSq() < 0.5) x.set(1, 0, 0);
        y.crossVectors(z, x);
        line.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z));
        line.position.copy(from);
        // Never past the thing: near one, the whole line is shorter.
        line.scale.set(1, 1, Math.min(1, (far * 0.8) / PRESS_POINTER.ends));
      }
      line.material.opacity = PRESS_POINTER.lineAlpha * shown * withLine * lineClear;
      line.visible = line.material.opacity > 0.01;
      dot.material.opacity = shown * dotClear;
      dot.quaternion.setFromUnitVectors(front, facing);
      dot.position.copy(point).addScaledVector(facing, 0.002);
      dot.scale.setScalar(2 * eye.distanceTo(point) * Math.tan(THREE.MathUtils.degToRad(size / 2)));
    },
    hide() {
      shown = 0;
      left = Infinity;
      group.visible = false;
    },
    dispose() {
      group.removeFromParent();
      for (const g of [line.geometry, onButton, onNothing]) g.dispose();
      for (const m of [line, dot]) m.material.dispose();
    },
  };
}
