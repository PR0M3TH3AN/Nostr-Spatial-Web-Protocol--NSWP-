import { expect,it,vi } from "vitest";
import { Group, Mesh, PerspectiveCamera, Vector3 } from "three";
import { chrLevelCards,chrPeople,chrRead,type ChrAnchor } from "../src/character-level-data.js";
import { chrCircuit,chrContacts,chrGap,chrHome,chrLand,chrPath,chrRoam,chrTrack,chrTravel } from "../src/character-level-route.js";
import type { WorldKit } from "../../shared/world.js";
import { armWorkspace } from "../src/arm-workspace.js";
import { railGroups,topGroups } from "../src/workspace.js";
import type { UiAction,UiSectionView } from "nswp-sdk/ui";
import { ChrVisit,chrPick } from "../src/character-level-edit.js";
import { ChrLevel } from "../src/character-level.js";
import { ChrLevelRender,chrDetail } from "../src/character-level-render.js";
import { normalize,stateRoot } from "../src/voxel/recipe.js";
import { studio,type Block } from "../src/voxel/studio.js";
import { stairPlan } from "../src/voxel/storeys.js";
import { checked,fileOf,fromFile } from "../src/library.js";
import { made } from "./workshop-page.js";
import type { Subject } from "../src/transform-handles.js";
import type { Forge } from "../src/forge.js";

vi.hoisted(()=>vi.stubGlobal("__forgeCast",true));
// The numbers go up from 1 here, so that they can be named.
chrPick.free=taken=>{let id=1;while(taken(id))id++;return id;};
const ground=()=>normalize({seed:7,terrain:{heightMm:0,baseMm:0}});
const dog:ChrAnchor={id:1,who:"dog",x:-3000,y:0,z:0,mode:"roam",size:100,turn:90,ring:4000};
const place={do:"place",who:"dog",x:-3,z:0,mode:"roam",turn:-270,ring:4};
const flat=()=>0;
function finish<T>(gen:Generator<void,T>){
  for(let i=0;i<4000;i++){const part=gen.next();if(part.done)return part.value;}
  throw Error("unbounded search");
}

it("offers 6 walking and 9 standing choices and saves one reversible job through the workshop",async()=>{
  const t=made(ground());
  const before=JSON.stringify(t.page.recipe());
  expect(chrLevelCards.filter(c=>c.shelf==="moving")).toHaveLength(6);
  expect(chrLevelCards.filter(c=>c.shelf==="standing").map(c=>c.who)).toEqual(chrPeople);
  expect(await t.run("characters")).toMatchObject({ok:true,available:12,cards:chrLevelCards});
  const job={id:"cast-1",steps:[place,{do:"place",who:"mara",x:2,z:2,size:115}]};
  expect(await t.run("cast",{...job,try:true})).toMatchObject({ok:true,available:10});
  expect(JSON.stringify(t.page.recipe())).toBe(before);
  const result=await t.run("cast",job);
  expect(result).toMatchObject({ok:true,ids:[1,2]});
  expect(await t.run("cast",job)).toEqual(result);
  expect(t.state().cast![0]).toEqual(dog);
  const recipe=t.page.recipe();
  expect(recipe.format).toBe(50);
  const info={world:"a".repeat(24),name:"Dog park",root:await stateRoot(recipe),date:1,seed:7,count:0,parent:null,thumb:"b".repeat(192)};
  const bytes=fileOf({info,recipe});
  expect(fileOf(await fromFile(bytes))).toEqual(bytes);
  t.undo();
  expect(JSON.stringify(t.page.recipe())).toBe(before);
  t.redo();
  expect(t.page.recipe()).toEqual(recipe);
  const step={do:"change",character:1,x:-5,z:1,turn:125,size:85,ring:2.5,mode:"stay"};
  expect(await t.run("cast",{id:"move",steps:[step]})).toMatchObject({ok:true});
  expect(t.state().cast![0]).toEqual({...dog,x:-5000,z:1000,turn:125,size:85,ring:2500,mode:"stay"});
  expect(await t.run("cast",{id:"remove",steps:[1,2].map(character=>({do:"remove",character}))})).toMatchObject({ok:true});
  expect(t.state()).not.toHaveProperty("cast");
  expect(t.page.recipe().format).not.toBe(50);
});

