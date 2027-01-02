import {it,expect,vi} from "vitest";
import * as T from "three";
import {readFileSync} from "node:fs";
import {qualityFor,policyCodes,qualityKeys,qualityName,trialPath} from "../src/quality-trials.js";
import {pixelPlan,nativeItem} from "../src/world-pixels.js";
import {meterFor,frameRecord,frameReadings,missed72} from "../src/frame-meter.js";
import {qualityTable} from "../src/quality-table.js";
import {TerrainMesh} from "../src/visibility.js";
// @ts-expect-error Build plugin
import {adaptRenderer} from "../quality-renderer.mjs";

it("limits overrides to the trial build, rejects duplicates and isolates riskier tests",()=>{
  expect(qualityFor(false,"?quality=lean&q.land=1",{world:1}).world).toBe(1);
  expect(qualityName(qualityFor(true,"?quality=balanced&quality=lean&q.sun=2&q.sun=1"))).toBe("reference");
  const lean=qualityFor(true,"?quality=lean");
  expect(qualityName(lean)).toBe("lean");
  expect(lean).toMatchObject({land:0,stereo:0,samples:0,plantFade:0,plantBudget:0,world:2,sun:2});
  expect(new Set(qualityKeys.flatMap(k=>["balanced","lean"].map(p=>{
    const policy=qualityFor(true,new URL(trialPath(p as "lean",k),"https://example.org").search);
    expect(Object.values(policy).filter(Boolean)).toHaveLength(1);
    expect(policy[k]).toBe(p==="lean"?2:1);
    return policyCodes(policy).join("-");
  }))).size).toBe(qualityKeys.length*2);
  expect(trialPath("reference","glass")).toBe("/x10/?quality=reference");
});

it("keeps the native eye layer, rig, reticles and close geometry independent of world pixels",()=>{
  expect(pixelPlan(1680,1760,1,0,4)).toEqual({width:1470,height:1540,samples:4});
  expect(pixelPlan(1680,1760,2,1,4)).toEqual({width:1260,height:1320,samples:2});
  expect(pixelPlan(1680,1760,0,2,4)).toEqual({width:1680,height:1760,samples:1});
  const rig=new T.Group(),eye=new T.Vector3(),object=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());
  object.geometry.computeBoundingSphere();
  const item={object,material:object.material,geometry:object.geometry,renderOrder:0};
  expect(nativeItem(item,[],eye)).toBe(true);
  object.position.z=-10;object.updateMatrixWorld();
  expect(nativeItem(item,[],eye)).toBe(false);
  rig.add(object);
  expect(nativeItem(item,[rig],eye)).toBe(true);
  item.material.alphaTest=.8;
  expect(nativeItem(item,[],eye)).toBe(true);
});

it("instruments exactly the pinned draw path and rejects stale markers",()=>{
  const source=readFileSync("node_modules/three/build/three.module.js","utf8");
  const adapted=adaptRenderer(source);
  for(const marker of ["forgeOpaque","meter.draw(","forgeDepth=shadowCamera","meter.forgeMeter.upload+=array.BYTES_PER_ELEMENT"])
    expect(adapted.split(marker)).toHaveLength(2);
  expect(()=>adaptRenderer(source.replace("opaqueObjects.length > 0 ) renderObjects","opaqueObjects.length ) renderObjects"))).toThrow();
});

it("reports full callback time with per-eye geometry, uploads and no raw samples",()=>{
  const eyes=[new T.Camera(),new T.Camera()],prev=vi.fn();
  const r:any={xr:{isPresenting:true,getCamera:()=>({cameras:eyes})},info:{memory:{geometries:12,textures:16}}};
  const host={renderer:r,afterFrame:prev};
  const meter=meterFor({drawnWith:host} as any)!;
  meter.listen(true);
  const rec=frameRecord();
  const ground=new TerrainMesh();
  for(const [i,gap] of [14,28,42].entries()){
    r.forgeMeter.draw(ground,eyes[0],100);
    r.forgeMeter.draw(ground,eyes[1],85);
    r.forgeMeter.draw(ground,new T.Camera(),1000);
    r.forgeMeter.upload=2048;
    meter.capture(rec,gap);
    host.afterFrame(50,56+i);
  }
  meter.listen(false);
  expect(host.afterFrame).toBe(prev);
  expect(r.forgeMeter).toBeUndefined();
  expect(missed72(1000/72)).toBe(0);
  const turn={name:"full",frames:3,seconds:.084,gpuMs:23,draws:200,triangles:5120} as any;
  frameReadings.set(turn,rec);
  expect(qualityTable("secret",[turn])).toBeUndefined();
  const got=qualityTable("yard",[turn])!;
  expect(got.suite).toBe("x10-world-7");
  expect(got.rows[0]).toEqual(["full",3571,2300,700,800,800,3,3,200,5120,100,85,2048]);
  expect(got.rows.every(row=>row.length===got.columns.length+1)).toBe(true);
  expect(qualityTable("yard",[{...turn}])).toBeUndefined();
  expect(JSON.stringify(got)).not.toContain("work");
});

