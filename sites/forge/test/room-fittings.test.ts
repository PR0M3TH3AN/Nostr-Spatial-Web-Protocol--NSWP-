import {it,expect} from "vitest";
import {Group,Scene,MeshBasicMaterial,Vector3} from "three";
import {Blockout} from "../src/blockout.js";
import {architecture} from "../src/voxel/architecture.js";
import {studio,layout,type Block} from "../src/voxel/studio.js";
import {setFittings} from "../src/room-pieces.js";
import {roomFittings} from "../src/new-kinds.js";
import {normalize,recipeText,stateRoot} from "../src/voxel/recipe.js";
import {checked} from "../src/library.js";
import {applyEdit,difference} from "../src/collaboration.js";
import {rectangle} from "../src/face-pen.js";

const room=(more:Partial<Block>={}):Block=>({type:"room",x:0,y:0,z:0,w:6000,d:5000,h:3000,thickness:200,finish:"gray",roof:true,roofStyle:"flat",...more});
const state=(b:Block)=>layout({...studio(),blocks:[b]});
it("reads, packs and reverses format 32 while ordinary placement is closed",async()=>{
  const r=normalize({seed:1,studio:state(room())});
  expect(()=>setFittings(room(),["frames"])).toThrow();
  const changed=applyEdit(r,difference(r.studio!,state(room({fittings:["skirting","door"]}))));
  expect(changed.format).toBe(32);
  const saved=checked(JSON.parse(recipeText(changed)));
  expect(await stateRoot(saved)).toBe(await stateRoot(changed));
  const undo=applyEdit(saved,difference(saved.studio!,r.studio!));
  expect(recipeText(undo)).toBe(recipeText(r));
  expect(await stateRoot(undo)).toBe(await stateRoot(r));
});
it("rejects unsupported or duplicate fittings",()=>{
  expect(()=>state(room({fittings:["frames","frames"]}))).toThrow();
  expect(()=>state(room({fittings:["cornice"],roof:undefined,roofStyle:undefined}))).toThrow();
  expect(()=>state(room({fittings:["door"],gone:["+Z"]}))).toThrow();
});
it("refits both runs after pulling a wall and stops at a drawn doorway",()=>{
  const parts=(w:number)=>architecture(room({w,fittings:["skirting","cornice"],cuts:[{on:"-Z",points:rectangle(2000,0,3000,2200),depth:-200}]}));
  for(const w of [6000,8000]){
    const back=parts(w).filter(p=>p.z===200&&p.d===26);
    expect(back.filter(p=>p.fitting==="skirting").map(p=>[p.x,p.w])).toEqual([[200,1800],[3000,w-3200]]);
    expect(back.find(p=>p.fitting==="cornice")?.w).toBe(w-400);
  }
});
it("leaves trim off an opening in the top of the wall",()=>{
  const ps=architecture(room({fittings:["cornice"],cuts:[{on:"-Z",points:rectangle(2000,2200,3000,3000),depth:-150}]}));
  expect(ps.filter(p=>p.fitting&&p.z===200).map(p=>p.w)).toEqual([1800,2800]);
});
it("repeats stepped jambs and sills on existing and drawn windows",()=>{
  const parts=architecture(room({fittings:["frames"],openings:[{wall:"-X",offset:0,width:1200,height:1000,sill:900}],
    cuts:[{on:"-Z",points:rectangle(2000,900,3000,2200),depth:-200}]}));
  const trim=parts.filter(p=>p.fitting==="frames");
  expect(trim.length).toBe(6+8+8);
  expect(trim.filter(p=>p.d===112||p.w===112)).toHaveLength(2);
});
it("requires an unobstructed wall pocket beside the entrance",()=>{
  expect(()=>state(room({fittings:["door"],w:3500}))).toThrow(/clear wall/);
  expect(()=>architecture(room({fittings:["door"]}),{"+Z":3000})).toThrow(/own entrance/);
});
it("slides the heavy door and its collider away together then closes behind the visitor",()=>{
  const group=new Group(),b=new Blockout(new Scene(),group,new MeshBasicMaterial());
  b.apply(state(room({fittings:["door"]})));
  const clear=()=>b.clear(3,0,4.9,1.75);
  expect(clear()).toBe(false);
  for(let i=0;i<10;i++)b.viewer(new Vector3(3,1.6,6),false,false,.1);
  expect(clear()).toBe(true);
  for(let i=0;i<10;i++)b.viewer(new Vector3(3,1.6,4.9),false,false,.1);
  expect(clear()).toBe(true);
  for(let i=0;i<10;i++)b.viewer(new Vector3(3,1.6,1),false,false,.1);
  expect(clear()).toBe(false);
});
it("fits and removes pieces in a workshop edit",async()=>{
  roomFittings.open=true;
  try{
    const {made}=await import("./workshop-page.js");
    const t=made();
    const r=await t.build("furnish",[{do:"place",kind:"room",set:{x:0,z:0,y:5,w:6,d:5,fittings:["skirting","frames"]}}]);
    expect(r.ok,r.error).toBe(true);
    expect(t.state().blocks[0].fittings).toEqual(["skirting","frames"]);
    await t.build("remove",[{do:"change",piece:r.pieces![0],set:{fittings:[]}}]);
    expect(t.state().blocks[0].fittings).toBeUndefined();
  }finally{roomFittings.open=false;}
});
it("culls the profiles and fittings with the distant room",()=>{
  const count=(fitted:boolean)=>{
    const group=new Group(),b=new Blockout(new Scene(),group,new MeshBasicMaterial());
    b.apply(state(room(fitted?{fittings:["skirting","cornice","frames","door"]}:{})));
    b.viewer(new Vector3(120,2,120));
    return group.children.reduce((n,o)=>n+("isInstancedMesh" in o?(o as import("three").InstancedMesh).count:0),0);
  };
  expect(count(true)).toBe(count(false));
});
