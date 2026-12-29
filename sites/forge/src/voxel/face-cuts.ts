import type { Block, Face } from "./studio.js";
import type { Part } from "./architecture.js";
import type { Point } from "./sketch.js";

// Coordinates follow +X or +Z along the wall, then height above the floor.
// Horizontal faces follow +X and +Z. Positive depth projects into the room.
export type CutFace = Face | "floor" | "ceiling";
export type FaceCut = { on: CutFace; points: Point[]; depth:number };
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
  return b.cuts.map(c=>{
    if(!c || !["-Z","+X","+Z","-X","floor","ceiling"].includes(c.on)||Object.keys(c).some(k=>!["on","points","depth"].includes(k))||
      !Array.isArray(c.points)||c.points.length<4||c.points.length>24||!Number.isSafeInteger(c.depth)||!c.depth)
      throw Error("Use a closed outline with 4 to 24 corners and a depth.");
    const {on,depth}=c,{u,v,margin:t,thickness}=limits(b,on),flat=flatFace(on);
    if(on==="ceiling"&&!b.roof||b.gone?.includes(on as Face))throw Error("Keep the face that holds the outline.");
    if(depth < -thickness || depth>Math.min(3000,flat?b.h-50:(on.endsWith("X")?b.w:b.d)-2*t-50))
      throw Error("Keep the depth within the room or stop at the far side.");
    if(on==="ceiling"&&depth===-thickness&&b.roofStyle!=="flat")throw Error("A through cut needs a flat roof.");
    const points=c.points.map((p):Point=>{
      if(!Array.isArray(p)||p.length!==2||!p.every(Number.isSafeInteger)||p[0]<t||p[0]>u-t||
        p[1]<(flat?t:0)||p[1]>v-(flat?t:0))throw Error("Keep the outline clear of the corners and inside the face.");
      return [p[0]||0,p[1]||0];
    });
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

// Slice at each turn. The resulting non-overlapping solids are used by the
// existing renderer, picking, movement and stairs, including after rotation.
export function strips(b:Block,c:FaceCut){
  const {on,points,depth}=c,t=b.thickness,levels=[...new Set(points.map(p=>p[1]))].sort((x,y)=>x-y);
  const out:Part[]=[];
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

const axes=[["x","w"],["y","h"],["z","d"]] as const;
const overlaps=(a:Part,b:Part)=>axes.every(([x,w])=>a[x]<b[x]+b[w]&&b[x]<a[x]+a[w]);
function subtract(p:Part,hole:Part,normal?:string){
  if(!overlaps(p,hole))return [p];
  const middle={...p},pieces:Part[]=[];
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
const volume=(p:Part)=>p.w*p.d*p.h;
export function shapeRoom(b:Block,shell:Part[],max:number) {
  const cuts=readCuts(b)!;
  let parts=shell.slice();
  const used:{on:CutFace;box:Part}[]=[];
  for(const c of cuts)for(const box of strips(b,c)){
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
    const covered=shell.reduce((n,p)=>n+(p.detail?0:volume(p)-subtract(p,wall).reduce((v,r)=>v+volume(r),0)),0);
    if(Math.abs(covered-volume(wall))>.01)throw Error("Keep the outline off windows, doors and passages.");
    if(c.depth>0)parts.push({...box,support:c.on!=="ceiling",accent:true});
    else{
      parts=parts.flatMap(p=>subtract(p,box,axis));
      if(!flatFace(c.on)&&-c.depth===b.thickness){
        const reveal={...box,[axis]:box[axis]-(c.on.startsWith("-")?160:0),[size]:box[size]+160};
        parts=parts.flatMap(p=>p.detail?subtract(p,reveal):[p]);
      }
    }
    if(parts.length>max)throw Error("Room detail limit. Use fewer corners or remove trim.");
  }
  return parts;
}
