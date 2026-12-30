import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
// A build with the particle editor: its commands are there too.
vi.hoisted(() => { (globalThis as Record<string, unknown>).__particles = true; });
import { Forge } from "../src/forge.js";
import { opening } from "../src/opening.js";
import { defaultEntrance } from "../src/entities.js";
import { AgentWorkshop, type Answer } from "../src/workshop.js";
import { normalize, stateRoot } from "../src/voxel/recipe.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import type { WorldKit } from "../../shared/world.js";
import { memory } from "./device-memory.js";

// The Forge itself, without a screen: what the workshop builds goes the same way as a change by hand.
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
afterEach(() => vi.unstubAllGlobals());

async function forge(drawing:unknown={ seed: 7, terrain: { heightMm: 0 } }, mode: "normal" | "tour" | "saved-tour" = "normal") {
  const { raw, store } = memory();
  vi.stubGlobal("Worker", Answering);
  const pen: object = new Proxy({}, { get: (_, k) => k === "measureText" ? () => ({ width: 10 }) : () => pen, set: () => true });
  vi.stubGlobal("document", { baseURI: "https://forge.test/", createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => pen }) });
  vi.stubGlobal("localStorage", store);
  const f = new Forge({ audio: { context: { state: "suspended" } }, scene: new THREE.Scene(), head: new THREE.Vector3(), editView: (c: () => void) => c(), sign: () => new THREE.Sprite(), controls: { say() {}, add() {} }, sound() {}, note() {} } as unknown as WorldKit,
    mode === "normal" ? normalize(drawing) : drawing as ReturnType<typeof normalize>);
  await f.build(mode !== "tour");
  const w = new AgentWorkshop(f.workshopPage()), tag = w.author({ name: "Claude", kind: "agent" });
  let id = 0;
  const build = (...steps: object[]) => w.run(tag, "build", { id: "b" + ++id, job: "a", steps }) as Promise<Answer & { pieces: string[] }>;
  return { f, raw, store, w, tag, build };
}
const wall = (x: number) => ({ do: "place", kind: "wall", set: { from: [x, 0], to: [x + 3, 0], y: 4 } });

it("leaves what was built on the device as the unsaved draft, which the next visit opens", async () => {
  const { f, raw, build } = await forge();
  for (const x of [0, 5]) {
    expect(await build(wall(x))).toMatchObject({ ok: true, kept: true });
    expect(raw.get("forge:last")).toBe(f.root);
    expect(raw.get("forge:last")).toBe(await stateRoot(f.recipe()));
  }
  const next = await opening(new URL("https://forge.test/?resume=1"));
  expect(next.from).toBe("last");
  expect(next.recipe).toEqual(f.recipe());
  expect(next.recipe.studio!.blocks).toHaveLength(2);
});

it("says so when the device couldn't keep it", async () => {
  const { f, store, build } = await forge();
  store.setItem = () => { throw new DOMException("full", "QuotaExceededError"); };
  expect(await build(wall(0))).toMatchObject({ ok: true, kept: false });
  expect(f.recipe().studio!.blocks).toHaveLength(1);
});

it("is one step of Undo for each command, and names hold through the Forge's own Undo and Redo", async () => {
  const { f, w, tag, build } = await forge();
  const { pieces: [a] } = await build(wall(0), wall(5)), { pieces: [c] } = await build(wall(10));
  const names = async () => ((await w.run(tag, "look", { x: 0, z: 0, within: 40 })).pieces as { piece: string }[]).map((p) => p.piece).sort();
  const all = await names();
  expect(all).toHaveLength(3);
  await f.undo();
  expect(await names()).toEqual(all.filter((n) => n !== c));
  await f.undo();
  expect(f.recipe().studio?.blocks ?? []).toHaveLength(0);
  await f.redo();
  await f.redo();
  expect(await names()).toEqual(all);
  await f.change({ ...f.blockout.state, blocks: f.blockout.state.blocks.map((b, i) => (i ? b : { ...b, h: 2000 })) });
  expect(await w.run(tag, "take_back", { id: "t", job: "a" })).toMatchObject({ ok: true, removed: 2, stays: [{ piece: a }] });
  expect(await names()).toEqual([a]);
  await f.undo();
  expect(await names()).toEqual(all);
});

