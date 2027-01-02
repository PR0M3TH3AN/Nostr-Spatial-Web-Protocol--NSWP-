/**
 * The kit's held hands: a see-through blue hand holding a see-through controller, for each side, in a headset with a
 * Quest's controllers (docs/backlog/hands-in-a-headset.md, part 2). Made by the 3D artist for the owner (bitportal-art
 * c30f660; packages/sdk/assets/hands/PROVENANCE.md), authored in WebXR grip space, so each goes straight onto its
 * controller's grip. The owner, 2026-11-25: "Use the live game as the testing ground. Ill let you know if they feel
 * off".
 *
 * Carried with the kit and served by the world itself, beside the kit's sounds (`hands/kit/`), never fetched from
 * anyone else while someone plays. Fetched once: on the first controller that is a Quest's, or before it where somebody is
 * known to wear a headset (`fetchHeldHands`), so a visitor on a flat screen fetches none of it.
 *
 * The hand's clips are moved as the artist named them: `hold`, `index-rest`/`index-pulled` by the trigger,
 * `fingers-open`/`fingers-squeezed` by the grip, and one of `thumb-lower`, `-upper`, `-stick`, `-rest` or `-up` by
 * which control the thumb is on. A file that has them also gives the thumb pressing (`thumb-lower-pressed`, `-upper-` and
 * `-stick-`) and riding the stick as it tilts (`thumb-stick-ride`), eased from one to another (held-thumb.ts); one
 * without them is moved as it always was. The controller's trigger, grip, buttons and stick move by its own parts, as the
 * WebXR Input Profiles code moves them. Not part of the package's entries.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { PadLike } from "./actions.js";
import { heldSideDrawn, type HeldSideDrawn } from "./held-pair.js";
import { createHeldThumb, THUMB_BONES, THUMB_ON, THUMB_POSE, THUMB_RIDE_SIDE, type ThumbPoses } from "./held-thumb.js";
import { holdUntilWarm, WARM } from "./warm.js";

export type HeldSide = "left" | "right";

/** A Quest's controllers, by the profile ids a headset gives them: the ones these hands are made for. */
export function wantsHeldHands(profiles: readonly string[] | undefined): boolean {
  return !!profiles && profiles.some((p) => /^(meta-quest-|oculus-touch)/.test(p));
}

export interface HeldModel {
  /** Blend toward the controller diagram without moving its tracking or its palm. */
  guideWeight?(amount: number): void;
  /** The hand and its controller, in grip space. */
  readonly group: THREE.Group;
  /**
   * Move them as the controller is held now, at `now` in ms (nothing is done when it is held just as it was last time and
   * the thumb is where it was going).
   */
  pose(pad: PadLike | null | undefined, solid?: boolean, now?: number): void;
  /**
   * How much of each of its clips it is drawn with, for tests and trials. A thumb that presses or rides the stick is moved
   * by its own poses: the control it is on is said by how far along it is to it, and each pressed clip by how far in.
   */
  weights(): Record<string, number>;
  /**
   * The hand's palm node (the artist's `palm`: -Y out of the palm, -Z the way the fingers run), where a held thing
   * goes by its grip; null where the hand's file has none.
   */
  readonly palm: THREE.Object3D | null;
  /**
   * Hold a thing (protocol/17-items.md, "Where it is held from"), or put it down with null. While one is held the
   * controller isn't drawn, and the hand closes round the thing by the artist's clip for its grip (`hand-<pose>-<side>`,
   * at how far the grip closes), over `hold`, in place of the trigger, grip and thumb clips. A hand whose file has no
   * such clip closes by `fingers-squeezed` as far.
   */
  hold(grip: { pose: "wrap" | "pinch" | "flat" | "trigger"; amount: number } | null): void;
  /** What it holds by, for tests: the clip and how far, or null. */
  readonly holding: { pose: string; amount: number; clip: boolean } | null;
  /** Whether it is closed round something now: `holding !== null`, with no copy made, to be asked every frame. */
  readonly closed: boolean;
}

