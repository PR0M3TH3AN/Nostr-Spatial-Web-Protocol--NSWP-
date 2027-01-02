/** The visitor's own hands on what they hold: they lie where the fit says, follow the item, and never move it. */
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createOwnHands, OWN_HANDS_LAYER, type HeldByMe } from "../src/own-hands.js";
import { HOLDS } from "../src/own-hands-fits.js";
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