it("keeps what is chosen by hand chosen, or lets go of it", async () => {
  const { f, build } = await forge();
  const { pieces: [a, b] } = await build(wall(0), wall(5), wall(10));
  f.blockout.pick = { light: false, index: 2 };
  const chosen = f.blockout.selectedBlock!.x;
  await build({ do: "remove", piece: a });
  expect(f.blockout.pick).toEqual({ light: false, index: 1 });
  expect(f.blockout.selectedBlock!.x).toBe(chosen);
  f.blockout.pick = { light: false, index: 0 };
  await build({ do: "remove", piece: b });
  expect(f.blockout.pick).toBeNull();
});

it("never builds while the world is tried out, and reads the bare ground", async () => {
  const { f, w, tag, build } = await forge();
  f.exploring = true;
  expect(await build(wall(0))).toMatchObject({ ok: false, error: expect.stringMatching(/being tried out. Nothing was done/) });
  f.exploring = false;
  const { ground } = await w.run(tag, "look", { x: 0, z: 0 }) as unknown as { ground: { y: number; steep: number } };
  expect(ground.steep).toBe(0);
  await build({ do: "place", kind: "floor", set: { x: 0, z: 0, w: 4, d: 4, y: ground.y } });
  expect(await w.run(tag, "ground", { x: 0, z: 0, w: 2, d: 2 })).toMatchObject({ lowest: ground.y, highest: ground.y, free: false });
});

it("sets somebody down at the first place that passes the arrival's check, also as a world opens, and moves nobody else", async () => {
  const { f } = await forge(), move = vi.fn((change: () => void) => change());
  (f as unknown as { kit: { editView: unknown } }).kit.editView = move;
  const at = (x: number, yaw: number) => ({ ...defaultEntrance, x, z: 1000, yaw }), root = f.root, steep = at(9000, 0), good = at(2000, 90);
  vi.spyOn(f, "checkEntrance").mockImplementation((s) => ({ ok: s!.x === 2000, count: 8, message: "", spots: [{ x: s!.x, y: 4000, z: s!.z, issue: "" }] }));
  expect(f.arriveAt([steep])).toBeUndefined();
  expect(move).not.toHaveBeenCalled();
  expect(f.arriveAt([steep, good])).toBe(good);
  expect(move).toHaveBeenCalledWith(expect.any(Function), [2, 1], 90, undefined);
  expect([f.exploring, f.view.active, f.root]).toEqual([true, false, root]);
  // The opening's own arrival gives way to it, and only while it is set.
  move.mockClear();
  f.arriving = { x: 2, z: 1, land: () => !!f.arriveAt([good]) };
  f.arrivePublished();
  expect(move.mock.calls.map((c) => (c as unknown[])[1])).toEqual([[2, 1]]);
});

it("leaves no step of a test in Undo, unless they changed the world themselves", async () => {
  const { f, w, tag, build } = await forge();
  await build(wall(0));
  const restore = f.undoMark(), root = f.root;
  await w.run(tag, "build", { id: "x", job: "t", steps: [wall(10)] });
  await w.run(tag, "take_back", { id: "y", job: "t" });
  expect(f.root).toBe(root);
  restore();
  await f.undo();
  expect(f.recipe().studio?.blocks ?? []).toHaveLength(0);
});

it("reopens a builder's entrance and wall placement from the draft after Undo and Redo", async () => {
  const { f, build } = await forge();
  const { pieces: [piece] } = await build({ do: "place", kind: "room", set: { x: 0, z: 0, w: 6, d: 5, y: 4 } });
  const before = f.root;
  const surfaces = [{ on: "-X", side: "in", finish: "rock", pattern: "stone", x: 0.05, turn: 20, scale: 110 }];
  expect(await build({ do: "change", piece, set: { doorWidth: 1.8, surfaces } })).toMatchObject({ ok: true, kept: true });
  const after = f.root;
  expect(after).not.toBe(before);
  await f.undo();
  expect(f.root).toBe(before);
  await f.redo();
  expect(f.root).toBe(after);
  const next = await opening(new URL("https://forge.test/?resume=1"));
  expect(await stateRoot(next.recipe)).toBe(after);
  expect(next.recipe.studio!.blocks[0]).toMatchObject({ doorWidth: 1800, skins: [
    { on: "-X", side: "in", finish: "rock", cladding: "stone", x: 50, turn: 20, scale: 110 },
  ] });
});

