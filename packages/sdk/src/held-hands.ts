/**
 * The kit's held hands: a see-through blue hand holding a see-through controller, for each side, in a headset with a
 * Quest's controllers (docs/backlog/hands-in-a-headset.md, part 2). Made by the 3D artist for the owner (bitportal-art
 * c30f660; packages/sdk/assets/hands/PROVENANCE.md), authored in WebXR grip space, so each goes straight onto its
 * controller's grip. The owner, 2026-11-25: "Use the live game as the testing ground. Ill let you know if they feel
 * off".
 *
 * Carried with the kit and served by the world itself, beside the kit's sounds (`hands/kit/`), never fetched from
 * anyone else while someone plays. Fetched once, on the first controller that is a Quest's, so a visitor on a flat
 * screen fetches none of it.
 *
 * The hand's clips are moved as the artist named them: `hold`, `index-rest`/`index-pulled` by the trigger,
 * `fingers-open`/`fingers-squeezed` by the grip, and one of `thumb-lower`, `-upper`, `-stick`, `-rest` or `-up` by
 * which control the thumb is on. The controller's trigger, grip, buttons and stick move by its own parts, as the
 * WebXR Input Profiles code moves them. Not part of the package's entries.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { PadLike } from "./actions.js";

export type HeldSide = "left" | "right";

/** A Quest's controllers, by the profile ids a headset gives them: the ones these hands are made for. */
export function wantsHeldHands(profiles: readonly string[] | undefined): boolean {
  return !!profiles && profiles.some((p) => /^(meta-quest-|oculus-touch)/.test(p));
}

