import {readFileSync} from "node:fs";
import * as T from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {it,expect} from "vitest";
import {fittedPracticeModel} from "../src/practice-hands.js";

it("matches the work glove calibration to the real moving trigger, grip and bore",async()=>{
  const url=new URL("../../items/models/c94fb049bf2d98b32bd497f7359dc45927a9ccf958847f2440a44f6c17c5629d.glb",import.meta.url);
  const b=readFileSync(url),n=b.readUInt32LE(12);
  // Preserve the real vertices and node transforms, skip browser texture decoding.
  const json=JSON.parse(b.subarray(20,20+n).toString());
  for(const k of ["images","textures","samplers","materials"])delete json[k];
  for(const m of json.meshes)for(const p of m.primitives)delete p.material;
  const text=JSON.stringify(json);
  const header=Buffer.from(text.padEnd((text.length+3)&~3));
  const file=Buffer.concat([b.subarray(0,20),header,b.subarray(20+n)]);
  file.writeUInt32LE(file.length,8);file.writeUInt32LE(header.length,12);
  const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(file).buffer,"");
  const model=fittedPracticeModel(scene);
  model.updateMatrixWorld(true);
  const trigger=model.getObjectByName("trigger")!.getWorldPosition(new T.Vector3());
  expect(trigger.distanceTo(new T.Vector3(.005,.136,.161))).toBeLessThan(.002);
  expect(scene.localToWorld(new T.Vector3(.031,.088,.166)).distanceTo(new T.Vector3(.036,.087,.221))).toBeLessThan(.002);
  expect(scene.localToWorld(new T.Vector3(0,.192,-.498)).distanceTo(new T.Vector3(.005,.191,-.443))).toBeLessThan(.002);
});
