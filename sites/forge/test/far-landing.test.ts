import { expect, it, vi } from "vitest";
import * as THREE from "three";
import { Builder } from "../src/builder.js";
import { Forge } from "../src/forge.js";
import { handed, land, wayAgain } from "../src/landing-job.js";
import { newRecipe, normalize, recipeText } from "../src/voxel/recipe.js";
import { sceneryMesh } from "../src/scenery.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import { memory } from "./device-memory.js";

vi.hoisted(()=>vi.stubGlobal("__farScenery",true));
let preparations=0;

// The Forge without a screen, its workers in the same thread.
class Workers {
  onmessage!: (event: { data: unknown }) => void;
  constructor(private url: URL) { if (!/release-worker|forge-worker|sky-worker/.test(String(url))) throw Error("not here"); }
  terminate() {}
  postMessage(job: never) {
    if (String(this.url).includes("sky-worker")) {
      preparations++;
      const data=sceneryMesh(structuredClone(job));
      queueMicrotask(()=>this.onmessage({data}));
      return;
    }
    if (String(this.url).includes("release-worker")) {
      const { n, land: ask, way } = structuredClone(job) as { n: number; land?: Parameters<typeof land>[0]; way?: Parameters<typeof wayAgain>[0] };
      void (async () => { const value = ask ? await land(ask) : wayAgain(way!); this.onmessage({ data: structuredClone({ n, value }, { transfer: ask ? handed(value as object) : [] }) }); })();
      return;
    }
    const { job: at, keys } = job as MeshJob, points = new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 0]);
    for (const key of keys) queueMicrotask(() => this.onmessage({ data: { job: at, key, fieldMs: 0, meshMs: 0, digest: null,
      mesh: { positions: points.slice(), normals: points.slice(), wear: new Uint8Array(3), paint: new Uint8Array(24), worn: false, indices: new Uint32Array([0, 1, 2]) } } satisfies MeshAnswer }));
  }
}

it("restores the real Forge root through a rehearsal snapshot, take back, Undo and Redo", async()=>{
  const at=new THREE.Vector3(20,1.6,20);
  const { raw, store } = memory();
  vi.stubGlobal("Worker", Workers);
  // Signs are painted on a canvas that isn't one.
  const pen: object = new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 10 }) : () => pen), set: () => true });
  vi.stubGlobal("document", { baseURI: "https://forge.test/", createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => pen }) });
  vi.stubGlobal("localStorage", store);
  const kit = { scene: new THREE.Scene(), head: at, editView: (c: () => void) => c(), sign: () => new THREE.Sprite(), controls: { say() {}, add() {} }, sound() {}, note() {} };
  const f = new Forge(kit as never, normalize({ seed: 7, terrain: { heightMm: 0 }, boundsMm: newRecipe(7).boundsMm }));
  await f.build();
  f.view.active = false;
  f.follow(at, 0.01);
  const b = new Builder(f, kit as never, "Claude");
  // The page's own frames.
  const clock = setInterval(() => b.update(0.05), 1);
  try {
    b.landing.keeps=false;
    await b.workshop.rehearse();
    const before=f.root, text=recipeText(f.recipe()), stored=raw.get("forge:last");
    const added=await b.run("build",{id:"a",job:"hills",steps:[{do:"use",asset:"far-scenery",set:{snapshot:true}}]});
    expect(added,String(added.error)).toMatchObject({ok:true,kept:false});
    const withHills=f.root;
    expect(withHills).not.toBe(before);
    expect(f.skybox.triangles).toBeGreaterThan(0);
    expect(preparations).toBe(1);
    const back=await b.run("take_back",{id:"b",job:"hills"});
    expect(back,String(back.error)).toMatchObject({ok:true,removed:1});
    expect(recipeText(f.recipe())).toBe(text);
    expect(f.root).toBe(before);
    await f.undo();
    expect(f.root).toBe(withHills);
    await f.redo();
    expect(f.root).toBe(before);
    expect(raw.get("forge:last")).toBe(stored);
  } finally {
    clearInterval(clock);
    b.gone();
    vi.unstubAllGlobals();
  }
});
