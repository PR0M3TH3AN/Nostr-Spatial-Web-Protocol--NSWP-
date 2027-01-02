/**
 * Hands in a headset: controllers of any make, and tracked hands.
 *
 * This is the part of the kit that touches WebXR. It reads whatever the
 * visitor is holding through the standard layout (`actions.ts`), and does the
 * things every world would otherwise write again: turning and moving with a
 * stick, in the comfortable way unless the visitor asks otherwise; picking
 * things up with the grip; a buzz in the hand when something happens; a menu
 * button; and something to see where the hands are.
 *
 * It adds to pointing and selecting, and never replaces it. A visitor with
 * one button, a pinch, or their gaze can still do everything a world owes
 * them (protocol/09-what-a-world-owes.md). A world keeps its own `select`
 * handling; this needs only to be told how to step.
 *
 * Nothing here is downloaded. The controller a visitor sees is drawn by this
 * file, in the kit's own style, so it is the same for every make and no
 * request tells anyone which headset they own.
 *
 *   const input = createXrInput({ renderer, scene, rig, camera, canStand, controls,
 *     stepFrom: (i) => stepWhere(controllers[i]) });
 *   // each frame:  input.update(dt)
 *   // on select:   if (input.claimed(i)) return;   // that pinch picked something up
 *   input.grabbable(mesh);
 */
import { handsOff, heardPad } from "./hands-off.js";
import { equipmentOf, inputOf, routerOf, tellHolds, type HandInput } from "./hand-holds.js";
import { pinchTaken } from "./pinch-taken.js";
import * as THREE from "three";
import { FADE_S, Locomotion, NO_PAD, readPad, type Comfort, type Handedness, type HeldPad, type PadLike, type PadState, isIntense } from "./actions.js";
import { createAlloy, type Alloy } from "./alloy.js";
import { createHeldClear } from "./held-clear.js";
import { fetchHeldHands, HAND_WAIT_MS, heldHand, wantsHeldHands, type HeldModel } from "./held-hands.js";
import { headsetComing } from "./arrive.js";
import { headsetBrowser } from "./headset-browser.js";
import { onceQuiet } from "./late.js";
import { MeshBuilder } from "./mesh.js";
import { turnVisitor } from "./turn.js";
import { keepComfort, MOVE_NOTE, MOVE_QUESTION } from "./comfort-controls.js";
import { HAND_SAMPLES_KEPT, handThrow, THROW_WINDOW, type HandSample, type HandThrow } from "./throw.js";
import { isBlocking, STRIKE_AGAIN, strikeOf, type Strike } from "./swing.js";
import { createFrameGuard } from "./frame-guard.js";
import { createGrabMark, GRAB_MARK, ownBox, placeToHold, type GrabMark } from "./grab-mark.js";

export { MOVE_NOTE, MOVE_QUESTION };
import type { Controls } from "./ui/model.js";
import { hypot } from "@nswp/core";

export interface GrabOptions {
  /** How close a hand must be, in metres from the thing's surface. Default 0.1. */
  reach?: number;
  /** May it be picked up by pointing at it from a distance and squeezing? It comes to the hand. Default true. */
  far?: boolean;
  /** Taken from a distance, does it come to the hand? False keeps it at arm's length and moves it from there: right for something large. Default true. */
  pull?: boolean;
  /** How far from the visitor's eyes, in metres, it may still be taken by pointing. Left out: six metres from the hand. */
  farReach?: number;
  /**
   * Where it is held, in the thing's own space: the ring that shows it can be taken sits on the nearest of them to the
   * hand (grab-mark.ts). Left out, round the middle of a small thing, or on the side of a large one toward the hand.
   */
  grips?: readonly THREE.Vector3Like[];
  /**
   * May this hand take it now? `true`, or why not, in a few plain words ("Someone else has it."), or "" to say nothing.
   * A no shows no ring, and a squeeze there takes nothing and says the reason. Asked each frame a hand is near: keep it
   * cheap, and change nothing in it.
   */
  may?: (slot: number) => true | string;
  /**
   * False: the kit never moves it or puts it in the hand, for something the world moves itself (a physics body). Told
   * instead, each frame it is held, where it would be (`onCarry`). `release` doesn't matter then: `onRelease` says how
   * it was let go, and the rest is the world's. Default true.
   */
  attach?: boolean;
  /** Each frame it is held. The same objects every frame: copy what you keep. */
  onCarry?: (slot: number, to: Carried) => void;
  /** False: no ring. For a game that hides what can be taken. Default true. */
  mark?: boolean;
  /**
   * When let go: stay where it is put, go back to where it was, or fly as thrown: with the hand's own speed and way
   * over its last tenth of a second, turning as the wrist turned, and falling, until it comes to rest on the floor
   * (throw.ts; no help at all). Default "stay".
   */
  release?: "stay" | "return" | "throw";
  onGrab?: (slot: number) => void;
  /** A fitted glove already draws this controller hand. Never replaces optical tracking. */
  presentsGrip?: (hand: Handedness) => boolean;
  /** Let go, and how it was thrown (`handThrow`): nought from a still hand, or where the world let go (`letGo`). A world's own game may fly it itself. */
  onRelease?: (slot: number, thrown: HandThrow) => void;
  /**
   * While held, its swing meeting a shape of the world is a strike (swing.ts): told what it met, where, and how hard
   * (its speed there), at least `STRIKE_LEAST` and one strike on one thing per `STRIKE_AGAIN`. No help. Default false.
   */
  strikes?: boolean;
  onStrike?: (slot: number, met: THREE.Object3D, strike: Strike) => void;
  /** While held, being held across the front of the body is a block (`isBlocking`): told as it begins and ends. */
  blocks?: boolean;
  onBlock?: (slot: number, on: boolean) => void;
}

/** Where a held thing would be if it were in the hand, in the scene. */
export interface Carried {
  /** Its middle: the middle of the box round it as it was taken. */
  middle: THREE.Vector3;
  /** Its own position, and how it is turned. */
  at: THREE.Vector3;
  turn: THREE.Quaternion;
}

export interface XrInputOptions {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  /** The object that moves the visitor around; the camera is inside it. */
  rig: THREE.Object3D;
  camera: THREE.Camera;
  /**
   * The visitor arrived from a headset moving the intense way (their own client says so): they move that way
   * here too. A preference, and theirs to change.
   */
  arrivedIntense?: boolean;
  /** May the visitor's head be at (x, z)? Walking stops where this says no. Left out, anywhere. */
  canStand?: (x: number, z: number) => boolean;
  /**
   * Whether a thing thrown may fly on through (x, z) at height y: left out, where a visitor could stand. A page with
   * solid things (solids.ts) says they are passed over above their height, as a ball goes over a bench.
   */
  canFlyThrough?: (x: number, z: number, y: number) => boolean;
  /**
   * Step to where the controller in this slot points, exactly as a `select` on
   * the floor would. Called when a stick pushed forward is let go. Left out,
   * a stick doesn't step, and pointing and selecting still does.
   */
  stepFrom?: (slot: number) => void;
  /**
   * The pace of stepping (stroll.ts), shared with the world's own steps: a step backwards with the stick is
   * taken only when it allows, so stepping back is no faster than any other way of going.
   */
  pace?: { take(metres: number): boolean };
  /**
   * No longer called: every face button is the world's, and the menu is on the arm (console.ts; the owner,
   * 2026-12-09). Kept so a page that still gives it builds; B or Y on a free hand is `onUpper`.
   * @deprecated
   */
  onMenu?: () => void;
  /** B or Y went down on a hand that holds nothing with a second press: the world's to use, by that hand's slot. */
  onUpper?: (slot: number) => void;
  /**
   * The slot of the hand that holds an item now (`presence.holdingHand`), or -1: its B or Y is the item's second
   * press (`onSecond`), and the menu is on the free hand's (the owner, 2026-12-01). Left out, nothing is held.
   */
  holding?: () => number;
  /** B or Y went down on the hand that holds an item: its second press (Reload). */
  onSecond?: (slot: number) => void;
  /** Whether the console is open: then B or Y reloads nothing. */
  menuOpen?: () => boolean;
  /**
   * No longer called: B or Y held summoned the console, which is now on the arm, turned palm up, where no world can
   * take it (console.ts). Kept so a page that still gives it builds.
   * @deprecated
   */
  onSummon?: () => void;
  /** The jump button (A or X) went down. Give it the world's jump: `() => jump.jump()` (jump.ts). */
  onJump?: () => void;
  /** The light on the controllers and hands. */
  accent?: THREE.ColorRepresentation;
  /** Give the visitor their choices under "Moving" in the controls. */
  controls?: Controls;
  /** Draw controllers and hands. Default true. A world with hands of its own turns this off. */
  models?: boolean;
  /**
   * Where this world serves the kit's held hands (packages/sdk/assets/hands/, copied beside the page as the kit's
   * sounds are), for example "/hands/kit/". Given, a Quest's controllers are drawn as the kit's see-through hand
   * holding a see-through controller, moved by the trigger, grip and thumb (held-hands.ts). Left out, or where they
   * can't be had, the kit's own drawing is kept, as for any other controller.
   */
  handsAt?: string;
  /** Keep the hand readable over transparent scenery while using an editor. */
  solidHands?: () => boolean;
  /**
   * Whether the sticks are the menu's just now: while a ray rests on the headset's menu, a stick scrolls it and
   * doesn't also walk or turn the visitor (`XrConsole.scrolling`). Left out, never.
   */
  sticksTaken?: () => boolean;
  /**
   * Whether nothing should show for this hand now of what it could take: it holds something of the world's, a panel is
   * up, a round is on. What a squeeze does is as ever.
   */
  quiet?: (slot: number) => boolean;
  /** A world can reserve horizontal movement on the left stick for tool size. */
  leftXForTool?: () => boolean;
}

