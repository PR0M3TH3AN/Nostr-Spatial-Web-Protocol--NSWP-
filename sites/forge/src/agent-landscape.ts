import {skyFor} from "./open-sky.js";
import { noon } from "./environment.js";
import type { Draft, Page, Schema } from "./workshop.js";
import type { Content } from "./workshop-names.js";
import type { Mark } from "./voxel/studio.js";
import { settleWater } from "./water-lay.js";

export type Brush = {x:number; y:number; z:number; radius:number};
const percent:Schema={type:"integer",minimum:0,maximum:100};
const at={x:{type:"number"},z:{type:"number"},radius:{type:"number",minimum:0.5,maximum:4}};
export function landscapeCommands(id:Schema,preview:Schema){
  const job:Schema={type:"string",maxLength:40,description:"Short job name for take_back. Use letters, numbers, spaces, - or _."};
  const command=(name:string,description:string,fields:Record<string,Schema>,required:string[])=>({
    name,description,inputSchema:{type:"object",properties:{id,try:preview,...fields},required,additionalProperties:false} satisfies Schema
  });
  return [
    command("shape_land","Raise or dig at ground height. One terrain stroke in meters. Use Undo for this stroke.",
      {...at,op:{type:"string",enum:["add","dig"]}},["x","z","radius","op"]),
    command("paint_ground","Paint a circular patch in meters.",
      {job,...at,kind:{type:"string",enum:["grass","soil","sand","rock","restore"]}},["job","x","z","radius","kind"]),
    command("water","Dig a pond on dry ground. Center and radius in meters.",
      {job,...at},["job","x","z","radius"]),
    command("sky","Set the hour (0 to 24) or clouds or haze in percent. Leave other settings alone.",
      {job,hour:{type:"number",minimum:0,maximum:24},clouds:percent,haze:percent},["job"])
  ];
}

export function brush(page:Page,i:Content):Brush {
  const mm=(v:unknown)=>Math.round(Number(v)*1000);
  const x=mm(i.x),z=mm(i.z),radius=mm(i.radius);
  const [left,low,near,right,high,far]=page.recipe().boundsMm;
  if(x-radius<left||x+radius>right||z-radius<near||z+radius>far)throw Error("Keep the brush inside the world.");
  const y=mm(page.ground(x/1000,z/1000));
  if(!Number.isFinite(y)||y<low||y>high)throw Error("Choose a spot on the ground.");
  const p=page.standing?.();
  if(p&&Math.hypot(p.x*1000-x,p.z*1000-z)<radius+1000)throw Error("Choose a spot away from the person.");
  return {x,y,z,radius};
}

export function landscape(d:Draft,command:string,i:Content){
  if(!/^[a-z0-9 _-]+$/i.test(String(i.job))||!String(i.job).trim())throw Error("Choose a short job name.");
  const set=(name:string,is:unknown)=>{
    const old=d.lists.rest.get(name);
    if(old)d.put("set","rest",name,{is},old);
    else d.put("add","rest",name,{is});
  };
  const s=d.state.rest;
  if(command==="sky"){
    if(i.hour===undefined&&i.clouds===undefined&&i.haze===undefined)throw Error("Give an hour, clouds or haze.");
    const view=skyFor(s);
    if(view!==s)set("azimuth",view.azimuth);
    const day={...noon,...view.atmosphere};
    if(i.hour!==undefined)day.minutes=Math.min(1439,Math.round(Number(i.hour)*60));
    for(const k of ["clouds","haze"] as const)if(i[k]!==undefined)day[k]=Number(i[k]);
    set("atmosphere",day);
    return;
  }
  const {page}=d,{x,y,z,radius}=brush(page,i);
  const mark:Mark={kind:command==="water"?"pond":i.kind as Mark["kind"],radius,points:[[x,z,y]]};
  if(command==="water"){
    const r=page.recipe(), water=(a:number,b:number)=>(page.water?.(a/1000,b/1000)??-Infinity)*1000;
    if(water(x,z)>y)throw Error("Choose dry ground for a pond.");
    mark.natural=true;
    mark.after=r.edits.at(-1)?.id??0;
    settleWater(mark,{ground:(a,b)=>page.ground(a/1000,b/1000)*1000,water,sea:s.sea,
      half:r.boundsMm[3],low:r.boundsMm[1],high:r.boundsMm[4]});
  }
  // Normal workshops have no stable names for individual paint strokes. If
  // a person changes this list later, take_back must leave the lot alone.
  if(d.state.scene)d.put("add","mark",d.fresh(),mark);
  else set("marks",[...s.marks??[],mark]);
}
