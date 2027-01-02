/** The visitor's own hands on what they hold: they lie where the fit says, follow the item, and never move it. */
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createOwnHands, OWN_HANDS_LAYER, type HeldByMe } from "../src/own-hands.js";
import { HOLDS } from "../src/own-hands-fits.js";
import { openCover, handWrist, handFit } from "../src/hand-contact.js";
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
function visible(root:THREE.Object3D) {
  const meshes:THREE.SkinnedMesh[]=[];
  root.traverseVisible(o=>{if(o instanceof THREE.SkinnedMesh)meshes.push(o);});
  return meshes;
}

describe("first person gloves",()=>{
  it("follows the local item with two desktop gloves, only the holding glove in XR and no sleeves",async()=>{
    const h=held(), hands=createOwnHands(h.camera,{at:"",load});
    await hands.wear("work");
    h.model.updateMatrix();
    const before=h.model.matrix.clone();
    hands.place(h);
    await vi.waitFor(()=>expect(visible(hands.object)).toHaveLength(2));
    const controller=new THREE.Group();
    controller.position.set(.12,.35,-.21);
    controller.add(h.model);
    controller.updateMatrix();
    const tracked=controller.matrix.clone();
    for(const side of ["left","right"] as const){
      hands.place({...h,tracked:true,side},1/72);
      controller.updateMatrixWorld(true);
      const gloves=visible(hands.object);
      expect(gloves).toHaveLength(1);
      const glove=gloves[0]!;
      expect(glove.name.endsWith(side)).toBe(true);
      expect(glove.skeleton.bones.length).toBe(21);
      expect(glove.matrixWorld.determinant()).toBeCloseTo(1);
      expect(glove.layers.isEnabled(OWN_HANDS_LAYER)).toBe(true);
      expect(h.model.matrix.equals(before)).toBe(true);
      expect(controller.matrix.equals(tracked)).toBe(true);
      expect(hands.object.parent).toBe(controller);
    }
    hands.place(null);
    expect(hands.shown).toBe(false);
    hands.dispose();
    expect(hands.object.parent).toBeNull();
    expect(h.camera.layers.isEnabled(OWN_HANDS_LAYER)).toBe(false);
  });
  it("rejects a missing palm without displacing an existing glove",async()=>{
    const h=held();
    const hands=createOwnHands(h.camera,{at:"",async load(name){
      const file=await load("glove-work");
      if(name!=="glove-work")file.getObjectByName("palm")!.removeFromParent();
      return file;
    }});
    await hands.wear("work");
    hands.place(h);
    await vi.waitFor(()=>expect(visible(hands.object)).toHaveLength(2));
    const right=visible(hands.object)[0]!;
    await hands.wear("bulky");
    expect(hands.look).toBe("work");
    expect(visible(hands.object)[0]).toBe(right);
    hands.dispose();
  });
  it("leaves a missing skin usable without retrying every frame",async()=>{
    const h=held();
    let calls=0;
    const hands=createOwnHands(h.camera,{at:"",async load(){calls++;throw Error("offline");}});
    await hands.wear("work");
    for(let i=0;i<10;i++){hands.place(h);await Promise.resolve();}
    expect(calls).toBe(1);
    expect(hands.shown).toBe(false);
    expect(h.model.visible).toBe(true);
    hands.dispose();
  });
});

