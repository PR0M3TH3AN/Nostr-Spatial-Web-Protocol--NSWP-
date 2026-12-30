import { FORMAT_WAITING } from "../src/far-switch.js";
import { expect, it, vi } from "vitest";
import * as THREE from "three";
import { newRecipe, normalize, needsNewer } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";
import { asBackdrop } from "../src/scenery.js";
import { Skybox } from "../src/skybox.js";
import { palettes, skyGroup, skyGroups } from "../src/workspace.js";
import type { Forge } from "../src/forge.js";
import { FarScenery, moved } from "../src/far-scenery.js";
import { TransformHandles } from "../src/transform-handles.js";
import { made } from "./workshop-page.js";
import type { UiAction } from "nswp-sdk/ui";
import { skySpeed } from "../src/sky-speed.js";
import { TestClock } from "../src/test-readout.js";
import type { WorldKit } from "../../shared/world.js";

vi.hoisted(() => vi.stubGlobal("__farScenery", true));
const saved = (side:64|320|640) => normalize({ ...newRecipe(17,side), studio: { ...studio(),
  backdrop: { ...asBackdrop(newRecipe(3)), yaw:37, scale:7, x:16000,z:-16000,y:1234 } } });
it("puts the same picture and adjustments in Sky on both surfaces", () => {
  expect(skyGroups).toContain("Far scenery");
  for (const id of ["fg-far-use","fg-far-tile-0","fg-far-size","fg-far-move"]) {
    expect(palettes.Sky.test(id)).toBe(true);
    expect(skyGroup(id)).toBe("Far scenery");
  }
});
it("recognizes exactly the reserved fit level, and refuses invalid flags", () => {
  const r=saved(64);
  expect(needsNewer({...r,format:FORMAT_WAITING})).toBe(false);
  for(const format of [26,37,45,100,9000,9002]) expect(needsNewer({...r,format})).toBe(true);
  for(const fit of [false,0,1,null,"true",{}]) expect(()=>normalize({...r,studio:{...r.studio,backdrop:{...r.studio!.backdrop,fit}}})).toThrow(/fit/i);
});
for(const side of [64,320,640] as const) {
  it("keeps existing placement and canonical bytes at "+side+" m",()=>{
    const r=saved(side),v=r.studio!.backdrop!;
    expect(v).not.toHaveProperty("fit");
    expect(JSON.stringify(normalize(JSON.parse(JSON.stringify(r))))).toBe(JSON.stringify(r));
    const sky=new Skybox(new THREE.Group(),()=>{});
    sky.apply(r);
    expect(sky.mesh.scale.toArray()).toEqual([7,7,7]);
    expect(sky.mesh.position.y).toBeCloseTo(r.terrain.baseMm/1000-1.234*7);
  });
  it("reads a fitted world with the same relief and anchor at "+side+" m",()=>{
    const r=saved(side);
    const fitted=normalize({...r,format:FORMAT_WAITING,studio:{...r.studio,backdrop:{...r.studio!.backdrop,fit:true}}});
    expect(fitted.format).toBe(FORMAT_WAITING);
    expect(fitted.studio!.backdrop!.fit).toBe(true);
    expect(normalize(fitted)).toEqual(fitted);
    const sky=new Skybox(new THREE.Group(),()=>{});
    sky.apply(fitted);
    const scale=7*side/64;
    expect(sky.mesh.scale.toArray()).toEqual([scale,scale,scale]);
    expect(sky.mesh.localToWorld(new THREE.Vector3(16,1.234,-16)).distanceTo(new THREE.Vector3(0,r.terrain.baseMm/1000,0))).toBeLessThan(1e-6);
  });
}


function table(inXR=false) {
  const skybox = new Skybox(new THREE.Group(),()=>{});
  const r=saved(320), state=r.studio!, handles=new TransformHandles(), group=new THREE.Group();
  const camera=new THREE.PerspectiveCamera(55,1,.05,700);
  const middle=new THREE.Vector3(0,r.terrain.baseMm/1000,0);
  camera.position.set(0,34,34).add(middle);
  camera.lookAt(middle);
  camera.updateMatrixWorld();
  const far=new FarScenery(), change=vi.fn(), rows=new Map<string,UiAction>();
  const f={group,skybox,change,handles,blockout:{state},editorCamera:camera,inXR,
    panel:"lighting",view:{active:true},ready:true,recipe:()=>r,root:"now",setMode:()=>far.close()} as unknown as Forge;
  far.controls(f,row=>rows.set(row.id,row),()=>{});
  rows.get("fg-far-move")!.act();
  far.sync(f,false);
  const ray=(at:THREE.Vector3)=>{
    const p=at.multiplyScalar(handles.root.children[0].scale.x).add(middle);
    return new THREE.Ray(camera.position.clone(),p.sub(camera.position).normalize());
  };
  // The ring lies flat round the upright axis. The dot stands where no arrow does, and is lifted as the screen has it.
  const ring=(degrees:number)=>ray(new THREE.Vector3(1.22,0,0).applyAxisAngle(new THREE.Vector3(0,1,0),degrees*Math.PI/180));
  const dot=(up=0)=>ray(handles.corner.addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld,1),up));
  return {far,f,skybox,handles,ring,dot,change,rows,old:state.backdrop!,r};
}

