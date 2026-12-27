import { afterEach, expect, it, vi } from "vitest";
import * as T from "three";
import { Builder } from "../src/builder.js";
import { Forge } from "../src/forge.js";
import { land, wayAgain, type LandAsk } from "../src/landing-job.js";
import { normalize } from "../src/voxel/recipe.js";
import { memory } from "./device-memory.js";
import { campDrawing, campsite } from "../../../trials/forge-ai-camp.mjs";
import { tavern } from "../../../trials/forge-ai-inn.mjs";
import { keepInView } from "../src/agent-lantern.js";

afterEach(()=>vi.unstubAllGlobals());
it("keeps both edges of the name and the lantern on screen without moving the eye",()=>{
  const camera=new T.PerspectiveCamera(70,1.2), space=new T.Group();
  const at=new T.Vector3(6,3,-3);
  keepInView(()=>camera)(space,at,1.1,.65);
  for(const [x,y] of [[-.55,-.13],[.55,.65]]) {
    const p=at.clone().add(new T.Vector3(x,y,0)).project(camera);
    expect(Math.abs(p.x)).toBeLessThan(.9);
    expect(Math.abs(p.y)).toBeLessThan(.9);
  }
  expect(camera.position.toArray()).toEqual([0,0,0]);
});

// Real builder, worker calculation, drawing and materials. A clock and a compiler stand in for a screen.
it.each(["camp","inn"])("prepares the %s with its future lights before publishing any part of the layout",async place=>{
  vi.stubGlobal("Worker",class {
    onmessage!:(event:object)=>void;
    terminate(){}
    async postMessage(job:{land?: LandAsk; way?:Parameters<typeof wayAgain>[0];n:number;job:number;keys?:string[]}) {
      if(job.keys){
        const points=new Float32Array([0,0,0,0,0,1,1,0,0]);
        for(const key of job.keys)queueMicrotask(()=>this.onmessage({data:{job:job.job,key,fieldMs:0,meshMs:0,digest:null,
          mesh:{positions:points.slice(),normals:points.slice(),wear:new Uint8Array(3),paint:new Uint8Array(24),worn:false,indices:new Uint32Array([0,1,2])}}}));
      }else if(job.land||job.way){
        const value=job.land?await land(structuredClone(job.land)):wayAgain(job.way!);
        this.onmessage({data:{n:job.n,value:structuredClone(value)}});
      }
    }
  });
  const pen:object=new Proxy({}, {get:(_,k)=>k==="measureText"?()=>({width:10}):()=>pen,set:()=>true});
  vi.stubGlobal("document",{baseURI:"https://forge.test/",createElement:()=>({width:1,height:1,style:{},getContext:()=>pen})});
  vi.stubGlobal("localStorage",memory().store);
  const at=new T.Vector3(0,1.6,place==="camp"?4.4:11);
  const kit={audio:{context:{state:"suspended"}},scene:new T.Scene(),head:at,editView:(c:()=>void)=>c(),
    sign:()=>new T.Sprite(),controls:{say(){},add(){},means:()=>({on(){},done(){}}),theme:{motion:true}},sound(){},note(){}};
  const f=new Forge(kit as never,normalize({ seed:1,terrain:{heightMm:0} }));
  await f.build();
  await f.change(campDrawing().studio);
  f.view.active=false;
  f.follow(at,.01);
  const b=new Builder(f,kit as never,"Pip");
  b.landing.keeps=false;
  f.exploring=true;
  const start=f.root;
  let frames=0;
  const clock=setInterval(()=>{
    frames++;
    try{ b.update(.05); }catch(e){clearInterval(clock);throw e;}
    f["landingStage"]?.frame();
    f["breathing"].shift()?.();
  },1);
  const names=new Set<string>(), counts=new Set<number>(), shadow=new Set<boolean>(), roots=new Set<string>();
  const uniforms=vi.fn(), flush=vi.fn(), deleteSync=vi.fn();
  let ready=false;
  const program={isReady(){const old=ready;ready=true;return old;},getUniforms:uniforms};
  const renderer={
    xr:{isPresenting:false},shadowMap:{enabled:false},initTexture:vi.fn(),properties:{get:()=>({currentProgram:program})},
    getContext:()=>({flush,fenceSync:()=>({}),deleteSync,isContextLost:()=>false,getSyncParameter:()=>1,SIGNALED:1}),
    compile(obj:T.Object3D,_camera:T.Camera,target:T.Scene){
      const heat=target===kit.scene;
      if(heat){
        obj.traverse(o=>{expect(o.name).toBe("forge-heat");expect(o.layers.mask).toBe(0);});
        return;
      }
      roots.add(f.root);
      shadow.add(this.shadowMap.enabled);
      let n=0;
      target.traverseVisible(o=>{if(o instanceof T.PointLight||o instanceof T.SpotLight)n++;});
      counts.add(n);
      obj.traverse(o=>names.add(o.name));
    }
  };
  f["camera"]=new T.PerspectiveCamera();
  f["renderer"]=renderer as never;
  try{
    await b.workshop.rehearse();
    expect(b.figure["board"].visible).toBe(false);
    b.figure.say("Checking the site");
    expect(b.figure["board"].visible).toBe(true);
    b.figure.say("");
    expect(b.figure["board"].visible).toBe(false);
    const answer=await (place==="camp"?campsite:tavern)(b.run.bind(b),0,0);
    expect(answer.kept).toBe(false);
    expect(roots).toEqual(new Set([start]));
    expect(f.root).not.toBe(start);
    expect(counts).toEqual(new Set([place==="camp"?3:6]));
    expect(shadow).toEqual(new Set([place==="camp"]));
    expect(renderer.shadowMap.enabled).toBe(false);
    expect(names.has("forge-daylight")).toBe(true);
    expect([...names].some(n=>n.startsWith("forge-object-"))).toBe(true);
    if(place==="inn"){
      expect(names.has("forge-weather")).toBe(true);
      expect(names.has("forge-future-building")).toBe(true);
    }
    expect(frames).toBeGreaterThan(5);
    expect(uniforms).toHaveBeenCalled();
    expect(deleteSync).toHaveBeenCalled();
    expect(b.landing.figures.has("signs")).toBe(true);
    expect(b.landing.figures.has("heat shader")).toBe(true);
    expect(b.landing.figures.has("grass")).toBe(true);
    if(place==="camp"){
      expect(b.landing.figures.has("plant maps")).toBe(true);
      expect(b.landing.figures.has("remaining grass")).toBe(true);
      expect(f.blockout.planting["instances"].length).toBe(44);
    }
    expect(f.fx.root.getObjectByName("forge-heat")!.layers.mask).not.toBe(0);
    expect(b.landing.figures.get("compile")!.n).toBeGreaterThan(3);
    expect(f.blockout.state.models?.length).toBeGreaterThan(1);
  }finally{
    clearInterval(clock);
    b.gone();
  }
});
