import type { Block, Face } from "./studio.js";
import type { Part } from "./architecture.js";
import { faceOf, isRound, strips } from "./face-cuts.js";
import { entrance, riseOf, toppedRim, type Topped } from "./openings.js";
import { band } from "./shapes.js";
import { roomStyle } from "../catalog.js";

export const fittings=["skirting","cornice","frames","door"] as const;
export type Fitting=typeof fittings[number];
export type Bay={center:number;width:number;sill:number;head:number}&Topped;
export type Run={side:Face;bays:Bay[];linked:boolean};
export function readFittings(b:Block){
  const list=b.fittings;
  if(list===undefined)return;
  if(b.type!=="room"||b.loft||b.sketch||!Array.isArray(list)||!list.length||list.length>fittings.length)
    throw Error("Fit pieces to a rectangular room without a loft.");
  const ordered=fittings.filter(k=>list.includes(k));
  if(ordered.length!==list.length)throw Error("Choose each fitting once.");
  if(ordered.includes("cornice")&&!b.roof)throw Error("Remove ceiling trim before removing the roof.");
  if(ordered.includes("door")&&b.gone?.includes(b.door??"+Z"))throw Error("Remove the heavy door first.");
  return ordered;
}

type Span=[number,number];
export function split(runs:Span[],a:number,end:number):Span[]{
  return runs.flatMap(([lo,hi]):Span[]=>hi<=a||lo>=end?[[lo,hi]]:
    [[lo,Math.min(a,hi)],[Math.max(lo,end),hi]].filter(([x,y])=>y>x) as Span[]);
}

// Room-local millimetres. Profiles are stepped, so a narrow return catches
// light even when viewed from along the wall. Only the leaf is solid.
export function fitRoom(b:Block,runs:Run[],parts:Part[],max:number){
  const list=readFittings(b)!,t=b.thickness,front=b.door??"+Z";
  for(const {side,bays,linked} of runs){
    const across=side.endsWith("X"),plus=side.startsWith("+");
    const span=across?b.d:b.w,edge=plus?(across?b.w:b.d)-t:t;
    function rail(fitting:Fitting,u:number,y:number,length:number,h:number,depth:number,offset=0,accent=true,slide?:number){
      if(length<=0||h<=0)return;
      if(parts.length>=max)throw Error("Room detail limit. Remove a fitting or simplify the openings.");
      const v=plus?edge-offset-depth:edge+offset;
      parts.push({x:b.x+(across?v:u),z:b.z+(across?u:v),y:b.y+y,
        w:across?depth:length,d:across?length:depth,h,accent,detail:true,fitting,slide});
    }
    const holes=bays.slice();
    const cuts=(b.cuts??[]).filter(c=>c.on===side);
    for(const c of cuts){
      if(c.depth!==-t||isRound(c)||c.bends||c.points.length!==4||strips(b,c).length!==1)continue;
      const u=c.points.map(p=>p[0]),v=c.points.map(p=>p[1]);
      holes.push({center:(Math.min(...u)+Math.max(...u))/2,width:Math.max(...u)-Math.min(...u),sill:Math.min(...v),head:Math.max(...v)});
    }
    const interruptions=cuts.flatMap(c=>strips(b,c).map(p=>({
      from:across?p.z-b.z:p.x-b.x,to:across?p.z-b.z+p.d:p.x-b.x+p.w,lo:p.y-b.y,hi:p.y-b.y+p.h
    })));
    const casing=Math.min(90,roomStyle(b).trim);
    for(const kind of ["skirting","cornice"] as const){
      if(!list.includes(kind))continue;
      const top=kind==="cornice",lo=top?b.h-110:0,hi=top?b.h:130;
      const inset=across?45:0;
      let pieces:Span[]=[[t+inset,span-t-inset]];
      for(const o of holes){
        const lip=list.includes("frames")?casing:0;
        if(o.sill-lip<hi&&o.head+lip>lo)pieces=split(pieces,o.center-o.width/2-lip,o.center+o.width/2+lip);
      }
      for(const p of interruptions)if(p.lo<hi&&p.hi>lo)pieces=split(pieces,p.from,p.to);
      for(const [u,end] of pieces){
        rail(kind,u,lo,end-u,hi-lo,26);
        rail(kind,u,top?lo+12:hi-34,end-u,22,19,26,false);
      }
    }
    if(list.includes("frames"))for(const o of holes){
      const a=o.center-o.width/2,end=a+o.width,s=o.sill,h=o.head;
      // Each rail needs backing. Omit only the unsupported side at a corner.
      function frame(u:number,y:number,w:number,height:number,depth:number){
        if(u<t||u+w>span-t||y<0||y+height>b.h)return;
        if(interruptions.some(p=>p.from<u+w&&p.to>u&&p.lo<y+height&&p.hi>y))return;
        rail("frames",u,y,w,height,depth);
        rail("frames",u+10,y+8,w-20,height-16,12,depth,false);
      }
      const rise=o.top==="circle"?h-s:o.top?riseOf(o,o.width,h-s):0;
      frame(a-casing,s,casing,h-s-rise,42);
      frame(end,s,casing,h-s-rise,42);
      if(!o.top)frame(a-casing,h,o.width+2*casing,casing,63);
      else if(a-casing>=t&&end+casing<=span-t&&!interruptions.some(p=>p.from<end+casing&&p.to>a-casing&&p.lo<h+casing&&p.hi>h-rise)){
        const rim=toppedRim(o,a,s,o.width,h-s),place=faceOf(b,side);
        parts.push({shape:band(rim,place,0,42,casing),on:side,accent:true,detail:true,fitting:"frames"},
          {shape:band(rim,place,42,54,casing-10),on:side,detail:true,fitting:"frames"});
      }
      if(s&&o.top!=="circle")frame(a-casing,s-60,o.width+2*casing,60,112);
    }
    if(list.includes("door")&&front===side){
      const {width:w,height:h}=entrance(b),a=(span-w)/2;
      if(linked||t<160)throw Error("The heavy door needs its own entrance and a 16 cm wall.");
      const slide=[w+12,-w-12].find(d=>{
        const lo=a+d,hi=lo+w;
        return lo>=t&&hi<=span-t&&!bays.some(o=>o.center!==span/2&&o.sill<h&&o.center-o.width/2<hi&&o.center+o.width/2>lo)
          &&!interruptions.some(p=>p.lo<h&&p.from<hi&&p.to>lo);
      });
      if(!slide)throw Error("Leave a full door width of clear wall beside the entrance for the heavy door.");
      const mid=-t/2;
      rail("door",a,0,w,h,80,mid-40,true,slide);
      for(const sign of [-1,1]){
        const skin=mid+(sign>0?40:-56);
        for(const y of [120,h-210])rail("door",a+20,y,w-40,90,16,skin,false,slide);
        const latch=slide>0?a+120:a+w-170;
        rail("door",latch,800,50,530,16,skin,false,slide);
        rail("door",latch+10,880,30,370,20,mid+(sign>0?56:-76),true,slide);
      }
    }
  }
  return parts;
}
