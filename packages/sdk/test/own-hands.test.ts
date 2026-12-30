/** The visitor's own hands on what they hold: they lie where the fit says, follow the item, and never move it. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createOwnHands, OWN_HANDS_LAYER, type HeldByMe } from "../src/own-hands.js";
import { itemLight } from "../src/item-light.js";
import { BENDS, ELBOWS, HOLDS } from "../src/own-hands-fits.js";
import { armOf, between, CHAIN, HAND_LOOKS, holdFor, jointsOf, mirrored, wristOf } from "../src/own-hands-pose.js";

/** A file without its pictures: Node has nothing to open them with. */
const load = async (name: string): Promise<THREE.Object3D> => {
  const b = readFileSync(new URL(`../assets/own-hands/${name}.glb`, import.meta.url));
  const long = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + long).toString("utf8"));
  for (const k of ["images", "textures", "samplers", "materials"]) delete json[k];
  delete json.meshes[0].primitives[0].material;
  let text = JSON.stringify(json);
  text += " ".repeat((4 - (text.length % 4)) % 4);
  const out = Buffer.concat([b.subarray(0, 20), Buffer.from(text), b.subarray(20 + long)]);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(text.length, 12);
  return (await new GLTFLoader().parseAsync(out.buffer.slice(out.byteOffset, out.byteOffset + out.length) as ArrayBuffer, "")).scene;
};
const rifle = HOLDS[0]!;
const grips = rifle.grips.map((at) => ({ at }));

function held(): HeldByMe & { camera: THREE.PerspectiveCamera } {
  const camera = new THREE.PerspectiveCamera(70, 1.6, 0.05, 500);
  const model = new THREE.Group();
  model.position.set(0.108003, -0.329621, -0.37078);
  model.rotation.set(0.01, 0.03, 0);
  model.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.27, 0.88), new THREE.MeshStandardMaterial()));
  camera.add(model);
  return { camera, model, size: rifle.size, grips, side: "right" };
}
const settle = async (): Promise<void> => { for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0)); };
const meshes = (o: THREE.Object3D): THREE.SkinnedMesh[] => { const all: THREE.SkinnedMesh[] = []; o.traverse((x) => { if ((x as THREE.SkinnedMesh).isSkinnedMesh) all.push(x as THREE.SkinnedMesh); }); return all; };

describe("the holds", () => {
  it("are found by the item's size and grips, and nothing else is given hands", () => {
    expect(holdFor(rifle.size, grips)).toBe(rifle);
    expect(holdFor([0.2, 0.3, 0.2], grips)).toBeNull();
    expect(holdFor(rifle.size, grips.slice(0, 1))).toBeNull();
    expect(holdFor(rifle.size, [{ at: [0.036, 0.09, 0.221] }, grips[1]!])).toBeNull();
  });
  it("say every bend of both hands for every glove, and only the first finger goes to the trigger", () => {
    for (const look of HAND_LOOKS) {
      const { grip, trigger, fore } = rifle.looks[look];
      for (const p of [grip, trigger, fore]) {
        expect(p.bends).toHaveLength(BENDS.length);
        expect(Math.hypot(...p.turn)).toBeCloseTo(1, 4);
      }
      expect(trigger.at).toEqual(grip.at);
      expect(trigger.turn).toEqual(grip.turn);
      grip.bends.forEach((v, i) => { if (!BENDS[i]!.startsWith("index")) expect(trigger.bends[i]).toBe(v); });
      expect(between(grip, trigger, 0)).toBe(grip);
      expect(between(grip, trigger, 1)).toBe(trigger);
    }
  });
});

