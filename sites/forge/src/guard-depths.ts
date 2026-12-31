// The pump house. Everything below is an ordinary edit to a copy of the furnished world.
import { rooms, signals } from "./bunker.js";
import { putCut, rectangle } from "./face-pen.js";
import { defaults, type Sign } from "./signs.js";
import { site } from "./fx-data.js";
import { normalize, type Recipe, type Stroke } from "./voxel/recipe.js";
import type { Block, Studio } from "./voxel/studio.js";

const bottom = -7500, water = -2510;
const brass = 0xd9a343, iron = 0x354544, enamel = 0x28716c;
const pump = rooms.indexOf("pumps");

// The shaft is beside the pump plinth. Leave the east side and a strip across
// the doorway for someone who prefers to walk round the opening.
function shaft(s: Studio, edits: Stroke[]) {
  const hall: Block = { type:"room", x:5000, y:bottom, z:-30000, w:9600, d:6600, h:4000,
    thickness:300, finish:"gray", tint:0x767d74, cladding:"panels", roof:true, roofStyle:"flat",
    skins:[{on:"ceiling",finish:"orange",cladding:"panels",tint:iron}] };
  for (const b of [s.blocks[pump],hall]) {
    const floor=b!==hall;
    putCut(b,{on:floor?"floor":"ceiling",depth:floor?-b.thickness:-180,
      points:rectangle(5400-b.x,-26200-b.z,7800-b.x,-24800-b.z)});
  }
  s.blocks.push(hall);
  // Tight cuts across the roof instead of one oversized brush. No stroke
  // reaches higher than -2.35 m or out across the edge of the map.
  const cut = (radiusMm:number,pointsMm:Stroke["pointsMm"]) =>
    edits.push({id:(edits.at(-1)?.id??0)+1,op:"dig",radiusMm,pointsMm});
  for (const y of [-6600,-4800]) {
    const line:Stroke["pointsMm"]=[];
    for(let i=0;i<6;i++){
      const z=-29500+i*1100;
      line.push([i%2?14100:5500,y,z],[i%2?5500:14100,y,z]);
    }
    cut(1650,line);
  }
  cut(1100,[[5500,-3450,-25500],[7700,-3450,-25500]]);
  const box=(type:"floor"|"wall",x:number,y:number,z:number,w:number,h:number,d:number,tint:number)=>{
    s.blocks.push({type,x,y,z,w,h,d,tint,finish:"orange",thickness:100,cladding:"panels"});
  };
  const deck=(x:number,z:number,w:number,d:number,top:number,tint=iron,h=120)=>
    box("floor",x,top-h,z,w,h,d,tint);
  // Seal the default entrance on the hall's south wall. The only entry is above.
  box("wall",8980,bottom,-23690,1640,2320,280,iron);
  for(let i=0;i<4;i++){
    deck(7560-i*240,-26196,240,1392,-3210-i*210,i%2?iron:brass,180);
  }
  // The landing above the intake stays 60 mm above the water.
  for(let i=0;i<2;i++)deck(7860,-25900-i*320,830,320,-2800+i*200,iron,200);
  deck(7860,-27680,830,1460,-2450,brass,550);
  // A partition leaves a 3.6 m long, 2.25 m high submerged intake. Keep
  // both ends clear, with a continuous yellow line along the low side.
  box("wall",5300,bottom,-26700,6100,4000,200,enamel);
  box("wall",5300,bottom,-24500,6100,4000,200,enamel);
  box("wall",7800,-5250,-26500,3600,1750,2000,iron);
  box("wall",7800,-6340,-24510,3600,100,100,brass);
  for(const x of [7820,11220]){
    box("wall",x,-5390,-26500,160,140,2000,brass);
    for(const z of [-26500,-24600])box("wall",x,bottom,z,160,2110,100,brass);
  }
  // Gallery around the two motor beds. Open at the intake and at the stair.
  deck(5310,-29690,8980,780,-6360);
  deck(5310,-28910,800,2200,-6360);
  deck(13490,-28910,800,5200,-6360);
  deck(10620,-24300,2870,590,-6360);
  for (let i=0;i<5;i++)deck(6100+i*280,-27500,280,780,-6550-i*190,i===0?brass:iron);
  for(const x of [6870,9540]){
    deck(x,-28660,2350,990,-7190,enamel,310);
    const motors = s.models?.find(m=>m.model.parts[0].name==="Bed");
    if(motors)motors.poses.push({x:x+1175,y:-7190,z:-28165,scale:340,yaw:0,solid:1});
  }
  // Header, risers, collars, stanchions and contrasting rail over the wet side.
  for(const z of [-29480,-29190]){
    box("wall",5390,-4260,z,8800,170,170,enamel);
    for(const x of [5750,7800,9850,11900,13950])box("wall",x,-4290,z-30,130,230,230,brass);
  }
  for(const x of [7200,9820,12440]){
    box("wall",x,-6360,-29040,110,920,110,iron);
    box("wall",x,-5430,-29070,160,1170,160,enamel);
  }
  box("wall",6970,-5440,-29040,5700,100,110,brass);
  const lights=s.models?.find(a=>a.model.parts[0].name==="Housing");
  // One tube centered between the near lab benches does the work of two.
  // Move the other, with its housing, over the inner ends of the motor beds.
  const lab=s.lights.find(l=>l.x===3700&&l.z===-10000)!;
  const gallery=s.lights.find(l=>l.x===3700&&l.z===-6500)!;
  const fitting=(z:number)=>lights!.poses.find(p=>p.x===3700&&p.z===z)!;
  const overhead=fitting(gallery.z);
  fitting(lab.z).z=lab.z=-8400;
  lab.power=15;
  lab.y=2150;
  Object.assign(gallery,{x:9800,y:-4570,z:-28400,power:21,color:0xffe2b0,range:7200});
  Object.assign(overhead,{x:gallery.x,y:-7190,z:gallery.z,liftMm:3600});
  // Below the lintels, out of the swimmer's path and visible in both directions.
  for(const x of [7390,11810])lights?.poses.push({x,y:bottom,z:-26380,yaw:0,scale:120,liftMm:1710});
}

