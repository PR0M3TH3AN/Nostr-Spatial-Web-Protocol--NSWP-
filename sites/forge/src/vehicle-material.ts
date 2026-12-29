import * as T from "three";
import {LocalReflection} from "./local-reflection.js";
import {vertex,fragment} from "./vehicle-shader.js";
import type {BufferSet} from "./vehicle-skin.js";

export function geometry(b:BufferSet){
  const g=new T.BufferGeometry();
  for(const [name,data,width] of [["position",b.p,3],["normal",b.n,3],["uv",b.uv,2]] as const)
    g.setAttribute(name,new T.BufferAttribute(data,width));
  g.setIndex(new T.BufferAttribute(b.index,1));
  return g;
}
export function texture(bytes:Uint8Array){
  const side=Math.sqrt(bytes.length/4);
  const map=new T.DataTexture(bytes,side,side,T.RGBAFormat);
  map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}
// Pass the room's existing LocalReflection here. No camera or capture in
// this material. cameraPosition and viewMatrix are supplied for each eye.
export function material(stage:number,room:LocalReflection){
  const m=new T.RawShaderMaterial({
    glslVersion:T.GLSL3,vertexShader:vertex,fragmentShader:fragment,
    uniforms:{...room.uniforms,own:{value:false},thickness:{value:.007},stage:{value:stage},mode:{value:0},hour:{value:0},
      baseSheet:{value:null},detailSheet:{value:null},finishSheet:{value:null}},
    transparent:stage===1,depthWrite:stage!==1,side:T.DoubleSide,
  });
  m.forceSinglePass=true;
  return m;
}
