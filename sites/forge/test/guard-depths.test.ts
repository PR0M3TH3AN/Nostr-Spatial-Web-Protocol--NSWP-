import {expect,it,vi} from "vitest";
import {furnishedExample} from "../src/furniture-examples.js";
import {depths,guardDepths} from "../src/guard-depths.js";
import {checked} from "../src/library.js";
import {recipeText} from "../src/voxel/recipe.js";
import {rooms} from "../src/bunker.js";
import {Group, Scene, Vector3} from "three";
import {Landscape} from "../src/landscape.js";
import {Blockout,groundMaterial} from "../src/blockout.js";
import {Motion} from "../src/timeline.js";
import {VerticalMotion} from "../src/motion.js";
import {BasinCache} from "../src/voxel/basins.js";
import {Forge} from "../src/forge.js";
import {fieldReader} from "../src/voxel/field.js";
import {Volumes} from "../src/volumes.js";
import {Circuits} from "../src/circuits.js";
import {Mechanics,PhysicsRoom} from "../src/mechanics.js";
import {RippleBed} from "../src/ripples.js";
import {RippleWalls} from "../src/ripple-walls.js";
import {previewLevel} from "../src/preview-levels.js";
import {guardLand} from "../src/guard-land.js";
import {guardThings} from "../src/guard-things.js";
import {PlacedModels} from "../src/studio-instances.js";
import {Workshop} from "../src/fx.js";
import {Stickers} from "../src/decals.js";

vi.hoisted(()=>{vi.stubGlobal("__roomFittings",true);vi.stubGlobal("__forgeLibrary",true);});
const original=await furnishedExample("bunker");
const world=guardDepths(original), s=world.studio!;
function keptLights(before:typeof s){
  return before.lights.flatMap((l,i)=>l.x===3700&&(l.z===-10000||l.z===-6500)?[]:[i]);
}
it("keeps every other block, light, mark and pinned pose and round trips the world",()=>{
  const before=original.studio!;
  expect(recipeText(checked(JSON.parse(recipeText(world))))).toBe(recipeText(world));
  expect(recipeText(guardDepths(original))).toBe(recipeText(world));
  for(const [i,b] of before.blocks.entries()){
    const after={...s.blocks[i]};
    if(i===rooms.indexOf("pumps"))delete after.cuts;
    if(b.type==="floor"&&b.y===-3000&&b.w===1200&&b.d===600)after.h=b.h;
    if(b.tint===0x1f2a29)after.h=b.h;
    if(b.tint===0x465250)after.y=b.y;
    expect(after).toEqual(b);
  }
  expect(s.lights).toHaveLength(before.lights.length);
  for(const i of keptLights(before))expect(s.lights[i]).toEqual(before.lights[i]);
  expect(s.decals).toEqual(before.decals);
  for(const a of before.models!){
    const poses=s.models!.find(m=>m.hash===a.hash)!.poses;
    for(const [i,p] of a.poses.entries()){
      if(a.model.parts[0].name==="Housing"&&p.x===3700&&(p.z===-10000||p.z===-6500))continue;
      expect(poses[i]).toEqual(p);
    }
  }
  expect(s.models!.some(m=>m.poses.some(p=>p.y===-7190))).toBe(true);
});