for(const xr of [true,false]) it("one grip release, lost grip and new world, XR="+xr,()=>{
  const {far,f,handles:h,skybox,change,old,ring,dot}=table(xr);
  const id=xr?-1:5;
  expect(h.point(ring(0),id,true)).toBe(true);
  h.move(ring(90),id);
  expect(skybox.mesh.rotation.y).toBeCloseTo(127*Math.PI/180);
  h.cancel();
  expect(skybox.mesh.rotation.y).toBeCloseTo(37*Math.PI/180);
  expect(change).not.toHaveBeenCalled();
  expect(h.point(dot(),id,true)).toBe(true);
  expect(h.hovering).toBe("y");
  h.move(dot(.16),id);
  h.move(dot(.26),id);
  expect(change).not.toHaveBeenCalled();
  h.end(id);h.end(id);
  expect(change).toHaveBeenCalledTimes(1);
  const v=change.mock.calls[0][0].backdrop;
  expect(v.y).toBeLessThan(old.y);
  expect(v.source).toBe(old.source);
  expect(v.fit).toBeUndefined();
  expect(h.point(ring(0),id,true)).toBe(true);
  h.move(ring(90),id);
  Object.assign(f,{root:"new"});
  far.sync(f,false);
  h.end(id);
  expect(change).toHaveBeenCalledTimes(1);
});

it("never rewrites a source or opts into fit from the slider or the shelf",async()=>{
  const {rows,change,old,far}=table();
  const use=vi.fn(), entries=Array.from({length:4},(_,i)=>({name:"Hill "+i}));
  far.shelf={rows:()=>entries,name:r=>r.name,image:vi.fn(),use} as never;
  await rows.get("fg-far-use")!.act();
  await rows.get("fg-far-more")!.act();
  await rows.get("fg-far-tile-0")!.act();
  expect(use).toHaveBeenCalledWith(entries[3],expect.any(Function));
  for(const t of ["-1","23","abc","3","4"])await rows.get("fg-far-size")!.act(t);
  expect(change).toHaveBeenCalledTimes(1);
  expect(change.mock.calls[0][0].backdrop).toEqual({...old,scale:8});
  expect(moved(old,"z",3e7,7).z).toBe(-16000);
  expect(moved(old,"y",-3e7,7).y).toBe(24000);
  expect(moved(old,"turn",-99,7).yaw).toBe(298);
  await rows.get("fg-far-clear")!.act();
  expect(change.mock.calls[1][0]).not.toHaveProperty("backdrop");
});

it("checks the shader after a fitted/old swap, square cuts, per-eye depth and overview",()=>{
  const {skybox:sky,r,old}=table();
  sky.mesh.geometry.setIndex([0,1,2]);
  sky.show(true,true);
  expect(sky.mesh.visible).toBe(true);
  const compile=()=>{
    const s={...THREE.ShaderLib.lambert,uniforms:{}} as THREE.WebGLProgramParametersWithUniforms;
    sky.mesh.material.onBeforeCompile(s,{} as THREE.WebGLRenderer);
    return s;
  };
  const legacy=compile();
  expect(legacy.fragmentShader).toContain("2116.");
  for(const side of [64,320,640] as const){
    const world=saved(side);
    sky.place(world,{...old,fit:true});
    expect(sky.mesh.frustumCulled).toBe(false);
    const s=compile(), t=s.uniforms.farTurn.value;
    expect(s.fragmentShader).toContain("max(abs(horizon.x),abs(horizon.y)) < 32.");
    for(const x of [-1,1])for(const z of [-1,1])for(const d of [-.01,.01]){
      const p=sky.mesh.worldToLocal(new THREE.Vector3(x*(side/2+d),0,z*(side/2+d)));
      const a=(p.x-old.x/1000)*old.scale,b=(p.z-old.z/1000)*old.scale;
      expect(Math.max(Math.abs(t.x*a+t.y*b),Math.abs(t.x*b-t.y*a))<32).toBe(d<0);
    }
    expect(s.vertexShader).toContain("gl_Position.w + .05 * projectionMatrix[3][2]");
    for (const eye of [-.032,.032]){
      const proj=new THREE.PerspectiveCamera(60,1,.05,700).projectionMatrix;
      let prev=0;
      for(const depth of [300,600,680,700,720,1400,3000,8000]){
        const clip=new THREE.Vector4(10-eye,2,-depth,1).applyMatrix4(proj);
        const z=Math.fround(Math.min(clip.z,clip.w+.05*proj.elements[14]))/clip.w;
        expect(z).toBeLessThan(1);
        expect(z).toBeGreaterThan(prev);
        prev=z;
      }
    }
  }
  sky.place(r,old);
  expect(sky.mesh.frustumCulled).toBe(true);
  expect(compile().vertexShader).toBe(legacy.vertexShader);
});

