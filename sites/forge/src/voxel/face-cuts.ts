import type { Block, Face } from "./studio.js";
import { isBox, type BoxPart, type Part } from "./architecture.js";
import { arc, bounds, chips, pushed, topped, turning, type Place, type Rim, type Shape } from "./shapes.js";
import { meets, type Point } from "./sketch.js";
import { readCoat, type Skin } from "./skins.js";

// Coordinates follow +X or +Z along the wall, then height above the floor.
// Horizontal faces follow +X and +Z. Positive depth projects into the room.
export type CutFace = Face | "floor" | "ceiling";
// From world format 52 on (`v`) an outline may slant and bend, there are arches and circles, and each of them can have materials.
export type CutSkin = Omit<Skin,"on"|"side"> & {on:"front"|"sides"};
export type OutlineCut = { on: CutFace; points: Point[]; depth:number; v?:1;
  /** Edges that bend: which one, and how far its middle lies outside (or, below 0, inside) the straight line. */
  bends?:[number,number][]; skins?:CutSkin[] };
export type RoundCut = { on: CutFace; kind:"arch"|"circle"; at:Point; size:Point; sides:number; depth:number; v:1;
  /** An arch only: its top, and how much of its height is curve. */
  top?:"round"|"pointed"|"flat"; rise?:number; skins?:CutSkin[] };
export type FaceCut = OutlineCut|RoundCut;
export const isRound=(c:FaceCut):c is RoundCut=>"kind" in c;
export const plainCut=(c:FaceCut):c is OutlineCut=>c.v===undefined;
/** Each bent edge of an outline has this many sides. Part of the arithmetic of `v` 1: a change needs a 2. */
const bendSides=12;
/** The outline as it is built, with its curves in short straight lines. */
export function rimOf(c:FaceCut):Rim{
  if(isRound(c))return topped(c.at,c.size,c.kind==="circle"?"circle":c.top!,c.rise??0,c.sides);
  if(!c.bends)return {points:c.points,curve:c.points.map(()=>0)};
  const points:Point[]=[],curve:number[]=[],left=Math.sign(turning(c.points));
  c.points.forEach((p,i)=>{
    const bow=c.bends!.find(b=>b[0]===i)?.[1],q=c.points[(i+1)%c.points.length];
    for(const r of [p,...(bow?arc(p,q,bow*left,bendSides):[])]){points.push(r);curve.push(bow?i+1:0);}
  });
  return {points,curve};
}
/** Whether it needs more than boxes. */
export const straight=(c:FaceCut)=>!isRound(c)&&!c.bends&&c.points.every((p,i)=>{const q=c.points[(i+1)%c.points.length];return p[0]===q[0]||p[1]===q[1];});
/** The same shape somewhere else on its face. */
export const movedCut=(c:FaceCut,u:number,v:number):FaceCut=>isRound(c)?{...c,at:[c.at[0]+u,c.at[1]+v] as Point}:{...c,points:c.points.map(([x,y]):Point=>[x+u,y+v])};
/** Its outer measures on the face: left, bottom, right and top. */
export function span(c:FaceCut):[number,number,number,number]{
  const [[u,v],[U,V]]=isRound(c)?[c.at,[c.at[0]+c.size[0],c.at[1]+c.size[1]]]:bounds(rimOf(c).points);
  return [u,v,U,V];
}
export const flatFace=(on:CutFace)=>on==="floor"||on==="ceiling";
export function limits(b:Block,on:CutFace){
  const flat=flatFace(on), t=b.thickness;
  return {u:on.endsWith("X")?b.d:b.w,v:flat?b.d:b.h,margin:t,
    thickness:on==="floor"?Math.max(t,b.base??0):on==="ceiling"?180:t};
}