it("keeps both gestures in one Forge Undo and reopens the finished recess",async()=>{
  const {faceCuts}=await import("../src/new-kinds.js");
  faceCuts.open=true;
  try {
    const {f,build}=await forge();
    await build({do:"place",kind:"room",set:{x:0,z:0,w:6,d:5,y:4,thickness:.2}});
    const start=f.root,b=f.blockout,eye=new THREE.Vector3(0,5.5,0);
    b.tool="select";
    const aim=(x:number,y:number)=>b.aim(eye,new THREE.Vector3(x,y,-2.3).sub(eye).normalize(),null,false)!;
    f.begin(aim(0,5.5),"mouse");
    b.penFace.arm("Rectangle");
    expect(f.begin(aim(-.5,5),"mouse")).toBe(true);
    f.extend(aim(.5,6));await f.end();
    expect(f.root).toBe(start);
    expect(f.begin(aim(0,5.5),"mouse")).toBe(true);
    f.extend(aim(0,5.4));await f.end();
    expect(f.recipe().format).toBe(32);
    const saved=f.root;
    await f.undo();expect(f.root).toBe(start);
    await f.redo();expect(f.root).toBe(saved);
    const next=await opening(new URL("https://forge.test/?resume=1"));
    expect(await stateRoot(next.recipe)).toBe(saved);
    expect(next.recipe.studio!.blocks[0].cuts).toEqual([{on:"-Z",depth:-100,points:[[2500,1000],[3500,1000],[3500,2000],[2500,2000]]}]);
  }finally{faceCuts.open=true;}
});
it("keeps the niche selected after a hand move and undoes the movement separately",async()=>{
  const {faceCuts}=await import("../src/new-kinds.js");
  faceCuts.open=true;
  try{
    const {f,build}=await forge(),b=f.blockout;
    const placed=await build({do:"place",kind:"room",set:{x:-2,z:-2.5,w:6,d:5,y:.1,thickness:.2}});
    expect(placed.ok,placed.error).toBe(true);
    const state=structuredClone(b.state);
    state.blocks[0].cuts=[{on:"-X",points:[[650,950],[1850,950],[1850,1900],[650,1900]],depth:-150}];
    await f.change(state);
    const original=f.root,eye=new THREE.Vector3(-2,1.65,-3.75);
    b.tool="select";
    const aim=(y:number)=>b.aim(eye,new THREE.Vector3(-4.8,y,-3.75).sub(eye).normalize(),null,false)!;
    expect(f.begin(aim(1.68),"mouse")).toBe(true);await f.end();
    expect(b.penFace.selected?.index,JSON.stringify(b.state.blocks[0])).toBe(0);
    expect(f.root).toBe(original);
    f.begin(aim(1.68),"mouse");f.extend(aim(1.93));await f.end();
    expect(f.root).not.toBe(original);
    expect(b.penFace.selected?.cut.points[0]).toEqual([650,1200]);
    await f.undo();expect(f.root).toBe(original);
  }finally{faceCuts.open=true;}
});

