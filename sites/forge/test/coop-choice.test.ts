import {expect,it} from "vitest";
import {buildPage,room} from "./build-page.js";
import {layout,type Studio} from "../src/voxel/studio.js";
import {normalize} from "../src/voxel/recipe.js";
import {sameAgain} from "../src/held-choice.js";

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
it("two alike: the place it had wins, and nothing is never something",()=>{
  const a={x:1},b={x:2};
  expect(sameAgain([a,{...a}],[{...a},{...a}],1)).toBe(1);
  expect(sameAgain([a,b],[b,a],0)).toBe(1);
  expect(sameAgain([a],[a],-1,true)).toBe(-1);
  expect(sameAgain([a],[a,b],1)).toBe(-1);
});
