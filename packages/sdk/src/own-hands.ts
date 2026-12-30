/**
 * The visitor's own hands and sleeves on what they hold, at a desk and on a phone. A page turns them on (`ownHands`);
 * in a headset their real hands are the kit's held ones (held-hands.ts), and nothing of this is drawn.
 *
 * The item is placed first, by whoever holds it. Each frame the hands are put where they lie on it, and they never move
 * it: they aren't its children and it isn't theirs. They decide nothing. Nobody else sees them: they are drawn in a layer
 * of their own that only the visitor's own view has, so a mirror's camera, a picture of the world and a ray all miss
 * them, and they cast no shadow.
 *
 * A page takes this from `nswp-sdk/own-hands`, not from the kit's whole, so a page without it carries nothing of it.
 *
 * A glove's file holds a right hand on the kit's own joints. The left one is that hand in a mirror, made once as it loads.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { drawnOver } from "./held-over.js";
import { takesItemLight } from "./item-light.js";
import { ELBOWS, WORN } from "./own-hands-fits.js";
import { along, armThatFollows, eased, FEEL, fingerOf, opened, partsOf, tapped, wayOf, type Parts, type Place } from "./own-hands-move.js";
import { armOf, between, holdFor, jointsOf, lifted, loosened, mirrored, sleeveOf, through, wristOf, type HandLook, type HandPose, type ItemHold, type LookHold } from "./own-hands-pose.js";
import { handShade, placeShade, shadedByItem } from "./own-hands-shade.js";
import { createHeldCarry, type HeldCarry } from "./held-carry.js";
import { holdUntilWarm, WARM } from "./warm.js";

/** The layer only the visitor's own view draws. */
export const OWN_HANDS_LAYER = 29;

/** What the visitor holds, as it is this frame. */
export interface HeldByMe {
  /** The item, already in its place, right under the camera. */
  model: THREE.Object3D;
  size: readonly number[];
  grips: readonly { at: readonly number[] }[];
  side: "left" | "right";
}
export interface OwnHandsOptions {
  /** Where the page serves the gloves' files (packages/sdk/assets/own-hands). */
  at: string;
  look?: HandLook;
  /** In place of fetching them: a file's scene by its name. For tests. */
  load?: (name: string) => Promise<THREE.Object3D>;
}
export interface OwnHands {
  /** All that is drawn of them. */
  readonly object: THREE.Group;
  readonly look: HandLook;
  /** How what they hold is carried on a screen, and they on it. */
  readonly carry: HeldCarry;
  /** Whether they are on something and drawn. */
  readonly shown: boolean;
  /** Other gloves: they are put on once they have come, and until then the old ones stay. */
  wear(look: HandLook): Promise<void>;
  /** The first finger: along the guard (0), on the trigger (1), or between. */
  finger(k: number): void;
  /** The front hand presses a switch on the fore-end: its thumb the light's, its first finger the laser's. */
  tap(which: "lamp" | "laser"): void;
  /** The first finger is on the trigger, or on its way there or back. */
  readonly ready: boolean;
  /** Whether it is one these hands are fitted to. */
  fits(held: HeldByMe): boolean;
  /** Once a frame, after the item is in its place and its clips have played; null where nothing is held, or in a headset. */
  place(held: HeldByMe | null, dt?: number): void;
  dispose(): void;
}

/** A tied mesh with its joints flat beside it, each put where it is said to be. */
interface Tied {
  root: THREE.Group;
  joints: Map<string, THREE.Object3D>;
}

let loader: GLTFLoader | null = null;

