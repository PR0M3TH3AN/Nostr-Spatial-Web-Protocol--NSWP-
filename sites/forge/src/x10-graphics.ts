import type { UiAction } from "nswp-sdk/ui";
import type { AtmosphereStop } from "./room-atmosphere-stop.js";
import type { CloseStop } from "./close-room-stop.js";
import { wetModes } from "./wet-floor.js";
import { distances } from "./close-room-stop.js";
import { damageModes } from "./damage.js";
import { qualities } from "./beam.js";
import { masks } from "./light-masks.js";

export function roomGraphics(close:CloseStop,mood:AtmosphereStop,section:string,busy:()=>boolean) {
  const rows:UiAction[]=[], w=close.setup, m=mood.setup;
  const add=(id:string,props:Pick<UiAction,"label"|"act"|"on"|"kind">,hidden=busy)=>{
    rows.push({...props,id:"fg-x10-"+id,section,hidden,careful:false});
  };
  const cycle=<T extends string|number>(id:string,label:string,options:readonly T[],names:Record<T,string>,read:()=>T,set:(v:T)=>void,hidden=busy)=>{
    add(id,{label:()=>label+" · "+names[read()],act(){if(!hidden())set(options[(options.indexOf(read())+1)%options.length]!);}},hidden);
  };
  add("surfaces",{kind:"line",label:"Guard room surfaces",act(){}});
  const walls=()=>busy()||!close.on, air=()=>busy()||!mood.on;
  add("detail",{label:"Close-up detail",on:()=>close.on,act(){if(!busy())close.on=!close.on;}});
  cycle("wet","Wet floor",wetModes,{full:"Room and lamps",light:"Lamps only",off:"Off"},()=>w.mirror,v=>w.mirror=v,walls);
  for(const [key,label] of [["grain","Fine surface grain"],["depth","Parallax and joints"],["relief","Relief shading"],["cheaper","Use cheaper wall shading"]] as const)
    add("wall-"+key,{label,on:()=>w[key],act(){if(!walls())w[key]=!w[key];}},walls);
  cycle("damage","Wall damage",damageModes,{shapes:"3D",flat:"Flat",off:"Off"},()=>w.damage,v=>w.damage=v,walls);

  add("reach",{label:()=>"Wall detail distance · "+w.distance+"%",act(){if(!walls())w.distance=distances[(distances.findIndex(d=>d===w.distance)+1)%distances.length]!;}},walls);
  add("lighting",{kind:"line",label:"Guard room atmosphere",act(){}});
  add("atmosphere",{label:"Evening atmosphere",on:()=>mood.on,act(){if(!busy())mood.on=!mood.on;}});
  for(const [key,label] of [["window","Window light"],["tube","Tube light"],["spot","Spotlight"],["dust","Dust in light beams"]] as const)
    cycle(key,label,qualities,{full:"Full",light:"Light",off:"Off"},()=>m[key],v=>m[key]=v,air);
  cycle("mask","Spotlight pattern",masks,{none:"Off",leaves:"Leaves",bars:"Bars",blinds:"Blinds",grille:"Grille"},()=>m.mask,v=>m.mask=v,()=>air()||m.spot==="off");
  add("lamps",{label:"Dim room lamps",on:()=>m.lamps==="evening",act(){if(!air())m.lamps=m.lamps==="evening"?"built":"evening";}},air);
  return rows;
}
