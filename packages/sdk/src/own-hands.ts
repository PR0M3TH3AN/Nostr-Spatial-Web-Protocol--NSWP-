/**
 * Local gloves and optional desktop sleeves. Evaluate item animations
 * first, then place the hands once, before rendering either eye.
 * The visual roots never drive aim, input, reach or physics.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { drawnOver } from "./held-over.js";
import { takesItemLight } from "./item-light.js";
import { ELBOWS, WORN } from "./own-hands-fits.js";
import { along, armThatFollows, eased, FEEL, fingerOf, opened, partsOf, tapped, wayOf, type Parts, type Place } from "./own-hands-move.js";
import { armOf, between, CHAIN, HAND_LOOKS, sleeveOf, holdFor, jointsOf, lifted, loosened, mirrored, through, wristOf, type HandLook, type HandPose, type ItemHold, type LookHold } from "./own-hands-pose.js";
import { registerLandmarks } from "./hand-contact.js";
import { gripFit, unit, validGrip, type FreeGrip, type MovingContact, type OwnGrip } from "./own-hands-grip.js";
export type { FreeGrip, MovingContact, OwnGrip, HandLook };
type Side = "right" | "left";
const SIDES = ["right", "left"] as const;
import { handShade, placeShade, shadedByItem } from "./own-hands-shade.js";
export { createHeldMoves } from "./held-moves.js";
export { HELD_HOLD_SHOULDER, HELD_HOLD_TOUCH, heldSize, placeInView } from "./held-view.js";
import { holdUntilWarm, WARM } from "./warm.js";

/** The layer only the visitor's own view draws. */
export const OWN_HANDS_LAYER = 29;

/** What the visitor holds, as it is this frame. */
export interface HeldByMe {
  /** The item, already placed under the camera or the tracked controller. */
  tracked?: boolean;
  model: THREE.Object3D;
  size: readonly number[];
  grips: readonly OwnGrip[];
  /** Default on at a desk. In XR only after the caller accepts explicit support. */
  support?: boolean;
  /** Opposite-hand action, sampled from the item's existing clock. */
  contact?: MovingContact;
  side: "left" | "right";
}
export interface OwnHandsOptions {
  /** Where the page serves the gloves' files (packages/sdk/assets/own-hands). */
  at: string;
  look?: HandLook;
  sleeves?: boolean;
  /** In place of fetching them: a file's scene by its name. For tests. */
  load?: (name: string) => Promise<THREE.Object3D>;
}
export interface OwnHands {
  /** All that is drawn of them. */
  readonly object: THREE.Group;
  readonly look: HandLook;
  /** Optional at a desk only. Never loaded on account of an XR frame. */
  sleeves: boolean;
  readonly loaded: boolean;
  /** Keep the original hand until this side is actually drawn. */
  visible(side: Side): boolean;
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
  /** Once a frame, after the item is in its place and its clips have played; null where nothing is held. */
  place(held: HeldByMe | null, dt?: number, free?: Partial<Record<Side, FreeGrip>>): void;
  dispose(): void;
}

/** A tied mesh with its joints flat beside it, each put where it is said to be. */
interface Tied {
  root: THREE.Group;
  mesh: THREE.SkinnedMesh;
  bends: number[];
  solid: THREE.Material;
  faint: THREE.Material;
  joints: Map<string, THREE.Object3D>;
}

let loader: GLTFLoader | null = null;

/** One tied mesh of a file, as it is or in the mirror. Its material is the file's own, shared by both sides. */
function sourceOf(file: THREE.Object3D, sleeve: boolean): THREE.SkinnedMesh {
  let from: THREE.SkinnedMesh | null = null;
  file.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) from ??= o as THREE.SkinnedMesh;
  });
  if (!from) throw new Error("Nothing in this file is tied to joints.");
  const source = from as THREE.SkinnedMesh;
  const names = sleeve ? ["sleeve-cuff", "sleeve-forearm"] : ["wrist", "forearm", ...CHAIN.map(([name]) => name)];
  const bones = source.skeleton.bones;
  if (Array.isArray(source.material) || bones.length !== names.length || names.some(name => !bones.some(b => b.name === name))
      || source.skeleton.boneInverses.some(m => !m.elements.every(Number.isFinite) || m.determinant() <= 1e-8)
      || !source.geometry.index || !source.geometry.getAttribute("normal")) throw new Error("Invalid local hand rig");
  return source;
}

