import {expect,it} from "vitest";
import * as T from "three";
import {Landscape} from "../src/landscape.js";
import {studio} from "../src/voxel/studio.js";
import {Water} from "../src/water.js";
import {Wind} from "../src/wind.js";

function pool(){
  const group=new T.Group(), water=new Water(group,new Wind()), plan=new Landscape(256);
  plan.compile({...studio(),sea:-2510},[],()=>true);
  water.configure({waterFX:{clarity:85,edge:0,reach:0}});
  water.mirrors(true);
  water.rebuild(plan,"Lagoon");
  const mesh=group.getObjectByName("forge-water") as T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
  return {mesh,water,plan};
}

it("uses the still program for a flooded sheet without changing the mirror, ripples or foam settings",()=>{
  const {mesh,water,plan}=pool(), m=mesh.material;
  expect(m.defines.FG_STILL).toBe(1);
  expect(m.defines.FG_MIRROR).toBe(1);
  const version=m.version;
  water.configure({waterFX:{edge:60,still:{height:100,size:8,speed:60,noise:20,foam:20}}});
  water.rebuild(plan,"Lagoon");
  expect(mesh.material).toBe(m);
  expect(m.version).toBe(version);
  expect(m.uniforms.froth.value.x).toBe(.2);
  expect(m.uniforms.basin.value.x).toBe(.1);
  expect(m.uniforms.optics.value.y).toBe(.6);
});

it("restores the full program for a single flow, grade, fall or landing in a replacement sheet",()=>{
  const {mesh,water,plan}=pool(), still=mesh.geometry.clone();
  for(const [name,lane] of [["current",0],["current",1],["current",2],["current",3],["impact",0]] as const){
    const edited=still.clone(), a=edited.getAttribute(name);
    a.array[(a.count-1)*a.itemSize+lane]=-.001;
    water.rebuild(plan,"Lagoon",edited);
    expect(mesh.material.defines.FG_STILL).toBe(undefined);
    expect(mesh.material.defines.FG_MIRROR).toBe(1);
    water.rebuild(plan,"Lagoon",still.clone());
    expect(mesh.material.defines.FG_STILL).toBe(1);
  }
});