import {shotReading,shotTable} from "../src/shot-table.js";
it("compares the first shadow with subsequent submissions without charging a prior shot",()=>{
  const old={checks:2,cache:.4,submits:30,shadow:10,programs:5,meshes:4,textures:1};
  const cold=shotReading(old,{...old,shadow:12,submits:31,checks:3,cache:1,programs:7},22,310,456);
  const warm=shotReading(old,old,10,206,331);
  expect(shotTable(false,[cold,warm]).rows).toEqual([
    ["first-shot",0,0,1,2200,200,60,1,310,456,2,0,0],
    ["average-shot",0,0,1,1000,null,null,0,206,331,0,0,0]
  ]);
});

import {installWorldPixels,pixels} from "../src/world-pixels.js";
it("restores both eye viewports before native foreground, refuses a rounded MSAA count and recovers on a new session",()=>{
  const eyes=[new T.PerspectiveCamera(),new T.PerspectiveCamera()],scene=new T.Scene();
  const rig=new T.Group(),main=new T.PerspectiveCamera(),xrLayer=new T.WebGLRenderTarget(3360,1760);
  const obj=(near:boolean)=>{
    const object=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());
    object.geometry.computeBoundingSphere();object.position.z=-9;object.updateMatrixWorld();
    if(near)rig.add(object);
    return {object,geometry:object.geometry,material:object.material,renderOrder:0};
  };
  const items=[obj(false),obj(true)],events:string[]=[];
  let bound=xrLayer,count=4;
  const gl={getParameter:()=>count,checkFramebufferStatus:()=>9,FRAMEBUFFER_COMPLETE:9};
  const buffers={depth:{setMask(){}},color:{setMask(){}}};
  const xr=Object.assign(new T.EventDispatcher(),{isPresenting:true,enabled:true,getCamera:()=>({cameras:eyes})});
  const renderer:any={xr,getRenderTarget:()=>bound,getContext:()=>gl,getScissorTest:()=>false,
    setRenderTarget:(t:T.WebGLRenderTarget)=>{bound=t;},domElement:new T.EventDispatcher(),state:{buffers},
    clear:()=>{expect(bound.width).toBe(1470);},renderBufferDirect:()=>{expect(bound).toBe(xrLayer);events.push("composite");}};
  const kit:any={scene,drawnWith:{renderer,camera:main,foreground:()=>[rig]}};
  const pass=(eye:T.Camera)=>{
    const view=new T.Vector4(eyes.indexOf(eye as T.PerspectiveCamera)*1680,0,1680,1760);
    return renderer.forgeOpaque(scene,eye,view,items,(list:unknown[])=>{
      expect(list).toEqual([items[bound===xrLayer?1:0]]);
      events.push(bound===xrLayer?"native":"scaled");
    },()=>events.push("resolve"),()=>events.push("restore-"+view.x));
  };
  installWorldPixels(kit,{world:1,samples:1});
  expect(pass(eyes[0])).toBe(false);
  expect(pixels.reason).toMatch(/unavailable/);
  expect(bound).toBe(xrLayer);
  count=2;
  xr.dispatchEvent({type:"sessionstart"} as never);
  expect(pass(main)).toBe(false);
  for(const eye of eyes){
    events.length=0;
    expect(pass(eye)).toBe(true);
    expect(events.slice(-5)).toEqual(["scaled","resolve","restore-"+(eye===eyes[0]?0:1680),"composite","native"]);
  }
  expect(pixels.samples).toBe(2);
  xr.dispatchEvent({type:"sessionend"} as never);
  expect(pixels.width).toBe(0);
});
