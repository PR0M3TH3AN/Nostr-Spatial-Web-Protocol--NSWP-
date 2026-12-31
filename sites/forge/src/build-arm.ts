import { maySeeLogic } from "./logic-view.js";
import { freeShapes } from "./new-kinds.js";
import { buildView } from "./build-view.js";
import type { UiAction } from "nswp-sdk/ui";
import type { Forge } from "./forge.js";
import type { ArmTool } from "./arm-workspace.js";
import { buildMode,chooseMode,modes,parts } from "./build-mode.js";
import { partFits,partTool,rack,recent,reuse,symbols,tabs,toolOn,useTool } from "./build-tools.js";

type Button=(id:string,label:string,x:number,y:number,w:number,h:number,on?:boolean,symbol?:ArmTool,vertical?:boolean,fill?:boolean)=>void;
const tools=rack.flatMap(([,names])=>[...names]);
export function buildArmActions(f:Forge,native:(key:ArmTool)=>void,invoke:(id:string)=>void,hidden:()=>boolean){
  const s=buildMode(f),b=f.blockout;
  const rows:UiAction[]=[];
  function add(id:string,label:string,fn:()=>void){
    rows.push({section:"forge",id:"arm-b-"+id,label,hidden:label==="Logic"?()=>hidden()||!maySeeLogic(f):hidden,act(){
      if(id!=="mode")s.menu=false;
      if(id!=="view")s.view=false;
      const revision=s.revision;
      fn();s.pressed=false;
      if(s.revision===revision)s.update();
    }});
  }
  add("mode","Change mode",()=>{s.menu=s.pressed||!s.menu;});
  modes.forEach(mode=>add(mode,mode,()=>chooseMode(f,mode,()=>native("Studio"))));
  parts.forEach(name=>add(name,name,()=>partTool(f,name)));
  rack.forEach(([group],i)=>add("fold"+i,group,()=>{if(s.folded.has(group))s.folded.delete(group);else s.folded.add(group);}));
  tools.forEach((name,i)=>add("tool"+i,name,()=>useTool(f,name,native)));
  add("view","View",()=>{s.view=!s.view;});
  add("grid","Grid",()=>{b.free=!b.free;});
  add("table","On the table",()=>buildView(f,false));
  add("stand","Stand inside",()=>buildView(f,true));
  add("inside","Look inside",()=>b.cutaway(!b.roofs.cutaway));
  for(const name of ["Top","Side"] as const)add(name,name,()=>{s.projection=s.projection===name?undefined:name;});
  tabs.forEach(tab=>add(tab,tab,()=>{s.recent=tab;}));
  for(let i=0;i<(freeShapes.open?4:3);i++)add("use"+i,"Use recent "+(i+1),()=>reuse(f,s.recent,recent(f,s.recent)[i],native,invoke));
  return rows;
}
export function armRack(f:Forge,button:Button){
  const s=buildMode(f);
  let y=75;
  rack.forEach(([group,names],i)=>{
    const shut=s.folded.has(group);
    button("act:arm-b-fold"+i,(shut?"▸ ":"▾ ")+group,12,y,200,34,false,undefined,false,true);y+=36;
    if(shut)return;
    names.filter(name=>name!=="Logic"||maySeeLogic(f)).forEach((name,j)=>button("act:arm-b-tool"+tools.indexOf(name),name,12+(j%2)*101,y+Math.floor(j/2)*44,
      j===names.length-1&&j%2===0?200:99,42,toolOn(f,name),symbols[name]??name as ArmTool,true));
    y+=Math.ceil(names.length/2)*44+2;
  });
}
export function armBar(f:Forge,button:Button,x:number,y:number){
  const s=buildMode(f),b=f.blockout;
  const onTable=f.view.active;
  button("act:arm-b-"+(onTable?"stand":"table"),onTable?"Stand inside":"On the table",x+448,y,136,40);
  // The others keep their places.
  parts.forEach((part,i)=>(partFits(f,part)||s.part===part)&&button("act:arm-b-"+part,part,x+74*i,y,72,40,b.tool==="select"&&s.part===part));
  button("act:arm-b-grid","Grid",x+296,y,66,40,!b.free);
  button("act:arm-b-view","View ▾",x+364,y,82,40);
}
export function armRecent(f:Forge,button:Button,x:number,y:number,w:number){
  const s=buildMode(f),d=(w-16)/3;
  tabs.forEach((tab,i)=>button("act:arm-b-"+tab,tab,x+i*d+8,y,d-3,36,s.recent===tab));
  const count=freeShapes.open&&s.recent==="Pieces"?4:3, cell=(w-16)/count;
  recent(f,s.recent).slice(0,count).forEach((name,i)=>button("act:arm-b-use"+i,name,x+i*cell+8,y+39,cell-3,37,false,undefined,false,true));
}
export function armMenu(f:Forge,button:Button){
  const s=buildMode(f);
  modes.forEach((mode,i)=>button("act:arm-b-"+mode,mode+(mode===s.name?" ✓":""),47,67+i*48,162,46,s.name===mode,mode==="Build"?"Room":mode));
}
