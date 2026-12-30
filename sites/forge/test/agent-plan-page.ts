import { afterEach, vi } from "vitest";
import * as THREE from "three";
import { Forge } from "../src/forge.js";
import { handed, land, wayAgain } from "../src/landing-job.js";
import { prepareStroke } from "../src/voxel/stroke-job.js";
import { normalize, type Recipe } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import { memory } from "./device-memory.js";
import { LocalPlans } from "../src/agent-ask.js";

// The Forge without a screen, its workers in the same thread.
export class Workers {
  onmessage!: (event: { data: unknown }) => void;
  private base?:Recipe;
  constructor(private url: URL) { if (!/release-worker|forge-worker/.test(String(url))) throw Error("not here"); }
  terminate() {}
  postMessage(job: never) {
    if ("forget" in (job as object)) return;
    if (String(this.url).includes("release-worker")) {
      const { n, land: ask, way } = structuredClone(job) as { n: number; land?: Parameters<typeof land>[0]; way?: Parameters<typeof wayAgain>[0] };
      void (async () => { const value = ask ? await land(ask) : wayAgain(way!); this.onmessage({ data: structuredClone({ n, value }, { transfer: ask ? handed(value as object) : [] }) }); })();
      return;
    }
    const { job: at, keys, recipe, prepare, tip } = job as MeshJob;
    if(recipe)this.base=recipe;
    if(prepare){
      const base=this.base!;
      const source=tip?{...base,edits:[...base.edits,tip]}:base;
      return void prepareStroke(source,prepare).then(prepared=>this.onmessage({data:{job:at,key:keys[0],prepared,fieldMs:0,meshMs:0,digest:null} satisfies MeshAnswer}));
    }
    const points = new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 0]);
    for (const key of keys) queueMicrotask(() => this.onmessage({ data: { job: at, key, fieldMs: 0, meshMs: 0, digest: null,
      mesh: { positions: points.slice(), normals: points.slice(), wear: new Uint8Array(3), paint: new Uint8Array(24), worn: false, indices: new Uint32Array([0, 1, 2]) } } satisfies MeshAnswer }));
  }
}

afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});
export const spot={x:0,z:0};
export async function setup(pause:()=>Promise<void>=async()=>{},bare=false){
  const at=new THREE.Vector3(0,1.6,5);
  const { raw, store } = memory();
  vi.stubGlobal("Worker", Workers);
  // Signs are painted on a canvas that isn't one.
  const pen: object = new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 10 }) : () => pen), set: () => true });
  vi.stubGlobal("document", { baseURI: "https://forge.test/", createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => pen }) });
  vi.stubGlobal("localStorage", store);
  const kit = { audio:{context:{state:"suspended"}}, scene: new THREE.Scene(), head: at, editView: (c: () => void) => c(), sign: () => new THREE.Sprite(), controls: { say() {}, add() {}, means(){return {done(){},on(){}};} }, sound() {}, note() {} };

  const network=vi.fn(()=>{throw Error("No network");});
  vi.stubGlobal("fetch",network);
  vi.stubGlobal("WebSocket",network);
  const f=new Forge(kit as never,normalize({seed:7,terrain:{heightMm:0},...(!bare?{studio:studio()}:{})}));
  await f.build();
  const plans=new LocalPlans(f,()=>{},pause);
  return {plans,f,raw,root:f.root,network};
}