function visitor(play:boolean,tour?:typeof world){
  const r=play?(tour??world):checked(JSON.parse(recipeText(guardDepths(original,false)))), st=r.studio!;
  const group=new Group(),b=new Blockout(new Scene(),group,groundMaterial());
  b.soil=b.terrain=fieldReader(r).top;
  b.apply(st);
  const plan=new Landscape(256);plan.compile(st,[],()=>true);
  b.water.rebuild(plan,st.paint!.water);
  const c=new Circuits();
  c.configure(st.signs!);
  c.startRules(st.rules);
  const head=tour?new Vector3(4.4,1.9,7.2):new Vector3(0,1.9,10);
  const kit={gamePosition:()=>head,controls:{say(){},means:()=>({on(){},done(){}}),add(){}},
    sound(){},note(){},audio:{context:{state:"running",currentTime:1}}};
  const volumes=new Volumes(group,kit as never,c);
  volumes.apply(st.zones);
  volumes.play(true);
  const gates=st.effects!.filter(e=>e.kind==="Gate").map(e=>({e,m:new Motion(e,new Vector3(e.x,e.y,e.z).multiplyScalar(.001))}));
  let dive=0;
  // Walk in small steps using real terrain, slab and gate clearance, water,
  // head height, the headset controls and the same zone edges as in Play.
  const f=Object.assign(Object.create(Forge.prototype),{
    recipe:()=>r,view:{active:false},blockout:b,readers:new WeakMap(),readerBeds:new BasinCache(),
    lastHead:head.clone(),groundOffset:0,published:true,built:true,walkingTarget:null,group,kit,volumes,
    fx:{platform:(_x:number,_z:number,_from:number,floor:number|null)=>floor,
      clear:(x:number,y:number,z:number,h:number)=>gates.every(({m})=>m.clear(x,y,z,h))},
    displays:{inputs:{},clear:()=>true},vertical:new VerticalMotion(),hands:[{handedness:"left"}],
    pressing:()=>({1:{pressed:dive<0},4:{pressed:dive>0}}),placeSigns(){},
    renderer:{xr:{isPresenting:true,getSession:()=>null}},touchStroke:0
  });
  const tick=()=>{
    (b as any).slideDoors(new Vector3(head.x,head.y+f.feet,head.z),.05);
    f.follow(head,.05);
    c.rules?.updateRoom();
    for(const {e,m} of gates)m.gate(.05,c.active(e.channel),!e.unlock||c.active(e.unlock),new Vector3(head.x,head.y+f.feet,head.z),undefined,head.y);
  };
  const wait=(frames=80)=>{for(let i=0;i<frames;i++)tick();};
  const go=(x:number,z:number)=>{
    const a=head.clone(),n=Math.ceil(Math.hypot(x-a.x,z-a.z)/.05);
    for(let i=1;i<=n;i++){
      const u=a.x+(x-a.x)*i/n,v=a.z+(z-a.z)*i/n;
      if(!f.canStand(u,v)){
        const y=f.footing(r,u,v,f.feet+1.2,f.feet+.501);
        throw Error("Blocked "+[u,f.feet,v]+" to "+[x,z]+" swim/floor/body/eye/zones/gate "+
          [f.swimsNow,y,b.bodyClear(u,y,v,1.9),f.eyeClear(r,u,y+1.9,v),volumes.clear(u,y,v,1.9),f.fx.clear(u,y,v,1.9)]);
      }
      head.set(u,head.y,v);tick();
    }
    wait(12);
  };
  const take=(channel:number)=>{
    const p=st.signs!.find(p=>p.channel===channel&&p.action==="start"&&Math.hypot(head.x-p.x/1000,head.z-p.z/1000)<2.02);
    expect(p,"reachable switch "+channel).toBeDefined();
    expect(Math.abs(head.y+f.feet-p!.y/1000)).toBeLessThan(2);
    expect(b.obstructed(new Vector3(head.x,head.y+f.feet,head.z),new Vector3(p!.x,p!.y,p!.z).multiplyScalar(.001))).toBe(false);
    c.press(p!);tick();
  };
  const gate=(channel:number,locked=false)=>{
    const {e,m}=gates.find(g=>g.e.channel===channel)!;
    expect(!!e.unlock&&!c.active(e.unlock)).toBe(locked);
    c.send(channel,true,"Gate");wait();
    expect(m.clear(e.x/1000,e.y/1000-1.15,e.z/1000,1.9)).toBe(!locked);
    if(locked)c.send(channel,false);
  };
  return {go,gate,c,f,take,wait,stroke:(direction:number)=>{dive=direction;}};
}