/** Which control the thumb is on, from the xr-standard buttons: A/X lower, B/Y upper, the stick, the thumb rest, or none. */
export function thumbOn(b: PadLike["buttons"]): "lower" | "upper" | "stick" | "rest" | "up" {
  const on = (i: number) => !!b[i] && (!!b[i]!.touched || b[i]!.pressed);
  if (on(4)) return "lower";
  if (on(5)) return "upper";
  if (on(3)) return "stick";
  if (on(6)) return "rest";
  return "up";
}

/** The artist's look: see-through, with a rim that glows at the edges as they turn away. */
function rimMaterial(o: { color: number; rim: number; opacity: number; rimPower: number; vertexAlpha?: boolean }): THREE.MeshPhongMaterial {
  const m = new THREE.MeshPhongMaterial({ color: o.color, transparent: true, opacity: o.opacity, depthWrite: false, shininess: 60, specular: 0x334455, vertexColors: !!o.vertexAlpha, side: THREE.FrontSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.rimColor = { value: new THREE.Color(o.rim) };
    s.uniforms.rimPower = { value: o.rimPower };
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 rimColor;\nuniform float rimPower;")
      .replace(
        "#include <opaque_fragment>",
        `
        float fr = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), rimPower);
        float seen = clamp(diffuseColor.a * 3.0, 0.0, 1.0);
        outgoingLight = mix(outgoingLight, rimColor, fr * seen);
        diffuseColor.a = clamp(diffuseColor.a * (1.0 + 1.5 * fr), 0.0, 1.0);
        #include <opaque_fragment>`,
      );
  };
  return m;
}

type Part = { value: THREE.Object3D; min: THREE.Object3D; max: THREE.Object3D };
const press = (part: Part | undefined, t: number) => {
  if (!part) return;
  part.value.position.lerpVectors(part.min.position, part.max.position, t);
  part.value.quaternion.slerpQuaternions(part.min.quaternion, part.max.quaternion, t);
};

const HELD_NOTHING: readonly never[] = [];

/** The clips a thumb presses and rides the stick by, the pressed ones in the order of `ThumbPoses.pressed`. */
const THUMB_NEW: readonly string[] = ["thumb-stick-pressed", "thumb-lower-pressed", "thumb-upper-pressed", "thumb-stick-ride"];
/** The clip such a thumb is moved by, made here. */
const THUMB_OWN = "thumb-own";

/**
 * The thumb's poses out of a hand's clips, and a clip that has them written into it; null where the file has none of the
 * new ones, or moves the thumb by other bones than four that are each placed and turned.
 */
function thumbPoses(clips: readonly THREE.AnimationClip[]): { poses: ThumbPoses; clipOf(pose: Float32Array): THREE.AnimationClip } | null {
  const named = (n: string) => clips.find((c) => c.name === n) ?? null;
  if (!THUMB_NEW.some(named)) return null;
  const bones = (named("thumb-stick")?.tracks ?? []).filter((t) => t.name.endsWith(".position")).map((t) => t.name.slice(0, -".position".length));
  if (bones.length !== THUMB_BONES) return null;
  /** `keys` poses of a clip, a second apart from its start; null where it lacks a bone, or is shorter than that. */
  const read = (n: string, keys = 1): Float32Array | null => {
    const clip = named(n);
    if (!clip || Math.round(clip.duration) < keys - 1) return null;
    const out = new Float32Array(keys * THUMB_POSE);
    for (let b = 0; b < THUMB_BONES; b++)
      for (const [part, at] of [["position", 0], ["quaternion", 3]] as const) {
        const track = clip.tracks.find((t) => t.name === `${bones[b]}.${part}`);
        if (!track) return null;
        const reader = (track as unknown as { createInterpolant(): { evaluate(t: number): ArrayLike<number> } }).createInterpolant();
        for (let k = 0; k < keys; k++) out.set(Array.from(reader.evaluate(k)), k * THUMB_POSE + b * 7 + at);
      }
    return out;
  };
  const touching = THUMB_ON.map((n) => read(`thumb-${n}`));
  if (touching.some((p) => !p)) return null;
  const poses: ThumbPoses = { touching: touching as Float32Array[], ride: read("thumb-stick-ride", THUMB_RIDE_SIDE ** 2), pressed: THUMB_NEW.slice(0, 3).map((n) => read(n)) };
  if (!poses.ride && poses.pressed.every((p) => !p)) return null;
  // Each track's one key is a part of the pose itself, so what is written there is what the mixer reads.
  const clipOf = (pose: Float32Array) =>
    new THREE.AnimationClip(
      THUMB_OWN,
      0,
      bones.flatMap((n, b) => [
        new THREE.VectorKeyframeTrack(`${n}.position`, [0], pose.subarray(b * 7, b * 7 + 3) as never, THREE.InterpolateDiscrete),
        new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, [0], pose.subarray(b * 7 + 3, b * 7 + 7) as never, THREE.InterpolateDiscrete),
      ]),
    );
  return { poses, clipOf };
}

