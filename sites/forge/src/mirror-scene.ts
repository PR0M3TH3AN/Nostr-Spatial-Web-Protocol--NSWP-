import * as T from "three";
import {finish} from "./glazing.js";
import {glazing,lighting} from "./fx-data.js";
import type {LocalReflection} from "./local-reflection.js";

import {original} from "./catalog.js";
import {noon,waves} from "./environment.js";
import {normalize} from "./voxel/recipe.js";
import {studio,type Block,type Mark,type Plant} from "./voxel/studio.js";

// All landmarks, including the pole, are ordinary editable Forge objects.
// Metres in the camera trial, integer millimetres here.
export function mirrorScene(){
  const pond:Mark={kind:"pond",points:[[-14000,13000,3950]],radius:7400,depth:1600,natural:true,after:0};
  const rock:Mark={kind:"outcrop",radius:1550,points:[[-21300,10200,4000],[-19700,7700,4000],[-16500,5500,4000]],
    formation:{stone:"granite",rise:104,density:71,seed:137}};
  const trees:Plant[]=[
    {kind:"oak",x:-11300,z:4750,scale:151,form:{seed:218,forks:9,roots:110,droop:75,style:3,crown:0}},
    {kind:"oak",x:-17500,z:3650,scale:118,form:{seed:22,forks:8,style:2,crown:0}},
    {kind:"oak",x:-21250,z:8800,scale:115,form:{seed:88,forks:7,style:3,crown:0}},
    {kind:"pine",x:-7350,z:6600,scale:125},{kind:"pine",x:-8640,z:5100,scale:90},
    {kind:"pine",x:-22100,z:6500,scale:144},{kind:"pine",x:-23200,z:9900,scale:174},
  ];
  const pole:Block={type:"wall",x:-14300,y:3650,z:7000,w:600,d:420,h:3500,thickness:150,tint:0xff160b,finish:"orange"};
  const river:Mark={kind:"river",radius:3150,depth:1200,natural:true,after:0,joins:true,
    falls:{style:"silk",rocks:22,rate:38,seed:187},points:[[11700,1800,3950],[14900,7500,3930],
      [15000,14400,3910],[13600,19400,3890],[14600,24700,3870],[18400,29100,3850]]};
  const bridge:Block[]=[];
  const timber=(x:number,y:number,z:number,w:number,h:number,d:number,tint:number)=>{
    bridge.push({type:"wall",x,y,z,w,h,d,finish:"gray",tint,thickness:120});
  };
  timber(9900,4860,13000,10000,290,2060,0x924d29);
  for(const x of [10800,12500,17100,18700]){
    for(const z of [13100,14750]){
      timber(x,3170,z,250,2930,250,0x67412a);
      timber(x-130,6070,z-50,510,130,350,0xd5bc94);
    }
  }
  for(const z of [13100,14750])for(const y of [5420,5850])timber(9900,y,z,10000,150,180,0xad7541);
  trees.push({kind:"pine",x:9600,z:10000,scale:123},{kind:"oak",x:19000,z:10200,scale:146},
    {kind:"pine",x:21300,z:13600,scale:165},{kind:"oak",x:8400,z:18000,scale:94});
  const lake:Mark={kind:"pond",points:[[-15300,-16000,3960]],radius:13500,depth:2200,natural:true,after:0};
  const bluff:Mark={kind:"outcrop",radius:2800,points:[[-25900,-25400,4000],[-19700,-28300,4000],[-13300,-29300,4000]],
    formation:{stone:"basalt",rise:225,density:85,seed:45}};
  for(let i=0;i<12;i++)trees.push({kind:"pine",x:-26400+i*1950,z:-29400+Math.round(1420*Math.cos(i)),scale:135+i%5*18});
  const road:Mark={kind:"road",points:[[1800,-15200,0],[28200,-15200,0]],radius:3230,
    road:{surface:"asphalt",walk:780,line:"Dashed"}};
  const house:Block={type:"room",x:10300,y:4120,z:-25300,w:8600,h:3850,d:5600,thickness:200,
    finish:"gray",tint:0xbe854d,profile:"timber",roof:true,roofStyle:"gable",windows:true,trim:true};
  trees.push({kind:"oak",x:7450,z:-19700,scale:121},{kind:"pine",x:20950,z:-21000,scale:174});
  const scene={...studio(),surface:"natural" as const,sky:0x95bcd6,fill:146,sun:207,azimuth:145,elevation:37,
    atmosphere:{...noon,minutes:960,haze:17,clouds:28},blocks:[pole,...bridge,house],marks:[pond,rock,river,lake,bluff,road],plants:trees,
    climate:{kind:"Rain" as const,amount:100,sound:0,channel:0},
    waters:[{x:-15300,z:-16000,kind:"lake" as const,look:"Glacier" as const,fx:{still:{...waves.Ocean,height:226}}}],
    paint:{...original,water:"Lagoon" as const,grass:[175,303,105],
      finishes:{water:{reflect:72,bump:9,rough:9,shine:28}},
      waterFX:{still:waves.Lake,clarity:47,edge:0}},
    entities:[{id:"main-entrance",kind:"spawn" as const,x:-14000,z:21400,yaw:0}]};
  return normalize({seed:82,terrain:{heightMm:0,baseMm:4000},edits:[],studio:scene});
}

// A comparison stand on the south bank, facing the pond. These are real
// standard materials and the Forge's window finish. No fixture is saved.
export const steps=[.045,.18,.32,.46,.55,.60,.83];
export function materialStand(model:T.Group,probe:LocalReflection,sky:T.Color){
  const stand=new T.Group();
  stand.name="Pond finishes";
  const frame=new T.MeshStandardMaterial({color:0x333a40,roughness:.78});
  const bar=(x:number,y:number,z:number,w:number,h:number,d:number)=>{
    const beam=new T.Mesh(new T.BoxGeometry(w,h,d),frame);
    beam.position.set(x,y,z);
    stand.add(beam);
  };
  const sphere=new T.SphereGeometry(.435,48,32);
  const z=24.35;
  for(const metal of [true,false]){
    const y=metal?5.96:4.72;
    bar(-14,y-.49,z,7.66,.11,1.02);
    for(let i=0;i<steps.length;i++){
      const paint=new T.MeshStandardMaterial({color:metal?0xe5b879:0x15607a,metalness:+metal,roughness:steps[i]});
      const ball=new T.Mesh(sphere,paint);
      ball.name=(metal?"Metal ":"Paint ")+steps[i];
      ball.position.set(-14+(3-i)*1.09,y,z);
      stand.add(ball);
    }
  }
  for(const x of [-17.74,-10.26])bar(x,4.75,z,.14,1.5,.75);
  for(const glass of [false,true]){
    const x=glass?-19.85:-8.15;
    const material=glass?finish(probe,sky,{...glazing,ripple:0,rough:7,rim:100},lighting)
      :new T.MeshStandardMaterial({color:0xd9dfe3,metalness:1,roughness:.082,side:T.DoubleSide});
    const face=new T.Mesh(new T.PlaneGeometry(4,3),material);
    face.rotation.y=Math.PI;
    face.position.set(x,5.55,z);
    face.name=glass?"Glass pane":"Polished sheet";
    stand.add(face);
    for(const sign of [-1,1]){
      bar(x+sign*2.03,5.55,z,.06,3.14,.11);
      bar(x,5.55+sign*1.53,z,4.06,.06,.11);
    }
  }
  model.add(stand);
  return stand;
}
