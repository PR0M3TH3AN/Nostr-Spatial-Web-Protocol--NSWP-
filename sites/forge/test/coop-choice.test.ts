import {expect,it} from "vitest";
import {buildPage,room,rooms} from "./build-page.js";
import {layout,type Studio} from "../src/voxel/studio.js";
import {newRecipe,normalize} from "../src/voxel/recipe.js";
import {sameAgain} from "../src/held-choice.js";
import {applyEdit,difference} from "../src/collaboration.js";
import {site} from "../src/fx-data.js";
import {removeLastCopy} from "../src/fx-tools.js";
import {selection} from "../src/transform-selection.js";
import {assetId} from "../src/studio-assets.js";
import {lantern} from "../src/studio-model.js";

/** Three rooms, on the table as co-op has it, and what somebody else's edit does to them. */
async function together(){
  const p=await buildPage(),{f,b}=p;
  Object.defineProperty(f.view,"active",{value:true,writable:true,configurable:true});
  const theirs=async(edit:(s:Studio)=>void,own=false)=>{
    const s=structuredClone(b.state);edit(s);
    expect(await f.accept(normalize({...f.recipe(),studio:layout(s)}),()=>true,own)).toBe(true);
  };
  await theirs(s=>{s.blocks=[room(0),room(6000,1000),room(15000)];s.lights=[1000,3000].map(x=>({x,y:6000,z:4000,power:30,range:8000,color:0xffcc88}));});
  f.setMode("off","select");
  const choose=(index:number,light=false)=>{b.pick={index,light};b.highlight();};
  return {...p,theirs,choose,xs:()=>b.state.blocks.map(q=>q.x)};
}

