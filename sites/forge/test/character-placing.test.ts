// How somebody who has never seen it puts a character down: found in the Library too, looking at them, turned in hand, sized and copied.
import * as T from "three";
import {afterEach,expect,it,vi} from "vitest";
vi.hoisted(()=>{for(const flag of ["__forgeCast","__buildMode","__forgeLibrary"])vi.stubGlobal(flag,true);});
import {buildPage,rooms} from "./build-page.js";
import {canDuplicate,duplicateAction} from "../src/duplicate-chosen.js";
import {ChrLevel} from "../src/character-level.js";
import {chrPeople,type ChrAnchor} from "../src/character-level-data.js";
import {catalog,search,sections,suggest} from "../src/library-list.js";
import {newRecipe,normalize} from "../src/voxel/recipe.js";
import {studio} from "../src/voxel/studio.js";
const pictures=vi.hoisted(()=>({browsed:0,left:0,seen:[] as unknown[]}));
vi.mock("../src/character-level-render.js",()=>({ChrLevelRender:class{
  browse(){pictures.browsed++;} leaveShelf(){pictures.left++;} clear(){} request(){} thumbnail(){} blocked(){} stats(){} ready(){return true;} pins(){return [];}
  update(...a:unknown[]){pictures.seen.push(a[4]);} at(){return new T.Vector3(-3,0,0);} occupied=false;
}}));
afterEach(()=>{vi.restoreAllMocks();pictures.seen=[];});

const one=(id:number,who:ChrAnchor["who"],x:number):ChrAnchor=>({id,who,mode:"stay",x,y:0,z:0,size:100,ring:3000,turn:0});
async function world(cast?:ChrAnchor[]){
  const p=await buildPage(normalize({...newRecipe(7),terrain:{baseMm:0,heightMm:0},studio:{...rooms(),...(cast?{cast}:{})}})),{f}=p;
  Object.defineProperty(f.view,"active",{value:true,writable:true,configurable:true});
  const c=f.cast=new ChrLevel(f.kit,f),added:any[]=[];
  c.actions(r=>added.push(r));
  const camera=new T.PerspectiveCamera();
  Object.defineProperty(f,"editorCamera",{get:()=>camera,configurable:true});
  const eye=(x:number,z:number)=>{camera.position.copy(f.group.localToWorld(new T.Vector3(x,2,z)));camera.updateMatrixWorld(true);};
  return {...p,c,eye,cast:(id:string)=>added.find(r=>r.id==="fg-cast-"+id),all:()=>f.recipe().studio!.cast??[]};
}
const press=async(p:Awaited<ReturnType<typeof world>>,x:number,z:number,to=x)=>{
  await vi.waitFor(()=>expect(p.c.stats().ready).toBe(true));
  expect(p.c.begin(new T.Vector3(x,0,z))).toBe(true);
  p.c.extend(new T.Vector3(to,0,z));await p.c.end();await p.settled();
};