it.each(["campsite","tavern","chapel","cabin","skylight","hut","friendly"])("rehearses a %s through the real landing and one Undo without writing the drawing", async which => {
  const { campDrawing, campsite } = await import("../../../trials/forge-ai-camp.mjs");
  const { tavern } = await import("../../../trials/forge-ai-inn.mjs");
  const { Landing } = await import("../src/landing.js");
  const { land } = await import("../src/landing-job.js");
  const {order,orders}=await import("../../../trials/forge-ai-orders.mjs");
  const {orderDrawing}=await import("../../../trials/forge-ai-sites.mjs");
  const sentence=orders[which];
  const { f, raw, w, tag } = await forge(sentence?orderDrawing(which):undefined);
  const before = new Map(raw);
  f.landing = new Landing(f.landingSite(), () => {
    const worker = {
      onmessage: (_: unknown) => {},
      postMessage({ n, land: request }: {n: number; land: Parameters<typeof land>[0]}) {
        void land(structuredClone(request)).then(value => worker.onmessage({ data: { n, value } }));
      },
      terminate() {},
    };
    return worker as unknown as Worker;
  });
  f.landing.keeps = false;
  try {
    await w.rehearse();
    if(sentence){
      const start=f.root;
      const result=await order(sentence,(c:string,i:object)=>w.run(tag,c,i));
      expect(result.kept).toBe(false);
      expect(result.after.issues).toEqual([]);
      expect(f.root).not.toBe(start);
      await f.undoBuilt();
      expect(f.root).toBe(start);
      expect(raw).toEqual(before);
      return;
    }
    await f.change(campDrawing().studio);
    const start = f.root;
    const synchronous = vi.spyOn(f["objects"],"apply");
    const result = await (which==="campsite"?campsite:tavern)((command: string, input: object) => w.run(tag, command, input), 0, 0);
    expect(result.kept).toBe(false);
    expect(synchronous).not.toHaveBeenCalled();
    expect(f.landing.figures.has("things")).toBe(true);
    if(which==="tavern"){
      const {prepareRain,roof}=await import("../src/agent-rain.js");
      const b=f.blockout,s=b.state;
      expect(roof(s)?.bounds.toArray()).toEqual([0,0,4.08,4.58]);
      expect(roof(s)?.annex?.toArray()).toEqual([6,0,2.08,2.08]);
      const floor=s.blocks[0].y/1000;
      if(s.blocks[0].fittings?.includes("door")){
        expect(b.bodyClear(0,floor,4.4,1.8)).toBe(false);
        const approaching=new THREE.Vector3(0,floor+1.6,5.35);
        for(let i=0;i<72;i++)b.viewer(approaching,false,false,1/72);
      }
      for(const [x,z] of [[0,4.4],[0,2],[3.7,0],[4,0],[4.3,0],[1.31,-3.27]])
        expect(b.bodyClear(x,floor,z,1.8),`path at ${x},${z}`).toBe(true);
      const kit=f["kit"];
      kit.controls.theme={motion:true} as typeof kit.controls.theme;
      (kit.head as THREE.Vector3).set(0,1.6,8);
      b.weather.update(kit,.25,s.climate,b,false,0);
      const rain=prepareRain(kit,b,s,0)!;
      expect(rain.visible).toBe(true);
      expect(rain.material.vertexShader).toContain("innBounds");
      // The material watcher sees the same material argument as in Three.
      const drawRain=()=>rain.onBeforeRender(undefined!,kit.scene,new THREE.Camera(),rain.geometry,rain.material,undefined!);
      drawRain();
      expect(rain.material.uniforms.innBounds.value.z).toBe(4.08);
      (kit.head as THREE.Vector3).set(0,1.6,2.7);
      b.weather.update(kit,.25,s.climate,b,false,0);
      expect(rain.visible).toBe(false);
      await f.undoBuilt();
      drawRain();
      expect(rain.material.uniforms.innBounds.value.z).toBe(-1);
      expect(f.root).toBe(start);
      expect(raw).toEqual(before);
      return;
    }
    expect(f.fx.list.map(e => e.kind)).toEqual(["Emitter", "Emitter", "Lamp"]);
    expect(f.blockout.state.atmosphere?.minutes).toBe(1095);
    expect(f.blockout.state.plants).toHaveLength(44);
    // Advance the effects with a fixed eye. Compare after the light has finished fading in.
    const eye = new THREE.Vector3(0, 1.6, 4.4), glow = f.fx.root.children.find(o => o instanceof THREE.PointLight) as THREE.PointLight;
    const values = new Set<number>();
    for (let frame = 0; frame < 48; frame++) {
      f.fx.tick(1 / 72, null, eye, false, true, () => false);
      if (frame >= 24) values.add(glow.intensity);
    }
    expect(Math.min(...values)).toBeGreaterThan(0);
    expect(values.size).toBeGreaterThan(1);
    expect(f.fx.batch.count).toBeGreaterThan(0);
    expect(f.blockout.atmosphere.localShadow).toBe(true);
    const end = f.root;
    await f.undoBuilt();
    expect(f.root).toBe(start);
    expect(f.fx.list).toHaveLength(0);
    await f.redo();
    expect(f.root).toBe(end);
    expect(raw).toEqual(before);
  } finally {
    f.landing.end();
  }
});