export function readCuts(b:Block):FaceCut[]|undefined{
  if(b.cuts===undefined)return;
  if(b.type!=="room"||b.sketch||b.loft||!Array.isArray(b.cuts)||!b.cuts.length||b.cuts.length>12)
    throw Error("Use up to twelve outlines in a rectangular room without a loft.");
  return b.cuts.map((c):FaceCut=>{
    const keys=c&&("kind" in c?["on","kind","at","size","sides","depth","v","top","rise","skins"]:["on","points","depth","v","bends","skins"]);
    if(!c || !["-Z","+X","+Z","-X","floor","ceiling"].includes(c.on)||Object.keys(c).some(k=>!keys.includes(k))||
      !Number.isSafeInteger(c.depth)||!c.depth||c.v!==undefined&&c.v!==1||
      !isRound(c)&&(!Array.isArray(c.points)||c.points.length<(c.v?3:4)||c.points.length>24))
      throw Error("Use a closed outline with 4 to 24 corners and a depth.");
    const {on,depth}=c,{u,v,margin:t,thickness}=limits(b,on),flat=flatFace(on);
    if(on==="ceiling"&&!b.roof||b.gone?.includes(on as Face))throw Error("Keep the face that holds the outline.");
    if(depth < -thickness || depth>Math.min(3000,flat?b.h-50:(on.endsWith("X")?b.w:b.d)-2*t-50))
      throw Error("Keep the depth within the room or stop at the far side.");
    if(on==="ceiling"&&depth===-thickness&&b.roofStyle!=="flat")throw Error("A through cut needs a flat roof.");
    const place=(p:Point):Point=>{
      if(!Array.isArray(p)||p.length!==2||!p.every(Number.isSafeInteger)||p[0]<t||p[0]>u-t||
        p[1]<(flat?t:0)||p[1]>v-(flat?t:0))throw Error("Keep the outline clear of the corners and inside the face.");
      return [p[0]||0,p[1]||0];
    };
    const skins=c.skins===undefined?{}:{skins:readCutSkins(c)};
    if(isRound(c)){
      const read=readRound(c);
      place(read.at);place([read.at[0]+read.size[0],read.at[1]+read.size[1]]);
      return {...read,...skins};
    }
    const points=c.points.map(place);
    if(c.v){
      const bends=readBends(c),next={on,points,depth,v:1 as const,...(bends?{bends}:{}),...skins};
      const rim=rimOf(next).points.map(place);
      simple(rim);
      return next;
    }
    if(c.bends||c.skins)throw Error("A bent outline and its own material need v 1.");
    const n=points.length;
    for(let i=0;i<n;i++){
      const a=points[i],d=points[(i+1)%n],e=points[(i+2)%n];
      if((a[0]===d[0])===(a[1]===d[1])||(a[0]===d[0])===(d[0]===e[0]))
        throw Error("Use alternating horizontal and vertical edges.");
      for(let j=i+2;j<n;j++){
        if(!i&&j===n-1)continue;
        const p=points[j],q=points[(j+1)%n];
        if([0,1].every(k=>Math.max(Math.min(a[k],d[k]),Math.min(p[k],q[k]))<=Math.min(Math.max(a[k],d[k]),Math.max(p[k],q[k]))))
          throw Error("An outline cannot cross or touch itself.");
      }
    }
    return {on,points,depth};
  });
}
const whole=(v:unknown,min:number,max:number)=>Number.isSafeInteger(v)&&(v as number)>=min&&(v as number)<=max;
/** The smallest arch or circle, and its rise, in mm. */
export const leastRound=100, leastRise=20;
function readRound(c:RoundCut):RoundCut{
  const {on,kind,at,size,sides,depth,top,rise}=c;
  if(c.v!==1||kind!=="arch"&&kind!=="circle"||!Array.isArray(at)||at.length!==2||!at.every(Number.isSafeInteger)||
    !Array.isArray(size)||size.length!==2||!size.every(n=>whole(n,leastRound,20000))||!whole(sides,kind==="arch"?2:3,64))
    throw Error("Unknown arch or circle.");
  const base={on,kind,at:[at[0]||0,at[1]||0] as Point,size:[size[0],size[1]] as Point,sides,depth,v:1 as const};
  if(kind==="circle"){
    if(top!==undefined||rise!==undefined)throw Error("Unknown arch or circle.");
    return base;
  }
  if(!["round","pointed","flat"].includes(top!)||!whole(rise,leastRise,size[1]))throw Error("Keep the curve of the arch within its height.");
  return {...base,top,rise};
}
function readBends({points,bends}:OutlineCut){
  if(bends===undefined)return;
  if(!Array.isArray(bends)||!bends.length||bends.length>points.length)throw Error("Unknown bend.");
  let last=-1;
  return bends.map((b):[number,number]=>{
    const p=points[b?.[0]],q=points[(b?.[0]+1)%points.length];
    if(!Array.isArray(b)||b.length!==2||!whole(b[0],last+1,points.length-1)||!b[1]||!Number.isSafeInteger(b[1])||
      Math.abs(b[1])>Math.hypot(q[0]-p[0],q[1]-p[1])/2)throw Error("An edge bends out to half a circle at most.");
    last=b[0];
    return [b[0],b[1]];
  });
}
function readCutSkins({skins}:FaceCut):CutSkin[]{
  if(!Array.isArray(skins)||!skins.length||skins.length>2)throw Error("Unknown material of a shape.");
  const out=skins.map((k):CutSkin=>{
    if(!k||k.on!=="front"&&k.on!=="sides")throw Error("Unknown material of a shape.");
    const {on,...rest}=k;
    return {on,...readCoat(rest)};
  }).sort((a,b)=>a.on<b.on?-1:1);
  if(out.length===2&&out[0].on===out[1].on)throw Error("One material per face.");
  return out;
}
function simple(ps:Point[]){
  const n=ps.length;
  for(let i=0;i<n;i++){
    const a=ps[i],b=ps[(i+1)%n],c=ps[(i+2)%n];
    const x=b[0]-a[0],y=b[1]-a[1],w=c[0]-b[0],h=c[1]-b[1];
    if(!x&&!y||x*h===y*w&&x*w+y*h<=0)throw Error("An outline cannot cross or touch itself.");
    for(let j=i+2;j<n;j++)if((i||j<n-1)&&meets(a,b,ps[j],ps[(j+1)%n]))throw Error("An outline cannot cross or touch itself.");
  }
}