function walk(route:string,tour?:typeof world){
  const play=route!=="off";
  const {go,gate,c,f,take,wait,stroke}=visitor(play,tour);
  const d=depths;
  if(tour){go(4.4,6);go(0,6);}
  else gate(1);
  go(0,-1);
  if(play){
    gate(2,true);gate(4,true);gate(d.vault,true);
    go(-4,-1);go(-4,1.5);go(-8.1,1.5);
    c.send(d.feed,true,"Valve");
    go(-8.1,0);take(d.motor);expect(c.active(d.power)).toBe(true);
    go(-8.1,1.5);go(-4,1.5);go(-4,-1);go(0,-1);
  }else expect(c.rules).toBeUndefined();
  go(0,-8.5);
  if(route==="spare"){go(-5.2,-8.5);go(-5.2,-9.4);take(d.rotor);go(-5.2,-8.5);go(0,-8.5);}
  go(0,-22.5);gate(2);go(7,-22.5);go(7,-24.55);go(8.26,-24.55);go(8.26,-25.5);
  expect(f.blockout.water.waterLevel(7000,-22500)).toBe(-2510);
  if(route==="dive"){
    go(6.2,-25.5);stroke(-1);wait(100);
    expect(f.swimsNow).toBe(true);
    expect(f.feet).toBeCloseTo(-7.5,1);
    go(12.8,-25.5);take(d.rotor);
    stroke(-1);wait();go(6.2,-25.5);stroke(1);wait(100);
    go(8.26,-25.5);stroke(0);
  }
  go(8.26,-26.96);
  expect(f.feet).toBeCloseTo(-2.45,1);
  if(play)expect(c.active(d.fitted)).toBe(true);
  go(8.26,-24.55);go(7,-24.55);go(7,-22.5);go(7.5,-22.5);gate(d.vault);
  go(7.5,-18.4);
  if(play)take(d.key);
  go(7.5,-22.5);go(15,-22.5);go(15,-13.5);gate(4);go(21,-13.5);
  expect(f.feet).toBeCloseTo(0,2);
}
it.each(["dive","spare","off"])("walks in and out at 1.9 m with %s",route=>walk(route));

it("walks from the Guard tour spawn past the extra cellar, dives and leaves by the last door",async()=>{
  const exhibit=await previewLevel("bunker"),tour=guardDepths(exhibit);
  expect(tour.studio!.blocks[rooms.indexOf("plant")].floors?.below).toBe("-Z");
  expect(tour.studio!.blocks[1]).toEqual(exhibit.studio!.blocks[1]);
  for(const i of keptLights(exhibit.studio!))expect(tour.studio!.lights[i]).toEqual(exhibit.studio!.lights[i]);
  expect(tour.studio!.decals).toEqual(exhibit.studio!.decals);
  walk("dive",tour);
});

it("decides simultaneous finds and fitting once for both players",()=>{
  function client(me:string,other:string){
    const room={me:()=>me,members:()=>[{pubkey:other}]};
    let packet:any;
    const kit={jukeboxChannel:()=>room,say:(_:string,p:unknown)=>{packet=p;return true;}};
    const c=new Circuits();
    c.configure(s.signs!);c.startRules(s.rules);
    const peer=new PhysicsRoom(kit as never,"depths",0,undefined,undefined,c);
    const tick=(n=1)=>{
      while(n--)peer.tick(.05,new Vector3(),ch=>c.active(ch),true);
      return packet;
    };
    return {peer,tick,c};
  }
  const a=client("a","b"), b=client("b","a"),d=depths;
  const swap=()=>{a.peer.receive("b",b.tick(21));b.peer.receive("a",a.tick(21));b.tick();};
  b.tick();b.peer.receive("a",a.tick());b.tick();
  expect(b.peer.following).toBe(true);
  a.c.send(d.feed,true);b.c.press(s.signs!.find(p=>p.channel===d.motor)!);swap();
  expect(a.c.steady(d.power)).toBe(true);
  const rotors=s.signs!.filter(p=>p.channel===d.rotor);
  a.c.press(rotors[0]);b.c.press(rotors[1]);swap();
  expect(b.c.steady(d.found)).toBe(true);
  expect(a.c.steady(d.fitted)).toBe(false);
  for(const c of [a.c,b.c])c.volume(s.zones!.find(z=>z.channel===d.landing)!,"enter");
  swap();swap();
  expect(b.c.steady(d.fitted)).toBe(true);
  expect(a.c.trace.filter(t=>t.source.startsWith("Objective "))).toHaveLength(3);
});


