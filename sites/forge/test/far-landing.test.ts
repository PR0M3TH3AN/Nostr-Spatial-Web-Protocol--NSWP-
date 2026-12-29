import { expect, it, vi } from "vitest";
import * as THREE from "three";
import { Builder } from "../src/builder.js";
import { Forge } from "../src/forge.js";
import { handed, land, wayAgain } from "../src/landing-job.js";
import { newRecipe, normalize, recipeText } from "../src/voxel/recipe.js";
import { asBackdrop, sceneryMesh } from "../src/scenery.js";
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

async function drawing(test:(f:Forge,b:Builder)=>Promise<void>){
  preparations=0;
  const at=new THREE.Vector3(20,1.6,20);
  const { store } = memory();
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
    await test(f,b);
  } finally {
    clearInterval(clock);
    b.gone();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
}

it("restores the real Forge root through a rehearsal snapshot, take back, Undo and Redo", ()=>drawing(async(f,b)=>{
    const before=f.root, text=recipeText(f.recipe()), stored=localStorage.getItem("forge:last");
    const added=await b.run("build",{id:"a",job:"hills",steps:[{do:"use",asset:"far-scenery",set:{snapshot:true}}]});
    expect(added,String(added.error)).toMatchObject({ok:true,kept:false});
    const withHills=f.root;
    expect(withHills).not.toBe(before);
    expect(f.skybox.triangles).toBeGreaterThan(0);
    expect(preparations).toBe(1);
    await f.undo();
    expect(f.recipe().studio).toBeUndefined();
    await f.redo();
    expect(f.root).toBe(withHills);
    const back=await b.run("take_back",{id:"b",job:"hills"});
    expect(back,String(back.error)).toMatchObject({ok:true,removed:1});
    expect(recipeText(f.recipe())).toBe(text);
    expect(f.root).toBe(before);
    await f.undo();
    expect(f.root).toBe(withHills);
    await f.redo();
    expect(f.root).toBe(before);
    expect(localStorage.getItem("forge:last")).toBe(stored);
}));

it.each(["layout","scene","whole"])("a failed scenery history step is retryable in both directions (%s)",path=>drawing(async f=>{
  const put=async(seed:number,sun:number)=>{
    const backdrop=asBackdrop(newRecipe(seed));
    await f.skybox.prepare(backdrop.source);
    const studio={...f.blockout.state,backdrop,sun};
    if(path==="whole")expect(await f.exchange({...f.recipe(),studio})).toBe(true);
    else await f.change(studio);
    return f.root;
  };
  const first=await put(12,40),second=await put(13,path==="scene"?60:40);
  for(const direction of ["undo","redo"] as const){
    const before=f.root,geometry=f.skybox.mesh.geometry,cursor=f.steps;
    vi.spyOn(f.skybox,"prepare").mockRejectedValueOnce(Error("Unavailable"));
    await f[direction]();
    expect(f.root).toBe(before);
    expect(f.steps).toBe(cursor);
    expect(f.skybox.mesh.geometry).toBe(geometry);
    await f[direction]();
    expect(f.root).toBe(direction==="undo"?first:second);
    expect(f.skybox.triangles).toBeGreaterThan(0);
  }
}));

it("an edit while Undo prepares wins, and a pose-only Undo needs no new mesh",()=>drawing(async f=>{
  for(const seed of [12,13]){
    const backdrop=asBackdrop(newRecipe(seed));
    await f.skybox.prepare(backdrop.source);
    await f.change({...f.blockout.state,backdrop});
  }
  const old=f.root;
  let release!:()=>void;
  const original=f.skybox.prepare.bind(f.skybox);
  const prepare=vi.spyOn(f.skybox,"prepare");
  const wait=new Promise<void>(done=>{release=done;});
  prepare.mockImplementationOnce(async source=>{
    await wait;
    return original(source);
  });
  const pending=f.undo();
  await vi.waitFor(()=>expect(prepare).toHaveBeenCalled());
  await f.change({...f.blockout.state,backdrop:{...f.blockout.state.backdrop!,yaw:15}});
  const latest=f.root,steps=f.steps;
  release();
  await pending;
  expect(f.root).toBe(latest);
  expect(f.steps).toBe(steps);
  prepare.mockClear();
  await f.undo();
  expect(prepare).not.toHaveBeenCalled();
  expect(f.root).toBe(old);
}));

it("keeps the explicit layout of a drawing restored from before the job",()=>drawing(async(f,b)=>{
  const saved=normalize({...f.recipe(),studio:f.blockout.state});
  const build=(job:string)=>b.run("build",{id:job,job,steps:[{do:"use",asset:"far-scenery",set:{snapshot:true}}]});
  expect(await build("first")).toMatchObject({ok:true});
  expect(await f.exchange(saved)).toBe(true);
  const before=f.root;
  expect(await build("second")).toMatchObject({ok:true});
  expect(await b.run("take_back",{id:"back",job:"second"})).toMatchObject({ok:true,removed:1});
  expect(f.root).toBe(before);
  expect(f.recipe().studio).toBeDefined();
}));
