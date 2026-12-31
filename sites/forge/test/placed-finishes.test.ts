import {expect,it,vi} from "vitest";
import {Group, InstancedMesh, MeshStandardMaterial} from "three";
import {PlacedModels} from "../src/studio-instances.js";
import {lantern} from "../src/studio-model.js";
import {putModel} from "../src/studio-assets.js";

const pose={x:0,y:0,z:0,yaw:0,scale:100};
function pair(){
  const model=lantern(), other=lantern();
  other.parts[0].width+=5;
  model.parts[1].finish=other.parts[1].finish="Glass";
  model.parts[2].finish=other.parts[2].finish="Enamel";
  return putModel(putModel(undefined,model,pose),other,{...pose,x:1000})!;
}
function setup(share:boolean){
  const root=new Group(),placed=new PlacedModels(root,share), assets=pair();
  placed.apply(assets,()=>0);
  const at=(index:number)=>root.children.filter((o):o is InstancedMesh=>o instanceof InstancedMesh&&o.name==="forge-object-"+assets[index].hash)
    .map(o=>o.material as MeshStandardMaterial);
  return {placed,assets,a:at(0),b:at(1)};
}
it("reuses opaque finishes across assets, keeps glass ordered and releases on last owner",()=>{
  const {placed,assets,a,b}=setup(true);
  expect(assets).toHaveLength(2);
  expect(a.some(m=>m.transparent)).toBe(true);
  expect(a.some(m=>!m.transparent)).toBe(true);
  for(const m of a)expect(b.includes(m),m.name).toBe(!m.transparent&&m.name!=="Enamel");
  const m=a.find(m=>b.includes(m))!, disposed=vi.fn();
  m.addEventListener("dispose",disposed);
  placed.drop(assets[0].hash);
  expect(disposed).not.toHaveBeenCalled();
  placed.drop(assets[1].hash);
  expect(disposed).toHaveBeenCalledTimes(1);
});
it("keeps separate renderers and non-optimized assets independent",()=>{
  const {a,b}=setup(false),first=setup(true),second=setup(true);
  expect(a.some(m=>b.includes(m))).toBe(false);
  expect(first.a.some(m=>second.a.includes(m))).toBe(false);
});
it("releases abandoned preparations without invalidating live materials",()=>{
  const {placed,assets,a,b}=setup(true);
  const m=a.find(m=>b.includes(m))!, disposed=vi.fn();
  m.addEventListener("dispose",disposed);
  placed.drop(assets[1].hash);
  const draft=placed.prepare(assets)!;
  for(const _ of draft.build()){ /* complete the pending asset */ }
  draft.dispose();
  expect(disposed).not.toHaveBeenCalled();
  placed.drop(assets[0].hash);
  expect(disposed).toHaveBeenCalledTimes(1);
});
