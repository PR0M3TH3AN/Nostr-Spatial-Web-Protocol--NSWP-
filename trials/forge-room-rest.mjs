// node --import tsx trials/forge-room-rest.mjs
// Deterministic 20 Hz simulation. Execute the worker math in process,
// deliver the result next tick. Pass --guard for 15 wall-clock seconds
// at the guard desk with the actual worker on a Node thread.
import assert from "node:assert/strict";
import { Worker as Thread } from "node:worker_threads";
import { setTimeout as wait } from "node:timers/promises";
import { existsSync, readFileSync } from "node:fs";
import * as T from "three";
import { roomCabin } from "./forge-room-scene.mjs";
import { bunker, rooms, spots } from "../sites/forge/src/bunker.ts";
import { pumpHouse } from "../sites/forge/src/pump.ts";
import { checked } from "../sites/forge/src/library.ts";
import { Blockout, groundMaterial } from "../sites/forge/src/blockout.ts";
import { PlacedModels } from "../sites/forge/src/studio-instances.ts";
import { Dynamics, ready } from "../sites/forge/src/dynamics.ts";
import { Workshop } from "../sites/forge/src/fx.ts";
import { RoomRaster } from "../sites/forge/src/room-raster.ts";
import { roomBoxes, roomBounce } from "../sites/forge/src/room-bounce.ts";

await ready;
const renderer = {
  getRenderTarget: () => null, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
  xr: {enabled:false}, shadowMap: {enabled:false}, setRenderTarget(){}, clear(){}, render(){},
};
let now = 0, deliver;
const paced = process.argv.includes("--guard");
if(!paced) globalThis.performance = {now: () => now};
globalThis.Worker = paced ? class {
  thread = new Thread(new URL("forge-room-worker.mjs",import.meta.url),{execArgv:[]});
  constructor(){ this.thread.on("message", data => this.onmessage({data})); }
  postMessage(job,transfer){ this.thread.postMessage(job,transfer); }
  terminate(){ this.thread.terminate(); }
} : class {
  raster = new RoomRaster();
  postMessage(job) {
    const result = this.raster.draw(job);
    if (job.boxes) this.shapes = roomBoxes(job.boxes, job.colors);
    if (job.bounce) result.bounce = roomBounce(job, this.shapes);
    deliver = () => this.onmessage({data:result});
  }
  terminate(){ deliver = undefined; }
};

async function stand(name, s, [x,y,z], soil) {
  const model = new T.Group(), b = new Blockout(new T.Scene(), model, groundMaterial());
  const eye = new T.Vector3(x/1000,y/1000+1.6,z/1000);
  const models = new PlacedModels(model);
  const fx = new Workshop(model,b,{transient(){}},{context:{state:"suspended"}},models);
  b.soil = () => soil;
  b.apply(structuredClone(s));
  b.refreshPlants();
  b.arrive?.();
  if(s.sea===-2850) assert.equal(b.water.surfaceLevel(5300,-17300),s.sea,name);
  models.apply(s.models, (_x,_z,from) => from-.08, s.effects);
  fx.apply(true);
  const sim = new Dynamics(fx,b), light = b.coatings.shade.rooms;
  const dt = .05;
  const tick = t => {
    b.water.time.value = t;
    b.water.roll(t);
    b.viewer(eye,false,false,dt);
    sim.advance(dt,()=>false);
    models.viewer(eye);
    models.syncBodies();
    now += 50;
  };
  try {
    for(let i=0;i<18;i++) tick(i*dt);
    globalThis.document = {baseURI:"file:///"};
    const start = performance.now();
    light.preview(b,true,true);
    let first,reflection;
    for(let i=0;i<=300;i++){
      if(paced) await wait(Math.max(0,start+i*50-performance.now()));
      tick((i+18)*dt);
      const receive = deliver;
      deliver = undefined;
      receive?.();
      fx.roomCapture(renderer,dt);
      light.render(b,fx,eye,model);
      const elapsed = paced ? performance.now()-start : i*50;
      if(light.preview(b)){
        first ??= elapsed;
        assert.ok(first<=3000,name+" first ready at "+first+" ms");
        assert.ok(light.reflectionJob?.interior && light.uniforms.fgRoomOn.value && light.uniforms.fgRoomIndirect.value,name);
        reflection ??= light.reflectionJob;
        assert.ok(fx.probe.uniforms.roomAuto.value && fx.probe.auto?.published===reflection,name);
        assert.equal(fx.probe.uniforms.roomMix.value,1,name);
      }else {
        assert.ok(first===undefined && elapsed<3000, name+" waiting at "+elapsed+" ms, first "+first);
      }
    }
    console.log(name,Math.round(first),"ms, steady through 15000 ms");
  }finally{
    light.preview(b,false);
    sim.dispose();
    delete globalThis.document;
  }
}

if(paced){
  await stand("bunker guard",bunker().studio,spots.guard,-4000);
}else await sweep();

async function sweep(){
  const bunkerSpots = [...rooms, "clean room"].map(room => [room,spots[room]]);
  const base = bunker().studio;
  for(const [name,spot] of bunkerSpots) await stand("bunker "+name,base,spot,-4000);
  for(const dusk of [false,true]) await stand(dusk?"Pump House dusk":"Pump House day",pumpHouse(dusk).studio,[0,4100,-4500],4000);

  const houseSpots = [["hearth",[-2000,100,-850]],["dining",[1650,100,-1350]],
    ["bedroom",[-2000,3280,-2950]],["cellar",[-2000,-2900,-2500]]];
  const preview = new URL("../sites/forge/src/preview-levels.ts",import.meta.url);
  if(existsSync(preview)){
    const {faceCuts,roomFittings} = await import("../sites/forge/src/new-kinds.ts");
    faceCuts.open = roomFittings.open = true;
    const {previewLevel,cabinDressing} = await import(preview);
    const cabin = (await previewLevel("cabin")).studio;
    cabin.models = cabinDressing(()=>true)(cabin.models);
    for(const [name,spot] of houseSpots) await stand("lake "+name,cabin,spot,-4000);
    const dressed = (await previewLevel("bunker")).studio;
    const previewSpots = [...bunkerSpots,["cellar",[-5500,-3000,-1000]],
      ["guard desk",[4200,0,6600]], ["passage",[0,0,-4000]]];
    for(const [name,spot] of previewSpots)
      await stand("preview "+name,dressed,spot,-4000);
  }else{
    const recipe = roomCabin(JSON.parse(readFileSync(new URL("forge-room-cabin.json",import.meta.url),"utf8")));
    const cabin = checked(recipe).studio;
    // Before the preview is merged use the trial shell on the three landings.
    const main = cabin.blocks[0];
    for(const y of [3280,-2900]) cabin.blocks.push({...main,y});
    for(const [name,spot] of houseSpots) await stand("cabin "+name,cabin,spot,-4000);
  }
}