export interface XrInputInfo {
  comfort: Comfort;
  /** What is in each of the two slots. */
  slots: { hand: Handedness; kind: "controller" | "hand" | "none"; pad: PadState }[];
  /** Slots choosing where to step: a stick is held forward. */
  aiming: number[];
  /** What each slot holds, by the name given to `grabbable`, or null. */
  holding: (string | null)[];
  /** The thing whose ring each slot shows, by its name, and whether a squeeze takes it now, or null. */
  marks: ({ thing: string; closed: boolean } | null)[];
  /** How much of the view's edge is darkened, 0 to 1. */
  narrow: number;
  /** How dark the whole view is just now, 0 to 1: above 0 only while the kit fades a jump. */
  dark: number;
  /** How dark the view was as each of the last few jumps was made: 1 for a faded one, 0 for a cut. For tests. */
  jumped: number[];
  /** Buzzes sent so far, for tests: nothing else can see one. */
  pulses: number;
}

export interface XrInput {
  readonly comfort: Comfort;
  /** Whether the visitor moves the intense way in a headset: walking and turning smoothly. */
  readonly intense: boolean;
  /** Change how the visitor moves. `keep` remembers it as their choice, for this site. */
  setComfort(patch: Partial<Comfort>, keep?: boolean): void;
  /** Call once per frame with the seconds since the last one. */
  update(dt: number): void;
  /**
   * Make a jump: `fn` moves the visitor at once (a step, a respawn, a teleporter). In a headset, for someone whose
   * `fade` setting is on (casual's default), the view fades to black, `fn` runs while it is dark, and the view comes
   * back: nothing is seen to move. Otherwise `fn` runs now, an instant cut, as intense keeps.
   */
  jump(fn: () => void): void;
  /** Make something a visitor can pick up. Returns a function that takes that back, for a thing that goes away: held just then, the
   * hand is free at once (`onRelease`, no throw), and the kit moves the thing no more. Twice is no error. */
  grabbable(object: THREE.Object3D, opts?: GrabOptions): () => void;
  /**
   * Let go of this thing, whichever hand has it, because the world says so. Never a throw, however the hand moves: it drops
   * (`release: "throw"`), goes back (`"return"`) or stays, and `onRelease` gets a throw of nought. True where a hand had it.
   */
  letGo(object: THREE.Object3D): boolean;
  /** Whether this hand is by something it could take, and shows its ring: the pointer's line and dot are not that hand's then. */
  marking(slot: number): boolean;
  /** True while a pinch in this slot is holding something: its `select` picked that up, and is not a press. */
  claimed(slot: number): boolean;
  /** A short buzz in the hand, where the controller can. Strength 0 to 1, length in milliseconds. */
  pulse(slot: number, strength?: number, ms?: number): void;
  /** The last thing let go, and how it was thrown: for a trial, and a world that wants to know. Null before any. */
  readonly lastThrow: { slot: number; thrown: HandThrow } | null;
  /** The last strike, by which hand, on what (its name) and how hard: for a trial. Null before any. */
  readonly lastStrike: { slot: number; met: string; strike: Strike } | null;
  /** The hands holding something across the front of the body now (`blocks`), by slot. */
  readonly blocking: number[];
  info(): XrInputInfo;
  dispose(): void;
}

/** What is drawn of the visitor's own hands is never in the way of what they point at. */
const unpointable = (root: THREE.Object3D): void => root.traverse((o) => void ((o as THREE.Mesh).raycast = () => {}));

/**
 * Where the visitor's own hands come in the order of drawing: after the menu a headset shows (`MENU_ORDER`,
 * console.ts), and so over it.
 */
export const HANDS_ORDER = 40;

/**
 * The visitor's own hands are drawn last, and over the menu, wherever they are held.
 *
 * The menu in a headset is drawn over the room with no regard to what is nearer, so that a wall can't hide it. Drawn
 * the usual way, a hand was painted first and the menu over it: a visitor reaching for a row lost sight of the hand
 * they were reaching with. The owner, 2026-11-24: "we need to make sure that the menu is not drawn above the hands
 * in VR", and then "ok lets draw the hands last".
 *
 * So everything under `root` is drawn in the last pass, after the menu. It is still hidden by what is really in
 * front of it in the room (a wall a hand is put through), since it keeps its place in depth; the menu keeps none.
 * Whatever is drawn of a hand goes through here: the kit's controller and joints today, and a better model or a
 * world's own when there is one.
 */
export function drawnLast(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.renderOrder = HANDS_ORDER;
    // Nor do they throw a shadow in the light of a lamp in one of them (held-light.ts).
    mesh.userData.nswpNoLampShadow = true;
    // Only what is drawn in the see-through pass can come after the menu, which is drawn in it. Nothing here is
    // see-through for being told so: each still covers what is behind it, and still keeps its place in depth.
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) if (m) m.transparent = true;
  });
}

type Source = { handedness?: string; gamepad?: PadLike | null; hand?: unknown; targetRayMode?: string; profiles?: readonly string[] };

/** A controller, drawn the same for every make: a handle, a lit nose, and a light that answers the trigger. */
function controllerModel(accent: THREE.Color): { group: THREE.Group; metal: Alloy; trigger: THREE.Mesh; squeeze: THREE.Mesh } {
  const b = new MeshBuilder().at();
  b.tone = new THREE.Color(0x1a222c);
  b.light = accent.clone();
  // The handle leans back and down from the palm, the way a hand holds one.
  const lean = new THREE.Matrix4().makeRotationX(THREE.MathUtils.degToRad(-52)).setPosition(0, -0.012, 0.022);
  b.place(lean);
  b.lathe([[0.0005, -0.07], [0.014, -0.068], [0.018, -0.02], [0.017, 0.03], [0.012, 0.046], [0.0005, 0.048]], [0, 0, 0], 6, (row) => (row === 1 ? { glow: 0.5 } : { shade: 0.9 + (row % 2) * 0.2 }));
  // The nose points where the ray goes.
  b.place(new THREE.Matrix4());
  b.box([0.03, 0.022, 0.07], [0, 0.004, -0.045], { bevel: 0.006, shade: 1.05 });
  b.box([0.018, 0.012, 0.004], [0, 0.004, -0.082], { glow: 1 });
  // A ring round it, as tracked controllers have, so it reads as one at a glance.
  b.place(new THREE.Matrix4().makeRotationX(THREE.MathUtils.degToRad(64)).setPosition(0, 0.012, -0.04));
  b.lathe([[0.046, -0.004], [0.052, 0], [0.046, 0.004], [0.041, 0]], [0, 0, 0], 12, (row) => (row === 1 ? { glow: 0.7 } : { shade: 0.85 }));
  const metal = createAlloy(accent, { gloss: 0.6 });
  const group = new THREE.Group();
  group.add(b.build(metal));
  const light = () => new THREE.MeshBasicMaterial({ color: accent.clone().multiplyScalar(0.2) });
  const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.02, 0.014), light());
  trigger.position.set(0, -0.016, -0.036);
  const squeeze = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.03, 0.012), light());
  squeeze.position.set(0, -0.034, 0.018);
  squeeze.rotation.x = THREE.MathUtils.degToRad(-52);
  group.add(trigger, squeeze);
  unpointable(group);
  drawnLast(group);
  return { group, metal, trigger, squeeze };
}

