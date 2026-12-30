// Bellwater Pass. Everything in the village is an ordinary Forge brush,
// plant or landscape stroke. The extended bounds are local to this trial.
import {normalize,type Stroke} from "./voxel/recipe.js";
import {studio,type Plant} from "./voxel/studio.js";
import {highland} from "./geology.js";
import {original} from "./catalog.js";

const mm=(m:number)=>Math.round(m*1000);
function randomSource(seed:number) {
  return ()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
}
export function highlands() {
  const s=studio();
  s.surface="natural";
  s.sun=255; s.fill=125; s.azimuth=138; s.elevation=32; s.sky=0xb7d8e7;
  s.wind={heading:73,strength:20,gust:45};
  s.atmosphere={minutes:1000,clouds:48,scale:63,speed:28,haze:55,shadows:true};
  s.paint={...original,gray:0xebe0bb,orange:0xad583d,grass:[145,280,82],rock:[390,375,350],
    soil:[244,144,87],cliff:35,bedding:80,water:"Glacier",geology:{...highland,snow:12400}};
  const edits:Stroke[]=[];
  function sculpt(radius:number,points:number[][],op:Stroke["op"]="add") {
    const stroke:Stroke={id:edits.length+1,op,radiusMm:mm(radius),
      pointsMm:points.map(([x,y,z])=>[mm(x),mm(y),mm(z)])};
    edits.push(stroke);
    return stroke;
  }
  sculpt(11,[[-6,4,1],[0,4,-9],[11,4,-13]]).profile={curve:"level",core:75,height:1000,noise:0,scale:2000};
  function ridge(x:number,z:number,dir:number) {
    sculpt(7.8,[[x-10,3,z],[x,5,z+1],[x+10,4,z-2]]);
    sculpt(5.6,[[x-5,7,z],[x,11,z-1],[x+6,8,z]]);
    sculpt(3.9,[[x,12,z],[x+dir*2,14,z-1]]);
    // Break the silhouette with glacial folds, crags and rain cuts.
    for(const [height,offset] of [[7,5],[11,3],[15,0],[17,-1]]){
      sculpt(8,[[x-10,height-3,z+offset],[x+dir*2,height,z+offset-1],[x+9,height-4,z+offset+1]]).profile=
        {curve:"round",form:height>12?"arete":"crag",core:22,height:1800,noise:85,scale:3200};
    }
    sculpt(3.2,[[x-dir*7,8,z],[x-dir*6,13,z+1]]);
    sculpt(2.1,[[x+dir*5,11,z],[x+dir*6,13,z]]);
    for(const h of [9,15]){
      const e=sculpt(9,[[x-9,h,z+4],[x+8,h,z+1]],"erode");
      e.profile={curve:"round",core:40,height:1350,noise:85,scale:1800};
      e.pattern="gullies"; e.strength=2; e.shapeOnly=true;
    }
  }
  ridge(-4,-25,1);
  ridge(-91,-94,-1);
  ridge(102,69,1);
  sculpt(3,[[101,6,58],[102,6,70],[104,5,82]],"dig");
  s.marks=[
    {kind:"pond",points:[[-7150,-9650,3870],[-7200,-5400,3870]],radius:4300,depth:1100,natural:true},
    {kind:"river",points:[[-7500,-22600,10400],[-7500,-16400,5650],[-7500,-14100,3870],[-7500,-9800,3870]],radius:1570,depth:1200},
    {kind:"road",road:{surface:"dirt",line:"None",walk:0},radius:1100,points:[[0,14000,0],[-240,1200,0],[350,-4800,0],[3500,-8800,0],[6500,-9200,0],[16200,-7300,0],[24500,-14000,0]]},
  ];
  const beam=(x:number,z:number,y:number,w:number,d:number,h:number,tint=0x654330)=>{
    s.blocks.push({type:"wall",x:mm(x),z:mm(z),y:mm(y),w:mm(w),d:mm(d),h:mm(h),thickness:100,finish:"gray",tint});
  };
  function lodge(x:number,z:number,w:number,d:number,h:number,tint:number) {
    s.blocks.push({type:"room",x:mm(x-w/2),z:mm(z-d/2),y:4450,w:mm(w),d:mm(d),h:mm(h),
      thickness:200,finish:"gray",tint,profile:"timber",door:"+Z",base:1200,steps:450,blend:1600,roof:true,trim:true,windows:true});
    beam(x+w*.24,z-.6,4.45+h-.2,.68,.76,2.5,0x71594d);
    beam(x+w*.24-.1,z-.7,4.45+h+2.2,.88,.96,.2,0x413a38);
  }
  lodge(6.5,-13,6,5,3.4,0xffdaa0);
  lodge(11.6,-14,4,4,7.6,0xe3bb85);
  // Lintels, lintel caps, timber bracing, stone footings and lit lanterns.
  for(const x of [3.55,5.45,7.4,9.25])beam(x,-10.52,4.3,.18,.17,3.65);
  beam(3.45,-10.56,7.66,6.1,.18,.18);
  for(const x of [3.45,7.5])beam(x,-10.56,4.48,2.05,.18,.18);
  for(const x of [4.0,7.9]) {
    beam(x,-10.76,5.12,1.12,.32,.16,0x875d3a);
    beam(x,-10.65,6.85,1.12,.27,.14);
  }
  for(const [x,z] of [[1.94,-4],[-2.2,-7.3],[5.35,-10.2]]) {
    beam(x,z,4.1,.16,.16,1.8);
    beam(x-.11,z-.11,5.82,.38,.38,.11,0x332c2a);
    beam(x-.05,z-.05,5.93,.26,.26,.37,0xffcf6a);
    beam(x-.13,z-.13,6.30,.42,.42,.1,0x332c2a);
    s.lights.push({x:mm(x+.08),y:6060,z:mm(z+.08),color:0xffb54c,power:6,range:4200});
  }
  lodge(15,-10,5,4,3,0xd79060);
  // Lakeside pier with individual planks and bollards.
  for(let i=0;i<14;i++)beam(-5.9+i*.32,-7.35,3.98,.307,1.8,.13,i%2?0x966442:0xa0724b);
  for(const x of [-5.8,-4,-2.2])for(const z of [-7.3,-5.8])beam(x,z,2,.17,.17,2.55);
  for(const side of [-1,1]){
    for(let i=0;i<5;i++){
      const x=side*1.95,z=3-i*1.75;
      beam(x,z,3.7,.16,.16,1.18);
      if(i<4)for(const y of [4.27,4.68])beam(x+.03,z-1.75,y,.1,1.75,.115,0x92623e);
    }
  }
  s.plants=[];
  const random=randomSource(717);
  for(const [x,z] of [[-3,1],[4,-3],[-12,-4],[-13,-9],[-1.5,-15],[1,-17],[18,-4]]){
    s.plants.push({kind:"oak",x:mm(x),z:mm(z),scale:118});
  }
  for(let i=0;i<88;i++){
    const x=random()*60-30,z=random()*60-30;
    if((Math.abs(x)<13&&z<5&&z>-16)||(x>0&&x<19&&z<-5&&z>-18)||Math.abs(x)<1.8)continue;
    s.plants.push({kind:"pine",x:mm(x),z:mm(z),scale:Math.round(75+random()*110)});
  }
  for(let i=0;i<310;i++){
    const x=(1.3+random()*5)*(random()>.5?1:-1),z=5-random()*19;
    if(Math.hypot(x+6.5,z+6.7)<5 || (z<-6&&x>0))continue;
    s.plants.push({kind:i%4?"grass":"fern",x:mm(x),z:mm(z),scale:Math.round(60+random()*70)});
  }
  return normalize({seed:1831,boundsMm:[-160000,-8000,-160000,160000,24000,160000],edits,studio:s});
}

// Seeded stands of firs, grouped in bounded cells for instance culling.
export function highlandGroves() {
  const random=randomSource(1031), groves:Plant[][]=[];
  for(let x=-160;x<160;x+=64)for(let z=-160;z<160;z+=64){
    if(x===-32&&z===-32)continue;
    const plants:Plant[]=[];
    for(let i=0;i<4;i++){
      const cx=x+12+40*random(),cz=z+12+40*random();
      for(let j=0;j<10;j++){
        const u=cx+random()*22-11,v=cz+random()*22-11;
        if(Math.abs(u-102)<6 && Math.abs(v-69)<17)continue;
        plants.push({kind:"pine",x:mm(u),z:mm(v),scale:Math.round(80+random()*140)});
      }
    }
    groves.push(plants);
  }
  return groves;
}