async function tourStop(holdReply?: (reply: () => void) => void) {
  const { builderTourDrawing, startBuilderTour } = await import("../src/agent-tour.js");
  const { land, wayAgain } = await import("../src/landing-job.js");
  const drawing = builderTourDrawing(), { f, raw, store } = await forge(drawing, "tour");
  expect(raw.size).toBe(0);
  raw.set("forge:last","a visitor's existing draft");
  const network = vi.fn(() => { throw Error("Offline tour"); });
  vi.stubGlobal("fetch", network);
  vi.stubGlobal("WebSocket", network);
  const stored = vi.spyOn(store,"setItem");
  const read = vi.spyOn(store,"getItem");
  const unread = vi.fn(), kit = {sign: () => new THREE.Sprite(), readable: () => unread};
  const stop = vi.fn();
  // The real release job. Only terrain triangles, graphics and worker transport are stand-ins.
  vi.stubGlobal("Worker", class {
    onmessage!: (event: unknown) => void;
    postMessage({n,land:request,way}: {n:number; land: Parameters<typeof land>[0]; way: Parameters<typeof wayAgain>[0]}) {
      if (way) return queueMicrotask(() => this.onmessage({data:{n,value:wayAgain(way)}}));
      void land(structuredClone(request)).then(value => {
        const send=()=>this.onmessage({data:{n,value}});
        const hold=holdReply;
        holdReply=undefined;
        if(hold)hold(send);
        else send();
      });
    }
    terminate = stop;
  });
  const root = f.root;
  f.exploring = true;
  vi.spyOn(f,"standing","get").mockReturnValue({x:0,y:4,z:4.4,head:1.6});
  const tour = await startBuilderTour(f,kit);
  const clock = setInterval(() => f.builder?.update(1/72),1);
  async function finish() {
    try {
      await tour.close();
      await tour.close();
      expect(f.builder).toBeUndefined();
      expect(f.landing).toBeUndefined();
      expect(f.group.getObjectByName("forge-builder")).toBeUndefined();
      expect(unread).toHaveBeenCalledTimes(1);
      expect(stored).not.toHaveBeenCalled();
      expect(network).not.toHaveBeenCalled();
      expect([...raw]).toEqual([["forge:last","a visitor's existing draft"]]);
      await expect(startBuilderTour(f,kit)).rejects.toThrow(/unsaved/);
    } finally {
      clearInterval(clock);
    }
  }
  return {f,tour,finish,root,stop,read};
}

it("guides a local camp rehearsal through a real preview, landing, one Undo and replay",async()=>{
  const {f,tour,finish,root,stop,read}=await tourStop();
  const undo=vi.spyOn(f,"undoBuilt");
  try {
    expect(tour.view()).toMatchObject({phase:"request",busy:false});
    const first=tour.next();
    expect(tour.next()).toBe(first);
    expect(tour.view().busy).toBe(true);
    await first;
    expect(tour.view()).toMatchObject({phase:"found",commands:["world",...Array(7).fill("search"),"ground"]});
    expect(read).not.toHaveBeenCalled();
    await tour.next();
    expect(tour.view()).toMatchObject({phase:"preview",action:"Build the camp"});
    expect(tour.view().commands.at(-1)).toBe("build (try)");
    expect(f.root).toBe(root);
    await tour.next();
    expect(tour.view()).toMatchObject({phase:"built",title:"Camp at dusk",action:"Undo"});
    expect(tour.view().commands.slice(-2)).toEqual(["build","look"]);
    const camp=f.root;
    expect(camp).not.toBe(root);
    expect(f.blockout.state.plants).toHaveLength(44);
    expect(f.blockout.state.atmosphere?.minutes).toBe(1095);
    await tour.next();
    expect(tour.view().phase).toBe("restored");
    expect(undo).toHaveBeenCalledTimes(1);
    expect(f.root).toBe(root);
    expect(f.blockout.state.plants).toHaveLength(46);
    for(let i=0;i<3;i++)await tour.next();
    expect(f.root).toBe(camp);
  }finally{await finish();}
  expect(f.root).toBe(root);
  expect(stop).toHaveBeenCalledOnce();
});