type Loaded = { scene: THREE.Group; animations: THREE.AnimationClip[] };
// The kit's own loader, already in every world's script for items and own models: the hands add none of their own.
let loader: GLTFLoader | null = null;
const handBytes = new Map<string, Promise<ArrayBuffer | null>>();
const loadGlb = async (url: string): Promise<Loaded> => {
  const early = await handBytes.get(url);
  handBytes.delete(url);
  loader ??= new GLTFLoader();
  return (await (early ? loader.parseAsync(early, "") : loader.loadAsync(url))) as unknown as Loaded;
};

/** What each hand is made of, in the world's `at`. */
const handFiles = (at: string, side: HeldSide): [string, string] => {
  const base = at.endsWith("/") ? at : `${at}/`;
  return [`${base}controller-${side}.glb`, `${base}hand-${side}.glb`];
};

/**
 * How long a controller whose hand is still under way is drawn as nothing, in ms: past it the kit's own drawing is
 * shown until the hand is there. With the time a hand's programs may take (`WARM.handsWithinMs`), nobody holds
 * nothing for more than a second.
 */
export const HAND_WAIT_MS = 1000 - WARM.handsWithinMs;

/**
 * Fetch the files of both hands ahead, for somebody who wears a headset but whose controllers haven't been told of yet.
 * The bytes alone, after everything the world itself is waiting for: nothing is made of them before `heldHand` asks, so
 * no picture is held up by them. One that fails is asked for again then.
 */
