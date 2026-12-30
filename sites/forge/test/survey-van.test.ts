import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {afterEach,it,expect,vi} from "vitest";
import * as T from "three";
import {VanLine} from "../src/van-line.js";
import {LocalReflection} from "../src/local-reflection.js";
import {vanAssets} from "../src/van-assets.js";
import {cabGlass} from "../src/van-fracture.js";
import {clearVans,VAN_FORMAT} from "../src/van-placement.js";
import {newRecipe,recipeText} from "../src/voxel/recipe.js";
import {studio} from "../src/voxel/studio.js";

const van={x:0,y:0,z:0,yaw:0};
const url=new URL("http://127.0.0.1/");
const world={...newRecipe(3),studio:{...studio(),vans:[van]},format:VAN_FORMAT};
afterEach(()=>{vi.unstubAllGlobals();vi.resetModules();});

it("refuses unsupported vans, allows a reader before a writer, keeps earlier bytes",async()=>{
  const before=recipeText(newRecipe(3));
  expect(()=>recipeText(world)).toThrow(/newer Forge/);
  expect(()=>recipeText({...world,format:undefined})).toThrow(/newer Forge/);
  vi.resetModules();
  vi.stubGlobal("__readSurveyVan",true);
  const {recipeText:read}=await import("../src/voxel/recipe.js");
  expect(read(newRecipe(3))).toBe(before);
  expect(JSON.parse(read(world))).toEqual(world);
  expect(()=>read({...world,format:VAN_FORMAT-1})).toThrow(/newer Forge/);
  expect(VAN_FORMAT).toBe(56);
  expect(()=>read({...world,studio:{...studio(),vans:[{...van,yaw:360}]}})).toThrow(/turn/);
  expect(()=>read({...world,studio:{...studio(),vans:[{...van,x:31000}]}})).toThrow(/inside/);
  expect(()=>read({...world,studio:{...studio(),vans:[{...van,extra:true}]}})).toThrow(/newer/);
  expect((await import("../src/workshop.js")).commands.some(c=>c.name==="van")).toBe(false);
  const {made}=await import("./workshop-page.js");
  const reader=made(JSON.parse(read(world)));
  reader.page.ground=()=>0;
  expect(await reader.run("ground",{x:0,z:0,w:.2,d:.2})).toMatchObject({
    free:false,inTheWay:[{kind:"van",number:1}]
  });
});

it("shares an undoable edit between the card and workshop, with a saved return and no duplicate delivery",async()=>{
  vi.stubGlobal("__readSurveyVan",true);vi.stubGlobal("__surveyVan",true);
  const {made}=await import("./workshop-page.js");
  const {recipeText:text}=await import("../src/voxel/recipe.js");
  const {editVan}=await import("../src/van-edit.js");
  const t=made();t.page.ground=(x,z)=>.6+.01*x;
  const plain=text(t.page.recipe());
  expect(await editVan(t.page,{do:"place",x:0,z:0})).toMatchObject({ok:true});
  const saved=text(t.page.recipe());
  expect(JSON.parse(saved)).toMatchObject({format:VAN_FORMAT,studio:{vans:[{...van,y:600}]}});
  t.undo();expect(text(t.page.recipe())).toEqual(plain);
  t.redo();expect(text(t.page.recipe())).toEqual(saved);
  const edit=(id:string,action:string,rest={})=>t.run("van",{id,do:action,...rest});
  expect(await edit("trial","turn",{yaw:45,try:true})).toMatchObject({ok:true,try:true});
  expect(text(t.page.recipe())).toBe(saved);
  expect(await edit("one","turn",{yaw:-90})).toMatchObject({ok:true});
  expect(t.state().vans![0].yaw).toBe(270);
  expect(await edit("touch","place",{x:2,z:0})).toMatchObject({ok:false,error:expect.stringMatching(/space/)});
  for(const x of [6,6,-6])expect(await edit(String(x),"place",{x,z:0})).toMatchObject({ok:true});
  expect(t.state().vans).toHaveLength(3);
  expect(await edit("extra","place",{x:17,z:0})).toMatchObject({ok:false});
  expect(await edit("move","move",{number:2,x:8,z:1})).toMatchObject({ok:true});
  expect(t.state().vans![1].y).toBe(680);
  expect(await edit("remove","remove",{number:2})).toMatchObject({ok:true});
  expect(t.state().vans).toHaveLength(2);
  t.undo();expect(t.state().vans).toHaveLength(3);
  const restored=text(t.page.recipe());t.open(JSON.parse(restored));
  expect(text(t.page.recipe())).toBe(restored);
  t.page.ground=()=>NaN;
  expect(await edit("air","turn",{yaw:45})).toMatchObject({ok:false});
  expect(text(t.page.recipe())).toBe(restored);
});

it("stands on the ground of the tour's stop",async()=>{
  vi.stubGlobal("__readSurveyVan",true);vi.stubGlobal("__surveyVan",true);
  const scene=(await import("../src/quest-models.js")).van();
  expect(scene.recipe.studio?.vans?.[0].y).toBe(scene.recipe.terrain.baseMm);
});

