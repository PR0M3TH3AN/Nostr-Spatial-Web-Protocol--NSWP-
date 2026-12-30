// Real Forge editors with a local room and worker stand-ins.
import {afterEach,expect,it,vi} from "vitest";
import {pages,type Builder} from "./coop-pages.js";
import {normalize,newRecipe} from "../src/voxel/recipe.js";
import {layout,studio,type Studio} from "../src/voxel/studio.js";
import {assetId} from "../src/studio-assets.js";
import {lantern} from "../src/studio-model.js";
import {onto} from "../src/coop-join.js";
import {difference,applyEdit} from "../src/collaboration.js";

vi.hoisted(()=>vi.stubGlobal("__forgeCast",true));
let open:{close():void}|undefined;
afterEach(()=>{open?.close();open=undefined;vi.restoreAllMocks();vi.unstubAllGlobals();});
const dog={id:1,who:"dog",x:1000,y:4000,z:3000,size:100,turn:0,mode:"stay",ring:3000} as const;
const model=lantern(), lamps=[{model,hash:assetId(model),poses:[1000,4000].map(x=>({x,y:4000,z:0,yaw:0,scale:100}))}];
const flat=(s:Partial<Studio>={})=>normalize({...newRecipe(7),terrain:{baseMm:4000,heightMm:0},studio:layout({...studio(),...s})});
const together=async(s:Partial<Studio>,o:Parameters<typeof pages>[1]={})=>{const p=await pages(flat(s),o); open=p;return p;};
const change=(p:Builder,edit:(s:Studio)=>void)=>{const s=structuredClone(p.b.state);edit(s);return p.f.change(s);};
const xs=(p:Builder)=>p.b.state.models?.flatMap(m=>m.poses.map(x=>x.x)).sort((a,b)=>a-b);

it("moves of the same character conflict, including a delete or a move after deletion",()=>{
  const from=flat({cast:[dog]}),move=flat({cast:[{...dog,x:2300}]}),empty=flat({});
  const send=(s:Studio)=>difference(from.studio!,s);
  expect.soft(onto(send({...from.studio!,cast:[{...dog,z:4000}]}),from,move)).toBe("changed");
  expect.soft(onto(send(empty.studio!),from,move)).toBe("changed");
  expect.soft(onto(send(move.studio!),from,empty)).toBe("gone");
  const turn=onto(send({...from.studio!,cast:[{...dog,turn:90}]}),from,move);
  expect(typeof turn!=="string" && applyEdit(move,turn).studio!.cast).toMatchObject([{x:2300,turn:90}]);
});

it("a late sea adjustment cannot silently overwrite another builder's water height",()=>{
  const from=flat({sea:2000}),theirs=flat({sea:2300});
  expect(onto(difference(from.studio!,{...from.studio!,sea:2500}),from,theirs)).toBe("changed");
});

it("Undo restores my deleted character, leaving a friend's river and my older stroke",async()=>{
  const {guest,host,agree}=await together({cast:[dog]});
  guest.team.propose({stroke:{id:1,op:"add",radiusMm:500,pointsMm:[[9000,4000,9000]]}});
  await agree();
  await change(guest,s=>{delete s.cast;}); await agree();
  expect(guest.b.state.cast).toBeUndefined();
  await change(host,s=>{s.marks=[{kind:"river",radius:1500,points:[[-6000,0,3900],[-6000,5000,3800]]}];});
  await agree();
  await guest.f.undo(); await agree();
  for(const p of [host,guest]){
    expect(p.b.state.cast).toEqual([dog]);
    expect(p.f.recipe().edits).toHaveLength(1);
    expect(p.b.state.marks?.[0].kind).toBe("river");
  }
});

it("Undo restores just my deleted copy even after my friend moves its neighbor",async()=>{
  const {guest,host,agree}=await together({models:lamps});
  await change(host,s=>s.models![0].poses.shift());await agree();
  await change(guest,s=>s.models![0].poses[0].x=5000);await agree();
  expect(xs(host)).toEqual([5000]);
  expect(host.f.canUndo).toBe(true);
  await host.f.undo();await agree();
  expect([xs(host),xs(guest)]).toEqual([[1000,5000],[1000,5000]]);
});

it("Undo pressed while a deleted last copy is in flight restores the model on both pages",async()=>{
  const {guest,host,agree}=await together({models:lamps});
  await change(guest,s=>{delete s.models;});
  await guest.f.undo();await agree();
  expect([xs(host),xs(guest)]).toEqual([[1000,4000],[1000,4000]]);
});

it("four builders keep a pond, river and two strokes with a lost first proposal",async()=>{
  let drop=true;
  const {builders,agree}=await together({},{guests:3,lost:(name,from)=>{
    if(drop && name==="forge:edit" && from[0]==="b"){drop=false;return true;}
    return false;
  }});
  for(const [i,p] of builders.entries()){
    if(i<2)p.team.propose({stroke:{id:1,op:"add",radiusMm:500,pointsMm:[[i?-13000:13000,4000,9000]]}});
    else void change(p,s=>{s.marks=i===2?[{kind:"river",radius:1500,points:[[-6000,0,3900],[-6000,5000,3800]]}]:[{kind:"pond",radius:2000,points:[[6000,0,3900]]}];});
  }
  await agree(16000);
  expect(drop).toBe(false);
  for(const p of builders){
    expect(p.f.recipe().edits).toHaveLength(2);
    expect(p.b.state.marks?.map(m=>m.kind).sort()).toEqual(["pond","river"]);
  }
});