export function fetchHeldHands(at: string): void {
  if (typeof fetch !== "function") return;
  for (const side of ["left", "right"] as const) {
    if (made.has(heldKey(at, side))) continue;
    for (const url of handFiles(at, side))
      if (!handBytes.has(url)) handBytes.set(url, fetch(url, { priority: "low" }).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
  }
}

/** The two sides, as they come: each fetched once, for every world on this page. Null where it couldn't be. */
const made = new Map<string, Promise<HeldModel | null>>();
const heldKey = (at: string, side: HeldSide): string => `${at.endsWith("/") ? at : `${at}/`}|${side}`;

/**
 * The held hand and controller for `side`, from the world's `at` (where it serves the kit's hand files, for example
 * "/hands/kit/"). `finish` is given each mesh as it is made, so the kit draws it as it draws a hand (last, and not
 * aimed at). Null where the files couldn't be had: the kit's own drawing is kept then.
 */
export function heldHand(at: string, side: HeldSide, finish: (root: THREE.Object3D) => void): Promise<HeldModel | null> {
  const key = heldKey(at, side);
  let got = made.get(key);
  if (!got) {
    const [ctlAt, handAt] = handFiles(at, side);
    got = Promise.all([loadGlb(ctlAt), loadGlb(handAt)])
      .then(([ctl, hand]) => buildHeldHand(ctl, hand, side, finish))
      .catch(() => null);
    made.set(key, got);
  }
  return got;
}

/** The held hand and controller from their files: exported for tests. */
export function buildHeldHand(ctl: Loaded, hand: Loaded, side: HeldSide, finish: (root: THREE.Object3D) => void): HeldModel {
  const group = new THREE.Group();
  group.name = "nswp-held-hand";
  group.add(ctl.scene, hand.scene);
  // Their programs made between frames once they are on a hand, not inside a frame of the headset's first seconds.
  // Never for long: hands missing on entering a headset read as broken, so past WARM.handsWithinMs they are shown.
  holdUntilWarm(group, { withinMs: WARM.handsWithinMs });
  // The controller's look: made once for this side, and again for the pair of sides drawn together (held-pair.ts).
  const look = (at: THREE.Matrix4[]) => {
    const shell = rimMaterial({ color: 0xc8dcf2, rim: 0xe8fbff, opacity: 0.16, rimPower: 3.0 });
    const edges = new THREE.LineBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.55 });
    movedByPart(shell, at);
    movedByPart(edges, at);
    return { shell, edges };
  };
  const diagram = mergedController(ctl.scene, side, look);
  const shell = diagram.one.material as THREE.Material;
  const edges = diagram.lines.material as THREE.Material;
  const shellAlpha = shell.opacity, edgeAlpha = edges.opacity;
  let weight = 1, skinAlpha = 0.55;
  const skin = rimMaterial({ color: 0x3f86ff, rim: 0x9fe8ff, opacity: 0.55, rimPower: 2.2, vertexAlpha: true });
  hand.scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = skin;
    mesh.frustumCulled = false;
  });
  finish(group);
  // Both in the hands' last pass: the controller's edge lines with its shell, and the hand after the controller, so
  // the see-through hand is laid over the see-through shell it holds.
  ctl.scene.traverse((o) => {
    if ((o as THREE.LineSegments).isLineSegments && o.parent) o.renderOrder = o.parent.renderOrder;
  });
  hand.scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.renderOrder += 1;
  });
  const mixer = new THREE.AnimationMixer(hand.scene);
  const actions: Record<string, THREE.AnimationAction> = {};
  // The thumb of a hand whose file has it pressing or riding the stick: one action, whose numbers are the thumb's own.
  const found = thumbPoses(hand.animations);
  const thumb = found ? createHeldThumb(found.poses) : null;
  const thumbOwn = found && thumb ? found.clipOf(thumb.pose) : null;
  for (const clip of thumbOwn ? [...hand.animations.filter((c) => !THUMB_NEW.includes(c.name)), thumbOwn] : hand.animations) {
    const a = mixer.clipAction(clip);
    a.play();
    a.setEffectiveWeight(0);
    actions[clip.name] = a;
  }
  const node = (n: string) => ctl.scene.getObjectByName(n);
  const parts: Record<string, Part> = {};
  for (const v of ["xr_standard_trigger", "xr_standard_squeeze", "xr_standard_thumbstick", "xr_standard_thumbstick_xaxis", "xr_standard_thumbstick_yaxis", "a_button", "b_button", "x_button", "y_button"]) {
    const value = node(`${v}_pressed_value`);
    const min = node(`${v}_pressed_min`);
    const max = node(`${v}_pressed_max`);
    if (value && min && max) parts[v] = { value, min, max };
  }
  const w = (n: string, v: number) => actions[n]?.setEffectiveWeight(v);
  // The artist's grip clips, held at how far the grip closes rather than played.
  for (const [n, a] of Object.entries(actions)) if (n.startsWith("hand-")) a.paused = true;
  // The clips by kind, found once rather than every frame.
  const names = Object.keys(actions);
  const gripClips = names.filter((n) => n.startsWith("hand-"));
  const fingerClips = names.filter((n) => n.startsWith("index-") || n.startsWith("fingers-") || n.startsWith("thumb-"));
  const THUMBS = ["lower", "upper", "stick", "rest", "up"] as const;
  const thumbs = THUMBS.map((n) => actions[`thumb-${n}`] ?? null);
  const GRIPS = ["wrap", "pinch", "flat", "trigger"];
  // What the hand was last posed from: posed again from the same, it would come out the same, so it isn't (a still
  // controller is most frames). NaN at first, so the first pose is always made.
  const posedFrom = new Float64Array(9).fill(NaN);
  const from = new Float64Array(9);
  const lowerButton = parts.a_button ?? parts.x_button;
  const upperButton = parts.b_button ?? parts.y_button;
  let posedAt = 0;
  let holding: { pose: string; amount: number; clip: boolean } | null = null;
  const model: HeldModel = {
    group,
    guideWeight(amount) {
      weight = THREE.MathUtils.clamp(amount, 0, 1);
      diagram.fading = weight < 1;
      diagram.one.visible = hand.scene.visible = weight > 0;
      shell.opacity = shellAlpha * weight;
      edges.opacity = edgeAlpha * weight;
      skin.opacity = skinAlpha * weight;
    },
    palm: hand.scene.getObjectByName("palm") ?? null,
    get holding() {
      return holding ? { ...holding } : null;
    },
    get closed() {
      return holding !== null;
    },
    hold(grip) {
      ctl.scene.visible = !grip;
      holding = grip ? { pose: grip.pose, amount: Math.min(1, Math.max(0, grip.amount)), clip: !!actions[`hand-${grip.pose}-${side}`] } : null;
    },
    weights() {
      const out = Object.fromEntries(names.map((n) => [n, actions[n]!.getEffectiveWeight()]));
      if (!thumb || holding) return out;
      for (const n of THUMB_ON) out[`thumb-${n}`] = n === THUMB_ON[thumb.at] ? thumb.there : 0;
      found!.poses.pressed.forEach((p, k) => p && (out[THUMB_NEW[k]!] = thumb.pressed[k]!));
      return out;
    },
    pose(pad, solid = false, now = performance.now()) {
      // Editing can start or end with a still controller. Keep the baked wrist fade.
      skinAlpha = solid ? 1 : 0.55;
      skin.opacity = skinAlpha * weight;
      const b = pad?.buttons ?? HELD_NOTHING;
      const a = pad?.axes ?? HELD_NOTHING;
      const trigger = b[0]?.value ?? 0;
      const grip = b[1]?.value ?? 0;
      const x = a[2] ?? 0;
      const y = a[3] ?? 0;
      const since = Math.max(0, now - posedAt);
      posedAt = now;
      // Everything the pose below is made from: what it holds by while it holds a thing, else the controls.
      from.fill(0);
      if (holding) {
        from[0] = 1;
        from[1] = GRIPS.indexOf(holding.pose);
        from[2] = holding.amount;
      } else {
        from[1] = trigger;
        from[2] = grip;
        from[5] = x;
        from[6] = y;
        if (thumb) {
          thumb.read(b, x, y);
          from[3] = thumb.at;
          from[4] = thumb.want[0]!;
          from[7] = thumb.want[1]!;
          from[8] = thumb.want[2]!;
        } else {
          from[3] = THUMBS.indexOf(thumbOn(b));
          from[4] = b[3]?.pressed ? 1 : 0;
          from[7] = b[4]?.pressed ? 1 : 0;
          from[8] = b[5]?.pressed ? 1 : 0;
        }
      }
      let same = !(thumb && !holding && thumb.moving);
      for (let i = 0; i < 9; i++) if (from[i] !== posedFrom[i]) same = false;
      if (same) return;
      // Its first pose, and the first after holding a thing, it has at once: there is nowhere to come from.
      const settle = posedFrom[0] !== 0;
      posedFrom.set(from);
      w("hold", 1);
      for (const n of gripClips) w(n, 0);
      if (holding) {
        // Closed round what it holds, by its grip: the trigger, grip and thumb clips stand aside.
        for (const n of fingerClips) w(n, 0);
        const clip = actions[`hand-${holding.pose}-${side}`];
        if (clip) {
          clip.time = holding.amount * clip.getClip().duration;
          w(`hand-${holding.pose}-${side}`, 1);
        } else {
          w("fingers-squeezed", holding.amount);
          w("fingers-open", 1 - holding.amount);
          w("index-rest", 1);
          w("thumb-rest", 1);
        }
        mixer.update(0);
        return;
      }
      w("index-rest", 1 - trigger);
      w("index-pulled", trigger);
      w("fingers-open", 1 - grip);
      w("fingers-squeezed", grip);
      if (thumb) {
        thumb.step(since, settle);
        // Put away after holding a thing by it, where the file had no clip for its grip.
        w("thumb-rest", 0);
        w(THUMB_OWN, 1);
      } else for (let i = 0; i < THUMBS.length; i++) thumbs[i]?.setEffectiveWeight(i === from[3] ? 1 : 0);
      press(parts.xr_standard_trigger, trigger);
      press(parts.xr_standard_squeeze, grip);
      press(parts.xr_standard_thumbstick, thumb ? thumb.depth[0]! : from[4]!);
      press(parts.xr_standard_thumbstick_xaxis, (x + 1) / 2);
      press(parts.xr_standard_thumbstick_yaxis, (y + 1) / 2);
      press(lowerButton, thumb ? thumb.depth[1]! : from[7]!);
      press(upperButton, thumb ? thumb.depth[2]! : from[8]!);
      mixer.update(0);
    },
  };
  // Found from its group by what holds a thing in it (presence.ts), which sees the grip and not the input.
  group.userData.nswpHeldModel = model;
  return model;
}