it("checks the turned footprint, fast crossing and a different story",()=>{
  expect(clearVans([van],2,0,0,1.6)).toBe(true);
  expect(clearVans([van],2,0,0,1.6,{x:-2,z:0})).toBe(false);
  expect(clearVans([van],0,0,0,1.6)).toBe(false);
  expect(clearVans([{...van,yaw:90}],2,0,0,1.6)).toBe(false);
  expect(clearVans([{...van,yaw:90}],0,0,2,1.6)).toBe(true);
  expect(clearVans([van],0,2.5,0,1.6)).toBe(true);
});

function setup(){
  vi.stubGlobal("document",{baseURI:url.href});vi.stubGlobal("location",url);
  const g=new T.Group(),probe=new LocalReflection(),warn=vi.fn();
  const line=new VanLine(g,probe,warn);
  const move=(z:number)=>line.update([van,{...van,x:4000,yaw:90},{...van,x:-4000}],new T.Vector3(0,1.6,z));
  return {g,probe,warn,line,move};
}
function file(path:URL){
  const data=readFileSync(new URL("../"+path.pathname.slice(1),import.meta.url));
  expect(path.pathname).toContain(createHash("sha256").update(data).digest("hex").slice(0,16));
  return new Response(new Uint8Array(data));
}
it("renders three separately sorted copies from two real packs and retires detail on travel",async()=>{
  const {g,line,move,warn,probe}=setup();
  const fetch=vi.fn(file);vi.stubGlobal("fetch",fetch);
  move(100);expect(fetch).not.toHaveBeenCalled();
  move(40);
  await vi.waitFor(()=>expect(line.copies[0].level).toBe("card"));
  const [a,b]=line.copies;
  function check(z:number,level:string,triangles:number,calls:number){
    move(z);
    let draws=0,total=0;
    a.root.traverseVisible(m=>{if(m instanceof T.Mesh){draws++;total+=m.geometry.index.count/3;}});
    expect([a.level,total,draws]).toEqual([level,triangles,calls]);
  }
  check(40,"card",2,1);check(26,"far",1176,1);move(4);
  await vi.waitFor(()=>expect(a.level).toBe("near"),{timeout:5000});
  check(4,"near",33052,3);check(6.3,"near",33052,3);check(10,"middle",7588,3);
  expect(a.body!.material).toBe(b.body!.material);
  expect(a.glass!.material).toBe(b.glass!.material);
  expect(a.glass!.geometry.index).not.toBe(b.glass!.geometry.index);
  expect(a.card!.geometry.attributes.uv.array).not.toEqual(b.card!.geometry.attributes.uv.array);
  const glass=a.glass!.material as T.ShaderMaterial;
  expect(glass.forceSinglePass).toBe(true);
  expect(glass.fragmentShader.match(/uniform sampler/g)).toHaveLength(1);
  expect(glass.uniforms.roomCube).toBe(probe.uniforms.roomCube);
  const broken=cabGlass();
  expect(broken.runs).toEqual(vanAssets.runs);
  expect(broken.geo.index.length).toBe(a.glass!.geometry.index!.count);
  const paint=a.body!.material as T.MeshPhongMaterial;
  const shader={...T.ShaderLib.phong} as Parameters<typeof paint.onBeforeCompile>[0];
  paint.onBeforeCompile(shader,{} as T.WebGLRenderer);
  expect(shader.vertexShader).toContain("vanPoint=position;");
  expect(shader.fragmentShader).toContain("vanSurface(vanPoint,vViewPosition.z,diffuseColor,normal)");
  expect(shader.fragmentShader).toContain("textureLod(map,");
  expect(shader.fragmentShader).not.toContain("baseSheet");
  const map=paint.map!;
  expect(map.mipmaps?.length).toBe(12);
  const freed=vi.fn();map.addEventListener("dispose",freed);
  check(43,"card",2,1);
  expect(freed).toHaveBeenCalledOnce();
  line.update([van],new T.Vector3(0,130,0),true);
  expect(a.level).toBe("far");
  check(90,"hidden",0,0);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(warn).not.toHaveBeenCalled();
  line.dispose();expect(g.children).toHaveLength(0);
});

it("cancels an unfinished approach and ignores late resolution after leaving",async()=>{
  const {g,line,move,warn}=setup();
  let signal:AbortSignal|undefined,finish=()=>{};
  vi.stubGlobal("fetch",(path:URL,init:RequestInit)=>{
    if(path.pathname.includes("far-"))return file(path);
    signal=init.signal!;
    return new Promise<Response>(done=>{finish=()=>done(new Response());});
  });
  move(4);
  await vi.waitFor(()=>expect(line.copies[0].level).toBe("far"));
  move(4);expect(signal?.aborted).toBe(false);
  line.update(undefined,new T.Vector3());expect(signal?.aborted).toBe(true);
  finish();await new Promise(done=>setTimeout(done,0));
  expect(g.children).toHaveLength(0);expect(warn).not.toHaveBeenCalled();
});