const VIGNETTE_VERT = `varying float vFar; void main(){ vFar = length(position.xy); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const VIGNETTE_FRAG = `uniform float uAmount; varying float vFar; void main(){ gl_FragColor = vec4(0.0, 0.0, 0.0, smoothstep(0.24, 0.42, vFar) * uAmount); }`;


export function createXrInput(opts: XrInputOptions): XrInput {
  const { renderer, rig, camera } = opts;
  const accent = new THREE.Color(opts.accent ?? 0xffb65c);
  // How they move in a headset: what they chose, kept and carried, and the rows that change it (comfort-controls.ts).
  const keeper = keepComfort({
    ...(opts.controls ? { controls: opts.controls } : {}),
    ...(opts.arrivedIntense ? { arrivedIntense: true } : {}),
    presenting: () => renderer.xr.isPresenting,
    onSessionStart: (fn) => {
      renderer.xr.addEventListener("sessionstart", fn);
      return () => renderer.xr.removeEventListener("sessionstart", fn);
    },
  });
  const setComfort = keeper.setComfort;
  const loco = new Locomotion();
  /** What to undo when this is put away. */
  const stops: (() => void)[] = [];
  stops.push(() => keeper.dispose());
  const listeners: [THREE.Object3D, string, (e: never) => void][] = [];
  const listen = (target: THREE.Object3D, type: string, fn: (e: never) => void) => {
    target.addEventListener(type as never, fn as never);
    listeners.push([target, type, fn]);
  };

  // ------------------------------------------------------------- the two slots
  // WebXR hands out up to two input sources. What each is arrives when it connects, and can change:
  // a visitor puts a controller down and their hand is tracked in its place.
  const slots = [0, 1].map((i) => {
    const ray = renderer.xr.getController(i);
    const grip = renderer.xr.getControllerGrip(i);
    const hand = renderer.xr.getHand(i);
    const slot = { ray, grip, hand, source: null as Source | null, model: null as ReturnType<typeof controllerModel> | null, held: null as HeldModel | null, plainAt: 0 };
    listen(ray, "connected", ((e: { data?: Source }) => {
      const source = e.data ?? null;
      slot.source = source;
      takeBack(i);
      slot.plainAt = 0;
      // A Quest's controller, where the world serves the kit's held hands: the artist's hand and controller on its grip.
      const side = source?.handedness;
      if (opts.handsAt && opts.models !== false && source?.gamepad && !source.hand && (side === "left" || side === "right") && wantsHeldHands(source.profiles)) {
        // The kit's own drawing isn't shown for the moment before it, only where that moment gets long.
        slot.plainAt = performance.now() + HAND_WAIT_MS;
        void heldHand(opts.handsAt, side, (root) => {
          unpointable(root);
          drawnLast(root);
        }).then((held) => {
          if (slot.source !== source) return;
          if (!held) return void (slot.plainAt = 0);
          held.group.parent?.remove(held.group);
          grip.add(held.group);
          slot.held = held;
        });
      }
    }) as never);
    listen(ray, "disconnected", (() => {
      if (slot.source) routerOf.get(rig)?.lost(slot.source as XRInputSource);
      slot.source = null;
      slot.held?.guideWeight?.(1);
      if (slot.held) slot.held.group.parent?.remove(slot.held.group);
      slot.held = null;
      // Gone a moment, as a headset's own keyboard comes up: what it held waits for it (`tendGone`).
      const h = held.get(i);
      if (h) h.gone = { side: h.side, s: 0 };
    }) as never);
    for (const o of [ray, grip, hand]) if (!o.parent) rig.add(o);
    if (opts.models !== false) {
      slot.model = controllerModel(accent);
      // Never beside the hand, in the very picture that shows it too: that is decided as the picture is drawn (warm.ts),
      // after `update` has run.
      let plain = false;
      Object.defineProperty(slot.model.group, "visible", { configurable: true, enumerable: true, get: () => plain && !slot.held?.group.visible, set: (on: boolean) => void (plain = on) });
      grip.add(slot.model.group);
    }
    return slot;
  });
  // Somebody known to wear a headset has the hands' files on the way before their controllers are told of: carried here in
  // one, at once; in a headset's own browser, once the place stands still.
  const handsAhead = opts.models === false ? undefined : opts.handsAt;
  if (handsAhead && headsetComing()) fetchHeldHands(handsAhead);
  else if (handsAhead && headsetBrowser()) stops.push(onceQuiet(() => fetchHeldHands(handsAhead), { frames: () => renderer.info.render.frame }));
  const kindOf = (s: (typeof slots)[number]): "controller" | "hand" | "none" => (!s.source ? "none" : s.source.hand ? "hand" : "controller");
  const handOf = (s: (typeof slots)[number]): Handedness => (s.source?.handedness === "left" || s.source?.handedness === "right" ? s.source.handedness : "none");

  // -------------------------------------------------------------------- hands
  // A tracked hand is drawn as its joints: a small solid at each, lit at the fingertips.
  const jointShape = new THREE.OctahedronGeometry(1, 1);
  const jointDark = new THREE.MeshBasicMaterial({ color: 0x27323f });
  const jointLit = new THREE.MeshBasicMaterial({ color: accent });
  const dressHand = (hand: THREE.Object3D) => {
    // three.js keeps the joints by name on the hand: a joint itself doesn't know its name.
    for (const [name, joint] of Object.entries((hand as unknown as { joints?: Record<string, THREE.Object3D> }).joints ?? {})) {
      if (joint.userData.nswpJoint) continue;
      joint.userData.nswpJoint = true;
      const tip = name.endsWith("-tip");
      const mesh = new THREE.Mesh(jointShape, tip ? jointLit : jointDark);
      const radius = (joint as unknown as { jointRadius?: number }).jointRadius;
      mesh.scale.setScalar(Math.min(0.02, Math.max(0.005, (radius ?? 0.008) * (tip ? 0.9 : 0.75))));
      unpointable(mesh);
      drawnLast(mesh);
      joint.add(mesh);
    }
  };

  // ---------------------------------------------------------------- the view
  // While sliding, the edge of the view goes dark. Seeing less move is what keeps most people well.
  const vignette = new THREE.Mesh(
    new THREE.RingGeometry(0.12, 3, 48, 4),
    new THREE.ShaderMaterial({ uniforms: { uAmount: { value: 0 } }, vertexShader: VIGNETTE_VERT, fragmentShader: VIGNETTE_FRAG, transparent: true, depthTest: false, depthWrite: false }),
  );
  vignette.position.z = -0.4;
  vignette.renderOrder = 999;
  vignette.frustumCulled = false;
  vignette.visible = false;
  unpointable(vignette);
  camera.add(vignette);
  let narrow = 0;

  // A jump the kit makes, for someone whose `fade` is on: the whole view goes dark, the jump is made while it is,
  // and the view comes back. About a tenth of a second each way: long enough that nothing is seen to move, short
  // enough not to feel like waiting (docs/plans/seated-mode.md, 3.4).
  const sheet = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 4),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthTest: false, depthWrite: false }),
  );
  sheet.position.z = -0.3;
  sheet.renderOrder = 1000;
  sheet.frustumCulled = false;
  sheet.visible = false;
  unpointable(sheet);
  camera.add(sheet);
  let dark = 0;
  let fading: "out" | "in" | null = null;
  const jumps: (() => void)[] = [];
  const jumped: number[] = [];
  const made = (fn: () => void): void => {
    jumped.push(Math.round(dark * 100) / 100);
    if (jumped.length > 8) jumped.shift();
    fn();
  };
  const jump = (fn: () => void): void => {
    if (!renderer.xr.isPresenting || !keeper.comfort.fade) return made(fn);
    jumps.push(fn);
    // Coming back in from one already: it goes dark again from where it is, and both are made in the dark.
    fading = "out";
  };
  const tendFade = (dt: number): void => {
    if (fading === "out") {
      dark = Math.min(1, dark + dt / FADE_S);
      if (dark >= 1) {
        // A jump asked for by one of these (a step that ends by taking a seat) is made in the same dark, not left
        // waiting for a jump that may never come.
        for (let n = 0; jumps.length && n < 4; n++) for (const fn of jumps.splice(0)) made(fn);
        fading = "in";
      }
    } else if (fading === "in") {
      dark = Math.max(0, dark - dt / FADE_S);
      if (dark <= 0) fading = null;
    }
    (sheet.material as THREE.MeshBasicMaterial).opacity = dark;
    sheet.visible = dark > 0;
  };

  // ------------------------------------------------------------------ buzzes
  let pulses = 0;
  const pulse = (slot: number, strength = 0.4, ms = 25) => {
    const pad = slots[slot]?.source?.gamepad as unknown as
      | { hapticActuators?: { pulse?(strength: number, ms: number): unknown }[]; vibrationActuator?: { playEffect?(type: string, o: object): unknown } }
      | null
      | undefined;
    if (!pad) return;
    try {
      const actuator = pad.hapticActuators?.[0];
      if (actuator?.pulse) void actuator.pulse(Math.min(1, Math.max(0, strength)), ms);
      else if (pad.vibrationActuator?.playEffect) void pad.vibrationActuator.playEffect("dual-rumble", { duration: ms, strongMagnitude: strength, weakMagnitude: strength });
      else return;
      pulses++;
    } catch {
      /* a controller that can't buzz is not a problem */
    }
  };

  // ------------------------------------------------------------------- moving
  const headAt = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const canStand = opts.canStand ?? (() => true);
  /** Walk in the direction the head faces, sliding along anything in the way instead of sticking to it. */
  const walk = (right: number, forward: number) => {
    camera.getWorldPosition(headAt);
    camera.getWorldDirection(ahead);
    ahead.y = 0;
    if (ahead.lengthSq() < 1e-6) return;
    ahead.normalize();
    const dx = ahead.x * forward - ahead.z * right;
    const dz = ahead.z * forward + ahead.x * right;
    if (canStand(headAt.x + dx, headAt.z + dz)) rig.position.set(rig.position.x + dx, rig.position.y, rig.position.z + dz);
    else if (canStand(headAt.x + dx, headAt.z)) rig.position.x += dx;
    else if (canStand(headAt.x, headAt.z + dz)) rig.position.z += dz;
  };

  // ------------------------------------------------------------------ holding
  interface Grabbable extends Required<Pick<GrabOptions, "reach" | "far" | "pull" | "release">> {
    object: THREE.Object3D;
    onGrab?: (slot: number) => void;
    presentsGrip?: GrabOptions["presentsGrip"];
    onRelease?: (slot: number, thrown: HandThrow) => void;
    strikes?: boolean;
    onStrike?: (slot: number, met: THREE.Object3D, strike: Strike) => void;
    blocks?: boolean;
    onBlock?: (slot: number, on: boolean) => void;
    farReach?: number;
    grips?: readonly THREE.Vector3Like[];
    may?: (slot: number) => true | string;
    attach: boolean;
    onCarry?: (slot: number, to: Carried) => void;
    mark: boolean;
    /** The box round it in its own space, and how far from that box's middle its corners are; looked at again now and then. */
    box: THREE.Box3;
    round: number;
    /** From its own place, in the scene: further than this, squared, and no hand is by it. The one sum made for what is far off. */
    past: number;
  }
  interface Held {
    thing: Grabbable;
    /** What is in the hand: the thing, or an unseen stand-in for one the world moves itself, with its middle from there. */
    body: THREE.Object3D;
    middle?: THREE.Vector3;
    by: "squeeze" | "pinch";
    home: { parent: THREE.Object3D | null; position: THREE.Vector3; quaternion: THREE.Quaternion };
    /** Coming to the hand from a distance: where it started, in the hand's own space, and how far along it is. */
    pull?: { from: THREE.Vector3; t: number };
    /** Which hand it is, and, once its controller went away, that hand and for how long the world has been in use without it. */
    side: Handedness;
    gone?: { side: Handedness; s: number };
  }
  const things = new Map<THREE.Object3D, Grabbable>();
  const held = new Map<number, Held>();
  const returning: { object: THREE.Object3D; from: THREE.Vector3; fromQ: THREE.Quaternion; to: THREE.Vector3; toQ: THREE.Quaternion; t: number }[] = [];
  // A throw is the hand's own: where each holding hand was, and how it was turned, over its last moments.
  let handClock = 0;
  const handSamples = new Map<number, HandSample[]>();
  let lastThrow: { slot: number; thrown: HandThrow } | null = null;
  /** Things thrown, in the air: their way and speed, their spin, and the floor they come to rest on. */
  // What a hand picked up is faint while it is before a card or a key (held-clear.ts).
  const heldClear = createHeldClear({ renderer, camera });
  const flying: { object: THREE.Object3D; velocity: THREE.Vector3; spin: THREE.Vector3; floor: number; t: number }[] = [];
  const spun = new THREE.Quaternion();
  const spinAxis = new THREE.Vector3();
  // A swing: where each held striker's middle was, and when; what each struck last, and when; who is blocking.
  const swingWas = new Map<number, { at: THREE.Vector3; t: number }>();
  const struckAt = new WeakMap<THREE.Object3D, number>();
  let lastStrike: { slot: number; met: string; strike: Strike } | null = null;
  const blockingNow = new Set<number>();
  const swingRay = new THREE.Raycaster();
  /**
   * The world's solid shapes, for a swing to meet: its meshes, not the visitor's own rig, nothing that says it isn't
   * solid, nothing unseen; never a sprite or a line (a label's sprite can't be tested without a camera). Gathered
   * again every 1.5 s, as things sent out gather theirs (play.ts).
   */
  let solids: THREE.Object3D[] = [];
  let solidsAt = -Infinity;
  const solidShapes = (): THREE.Object3D[] => {
    if (handClock - solidsAt < 1.5) return solids;
    solidsAt = handClock;
    const found: THREE.Object3D[] = [];
    const walk = (node: THREE.Object3D): void => {
      if (node === opts.rig || !node.visible || node.userData.nswpNoHit) return;
      if ((node as THREE.Mesh).isMesh && !(node as THREE.SkinnedMesh).isSkinnedMesh) found.push(node);
      for (const child of node.children) walk(child);
    };
    walk(opts.scene);
    solids = found;
    return solids;
  };
  /** Whether `o` is `inside` or within it. */
  const within = (o: THREE.Object3D | null, inside: THREE.Object3D): boolean => {
    for (let n = o; n; n = n.parent) if (n === inside) return true;
    return false;
  };
  /** Its length's way in the world: the longest side of its own box (its geometry's, where it is one mesh). */
  const lengthOf = (object: THREE.Object3D): THREE.Vector3 => {
    const mesh = object as THREE.Mesh;
    const size = new THREE.Vector3(1, 0, 0);
    if (mesh.isMesh && mesh.geometry) {
      mesh.geometry.boundingBox ?? mesh.geometry.computeBoundingBox();
      mesh.geometry.boundingBox?.getSize(size);
    }
    const axis = size.x >= size.y && size.x >= size.z ? new THREE.Vector3(1, 0, 0) : size.y >= size.z ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
    return axis.applyQuaternion(object.getWorldQuaternion(new THREE.Quaternion()));
  };
  const box = new THREE.Box3();
  const ball = new THREE.Sphere();
  const handAt = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  const turnOnly = new THREE.Matrix4();
  const HOLD_AT = new THREE.Vector3(0, 0, -0.06);
  /** How far away something can be taken from, in metres. */
  const FAR_REACH = 6;

  const isHeld = (object: THREE.Object3D): boolean => {
    if (routerOf.get(rig)?.held()?.model === object) return true;
    for (const h of held.values()) if (h.thing.object === object) return true;
    return false;
  };
  /** How far a hand at `from` is from a thing, as taking it counts: from the ball round it. Leaves that ball in `ball`. */
  const farFrom = (thing: Grabbable, from: THREE.Vector3): number => {
    box.setFromObject(thing.object).getBoundingSphere(ball);
    return ball.center.distanceTo(from) - ball.radius;
  };
  const handPlace = (s: (typeof slots)[number], into: THREE.Vector3) => (s.grip.visible ? s.grip : s.ray).getWorldPosition(into);
  /** What each hand is by: the thing its ring is on, where, and whether a squeeze takes it. */
  const beside: ({ thing: Grabbable; at: THREE.Vector3; closed: boolean } | null)[] = [null, null];

  const grab = (slot: number, by: Held["by"]): boolean => {
    const s = slots[slot]!;
    if (held.has(slot) || !s.source) return false;
    handPlace(s, handAt);
    let best: Grabbable | null = null;
    let bestFar = Infinity;
    /** The nearest that may not be taken, and why. */
    let no: string | null = null;
    let noFar = Infinity;
    // A ring closed on something: that is what is taken.
    const shown = beside[slot];
    if (shown?.closed && things.get(shown.thing.object) === shown.thing && !isHeld(shown.thing.object) && shown.thing.object.visible && farFrom(shown.thing, handAt) <= shown.thing.reach + GRAB_MARK.keep && (shown.thing.may?.(slot) ?? true) === true) best = shown.thing;
    else
      for (const thing of things.values()) {
        if (isHeld(thing.object) || !thing.object.visible) continue;
        const far = farFrom(thing, handAt);
        if (far > thing.reach || (far >= bestFar && far >= noFar)) continue;
        const may = thing.may?.(slot) ?? true;
        if (may === true) {
          if (far < bestFar) [best, bestFar] = [thing, far];
        } else if (far < noFar) [no, noFar] = [may, far];
      }
    const refused = (why: string): false => {
      // A pinch is also a press: it may have been meant for something else, and says nothing here.
      if (why && by === "squeeze") opts.controls?.say(why);
      return false;
    };
    if (!best && no !== null) return refused(no);
    let pulled = false;
    if (!best && by === "squeeze") {
      // Nothing in reach: whatever the hand points at, if it may be taken from afar.
      turnOnly.identity().extractRotation(s.ray.matrixWorld);
      raycaster.ray.origin.setFromMatrixPosition(s.ray.matrixWorld);
      raycaster.ray.direction.set(0, 0, -1).applyMatrix4(turnOnly);
      // Aim is forgiving: a small thing across a room is hard to point at exactly, so anything the ray
      // passes close to counts.
      let closest = Infinity;
      for (const thing of things.values()) {
        if (!thing.far || !thing.object.visible || isHeld(thing.object)) continue;
        box.setFromObject(thing.object).getBoundingSphere(ball);
        const along = ball.center.clone().sub(raycaster.ray.origin).dot(raycaster.ray.direction);
        if (along <= 0 || (thing.farReach === undefined ? along > FAR_REACH : camera.getWorldPosition(eyesAt).distanceTo(ball.center) > thing.farReach)) continue;
        const off = raycaster.ray.distanceToPoint(ball.center);
        if (off > ball.radius + 0.04 + along * 0.02) continue;
        // Of the things near the ray, the one it points at most squarely.
        if (off / along < closest) [best, closest] = [thing, off / along];
      }
      const may = best?.may?.(slot) ?? true;
      if (may !== true) return refused(may);
      pulled = !!best && best.pull;
    }
    if (!best) return false;
    const object = best.object;
    const coming = returning.findIndex((r) => r.object === object);
    if (coming >= 0) returning.splice(coming, 1);
    // Caught in the air: it is in the hand now.
    const inAir = flying.findIndex((f) => f.object === object);
    if (inAir >= 0) flying.splice(inAir, 1);
    handSamples.set(slot, []);
    const home = { parent: object.parent, position: object.position.clone(), quaternion: object.quaternion.clone() };
    const hand = s.grip.visible ? s.grip : s.ray;
    let body = object;
    let middle: THREE.Vector3 | undefined;
    if (best.attach) hand.attach(object); // keeps it where it is in the world, and from now on it moves with the hand
    else {
      // The world moves it: something unseen goes in the hand in its place, as it lies now.
      body = new THREE.Object3D();
      hand.updateWorldMatrix(true, false);
      hand.worldToLocal(object.getWorldPosition(body.position));
      body.quaternion.copy(hand.getWorldQuaternion(new THREE.Quaternion()).invert()).multiply(object.getWorldQuaternion(new THREE.Quaternion()));
      hand.add(body);
      body.updateWorldMatrix(false, false);
      box.setFromObject(object);
      middle = body.worldToLocal(box.isEmpty() ? object.getWorldPosition(new THREE.Vector3()) : box.getCenter(new THREE.Vector3()));
    }
    held.set(slot, { thing: best, body, by, home, side: handOf(s), ...(middle ? { middle } : {}), ...(pulled ? { pull: { from: body.position.clone(), t: 0 } } : {}) });
    beside[slot] = null;
    marks[slot]?.hide();
    pulse(slot, 0.6, 35);
    best.onGrab?.(slot);
    return true;
  };

  /**
   * What a hand holds, let go: by the `hand`, which may throw it; by the world, which only drops it (`letGo`); or because the
   * world takes the thing back (`taken`), and the kit leaves it where it is.
   */
  function release(slot: number, by: "hand" | "world" | "taken" = "hand"): void {
    const h = held.get(slot);
    if (!h) return;
    held.delete(slot);
    // No samples, no throw: a hand that swings as the world lets go hasn't thrown it.
    const thrown = handThrow(by === "hand" ? handSamples.get(slot) ?? [] : []);
    handSamples.delete(slot);
    swingWas.delete(slot);
    if (blockingNow.delete(slot)) h.thing.onBlock?.(slot, false);
    lastThrow = { slot, thrown };
    const object = h.thing.object;
    if (h.body !== object) {
      // The world's own to move: only the stand-in leaves the hand.
      h.body.removeFromParent();
      pulse(slot, 0.25, 20);
      h.thing.onRelease?.(slot, thrown);
      return;
    }
    if (by === "taken") {
      // Not where the world has put it elsewhere already, or out of the scene: it stays there.
      if (object.parent === slots[slot]!.ray || object.parent === slots[slot]!.grip) (h.home.parent ?? opts.scene).attach(object);
      pulse(slot, 0.25, 20);
      h.thing.onRelease?.(slot, thrown);
      return;
    }
    // Thrown, it flies in the world's own space; otherwise it goes back to what it was in.
    const parent = h.thing.release === "throw" ? opts.scene : (h.home.parent ?? opts.scene);
    parent.attach(object);
    if (h.thing.release === "return") returning.push({ object, from: object.position.clone(), fromQ: object.quaternion.clone(), to: h.home.position, toQ: h.home.quaternion, t: 0 });
    else if (h.thing.release === "throw") flying.push({ object, velocity: new THREE.Vector3(...thrown.velocity), spin: new THREE.Vector3(...thrown.spin), floor: opts.rig.getWorldPosition(new THREE.Vector3()).y, t: 0 });
    pulse(slot, 0.25, 20);
    h.thing.onRelease?.(slot, thrown);
  }

  /** Seconds a hand's controller may be away, in a world in use, before what it held is let go: put down, not a keyboard. */
  const GONE_S = 0.5;
  /**
   * A controller back after a moment away takes up what its hand held, in whichever slot it now has: a headset's own
   * keyboard takes the controllers and gives them back, and what was held stays held (hands-off.ts).
   */
  function takeBack(slot: number): void {
    const s = slots[slot];
    if (!s) return;
    const was = [...held].find(([, h]) => h.gone && (h.gone.side === handOf(s) || h.gone.side === "none"));
    if (!was) return;
    const [from, h] = was;
    delete h.gone;
    h.by = kindOf(s) === "hand" ? "pinch" : "squeeze";
    handSamples.set(slot, []);
    if (from === slot) return;
    // As it lay in the hand, in the slot the hand has now; what that slot's own hand held waits in the other.
    const to = (h2: Held, there: number, now: number) => {
      const [old, next] = [slots[there]!, slots[now]!];
      (h2.body.parent === old.ray ? next.ray : next.grip).add(h2.body);
      held.set(now, h2);
      handSamples.set(now, []);
      swingWas.delete(now);
    };
    const other = held.get(slot);
    held.delete(from);
    handSamples.delete(from);
    swingWas.delete(from);
    if (other) to(other, slot, from);
    to(h, from, slot);
  }
  /** What a hand held whose controller hasn't come back: let go, once the world has been in use without it a moment. */
  const tendGone = (dt: number, off: boolean): void => {
    for (const [slot, h] of [...held]) {
      if (off) {
        // The hand moves on the keyboard: no throw and no swing is read from it.
        handSamples.set(slot, []);
        swingWas.delete(slot);
      } else if (h.gone && (h.gone.s += dt) > GONE_S) release(slot);
    }
  };

  const showGuide = (s: (typeof slots)[number], i: number, dt: number) => {
    const side = handOf(s);
    const pad = s.source?.gamepad;
    const options = routerOf.get(rig)?.options;
    const controller = kindOf(s) === "controller";
    let weight = controller ? 1 : 0;
    if (controller && side !== "none" && options?.guide) {
      if (!s.grip.visible || !renderer.xr.isPresenting || handsOff(renderer.xr.getSession?.())) {
        options.resetGuide?.(side);
        weight = 0;
      } else {
        // During holdUntilWarm the group's visible getter stays false
        // even when requested. Don't count our own previous fade as loading.
        if (s.held) s.held.group.visible = true;
        weight = THREE.MathUtils.clamp(options.guide(side, s.grip, dt, pad?.buttons[0]?.value ?? 0, pad?.buttons[1]?.value ?? 0, !!s.held?.group.visible), 0, 1);
      }
    }
    if (controller && held.get(i)?.thing.presentsGrip?.(side)) weight = 0;
    if (s.held) {
      s.held.group.visible = weight > 0;
      if (s.held.group.visible && (dt > 0 || !options)) s.held.pose(pad, opts.solidHands?.());
      s.held.guideWeight?.(weight);
    }
    if (s.model) s.model.group.visible = weight > 0 && performance.now() >= s.plainAt;
  };
  const thumb = new THREE.Vector3();
  const handInput: HandInput = {
    source(side) {
      const source = slots.find((s) => handOf(s) === side)?.source;
      const session = renderer.xr.getSession?.();
      return renderer.xr.isPresenting && source && session && Array.from(session.inputSources).includes(source as XRInputSource) ? source as XRInputSource : null;
    },
    grip(side) {
      const slot = slots.find((s) => handOf(s) === side);
      if (!slot) return null;
      const grip = slot.source?.hand ? slot.hand : slot.grip;
      return grip.visible ? grip : null;
    },
    blocked: () => handsOff(renderer.xr.getSession?.()),
    menu: () => !!opts.menuOpen?.(),
    // Three updates the event source's joints before dispatching selectstart,
    // even between animation frames. Missing tips must invalidate that pinch.
    pinch(source, out) {
      const hand = slots.find((s) => s.source === source)?.hand;
      const joints = (hand as { joints?: Record<string, THREE.Object3D> } | undefined)?.joints;
      if (!joints) return undefined;
      const a = joints["thumb-tip"], b = joints["index-finger-tip"];
      return a?.visible && b?.visible ? a.getWorldPosition(out).lerp(b.getWorldPosition(thumb), 0.5) : null;
    },
    grabbing(side) {
      for (const h of held.values()) if (h.side === side) return true;
      return false;
    },
    grab(source) {
      const i = slots.findIndex((slot) => slot.source === source);
      return i >= 0 && grab(i, source.hand ? "pinch" : "squeeze");
    },
    release(source) {
      const i = slots.findIndex((slot) => slot.source === source);
      if (held.get(i)?.by === "squeeze" && !handsOff(renderer.xr.getSession?.())) release(i);
    },
    refreshGuides: () => slots.forEach((s, i) => showGuide(s, i, 0)),
  };
  inputOf.set(rig, handInput);
  stops.push(() => {
    if (inputOf.get(rig) === handInput) inputOf.delete(rig);
    for (const s of slots) {
      if (s.source) routerOf.get(rig)?.lost(s.source as XRInputSource);
      s.held?.guideWeight?.(1);
    }
  });
  stops.push(tellHolds(rig, handInput.grabbing));
  slots.forEach((s, i) => {
    // The same physical press may be reported here and in the frame's gamepad.
    for (const by of ["squeeze", "pinch"] as const) {
      const type = by === "pinch" ? "select" : "squeeze";
      listen(s.ray, type + "start", ((e: { data?: XRInputSource }) => {
        const actions = routerOf.get(rig);
        if (actions) {
          if (s.source && (!e.data || e.data === s.source) && !!s.source.hand === (by === "pinch")) actions.begin(s.source as XRInputSource);
        } else if (by === "squeeze" || kindOf(s) === "hand") grab(i, by);
      }) as never);
      listen(s.ray, type + "end", ((e: { data?: XRInputSource }) => {
        const actions = routerOf.get(rig);
        if (actions && s.source) {
          if ((e.data && e.data !== s.source) || !!s.source.hand !== (by === "pinch")) return;
          actions.end(s.source as XRInputSource);
        }
        if (held.get(i)?.by === by && !handsOff(renderer.xr.getSession?.())) release(i);
      }) as never);
    }
  });

  // ------------------------------------------------- the ring on what a hand could take (grab-mark.ts)
  const marks: (GrabMark | null)[] = [null, null];
  const buzzedAt = [-Infinity, -Infinity];
  const eyesAt = new THREE.Vector3();
  const carried: Carried = { middle: new THREE.Vector3(), at: new THREE.Vector3(), turn: new THREE.Quaternion() };
  const lookAt = new THREE.Vector3();
  const placeAt = new THREE.Vector3();
  const rigWas = new THREE.Vector3(NaN, 0, 0);
  let speed = 0;
  let looked = 0;
  const measure = (thing: Grabbable): void => {
    const none = ownBox(thing.object, thing.box).isEmpty();
    thing.round = none ? 0 : thing.box.getSize(lookAt).length() / 2;
    // Turned, the box round it in the scene is larger than its own: never more than this much.
    const whole = none ? 0 : (thing.box.getCenter(lookAt).length() + thing.round * 1.74) * thing.object.matrixWorld.getMaxScaleOnAxis();
    thing.past = (whole + Math.max(GRAB_MARK.near, thing.reach) + GRAB_MARK.leave) ** 2;
  };
  /** The nearest few to a hand, each with how far off its ball is: found from what is kept of each thing, nothing walked through. */
  const few: { thing: Grabbable; far: number }[] = [];
  const nearestFew = (from: THREE.Vector3): void => {
    few.length = 0;
    for (const thing of things.values()) {
      const m = thing.object.matrixWorld;
      const x = m.elements[12]! - from.x;
      const y = m.elements[13]! - from.y;
      const z = m.elements[14]! - from.z;
      if (x * x + y * y + z * z > thing.past || !thing.mark || !thing.object.visible || isHeld(thing.object)) continue;
      const round = thing.round * m.getMaxScaleOnAxis();
      if (thing.box.isEmpty()) lookAt.setFromMatrixPosition(m);
      else thing.box.getCenter(lookAt).applyMatrix4(m);
      const off = lookAt.distanceTo(from);
      if (off - round * 1.74 > Math.max(GRAB_MARK.near, thing.reach) + GRAB_MARK.leave) continue;
      const far = off - round;
      if (few.length === GRAB_MARK.closely && far >= few[few.length - 1]!.far) continue;
      if (few.length === GRAB_MARK.closely) few.pop();
      let i = few.length;
      while (i > 0 && few[i - 1]!.far > far) i--;
      few.splice(i, 0, { thing, far });
    }
  };
  const tendMarks = (dt: number, off: boolean): void => {
    const moved = hypot(rig.position.x - rigWas.x, rig.position.z - rigWas.z);
    rigWas.copy(rig.position);
    // A jump isn't moving: over in one frame.
    if (dt > 0 && moved < 0.5) speed += (moved / dt - speed) * Math.min(1, dt * 12);
    // Their boxes are looked at again one thing a frame: a model that has come since, a lid that has opened.
    if (things.size) {
      looked = (looked + 1) % things.size;
      let i = 0;
      for (const thing of things.values()) if (i++ === looked) measure(thing);
    }
    const none = off || !renderer.xr.isPresenting || speed > GRAB_MARK.moving || !!opts.menuOpen?.();
    slots.forEach((s, slot) => {
      const was = beside[slot] ?? null;
      let now = null as typeof was;
      let best = Infinity;
      const side = handOf(s);
      const role = side !== "none" ? routerOf.get(rig)?.role(side) : null;
      if ((!role || role === "free") && things.size && !none && s.source && !held.has(slot) && !opts.quiet?.(slot)) {
        handPlace(s, handAt);
        nearestFew(handAt);
        for (const { thing } of few) {
          const same = was?.thing === thing;
          const far = farFrom(thing, handAt);
          const closed = far <= thing.reach + (same && was.closed ? GRAB_MARK.keep : 0);
          const near = placeToHold(thing.object, thing.box, thing.grips, handAt, placeAt);
          if (!closed && near > GRAB_MARK.near + (same ? GRAB_MARK.leave : 0)) continue;
          // What a squeeze takes before what it doesn't yet, then the nearest; and no going back and forth between two.
          const rank = far - (same ? GRAB_MARK.keep : 0) - (closed ? 1000 : 0);
          if (rank >= best || (thing.may?.(slot) ?? true) !== true) continue;
          best = rank;
          now = { thing, at: (now?.at ?? new THREE.Vector3()).copy(placeAt), closed };
        }
      }
      beside[slot] = now;
      if (now?.closed && !(was?.closed && was.thing === now.thing) && handClock - buzzedAt[slot]! > GRAB_MARK.buzzAgain) {
        buzzedAt[slot] = handClock;
        pulse(slot, ...GRAB_MARK.buzz);
      }
      if (!now && !marks[slot]) return;
      const mark = (marks[slot] ??= createGrabMark(opts.scene, accent));
      if (!renderer.xr.isPresenting || held.has(slot)) mark.hide();
      else mark.update(dt, camera.getWorldPosition(eyesAt), now, opts.controls?.theme.motion ?? true);
    });
  };

  // -------------------------------------------------------------- each frame
  let aiming: number[] = [];
  const read = (): HeldPad[] =>
    slots.flatMap((s, index) => {
      const pad = kindOf(s) === "controller" && s.source ? heardPad(renderer.xr.getSession?.(), s.source as never) : null;
      return pad ? [{ index, hand: handOf(s), pad: readPad(pad) }] : [];
    });

  const guardFrame = createFrameGuard("headset input");
  const update = (dt: number) => {
    // Each part of a frame by itself: one that throws is said once and left out, and the others go on: getting
    // about and the menu button first, so the way out is never taken with a fault elsewhere (frame-guard.ts).
    guardFrame("getting about and the menu", () => {
      const presenting = renderer.xr.isPresenting;
      if (!presenting) {
        aiming = [];
        narrow = 0;
        vignette.visible = false;
        // Out of the headset: a jump waiting for the dark is made now, and nothing stays dark.
        for (const fn of jumps.splice(0)) fn();
        fading = null;
        dark = 0;
        sheet.visible = false;
        for (const slot of [...held.keys()]) release(slot);
      } else {
        const read_ = read();
        if (opts.leftXForTool?.()) {
          for (const p of read_) if (p.hand === "left" && p.pad.stick[0])
            p.pad = { ...p.pad, stick: [0, p.pad.stick[1]] };
        }
        // While the menu has the sticks, nothing walks or turns: the pads go on with their sticks at rest.
        const pads = opts.sticksTaken?.() ? read_.map((p) => ({ ...p, pad: { ...p.pad, stick: [0, 0] as [number, number] } })) : read_;
        // The hand that holds an item: its B or Y is the item's second press, except while the console is open.
        const holdingNow = opts.menuOpen?.() ? -1 : (opts.holding?.() ?? -1);
        const intent = loco.frame(dt, pads, keeper.comfort, holdingNow);
        if (intent.turn !== 0) {
          turnVisitor(rig, camera, intent.turn);
          if (keeper.comfort.turn === "steps") for (const p of pads) if (Math.abs(p.pad.stick[0]) > 0.5) pulse(p.index, 0.2, 12);
        }
        // Stepping, what is walked is one step backwards, landing at once: paced like any other step. Walking smoothly
        // is already no faster than a run.
        const stepped = keeper.comfort.move === "steps";
        if ((intent.walk[0] !== 0 || intent.walk[1] !== 0) && (!stepped || !opts.pace || opts.pace.take(hypot(intent.walk[0], intent.walk[1])))) {
          // A step back lands at once: a jump, faded for someone who fades. Walking smoothly is never faded.
          const [x, z] = intent.walk;
          if (stepped) jump(() => walk(x, z));
          else walk(x, z);
        }
        for (const slot of intent.stepFrom) {
          opts.stepFrom?.(slot);
          pulse(slot, 0.35, 20);
        }
        // B or Y on a free hand: the world's own (the menu is on the arm, console.ts).
        for (const slot of intent.upper) opts.onUpper?.(slot);
        for (const slot of intent.second) {
          opts.onSecond?.(slot);
          pulse(slot, 0.3, 20);
        }
        if (intent.jump) opts.onJump?.();
        aiming = intent.aiming;
        // Close in fast and open slowly: it is the closing that helps.
        narrow += (intent.narrow - narrow) * Math.min(1, dt * (intent.narrow > narrow ? 12 : 3));
        (vignette.material as THREE.ShaderMaterial).uniforms.uAmount!.value = narrow * 0.85;
        vignette.visible = narrow > 0.01;
        tendFade(dt);

        slots.forEach((s, i) => {
          const kind = kindOf(s);
          showGuide(s, i, dt);
          if (s.model) {
            const pad = pads.find((p) => p.index === i)?.pad ?? NO_PAD;
            (s.model.trigger.material as THREE.MeshBasicMaterial).color.copy(accent).multiplyScalar(0.2 + 0.8 * pad.trigger);
            (s.model.squeeze.material as THREE.MeshBasicMaterial).color.copy(accent).multiplyScalar(0.2 + 0.8 * pad.squeeze);
          }
          if (opts.models !== false && kind === "hand") dressHand(s.hand);
          s.hand.visible = opts.models !== false && kind === "hand";
        });
      }

      // Where each holding hand is now, for a throw: kept for its last moments only, timed by the clock. A world's
      // step is no more than a tenth of a second however long a frame took, so on a page that stalls mid-swing, steps
      // added up would make a throw too fast.
    });
    const off = handsOff(renderer.xr.getSession?.());
    if (!equipmentOf.has(rig)) routerOf.get(rig)?.update(dt);
    guardFrame("what a hand held as it went", () => tendGone(dt, off));
    handClock = typeof performance === "undefined" ? handClock + dt : performance.now() / 1000;
    guardFrame("hands for a throw", () => {
      for (const [slot] of held) {
        const s = slots[slot];
        if (!s || off) continue;
        const hand = s.grip.visible ? s.grip : s.ray;
        const at = hand.getWorldPosition(new THREE.Vector3());
        const turn = hand.getWorldQuaternion(new THREE.Quaternion());
        const kept = handSamples.get(slot) ?? [];
        kept.push({ t: handClock, at: [at.x, at.y, at.z], turn: [turn.x, turn.y, turn.z, turn.w] });
        while (kept.length > HAND_SAMPLES_KEPT || (kept.length > 2 && handClock - kept[0]!.t > THROW_WINDOW * 2)) kept.shift();
        handSamples.set(slot, kept);
      }
    });
    guardFrame("strikes and blocks", () => {
      // What is held, swung: a strike where it meets a shape of the world fast enough; a block held across the body.
      for (const [slot, h] of held) {
        if (off) continue;
        const thing = h.thing;
        if (!thing.strikes && !thing.blocks) continue;
        box.setFromObject(thing.object).getBoundingSphere(ball);
        if (thing.strikes) {
          const was = swingWas.get(slot);
          swingWas.set(slot, { at: ball.center.clone(), t: handClock });
          const step = was ? ball.center.clone().sub(was.at) : null;
          const far = step?.length() ?? 0;
          if (was && step && far > 1e-4) {
            swingRay.set(was.at, step.divideScalar(far));
            swingRay.far = far + ball.radius;
            const hit = swingRay.intersectObjects(solidShapes(), false).find((x) => !within(x.object, thing.object));
            const last = hit ? (struckAt.get(hit.object) ?? -Infinity) : 0;
            const strike = hit && handClock - last >= STRIKE_AGAIN ? strikeOf(was.at.toArray(), ball.center.toArray(), handClock - was.t, hit.point.toArray()) : null;
            if (hit && strike) {
              struckAt.set(hit.object, handClock);
              lastStrike = { slot, met: hit.object.name, strike };
              pulse(slot, Math.min(1, 0.3 + strike.speed / 8), 30);
              thing.onStrike?.(slot, hit.object, strike);
            }
          }
        }
        if (thing.blocks) {
          const eyes = camera.getWorldPosition(new THREE.Vector3());
          const facing = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
          const on = isBlocking(eyes.toArray(), facing.toArray(), ball.center.toArray(), lengthOf(thing.object).toArray());
          if (on !== blockingNow.has(slot)) {
            if (on) blockingNow.add(slot);
            else blockingNow.delete(slot);
            thing.onBlock?.(slot, on);
          }
        }
      }
    });
    guardFrame("what a hand could take", () => tendMarks(dt, off));
    guardFrame("things thrown", () => {
      // Things thrown fall as they fly, and turn as they were spun, until they rest on the floor (or 10 s pass).
      for (let i = flying.length - 1; i >= 0; i--) {
        const f = flying[i]!;
        f.t += dt;
        f.velocity.y -= 9.8 * dt;
        const at = f.object.position;
        const nextX = at.x + f.velocity.x * dt;
        const nextZ = at.z + f.velocity.z * dt;
        // Where a visitor couldn't stand is a wall, near enough: it stops going that way, and falls.
        if (opts.canFlyThrough ? !opts.canFlyThrough(nextX, nextZ, at.y) : !canStand(nextX, nextZ)) f.velocity.x = f.velocity.z = 0;
        at.x += f.velocity.x * dt;
        at.y += f.velocity.y * dt;
        at.z += f.velocity.z * dt;
        const rate = f.spin.length();
        if (rate > 1e-6) f.object.quaternion.premultiply(spun.setFromAxisAngle(spinAxis.copy(f.spin).divideScalar(rate), rate * dt));
        box.setFromObject(f.object);
        if (box.min.y <= f.floor) {
          at.y += f.floor - box.min.y;
          flying.splice(i, 1);
        } else if (f.t > 10) flying.splice(i, 1);
      }
    });
    guardFrame("things carried", () => {
      // Something taken from afar comes to the hand; something let go finds its way home.
      for (const h of held.values()) {
        if (!h.pull) continue;
        h.pull.t = Math.min(1, h.pull.t + dt / 0.18);
        h.body.position.lerpVectors(h.pull.from, HOLD_AT, 1 - (1 - h.pull.t) ** 3);
        if (h.pull.t === 1) delete h.pull;
      }
      // What the world moves itself: where it would be in the hand. It may let go of it there and then (`letGo`).
      for (const [slot, h] of [...held]) {
        if (!h.middle || !h.thing.onCarry) continue;
        h.body.getWorldPosition(carried.at);
        h.body.getWorldQuaternion(carried.turn);
        h.body.localToWorld(carried.middle.copy(h.middle));
        h.thing.onCarry(slot, carried);
      }
      for (let i = returning.length - 1; i >= 0; i--) {
        const r = returning[i]!;
        r.t = Math.min(1, r.t + dt / 0.35);
        const k = 1 - (1 - r.t) ** 3;
        r.object.position.lerpVectors(r.from, r.to, k);
        r.object.quaternion.slerpQuaternions(r.fromQ, r.toQ, k);
        if (r.t === 1) returning.splice(i, 1);
      }
      heldClear.tend(dt, [...held.values()].map((h) => h.thing.object));
    });
  };

  return {
    get lastThrow() {
      return lastThrow;
    },
    get lastStrike() {
      return lastStrike;
    },
    get blocking() {
      return [...blockingNow];
    },
    get comfort() {
      return keeper.comfort;
    },
    get intense() {
      return isIntense(keeper.comfort);
    },
    setComfort,
    update,
    jump,
    grabbable(object, o = {}) {
      const thing: Grabbable = { object, box: new THREE.Box3(), round: 0, past: Infinity, attach: o.attach ?? true, mark: o.mark ?? true, ...(o.farReach !== undefined ? { farReach: o.farReach } : {}), ...(o.grips ? { grips: o.grips } : {}), ...(o.may ? { may: o.may } : {}), ...(o.onCarry ? { onCarry: o.onCarry } : {}), reach: o.reach ?? 0.1, far: o.far ?? true, pull: o.pull ?? true, release: o.release ?? "stay", ...(o.onGrab ? { onGrab: o.onGrab } : {}), ...(o.presentsGrip ? { presentsGrip: o.presentsGrip } : {}), ...(o.onRelease ? { onRelease: o.onRelease } : {}), ...(o.strikes ? { strikes: true } : {}), ...(o.onStrike ? { onStrike: o.onStrike } : {}), ...(o.blocks ? { blocks: true } : {}), ...(o.onBlock ? { onBlock: o.onBlock } : {}) };
      measure(thing);
      things.set(object, thing);
      return () => {
        if (things.get(object) !== thing) return; // taken back already, or given again since: that is another giving
        things.delete(object);
        for (const [slot, h] of held) if (h.thing.object === object) release(slot, "taken");
        // In the air, or on its way back to its place: the world's from here.
        for (const list of [flying, returning]) for (let i = list.length; i--; ) if (list[i]!.object === object) list.splice(i, 1);
      };
    },
    letGo(object) {
      for (const [slot, h] of held)
        if (h.thing.object === object) {
          release(slot, "world");
          return true;
        }
      return false;
    },
    marking: (slot) => !!beside[slot],
    // A pinch that picked something up, or one that took what the other hand held (pinch-taken.ts, presence.ts).
    claimed: (slot) => held.get(slot)?.by === "pinch" || pinchTaken(slots[slot]?.source),
    pulse,
    info() {
      const pads = renderer.xr.isPresenting ? read() : [];
      return {
        comfort: keeper.comfort,
        slots: slots.map((s, i) => ({ hand: handOf(s), kind: kindOf(s), pad: pads.find((p) => p.index === i)?.pad ?? NO_PAD })),
        aiming,
        holding: [0, 1].map((i) => held.get(i)?.thing.object.name || (held.has(i) ? "(unnamed)" : null)),
        marks: beside.map((b) => b && { thing: b.thing.object.name || "(unnamed)", closed: b.closed }),
        narrow: Math.round(narrow * 100) / 100,
        dark: Math.round(dark * 100) / 100,
        jumped: [...jumped],
        pulses,
      };
    },
    dispose() {
      for (const stop of stops.splice(0)) stop();
      for (const slot of [...held.keys()]) release(slot);
      for (const [target, type, fn] of listeners) target.removeEventListener(type as never, fn as never);
      for (const m of marks) m?.dispose();
      camera.remove(vignette);
      vignette.geometry.dispose();
      (vignette.material as THREE.Material).dispose();
      for (const s of slots) {
        if (!s.model) continue;
        s.grip.remove(s.model.group);
        s.model.metal.dispose();
      }
      jointShape.dispose();
    },
  };
}