// Ordinary switches and shared, latched Director objectives. No inventory,
// character script, time limit, health loss or changes to anyone's Bag.
export const depths = { feed:12, motor:5, power:9, rotor:6, found:10, landing:15, fitted:16, vault:13, key:11 } as const;
function task(s:Studio,play:boolean){
  const d=depths;
  const signs=s.signs!;
  const generator=signs.find(p=>p.text==="Generator")!;
  Object.assign(generator,{action:"start",text:play?"Turn valve. Start motor.":"Generator",next:"Motor switch on",activeLabel:"On"});
  const note=(n:number,x:number,y:number,z:number,yaw:number,width:number,text:string,channel?:number,next=""):Sign=>({
    ...defaults,id:"bd"+String(n).padStart(10,"0"),x,y,z,yaw,width,text,next:play?next:"",color:0xffdc8c,
    ...(play&&channel?{action:"start",channel,switch:"Right",idleLabel:"Take",activeLabel:"Taken"}:{})
  });
  // Exchange five wayfinding labels for instructions, retaining the guard room and plant signs.
  s.signs=signs.filter(p=>p.action!=="none"||p.text==="Guard room"||p.text==="Plant room");
  // The sign painter splits into equal rows of at most 24 characters.
  const instructions=["Pump needs a rotor.","Dive or try the store.","Stand on gold to fit.","Exit key in vault."]
    .map(row=>row.padEnd(22)).join("");
  s.signs.push(
    note(1,5310,-1500,-25500,90,2000,play?instructions:"Pump house"),
    note(2,14290,-5960,-25500,270,1560,play?"Take pump rotor":"Pump rotor",d.rotor,"Return to gold platform"),
    note(3,-5200,1320,-10200,0,1550,"Spare pump rotor",d.rotor,"Return to gold platform"),
    note(4,7500,-1510,-17280,180,1350,play?"Take exit key":"Vault",d.key,"Exit past the stairs"),
    note(5,5310,-5950,-25500,90,1300,"Surface here")
  );
  // Sound volumes also drive a channel on entry. Keep them off the controls.
  const zones=s.zones!;
  s.zones=zones.filter(z=>z.kind==="boundary"||z.channel===signals.inLab||z.channel===signals.inLowerCorridor);
  s.zones.push(
    {kind:"trigger",yaw:0,id:"bd0000000010",channel:d.landing,x:8270,y:-2440,z:-26950,w:800,d:1390,h:1950},
    {kind:"trigger",yaw:0,id:"bd0000000011",channel:14,x:0,y:0,z:1500,w:2400,d:2000,h:2400},
    ...zones.filter(z=>z.kind==="sound").map(z=>({...z,channel:z.channel===signals.alarm?7:14}))
  );
  const effects=s.effects!;
  const valves=effects.filter(e=>e.kind==="Valve");
  valves[0].channel=d.feed;
  // The pump's old valve used to switch the generator off. Reuse its
  // interactive slot for the vault leaf, keeping the other 23 fixtures.
  effects[effects.indexOf(valves[1])]={...site("Gate"),x:7500,y:-1850,z:-20850,yaw:0,
    channel:d.vault,w:1460,h:2300,d:160,track:{...site("Gate").track!,dx:1700,dy:0,dz:0,duration:1700}};
  for(const e of effects){
    if(e.kind==="Gate"){
      const needs=e.channel===2?d.power:e.channel===4?d.key:e.channel===d.vault?d.fitted:0;
      if(play&&needs)e.unlock=needs;else delete e.unlock;
    }else if(e.channel===signals.power)e.channel=play?d.power:d.motor;
    if(play&&e.kind==="Sound"&&e.cue==="Valve")e.channel=d.fitted;
    if(e.kind==="Emitter"&&e.burst==="Splash")e.y=water+40;
  }
  if(!play){delete s.rules;return;}
  s.rules=[
    {when:"objective",input:d.motor,require:d.feed,channel:d.power,once:true,set:"on",title:"Start the generator"},
    {when:"objective",input:d.rotor,require:d.power,channel:d.found,once:true,set:"on",title:"Recover the rotor"},
    {when:"objective",input:d.landing,require:d.found,channel:d.fitted,once:true,set:"on",title:"Bring it to the gold pump platform"},
    {when:"enter",area:7,channel:2,set:"off"},
    {when:"enter",area:8,channel:3,set:"off"},
    {when:"enter",area:14,channel:1,set:"off"},
  ];
}

export function guardDepths(recipe:Recipe,play=true):Recipe{
  const out=structuredClone(recipe),s=out.studio!;
  s.sea=water;
  const finish=s.paint!.finishes!;
  finish.water={...finish.water,color:0x20413e,reflect:60,shine:65};
  // Clear enough to see the bed looking down; the mirror comes with the angle.
  s.paint!.waterFX={...s.paint!.waterFX,clarity:85};
  for(const b of s.blocks){
    // Allow the 12 cm head margin under both steel lintels for a 1.9 m visitor.
    if(b.type==="floor"&&b.w===1200&&b.d===600&&b.y===-3000&&
        (b.z===-24300||b.z===-21300))b.h=100;
    if(b.tint===0x1f2a29&&b.y===-3000&&b.h===260)b.h=600;
    if(b.tint===0x465250&&b.y===-2740&&b.h===170)b.y=-2400;
  }
  shaft(s,out.edits);
  task(s,play);
  return normalize(out);
}
