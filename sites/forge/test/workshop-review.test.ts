import { expect, it } from "vitest";
import { inflateSync } from "node:zlib";
import { innPlan,mendInn } from "../../../trials/forge-ai-inn.mjs";
import { campDrawing } from "../../../trials/forge-ai-camp.mjs";
import { checked } from "../src/library.js";
import { judgePixels } from "../src/agent-pictures.js";
import { made } from "./workshop-page.js";
import type {Step} from "../src/workshop.js";

async function setup(){
  const t=made(checked(campDrawing()));
  expect((await t.run("inspect")).ok).toBe(false);
  t.page.kept=()=>false;
  t.page.rehearsing=()=>true;
  await t.w.rehearse();
  return t;
}

it("finds four distinct views, fixes the lamps, a hanging step, a chair through plaster and a blocked door before one build",async()=>{
  const t=await setup(),before=t.state();
  const plan=await innPlan(t.run,0,0);
  const steps:Step[]=plan.steps;
  const chair=steps.filter(p=>p.asset==="library:seat"||p.asset==="store:bench");
  Object.assign(steps.find(p=>p.asset==="light")!.set!,{power:40,range:6,color:"#ff9647"});
  const step=steps.find(p=>p.kind==="floor"&&p.set?.z===5)!.set!;
  step.y=Number(step.y)+.15;
  Object.assign(chair[0].set!,{x:-3.91,z:-1.65});
  Object.assign(chair[1].set!,{x:0,z:4.42});
  const {fixed,passes}=await mendInn(t.run,plan,0,0);
  expect(passes).toEqual([expect.arrayContaining(["too_orange","floating","inside_wall","door_clearance"]),[]]);
  expect(t.state()).toEqual(before);
  expect((await t.build("checked",fixed.steps)).ok).toBe(true);
  const review=await t.run("inspect");
  expect(review.issues).toEqual([]);
  const images=review.images as {png:string;name:string}[];
  expect(images.map(p=>p.name)).toEqual(["front","hearth","counter","door"]);
  expect(new Set(images.map(p=>p.png)).size).toBe(4);
  for(const p of images){
    const image=Buffer.from(p.png.split(",")[1],"base64");
    expect(image.readUInt32BE(0)).toBe(0x89504e47);
    const raw=inflateSync(image.subarray(41,41+image.readUInt32BE(33)));
    expect(raw.length).toBe(120*(192*3+1));
    expect(new Set(raw).size).toBeGreaterThan(8);
  }
  t.undo();
  expect(t.state()).toEqual(before);
});

it("separates light from structure and replaces a bare shell using a new measured plan",async()=>{
  const t=await setup(),plan=await innPlan(t.run,0,0),steps:Step[]=plan.steps;
  Object.assign(steps.find(p=>p.asset==="sky")!.set!,{hour:1,fill:0,sun:0});
  const dim=await mendInn(t.run,plan,0,0);
  expect(dim.passes).toEqual([expect.arrayContaining(["too_dark"]),[]]);
  const shell=dim.fixed.steps.filter((p:Step)=>p.kind==="room"&&p.set?.door==="+Z"||p.asset==="bartender");
  Object.assign(shell[0].set,{roof:"flat",surfaces:undefined,fittings:undefined});
  delete shell[0].set.surfaces;
  delete shell[0].set.fittings;
  const result=await mendInn(t.run,{job:"crate",steps:shell},0,0);
  expect(result.passes).toEqual([expect.arrayContaining(["single_room","frame","roof","door_leaf","sign","plaster","chimney","bench","daylight"]),[]]);
  expect(judgePixels(new Uint8Array([245,115,20])).tooOrange).toBe(true);
  expect(judgePixels(new Uint8Array([255,227,174])).tooOrange).toBe(false);
  // Lamplight on wood, as the cabin and the tavern have it: warm, and meant to be.
  expect(judgePixels(new Uint8Array([214,150,92])).tooOrange).toBe(false);
});

it("abandons a look if the page changes while drawing",async()=>{
  const t=await setup();
  t.page.breathe=async()=>t.adam(s=>{s.sun=5;});
  expect(await t.run("inspect")).toMatchObject({ok:false,error:expect.stringContaining("changed")});
});

it("checks the former high-contrast wood on a real Studio version",async()=>{
  const t=await setup();
  const {seat}=await import("../src/agent-camp.js");
  const {textures}=await import("../src/environment.js");
  const {assetId}=await import("../src/studio-assets.js");
  const model=structuredClone(seat);
  model.glaze!.layers=[{noise:[textures.indexOf("wood"),105,17,64,16,90,28],blend:"Normal",opacity:100,
    ramp:[[0,0x2f2923],[35,0x544e43],[58,0x928874],[100,0xbdb8a7]]}];
  t.adam(s=>{s.models=[{model,hash:assetId(model),poses:[{x:0,z:0,y:4000,yaw:0,scale:100}]}];});
  expect((await t.run("inspect")).issues).toContainEqual(expect.objectContaining({code:"grain"}));
});

it("photographs only the authored world at its ground offset, restoring the renderer before awaiting pixels",async()=>{
  const t=await setup(),T=await import("three");
  const group=new T.Group(),scene=new T.Scene(),overlay=new T.Group(),visitor=new T.Group();
  group.position.y=-4;
  group.add(overlay);
  scene.add(group,visitor);
  let target:unknown="eyes",count=0;
  const renderer={
    autoClear:false,xr:{enabled:true},getRenderTarget:()=>target,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    setRenderTarget(a:unknown){target=a;},
    render(world:InstanceType<typeof T.Scene>,camera:InstanceType<typeof T.Camera>){
      expect(world.children).toEqual([group]);
      expect(camera.position.y).toBeLessThan(3);
      expect(overlay.visible).toBe(false);
      expect(this.xr.enabled).toBe(false);
      count++;
    },
    async readRenderTargetPixelsAsync(_a:unknown,_x:number,_y:number,_w:number,_h:number,rgba:Uint8Array){
      expect(this.xr.enabled).toBe(true);
      expect(target).toBe("eyes");
      expect(overlay.visible).toBe(true);
      for(let i=0;i<rgba.length;i+=4)rgba.set([220,114,12,255],i);
    }
  };
  t.page.capture=()=>({scene,group,exclude:[overlay],renderer:renderer as never});
  const res=await t.run("inspect");
  expect(res).toMatchObject({ok:true,lighting:"failed",source:"Rendered world",issues:expect.arrayContaining([expect.objectContaining({code:"too_orange"})])});
  expect(count).toBe(4);
  expect(res.issues).toHaveLength(4);
  renderer.readRenderTargetPixelsAsync=async(_a,_x,_y,_w,_h,rgba)=>{rgba.fill(0);};
  const views=[{name:"seat",eye:[1,5,0],aim:[0,5,0]}];
  expect(await t.run("inspect",{views})).toMatchObject({lighting:"failed",images:[{name:"seat",dark:100,tooDark:true}]});
  renderer.readRenderTargetPixelsAsync=async(_a,_x,_y,_w,_h,rgba)=>{rgba.fill(149);};
  expect(await t.run("inspect",{views})).toMatchObject({lighting:"passed",images:[{name:"seat",dark:0}]});
  expect(renderer.autoClear).toBe(false);
  expect(scene.children).toEqual([group,visitor]);
  renderer.render=()=>{throw Error("lost context");};
  expect(await t.run("inspect")).toMatchObject({ok:false,error:"lost context"});
  expect(renderer.xr.enabled&&overlay.visible).toBe(true);
  expect(target).toBe("eyes");
});