it("never undoes an unrelated step after the visitor has already undone the tour build",async()=>{
  const {f,tour,finish,root}=await tourStop();
  const undo=vi.spyOn(f,"undoBuilt");
  try {
    for(let i=0;i<3;i++)await tour.next();
    expect(tour.view().phase).toBe("built");
    await f.undo();
    await tour.next();
    expect(tour.view().phase).toBe("restored");
  }finally{await finish();}
  expect(undo).not.toHaveBeenCalled();
  expect(f.root).toBe(root);
});

it("leaves a later hand edit alone on closing the tour",async()=>{
  const {f,tour,finish}=await tourStop();
  const undo=vi.spyOn(f,"undoBuilt");
  let latest;
  try {
    for(let i=0;i<3;i++)await tour.next();
    expect(tour.view().phase).toBe("built");
    const camp=f.root;
    await f.change({...f.blockout.state,fill:173});
    latest=f.root;
    expect(latest).not.toBe(camp);
    await tour.next();
    expect(tour.view().phase).toBe("stopped");
  }finally{await finish();}
  expect(undo).not.toHaveBeenCalled();
  expect(f.root).toBe(latest);
});

it("cancels the local camp when leaving during the placement preview",async()=>{
  const {f,tour,finish,root}=await tourStop();
  try {
    await tour.next();
    await tour.next();
    const drawing = new Promise<void>(resolve=>{
      const show=f.builder!.figure,rows=show.rows.bind(show);
      vi.spyOn(show,"rows").mockImplementation(r=>{rows(r);resolve();});
    });
    const task=tour.next();
    await Promise.race([drawing,task.then(()=>{throw Error(tour.view().words);})]);
    await Promise.all([task,tour.close()]);
  }finally{await finish();}
  expect(f.root).toBe(root);
});

it("denies a tour even on an issued drawing that was saved, edited or copied",async()=>{
  const {builderTourDrawing,startBuilderTour}=await import("../src/agent-tour.js");
  const kit={sign:()=>new THREE.Sprite()};
  const issued=builderTourDrawing();
  const {f,raw}=await forge(issued,"saved-tour");
  expect(f.recipe()).toBe(issued);
  expect(f.workshopPage().kept()).toBe(true);
  const saved=[...raw];
  expect(raw.get("forge:last")).toBe(f.root);
  await expect(startBuilderTour(f,kit)).rejects.toThrow(/unsaved/);
  expect(f.builder).toBeUndefined();
  expect([...raw]).toEqual(saved);
  const changed=builderTourDrawing();
  changed.studio!.fill=173;
  const edited=await forge(changed,"tour");
  await expect(startBuilderTour(edited.f,kit)).rejects.toThrow(/unsaved/);
  const copy=await forge(structuredClone(builderTourDrawing()),"tour");
  await expect(startBuilderTour(copy.f,kit)).rejects.toThrow(/unsaved/);
  expect(copy.f.builder).toBeUndefined();
});

it("refuses a mixed edit and removal without committing the first step of the camp job",async()=>{
  const {f,tour,finish,root}=await tourStop();
  try {
    const pip=f.builder!;
    const look=await pip.run("look",{x:0,z:0,within:1});
    const piece=(look.pieces as {piece:string}[])[0].piece;
    const light={do:"use",asset:"light",set:{x:2,z:2}};
    const mixed=[
      {do:"remove",piece,set:{size:50}},
      {do:"remove",piece,kind:"plant"},
      {do:"change",piece,kind:"plant",set:{size:50}},
      {do:"place",kind:"plant",piece,set:{x:2,z:2,species:"grass"}},
      {...light,piece:""},
    ];
    for(const [i,step] of mixed.entries()){
      const answer=await pip.run("build",{id:"mixed"+i,job:"camp",steps:[light,step]});
      expect(answer).toMatchObject({ok:false,step:1,nothingChanged:true});
    }
    expect(f.root).toBe(root);
    expect(pip.workshop.records()).toHaveLength(0);
    expect(await pip.run("look",{x:0,z:0,within:1})).toEqual(look);
    for(let i=0;i<4;i++)await tour.next();
    expect(tour.view().phase).toBe("restored");
    expect(f.root).toBe(root);
  }finally{await finish();}
});

