import {highlands} from "./highlands.js";
import {site} from "./fx-data.js";
import {normalize} from "./voxel/recipe.js";

// Read-only fixture, built entirely from ordinary editable Forge recipes.
export function stressWorld(){
  const world=highlands(), s=world.studio!;
  s.motion={gravity:100,buoyancy:100,ground:true,swim:true};
  s.atmosphere={...s.atmosphere!,minutes:1040,stars:90,body:"Moon",phase:38};
  s.climate={kind:"Snow",fog:12,amount:55,channel:0,sound:15};
  const marks=s.marks!;
  marks[1].falls={style:"torrent",rocks:95,seed:63};
  marks.push(
    {kind:"river",points:[[-3900,-23700,11200],[-3800,-18800,8700],[-5000,-15900,4450],[-6200,-10500,3870]],radius:1100,depth:1300,falls:{style:"braid",rocks:85,seed:17}},
    {kind:"river",points:[[-4100,-21200,10000],[-5200,-16000,4600],[-5900,-12800,3870]],radius:320,falls:{style:"silk",layer:true}},
    {kind:"sand",radius:2300,points:[[-2900,-9200,4000],[-3800,-2300,4000]]},
    {kind:"road",road:{surface:"gravel",line:"None",walk:0},radius:1400,points:[[0,8000,0],[18000,9500,0],[48000,5500,0],[87000,6100,0]]},
  );
  // Dispersed three-dimensional cuts with a clear route through the pass.
  for(let x=-140;x<=140;x+=40)for(let z=-140;z<=140;z+=40){
    if(Math.abs(x)<35 && Math.abs(z)<35 || x>0 && Math.abs(z)<30 || x===100&&z===60)continue;
    world.edits.push({op:"add",id:world.edits.length+1,radiusMm:3200,
      pointsMm:[[x*1000,3200,z*1000],[x*1000+2900,5500,z*1000+1200]]});
  }
  for(const side of [-1,1])for(let i=0;i<5;i++){
    marks.push({kind:"forest",radius:11800,scale:100,fringe:28,mix:[20,75,14,24],
      points:[[side*(27000+i*27000),-52000,0],[side*(29000+i*27000),-25000,0]]});
  }
  for(let i=0;i<10;i++){
    const x=20500+i*7300;
    s.blocks.push({type:"room",x,z:i%2?11300:-3100,y:4300,w:5450,h:i%3===0?5400:3250,d:4900,
      door:i%2?"-Z":"+Z",thickness:200,finish:"gray",tint:[0xf5cc96,0xa56549,0xc3ab87][i%3],
      profile:"timber",trim:true,windows:true,base:900,roof:true,steps:300,blend:1600});
  }
  s.effects=[];
  for(const [x,z] of [[2200,-2900],[6800,-8500],[13000,-5400],[23200,3100],[38100,3200],[52900,3000],[67700,3100]]){
    for(const burst of ["Fire","Smoke","Embers"] as const)
      s.effects.push({...site("Emitter"),x,y:burst==="Smoke"?4870:4150,z,burst});
  }
  for(const [x,y] of [[3400,4350],[3400,5050],[4100,4350]])
    s.effects.push({...site("Crate"),x,y,z:-5200,fracture:4});
  return normalize(world);
}
