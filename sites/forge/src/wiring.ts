// A reading of the drawing, never a second simulation. Keys last for this drawing only.
import type { Studio } from "./voxel/studio.js";
import { button } from "./signs.js";
import { playable } from "./story-data.js";
import { isPanel } from "./zones.js";
import { areaEvent, events, receivesEffect, type PlayRule } from "./play-rules.js";

export type Mark = {
  key: string;
  kind: "sign" | "effect" | "zone" | "rule" | "other";
  index: number;
  name: string;
  at?: [number,number,number];
};
export type Link = {
  from: string;
  to: string;
  channel: number;
  kind: "condition" | "enter" | "leave" | "drive" | "unlock" | "unknown";
  text: string;
};
export const emptyLogic = "Nothing is wired here yet. Signs → Button.";
export const unknown = "Not shown here yet";
const clean = (s:string) => s.trim().replace(/\s+/g," ").slice(0,64);

type Source = {mark:Mark; action:string; hold?:boolean; area?:boolean; sound?:boolean; rule?:PlayRule; hit?:boolean};
type Target = {mark:Mark; kind:Link["kind"]; verb:string; rule?:PlayRule; travel?:boolean; gate?:boolean; listener?:boolean};

export function wiring(s:Studio, soil?:(x:number,z:number)=>number|undefined) {
  const marks:Mark[]=[], links:Link[]=[];
  const point=(kind:Mark["kind"],index:number,name:string,p?:{x:number;y:number;z:number}):Mark=>{
    const m:Mark={key:kind+":"+index,kind,index,name};
    if(p)m.at=[p.x/1000,p.y/1000,p.z/1000];
    if(m.at&&!m.at.every(Number.isFinite))delete m.at;
    marks.push(m);
    return m;
  };
  const inputs=Array.from({length:17},()=>[] as Source[]);
  const outputs=Array.from({length:17},()=>[] as Target[]);
  const reserved=new Set(s.rules?.filter(r=>r.when==="objective").map(r=>r.channel));
  const source=(ch:number,item:Source)=>{
    if(ch&&(!reserved.has(ch)||item.rule?.when==="objective"))inputs[ch].push(item);
  };
  const target=(ch:number,item:Target)=>{if(ch)outputs[ch].push(item);};
  for(const [i,p] of s.signs?.entries()??[]){
    if(p.action==="benchmark"||p.action==="level")continue;
    const prop=["gate","spawn","remove"].includes(p.action);
    if(!button(p)&&!p.next&&!p.switch&&!prop)continue;
    const m=point("sign",i,clean(p.text)||"Button",{...p,y:p.y+(p.soil?soil?.(p.x,p.z)??0:0)});
    if(button(p))source(p.channel,{mark:m,action:(p.hold?"Hold ":"Press ")+m.name,hold:p.hold});
    if(prop||p.next||p.switch||p.action==="wind")target(p.channel,{mark:m,kind:"drive",verb:prop?"changes the prop":p.action==="wind"?"changes the wind":"updates the sign"});
  }
  for(const [i,z] of s.zones?.entries()??[]){
    if(z.kind==="boundary")continue;
    const panel=isPanel(z.kind),sound=z.kind==="sound";
    const m=point("zone",i,sound?"Sound area":panel?"Exit":z.kind==="travel"?"Travel area":"Trigger area",{...z,y:z.y+z.h/2});
    source(z.channel,{mark:m,action:panel?"Use this exit":"Enter the "+m.name.toLowerCase(),area:!panel,sound});
    if(sound||z.kind==="travel")target(z.channel,{mark:m,kind:"drive",verb:sound?"plays a sound":"starts a trip",travel:!sound,listener:true});
  }
  for(const [i,e] of s.effects?.entries()??[]){
    const gate=e.kind==="Gate", valve=e.kind==="Valve";
    if(!e.unlock&&!e.onHit&&(!e.channel||!receivesEffect(e,e.channel)))continue;
    const name=gate?"Door":e.kind==="Sound"?e.cue+" sound":e.kind==="Emitter"?e.burst:e.kind;
    const m=point("effect",i,name,e);
    if(gate||valve)source(e.channel,{mark:m,action:gate?"Press this door":"Turn the valve"});
    if(e.onHit)source(e.onHit,{mark:m,action:"Hit the "+name.toLowerCase(),hit:true});
    if(e.unlock)target(e.unlock,{mark:m,kind:"unlock",verb:"unlocks this door"});
    if(receivesEffect(e,e.channel))target(e.channel,{mark:m,kind:gate&&!e.track?"unknown":"drive",gate,
      verb:gate?"moves this door":valve?"turns the valve":"controls the "+name.toLowerCase()});
  }
  for(const [i,r] of s.rules?.entries()??[]){
    const m=point("rule",i,clean(r.title||events[r.when]));
    if(r.area&&areaEvent(r.when))target(r.area,{mark:m,kind:r.when==="enter"?"enter":"leave",rule:r,verb:"runs this rule"});
    for(const ch of new Set([r.input,r.require]))if(ch)target(ch,{mark:m,kind:"condition",rule:r,verb:"is needed for "+m.name});
    source(r.channel,{mark:m,rule:r,action:m.name});
  }
  // These receivers have no pickable editor here. Keep their existence visible.
  let n=0;
  const other=(ch:number,name:string,p?:{x:number;y:number;z:number})=>target(ch,{mark:point("other",n++,name,p),kind:"unknown",verb:""});
  for(const scene of playable(s))if(scene.when==="signal"&&scene.channel){
    const who=s.cast?.find(c=>c.id===scene.at);
    other(scene.channel,"Conversation",who);
  }
  for(const model of s.models??[])for(const p of model.poses)if(p.track&&p.channel)other(p.channel,"Moving model",p);
  for(const p of s.game?.pieces??[]){
    if(p.channel&&(p.value==="signal"||p.show==="signal"))other(p.channel,"Player display");
    for(const row of p.rows??[])if(row.action==="signal"&&row.channel)source(row.channel,{mark:point("other",n++,"Menu"),action:"Use the menu"});
  }
  for(const branch of s.ranger?.actor?.dialogue??[])for(const reply of branch.replies)if(reply.require)other(reply.require,"Reply");

  const needs=(r:PlayRule)=>{
    const choices=(ch:number)=>inputs[ch].filter(a=>!a.hold&&a.mark.kind!=="other"&&
      !(a.mark.kind==="sign"&&s.signs![a.mark.index].action==="stop")&&a.rule?.set!=="off").map(a=>a.action);
    const first=choices(r.input!),second=r.require?choices(r.require):[];
    if(!first.length||r.require&&!second.length||first.length+second.length>4)return unknown;
    // Some start panels also describe a prerequisite. Use the final instruction
    // only when the preceding one matches the actual other control.
    if(first.length===1&&second.length===1){
      const words=/^Press ([^.]+)\. (Start|Open|Press|Turn) ([a-z]+)\.?$/i.exec(first[0]);
      if(words&&words[1].toLowerCase()===second[0].toLowerCase().replace(" the "," "))
        return second[0]+" and "+words[2].toLowerCase()+" the "+words[3];
    }
    // The title is the maker's own short form for a long list of alternatives.
    if(first.length>1||second.length>1)return r.title!;
    return [first,second].flat().join(" and ").replace(/[.]+$/,"");
  };
  function sentence(a:Source,b:Target){
    const r=a.rule;
    if(b.kind==="unknown"||a.mark.kind==="other")return unknown;
    if(b.kind==="condition"){
      if(b.rule?.when==="objective"){
        if(a.rule)return "Complete “"+a.mark.name+"” before “"+b.mark.name+"”.";
        if(a.area)return "Stand in this area for “"+b.mark.name+"”.";
        return "“"+b.mark.name+"” needs "+(a.mark.kind==="sign"?"“"+a.mark.name+"”":"the "+a.mark.name.toLowerCase())+" switched on.";
      }
      return (a.hold?"Hold ":"Switch on ")+a.mark.name+" for this rule to work.";
    }
    if(b.kind==="enter"||b.kind==="leave")return (b.kind==="enter"?"Entering":"Leaving")+" this "+a.mark.name.toLowerCase()+" runs the rule.";
    if(r?.when==="objective"){
      const why=needs(r);
      if(why===unknown)return unknown;
      return why.replace(/[.]+$/,"")+". That "+b.verb+".";
    }
    if(r){
      const when=areaEvent(r.when)?(r.when==="enter"?"Entering":"Leaving")+" a linked area":events[r.when];
      const action=b.gate?r.set==="off"?"closes this door":r.set==="on"?"opens this door":"switches this door":b.verb;
      if(!areaEvent(r.when))return "When "+when[0].toLowerCase()+when.slice(1)+(r.require?" with the required switch on":"")+", the rule "+action+(r.once?" once":"")+".";
      return when+(r.require?" with the required switch on":"")+" "+action+(r.once?" once":"")+".";
    }
    if(b.gate&&a.mark.kind==="sign"&&!a.hit){
      const p=s.signs![a.mark.index];
      return a.action+(a.hold?" to keep it open.":p.action==="stop"?" to close it.":p.action==="start"?" to open it.":" to open or close it.");
    }
    if(a.mark===b.mark&&b.gate)return "Press this door to open or close it.";
    if(a.area&&b.gate)return "Entering this area opens the door. Leaving closes it.";
    if(a.mark.kind==="sign"&&s.signs![a.mark.index].action==="stop"&&b.kind==="unlock")return a.action+" to lock this door.";
    return a.action.replace(/[.]+$/,"")+". That "+b.verb+".";
  }
  for(let ch=1;ch<=16;ch++)for(const a of inputs[ch])for(const b of outputs[ch]){
    if((b.kind==="enter"||b.kind==="leave")&&!a.area)continue;
    if(b.kind==="condition"&&b.rule?.when==="objective"&&a.hold)continue;
    if(b.listener&&(a.rule?.when==="objective"||b.travel&&a.sound))continue;
    if(a.mark===b.mark&&a.mark.kind==="sign"&&s.signs![a.mark.index].action!=="wind")continue;
    links.push({from:a.mark.key,to:b.mark.key,channel:ch,kind:b.kind,text:sentence(a,b)});
  }
  const connected=new Set(links.flatMap(l=>[l.from,l.to]));
  for(const m of marks)if(!connected.has(m.key)){
    links.push({from:m.key,to:m.key,kind:"unknown",channel:0,text:unknown});
  }
  return {marks,links,message:marks.length?"Press a mark or line to see what it does.":emptyLogic};
}

// Traverse an incident list, not every possible path through a loop.
export function chain(links:Link[],start:string){
  const adjacent=new Map<string,Link[]>();
  for(const l of links)for(const key of [l.from,l.to]){
    if(!adjacent.has(key))adjacent.set(key,[]);
    adjacent.get(key)!.push(l);
  }
  const found=new Set<Link>(),queue=new Set([start]);
  for(const key of queue)for(const l of adjacent.get(key)??[]){
    found.add(l);queue.add(l.from);queue.add(l.to);
  }
  return [...found];
}
