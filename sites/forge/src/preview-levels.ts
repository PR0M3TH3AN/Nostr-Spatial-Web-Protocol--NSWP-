import {furnishedExample} from "./furniture-examples.js";
import {putFloor,excavation} from "./floor-tools.js";
import {site,lighting} from "./fx-data.js";
import {defaultEntrance} from "./entities.js";
import {checked} from "./library.js";

export type Level="cabin"|"bunker";
export const start={
  cabin:{x:1.65,z:-1.35,y:.1,yaw:320},
  bunker:{x:3.4,z:6.2,y:0,yaw:275}
};
export async function previewLevel(place:Level){
  const r=await furnishedExample(place),s=structuredClone(r.studio!);
  const {x,z,y,yaw}=start[place];
  s.entities=[{...defaultEntrance,x:x*1000,z:z*1000,floor:y*1000,yaw}];
  if(place==="cabin"){
    // Move the dining group together into the study, leaving both flights clear.
    for(const asset of s.models!)for(const p of asset.poses)if(p.x!==-4210){
      p.x+=5400;p.z+=220;
    }
    putFloor(s.blocks[0],"above","+Z",s);
    putFloor(s.blocks[0],"below","-Z",s);
    s.lights.push({x:-2100,y:4650,z:-3400,color:0xffeaca,power:17,range:5100},
      {x:-2300,y:-1350,z:-1650,color:0xffe1bb,power:23,range:5400});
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
