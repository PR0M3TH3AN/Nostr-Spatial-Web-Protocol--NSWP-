// Two people build together, and each press counts: also in the second after the other one's.
import * as T from "three";
import {afterEach,expect,it,vi} from "vitest";
import {pages,type Builder} from "./coop-pages.js";
import {buildPage} from "./build-page.js";
import {Coop} from "../src/coop.js";
import {layout,studio} from "../src/voxel/studio.js";
import {newRecipe,normalize} from "../src/voxel/recipe.js";
import {lantern} from "../src/studio-model.js";

let open:{close():void}|undefined;
afterEach(()=>{open?.close();open=undefined;vi.restoreAllMocks();vi.unstubAllGlobals();});
const flat=(s:object={})=>normalize({...newRecipe(7),terrain:{baseMm:4000,heightMm:0},studio:layout({...studio(),...s} as never)} as never);
const together=async(s:object={},o:Parameters<typeof pages>[1]={})=>{const p=await pages(flat(s),o);open=p;return p;};
const spots=({b}:Builder)=>(b.state.models??[]).flatMap(m=>m.poses.map(p=>p.x)).sort((a,b)=>a-b);
const press=(p:Builder,x:number,z=0)=>p.f.begin(new T.Vector3(x,4,z),"mouse");
const inHand=(p:Builder)=>{p.f.placeModel(lantern(),0,100);p.words.length=0;};

