import {expect,it,vi} from "vitest";
import * as T from "three";
vi.hoisted(()=>vi.stubGlobal("__waterMirror",true));
import {rainMirrorLight,rainMirrorPars,waterMirrorPars} from "../src/mirror-light.js";
import {LocalReflection,reflectionGLSL,roomGroundGLSL} from "../src/local-reflection.js";
import {Surroundings} from "../src/surroundings.js";
import {waterMirrorLight,seaMirrorPars,seaMirrorLight,seaSkyLight} from "../src/mirror-light.js";
import {Blockout,groundMaterial} from "../src/blockout.js";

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
