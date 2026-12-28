// Author a small displacement map on the face under the cursor. All dimensions
// are local to the hit, so translating a district never moves the brush texture.
// Replay reads four samples. No recursive queries into older fields in a worker.
import {encodePatch,readPatch} from "./skin-code.js";
import type { Stroke } from "./recipe.js";

type Point = Stroke["pointsMm"][number];
type Line = (y:number)=>number;
type Field = ((x:number,y:number,z:number)=>number) & {column?:(x:number,z:number)=>Line};
export const SIDE = 9, MID = 4, COUNT = SIDE*SIDE;
export const pitch = (radius:number) => Math.max(125, Math.ceil(radius/MID));
const CENTER = (COUNT-1)/2;
export const EMPTY = -32768;
export const faceAxis = (face:number) => Math.abs(face)-1;
export function axes(face:number) {
  const w=faceAxis(face);
  return {w,u:w===0?1:0,v:w===2?1:2,sign:Math.sign(face)};
}

export function faceAt(g:Field,[x,y,z]:Point) {
  const d=[g(x+100,y,z)-g(x-100,y,z),g(x,y+100,z)-g(x,y-100,z),g(x,y,z+100)-g(x,y,z-100)];
  if(d[1] && Math.abs(d[1])*2>=Math.hypot(...d))return 2*Math.sign(d[1]);
  let i=1;
  for(const k of [0,2])if(Math.abs(d[k])>Math.abs(d[i]))i=k;
  return Math.sign(d[i])*(i+1);
}

// Heights relative to the contact on a locally single-valued projection.
// Walk outwards from the middle. A ray follows only the first crossing in
// the expected direction. Never search past an intervening sheet of rock.
export function trace(g:Field,p:Point,radius:number,face=faceAt(g,p)) {
  if(!face)return;
  const {u,v,w,sign}=axes(face), step=pitch(radius), q:Point=[...p];
  const h=Array<number>(COUNT).fill(EMPTY);
  // Trace and clearance sample the same vertical rays. Resolve the edits
  // along each ray once, only for the lifetime of this contact.
  const columns=w===1 && g.column ? new Array<Line>(COUNT) : undefined;
  let line:Line|undefined;
  const at=(d:number)=>{ q[w]=p[w]+sign*d; return line?line(q[1]):g(q[0],q[1],q[2]); };
  function crossing(start:number,reach:number,k:number) {
    if(columns)line=columns[k]=g.column!(q[0],q[2]);
    let f=at(start);
    const dir=f>0?-1:1;
    for(let d=0;d<reach;){
      const gap=Math.min(reach-d,Math.max(75,Math.min(200,Math.abs(f))));
      d+=gap;
      const next=at(start+dir*d);
      if((next>0)!==(f>0)){
        const t=Math.round(start+dir*(d-gap+gap*f/(f-next)));
        if(at(t+35)>0 && at(t-35)<=0)return t;
        return EMPTY;
      }
      f=next;
    }
    return EMPTY;
  }
  h[CENTER]=crossing(0,350,CENTER);
  if(h[CENTER]===EMPTY)return;
  for(let ring=1;ring<=MID;ring++)for(let j=-ring;j<=ring;j++)for(let i=-ring;i<=ring;i++){
    if(Math.max(Math.abs(i),Math.abs(j))!==ring || (i*i+j*j)*step*step>(radius+step)**2)continue;
    const k=CENTER+i+j*SIDE;
    const parent=h[k-(Math.abs(i)===ring?Math.sign(i):0)-(Math.abs(j)===ring?SIDE*Math.sign(j):0)];
    if(parent===EMPTY)continue;
    q[u]=p[u]+i*step; q[v]=p[v]+j*step;
    h[k]=crossing(parent,Math.min(1500,step*2),k);
  }
  // A symmetric, local filter leaves a tilted plane alone. A missing ray
  // drops the opposite ray as well, avoiding a pull at the edge of a cave.
  const offsets=Array<number>(COUNT).fill(0);
  for(let j=1;j<SIDE-1;j++)for(let i=1;i<SIDE-1;i++){
    const k=i+j*SIDE, center=h[k];
    if(center===EMPTY)continue;
    let sum=0, weight=0;
    for(const d of [1,SIDE,SIDE+1,SIDE-1]){
      for(let n=1;n<=Math.min(2,i,j,SIDE-1-i,SIDE-1-j);n++){
        const a=h[k-d*n],b=h[k+d*n];
        if(a===EMPTY||b===EMPTY)break;
        sum+=a+b-2*center;weight+=2;
      }
    }
    offsets[k]=Math.round(sum/(weight||1));
  }
  return {face,h,offsets,columns};
}