// Clockwise seam loops on the three bundled meshes (PROVENANCE.md).
// Close with the same weighted forearm, atlas and draw as the wrist. New
// vertices keep the lining's UV and normal separate from the cuff's edge.
const skinRim = [985,986,989,991,993,1001,1000,996,998,1334,1337,1339,1338,1227,1229,1012,1014,1008,1010,1003];
const gloveRim = [1471,1472,1473,1474,1475,1476,1477,1478,1479,1480,1481,1482,1483,1484,1485,1619,1620,1621,1622,1623,1624,1625,1626,1627,1628,1629,1630,1631];
function closeWrist(shape: THREE.BufferGeometry) {
  const position = shape.getAttribute("position"), count = position.count;
  const bare = count === 1765;
  if (!bare && count !== 2324) return;
  const rim = bare ? skinRim : gloveRim;
  const center = count + rim.length;
  if (rim.some(i => i >= count || position.getZ(i) < (bare ? 0 : .05))) return;
  const indices = Array.from(shape.index!.array);
  const at = new THREE.Vector3(), p = new THREE.Vector3();
  for (const i of rim) at.add(p.fromBufferAttribute(position, i));
  at.divideScalar(rim.length);
  at.z -= .003;
  for (const [name, attr] of Object.entries(shape.attributes)) {
    const a = attr as THREE.BufferAttribute;
    const expanded = new THREE.BufferAttribute(new (a.array.constructor as THREE.TypedArrayConstructor)((center + 1) * a.itemSize), a.itemSize, a.normalized);
    expanded.array.set(a.array);
    for (let i = 0; i <= rim.length; i++) {
      const v = count + i;
      expanded.copyAt(v, a, rim[i % rim.length]!);
      if (v === center) p.copy(at);
      else p.fromBufferAttribute(position, rim[i]!);
      if (name === "position") expanded.setXYZ(v, p.x, p.y, p.z);
      if (name === "normal") expanded.setXYZ(v, 0, bare ? .32 : 0, bare ? .947 : 1);
      if (name === "uv") expanded.setXY(v, (bare ? .08 : .82) + p.x * .55, (bare ? .53 : .865) + p.y * .48);
    }
    shape.setAttribute(name, expanded);
  }
  for (let i = 0; i < rim.length; i++) indices.push(center, count + (i + 1) % rim.length, count + i);
  shape.setIndex(indices);
}