it("refuses invalid, unsafe and overfull edits atomically, without leaking a visit",async()=>{
  const t=made(ground()),visit=new ChrVisit();
  t.page.cast={floor:a=>a.x===7000?null:0,visit};
  for(const step of [{x:0,z:4},{x:-3},{x:7},{x:10,size:500},{x:12,turn:null},{x:12,pose:1},{x:4,who:"tiger"}]){
    expect(await t.run("cast",{id:JSON.stringify(step),steps:[place,{...place,...step}]})).toMatchObject({ok:false});
    expect(t.state().cast).toBeUndefined();
  }
  const steps=Array.from({length:12},(_,i)=>({...place,x:-12+i*2,mode:i===2?"follow":"stay"}));
  expect(await t.run("cast",{id:"many",steps})).toMatchObject({ok:true,available:0});
  expect(await t.run("cast",{id:"too many",steps:[place]})).toMatchObject({ok:false,error:expect.stringMatching(/12/)});
  expect([...visit.following]).toEqual([3]);
  visit.following=new Set();
  expect((await t.run("characters")).characters).toEqual(expect.arrayContaining([expect.objectContaining({character:3,mode:"stay"})]));
  for(const input of [[],[dog,dog],[{...dog,pose:1}],[{...dog,size:NaN}],[{...dog,mode:"constructor"}]])
    expect(()=>chrRead(input,32000)).toThrow();
  for(const format of [26,37,45,54,8999])expect(()=>checked({...ground(),format})).toThrow(/newer Forge/);
});

it("takes a dry detour around a wall, stays within the ring and samples the same position on late join",()=>{
  const start=chrHome(dog);
  const floor=(x:number,z:number)=>Math.abs(x+1.7)<.28&&Math.abs(z)<1.1||z>2?null:.06*z;
  const dest={x:0,z:0,y:0};
  const route=chrTrack([start,...finish(chrPath(start,dest,floor,start,4))]);
  expect(route.points.at(-1)).toEqual(dest);
  expect(route.length).toBeGreaterThan(3.3);
  const walk=finish(chrCircuit(dog,start,floor)),p={...start},q={...start};
  expect(walk.points.at(-1)).toMatchObject({x:start.x,y:0,z:start.z});
  for(let i=0;i<=500;i++){
    chrTravel(walk,walk.length*i/500,p);
    expect(chrGap(p,start)).toBeLessThanOrEqual(4);
    expect(floor(p.x,p.z)).not.toBeNull();
    chrRoam(walk,dog,i/72,1,p);
  }
  chrRoam(finish(chrCircuit(dog,start,floor)),dog,500/72,1,q);
  expect(p).toEqual(q);
  expect(finish(chrCircuit(dog,start,()=>null)).length).toBe(0);
});

const clear={clear:()=>true};
function scene(list:ChrAnchor[]){
  const group=new Group(),r={...ground(),studio:{...studio(),cast:list}};
  return {group,recipe:()=>r,view:{active:false},footing:flat,displays:clear,volumes:clear,fx:clear,
    blockout:{bodyClear:()=>true,planting:clear,water:{waterLevel:()=>-Infinity}}} as unknown as Forge;
}
it("keeps soles on individual treads and tilts to continuous slopes at different sizes",()=>{
  const f=scene([dog]);
  const room={x:1000,z:0,y:0,w:8000,d:7000,h:2600,thickness:150,floors:{above:"+X"}} as Block;
  f.recipe().studio!.blocks.push(room);
  const flight=stairPlan(room,"above");
  f.footing=(_r,_x,z)=>flight.rise*(z*1000-flight.hole.z+flight.pitch)/(flight.run+flight.pitch)/1000;
  const land=chrLand(f,dog);
  for(let i=0;i<flight.count;i++){
    const top=Math.round((i+1)*flight.rise/(flight.count+1))/1000;
    expect(land.solid((flight.hole.x+500)/1000,(flight.hole.z+(i+.7)*flight.pitch)/1000,top)).toBe(top);
  }
  for(const size of [.5,1,2]){
    const sample=chrContacts((x,z)=>.1*x-.2*z,size,chrHome(dog));
    const out={at:{x:0,y:0,z:0},normal:{x:0,y:0,z:0}};
    expect(sample(2,3,0,.08,out)).toBe(true);
    expect(out.at.y).toBeCloseTo(-.4);
    expect(out.normal.x/out.normal.y).toBeCloseTo(-.1);
    expect(out.normal.z/out.normal.y).toBeCloseTo(.2);
  }
});

async function loader(){
  const {figure}=await import("../src/figure-index.js");
  const requests:string[]=[];
  class Loader {
    onmessage?: (e:unknown)=>void;
    postMessage(who:string){requests.push(who);this.onmessage?.({data:{result:figure(who)}});}
    terminate(){}
  }
  vi.stubGlobal("Worker",Loader);
  return requests;
}