describe("local reusable grips", () => {
  it("holds a generic handle by the same logical palm across rigs and sides, with optional sleeves only on desktop", async () => {
    const h = held(), calls: string[] = [];
    const hands = createOwnHands(h.camera, { at: "", sleeves: true, load(name) { calls.push(name); return load(name); } });
    const grip = { at: [.02,.076,.048], palm: [-1,0,0], fingers: [0,0,-1], close: "wrap" as const, closed: .6 };
    const item = { ...h, grips: [grip] };
    const palm = (await load("glove-work")).getObjectByName("palm")!.position;
    h.model.updateMatrix();
    const before = h.model.matrix.clone();
    for (const look of ["work", "bulky", "bare"] as const) {
      await hands.wear(look);
      expect(hands.look).toBe(look);
      for (const side of ["left", "right"] as const) {
        hands.place({ ...item, side, tracked: true });
        await vi.waitFor(() => expect(hands.visible(side)).toBe(true));
        const [mesh] = visible(hands.object);
        expect(visible(hands.object)).toHaveLength(1);
        const geometry = mesh!.geometry, positions = geometry.getAttribute("position");
        const ring = look === "bare" ? 20 : 28;
        expect(geometry.index!.count / 3).toBe((look === "bare" ? 3084 : 3885) + ring);
        const center = positions.count - 1;
        const v = (i: number) => new THREE.Vector3().fromBufferAttribute(positions, geometry.index!.getX(i));
        for (let i = geometry.index!.count - 3 * ring; i < geometry.index!.count; i += 3) {
          expect(geometry.index!.getX(i)).toBe(center);
          expect(v(i + 1).sub(v(i)).cross(v(i + 2).sub(v(i))).z).toBeGreaterThan(0);
        }
        const wrist = mesh!.parent!.matrix;
        const sign = side === "left" ? -1 : 1;
        const point = new THREE.Vector3(sign * palm.x, palm.y, palm.z).applyMatrix4(wrist);
        expect(point.distanceTo(new THREE.Vector3(sign * .02,.076,.048))).toBeLessThan(.0001);
        expect(wrist.determinant()).toBeCloseTo(1);
        expect(h.model.matrix.equals(before)).toBe(true);
      }
    }
    expect(calls).not.toContain("sleeve");
    await vi.waitFor(() => {
      hands.place(item);
      expect(visible(hands.object)).toHaveLength(2);
    });
    expect(visible(hands.object).some(m => m.skeleton.bones.length === 2)).toBe(true);
    hands.place({ ...item, tracked: true });
    expect(visible(hands.object)).toHaveLength(1);
    hands.sleeves = false;
    hands.place(item);
    expect(visible(hands.object)).toHaveLength(1);
    expect(calls.filter(n => n === "sleeve")).toHaveLength(1);
    hands.dispose();
  });

  it("follows a moving latch by its pinch midpoint, seeks through a glove swap and releases to support on cancel", async () => {
    const h = held(), hands = createOwnHands(h.camera, { at: "", load });
    const cover = new THREE.Group(), latch = new THREE.Group();
    h.model.add(cover);
    cover.add(latch);
    cover.position.set(.01,.202,-.084);
    latch.position.set(0,.015,.172);
    const contact = { node: latch, at: [.01,0,.015], progress: .55 };
    const item = { ...h, grips: [{at:[0,.09,.06]}, {at:[0,.09,-.06]}] };
    const source = await load("glove-work");
    source.updateMatrixWorld(true);
    for (const side of ["left","right"] as const) {
      item.side = side;
      const other = side === "left" ? "right" : "left";
      const supporting = () => visible(hands.object).find(m => m.name.endsWith(other))!;
      for (const look of ["bare","bulky"] as const) {
        await hands.wear(look);
        hands.place(item);
        await vi.waitFor(() => expect(hands.visible(other)).toBe(true));
        const before = supporting().parent!.matrix.clone();
        for (const angle of [-.35,-1.2]) {
          cover.rotation.x = angle;
          hands.place({ ...item, contact });
          h.camera.updateMatrixWorld(true);
          const tip = (digit: string) => {
            const last = digit + "-phalanx-distal";
            const p = source.getObjectByName(digit + "-tip")!.getWorldPosition(new THREE.Vector3());
            source.getObjectByName(last)!.worldToLocal(p);
            if (other === "left") p.x = -p.x;
            return supporting().skeleton.getBoneByName(last)!.localToWorld(p);
          };
          const midpoint = tip("thumb").lerp(tip("index-finger"), .5);
          const target = latch.localToWorld(new THREE.Vector3().fromArray(contact.at));
          expect(midpoint.distanceTo(target)).toBeLessThan(.0001);
          expect(cover.rotation.x).toEqual(angle);
        }
        hands.place(item);
        expect(supporting().parent!.matrix.equals(before)).toBe(true);
        hands.place({ ...item, contact: { ...contact, node: new THREE.Group() } });
        expect(supporting().parent!.matrix.equals(before)).toBe(true);
        hands.place({ ...item, support: false, contact: { ...contact, progress: 1 } });
        expect(hands.visible(other)).toBe(false);
      }
    }
    hands.dispose();
  });

  it("composes independent XR guides, keeps tracked wrists and never fades a grip", async () => {
    const h = held(), hands = createOwnHands(h.camera, { at: "", load });
    const left = { grip: new THREE.Group(), guide: .25, trigger: 0, squeeze: 0 };
    left.grip.position.set(-.1,.2,-.3);
    const right = { grip: new THREE.Group(), guide: .75 };
    await hands.wear("work");
    hands.place(null, 0, { left, right });
    await vi.waitFor(() => expect(hands.visible("left")).toBe(true));
    const mesh = (side: string) => visible(hands.object).find(m => m.name.endsWith(side))!;
    const material = (side: string) => mesh(side).material as THREE.Material;
    expect(material("left").opacity).toBe(.75);
    expect(material("right").opacity).toBe(.25);
    expect(material("left").depthTest).toBe(true);
    const finger = (digit: string) => mesh("left").skeleton.getBoneByName(digit + "-finger-phalanx-intermediate")!.matrix.clone();
    const index = finger("index"), middle = finger("middle");
    const position = () => mesh("left").getWorldPosition(new THREE.Vector3());
    const wrist = position();
    left.trigger = 1;
    hands.place(null, 0, { left });
    expect(finger("index").equals(index)).toBe(false);
    expect(finger("middle").equals(middle)).toBe(true);
    left.squeeze = 1;
    hands.place(null, 0, { left });
    expect(finger("middle").equals(middle)).toBe(false);
    left.guide = right.guide = 1;
    hands.place({ ...h, tracked: true, support: true }, 0, { left, right });
    expect(position().distanceTo(wrist)).toBeLessThan(.0001);
    expect(material("right").opacity).toBe(1);
    expect(material("left").opacity).toBe(1);
    hands.place(null, 0, { left, right });
    expect(visible(hands.object)).toHaveLength(0);
    hands.place(h);
    expect(visible(hands.object)).toHaveLength(2);
    expect(material("left").transparent).toBe(false);
    hands.dispose();
  });

  it("disposes superseded A-B-A responses and loads completed after teardown", async () => {
    const h = held(), pending: Array<(f: THREE.Object3D) => void> = [];
    const hands = createOwnHands(h.camera, { at: "", load: () => new Promise(resolve => pending.push(resolve)) });
    const a = hands.wear("bare"), b = hands.wear("work"), current = hands.wear("bare");
    const stale = await load("glove-bare"), late = await load("glove-work");
    const dispose = (file: THREE.Object3D) => vi.spyOn(visible(file)[0]!.geometry, "dispose");
    const oldDrop = dispose(stale), lateDrop = dispose(late);
    pending[0]!(stale);
    await a;
    expect(oldDrop).toHaveBeenCalledOnce();
    expect(hands.loaded).toBe(false);
    pending[2]!(await load("glove-bare"));
    await current;
    expect(hands.loaded).toBe(true);
    hands.dispose();
    pending[1]!(late);
    await b;
    expect(lateDrop).toHaveBeenCalledOnce();
    expect(hands.object.children).toHaveLength(0);
    expect(hands.object.parent).toBeNull();
  });
});