/** One tied mesh of a file, as it is or in the mirror. Its material is the file's own, shared by both sides. */
function tied(file: THREE.Object3D, left: boolean): Tied {
  let from: THREE.SkinnedMesh | null = null;
  file.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) from ??= o as THREE.SkinnedMesh;
  });
  if (!from) throw new Error("Nothing in this file is tied to joints.");
  const source = from as THREE.SkinnedMesh;
  let shape = source.geometry;
  let ties = source.skeleton.boneInverses.map((m) => m.clone());
  if (left) {
    shape = shape.clone();
    for (const name of ["position", "normal"]) {
      const a = shape.getAttribute(name);
      for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i));
    }
    const index = shape.getIndex()!;
    for (let i = 0; i < index.count; i += 3) {
      const second = index.getX(i + 1);
      index.setX(i + 1, index.getX(i + 2));
      index.setX(i + 2, second);
    }
    ties = ties.map(mirrored);
  }
  const root = new THREE.Group();
  root.matrixAutoUpdate = false;
  const bones = source.skeleton.bones.map((b) => {
    const bone = new THREE.Bone();
    bone.name = b.name;
    bone.matrixAutoUpdate = false;
    root.add(bone);
    return bone;
  });
  const mesh = new THREE.SkinnedMesh(shape, source.material);
  mesh.name = `nswp-own-${source.name || "hand"}-${left ? "left" : "right"}`;
  mesh.bind(new THREE.Skeleton(bones, ties), new THREE.Matrix4());
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  // A held lamp has everything solid throw a shadow, whatever it says of itself, but for what is marked so.
  mesh.userData.nswpNoLampShadow = true;
  mesh.receiveShadow = true;
  mesh.raycast = () => {};
  mesh.layers.set(OWN_HANDS_LAYER);
  root.add(mesh);
  return { root, joints: new Map(bones.map((b) => [b.name, b])) };
}

/** Where every joint is in the file, in its wrist's space. */
function restOf(file: THREE.Object3D): Map<string, THREE.Matrix4> {
  file.updateMatrixWorld(true);
  const wrist = file.getObjectByName("wrist");
  if (!wrist) return new Map();
  const back = wrist.matrixWorld.clone().invert();
  const rest = new Map<string, THREE.Matrix4>();
  file.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh && o.name) rest.set(o.name, back.clone().multiply(o.matrixWorld));
  });
  return rest;
}