it("loads the nine real skins, shares copies, caps full poses, follows only locally and frees the groups",async()=>{
  const requests=await loader(),warnings:string[]=[];
  const list:ChrAnchor[]=Array.from({length:12},(_,i)=>({...dog,id:i+1,who:chrPeople[i%9],mode:i===0?"follow":i===1?"roam":"stay",
    x:i===0?-3000:i===11?20000:1000+1000*(i%4),z:-1000*Math.floor(i/4)}));
  const f=scene(list);
  let loaded!:()=>void;
  const ready=new Promise<void>(done=>loaded=done);
  const view=new ChrLevelRender(f,loaded,s=>warnings.push(s));
  view.browse();await ready;
  expect(warnings).toEqual([]);
  expect(requests).toEqual(chrPeople);
  const eye={x:0,y:1.62,z:0},grant=new Set([1]);
  const update=(following=grant)=>view.update(1/72,eye,following,undefined);
  for(let i=0;i<300;i++)update();
  const stats=view.stats();
  expect(stats.members.filter(m=>m.tier===0)).toHaveLength(4);
  expect(stats.members.at(-1)?.tier).toBe(2);
  expect(stats.members.every(m=>!m.hidden&&!m.planning)).toBe(true);
  expect(stats.count).toBe(12);
  // Keep the original body and contact budget. Only the nearby wolf
  // adds a coat here, in one draw regardless of the number of layers.
  let coats=0;
  f.group.traverseVisible(o=>{
    if(o instanceof Mesh && o.material.name==="people_shell")coats++;
  });
  expect(coats).toBe(1);
  expect(stats.draws-coats).toBeLessThanOrEqual(13);
  expect(stats.triangles).toBeGreaterThan(100);
  expect(chrGap(view.at(1)!,eye)).toBeGreaterThan(.85);
  expect(chrGap(view.at(1)!,eye)).toBeLessThan(1.45);
  update(new Set());
  expect(view.at(1)).toEqual(chrHome(list[0]));
  expect(chrDetail(16,0)).toBe(2);
  const start=performance.now();
  for(let i=0;i<180;i++)update();
  console.log("12 characters, CPU only", (performance.now()-start)/180, "ms per update,",stats.draws,"draws,",stats.triangles,"triangles");
  for(let i=0;i<3;i++){
    view.update(.02,eye,grant,{...dog,id:0},false);
    expect(f.group.children).toHaveLength(2);
    view.clear();
    expect(f.group.children).toHaveLength(0);
  }
},30000);