function tied(source: THREE.SkinnedMesh, left: boolean): Tied {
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
  root.visible = false;
  const solid = source.material as THREE.Material;
  // Both sides can use the same solid shader and textures, but a guide's
  // alpha must never affect its neighbour. Swap variants only at endpoints.
  const faint = solid.clone();
  faint.transparent = true;
  faint.depthWrite = false;
  return { root, mesh, solid, faint, bends: [], joints: new Map(bones.map((b) => [b.name, b])) };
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
  object.matrixAutoUpdate = false;
  camera.add(object);
  const alreadyEnabled = camera.layers.isEnabled(OWN_HANDS_LAYER);
  camera.layers.enable(OWN_HANDS_LAYER);
  const load =
    o.load ?? ((name: string): Promise<THREE.Object3D> => (loader ??= new GLTFLoader()).loadAsync(`${o.at.endsWith("/") ? o.at : `${o.at}/`}${name}.glb`).then((g) => g.scene));

  const shade = handShade();
  let look = o.look ?? "work";
  let asked: HandLook | null = null;
  let gone = false, failed = false;
  let trigger = 0;
  type Pair = Record<Side, Tied>;
  let hands: (Pair & { look: HandLook; rest: Map<string, THREE.Matrix4>; fit: ReturnType<typeof gripFit> }) | null = null;
  let sleeves: Pair | null = null, sleeveRequested = false;
  let sequence = 0;
  let tracked = false;
  const drop = (...roots: THREE.Object3D[]): void => {
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    for (const root of roots) {
      drawnOver(root, false);
      root.removeFromParent();
      root.traverse(x => {
        if (!(x instanceof THREE.Mesh)) return;
        if (x instanceof THREE.SkinnedMesh) x.skeleton.dispose();
        x.geometry.dispose();
        for (const m of Array.isArray(x.material) ? x.material : [x.material]) materials.add(m);
      });
    }
    for (const m of materials) {
      for (const t of Object.values(m)) if (t instanceof THREE.Texture) textures.add(t);
      m.dispose();
    }
    for (const t of textures) t.dispose();
  };
  const solidAgain = (two: Pair) => {
    for (const t of SIDES) if (two[t].mesh.material === two[t].faint) two[t].mesh.material = two[t].solid;
  };
  const release = (two: Pair) => {
    solidAgain(two);
    drop(two.right.root, two.left.root);
    for (const side of SIDES) two[side].faint.dispose();
  };
  const pair = (file: THREE.Object3D, sleeve = false): Pair => {
    const source = sourceOf(file, sleeve);
    if (!sleeve) closeWrist(source.geometry);
    const two = { right: tied(source, false), left: tied(source, true) };
    const both = new THREE.Group().add(two.right.root, two.left.root);
    shadedByItem(two.right.solid, shade);
    takesItemLight(both);
    for (const side of SIDES) {
      const { faint, solid } = two[side];
      faint.onBeforeCompile = solid.onBeforeCompile.bind(solid);
      faint.customProgramCacheKey = solid.customProgramCacheKey.bind(solid);
    }
    drawnOver(both, !tracked);
    object.add(two.right.root, two.left.root);
    source.skeleton.dispose();
    return two;
  };
  const jacket = async () => {
    sleeveRequested = true;
    let file: THREE.Object3D | undefined;
    try {
      file = await load("sleeve");
      if (gone) return;
      sleeves = pair(file, true);
      file = undefined;
    } catch { /* A missing sleeve never blocks the glove. */ }
    finally { if (file) drop(file); }
  };
  const wear = async (next: HandLook): Promise<void> => {
    if (gone || !HAND_LOOKS.includes(next) || next === asked) return;
    const mine = ++sequence;
    failed = false;
    asked = null;
    if (hands?.look === next) return;
    asked = next;
    let glove: THREE.Object3D | undefined;
    try {
      glove = await load(`glove-${next}`);
      // A -> B -> A can deliver the first A last.
      if (gone || mine !== sequence) return;
      const rest = restOf(glove);
      const required = ["wrist", "palm", "forearm", "thumb-tip", "index-finger-tip", ...CHAIN.map(([name]) => name)];
      if (!required.every(name => {
        const m = rest.get(name);
        return m && m.elements.every(Number.isFinite) && m.determinant() > 1e-8;
      })) throw new Error("Incomplete hand calibration");
      const old = hands;
      hands = { look: next, rest, fit: gripFit(rest), ...pair(glove) };
      for (const side of SIDES) registerLandmarks(hands[side].root, side, rest);
      glove = undefined;
      if (old) release(old);
      else holdUntilWarm(object, { withinMs: WARM.handsWithinMs });
      look = next;
    } catch {
      if (mine === sequence) failed = true;
    } finally {
      if (glove) drop(glove);
      if (mine === sequence) asked = null;
    }
  };

  const put = (o3: THREE.Object3D, m: THREE.Matrix4): void => {
    o3.matrix.copy(m);
    o3.matrixWorldNeedsUpdate = true;
  };
  const joints = new Map<string, THREE.Matrix4>();
  const [wrist, arm, inItem, own, moved] = Array.from({ length: 5 }, () => new THREE.Matrix4()) as [THREE.Matrix4, THREE.Matrix4, THREE.Matrix4, THREE.Matrix4, THREE.Matrix4];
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

  const inverse = new THREE.Matrix4(), cuff = new THREE.Matrix4(), sleeve = new THREE.Matrix4();
  const bends: number[] = [];
  const draw = (side: Side, values: readonly number[], dt: number, held: HeldByMe | null, high = 0, alpha = 1) => {
    const hand = hands![side], left = side === "left";
    if (!wrist.elements.every(Number.isFinite) || wrist.determinant() <= 1e-8) return;
    hand.root.visible = true;
    if (tracked) {
      hand.mesh.material = alpha < 1 ? hand.faint : hand.solid;
      hand.faint.opacity = alpha;
    }
    if (values.some((v, i) => v !== hand.bends[i])) {
      for (let i = 0; i < values.length; i++) hand.bends[i] = values[i]!;
      jointsOf(values, hands!.rest, joints);
      for (const [name, bone] of hand.joints) {
        if (name === "forearm") continue;
        own.copy(joints.get(name)!);
        put(bone, left ? mirrored(own) : own);
      }
    }
    put(hand.root, wrist);
    if (tracked || !held) {
      // No desk offset or elbow trailing in a headset. Keep the finished cuff.
      put(hand.joints.get("forearm")!, hands!.rest.get("forearm")!);
      return;
    }
    // The elbow trails the wrist in camera space. The jacket slides over
    // the forearm and ends under the cuff of the particular glove.
    const [x, y, z] = side === held.side ? ELBOWS.main : ELBOWS.front;
    elbow.set(x, y, z);
    if (high > 0) elbow.lerp(at.set(...ELBOWS.handle), high);
    if (held.side === "left") elbow.x = -elbow.x;
    at.setFromMatrixPosition(wrist).applyMatrix4(held.model.matrix);
    const behind = arms[side].trail(at, dt);
    elbow.setLength(FEEL.elbow.arm);
    const slid = Math.min(FEEL.cloth.back, Math.max(-FEEL.cloth.forward, (behind.dot(elbow) / FEEL.elbow.arm) * FEEL.cloth.share));
    elbow.add(behind).transformDirection(inItem);
    armOf(wrist, elbow, arm);
    put(hand.joints.get("forearm")!, own.copy(wrist).invert().multiply(arm));
    if (sleeves && theirs.sleeves) {
      sleeves[side].root.visible = true;
      const { slide, wide } = WORN[hands!.look];
      sleeveOf(arm, { slide: slide + slid, wide }, cuff, sleeve);
      put(sleeves[side].joints.get("sleeve-cuff")!, cuff);
      put(sleeves[side].joints.get("sleeve-forearm")!, sleeve);
    }
  };
  const theirs: OwnHands = {
    object,
    sleeves: o.sleeves ?? false,
    get loaded() { return !!hands; },
    visible(side) { return !!hands && object.visible && hands[side].root.visible; },
    get look() {
      return look;
    },
    get shown() {
      return !!hands && object.visible;
    },
    wear,
    finger(k) {
      trigger = unit(k);
    },
    tap(which) {
      taps[which] = 0;
    },
    get ready() {
      return first.k > 0;
    },
    fits: (held) => validGrip(held.grips[0]),
    place(held, dt = 0, free) {
      if (gone) return;
      if (held && (!held.model.visible || !held.model.parent || (!held.tracked && held.model.parent !== camera) || !theirs.fits(held))) held = null;
      if (!hands && !asked && !failed && (held || free?.right || free?.left)) void wear(look);
      object.visible = false; // Also records a release during pending shader warmup.
      if (!hands) return;
      for (const side of SIDES) {
        hands[side].root.visible = false;
        if (sleeves) sleeves[side].root.visible = false;
      }
      if (!held && !free?.right && !free?.left) {
        arms.right.rest();
        arms.left.rest();
        return;
      }

      const parent = held?.model.parent ?? camera;
      if (object.parent !== parent) parent.add(object);
      if (tracked !== (!held || !!held.tracked)) {
        tracked = !tracked;
        solidAgain(hands);
        drawnOver(object, !tracked);
        arms.left.rest();
        arms.right.rest();
      }
      if (!tracked && theirs.sleeves && !sleeveRequested) void jacket();
      if (held) {
        if (held.model.matrixAutoUpdate) held.model.updateMatrix();
        put(object, held.model.matrix);
        inItem.copy(held.model.matrix).invert();
      } else put(object, own.identity());
      if (tracked) {
        object.updateWorldMatrix(true, false);
        inverse.copy(object.matrixWorld).invert();
        // Every available non-primary controller keeps its physical root,
        // including one supporting the item or interacting with a part.
        for (const side of SIDES) {
          const sample = free?.[side];
          if (!sample || side === held?.side) continue;
          const support = held?.support ? held.grips[1] : undefined;
          const alpha = support || held?.contact ? 1 : 1 - unit(sample.guide);
          if (alpha <= 0) continue;
          hands.fit.controller(sample, inverse, side === "left", wrist, bends, held?.model, support, held?.contact);
          draw(side, bends, dt, held, 0, alpha);
        }
      }
      const hold = held ? holdFor(held.size, held.grips) : null;
      if (!held || !hold) {
        for (const end of shade.ends.value) end.set(0, 0, 0, 0);
        if (held) {
          const left = held.side === "left";
          hands.fit.grip(held.grips[0]!, left, left, trigger, wrist, bends);
          draw(held.side, bends, dt, held);
          if (!tracked) {
            const support = held.support !== false ? held.grips[1] : undefined;
            if (validGrip(support)) hands.fit.grip(support, !left, left, 0, wrist, bends);
            if (hands.fit.reach(held.model, held.contact, !left, validGrip(support), wrist, bends)) {
              draw(left ? "right" : "left", bends, dt, held);
            }
          }
        }
        object.visible = hands.left.root.visible || hands.right.root.visible;
        return;
      }
      // Dedicated artist fit and reload path, preserved for the practice item.
      if (!known.has(held.model)) known.set(held.model, partsOf(held.model, hold.parts));
      const parts = known.get(held.model)!;
      parts.read();
      if (tracked) {
        camera.updateWorldMatrix(true, false);
        own.copy(camera.matrixWorld).invert().multiply(object.matrixWorld).multiply(parts.body);
      } else own.multiplyMatrices(held.model.matrix, parts.body);
      placeShade(shade, hold.rods, own);
      const poses = hold.looks[hands.look];
      const k = first.tend(parts.drawn, trigger, dt);
      const off = { thumb: tapped((taps.lamp += dt)), index: tapped((taps.laser += dt)) };
      const main = between(through(poses.grip, poses.over, poses.trigger, k), poses.pull, parts.drawn);
      const clip = held.model.userData.nswpReload as THREE.AnimationAction | undefined;
      const way = wayOf(hold.reload.legs, clip?.isRunning() ? clip.time : null);
      for (const side of SIDES) {
        if (held.side !== side && (tracked || held.support === false)) continue;
        const left = side === "left";
        const support = side !== held.side;
        let bends = main.bends;
        // How much of the item's kick a hand feels, and how much its elbow is at the handle's.
        let on = 1;
        let high = 0;
        moved.copy(parts.body);
        if (support) {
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
        palm.set(...(support ? hold.palms.fore : hold.palms.main));
        at.setFromMatrixPosition(wrist);
        wrist.premultiply(arms[side].give(palm, at, moved, dt, on)).premultiply(moved);
        if (left) mirrored(wrist);
        draw(side, bends, dt, held, high);
      }
      object.visible = hands.left.root.visible || hands.right.root.visible;
    },
    dispose() {
      if (gone) return;
      gone = true;
      object.visible = false;
      object.removeFromParent();
      if (!alreadyEnabled) camera.layers.disable(OWN_HANDS_LAYER);
      if (hands) release(hands);
      if (sleeves) release(sleeves);
      hands = sleeves = null;
    },
  };

  return theirs;
}
export { takesItemLight } from "./item-light.js";