// Slice at each turn. The resulting non-overlapping solids are used by the
// existing renderer, picking, movement and stairs, including after rotation.
// A shape with slants or curves gives the one box it lies in.
export function strips(b:Block,c:FaceCut):BoxPart[]{
  const {on,depth}=c,t=b.thickness,[u0,v0,u1,v1]=span(c);
  const points:Point[]=straight(c)?(c as OutlineCut).points:[[u0,v0],[u1,v0],[u1,v1],[u0,v1]],levels=[...new Set(points.map(p=>p[1]))].sort((x,y)=>x-y);
  const out:BoxPart[]=[];
  for(let i=1;i<levels.length;i++){
    const v=levels[i-1],h=levels[i]-v;
    const xs=points.filter((a,j)=>{
      const q=points[(j+1)%points.length];
      return Math.min(a[1],q[1])<=v&&v<Math.max(a[1],q[1]);
    }).map(p=>p[0]).sort((a,b)=>a-b);
    for(let k=0;k<xs.length;k+=2){
      const u=xs[k],w=xs[k+1]-u,span=Math.abs(depth),lo=Math.min(0,depth),hi=Math.max(0,depth);
      if(flatFace(on))out.push({x:b.x+u,z:b.z+v,y:b.y+(on==="floor"?lo:b.h-hi),w,d:h,h:span});
      else if(on.endsWith("X"))out.push({x:b.x+(on==="-X"?t+lo:b.w-t-hi),z:b.z+u,y:b.y+v,w:span,d:w,h});
      else out.push({x:b.x+u,z:b.z+(on==="-Z"?t+lo:b.d-t-hi),y:b.y+v,w,h,d:span});
    }
  }
  return out;
}