it("Workshop can place a snapshot of the open 64 m scene, adjust it, undo, and remove it",async()=>{
  const t=made(newRecipe(7));
  t.page.rehearsing=()=>true;
  t.page.kept=()=>false;
  await t.w.rehearse();
  const use=(set:object)=>({do:"use",asset:"far-scenery",set});
  expect(await t.build("hills",[use({snapshot:true})])).toMatchObject({ok:true});
  expect(t.state().backdrop?.scale).toBe(8);
  expect(await t.build("adjust",[use({scale:11,turn:50,x:1,y:2,z:-3})])).toMatchObject({ok:true});
  expect(t.state().backdrop).toMatchObject({scale:11,yaw:310,x:1000,y:2000,z:-3000});
  expect(await t.build("bad",[use({fit:true})])).toMatchObject({ok:false});
  t.undo();
  expect(t.state().backdrop?.scale).toBe(8);
  expect(await t.build("clear",[use({remove:true})])).toMatchObject({ok:true});
  expect(t.state().backdrop).toBeUndefined();
});

it("measures only the ring, including in a world without atmosphere, then restores it",async()=>{
  vi.stubGlobal("document",Object.assign(new EventTarget(),{hidden:false}));
  vi.stubGlobal("location",new URL("http://localhost/?speed=1"));
  const {f,skybox,old}=table();
  skybox.mesh.geometry.setIndex([0,1,2]);
  const release=vi.fn();
  Object.assign(f,{frameBudget:{hold:()=>0,release},testClock:new TestClock(),previewMode:{mode:"game",lighting:"off"}});
  Object.assign(f.blockout,{water:{},planting:{},atmosphere:{}});
  const kit={controls:{add:vi.fn(),say:vi.fn()}} as unknown as WorldKit;
  const speed=skySpeed(kit,f,true), rows=speed.rows("forge-speed","fg-speed-here",()=>false);
  expect(rows[0].id).toBe("fg-speed-here-scenery");
  expect(rows[0].hidden!()).toBe(false);
  await rows[0].act();
  await new Promise(resolve=>setTimeout(resolve));
  let now=0;
  for(const on of [false,true,true,false]){
    skybox.show(true,true);
    expect(skybox.mesh.visible).toBe(on);
    if(on)skybox.mesh.onAfterRender({xr:{isPresenting:false},getRenderTarget:()=>null} as never);
    for(let i=0;i<=750;i++) {
      f.sceneFrame!(now,20+Number(on),600,on?4:2);
      now+=10;
    }
  }
  expect(f.sceneFrame).toBeUndefined();
  expect(release).toHaveBeenCalledOnce();
  skybox.show(true,true);
  expect(skybox.mesh.visible).toBe(true);
  expect(f.blockout.state.backdrop).toBe(old);
  expect((rows[2].label as ()=>string)()).toContain("21 draws");
  await rows[0].act();
  await rows[0].act();
  skybox.show(true,true);
  expect(skybox.mesh.visible).toBe(true);
  vi.unstubAllGlobals();
});

it("keeps the height dot accessible straight down after a quarter turn",()=>{
  const {f,far,handles:h,old,dot}=table();
  const cam=f.editorCamera!;
  cam.position.set(0,f.recipe().terrain.baseMm/1000+48,0);
  cam.up.set(0,0,-1);
  cam.lookAt(0,f.recipe().terrain.baseMm/1000,0);
  cam.updateMatrixWorld();
  f.blockout.state.backdrop={...old,yaw:90};
  far.sync(f,false);
  // All over the dot, also where an arrow points straight up the screen.
  for(const up of [-.12,0,.12]){
    expect(h.point(dot(up),1)).toBe(true);
    expect(h.hovering).toBe("y");
  }
});
