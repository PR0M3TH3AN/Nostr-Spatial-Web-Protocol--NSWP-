import {expect,it} from "vitest";
import {Vector3} from "three";
import {buildPage,room,rooms} from "./build-page.js";
import {layout,type Studio} from "../src/voxel/studio.js";
import {newRecipe,normalize} from "../src/voxel/recipe.js";
import {sameAgain} from "../src/held-choice.js";
import {applyEdit,difference} from "../src/collaboration.js";
import {site} from "../src/fx-data.js";
import {removeLastCopy} from "../src/fx-tools.js";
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
/** One model that stands in three places. */
const standing=()=>[{...models()[0],poses:[0,2000,4000].map(x=>({...models()[0].poses[0],x}))}];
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

/** The person's own steps. With a builder there: ground-arrives.test.ts. */
const lampAt=(x:number)=>({x,y:6000,z:4000,power:30,range:8000,color:0xffcc88}),crateAt=(x:number)=>({...site("Crate"),x,y:4000,z:4000});
const river=(z:number)=>({kind:"river",natural:true,radius:3000,depth:1500,points:[[-9000,z*1000,4000],[0,z*1000,4000],[9000,z*1000,4000]],falls:{rocks:100}});
async function alone(s:Partial<Studio>){
  const p=await buildPage(normalize({...newRecipe(7),studio:layout({...rooms(),blocks:[],...s})})),{f,b}=p;
  const change=async(edit:(s:Studio)=>void)=>{const s=structuredClone(b.state);edit(s);await f.change(layout(s));await p.settled();};
  const undo=async()=>{await f.undo();await p.settled();},redo=async()=>{await f.redo();await p.settled();};
  return {...p,change,undo,redo};
}
type Page=Awaited<ReturnType<typeof alone>>;
const kinds:[string,(s:Studio)=>object[],Partial<Studio>,(p:Page,index:number)=>unknown,(p:Page)=>number|undefined][]=[
  ["lamp",s=>s.lights,{lights:[1000,2000,3000].map(lampAt)},({b},index)=>{b.pick={light:true,index};},({b})=>b.selectedLight?.x],
  ["room",s=>s.blocks,{blocks:[room(0),room(10000),room(20000)]},({b},index)=>{b.pick={light:false,index};},({b})=>b.selectedBlock?.x],
  ["effect",s=>s.effects!,{effects:[1000,2000,3000].map(crateAt)},({f},index)=>{f.fx.selected=index;},({f})=>f.fx.selected<0?undefined:f.fx.current.x],
  ["model",s=>s.models!,{models:models()},({f},index)=>{f.fx.poseIndex=index;},({f})=>f.fx.pose?.x],
  ["placed model",s=>s.models?.[0].poses??[],{models:standing()},({b},copy)=>{b.tool="select";b.pick=null;b.copy={hash:b.state.models![0].hash,copy};},({b})=>b.selectedCopy?.x],
  ["rock",s=>s.marks!,{marks:[-20,0,20].map(river) as never},({b},mark)=>{b.pickedRock={mark,id:3,x:0,z:0,scale:100};},({b})=>b.pickedRock&&b.state.marks![b.pickedRock.mark].points[0][1]],
];
it.each(kinds)("one's own Undo and Redo keep the chosen %s",async(_,list,s,choose,chosen)=>{
  const p=await alone(s),{b}=p,at=(i:number)=>{const o=list(b.state)[i] as {x?:number;points?:number[][];poses?:{x:number}[]};return o.poses?.[0].x??o.points?.[0][1]??o.x;},[first,second,third]=[0,1,2].map(at);
  await p.change(s=>{list(s).shift();});
  choose(p,1);
  expect(chosen(p)).toBe(third);
  await p.undo();
  expect(list(b.state)).toHaveLength(3);
  expect(chosen(p)).toBe(third);
  await p.redo();
  expect(list(b.state)).toHaveLength(2);
  expect(chosen(p)).toBe(third);
  // The one that comes back wasn't chosen when it went.
  await p.undo();
  choose(p,0);
  expect(chosen(p)).toBe(first);
  await p.redo();
  expect(chosen(p)).toBeUndefined();
  await p.undo();
  expect([second,chosen(p)]).toEqual([at(1),undefined]);
});
it("a piece that Undo and Redo change stays the chosen one",async()=>{
  const p=await alone({blocks:[room(0),room(10000)],lights:[lampAt(1000),lampAt(2000)],effects:[crateAt(1000),crateAt(2000)],models:models()}),{b,f}=p;
  await p.change(s=>{s.blocks[1].h=3000;s.lights[1].x=2500;s.effects![1].x=2500;s.models![1].poses[0].x=2500;});
  for(const [step,h,x] of [[p.undo,3200,2000],[p.redo,3000,2500]] as const){
    b.pick={light:false,index:1};f.fx.selected=1;f.fx.poseIndex=1;
    await step();
    expect([b.selectedBlock?.h,f.fx.current.x,f.fx.pose?.x]).toEqual([h,x,x]);
    b.pick={light:true,index:1};
    await (step===p.undo?p.redo:p.undo)();
    expect(b.selectedLight?.x).toBe(4500-x);
    await step();
  }
});
it("an opening is followed in its wall, and Delete takes neither the wall nor the one beside it once it is gone",async()=>{
  const cut=(offset:number)=>({wall:"+X" as const,offset,width:800,height:1000,sill:900}),p=await alone({blocks:[{...room(0),openings:[-2000,0,2000].map(cut)}]}),{b}=p;
  await p.change(s=>{s.blocks[0].openings!.shift();});
  p.f.setMode("off","select");
  b.pick={light:false,index:0};b.wallTarget={index:0,wall:"+X",cut:1};
  await p.undo();
  expect(b.wallTarget).toEqual({index:0,wall:"+X",cut:2});
  await p.redo();
  expect(b.wallTarget).toEqual({index:0,wall:"+X",cut:1});
  await p.undo();
  b.wallTarget={index:0,wall:"+X",cut:0};
  expect(p.row("forge-delete").hidden?.()).toBe(false);
  await p.redo();
  // The panel of its wall stays, and Delete has nothing to take: not the wall, and not the one beside it.
  const left=b.state,del=p.row("forge-delete"),nothing=async()=>{
    expect([b.pick,b.wallTarget?.wall,del.hidden?.()]).toEqual([{light:false,index:0},"+X",true]);
    await del.act();await p.settled();
    expect(b.state).toBe(left);
  };
  await nothing();
  await p.undo();await p.redo();
  expect([b.pick,del.hidden?.()]).toEqual([{light:false,index:0},true]);
  // Pressed again, it is there to be taken.
  b.wallTarget={index:0,wall:"+X",cut:0};
  expect(del.hidden?.()).toBe(false);
});
it("a wall that was chosen without an opening stays the choice when Undo brings one back",async()=>{
  const p=await alone({blocks:[{...room(0),openings:[{wall:"+X",offset:0,width:800,height:1000,sill:900}]}]}),{b}=p;
  await p.change(s=>{delete s.blocks[0].openings;});
  p.f.setMode("off","select");
  b.pick={light:false,index:0};b.wallTarget={index:0,wall:"+X",cut:0};
  await p.undo();
  expect(b.wallTarget).toEqual({index:0,wall:"+X",cut:-1});
  expect(p.row("forge-delete").label).toBeTypeOf("function");
  expect((p.row("forge-delete").label as ()=>string)()).toBe("Delete wall");
});
it("a drawn shape is followed on its wall, and Delete never takes the room in its place",async()=>{
  const shape=(x:number)=>({on:"+X" as const,points:[[x,900],[x+600,900],[x+600,1500],[x,1500]] as [number,number][],depth:-100}),p=await alone({blocks:[{...room(0),cuts:[1000,3000,5000].map(shape)}]}),{b}=p;
  const start=()=>b.penFace.selected&&b.state.blocks[0].cuts![b.penFace.selected.index].points[0][0];
  await p.change(s=>{s.blocks[0].cuts!.shift();});
  const pick=(index:number)=>{b.pick={light:false,index:0};b.penFace.select(b.state.blocks[0],0,index);b.highlight();};
  pick(1);
  await p.undo();
  expect(start()).toBe(5000);
  await p.redo();
  expect(start()).toBe(5000);
  await p.change(s=>{s.blocks[0].cuts![1].depth=-60;});
  pick(1);
  await p.undo();
  expect([start(),b.state.blocks[0].cuts![1].depth]).toEqual([5000,-100]);
  await p.undo();
  pick(0);
  await p.redo();
  expect([start(),b.pick,p.row("forge-delete").hidden?.()]).toEqual([undefined,{light:false,index:0},true]);
  // The same room pressed once more, by a hand that kept still.
  p.f.setMode("off","select");
  expect(p.row("forge-delete").hidden?.()).toBe(true);
  b.hover=b.pick;b.begin(new Vector3(3,5,4));
  expect((p.row("forge-delete").label as ()=>string)()).toBe("Delete room");
});
it("a step in co-op that is one's own lets go of what it takes away",()=>{
  const a={x:1},b={x:2},c={x:3};
  expect(sameAgain([a,b],[b],0,true)).toBe(-1);
  expect(sameAgain([a,b],[c],0,true)).toBe(-1);
  expect(sameAgain([a,b],[b,c],0,true)).toBe(-1);
  expect(sameAgain([a,b],[c,b],0,true)).toBe(0);
  expect(sameAgain([b],[a,b],0,true)).toBe(1);
});
it("a wall that a step takes out of the room's outline leaves Delete nothing",async()=>{
  const traced=(...points:[number,number][])=>({...room(0),w:8000,d:8000,sketch:{entrance:0,points}}),p=await alone({blocks:[traced([0,0],[8000,0],[8000,8000],[0,8000])] as never}),{b}=p;
  await p.change(s=>{s.blocks[0]=traced([0,0],[8000,0],[8000,3000],[3000,3000],[3000,8000],[0,8000]) as never;});
  p.f.setMode("off","select");
  b.pick={light:false,index:0};b.wallTarget={index:0,wall:5,cut:-1};
  expect(p.row("forge-delete").hidden?.()).toBe(false);
  await p.undo();
  expect([b.pick,p.row("forge-delete").hidden?.()]).toEqual([{light:false,index:0},true]);
});