/**
 * The controller's parts (its shell, trigger, squeeze, stick and buttons, each a mesh of the file's) drawn as one mesh,
 * and their edges as one set of lines: two draws a side for each eye, not twelve. The parts' own meshes stay where the
 * file has them, moved as before, and hidden. While both sides are shown, the two are drawn together (held-pair.ts):
 * two draws for each eye in all. The one mesh keeps each part's points as the file has them, with which
 * part each is; just before it is drawn it is given where each part is now, and the graphics card puts each point
 * there. So a part moving costs the script six matrices a draw, and nothing is written again.
 */
function mergedController(root: THREE.Object3D, side: HeldSide, look: HeldSideDrawn["look"]): HeldSideDrawn {
  const parts: THREE.Mesh[] = [];
  root.traverse((o) => (o as THREE.Mesh).isMesh && parts.push(o as THREE.Mesh));
  const pieces = parts.map((mesh) => ({ g: mesh.geometry, edges: ownEdges(mesh) ?? new THREE.EdgesGeometry(mesh.geometry, 35) }));
  const count = (g: THREE.BufferGeometry) => g.getAttribute("position").count;
  const points = pieces.reduce((n, p) => n + count(p.g), 0);
  const edgePoints = pieces.reduce((n, p) => n + count(p.edges), 0);
  const indices = pieces.reduce((n, p) => n + (p.g.index ? p.g.index.count : count(p.g)), 0);
  const position = new Float32Array(points * 3);
  const normal = new Float32Array(points * 3);
  const part = new Float32Array(points);
  const index = new (points > 65535 ? Uint32Array : Uint16Array)(indices);
  const linePosition = new Float32Array(edgePoints * 3);
  const linePart = new Float32Array(edgePoints);
  let from = 0;
  let i = 0;
  let edgeFrom = 0;
  pieces.forEach((p, k) => {
    const n = count(p.g);
    position.set((p.g.getAttribute("position") as THREE.BufferAttribute).array as Float32Array, from * 3);
    normal.set((p.g.getAttribute("normal") as THREE.BufferAttribute).array as Float32Array, from * 3);
    part.fill(k, from, from + n);
    if (p.g.index) for (let j = 0; j < p.g.index.count; j++) index[i++] = from + p.g.index.getX(j);
    else for (let j = 0; j < n; j++) index[i++] = from + j;
    linePosition.set((p.edges.getAttribute("position") as THREE.BufferAttribute).array as Float32Array, edgeFrom * 3);
    linePart.fill(k, edgeFrom, edgeFrom + count(p.edges));
    from += n;
    edgeFrom += count(p.edges);
    p.edges.dispose();
  });
  root.traverse((o) => (o as THREE.LineSegments).isLineSegments && (o.visible = false));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute("heldPart", new THREE.BufferAttribute(part, 1));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  const lines = new THREE.BufferGeometry();
  lines.setAttribute("position", new THREE.BufferAttribute(linePosition, 3));
  lines.setAttribute("heldPart", new THREE.BufferAttribute(linePart, 1));
  // Where each part is now, in the controller's own space: the same few matrices for its shell and its edges.
  const at = parts.map(() => new THREE.Matrix4());
  const toRoot = new THREE.Matrix4();
  const place = () => {
    toRoot.copy(root.matrixWorld).invert();
    parts.forEach((p, k) => at[k]!.multiplyMatrices(toRoot, p.matrixWorld));
  };
  const { shell, edges: edgeLook } = look(at);
  const one = new THREE.Mesh(geometry, shell);
  one.name = "nswp-held-controller";
  one.userData.nswpHeldParts = at;
  // It moves with the grip and a few millimetres more where a button goes down: never left out of view by a bound.
  one.frustumCulled = false;
  const edges = new THREE.LineSegments(lines, edgeLook);
  edges.frustumCulled = false;
  // Asked just before each is drawn, once the frame's matrices are worked out: the parts' places now.
  const drawn: HeldSideDrawn = { side, one, lines: edges, parts, look };
  one.onBeforeRender = (_renderer, scene) => {
    place();
    // Listed with its scene, so that while both sides are shown they are drawn together (held-pair.ts).
    heldSideDrawn(scene, drawn);
  };
  edges.onBeforeRender = place;
  one.add(edges);
  for (const p of parts) p.visible = false;
  root.add(one);
  root.updateMatrixWorld(true);
  place();
  return drawn;
}

