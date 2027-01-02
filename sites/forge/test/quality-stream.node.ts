// node --import tsx --test --test-concurrency=1 sites/forge/test/quality-stream.node.ts
import assert from "node:assert/strict";
import {test} from "node:test";
import {readPlace,writePlace,type PlaceParts} from "../src/place-file.js";
Object.assign(globalThis,{__x10Try:true,location:{pathname:"/x10/",search:"?q.terrainShade=1&q.stream=1",hash:""}});
const {StreamBudget,streamBudget}=await import("../src/stream-budget.js");
const {WindAudio}=await import("../src/wind-audio.js");
import {woodlandSounds} from "../src/wind-settings.js";
import * as T from "three";

test("room expansion retains exact order and data, including rejection of a corrupt room",async()=>{
  const file:PlaceParts={key:"test",mood:"day",rooms:[]};
  for(let i=0;i<9;i++)file.rooms.push({key:String(i),min:[0,0,0],max:[1,1,1],main:-1,lamp:[0,0,0],pitch:1,
    air:[1,1,1],sheets:[],pieces:[],light:Uint8Array.from({length:24},(_,j)=>i+j)});
  const input=await writePlace(file);
  for(const limit of [2,4,undefined] as const)assert.deepEqual(await readPlace(input,limit),file);
  input[input.length-6]^=1;
  await assert.rejects(readPlace(input,2));
});

test("one XR allowance covers all owners and requires three good frames after a miss",()=>{
  const b=new StreamBudget(1);
  b.frame(true,72,0);
  assert.equal(b.remainingMs,1);
  b.charge("plants",0,0,.2);
  b.charge("region",320*1024,0,.25);
  assert.equal(b.remainingMs,.55);
  assert.equal(b.admit("terrain",200*1024),false);
  assert.equal(b.admit("terrain",192*1024),true);
  for(const [t,ms] of [[30,.5],[44,.5],[58,.5],[72,1]]){
    b.frame(true,72,t);
    assert.equal(b.remainingMs,ms);
    assert.equal(b.remainingBytes,ms*512*1024);
  }
  assert.equal(b.totals.misses,1);
  assert.equal(b.totals.terrain.skips,1);
  b.frame(false,72,86);
  assert.equal(b.remainingBytes,Infinity);
  const lean=new StreamBudget(2);
  lean.frame(true,72,0);
  lean.frame(true,72,30);
  assert.equal(lean.remainingBytes,128*1024);
});

test("wind reuses unchanged targets while preserving flutter, calm and restarts",()=>{
  let targets=0,q=0,stops=0;
  const param=()=>({value:0,setTargetAtTime(){targets++;}});
  const link={connect(node:unknown){return node;}};
  const context={
    currentTime:0,createBuffer:()=>({getChannelData:()=>new Float32Array(32)}),
    createBufferSource:()=>({...link,playbackRate:param(),start(){},stop(){stops++;}}),
    createGain:()=>({...link,gain:param()}),
    createBiquadFilter:()=>({...link,frequency:param(),Q:{set value(n:number){q++;}}}),
  };
  const audio=new WindAudio(2);
  const update=(force:number)=>audio.update({context,effects:{}} as never,woodlandSounds,force,0,.5);
  update(.5);update(.5);
  assert.deepEqual([targets,q],[5,2]);
  context.currentTime=.1;
  update(.5);
  assert.equal(targets,6);
  update(0);
  assert.equal(stops,2);
  update(.5);
  assert.deepEqual([targets,q],[13,4]);
});

test("native-size shader trial borrows the bake slot only for eligible ground",async()=>{

  const {weathered}=await import("../src/weathering.js");
  const {original}=await import("../src/catalog.js");
  const {highland}=await import("../src/geology.js");
  const m=weathered(new T.MeshLambertMaterial());
  m.paint({...original,geology:highland,layers:[{material:"humus"},{material:"talus",slope:[32,90]},{material:"snow",slope:[0,52]}]});
  const shader={...T.ShaderLib.lambert,uniforms:{} as Record<string,T.IUniform>};
  m.onBeforeCompile(shader as never,{getContext:()=>({})} as never);
  assert.ok(shader.fragmentShader.includes("smoothstep(32.,48.,length(vViewPosition))"));
  assert.equal(shader.uniforms.forgeDistant.value,true);
  m.bake.on.value=true;
  assert.equal(shader.uniforms.forgeDistant.value,false);
  m.dispose();
});