it("uses the same actions from a hand, a pointer or the Workshop, with one save per drag",async()=>{
  await loader();
  const t=made(ground()),f=scene([]);
  f.recipe=t.page.recipe;
  let grips:Subject|undefined;
  Object.assign(f,{setMode:()=>{},gameSession:1,ready:true,workshopPage:()=>t.page,openInspector:vi.fn(),editorCamera:new PerspectiveCamera(),handles:{dragging:false,show:(s?:Subject)=>{grips=s;}}});
  Object.assign(f.blockout,{interval:500,free:false,terrain:()=>0});
  const actions=new Map<string,UiAction>(),say=vi.fn();
  const kit={controls:{say,add:()=>{}},head:new Vector3(0,1.6,0)} as unknown as WorldKit;
  const tool=new ChrLevel(kit,f);
  t.page.cast=tool;
  tool.actions(row=>actions.set(row.id,row));
  const act=async(name:string,v?:string)=>{
    const row=actions.get("fg-cast-"+name)!;
    expect(row.hidden?.(),name).toBe(false);
    await row.act(v);
  };
  const at=new Vector3(-3,0,0);
  await act("open");
  await act("character-moving-dog");
  await vi.waitFor(()=>expect(tool.stats().ready).toBe(true));
  tool.hover(at);
  expect(tool.stats().preview?.who).toBe("dog");
  expect(tool.begin(at)).toBe(true);
  tool.extend(at.clone().add(new Vector3(1,0,0)));
  tool.extend(at.clone().add(new Vector3(2,0,0)));
  expect(t.state().cast).toBeUndefined();
  await tool.end();
  expect(t.state().cast).toEqual([{...dog,ring:3000}]);
  t.undo();expect(t.state().cast).toBeUndefined();
  t.redo();tool.update(.02);
  // The ring is dragged as it lies there, or set with the slider.
  expect(tool.begin(new Vector3(0,0,0))).toBe(true);
  tool.extend(new Vector3(2,0,0));await tool.end();
  expect(t.state().cast![0].ring).toBe(5000);
  t.undo();
  await act("ring","18");
  expect(t.state().cast![0].ring).toBe(10000);
  t.undo();
  await act("mode-stay");
  // Its walk is planned over several pictures. It can be pressed once it stands there.
  await vi.waitFor(()=>{tool.update(.02);expect(tool.stats().members).toMatchObject([{planning:false}]);});
  // A press on it changes nothing and opens its choices. A drag moves it, one step of Undo.
  const at0=tool.stats().members![0],down=new Vector3(0,-1,0),press=(x:number,z:number)=>{const p=new Vector3(x,0,z),q=tool.aim(new Vector3(x,8,z),down,p)!;return tool.begin(q);};
  const kept=t.state().cast;
  expect(press(at0.x,at0.z)).toBe(true);await tool.end();
  expect(t.state().cast).toBe(kept);expect(f.openInspector).toHaveBeenCalledTimes(1);
  expect(press(at0.x+.2,at0.z)).toBe(true);
  tool.extend(new Vector3(at0.x+.21,0,at0.z));expect(tool.stats().preview).toBeUndefined();
  tool.extend(new Vector3(-6.8,0,2));expect(tool.stats().preview).toMatchObject({id:1,x:-7000,z:2000});
  await tool.end();
  // The Forge's own arrows, ring and cube do the rest.
  for(const [op,by] of [["turn",90],["size",1.25],["x",-500]] as const){tool.handles(false);await grips!.commit(op,by);}
  expect(t.state().cast).toEqual([{...dog,ring:3000,x:-7500,z:2000,turn:180,mode:"stay",size:125}]);
  t.undo();t.undo();t.undo();
  expect(t.state().cast).toMatchObject([{x:-7000,turn:90,size:100}]);
  t.redo();t.redo();t.redo();tool.update(.02);
  await act("mode-follow");
  expect(tool.followed(1)).toBe(true);
  t.undo();tool.update(.02);t.redo();tool.update(.02);
  expect(tool.followed(1)).toBe(true);
  f.gameSession++;
  expect(tool.followed(1)).toBe(false);
  expect(tool.hint).toBe("Dog · Drag to move.");
  await act("back");await act("pick-0");await act("remove");
  expect(t.state().cast).toBeUndefined();
  expect(say.mock.calls).toEqual([["Dog placed · Drag to move."]]);
  tool.close();tool.update(.02);
  expect(f.group.children).toHaveLength(0);
});

it("puts one down on a line through the middle of the map, a hair to its far side",async()=>{
  // In the made-up headset the ray met the ground at z = -0.0000003. Rounded that is -0, which no world may hold: the press did nothing.
  await loader();
  const t=made(ground()),f=scene([]),say=vi.fn();
  f.recipe=t.page.recipe;
  Object.assign(f,{setMode:()=>{},gameSession:1,ready:true,workshopPage:()=>t.page,handles:{dragging:false,show(){}}});
  const tool=t.page.cast=new ChrLevel({controls:{say,add(){}},head:new Vector3(0,1.6,0)} as unknown as WorldKit,f);
  f.clearMap=vi.fn();
  tool.chooseCard("dog");
  expect(f.clearMap).toHaveBeenCalledTimes(1); // a phone's panel lies over the ground
  await vi.waitFor(()=>{tool.update(.02);expect(tool.stats().ready).toBe(true);});
  expect(tool.begin(new Vector3(-2.147,0,-2.8e-7))).toBe(true);
  tool.extend(new Vector3(.853,0,-1.2e-6));await tool.end();
  expect(say.mock.calls).toEqual([["Dog placed · Drag to move."]]);
  expect(t.state().cast).toEqual([{...dog,x:-2147,z:0,ring:3000}]);
  expect(await t.run("cast",{id:"two",steps:[{do:"place",who:"mara",x:-1e-5,z:-6}]})).toMatchObject({ok:true});
  await stateRoot(f.recipe()); // refuses what a save would refuse
});

it("takes a character with Select, and opens its tool with it in hand",async()=>{
  await loader();
  const t=made(ground()),f=scene([]);
  f.recipe=t.page.recipe;
  Object.assign(f,{setMode:()=>{},gameSession:1,ready:true,workshopPage:()=>t.page,handles:{dragging:false,show(){}}});
  const tool=t.page.cast=new ChrLevel({controls:{say:vi.fn(),add(){}},head:new Vector3(0,1.6,0)} as unknown as WorldKit,f);
  await t.run("cast",{id:"one",steps:[{...place,mode:"stay"}]});
  await vi.waitFor(()=>{tool.update(.02);expect(tool.stats().members?.length).toBe(1);});
  const down=new Vector3(0,-1,0),over=(x:number,y=0)=>{const p=new Vector3(x,y,0);tool.seek(new Vector3(x,8,0),down,p);return p;};
  expect(tool.taken(over(4))).toBe(false);
  expect(tool.taken(over(-3,3))).toBe(false); // a roof over it
  expect(tool.active).toBe(false);
  expect(tool.taken(over(-3))).toBe(true);
  expect(tool.stats()).toMatchObject({active:true,selected:1});
  expect(tool.chosen).toEqual({name:"dog"});
  tool.extend(new Vector3(-6,0,0));await tool.end();
  expect(t.state().cast![0]).toMatchObject({x:-6000,z:0});
  t.undo();expect(t.state().cast![0].x).toBe(-3000);
  // Building together they can be taken, too. In somebody's published world they can't.
  f.team={active:true} as never;tool.close();
  expect(tool.taken(over(-3))).toBe(true);
  Object.assign(f,{published:{}});tool.close();
  expect(tool.taken(over(-3))).toBe(false);
});