export function createOwnHands(camera: THREE.PerspectiveCamera, o: OwnHandsOptions): OwnHands {
  const object = new THREE.Group();
  object.name = "nswp-own-hands";
  object.visible = false;
  camera.add(object);
  camera.layers.enable(OWN_HANDS_LAYER);
  const load =
    o.load ?? ((name: string): Promise<THREE.Object3D> => (loader ??= new GLTFLoader()).loadAsync(`${o.at.endsWith("/") ? o.at : `${o.at}/`}${name}.glb`).then((g) => g.scene));

  const shade = handShade();
  let look = o.look ?? "work";
  let asked: HandLook | null = null;
  let gone = false;
  let trigger = 0;
  let hands: { look: HandLook; rest: Map<string, THREE.Matrix4>; right: Tied; left: Tied } | null = null;
  let sleeves: { right: Tied; left: Tied } | null = null;
  /** What the joints were last bent for: worked out again only when one of these changes. */
  const bent = { right: "", left: "" };
  let item: { of: string; hold: ItemHold | null } = { of: "", hold: null };

  /** Its materials' and pictures' memory back, once nothing drawn has them. */
  const drop = (t: Tied): void => {
    drawnOver(t.root, false);
    t.root.removeFromParent();
    t.root.traverse((x) => {
      const m = x as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      m.skeleton.dispose();
      m.geometry.dispose();
      const s = m.material as THREE.MeshStandardMaterial;
      for (const p of [s.map, s.normalMap, s.roughnessMap, s.metalnessMap, s.aoMap]) p?.dispose();
      s.dispose();
    });
  };
  const pair = (file: THREE.Object3D): { right: Tied; left: Tied } => {
    const two = { right: tied(file, false), left: tied(file, true) };
    // One copy of the material for both sides (`drawnOver`), over the world as the item in them is, and among its parts.
    const both = new THREE.Group().add(two.right.root, two.left.root);
    both.traverse((x) => (x as THREE.Mesh).isMesh && shadedByItem((x as THREE.Mesh).material as THREE.Material, shade));
    // The place's own light, where a world says it, as the item in them takes it.
    takesItemLight(both);
    drawnOver(both, true);
    object.add(two.right.root, two.left.root);
    return two;
  };
  const wear = async (next: HandLook): Promise<void> => {
    if (next === asked || (!asked && hands?.look === next)) return;
    asked = next;
    try {
      const [glove, sleeve] = await Promise.all([load(`glove-${next}`), sleeves ? null : load("sleeve")]);
      // Asked for others since, or put away for good.
      if (gone || asked !== next) return;
      const rest = restOf(glove);
      const old = hands;
      hands = { look: next, rest, ...pair(glove) };
      if (sleeve && !sleeves) sleeves = pair(sleeve);
      if (old) [old.right, old.left].forEach(drop);
      else holdUntilWarm(object, { withinMs: WARM.handsWithinMs });
      look = next;
      bent.right = bent.left = "";
      asked = null;
    } catch {
      // The files couldn't be had: what they hold is drawn as before, with no hands or with the ones they have.
      if (asked === next) asked = null;
    }
  };

  const put = (o3: THREE.Object3D, m: THREE.Matrix4): void => {
    o3.matrix.copy(m);
    o3.matrixWorldNeedsUpdate = true;
  };
  const joints = new Map<string, THREE.Matrix4>();
  const [wrist, arm, cuff, sleeve, inItem, own, moved] = Array.from({ length: 7 }, () => new THREE.Matrix4()) as [THREE.Matrix4, THREE.Matrix4, THREE.Matrix4, THREE.Matrix4, THREE.Matrix4, THREE.Matrix4, THREE.Matrix4];
  /** The way from a wrist to its elbow. */
  const elbow = new THREE.Vector3();
  const turned = new THREE.Matrix3();
  const part = new THREE.Matrix4();
  const [at, palm] = [new THREE.Vector3(), new THREE.Vector3()];
  /** The item's parts, found once for each one drawn. */
  const known = new WeakMap<THREE.Object3D, Parts>();
  /** Where the other hand lies at one of its places, in the item's space as it is this frame. */
  const lies = (place: Place, hold: ItemHold, poses: LookHold, parts: Parts, out: THREE.Matrix4): { m: THREE.Matrix4; pose: HandPose } => {
    const pose = poses[place === "taken" || place === "fresh" ? "magazine" : place === "pulled" ? "handle" : place];
    out.copy(place === "magazine" ? parts.magazine : place === "handle" ? parts.handle : parts.body);
    if (place === "taken" || place === "fresh" || place === "pulled") out.multiply(wristOf(hold.reload[place], part));
    return { m: mirrored(out).multiply(wristOf(pose, part)), pose };
  };
  const arms = { right: armThatFollows(), left: armThatFollows() };
  const first = fingerOf();
  /** How long ago each switch was pressed. */
  const taps = { lamp: 9, laser: 9 };

  const theirs: OwnHands = {
    object,
    get carry() {
      return carry;
    },
    get look() {
      return look;
    },
    get shown() {
      return !!hands && object.visible;
    },
    wear,
    finger(k) {
      trigger = Math.min(1, Math.max(0, k));
    },
    tap(which) {
      taps[which] = 0;
    },
    get ready() {
      return first.k > 0;
    },
    fits: (held) => !!holdFor(held.size, held.grips),
    place(held, dt = 0) {
      const of = held ? `${held.size}|${held.grips.map((g) => g.at)}` : "";
      if (held && of !== item.of) item = { of, hold: holdFor(held.size, held.grips) };
      const hold = held ? item.hold : null;
      // Their files are fetched the first time something they fit is held.
      if (hold && !hands && !asked && !gone) void wear(look);
      // Known from the first frame it is held, while all of it is at rest.
      if (hold && !known.has(held!.model)) known.set(held!.model, partsOf(held!.model, hold.parts));
      const on = !!hold && !!hands && !!sleeves && held!.model.visible && held!.model.parent === camera;
      if (object.visible !== on) object.visible = on;
      if (!on || !hands || !sleeves || !held || !hold) {
        arms.right.rest();
        arms.left.rest();
        return;
      }
      const parts = known.get(held.model)!;
      parts.read();
      held.model.updateMatrix();
      put(object, held.model.matrix);
      object.matrixAutoUpdate = false;
      inItem.copy(held.model.matrix).invert();
      placeShade(shade, hold.rods, own.multiplyMatrices(held.model.matrix, parts.body));
      const poses = hold.looks[hands.look];
      const k = first.tend(parts.drawn, trigger, dt);
      const off = { thumb: tapped((taps.lamp += dt)), index: tapped((taps.laser += dt)) };
      const main = between(through(poses.grip, poses.over, poses.trigger, k), poses.pull, parts.drawn);
      const clip = held.model.userData.nswpReload as THREE.AnimationAction | undefined;
      const way = wayOf(hold.reload.legs, clip?.isRunning() ? clip.time : null);
      for (const side of ["right", "left"] as const) {
        const left = side === "left";
        let bends = main.bends;
        // How much of the item's kick a hand feels, and how much its elbow is at the handle's.
        let on = 1;
        let high = 0;
        moved.copy(parts.body);
        if (left) {
          mirrored(moved);
          const from = lies(way.from, hold, poses, parts, wrist);
          bends = from.pose.bends;
          on = way.from === "fore" ? 1 - eased(way.k) : 0;
          high = way.from === "handle" || way.from === "pulled" ? 1 : 0;
          if (way.leg) {
            const to = lies(way.to, hold, poses, parts, arm);
            const s = eased(way.k);
            if (way.to === "fore") on = s;
            high += ((way.to === "handle" ? 1 : 0) - high) * s;
            // The bow is told on the item: it goes with it, in the mirror.
            const bow = (v: readonly number[]): number[] => at.set(-v[0]!, v[1]!, v[2]!).applyMatrix3(turned.setFromMatrix4(moved)).toArray();
            bends = loosened(bends.map((v, i) => v + (to.pose.bends[i]! - v) * s), way.leg.open * opened(way.k), way.leg.thumb);
            along(from.m, to.m, bow(way.leg.off), bow(way.leg.onto), way.k, wrist);
          } else if (way.from === "fore" && (off.thumb || off.index)) bends = lifted(bends, off);
          // Back to where it would be at rest, for the give below.
          wrist.premultiply(own.copy(moved).invert());
        } else wristOf(main, wrist);
        // The palm goes with the item to the frame, and the hand gives a little round it.
        palm.set(...(left ? hold.palms.fore : hold.palms.main));
        at.setFromMatrixPosition(wrist);
        wrist.premultiply(arms[side].give(palm, at, moved, dt, on)).premultiply(moved);
        const says = `${hands.look}|${hold.name}|${bends}`;
        if (says !== bent[side]) {
          bent[side] = says;
          jointsOf(bends, hands.rest, joints);
          for (const [name, bone] of hands[side].joints) {
            // The arm's joint goes where the elbow says, below.
            if (name === "forearm") continue;
            own.copy(joints.get(name)!);
            put(bone, left ? mirrored(own) : own);
          }
        }
        own.copy(wrist);
        put(hands[side].root, left ? mirrored(own) : own);
        // The elbow trails before the eye, where the arm is: a rifle that kicks, or is raised, takes the wrist along first.
        const [x, y, z] = left ? ELBOWS.front : ELBOWS.main;
        elbow.set(x, y, z);
        if (high > 0) elbow.lerp(at.set(...ELBOWS.handle), high);
        if (held.side === "left") elbow.x = -elbow.x;
        at.setFromMatrixPosition(own).applyMatrix4(held.model.matrix);
        const behind = arms[side].trail(at, dt);
        elbow.setLength(FEEL.elbow.arm);
        // What the sleeve slides: it is slower than the arm in it.
        const slid = Math.min(FEEL.cloth.back, Math.max(-FEEL.cloth.forward, (behind.dot(elbow) / FEEL.elbow.arm) * FEEL.cloth.share));
        elbow.add(behind).transformDirection(inItem);
        if (left) elbow.x = -elbow.x;
        armOf(wrist, elbow, arm);
        own.copy(wrist).invert().multiply(arm);
        put(hands[side].joints.get("forearm")!, left ? mirrored(own) : own);
        const { slide, wide } = WORN[hands.look];
        sleeveOf(arm, { slide: slide + slid, wide }, cuff, sleeve);
        for (const [name, m] of [["sleeve-cuff", cuff], ["sleeve-forearm", sleeve]] as const) put(sleeves[side].joints.get(name)!, left ? mirrored(m) : m);
      }
    },
    dispose() {
      gone = true;
      object.removeFromParent();
      camera.layers.disable(OWN_HANDS_LAYER);
      for (const two of [hands, sleeves]) if (two) [two.right, two.left].forEach(drop);
      hands = sleeves = null;
    },
  };
  const carry = createHeldCarry(camera, theirs);
  return theirs;
}