it("everybody we have is in the Library, and a word finds them",()=>{
  expect(sections.slice(0,3)).toEqual(["Models","Characters","Plants"]);
  const cards=catalog(studio(),true);
  expect(cards.filter(c=>c.section==="Characters").map(c=>c.cast)).toEqual([...chrPeople]);
  expect(["dog","robot","people","person","animals","character"].map(w=>search(cards,"All",w)[0]?.section)).toEqual(Array(6).fill("Characters"));
  // An agent has its own command for them.
  expect(suggest(studio(),false,"dog",0).items[0]).toMatchObject({id:"character-dog",requires:"The cast command"});
});
it("whoever is put down looks at the person who does it, a drag or R turns them",async()=>{
  const p=await world();
  p.eye(-20,14);
  expect(p.c.chooseCard("dog")).toBe(true);
  await press(p,-20,4);
  expect(p.all().map(a=>[a.who,a.mode,a.turn])).toEqual([["dog","roam",0]]);
  p.eye(10,4);
  p.c.chooseCard("mara");
  p.c.hover(new T.Vector3(-25,0,4));
  expect(p.c.stats().preview!.turn).toBe(90);
  // One step for each push of the stick.
  p.c.turn(1);p.c.turn(1);p.c.turn(0);p.c.turn(1);p.c.turn(0);p.c.turn(-1);p.c.turn(0);
  expect(p.c.stats().preview!.turn).toBe(105);
  await press(p,-25,4);
  expect(p.all()[1]).toMatchObject({who:"mara",mode:"stay",turn:105});
  p.c.chooseCard("robot");
  await press(p,-25,-4,-28);
  expect(p.all()[2]!.turn).toBe(270);
  expect(p.c.inHand).toBe(false);
  expect(p.c.turn(1)).toBe(false);
});
it("in a headset they look at the head, not at where the screen's camera was left",async()=>{
  const p=await world();
  p.eye(30,-20);
  Object.defineProperty(p.f,"inXR",{get:()=>true,configurable:true});
  (p.c as any).kit.head.copy(p.f.group.localToWorld(new T.Vector3(-30,2,10)));
  p.c.chooseCard("mara");
  // The head is read with each picture, once the drawing part is there.
  await vi.waitFor(()=>expect(p.c.stats().ready).toBe(true));
  p.c.update(.02);
  p.c.hover(new T.Vector3(-10,0,10));
  expect(p.c.stats().preview!.turn).toBe(270);
});
it("a size, and a copy that is like the first, each one Undo",async()=>{
  const p=await world([one(1,"robot",-20000)]);
  p.c.open();await vi.waitFor(()=>expect((p.c as any).view).toBeTruthy());
  p.cast("pick-0").act();
  expect(p.cast("size").slider.text()).toBe("100 %");
  await p.cast("size").act("20");await p.settled();
  expect([p.all()[0]!.size,p.cast("size").slider.text()]).toEqual([150,"150 %"]);
  await p.cast("mode-roam").act();await p.settled();
  await p.cast("ring").act("8");await p.settled();
  p.cast("copy").act();
  expect(p.c.stats()).toMatchObject({selected:0,tool:"place"});
  await press(p,-20,-8);
  const [a,b]=p.all();
  expect(b).toMatchObject({who:"robot",size:150,mode:"roam",ring:5000,x:-20000,z:-8000});
  expect(b!.id).not.toBe(a!.id);
  expect(p.c.stats().selected).toBe(b!.id);
  await p.f.undo();await p.settled();
  expect(p.all()).toEqual([a]);
});
it("a full world says so before the Library makes room",async()=>{
  const p=await world(Array.from({length:12},(_,i)=>one(i+1,"dog",-30000+4000*i)).map(a=>({...a,z:-20000})));
  expect(p.c.chooseCard("mara")).toBe(false);
  expect(p.c.active).toBe(false);
  expect(p.said).toHaveBeenLastCalledWith("This world has 12 characters. Remove one first.");
});
it("the Library has their pictures drawn while it shows them, standing",async()=>{
  const p=await world();
  p.c.showing=true;
  await vi.waitFor(()=>expect((p.c as any).view).toBeTruthy());
  expect(pictures.browsed).toBeGreaterThan(0);
  p.c.update(.02);
  expect(pictures.seen).toEqual(["still"]);
  const left=pictures.left;
  p.c.showing=false;
  expect(pictures.left).toBe(left+1);
  p.c.open();p.c.update(.02);
  expect(pictures.seen.at(-1)).toBe("moving");
});

it("the overview Duplicate shortcut recognizes the chosen character",async()=>{
  const p=await world([one(1,"robot",-20000)]);
  p.c.open();await vi.waitFor(()=>expect((p.c as any).view).toBeTruthy());
  p.cast("pick-0").act();
  expect(canDuplicate(p.f)).toBe(true);
  const id=duplicateAction(p.f)!;
  expect(id).toBe("fg-cast-copy");
  p.cast(id.slice("fg-cast-".length)).act();
  expect(canDuplicate(p.f)).toBe(false);
});

it("character selection, move, turn, size, copy, delete and history",async()=>{
  const p=await world([one(1,"robot",-20000)]);
  const {c,f}=p;
  c.open();await vi.waitFor(()=>expect((c as any).view).toBeTruthy());
  p.eye(-18,3);
  for(const op of ["x","turn","size","copy","remove"] as const){
    p.cast("pick-0").act();
    const before=structuredClone(p.all());
    if(op==="copy"){
      p.cast("copy").act();
      expect(f.putAway()).toBe(true);
      expect(canDuplicate(f)).toBe(true);
      p.cast("copy").act();await press(p,-20,-8);
      expect(p.said.mock.lastCall?.[0]).toMatch(/placed/i);
    }else if(op==="remove")await p.cast("remove").act();
    else{
      c.handles(false);
      await f.handles.source!.commit(op,op==="x"?500:op==="turn"?15:1.2);
    }
    await p.settled();
    const changed=structuredClone(p.all());
    expect(changed,op).not.toEqual(before);
    await f.undo();await p.settled();expect(p.all()).toEqual(before);
    await f.redo();await p.settled();expect(p.all()).toEqual(changed);
    await f.undo();await p.settled();
  }
});
