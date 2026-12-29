import {expect,it,vi} from "vitest";
import * as T from "three";
vi.hoisted(()=>vi.stubGlobal("__waterMirror",true));
import {rainMirrorLight,rainMirrorPars,waterMirrorPars} from "../src/mirror-light.js";
import {LocalReflection,reflectionGLSL,roomGroundGLSL} from "../src/local-reflection.js";
import {Surroundings} from "../src/surroundings.js";
import {waterMirrorLight,seaMirrorPars,seaMirrorLight,seaSkyLight} from "../src/mirror-light.js";
import {Blockout,groundMaterial} from "../src/blockout.js";
import {mirrorScene} from "../src/mirror-scene.js";
import {checked} from "../src/library.js";
import {WaterReflections} from "../src/water-reflections.js";
import {Forge} from "../src/forge.js";
import type {BankCamera} from "../src/mirror-capture.js";

const fakeRenderer=()=>{
  const clear=new T.Color();
  return {autoClear:true,autoClearColor:true,autoClearDepth:true,xr:{enabled:true,isPresenting:false},shadowMap:{enabled:true},
    info:{autoReset:true,render:{calls:2,triangles:9}},getRenderTarget:()=>null,setRenderTarget(){},getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    getClearColor:(c:T.Color)=>c.copy(clear),getClearAlpha:()=>1,setClearColor(){},render(){},
    getDrawingBufferSize:(v:T.Vector2)=>v.set(800,800)} as unknown as T.WebGLRenderer;
};

const pictures=(text:string)=>[...text.matchAll(/uniform\s+(?:\w+\s+)?sampler\w+\s+([^;]+);/g)].flatMap(m=>m[1].split(",").map(s=>s.trim()));

// A headset gives a program 16 pictures, and the guard room's walls use them all.
it("gives only the water a picture more: walls, glass, metal and wet ground keep the programs they have",()=>{
  expect(pictures(waterMirrorPars)).toContain("bankPlane");
  expect(pictures(reflectionGLSL)).toEqual(["roomCube","roomPrior"]);
  expect(pictures(roomGroundGLSL)).toEqual(["roomCube"]);
  expect(rainMirrorPars+rainMirrorLight).toBe("");
  const group=new T.Group(),b=new Blockout(new T.Scene(),group,groundMaterial()),room=new LocalReflection();
  const metal=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.1,metalness:1}));
  group.add(metal);
  const before=metal.material.onBeforeCompile,key=metal.material.customProgramCacheKey;
  const drawn=metal.onBeforeRender;
  new Surroundings(b,group,room);
  metal.onBeforeRender(undefined!,undefined!,undefined!,metal.geometry,metal.material,undefined!);
  expect(metal.onBeforeRender).toBe(drawn);
  expect(metal.material.onBeforeCompile).toBe(before);
  expect(metal.material.customProgramCacheKey).toBe(key);
});