/**
 * A part's edges as its file gives them: lines beside it in the same mesh (the shell and the stick, made plainer by
 * scripts/plainer-controllers.mjs, keep the edges of their full shapes so). Their points are in the part's own space.
 * Null where the file has none: they are worked out from the part's shape then.
 */
function ownEdges(mesh: THREE.Mesh): THREE.BufferGeometry | null {
  const lines = mesh.parent?.children.find((o) => (o as THREE.LineSegments).isLineSegments && o.position.equals(mesh.position) && o.quaternion.equals(mesh.quaternion) && o.scale.equals(mesh.scale)) as THREE.LineSegments | undefined;
  if (!lines) return null;
  const edges = new THREE.BufferGeometry();
  edges.setAttribute("position", lines.geometry.getAttribute("position"));
  return edges;
}

/** A material whose points are each moved by its part's matrix (`heldPart`, `at`), on the graphics card. */
function movedByPart(m: THREE.Material, at: THREE.Matrix4[]): void {
  const before = m.onBeforeCompile.bind(m);
  m.onBeforeCompile = (s, r) => {
    before(s, r);
    s.uniforms.heldAt = { value: at };
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\nattribute float heldPart;\nuniform mat4 heldAt[${at.length}];`)
      .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nobjectNormal = mat3(heldAt[int(heldPart + 0.5)]) * objectNormal;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed = (heldAt[int(heldPart + 0.5)] * vec4(transformed, 1.0)).xyz;");
  };
  m.customProgramCacheKey = () => `nswp-held-parts-${at.length}-${m.type}`;
}

/** The held hand on a grip, where one is drawn there. */
export function heldModelOn(grip: THREE.Object3D | null): HeldModel | null {
  const group = grip?.children.find((c) => c.name === "nswp-held-hand");
  return (group?.userData.nswpHeldModel as HeldModel | undefined) ?? null;
}