describe("the files", () => {
  it("hold the kit's joints, and keep to what a pair may weigh and cost", async () => {
    const size = (n: string): number => readFileSync(new URL(`../assets/own-hands/${n}.glb`, import.meta.url)).length;
    const sleeve = meshes(await load("sleeve"))[0]!;
    expect(size("sleeve")).toBeLessThanOrEqual(500_000);
    for (const look of HAND_LOOKS) {
      const file = await load(`glove-${look}`);
      const mesh = meshes(file)[0]!;
      expect(mesh.skeleton.bones.map((b) => b.name).sort()).toEqual(["wrist", "forearm", ...CHAIN.map(([j]) => j)].sort());
      expect(file.getObjectByName("palm")?.parent?.name).toBe("wrist");
      expect(size(`glove-${look}`)).toBeLessThanOrEqual(1_000_000);
      expect((mesh.geometry.index!.count / 3) * 2).toBeLessThanOrEqual(8000);
      expect(2 * (mesh.skeleton.bones.length + sleeve.skeleton.bones.length)).toBeLessThanOrEqual(48);
    }
  });
});

describe("the hands", () => {
  it("lie on the rifle: the skin of the fingertips where the fit put it, on both sides", async () => {
    const h = held();
    const hands = createOwnHands(h.camera, { at: "", load });
    hands.place(h);
    await settle();
    hands.place(h);
    h.camera.updateMatrixWorld(true);
    const inItem = h.model.matrixWorld.clone().invert();
    const tip = (side: string, name: string): THREE.Vector3 => {
      const m = meshes(hands.object).find((x) => x.name.includes("glove") && x.name.endsWith(side))!;
      return new THREE.Vector3().setFromMatrixPosition(m.skeleton.bones.find((b) => b.name === name)!.matrixWorld).applyMatrix4(inItem);
    };
    // The first finger along the guard on the rifle's right; the left hand's fingers up its right side, its thumb on the left.
    expect(tip("right", "index-finger-phalanx-distal").x).toBeGreaterThan(0.02);
    expect(tip("left", "middle-finger-phalanx-distal").x).toBeGreaterThan(0.02);
    expect(tip("left", "thumb-phalanx-distal").x).toBeLessThan(-0.01);
    hands.finger(1);
    hands.place(h);
    h.camera.updateMatrixWorld(true);
    const on = tip("right", "index-finger-phalanx-distal");
    expect(on.z).toBeLessThan(0.16);
    expect(Math.abs(on.y - 0.117)).toBeLessThan(0.012);
  });
  it("carry the fore-end from below: the palm up, the wrist bent back, every finger bent, and clear of the lamp", async () => {
    const h = held();
    h.model.updateMatrix();
    const way = new THREE.Vector3(...ELBOWS.front).transformDirection(h.model.matrix.clone().invert());
    way.x = -way.x;
    for (const look of HAND_LOOKS) {
      const pose = rifle.looks[look].fore;
      const wrist = wristOf(pose);
      const z = new THREE.Vector3().setFromMatrixColumn(wrist, 2);
      expect(new THREE.Vector3().setFromMatrixColumn(wrist, 1).y).toBeLessThan(-0.85);
      const bent = THREE.MathUtils.radToDeg(z.angleTo(new THREE.Vector3().setFromMatrixColumn(armOf(wrist, way, new THREE.Matrix4()), 2)));
      expect(bent).toBeGreaterThan(40);
      expect(bent).toBeLessThan(60);
      for (const f of ["index", "middle", "ring", "pinky"]) for (const k of ["bend", "mid", "end"]) expect(pose.bends[(BENDS as readonly string[]).indexOf(`${f}.${k}`)]).toBeGreaterThan(15);
      const file = await load(`glove-${look}`);
      file.updateMatrixWorld(true);
      const rest = new Map<string, THREE.Matrix4>();
      file.traverse((o) => rest.set(o.name, o.matrixWorld.clone()));
      for (const m of jointsOf(pose.bends, rest).values()) expect(new THREE.Vector3().setFromMatrixPosition(m).applyMatrix4(wrist).z).toBeGreaterThan(-0.15);
    }
  });
  it("never move the item, whichever gloves are put on and whatever its place", async () => {
    const h = held();
    const hands = createOwnHands(h.camera, { at: "", load });
    hands.place(h);
    await settle();
    for (const look of [...HAND_LOOKS, "work" as const]) {
      const was = [h.model.position.clone(), h.model.quaternion.clone(), h.model.scale.clone(), h.model.parent, h.model.children.length] as const;
      await hands.wear(look);
      await settle();
      hands.finger(0.5);
      hands.place(h);
      expect(hands.look).toBe(look);
      expect(h.model.position.distanceTo(was[0])).toBeLessThan(1e-9);
      expect(h.model.quaternion.angleTo(was[1])).toBeLessThan(1e-6);
      expect(h.model.scale.equals(was[2])).toBe(true);
      expect(h.model.parent).toBe(was[3]);
      expect(h.model.children).toHaveLength(was[4]);
      // Four meshes and no more, whatever was worn before.
      expect(meshes(hands.object)).toHaveLength(4);
    }
    let inside = false;
    h.model.traverse((o) => { if (o === hands.object) inside = true; });
    hands.object.traverse((o) => { if (o === h.model) inside = true; });
    expect(inside).toBe(false);
  });
  it("are drawn in the visitor's own view only: not in a ray's way, in no shadow, in no other camera", async () => {
    const h = held();
    const hands = createOwnHands(h.camera, { at: "", load });
    hands.place(h);
    await settle();
    hands.place(h);
    const all = meshes(hands.object);
    expect(all).toHaveLength(4);
    const other = new THREE.PerspectiveCamera();
    for (const m of all) {
      expect(m.castShadow).toBe(false);
      expect(m.userData.nswpNoLampShadow).toBe(true);
      expect(m.receiveShadow).toBe(true);
      expect(m.layers.test(h.camera.layers)).toBe(true);
      expect(m.layers.test(other.layers)).toBe(false);
      expect(m.layers.isEnabled(OWN_HANDS_LAYER)).toBe(true);
    }
    h.camera.updateMatrixWorld(true);
    const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0.1, -0.2, -0.4).normalize());
    ray.layers.enableAll();
    expect(ray.intersectObject(hands.object, true)).toHaveLength(0);
  });
  it("take the light of the place as the item in them does", async () => {
    const h = held();
    const hands = createOwnHands(h.camera, { at: "", load });
    hands.place(h);
    await settle();
    itemLight();
    for (const m of meshes(hands.object)) expect((m.material as THREE.Material).customProgramCacheKey()).toContain("nswp-item-light");
  });
  it("aren't there with nothing held, in a headset, or on what they were not fitted to, and then fetch nothing", async () => {
    const h = held();
    let asked = 0;
    const hands = createOwnHands(h.camera, { at: "", load: (n) => (asked++, load(n)) });
    hands.place(null);
    hands.place({ ...h, size: [0.2, 0.2, 0.2] });
    await settle();
    expect(asked).toBe(0);
    expect(hands.shown).toBe(false);
    hands.place(h);
    await settle();
    hands.place(null);
    expect(hands.object.visible).toBe(false);
    h.camera.remove(h.model);
    hands.place(h);
    expect(hands.object.visible).toBe(false);
  });
});

describe("a mirror", () => {
  it("is its own way back, and keeps a turn a turn", () => {
    const m = wristOf(rifle.looks.work.fore);
    const two = mirrored(mirrored(m.clone()));
    m.elements.forEach((v, i) => expect(two.elements[i]).toBeCloseTo(v, 12));
    expect(mirrored(m.clone()).determinant()).toBeCloseTo(1, 5);
  });
  it("starts from the file's own joints with no bend at all", async () => {
    const file = await load("glove-work");
    file.updateMatrixWorld(true);
    const rest = new Map<string, THREE.Matrix4>();
    file.traverse((o) => rest.set(o.name, o.matrixWorld.clone()));
    const flat = jointsOf(BENDS.map(() => 0), rest);
    for (const [j] of CHAIN) flat.get(j)!.elements.forEach((v, i) => expect(v).toBeCloseTo(rest.get(j)!.elements[i]!, 5));
  });
});
