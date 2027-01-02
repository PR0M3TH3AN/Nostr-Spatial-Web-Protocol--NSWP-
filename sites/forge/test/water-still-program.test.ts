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

it("keeps a lake on the still shader beside a flowing group, including a shared corner after editing",()=>{
  const {mesh,water,plan}=pool(), source=mesh.geometry.clone();
  water.configure({},90,[{x:0,z:0,look:"Marsh"}]);
  // Two adjacent triangles. Corner 3 touches only the world's water.
  source.setIndex([0,1,2,2,1,3]);
  source.addGroup(0,3,0);
  source.addGroup(3,3,1);
  source.userData.parts=[1,0];
  const draw=(attr:string,index:number)=>{
    const g=source.clone();
    g.getAttribute(attr).setX(index,.01);
    water.rebuild(plan,"Lagoon",g);
    const m=mesh.material as unknown as T.ShaderMaterial[];
    expect(m).toHaveLength(2);
    expect(m.every(p=>p.defines.FG_MIRROR===1)).toBe(true);
    return m.map(p=>!!p.defines.FG_STILL);
  };
  expect(draw("current",3)).toEqual([true,false]);
  expect(draw("impact",1)).toEqual([false,false]);
  expect(draw("impact",0)).toEqual([false,true]);
  source.userData.parts=[1,1];
  expect(draw("current",3)).toEqual([false,false]);
});