it("Delete takes the room that was chosen, also after somebody else deleted an earlier one",async()=>{
  const p=await together(),{b}=p;
  p.choose(1);b.wallTarget={index:1,wall:"+X",cut:-1};
  await p.theirs(s=>{s.blocks.shift();});
  expect(b.selectedBlock?.x).toBe(6000);
  expect(b.wallTarget).toEqual({index:0,wall:"+X",cut:-1});
  b.wallTarget=undefined;
  await p.row("forge-delete").act();await p.settled();
  expect(p.xs()).toEqual([15000]);
});
it("nothing is chosen once somebody else took or changed the chosen piece",async()=>{
  const p=await together(),{b}=p;
  p.choose(1);
  await p.theirs(s=>{s.blocks.splice(1,1);});
  expect(b.pick).toBeNull();
  p.choose(0);
  await p.theirs(s=>{s.blocks[0].finish="orange";});
  expect(b.pick).toBeNull();
});
it("a change of one's own keeps the choice",async()=>{
  const p=await together(),{b}=p;
  p.choose(1);
  await p.theirs(s=>{s.blocks[1].h=3000;},true);
  expect(b.selectedBlock).toMatchObject({x:6000,h:3000});
  // A room just drawn is chosen before it stands.
  b.pick={index:3,light:false};
  await p.theirs(s=>{s.blocks.push(room(24000));},true);
  expect(b.selectedBlock?.x).toBe(24000);
});
it("lights and effects are followed the same way",async()=>{
  const p=await together(),{b,f}=p;
  p.choose(1,true);
  await p.theirs(s=>{s.lights.shift();});
  expect(b.selectedLight?.x).toBe(3000);
  const at=(x:number)=>({...structuredClone(f.fx.draft),x,y:4000,z:4000});
  await p.theirs(s=>{s.effects=[at(1000),at(2000),at(3000)];});
  f.fx.selected=1;
  await p.theirs(s=>{s.effects!.shift();});
  expect(f.fx.current.x).toBe(2000);
  await p.theirs(s=>{s.effects!.shift();});
  expect(f.fx.selected).toBe(-1);
});
/** Two Forges on one world. What the friend does in theirs comes here as co-op sends it. */
async function twoForges(s:Studio){
  const world=normalize({...newRecipe(7),studio:layout(s)}),friend=await buildPage(world),me=await buildPage(world);
  for(const {f} of [friend,me])Object.defineProperty(f.view,"active",{value:true,writable:true,configurable:true});
  const hears=async(theirs:()=>unknown)=>{
    const was=structuredClone(friend.b.state);
    await theirs();await friend.settled();
    const edit=difference(was,friend.b.state);
    expect(await me.f.accept(normalize(applyEdit(me.f.recipe(),edit)),()=>true)).toBe(true);
    expect(me.b.state).toEqual(friend.b.state);
  };
  return {friend,me,hears};
}
const models=()=>["one","two","three"].map((name,i)=>{
  const model=lantern();model.parts[0].name=name;
  return {hash:assetId(model),model,poses:[{x:i*2000,y:4000,z:1000,scale:100,yaw:0}]};
});
it("the timeline's copy stays the chosen one when a friend deletes a model",async()=>{
  const {friend,me,hears}=await twoForges({...rooms(),models:models()}),{f,b}=me;
  const solid=()=>b.state.models!.map(m=>[m.poses[0].x,m.poses[0].solid]);
  f.fx.poseIndex=1;
  await hears(()=>friend.f.change(removeLastCopy(friend.b.state,friend.b.state.models!.find(m=>m.poses[0].x===0)!)));
  expect(f.fx.pose?.x).toBe(2000);
  await me.row("fg-fx-copy-solid").act();await me.settled();
  expect(solid()).toEqual([[2000,1],[4000,undefined]]);
});
it("no copy is chosen once a friend deleted that one",async()=>{
  const {friend,me,hears}=await twoForges({...rooms(),models:models()});
  me.f.fx.poseIndex=0;
  await hears(()=>friend.f.change(removeLastCopy(friend.b.state,friend.b.state.models!.find(m=>m.poses[0].x===0)!)));
  expect([me.f.fx.poseIndex,me.f.fx.pose]).toEqual([-1,undefined]);
});
it("the model chosen with Select stays that one when a friend deletes or moves another, and Delete takes it alone",async()=>{
  const [one]=models();
  one!.poses=[0,2000,4000].map(x=>({...one!.poses[0]!,x}));
  const {friend,me,hears}=await twoForges({...rooms(),models:[one!]}),xs=()=>me.b.state.models?.flatMap(m=>m.poses.map(p=>p.x))??[];
  for(const {f} of [friend,me]){f.setMode("off","select");f.panel="build";}
  me.b.copy={hash:one!.hash,copy:1};friend.b.copy={hash:one!.hash,copy:0};
  await hears(()=>selection(friend.f)!.commit("x",-500));
  expect(me.b.selectedCopy?.x).toBe(2000);
  await hears(()=>friend.row("forge-delete").act());
  expect(xs()).toEqual([2000,4000]);
  expect(me.b.selectedCopy?.x).toBe(2000);
  await me.row("forge-delete").act();await me.settled();
  expect(xs()).toEqual([4000]);
  await me.f.undo();await me.settled();
  expect(xs()).toEqual([2000,4000]);
  me.b.copy={hash:one!.hash,copy:0};friend.b.copy={hash:one!.hash,copy:0};
  await hears(()=>friend.row("forge-delete").act());
  expect(me.b.selectedCopy).toBeUndefined();
  expect(me.row("forge-delete").hidden?.()).toBe(true);
});
it("Remove takes the chosen effect when a friend removed an earlier one",async()=>{
  const effects=[1000,2000,3000].map(x=>({...site("Crate"),x,y:4000,z:4000}));
  const {friend,me,hears}=await twoForges({...rooms(),effects}),{f,b}=me;
  const remove=(index:number)=>hears(()=>{friend.f.fx.selected=index;return friend.row("fg-fx-remove").act();});
  f.fx.selected=1;
  await remove(0);
  expect(f.fx.current.x).toBe(2000);
  await me.row("fg-fx-remove").act();await me.settled();
  expect(b.state.effects!.map(e=>e.x)).toEqual([3000]);
});
it("no effect is chosen once a friend removed that one",async()=>{
  const effects=[1000,2000].map(x=>({...site("Crate"),x,y:4000,z:4000}));
  const {friend,me,hears}=await twoForges({...rooms(),effects});
  me.f.fx.selected=0;friend.f.fx.selected=0;
  await hears(()=>friend.row("fg-fx-remove").act());
  expect(me.f.fx.selected).toBe(-1);
  expect(me.row("fg-fx-remove").hidden?.()).toBe(true);
});
it("two alike: the place it had wins, and nothing is never something",()=>{
  const a={x:1},b={x:2};
  expect(sameAgain([a,{...a}],[{...a},{...a}],1)).toBe(1);
  expect(sameAgain([a,b],[b,a],0)).toBe(1);
  expect(sameAgain([a],[a],-1,true)).toBe(-1);
  expect(sameAgain([a],[a,b],1)).toBe(-1);
});