it("keeps every picture and every choice within the wrist's visible area",()=>{
  const f=scene([dog]);
  const cast=new ChrLevel({controls:{add(){}}} as unknown as WorldKit,f);
  cast.active=true;
  Object.assign(f,{handles:{dragging:false},panel:"entities",editing:true,cast,mode:"off",previewMode:{mode:"game"}});
  Object.assign(f.blockout,{alignment:{mode:"Magnet"}});
  expect(railGroups[0][1]).toContain("Characters");
  const keys=[...topGroups,...railGroups].flatMap(([,list])=>[...list]);
  const actions:UiAction[]=[];
  cast.actions(row=>actions.push(row));
  const press=(id:string)=>actions.find(row=>row.id==="fg-cast-"+id)!.act();
  const sheet=armWorkspace(f,false);
  const context=new Proxy({measureText:(s:string)=>({width:s.length*9})},
    {get:(obj,k)=>Reflect.get(obj,k)??(()=>{})}) as unknown as CanvasRenderingContext2D;
  vi.stubGlobal("Path2D",class {});
  const draw=()=>{
    const items=[...keys.map(label=>({id:"arm-"+label.toLowerCase(),label,kind:"button"})),
      ...actions.filter(a=>!a.hidden?.()).map(a=>({...a,label:typeof a.label==="function"?a.label():a.label,on:a.on?.()}))];
    return sheet.draw(context,{items} as unknown as UiSectionView,"",0,()=>({left:0,wide:1}));
  };
  // The wrist is painted again when the pictures have come, which is after its first showing.
  const view=(cast as unknown as {view:object}).view={revision:0,thumbnail:()=>null,browse(){},leaveShelf(){}},key=()=>armWorkspace(f,false).key;
  const blank=key();view.revision++;expect(key()).not.toBe(blank);
  delete (cast as unknown as {view?:object}).view;
  const {fixed,rows,viewport}=draw();
  expect(fixed.some(b=>b.id==="act:arm-characters")).toBe(true);
  for(const box of fixed)expect(box.y+box.h).toBeLessThan(sheet.height);
  const tiles=rows.filter(b=>b.id.startsWith("act:fg-cast-character-"));
  expect(tiles).toHaveLength(9);
  expect(tiles.map(b=>b.id.split("-").at(-1))).toEqual([...chrPeople]);
  for(const tile of tiles){
    expect(tile.h).toBeGreaterThanOrEqual(80);
    expect(tile.y).toBeGreaterThanOrEqual(viewport.y);
    expect(tile.y+tile.h).toBeLessThanOrEqual(viewport.y+viewport.h);
  }
  press("pick-0");
  const edit=draw(),shown=edit.rows.filter(b=>b.id.startsWith("act:fg-cast-"));
  expect(shown.map(b=>b.id.slice(12))).toEqual(expect.arrayContaining(["mode-stay","mode-roam","mode-follow","ring","remove"]));
  for(const b of shown){expect(b.y).toBeGreaterThanOrEqual(edit.viewport.y);expect(b.y+b.h).toBeLessThanOrEqual(edit.viewport.y+edit.viewport.h);}
});

it("keeps a body away from the spawn, banks and walls even at the edge of its footprint",()=>{
  const f=scene([dog]);
  f.blockout.bodyClear=(x,_y,z)=>x<4||z<0;
  f.blockout.water.waterLevel=(x,z)=>x<-4000&&z<0?100:-Infinity;
  const {clear}=chrLand(f,dog);
  expect(clear(0,4,0)).toBeNull();
  expect(clear(3.9,.5,0)).toBeNull();
  expect(clear(-3.8,-1,0)).toBeNull();
  expect(clear(3,-1,0)).toBe(0);
  expect(clear(31.9,0,0)).toBeNull();
});