it("leaves the outside uncut and admits ripples between the actual passage walls",async()=>{
  const tour=guardDepths(await previewLevel("bunker"));
  const st=checked(JSON.parse(recipeText(tour))).studio!;
  const field=fieldReader(tour),before=fieldReader(original);
  for(let x=4000;x<16100;x+=250)for(let z=-31500;z<-22000;z+=250){
    const surface=field.top(x,z);
    if(surface!==before.top(x,z)||surface< -1320)throw Error("Cover "+[x,z,surface]);
  }
  const plan=new Landscape(256),b=new Blockout(new Scene(),new Group(),groundMaterial());
  plan.compile(st,[],()=>true);
  const water=b.water;
  water.rebuild(plan,st.paint!.water);
  // Sample the sculpted field under the ceiling, at the shore's resolution.
  water.coast.update(plan,(x,z,ceiling)=>{
    if(!Number.isFinite(ceiling))return field.top(x,z);
    const column=field.column(x,z);
    for(let y=ceiling;y>=-9500;y-=125)if(column(y)<=0)return y;
    return -Infinity;
  },water.shoreFX);
  const walls=new RippleWalls(),bed=new RippleBed(8);
  walls.use(st);
  bed.follow(plan,water.coast,7,-22.5,walls);
  expect(bed.at(7,-22.5)).toBeDefined();
  expect(bed.at(5,-23.9)).toBeUndefined();
  expect(bed.at(8.25,-26.95)).toBeUndefined();
});

it("has a clear gallery route behind the pumps and no way over the intake",()=>{
  const {f}=visitor(true);
  const b=f.blockout as Blockout;
  const line=(x:number,z:number,toX:number,toZ:number,y:number)=>{
    for(let k=0;k<=80;k++){
      const u=x+(toX-x)*k/80,v=z+(toZ-z)*k/80;
      if(!b.bodyClear(u,y,v,1.9)||!f.eyeClear(world,u,y+1.9,v))throw Error("Gallery "+[u,y,v]);
    }
  };
  line(12.8,-25.5,13.8,-25.5,-6.35);
  line(13.8,-25.5,13.8,-29.35,-6.35);
  line(13.8,-29.35,5.75,-29.35,-6.35);
  line(5.75,-29.35,5.75,-27.25,-6.35);
  expect(b.bodyClear(9,-6,-25.5,1.9)).toBe(false);
});

it("can see the lit signs both ways under the lintels and take the rotor from the bed",()=>{
  const b=visitor(true).f.blockout as Blockout;
  for(const [x,id] of [[6.2,2],[12.8,5]] as const){
    const sign=s.signs!.find(p=>p.id==="bd"+String(id).padStart(10,"0"))!;
    const at=new Vector3(sign.x,sign.y,sign.z).multiplyScalar(.001);
    for(const h of [1.6,1.9]){
      expect(b.obstructed(new Vector3(x,h-7.5,-25.5),at)).toBe(false);
      if(id===2)expect(at.distanceTo(new Vector3(12.8,h-7.5,-25.5))).toBeLessThan(2);
    }
  }
  expect(s.effects!.find(e=>e.kind==="Sound"&&e.cue==="Valve")!.channel).toBe(depths.fitted);
  const free=guardDepths(original,false).studio!;
  expect(free.signs!.filter(p=>p.id.startsWith("bd")).every(p=>p.action==="none"&&!p.next)).toBe(true);
  expect(checked(JSON.parse(recipeText(world))).studio!.signs).toEqual(s.signs);
});