export interface HeldModel {
  /** The hand and its controller, in grip space. */
  readonly group: THREE.Group;
  /** Move them as the controller is held now. */
  pose(pad: PadLike | null | undefined): void;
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

type Loaded = { scene: THREE.Group; animations: THREE.AnimationClip[] };
// The kit's own loader, already in every world's script for items and own models: the hands add none of their own.
let loader: GLTFLoader | null = null;
const loadGlb = (url: string): Promise<Loaded> => (loader ??= new GLTFLoader()).loadAsync(url) as unknown as Promise<Loaded>;

/** The two sides, as they come: each fetched once, for every world on this page. Null where it couldn't be. */
const made = new Map<string, Promise<HeldModel | null>>();

/**
 * The held hand and controller for `side`, from the world's `at` (where it serves the kit's hand files, for example
 * "/hands/kit/"). `finish` is given each mesh as it is made, so the kit draws it as it draws a hand (last, and not
 * aimed at). Null where the files couldn't be had: the kit's own drawing is kept then.
 */
export function heldHand(at: string, side: HeldSide, finish: (root: THREE.Object3D) => void): Promise<HeldModel | null> {
  const base = at.endsWith("/") ? at : `${at}/`;
  const key = `${base}|${side}`;
  let got = made.get(key);
  if (!got) {
    got = Promise.all([loadGlb(`${base}controller-${side}.glb`), loadGlb(`${base}hand-${side}.glb`)])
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
  const edges = new THREE.LineBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.55 });
  const shell = rimMaterial({ color: 0xc8dcf2, rim: 0xe8fbff, opacity: 0.16, rimPower: 3.0 });
  const follow = mergedController(ctl.scene, shell, edges);
  hand.scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = rimMaterial({ color: 0x3f86ff, rim: 0x9fe8ff, opacity: 0.55, rimPower: 2.2, vertexAlpha: true });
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
  for (const clip of hand.animations) {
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
  let holding: { pose: string; amount: number; clip: boolean } | null = null;
  const model: HeldModel = {
    group,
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
    pose(pad) {
      const b = pad?.buttons ?? [];
      const a = pad?.axes ?? [];
      const trigger = b[0]?.value ?? 0;
      const grip = b[1]?.value ?? 0;
      const thumb = thumbOn(b);
      w("hold", 1);
      for (const n of Object.keys(actions)) if (n.startsWith("hand-")) w(n, 0);
      if (holding) {
        // Closed round what it holds, by its grip: the trigger, grip and thumb clips stand aside.
        for (const n of Object.keys(actions)) if (n.startsWith("index-") || n.startsWith("fingers-") || n.startsWith("thumb-")) w(n, 0);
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
      for (const n of Object.keys(actions)) if (n.startsWith("thumb-")) w(n, n === `thumb-${thumb}` ? 1 : 0);
      press(parts.xr_standard_trigger, trigger);
      press(parts.xr_standard_squeeze, grip);
      press(parts.xr_standard_thumbstick, b[3]?.pressed ? 1 : 0);
      press(parts.xr_standard_thumbstick_xaxis, ((a[2] ?? 0) + 1) / 2);
      press(parts.xr_standard_thumbstick_yaxis, ((a[3] ?? 0) + 1) / 2);
      const lower = parts.a_button ? "a_button" : "x_button";
      const upper = parts.b_button ? "b_button" : "y_button";
      press(parts[lower], b[4]?.pressed ? 1 : 0);
      press(parts[upper], b[5]?.pressed ? 1 : 0);
      follow();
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
 * file has them, moved as before, and hidden; the one mesh follows them, rewriting a part's points only when it has
 * moved. Returns that following, to be done after the parts are moved.
 */
function mergedController(root: THREE.Object3D, shell: THREE.Material, edgeLook: THREE.LineBasicMaterial): () => void {
  root.updateMatrixWorld(true);
  const parts: { mesh: THREE.Mesh; from: number; points: THREE.BufferAttribute; normals: THREE.BufferAttribute; edgeFrom: number; edges: THREE.BufferAttribute; at: THREE.Matrix4 }[] = [];
  let points = 0;
  let indices = 0;
  let edgePoints = 0;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const g = mesh.geometry;
    const edges = new THREE.EdgesGeometry(g, 35).getAttribute("position") as THREE.BufferAttribute;
    parts.push({ mesh, from: points, points: g.getAttribute("position") as THREE.BufferAttribute, normals: g.getAttribute("normal") as THREE.BufferAttribute, edgeFrom: edgePoints, edges, at: new THREE.Matrix4().set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0) });
    points += g.getAttribute("position").count;
    indices += g.index ? g.index.count : g.getAttribute("position").count;
    edgePoints += edges.count;
  });
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(points * 3), 3);
  const normal = new THREE.BufferAttribute(new Float32Array(points * 3), 3);
  const index = new (points > 65535 ? Uint32Array : Uint16Array)(indices);
  let i = 0;
  for (const p of parts) {
    const g = p.mesh.geometry;
    if (g.index) for (let k = 0; k < g.index.count; k++) index[i++] = p.from + g.index.getX(k);
    else for (let k = 0; k < p.points.count; k++) index[i++] = p.from + k;
  }
  geometry.setAttribute("position", position.setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute("normal", normal.setUsage(THREE.DynamicDrawUsage));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  const lines = new THREE.BufferGeometry();
  const linePosition = new THREE.BufferAttribute(new Float32Array(edgePoints * 3), 3).setUsage(THREE.DynamicDrawUsage);
  lines.setAttribute("position", linePosition);
  const one = new THREE.Mesh(geometry, shell);
  one.name = "nswp-held-controller";
  // It moves with the grip and a few millimetres more where a button goes down: never left out of view by a stale bound.
  one.frustumCulled = false;
  const edges = new THREE.LineSegments(lines, edgeLook);
  edges.frustumCulled = false;
  one.add(edges);
  for (const p of parts) p.mesh.visible = false;
  root.add(one);
  const toRoot = new THREE.Matrix4();
  const at = new THREE.Matrix4();
  const turn = new THREE.Matrix3();
  const v = new THREE.Vector3();
  const follow = () => {
    root.updateMatrixWorld(true);
    toRoot.copy(root.matrixWorld).invert();
    let moved = false;
    for (const p of parts) {
      at.multiplyMatrices(toRoot, p.mesh.matrixWorld);
      let same = true;
      for (let k = 0; k < 16 && same; k++) same = Math.abs(at.elements[k]! - p.at.elements[k]!) < 1e-7;
      if (same) continue;
      p.at.copy(at);
      moved = true;
      turn.getNormalMatrix(at);
      for (let k = 0; k < p.points.count; k++) {
        v.fromBufferAttribute(p.points, k).applyMatrix4(at);
        position.setXYZ(p.from + k, v.x, v.y, v.z);
        v.fromBufferAttribute(p.normals, k).applyMatrix3(turn).normalize();
        normal.setXYZ(p.from + k, v.x, v.y, v.z);
      }
      for (let k = 0; k < p.edges.count; k++) {
        v.fromBufferAttribute(p.edges, k).applyMatrix4(at);
        linePosition.setXYZ(p.edgeFrom + k, v.x, v.y, v.z);
      }
    }
    if (!moved) return;
    position.needsUpdate = true;
    normal.needsUpdate = true;
    linePosition.needsUpdate = true;
  };
  follow();
  geometry.computeBoundingSphere();
  lines.computeBoundingSphere();
  return follow;
}

/** The held hand on a grip, where one is drawn there. */
export function heldModelOn(grip: THREE.Object3D | null): HeldModel | null {
  const group = grip?.children.find((c) => c.name === "nswp-held-hand");
  return (group?.userData.nswpHeldModel as HeldModel | undefined) ?? null;
}