it("a friend's press right after the host's stands, on both pages",async()=>{
  const {host,guest,agree}=await together();
  inHand(host);inHand(guest);
  press(host,1);
  await vi.waitFor(()=>expect(spots(guest)).toEqual([1000]),{timeout:5000,interval:5});
  press(guest,2);
  await agree();
  expect([spots(host),spots(guest),guest.words]).toEqual([[1000,2000],[1000,2000],[]]);
},60000);
const ten=[...Array(10).keys()],both=ten.flatMap(i=>[(i+1)*1000,(i+1)*-1000]).sort((a,b)=>a-b);
const near=(p:Builder)=>spots(p).map(x=>Math.round(x/1000)*1000+0);
/** As each device presses: down, a picture, and up again. */
const ways:Record<string,(p:Builder)=>(x:number)=>Promise<void>>={
  mouse:p=>{p.look([0,34,1],[0,4,0]);return async x=>{p.send("pointerdown",[x,4,0]);await p.after(12);p.send("pointerup",[x,4,0]);};},
  finger:p=>{p.look([0,34,1],[0,4,0]);return async x=>{p.send("pointerdown",[x,4,0],"touch");await p.after(12);p.send("pointerup",[x,4,0],"touch");};},
  hand:p=>{
    const hand=Object.assign(new T.Group(),{visible:true}),buttons=ten.slice(0,6).map(()=>({pressed:false,touched:false,value:0}));
    const src={handedness:"right",gamepad:{axes:[0,0,0,0],buttons}},session={visibilityState:"visible",inputSources:[src]};
    p.look([0,34,1],[0,4,0]);
    Object.assign((p.f as any).renderer.xr,{isPresenting:true,getSession:()=>session,getController:()=>hand,getControllerGrip:()=>hand});
    Object.assign(p.f as any,{hands:[src,null],offeredPalette:true});
    return async x=>{
      hand.position.copy(p.f.group.localToWorld(new T.Vector3(x,8,0)));hand.lookAt(p.f.group.localToWorld(new T.Vector3(x,12,.001)));hand.updateMatrixWorld(true);
      for(const on of [false,true,true,false]){buttons[0]!.pressed=on;(p.f as any).headsetFrame();await p.after(4);}
    };
  },
};
it.each([["mouse","finger"],["finger","mouse"],["hand","mouse"],["mouse","hand"]])("the host with the %s and a friend with the %s, ten times each within the same second: all twenty stand",async(a,b)=>{
  const {host,guest,agree,dropped}=await together();
  inHand(host);inHand(guest);
  const one=ways[a!]!(host),two=ways[b!]!(guest);
  for(const i of ten)await Promise.all([one(i+1),two(-i-1),host.after(90)]);
  await agree();
  expect([near(host),near(guest)]).toEqual([both,both]);
  expect([host.words,guest.words,dropped]).toEqual([[],[],[]]);
},90000);
it("a third builder, and a line on which every third word gets lost",async()=>{
  // Not in step with anything a page says again and again.
  let n=5,open=false;
  const {builders,agree}=await together({},{guests:2,lost:()=>open&&(n=n*48271%2147483647)%3===0});
  open=true;
  builders.forEach(inHand);
  for(let i=0;i<5;i++){builders.forEach((p,k)=>press(p,i+1,k*2));await builders[0]!.after(120);}
  await agree(60000);
  for(const p of builders)expect([spots(p).length,p.words]).toEqual([15,[]]);
},120000);
it("what one built stands there pale until it is in",async()=>{
  const {host,guest,agree}=await together(),pale=(p:Builder)=>p.f.group.getObjectByName("forge-waiting")?.children.length??0;
  inHand(guest);press(guest,2);
  expect([spots(guest),pale(guest)]).toEqual([[],1]);
  await agree();
  expect([spots(guest),pale(guest),pale(host)]).toEqual([[2000],0,0]);
},60000);
const pose=(x:number,z=0)=>({x,y:4000,z,yaw:0,scale:100});
const lamps=async(xs:number[])=>{const m=lantern();return {models:[{hash:(await import("../src/studio-assets.js")).assetId(m),model:m,poses:xs.map(x=>pose(x))}]};};
const moved=(p:Builder,k:number,by:number)=>{const s=structuredClone(p.b.state);s.models![0]!.poses[k]!.x+=by;return p.f.change(s as never);};
const without=(p:Builder,k:number)=>{const s=structuredClone(p.b.state);s.models![0]!.poses.splice(k,1);return p.f.change(s as never);};
it("both move something at the same moment: each its own, and one's own twice",async()=>{
  const {host,guest,agree}=await together(await lamps([1000,3000]));
  void moved(host,0,100);void moved(guest,1,100);void moved(guest,1,200);
  await agree();
  expect([spots(host),spots(guest),host.words,guest.words]).toEqual([[1100,3200],[1100,3200],[],[]]);
},60000);
it("both move the same thing: one of them counts, and the other one is told",async()=>{
  const {host,guest,agree}=await together(await lamps([1000,3000]));
  void moved(host,0,100);void moved(guest,0,200);
  await agree();
  expect([spots(host),spots(guest),guest.words]).toEqual([[1100,3000],[1100,3000],["Somebody just changed that too. Try again."]]);
},60000);
it("what was just taken away isn't moved, and nothing else is moved instead",async()=>{
  const {host,guest,agree}=await together(await lamps([1000,3000]));
  void without(host,0);void moved(guest,0,200);
  await agree();
  expect([spots(host),spots(guest),guest.words]).toEqual([[3000],[3000],["What you changed was just taken away."]]);
},60000);
it("Undo right after two presses takes back the second one, on both pages",async()=>{
  const {host,guest,agree}=await together();
  inHand(guest);press(guest,1);press(guest,2);
  await guest.f.undo();
  await agree();
  expect([spots(host),spots(guest)]).toEqual([[1000],[1000]]);
},60000);
it("strokes of both in the same moment",async()=>{
  const {host,guest,agree}=await together(),line=(p:Builder,x:number)=>{p.f.setMode("add");p.f.begin(new T.Vector3(x,4,0),"mouse");p.f.extend(new T.Vector3(x+1,4,1));void p.f.end();};
  for(let i=0;i<3;i++){line(host,10+i*4);line(guest,-10-i*4);await host.after(100);}
  await agree();
  expect([host.f.recipe().edits.length,guest.f.recipe().edits.length,host.words,guest.words]).toEqual([6,6,[],[]]);
},60000);
const house={type:"room",x:0,y:4000,z:20000,w:6000,d:6000,h:3200,thickness:200,finish:"gray",roof:true};
/** The friend builds a room, and it takes the host's page as long as one likes to put it in. */
const slowly=async()=>{
  const p=await together(),{host,guest}=p;
  let go!:()=>void;
  const gate=new Promise<void>(done=>{go=done;});
  Object.assign((host.f as any).jobs,{run:async()=>{await gate;return [];}});
  void guest.f.change(layout({...guest.b.state,blocks:[house]} as never));
  await vi.waitFor(()=>expect(host.f.transitioning).toBe(true),{timeout:5000,interval:2});
  return {...p,go};
};
it("a wall drawn while the friend's room is just going in",async()=>{
  const {host,guest,agree,go}=await slowly();
  host.f.setMode("off","wall");
  ways.mouse!(host);
  host.send("pointerdown",[0,4,0]);await host.after(20);host.send("pointermove",[4,4,0]);host.send("pointerup",[4,4,0]);
  await host.after(50);
  expect(host.b.state.blocks.length).toBe(0);
  go();
  await agree();
  expect([host,guest].map(p=>p.b.state.blocks.map(b=>b.type).sort())).toEqual([["room","wall"],["room","wall"]]);
},60000);
it.each(Object.keys(ways))("a model put down with the %s while the friend's room is just going in",async way=>{
  const {host,guest,agree,go}=await slowly();
  inHand(host);
  await ways[way]!(host)(2);
  await host.after(80);
  expect([spots(host),host.f.group.getObjectByName("forge-waiting")?.children.length]).toEqual([[],1]);
  go();
  await agree();
  expect([near(host),near(guest),host.words]).toEqual([[2000],[2000],[]]);
},60000);
it("where something else is by the time it is in, a press does nothing to that and says so",async()=>{
  const {host,agree,go}=await slowly();
  host.f.setMode("off","wall");
  host.look([0,34,21],[0,4,20]);
  host.send("pointerdown",[0,4,20]);await host.after(20);host.send("pointermove",[1,4,20]);host.send("pointerup",[1,4,20]);
  go();
  await agree();
  expect([host.b.state.blocks.length,host.words.at(-1)]).toEqual([1,"What you pointed at just changed. Press again."]);
},60000);
it.each(["host","guest"] as const)("a line begun in the very moment somebody's change is put in on the page of the %s: both come in, and co-op goes on",async who=>{
  const {host,guest,agree}=await together(),me=who==="host"?host:guest,other=me===host?guest:host,put=me.f.accept.bind(me.f);
  let begun=false;
  me.f.accept=(async(...a:Parameters<typeof put>)=>{
    if(!begun){begun=true;me.f.setMode("add");me.f.begin(new T.Vector3(5,4,5),"mouse");}
    return put(...a);
  }) as never;
  inHand(other);press(other,-1);
  await vi.waitFor(()=>expect(begun).toBe(true),{timeout:5000,interval:2});
  await me.after(100);
  me.f.extend(new T.Vector3(6,4,6));void me.f.end();
  await agree();
  expect([host,guest].map(p=>[spots(p),p.f.recipe().edits.length,p.words])).toEqual([[[-1000],1,[]],[[-1000],1,[]]]);
},60000);
it("a page that can't put a change in at once tries again, and nobody is sent away",async()=>{
  const {host,guest,agree}=await together(),put=guest.f.accept.bind(guest.f);
  let no=2;
  guest.f.accept=(async(...a:Parameters<typeof put>)=>no-->0?false:put(...a)) as never;
  inHand(host);press(host,1);
  await agree();
  expect([spots(guest),guest.words]).toEqual([[1000],[]]);
},60000);
it("one that can't be worked out is told, and what was pressed after it goes in",async()=>{
  const {guest,agree}=await together();
  inHand(guest);
  guest.team.propose({patch:[["blocks",7,0,[]]]} as never);
  press(guest,2);
  await agree();
  expect([spots(guest),guest.words.length]).toEqual([[2000],1]);
},60000);
it("co-op ends while three presses still wait: they are in one's own copy",async()=>{
  const {host,guest}=await together();
  inHand(guest);press(guest,1);press(guest,2);press(guest,3);
  host.team.close();guest.team.close();
  await vi.waitFor(()=>expect(spots(guest)).toEqual([1000,2000,3000]),{timeout:12000,interval:50});
},60000);
it("the page is closed while three presses still wait: they are there when the world is open again",async()=>{
  // A world that no other page here has open.
  const {guest}=await together(await lamps([-7000]));
  inHand(guest);press(guest,1);press(guest,2);press(guest,3);
  (guest.team as any).remember();
  // A closed page writes nothing more. This one lives on here, and would clear its list as its presses arrive.
  (guest.team as any).checkpoint=()=>{};
  const {f}=guest,kept=localStorage.getItem("forge-coop-waits")!,again=await buildPage(f.recipe());
  expect(JSON.parse(kept).root).toBe(again.f.root);
  localStorage.setItem("forge-coop-waits",kept);
  Object.defineProperty(again.f.view,"active",{value:true,writable:true,configurable:true});
  again.f.team=new Coop({scene:new T.Scene(),controls:again.controls} as never,again.f);
  await vi.waitFor(()=>expect(spots(again as never)).toEqual([-7000,1000,2000,3000]),{timeout:12000,interval:50});
},60000);
it("Undo right after a lamp doesn't take an older stroke instead",async()=>{
  const {guest,agree}=await together();
  guest.f.setMode("add");guest.f.begin(new T.Vector3(9,4,9),"mouse");void guest.f.end();
  await agree();
  inHand(guest);press(guest,1);
  await guest.f.undo();
  await agree();
  expect([spots(guest),guest.f.recipe().edits.length,guest.words]).toEqual([[1000],1,["The others have that already. Take it away with Select and Delete."]]);
},60000);
it("a host on the page from before gives out one change a second and takes nothing from behind: a friend's presses go in once theirs has caught up",async()=>{
  let last=0;
  const {host,guest,agree}=await together({},{heard:(_,v,from)=>{
    if(from[0]==="b"){delete v.more;return v;}
    for(const seat of v.seats??[])delete seat.why;
    if(!v.op)return v;
    delete v.more;
    if(Date.now()-last<1000)return;
    last=Date.now();
    return v;
  }});
  // It keeps no earlier worlds.
  Object.defineProperty((host.team as any).live,"worlds",{value:{push(){}}});
  inHand(host);inHand(guest);
  for(const i of ten.slice(0,8)){press(host,i+1);press(guest,-i-1);await host.after(90);}
  await agree(60000);
  expect([spots(host).length,spots(guest).length,guest.words]).toEqual([16,16,[]]);
},90000);
/** The host presses on the right one of two rooms while the friend's change is just going in. `size` is that of the table. */
const chosenDuring=async(size:number,change:(b:any[])=>any[],then=(_:Builder)=>{})=>{
  const small=(x:number)=>({...house,x,z:0,w:4000,d:4000,h:3000}),at=[1,7,.8];
  const {host,guest,agree}=await together({blocks:[small(-8000),small(0)]});
  host.f.group.scale.setScalar(size);host.f.group.updateMatrixWorld(true);
  host.f.setMode("off","select");host.look([1,34,1.8],at);
  let go!:()=>void;
  const gate=new Promise<void>(done=>{go=done;});
  Object.assign((host.f as any).jobs,{run:async()=>{await gate;return [];}});
  void guest.f.change(layout({...guest.b.state,blocks:change(structuredClone(guest.b.state.blocks))} as never));
  await vi.waitFor(()=>expect(host.f.transitioning).toBe(true),{timeout:5000,interval:2});
  host.words.length=0;
  host.send("pointerdown",at);await host.after(12);host.send("pointerup",at);
  then(host);go();
  await agree();
  const pick=host.b.pick;
  return [pick&&host.b.state.blocks[pick.index]!.x,host.words];
};
const chest={type:"wall",x:1000,y:7000,z:800,w:1600,d:1600,h:400,thickness:200,finish:"orange"},moves=(p:Builder)=>{p.f.group.position.x+=.1;p.f.group.scale.multiplyScalar(1.2);p.f.group.updateMatrixWorld(true);};
const changed="What you pointed at just changed. Press again.";
const during:[string,(b:any[])=>any[],unknown[],((p:Builder)=>void)?][]=[
  ["its neighbor goes: that room is chosen",b=>b.slice(1),[0,[]]],
  // Low enough to lie within half a meter of where they pressed.
  ["something is put on it: nothing is chosen instead",b=>[...b,chest],[null,[changed]]],
  // Moved and made larger with the other hand.
  ["the table is moved: that room is chosen",b=>[...b,{...b[0],x:9000}],[0,[]],moves],
];
it.each([1,.02].flatMap(size=>during.map(d=>[size,...d] as const)))("a press on a room at %s of its size, and %s",async(size,_,change,wants,then)=>{
  expect(await chosenDuring(size,change,then)).toEqual(wants);
},60000);
it("a line drawn while a change goes in lies where it was drawn, though the table is moved meanwhile",async()=>{
  const {host,agree,go}=await slowly();
  host.f.group.scale.setScalar(.02);host.f.group.updateMatrixWorld(true);
  host.f.setMode("add");host.look([1,34,1],[1,4,0]);
  host.send("pointerdown",[0,4,0]);await host.after(20);
  for(const x of [2,4])host.send("pointermove",[x,4,0]);
  host.send("pointerup",[4,4,0]);
  moves(host);go();
  await agree();
  const [stroke]=host.f.recipe().edits,xs=stroke!.pointsMm.map(p=>p[0]);
  expect([Math.round(xs[0]!/500),Math.round(xs.at(-1)!/500),host.words]).toEqual([0,8,[]]);
},60000);
it.each(["mouse","finger","hand"])("three presses with the %s while one slow change goes in: all three count, in their order",async way=>{
  const {host,guest,agree,go}=await slowly();
  host.f.setMode("off","light");
  // These pages draw no ground, and a light is only placed over ground.
  host.b.soil=()=>4000;
  const one=ways[way]!(host);
  for(const x of [-6,0,6]){await one(x);await host.after(15);}
  go();
  await agree();
  for(const p of [host,guest])expect([p.b.state.lights.map(l=>Math.round(l.x/1000)),p.words]).toEqual([[-6,0,6],[]]);
  expect(host.words.filter(w=>/changed|Finish|Waiting/.test(w))).toEqual([]);
},60000);
it("three lines drawn while one slow change goes in",async()=>{
  const {host,guest,agree,go}=await slowly();
  host.f.setMode("add");host.look([0,34,1],[0,4,0]);
  for(const x of [-8,0,8]){
    host.send("pointerdown",[x,4,0]);await host.after(10);host.send("pointermove",[x+2,4,0]);host.send("pointerup",[x+2,4,0]);await host.after(10);
  }
  go();
  await agree();
  for(const p of [host,guest])expect(p.f.recipe().edits.map(e=>Math.round(e.pointsMm[0]![0]/2000)*2)).toEqual([-8,0,8]);
},60000);