// Run the actual tour through Mechanics. Calling rules.updateRoom() here
// would conceal a failure to start the simulator after loading the furniture.
it("powers the joined Guard tour and opens the last door through the room simulator",async()=>{
  const recipe=guardThings(guardDepths(guardLand(await previewLevel("bunker"))));
  const r=checked(JSON.parse(recipeText(recipe))),st=r.studio!;
  const group=new Group(),b=new Blockout(new Scene(),group,groundMaterial());
  b.soil=b.terrain=fieldReader(r).top;
  b.halfExtent=r.boundsMm[3];
  b.apply(st);
  const models=new PlacedModels(group);
  models.apply(st.models!, (x,z,from)=>b.floor(x,z,from,-Infinity));
  const messages:string[]=[];
  const kit={controls:{say:(msg:string)=>messages.push(msg),means:()=>({on(){},done(){}})},
    audio:{context:{state:"suspended"}},jukeboxChannel:()=>undefined,sound(){},note(){}};
  const stickers=new Stickers(group);
  stickers.transient=()=>{}; // Skip the browser-only decal canvas.
  const fx=new Workshop(group,b,stickers,kit.audio as never,models);
  fx.apply(true);
  const c=new Circuits(),d=depths;
  c.configure(st.signs!);c.startRules(st.rules);
  const volumes=new Volumes(group,kit as never,c);
  volumes.apply(st.zones);volumes.play(true);
  const m=new Mechanics(kit as never,fx,b),eye=new Vector3(4.4,1.6,7.2);
  const tick=()=>{
    volumes.step(eye.x,eye.y-1.6,eye.z);
    group.position.y=1.6-eye.y;
    fx.tick(.05,null,eye,false,true,ch=>c.active(ch),(ch,on)=>c.send(ch,on,"timeline"));
    m.tick(.05,eye,"a".repeat(64),ch=>c.active(ch),true,c);
  };
  const press=(channel:number)=>{
    const p=st.signs!.find(p=>p.channel===channel&&p.action==="start"&&
      eye.distanceTo(new Vector3(p.x,p.y,p.z).multiplyScalar(.001))<2);
    if(p)c.press(p);
    else {
      const e=fx.list.find(e=>e.channel===channel&&(e.kind==="Valve"||e.kind==="Gate"))!;
      expect(!e.unlock||c.active(e.unlock)).toBe(true);
      c.send(channel,!c.active(channel),e.kind);
    }
    tick();
    expect(c.steady(channel),"press "+channel).toBe(true);
  };
  const open=(channel:number)=>{
    const e=fx.list.find(e=>e.kind==="Gate"&&e.channel===channel)!;
    const clear=()=>fx.clear(e.x/1000,(e.y-e.h/2)/1000,e.z/1000,1.9);
    expect(clear()).toBe(false);
    press(channel);
    for(let i=0;i<80;i++)tick();
    expect(clear(),"pass through door "+channel).toBe(true);
  };
  try{
    tick();
    await vi.waitFor(()=>expect(m.running||messages.length>0).toBe(true),{timeout:7000});
    eye.set(-8.1,1.6,1.5);press(d.feed);
    expect(c.active(d.power)).toBe(false);
    eye.set(-8.1,1.6,0);press(d.motor);
    expect(c.active(d.power),JSON.stringify({messages,trace:c.trace})).toBe(true);
    expect(m.running).toBe(true);
    expect(fx.travel.get(d.vault)).toBe("LOCKED");
    eye.set(0,-1.4,-22.5);open(2);
    eye.set(12.8,-5.9,-25.5);press(d.rotor);
    expect(c.active(d.found)).toBe(true);
    expect(c.active(d.fitted)).toBe(false);
    eye.set(8.26,-.85,-26.96);tick();
    expect(c.active(d.fitted)).toBe(true);
    eye.set(7.5,-1.4,-22.5);open(d.vault);
    eye.set(7.5,-1.4,-18.4);press(d.key);
    eye.set(15,1.6,-13.5);open(4);
    if(messages.some(msg=>msg.includes("Crates stay"))){
      m.toggle(fx.list.findIndex(e=>e.kind==="Crate"));
      expect(m.held).toBeUndefined();
    }
  }finally{m.endPlay();models.apply([],()=>null);}
});
