import {furnitureModels,smallThings} from "./furniture-models.js";
import {assetId,readAssets,type Asset} from "./studio-assets.js";
import {furnishedExample} from "./furniture-examples.js";
import {putFloor,excavation} from "./floor-tools.js";
import {site,lighting} from "./fx-data.js";
import {defaultEntrance} from "./entities.js";
import {checked} from "./library.js";

export type Level="cabin"|"bunker"|"lantern";
export const start={
  cabin:{x:1.65,z:-1.35,y:.1,yaw:320},
  lantern:{x:0,z:15.6,y:0,yaw:0},
  bunker:{x:3.4,z:6.2,y:0,yaw:275}
};
// Display-only dressing for this showcase. Keep the world's eight-version
// limit and all authored pose indices intact. The renderer gives these the
// same lighting, contacts, reflections and detail tiers as placed copies.
export function cabinDressing(inCabin:()=>boolean){
  const prop=(name:keyof typeof smallThings,x:number,z:number,yaw:number,liftMm=0,scale=100)=>{
    const model=smallThings[name]();
    return {model,hash:assetId(model),poses:[{x,y:100,z,yaw,scale,liftMm}]};
  };
  const [cup,...props]=readAssets([
    prop("mug",460,130,350,750), // relative to the dining table
    prop("rug",-3030,-822,0,0,90),
    prop("clock",-3430,-226,180,1510),
    prop("picture",4780,-3510,270,1310),
    prop("coat",-580,-312,180,1040),
    prop("firewood",-4460,-556,90),
  ]);
  const table=assetId(furnitureModels.table());
  return (assets:Asset[])=>{
    if(!inCabin())return assets;
    const dressed=assets.concat(props.filter(a=>!assets.some(b=>b.hash===a.hash)));
    const top=assets.find(a=>a.hash===table)?.poses[0];
    if(top&&!top.track&&!assets.some(a=>a.hash===cup.hash)){
      const p=cup.poses[0],angle=top.yaw*Math.PI/180;
      const sin=Math.sin(angle),cos=Math.cos(angle),k=top.scale/100;
      dressed.push({...cup,poses:[{
        x:Math.round(top.x+k*(p.x*cos+p.z*sin)),z:Math.round(top.z+k*(p.z*cos-p.x*sin)),
        yaw:(p.yaw+top.yaw)%360,scale:top.scale,y:top.y,liftMm:(top.liftMm??0)+Math.round(k*p.liftMm!)
      }]});
    }
    return dressed;
  };
}

export async function previewLevel(place:Level){
  if(place==="lantern"){
    const reply=await fetch("./wayfarer.json",{mode:"same-origin",credentials:"omit",redirect:"error",signal:AbortSignal.timeout(12000)});
    if(!reply.ok)throw Error("The inn could not be opened.");
    return checked(await reply.json());
  }
  const r=await furnishedExample(place),s=structuredClone(r.studio!);
  const {x,z,y,yaw}=start[place];
  s.entities=[{...defaultEntrance,x:x*1000,z:z*1000,floor:y*1000,yaw}];
  if(place==="cabin"){
    // Move the dining group together into the study, leaving both flights clear.
    const dining=[furnitureModels.table,furnitureModels.chair,furnitureModels.lamp].map(build=>assetId(build()));
    const bed=assetId(furnitureModels.bed());
    for(const asset of s.models!)for(const p of asset.poses){
      if(dining.includes(asset.hash)){p.x+=5400;p.z+=220;}
      if(asset.hash===bed)Object.assign(p,{x:-3310,y:3280,z:-4030});
    }
    Object.assign(s.lights.find(l=>l.x===-2850&&l.z===-2950)!,{x:2550,z:-2730});
    putFloor(s.blocks[0],"above","+Z",s);
    putFloor(s.blocks[0],"below","-Z",s);
    s.lights.push({x:-2100,y:4650,z:-3400,color:0xffeaca,power:17,range:5100},
      {x:-2300,y:-1350,z:-1650,color:0xffe1bb,power:23,range:5400});
    // The lounge, the study, its small lamp, the bedroom and the lower floor: as strong as each has to be in finished light, by eye beside
    // the guard room. Every lamp counts there, and the walls throw light back.
    [7,9,1,12,13].forEach((power,i)=>{s.lights[i]!.power=power;});
    s.effects=[{...site("Lamp"),x:2660,y:2460,z:-2660,w:2300,h:3100}];
    s.paint!.effects={...s.paint!.effects,light:{...lighting,power:39}};
  }else{
    putFloor(s.blocks[4],"below","-Z");
    s.lights[0]={x:-5500,y:-1500,z:-1400,color:0xffdbb3,power:24,range:6500};
    // The furnished bunker takes the guard room's lamp away and has no room for one
    // more. The far store keeps its neighbour's light and lends its own.
    Object.assign(s.lights.find(l=>l.x===15000&&l.z===-13500)!,{x:4000,y:2250,z:6000,power:30,range:6500});
    Object.assign(s.effects!.find(e=>e.kind==="Lamp")!,{x:6020,z:6260,y:2650,w:2450,h:3400});
    s.paint!.effects!.light={...lighting,power:170,tint:0xffebca};
  }
  return checked(excavation(r,s)??{...r,studio:s});
}