test("oversized items progress in age order and cannot starve later owners",()=>{
  const b=new StreamBudget(2),large={},plant={};
  for(let i=0;i<5;i++){
    b.frame(true,72,i*14);
    b.charge("terrain",256*1024,0,.5);
    assert.equal(b.admit("terrain",400*1024,large),i===3);
    assert.equal(b.admit("plants",0,plant),i===4);
  }
  assert.equal(b.totals.terrain.oversize,1);
  assert.equal(b.totals.plants.maxWait,4);
});

test("a cancelled XR stage releases all admitted proxies while preserving the old scene",async()=>{
  const {RegionStage}=await import("../src/region-stage.js");
  const scene=new T.Scene(),existing=new T.Group();
  scene.add(existing);
  const stage=new RegionStage(scene,{xr:{isPresenting:true,getSession:()=>({frameRate:72})}} as never);
  streamBudget.frame(true,72);
  streamBudget.charge("plants",0,0,1);
  let valid=true,made=0,released=0;
  const pending=stage.prepare([1,2,3],()=>{
    made++;
    const mesh=new T.Mesh(new T.BoxGeometry());
    mesh.geometry.addEventListener("dispose",()=>released++);
    return mesh;
  },()=>valid);
  valid=false;
  stage.frame();
  assert.equal(await pending,undefined);
  assert.equal(made,1);
  assert.equal(released,made);
  assert.deepEqual(scene.children,[existing]);
  streamBudget.frame(false,72);
});

test("the lighting worker transfers all atlases together, preserves order and recovers detached input",async()=>{
  const {preparePlace}=await import("../src/place-load.js");
  const {gather}=await import("../src/place-file.js");
  const fixture:PlaceParts={key:"place",mood:"day",rooms:[]};
  for(let i=0;i<5;i++)fixture.rooms.push({key:String(i),min:[0,0,0],max:[1,1,1],main:-1,lamp:[0,0,0],pitch:1,
    air:[1,1,1],sheets:[{w:2,h:1,u0:0,v0:0,dir:0,turned:false,offsets:[0]}],
    pieces:[{size:[1,1,1],origin:[i,0,0],min:[0,0,0]}],
    light:Uint8Array.from({length:36},(_,j)=>i+j)});
  const expected=gather(fixture);
  const bytes=await writePlace(fixture),source=new Blob([bytes]);
  let active=0,max=0,detached=0,transferred=0;
  // Run the actual worker handler through structured-clone boundaries.
  const scope={onmessage:null as any,postMessage:null as any};
  Object.assign(globalThis,{self:scope});
  await import("../src/place-worker.js");
  const create=(failure=false)=>{
    active++;max=Math.max(max,active);
    return {
      onmessage:null as any,onmessageerror:null as any,
      terminate(){active--;},
      postMessage(message:any,transfer:ArrayBuffer[]){
        const data=structuredClone(message,{transfer});
        if(message.data.byteLength===0)detached++;
        if(failure){this.onmessageerror();return;}
        scope.postMessage=(value:any,options?:StructuredSerializeOptions)=>{
          const reply=structuredClone(value,options);
          if(options?.transfer?.length===3)transferred++;
          this.onmessage({data:reply});
        };
        void scope.onmessage({data});
      },
    };
  };
  const opened=await Promise.all([preparePlace(source,"day",2,()=>create() as never),
    preparePlace(source,"day",4,()=>create(true) as never)]);
  for(const file of opened)assert.deepEqual(file,expected);
  assert.deepEqual([active,max,detached,transferred],[0,1,2,1]);
  await assert.rejects(preparePlace(source,"night",2,()=>create() as never),/different mood/);
  await assert.rejects(preparePlace(source.slice(0,-2),"day",2,()=>create() as never),/cut short/);
  assert.deepEqual(await preparePlace(source,"day",2,()=>{throw Error("worker unavailable");}),expected);
  assert.equal(active,0);
});