it("measures the posed rig in item millimetres, including wrist edits, and never reports released contact errors", async () => {
  const h = held(), hands = createOwnHands(h.camera, { at: "", load });
  const latch = new THREE.Group();
  latch.name = "Lid";
  latch.position.set(.03,.19,.08);
  h.model.add(latch);
  h.camera.scale.setScalar(3);
  h.grips = [{ at: [.02,.076,.048], palm: [-1,0,0], fingers: [0,0,-1] }];
  for (const look of ["work","bare","bulky"] as const) {
    await hands.wear(look);
    for (const side of ["left","right"] as const) {
      h.side = side;
      h.contact = openCover(latch, .55);
      hands.place(h);
      await vi.waitFor(() => expect(hands.shown).toBe(true));
      const initial = handFit(hands.object, h, [new THREE.Box3().setFromCenterAndSize(latch.position, new THREE.Vector3(.04,.04,.04))]);
      expect(initial).toMatchObject({ side, phase: "follow", active: "Lid", fallback: false, proxyIntersection: true });
      expect(initial.palmMm).toBeCloseTo(0);
      expect(initial.padMm).toBeCloseTo(0);
      expect(initial.thumbMm).toBeGreaterThan(5);
      expect(initial.indexMm).toBeGreaterThan(5);
      const main = handWrist(hands.object, side)!;
      const other = handWrist(hands.object, side === "left" ? "right" : "left")!;
      main.matrix.elements[12]! += .012;
      other.matrix.elements[13]! -= .007;
      const measured = handFit(hands.object, h);
      expect(measured.palmMm).toBeCloseTo(12);
      expect(measured.padMm).toBeCloseTo(7);
      // A misplaced distal bone must change the report even if the wrist stays put.
      other.getObjectByName("index-finger-phalanx-distal")!.matrix.elements[14]! += .024;
      expect(handFit(hands.object, h).padMm).toBeGreaterThan(10);
      for (const [t, phase] of [[0, "idle"], [.1, "prepare"], [.2, "engage"], [.8, "return"], [1,"idle"]] as const) {
        h.contact = openCover(latch, t);
        hands.place(h);
        expect(handFit(hands.object,h)).toMatchObject({ phase, padMm: null, thumbMm: null, indexMm: null });
      }
      h.contact = openCover(new THREE.Group(), .55);
      hands.place(h);
      expect(handFit(hands.object,h)).toMatchObject({ fallback: true, padMm: null });
      h.contact = undefined;
      hands.place(h);
      expect(handFit(hands.object,h)).toMatchObject({ phase: "idle", active: null, fallback: false });
    }
  }
  hands.dispose();
  expect(handFit(hands.object,h)).toMatchObject({ fallback: true, palmMm: null });
});
