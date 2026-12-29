import {expect,it,vi} from "vitest";
import * as T from "three";
vi.hoisted(()=>vi.stubGlobal("__waterMirror",true));
import {rainMirrorLight,rainMirrorPars,waterMirrorPars} from "../src/mirror-light.js";
import {LocalReflection,reflectionGLSL,roomGroundGLSL} from "../src/local-reflection.js";
import {Surroundings} from "../src/surroundings.js";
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
