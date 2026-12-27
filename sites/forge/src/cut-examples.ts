import {setFittings} from "./room-pieces.js";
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
  }
  return normalize(r);
}
