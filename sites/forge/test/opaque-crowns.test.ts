import { it, expect } from "vitest";
import * as T from "three";
import { OpaqueCrowns } from "../src/opaque-crowns.js";

function batch() {
  const g = new T.BufferGeometry();
  for (const attr of ["forgeLevel","forgeFade"]) g.setAttribute(attr,new T.InstancedBufferAttribute(new Float32Array(12),3));
  const m=new T.MeshLambertMaterial({vertexColors:true});
  const o=new T.InstancedMesh(g,m,4);
  o.count=2;
  return {g,m,o, choice:new OpaqueCrowns(m,shader=>{shader.fragmentShader="solid";})};
}
it("admits only complete, solid batches and immediately restores the original at the first fade",()=>{
  const {g,m,o,choice}=batch();
  choice.select(o);
  expect(o.material).toBe(m);
  choice.enabled=true;
  g.getAttribute("forgeLevel").setX(3,1);
  choice.select(o);
  expect(o.material).not.toBe(m);
  expect(o.material.customProgramCacheKey()).not.toBe(m.customProgramCacheKey());
  const solid=o.material;
  for(const attr of ["forgeLevel","forgeFade"])for(const value of [.25,-1,1,NaN]){
    g.getAttribute(attr).setX(1,value); choice.select(o);
    expect(o.material).toBe(m);
    g.getAttribute(attr).setX(1,0); choice.select(o);
    expect(o.material).toBe(solid);
  }
  choice.enabled=false; choice.select(o); expect(o.material).toBe(m);
});
it("never substitutes cards, grass, clipped or unknown materials",()=>{
  const {g,m,o,choice}=batch();choice.enabled=true;
  o.userData.low=true;choice.select(o);expect(o.material).toBe(m);
  o.userData.low=false;m.alphaTest=.4;choice.select(o);expect(o.material).toBe(m);
  m.alphaTest=0;m.clippingPlanes=[new T.Plane()];choice.select(o);expect(o.material).toBe(m);
  m.clippingPlanes=null;g.deleteAttribute("forgeFade");choice.select(o);expect(o.material).toBe(m);
  const card=o.material=m.clone();choice.select(o);expect(o.material).toBe(card);
});