/** Points of a face in the room's plan, `d` into the room. */
export function faceOf(b:Block,on:CutFace):Place{
  const t=b.thickness;
  if(flatFace(on))return (u,v,d)=>[b.x+u,b.y+(on==="floor"?d:b.h-d),b.z+v];
  const x=on.endsWith("X"),q=(d:number)=>on[0]==="-"?t+d:(x?b.w:b.d)-t-d;
  return (u,v,d)=>x?[b.x+q(d),b.y+v,b.z+u]:[b.x+u,b.y+v,b.z+q(d)];
}
/** What a slanted or bent shape is made of: the wall that stays around it, or what is pulled out. */
export function cutShape(b:Block,c:FaceCut):Shape{
  const {on,depth}=c,place=faceOf(b,on),rim=rimOf(c);
  if(depth>0)return pushed(rim,place,0,depth,false,[false,true],(p,q)=>flatFace(on)||!!p[1]||!!q[1]);
  return pushed(rim,place,depth,0,true,[-depth===limits(b,on).thickness,true]);
}

/** Boxes that fill a cut itself, solid or air: where it can be chosen. */
export function cutBoxes(b:Block,c:FaceCut){
  if(straight(c))return strips(b,c);
  return chips(pushed(rimOf(c),faceOf(b,c.on),Math.min(0,c.depth),Math.max(0,c.depth),false,[false,false]),60);
}