// "Reflections in water: Sky only" has to cost what it cost before there was a mirror, not only look like it.
it("leaves nothing of the mirror behind with the sky alone: no picture, no memory, no work and no part of the water's programs",()=>{
  /** What the graphics chip gets to see without the define. */
  const plain=(text:string)=>{
    const out:string[]=[],on:boolean[]=[];
    for(const line of text.split("\n")){
      const word=line.trim();
      if(/^#ifdef FG_MIRROR\b/.test(word))on.push(false);
      else if(/^#if/.test(word)){on.push(true);out.push(line);}
      else if(word==="#else"&&on.at(-1)===false)on[on.length-1]=true;
      else if(word==="#endif"){if(on.pop()===true&&!/FG/.test(word))out.push(line);}
      else if(on.every(Boolean))out.push(line);
    }
    return out.join("\n");
  };
  for(const part of [waterMirrorPars,waterMirrorLight,seaMirrorPars,seaMirrorLight,seaSkyLight]){
    expect(part).toContain("#ifdef FG_MIRROR");
    expect(plain(part)).not.toMatch(/bank|forgeReflect/);
  }
  const group=new T.Group(),b=new Blockout(new T.Scene(),group,groundMaterial()),room=new LocalReflection();
  const water=new Surroundings(b,group,room),has=()=>{
    const all:unknown[]=[];
    group.traverse(o=>{const m=(o as T.Mesh).material as T.ShaderMaterial|undefined;if(/^forge-(water|sea|ocean)/.test(o.name)&&m)all.push(m.defines?.FG_MIRROR);});
    return all;
  };
  expect(has().length).toBeGreaterThan(0);
  expect(has().every(v=>v!==undefined)).toBe(true);
  const {target}=water.plane as unknown as {target:T.WebGLRenderTarget},freed=vi.fn();
  target.setSize(700,500);target.addEventListener("dispose",freed);
  water.show(false);
  expect(has().every(v=>v===undefined)).toBe(true);
  expect(water.showing).toBe(false);
  expect(freed).toHaveBeenCalled();
  expect([target.width,target.height]).toEqual([1,1]);
  // Not even a look at the renderer, the ground or the map.
  const none=new Proxy({},{get(){throw Error("work");}}) as never;
  expect(()=>water.step(none,none,none,none,.01,false)).not.toThrow();
  water.show(true);
  expect(has().every(v=>v!==undefined)).toBe(true);
  expect(()=>water.step(none,none,none,none,.01,false)).toThrow("work");
});

it("gives the picture and the copies back some seconds after the last pond is gone, not before, and not for water far away",()=>{
  const recipe=checked(mirrorScene()),scene=new T.Scene(),group=new T.Group(),b=new Blockout(new T.Scene(),group,groundMaterial());
  scene.add(group);
  b.soil=b.bed=()=>4000;
  b.apply(recipe.studio!);b.refreshPlants(true);
  const water=new Surroundings(b,group,new LocalReflection()),plane=water.plane!;
  const eye=new T.PerspectiveCamera(65,1,.1,120);
  eye.position.set(-14,5.6,21);eye.lookAt(-14,3.9,13);eye.updateMatrixWorld();
  const renderer=fakeRenderer();
  const seconds=(of:typeof recipe,s:number)=>{for(let i=0;i<20*s;i++){
    water.step(renderer,[],of,eye.position,.05,false);
    scene.onBeforeRender(renderer,scene,eye,new T.BufferGeometry(),new T.MeshBasicMaterial(),group);
  }};
  const held=()=>[plane.status.width>1,!!(water as unknown as {camera?:BankCamera}).camera];
  seconds(recipe,1);
  expect(plane.frames).toBeGreaterThan(0);
  expect(held()).toEqual([true,true]);
  // Forty meters on, with the pond still in the world.
  eye.position.x=60;eye.updateMatrixWorld();
  seconds(recipe,10);
  expect(held()).toEqual([true,true]);
  const dry=structuredClone(recipe);dry.studio!.marks=[];
  seconds(dry,2);
  expect(held()).toEqual([true,true]);
  seconds(dry,2);
  expect(held()).toEqual([false,false]);
  // Undo: there again at once.
  eye.position.x=-14;eye.updateMatrixWorld();
  const frames=plane.frames;
  seconds(recipe,1);
  expect(held()).toEqual([true,true]);
  expect(plane.frames).toBeGreaterThan(frames);
  water.dispose();
});

it("tries again after an error, three times at most, then the row tells the truth, and a press starts over",()=>{
  let now=1000;
  vi.spyOn(performance,"now").mockImplementation(()=>now);
  const warned=vi.spyOn(console,"warn").mockImplementation(()=>{});
  const recipe=checked(mirrorScene()),scene=new T.Scene(),group=new T.Group(),b=new Blockout(new T.Scene(),group,groundMaterial());
  scene.add(group);
  b.soil=b.bed=()=>4000;
  b.apply(recipe.studio!);b.refreshPlants(true);
  const water=new Surroundings(b,group,new LocalReflection()),plane=water.plane!,row=new WaterReflections(()=>true,true,"");
  const eye=new T.PerspectiveCamera(65,1,.1,120);
  eye.position.set(-14,5.6,21);eye.lookAt(-14,3.9,13);eye.updateMatrixWorld();
  const renderer=fakeRenderer();
  let fails=true,tries=0;
  renderer.render=()=>{tries++;if(fails)throw Error("no memory");};
  // The Forge's own step of it.
  const f=Object.create(Forge.prototype,{surroundings:{value:water},reflections:{value:row},ready:{value:false}}) as unknown as {showWater():void};
  vi.stubGlobal("document",{hidden:false});
  const seconds=(s:number)=>{for(let i=0;i<20*s;i++){
    now+=50;
    f.showWater();
    water.step(renderer,[],recipe,eye.position,.05,false);
    scene.onBeforeRender(renderer,scene,eye,new T.BufferGeometry(),new T.MeshBasicMaterial(),group);
  }};
  seconds(1);
  expect([tries,plane.broken,row.shows]).toEqual([1,false,"shore"]);
  // It works again on the second try, and fades in.
  seconds(2.5);
  expect(tries).toBe(1);
  fails=false;
  seconds(3);
  expect(plane.frames).toBeGreaterThan(20);
  expect(plane.status.share).toBe(1);
  // A minute without an error, and the first one is forgotten.
  seconds(62);
  fails=true;tries=0;
  seconds(30);
  expect([tries,plane.broken,row.shows,water.showing]).toEqual([4,true,"sky",false]);
  expect(warned).toHaveBeenCalledTimes(5);
  seconds(60);
  expect(tries).toBe(4);
  // Somebody presses the row, and this time it works.
  fails=false;
  row.row().act();
  seconds(1);
  expect([row.shows,water.showing,plane.status.share]).toEqual(["shore",true,1]);
  expect(tries).toBeGreaterThan(10);
  water.dispose();
  vi.restoreAllMocks();
});
