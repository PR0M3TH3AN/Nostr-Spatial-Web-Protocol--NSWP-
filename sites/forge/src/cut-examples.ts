import {lakeside} from "./lakeside.js";
import {bunker} from "./bunker.js";
import {putFloor,excavation} from "./floor-tools.js";
import {setFittings,setPlaced} from "./room-pieces.js";
import {roomFittings} from "./new-kinds.js";
import { normalize, type Recipe } from "./voxel/recipe.js";
import { faceCuts } from "./new-kinds.js";
import { putCut, rectangle } from "./face-pen.js";
import type { CutFace } from "./voxel/face-cuts.js";

export function furnished(r:Recipe,place:"cabin"|"bunker"){
  if(!faceCuts.open)return r;
  r=structuredClone(r);
  const blocks=r.studio!.blocks;
  const fit=(i:number,on:CutFace,x:number,y:number,w:number,h:number,depth:number)=>
    putCut(blocks[i],{on,points:rectangle(x,y,x+w,y+h),depth});
  if(place==="cabin"){
    fit(0,"-X",650,950,1200,950,-150);
    fit(0,"-X",600,875,1300,75,270);
    fit(0,"-Z",1450,0,3100,440,510);
    fit(0,"+Z",3950,850,1400,100,600);
  }else{
    fit(0,"+X",425,1050,750,800,-300);
    fit(1,"-X",425,1050,750,800,-300);
    fit(1,"-X",375,950,850,100,260);
    fit(2,"-X",9300,300,650,2000,-175);
  }
  if(roomFittings.open){
    setFittings(blocks[0],place==="cabin"?["skirting","door"]:["skirting","cornice","frames"]);
    setFittings(blocks[1],["skirting","cornice","frames"]);
    if(place==="cabin"){
      setPlaced(blocks[0],[
        {kind:"shelf",on:"-Z",u:800,y:1200,length:850},
        {kind:"shelf",on:"-Z",u:800,y:1750,length:850},
        {kind:"lamp",on:"-Z",u:5100,y:1650},
      ]);
    }else{
      const s=r.studio!;
      s.lights=s.lights.filter(l=>l.x!==4200||l.z!==6000);
      for(const asset of s.models??[])asset.poses=asset.poses.filter(p=>
        !(p.x===4200&&p.z===6000||p.x===-1080&&p.liftMm===2300));
      setFittings(blocks[4],["frames","door"]);
      setPlaced(blocks[1],[
        {kind:"vent",on:"-Z",u:3600,y:2050},
        {kind:"plate",on:"-Z",u:1300,y:1500},
        {kind:"lamp",on:"-Z",u:1300,y:2100},
      ]);
      setPlaced(blocks[2],[
        {kind:"pipe",on:"-X",u:10000,y:2620,length:19000},
        {kind:"cable",on:"-X",u:10000,y:2050,length:19000},
        {kind:"edge",on:"-Z",u:0,y:0},
        {kind:"rail",on:"-Z",u:-1,y:0},
      ]);
    }
  }
  return normalize(r);
}


export function stacked(place:"cabin"|"bunker"){
  const cabin=place==="cabin",base=furnished(cabin?lakeside():bunker(true),place);
  if(!roomFittings.open)return base;
  const s=structuredClone(base.studio!);
  if(cabin){
    putFloor(s.blocks[0],"above","auto");
    s.lights.push({x:-2000,y:4610,z:-3210,color:0xffedcd,power:16,range:4900});
  }else{
    putFloor(s.blocks[4],"below","-Z");
    // Reuse an entrance light. The bunker is at the light limit.
    s.lights[0]={x:-5500,y:-1500,z:-1400,color:0xffdbb3,power:24,range:6500};
  }
  return normalize(excavation(base,s)??{...base,studio:s});
}