const axes=[["x","w"],["y","h"],["z","d"]] as const;
const overlaps=(a:BoxPart,b:BoxPart)=>axes.every(([x,w])=>a[x]<b[x]+b[w]&&b[x]<a[x]+a[w]);
function subtract(p:BoxPart,hole:BoxPart,normal?:string):BoxPart[]{
  if(!overlaps(p,hole))return [p];
  const middle={...p},pieces:BoxPart[]=[];
  // Keep the original thickness on each uncut piece for the wall material.
  for(const [x,w] of normal ? [...axes].sort(([a],[b])=>Number(a===normal)-Number(b===normal)) : axes){
    const end=middle[x]+middle[w],lo=hole[x],hi=lo+hole[w];
    if(middle[x]<lo){
      pieces.push({...middle,[w]:lo-middle[x]});
      middle[x]=lo;middle[w]=end-lo;
    }
    if(end>hi){
      pieces.push({...middle,[x]:hi,[w]:end-hi});
      middle[w]=hi-middle[x];
    }
  }
  return pieces;
}
const volume=(p:BoxPart)=>p.w*p.d*p.h;
/** A side of a box, 0 to 5 for +X +Y +Z -X -Y -Z, that shows the material of a cut: right and up in it as sums of X, Y, Z (mm) and 1. */
export type Shown={cut:number;side:number;skin:"front"|"sides";right:number[];up:number[]};
type Way="u"|"v"|"d";
/** Millimetres along a face, up it or into the room from a corner of the cut, as a sum of X, Y, Z and 1. */
function measured(b:Block,c:FaceCut,way:Way,sign=1){
  const place=faceOf(b,c.on),[u,v]=span(c),o=place(u,v,0),e=place(u+Number(way==="u"),v+Number(way==="v"),Number(way==="d")).map((n,k)=>n-o[k]);
  return [...e.map(n=>sign*n),-sign*e.reduce((n,q,k)=>n+q*o[k],0)];
}
/** The front of a cut as somebody in the room sees it. A floor is read with its up away from +Z, as its own material is. */
export const frontOf=(b:Block,c:FaceCut)=>({right:measured(b,c,"u",flatFace(c.on)||c.on==="+X"||c.on==="-Z"?1:-1),up:measured(b,c,"v",c.on==="floor"?-1:1)});
/** Which sides of the boxes at a straight cut show its own material: those that look into it, or all of what was pulled out. */
function showCut(b:Block,cut:number,box:BoxPart,parts:BoxPart[]){
  const c=b.cuts![cut],out=c.depth>0;
  if(!c.skins)return;
  const along=axes.map((_,k)=>(["u","v","d"] as const).find(way=>measured(b,c,way)[k])!),deep=axes[along.indexOf("d")][1];
  axes.forEach(([x,w],k)=>[1,-1].forEach(way=>{
    const front=along[k]==="d";
    if(front&&(measured(b,c,"d")[k]!==way||!out&&-c.depth===limits(b,c.on).thickness))return;
    const side:Shown={cut,side:k+(way>0?0:3),skin:front?"front":"sides",
      ...(front?frontOf(b,c):{right:measured(b,c,"d"),up:measured(b,c,along[k]==="u"?"v":"u")})};
    const show=(p:BoxPart)=>{p.shown=[...(p.shown??[]),side];};
    if(out)return show(box);
    // The wall's own box beside or behind the hole looks into it. The floor before it and the next wall are deeper.
    const at=way>0?box[x]:box[x]+box[w];
    for(const p of parts)if(!p.detail&&p[deep]<=limits(b,c.on).thickness&&(way>0?p[x]+p[w]:p[x])===at&&
      axes.every(([y,h],j)=>j===k||p[y]<box[y]+box[h]&&box[y]<p[y]+p[h]))show(p);
  }));
}
export function shapeRoom(b:Block,shell:Part[],max:number):Part[] {
  const cuts=readCuts(b)!,solid=shell.filter(isBox),shapes:Part[]=shell.filter(p=>!isBox(p));
  let parts=solid.map(p=>({...p}));
  const used:{on:CutFace;box:BoxPart}[]=[];
  for(const [cut,c] of cuts.entries())for(const box of strips(b,c)){
    const axis=flatFace(c.on)?"y":c.on.endsWith("X")?"x":"z";
    const size=axis==="y"?"h":axis==="x"?"w":"d";
    const footprint={...box,[axis]:0,[size]:1};
    if(used.some(p=>overlaps(p.box,box)||p.on===c.on&&overlaps({...p.box,[axis]:0,[size]:1},footprint)))
      throw Error("Keep outlines apart.");
    used.push({on:c.on,box});
    // Check the full attachment area against the original structural shell.
    const wall={...box};
    if(c.depth>0){
      const positive=c.on==="ceiling"||c.on.startsWith("+");
      wall[axis]+=positive?c.depth:-1;
      wall[size]=1;
    }
    const covered=solid.reduce((n,p)=>n+(p.detail?0:volume(p)-subtract(p,wall).reduce((v,r)=>v+volume(r),0)),0);
    if(Math.abs(covered-volume(wall))>.01)throw Error("Keep the outline off windows, doors and passages.");
    if(c.depth>0){
      if(straight(c)){
        const pulled:BoxPart={...box,support:c.on!=="ceiling",accent:true};
        showCut(b,cut,pulled,parts);
        parts.push(pulled);
      }else shapes.push({shape:cutShape(b,c),on:c.on,cut,support:c.on!=="ceiling",accent:true});
    }else{
      parts=parts.flatMap(p=>subtract(p,box,axis));
      if(!flatFace(c.on)&&-c.depth===b.thickness){
        const reveal={...box,[axis]:box[axis]-(c.on.startsWith("-")?160:0),[size]:box[size]+160};
        parts=parts.flatMap(p=>p.detail?subtract(p,reveal):[p]);
      }
      showCut(b,cut,box,parts);
      if(!straight(c)){
        const shape=cutShape(b,c);
        if(shape.solids.length)shapes.push({shape,on:c.on,cut,support:c.on==="floor"});
      }
    }
    if(parts.length+shapes.length>max)throw Error("Room detail limit. Use fewer corners or remove trim.");
  }
  return [...parts,...shapes];
}