// Encode each active texel as height + two local limits + displacement.
// The first number records signed axis (±1, ±2, ±3). Zero is a missing
// texel. Integer arithmetic stays exact in JSON and across district copies.
const BASE=1024, DEPTH=8;
export function pack(height:number,move:number,inward:number,outward:number) {
  return (((height+8192)*DEPTH+inward)*DEPTH+outward)*BASE+move+512;
}
export function stamp(g:Field,p:Point,grid:NonNullable<ReturnType<typeof trace>>,radius:number,move:(k:number,i:number,j:number)=>number) {
  const {u,v,w,sign}=axes(grid.face),step=pitch(radius),q:Point=[...p];
  const data=[grid.face];
  for(let k=0;k<COUNT;k++){
    const a=k%SIDE-MID,b=Math.floor(k/SIDE)-MID,h=grid.h[k];
    if(h===EMPTY || (a*a+b*b)*step*step>radius*radius){data.push(0);continue;}
    q[u]=p[u]+a*step; q[v]=p[v]+b*step;
    // Bound both sides independently. Leave room for the opposite face's
    // interpolation samples even where the solid is one cell thick.
    const line=grid.columns?.[k];
    const sample=(d:number)=>{
      q[w]=p[w]+sign*(h+d);
      return line?line(q[1]):g(q[0],q[1],q[2]);
    };
    const clearance=(dir:number,first:number)=>{
      // Stop as soon as two field samples would straddle a different
      // surface. A near-zero sample cannot safely skip a thin wall.
      for(let d=125;d<=1125;d+=125){
        if(((d===125?first:sample(dir*d))>0)!==(dir>0))return Math.max(0,d/125-3);
      }
      return 7;
    };
    const request=move(k,a,b);
    // Zero motion still contributes its crossing to interpolation.
    if(!request){data.push(pack(h,0,7,7));continue;}
    const down=sample(-125),up=sample(125);
    const inner=clearance(-1,down),outer=clearance(1,up);
    // The field can increase more slowly than distance on a slanted face.
    // Convert geometric movement to equivalent field units on that face.
    const gradient=Math.min(1,Math.max(0,(up-down)/250));
    const delta=Math.round(gradient*Math.max(-inner*60,Math.min(outer*60,request)));
    data.push(pack(h,delta,inner,outer));
  }
  return encodePatch(data);
}

// Interpolate the signed movement of one sheet. A missing corner fades
// its coverage, never its depth. Do not blend the field of the entire ball.
export function skinDelta(s:Stroke,f:number,x:number,y:number,z:number,near?:readonly number[]) {
  if(Math.abs(f)>875)return 0;
  const step=pitch(s.radiusMm), patches=s.skin!.patches;
  let weights=0,result=0;
  for(let index=0,count=near?.length??patches.length;index<count;index++){
    const n=near?near[index]:index;
    const data=readPatch(patches,n),p=s.pointsMm[n],w=faceAxis(data[0]);
    const dx=x-p[0],dy=y-p[1],dz=z-p[2];
    // Match the horizontal cylinder used by district and chunk invalidation,
    // including a sideways stamp interpolating across a sloping wall.
    if(Math.abs(dy)>s.radiusMm || dx*dx+dz*dz>s.radiusMm**2)continue;
    const a=w===0?dy:dx,b=w===2?dy:dz,dist=a*a+b*b;
    if(dist>=s.radiusMm**2)continue;
    const i=a/step+MID,j=b/step+MID;
    if(i<=0||j<=0||i>=SIDE-1||j>=SIDE-1)continue;
    const row=Math.floor(j),col=Math.floor(i),u=i-col,v=j-row;
    let total=0,height=0,move=0,inside=0,outside=0,variance=0;
    for(let l=0;l<4;l++){
      const t=data[1+col+(l&1)+SIDE*(row+(l>>1))];
      if(!t)continue;
      const weight=(l&1?u:1-u)*(l&2?v:1-v);
      total+=weight;
      const sample=(t>>>16)-8192;
      height+=sample*weight;
      variance+=sample*sample*weight;
      inside+=((t>>>13)&7)*weight; outside+=((t>>>10)&7)*weight;
      move+=((t&1023)-512)*weight;
    }
    if(total<=.75)continue;
    // A footprint spanning a cliff or a gap has no reliable interpolated
    // crossing. Fade it out before it could carve a second, detached sheet.
    const spread=Math.sqrt(Math.max(0,variance/total-(height/total)**2));
    if(spread>=300)continue;
    const h=Math.sign(data[0])*(w===0?dx:w===1?dy:dz)-height/total;
    const depth=(h<0?inside:outside)*125/total;
    if(Math.abs(h)>=depth || Math.abs(h-f)>=350)continue;
    const t=Math.min(1,2*(1-Math.abs(h)/depth));
    const match=Math.min(1,(350-Math.abs(h-f))/200);
    const strength=t*t*(3-2*t)*match*Math.min(1,(300-spread)/175);
    // Fade toward the target plane. Where the predicted crossing and
    // the field disagree, never cut a pocket short of that plane.
    const change=f-h+move;
    const blend=(total-.75)*4;
    const weight=blend*strength/((1+dist/(step*step))**2);
    result+=weight*blend*(move>0?Math.max(0,Math.min(move,change)):Math.min(0,Math.max(move,change)))*strength;
    weights+=weight;
  }
  return weights ? Math.round(result/weights) : 0;
}