it("closes the camp without waiting for a delayed preview worker reply",async()=>{
  let hold!:(reply:()=>void)=>void;
  const delayed=new Promise<()=>void>(resolve=>{hold=resolve;});
  const {f,tour,finish,root,stop}=await tourStop(hold);
  try {
    await tour.next();
    const preview=tour.next();
    const reply=await delayed;
    const closing=tour.close();
    try {
      await new Promise(resolve=>setTimeout(resolve,0));
      expect(stop).toHaveBeenCalledOnce();
      expect(f.builder).toBeUndefined();
      expect(tour.view()).toMatchObject({phase:"stopped",busy:false});
    }finally{reply();}
    await Promise.all([preview,closing,tour.next()]);
    expect(f.root).toBe(root);
    expect(tour.view()).toMatchObject({phase:"stopped",busy:false});
    expect(stop).toHaveBeenCalledOnce();
  }finally{await finish();}
});

it.each([false,true])("closes after the camp lands but before the command returns, intervening edit = %s",async(edit)=>{
  const {f,tour,finish,root}=await tourStop();
  const undo=vi.spyOn(f,"undoBuilt");
  let expected=root;
  try {
    await tour.next();
    await tour.next();
    const pip=f.builder!, run=pip.run.bind(pip);
    let closing:Promise<void>|undefined;
    vi.spyOn(pip,"run").mockImplementation(async(command,input)=>{
      const reply=await run(command,input);
      if(command==="build" && reply.ok){
        expect(f.root).not.toBe(root);
        if(edit){
          const camp=f.root;
          await f.change({...f.blockout.state,fill:173});
          expected=f.root;
          expect(expected).not.toBe(camp);
        }
        closing=tour.close();
      }
      return reply;
    });
    await tour.next();
    expect(closing).toBeDefined();
    await closing;
  }finally{await finish();}
  expect(undo).toHaveBeenCalledTimes(edit ? 0 : 1);
  expect(f.root).toBe(expected);
});

it("lands an agent's effects in the open world, one Undo for each command, and keeps the draft", async () => {
  const { f, raw, w, tag, build } = await forge();
  const effect = (id: string, ...steps: object[]) => w.run(tag, "effect", { id, steps }) as Promise<Answer & { placed: { placed: string }[] }>;
  await build(wall(0));
  const first = await effect("e1", { do: "make", name: "Marsh light" }, { do: "set", effect: "Marsh light", set: { tint: "#7dff9a" } }, { do: "place", effect: "Marsh light", x: 2, z: 3 });
  expect(first).toMatchObject({ ok: true, kept: true });
  expect(f.recipe().format).toBe(48);
  expect(f.recipe().studio!.effects).toMatchObject([{ own: f.recipe().studio!.paint!.effects!.own![0]!.id, x: 2000, z: 3000 }]);
  expect(raw.get("forge:last")).toBe(f.root);
  // The one in the person's hand stays theirs, also when one before it goes.
  const second = await effect("e2", { do: "place", effect: "Fire", x: 5, z: 3 });
  f.fx.selected = 1;
  expect(await effect("e3", { do: "delete_placed", placed: second.placed[0].placed })).toMatchObject({ ok: false, error: expect.stringContaining("in hand") });
  expect(await effect("e4", { do: "delete_placed", placed: first.placed[0].placed })).toMatchObject({ ok: true });
  expect(f.fx.selected).toBe(0);
  await f.undo();
  expect(f.recipe().studio!.effects).toHaveLength(2);
  await f.undo();
  await f.undo();
  expect(f.recipe().studio!.effects).toBeUndefined();
  expect(f.recipe().studio!.blocks).toHaveLength(1);
  expect(f.recipe().format ?? 1).toBeLessThan(48);
});
