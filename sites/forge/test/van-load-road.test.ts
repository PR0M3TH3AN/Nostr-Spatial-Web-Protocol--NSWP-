import {afterEach,expect,it,vi} from "vitest";
import * as THREE from "three";
import {Forge} from "../src/forge.js";
import {normalize,recipeText} from "../src/voxel/recipe.js";
import {studio} from "../src/voxel/studio.js";
import {fieldReader} from "../src/voxel/field.js";
import {vanRoad} from "../src/van-placement.js";
import {device} from "../src/device.js";
import {memory} from "./device-memory.js";
import type {MeshAnswer, MeshJob} from "../src/voxel/worker.js";
import type {WorldKit} from "../../shared/world.js";
vi.hoisted(()=>{
  vi.stubGlobal("__readSurveyVan",true);
  vi.stubGlobal("__surveyVan",true);
});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
class Answering {
  constructor(url:URL) {
    // Plant cards use the inline fallback on a page without a painter worker.
    if (String(url).endsWith("plant-card-worker.js")) throw Error("No painter worker");
  }
  onmessage!: (event: { data: MeshAnswer }) => void;
  postMessage({ job, keys }: MeshJob) {
    // Told to give back what it keeps: no answer comes to that.
    if (!keys) return;
    const points = new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 0]);
    for (const key of keys) queueMicrotask(() => this.onmessage({ data: { job, key, fieldMs: 0, meshMs: 0, digest: null,
      mesh: { positions: points.slice(), normals: points.slice(), wear: new Uint8Array(3), paint: new Uint8Array(24), worn: false, indices: new Uint32Array([0, 1, 2]) } } }));
  }
}

it("a frame during an Open must not lock in the previous world's grade",async()=>{
  const { store } = memory();
  vi.stubGlobal("location", new URL("https://forge.test/"));
  vi.stubGlobal("fetch",vi.fn(async()=>new Response(null,{status:503})));
  vi.stubGlobal("Worker", Answering);
  const pen: object = new Proxy({}, { get: (_, k) => k === "measureText" ? () => ({ width: 10 }) : () => pen, set: () => true });
  vi.stubGlobal("document", { baseURI: "https://forge.test/", createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => pen }) });
  vi.stubGlobal("localStorage", store);
  const kit = { audio: { context: { state: "suspended" } }, scene: new THREE.Scene(), head: new THREE.Vector3(), editView: (c: () => void) => c(), sign: () => new THREE.Sprite(), controls: { say() {}, add() {} }, sound() {}, note() {} } as unknown as WorldKit;
  const f=new Forge(kit,normalize({seed:7,terrain:{baseMm:0,heightMm:0}}));
  await f.build(true);
  const hills=normalize({seed:17,terrain:{baseMm:0,heightMm:1000}});
  const terrain=fieldReader(hills);
  const spot={x:-4000,z:-8000,yaw:0};
  const road=vanRoad(spot,terrain.top)!;
  expect(road.fits).toBe(true);
  const target=normalize({...hills,studio:{...studio(),vans:[{...spot,y:road.y}]}});
  const line=f.surveyVans!;
  const tick=()=>f.updateDetail(new THREE.Vector3(0,100,0),1/72);
  let holding!:()=>void,started!:()=>void;
  const wait=new Promise<void>(yes=>holding=yes),writing=new Promise<void>(yes=>started=yes);
  const original=device.write;
  vi.spyOn(device,"write").mockImplementationOnce(async(...args)=>{started();await wait;return original(...args);});
  const load=f.load(target,"forge:");
  await Promise.race([writing,load]);
  let during:number;
  try{tick();during=line.copies[0].chassis.rotation.x;}finally{holding();}
  await load;
  expect(recipeText(f.recipe())).toBe(recipeText(target));
  tick();
  const first=line.copies[0].chassis.rotation.x;
  line.dispose();
  tick();
  const rebuilt=line.copies[0].chassis.rotation.x;
  line.dispose();
  expect(during).toBeCloseTo(road.pitch,6);
  expect(rebuilt).toBeCloseTo(road.pitch,6);
  expect(first).toBeCloseTo(rebuilt,6);
},15000);
