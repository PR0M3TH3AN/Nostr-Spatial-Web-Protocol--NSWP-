import { chrHeight, chrRadius, type ChrAnchor } from "./character-level-data.js";
import { stairPlan } from "./voxel/storeys.js";
import { toPlan } from "./voxel/frame.js";
import { entrance } from "./entities.js";
import { strokeBox } from "./voxel/field.js";
import type { Recipe, Stroke } from "./voxel/recipe.js";
import type { Studio } from "./voxel/studio.js";
import type { Forge } from "./forge.js";
import type { ChrPoint, ChrRoot, ChrGround } from "../../../packages/sdk/src/characters/index.js";

export type ChrFloor = (x:number,z:number,hint:number)=>number|null;
export type ChrRoute = {points:ChrPoint[]; along:number[]; length:number;
  /** Which way each part goes, in radians counted on, and the sum of that up to each point. `around`: what a circuit turns in one lap. */
  headings:number[]; swept:number[]; around?:number};
export const chrGap = (p:ChrPoint,q:ChrPoint)=>Math.hypot(p.x-q.x,p.z-q.z);
export const chrHome = (a:ChrAnchor):ChrRoot=>({x:a.x/1000,y:a.y/1000,z:a.z/1000,yaw:a.turn*Math.PI/180});

// The same local meters and collision queries used by a visitor. The
// character never registers a collider in that visitor's path.
export function chrLand(f:Forge, a:ChrAnchor) {
  const r=f.recipe(), b=f.blockout, spawn=entrance(r.studio?.entities);
  const radius=chrRadius(a), height=chrHeight(a), lo=r.boundsMm[0]/1000+radius, hi=r.boundsMm[3]/1000-radius;
  const dry=(x:number,y:number,z:number)=>b.water.waterLevel(x*1000,z*1000)<=1000*y+10;
  // Everyone plans against the swept space of gates and lifts.
  // Translation is linear between keys (also with eased time). Reserve
  // the diagonal for turns and half a sample of margin between checks.
  const swept=(r.studio?.effects??[]).flatMap(g=>{
    if(g.kind!=="Gate"&&g.kind!=="Lift")return [];
    const origin={dx:0,dy:0,dz:0,turn:0};
    const keys=g.track?[origin,...g.track.keys??[],g.track]:[origin,origin];
    return keys.slice(1).map((q,i)=>{
      const p=keys[i],turn=p.turn??0,rotates=turn!==(q.turn??0);
      const theta=(g.yaw+turn)*Math.PI/180,c=Math.cos(theta),s=Math.sin(theta);
      const dx=(q.dx-p.dx)/2000,dy=(q.dy-p.dy)/2000,dz=(q.dz-p.dz)/2000;
      const pad=Math.max(.22,radius)+.071;
      const wide=g.w/2000+pad,deep=g.d/2000+pad;
      const u=rotates?Math.hypot(wide,deep):wide,v=rotates?u:deep;
      const du=dx*c-dz*s,dv=dx*s+dz*c;
      const bottom=(g.y+p.dy-g.h/2)/1000+dy-height-.06,top=(g.y+p.dy+g.h/2)/1000+dy+.01;
      return {x:(g.x+p.dx)/1000+dx,z:(g.z+p.dz)/1000+dz,c,s,
        bottom,top,u,v,du,dv,dy,lo:bottom-Math.abs(dy),hi:top+Math.abs(dy),
        spanU:Math.abs(du)+u,spanV:Math.abs(dv)+v};
    });
  });
  const flights=(r.studio?.blocks??[]).flatMap(block=>(["above","below"] as const)
    .flatMap(dir=>block.floors?.[dir]?[{frame:block.frame,flight:stairPlan(block,dir)}]:[]));
  // Follow the same ramp as the visitor for clearance. A planted sole
  // lands on the actual tread made by storeys.ts, including rotated rooms.
  const ramp=(x:number,z:number,y:number,down:number)=>{
    const at=f.footing(r,x,z,y+.3,y+.29,y-down);
    return at===null||at<y-down?null:at;
  };
  const solid:ChrFloor=(x,z,hint)=>{
    // No foot reaches deeper than this. Over an edge it stays level with the other one.
    const y=ramp(x,z,hint,.65);
    if(y===null)return null;
    for(const {frame,flight} of flights){
      const {base,rise,hole,across,pitch,count,width,run}=flight;
      if(1000*y<base-50||1000*y>base+rise+50)continue;
      const q=toPlan(frame,x*1000,z*1000,true);
      const u=across?q.z-hole.z:q.x-hole.x,v=across?q.x-hole.x:q.z-hole.z;
      if(u<0||u>=run||v<0||v>width)continue;
      const top=(base+Math.round((Math.floor(u/pitch)+1)*rise/(count+1)))/1000;
      if(Math.abs(y-top)<.44)return top;
    }
    return y;
  };
  const clear:ChrFloor=(x,z,hint)=>{
    if(x<lo||z<lo||x>hi||z>hi||Math.hypot(x-spawn.x/1000,z-spawn.z/1000)<1.25+radius)return null;
    const y=ramp(x,z,hint,.32);
    if(y===null||Math.abs(y-hint)>.31||!dry(x,y,z)||!b.bodyClear(x,y,z,height)
      ||!b.planting.clear(x,y,z,height)||!f.displays.clear(x,y,z,height)
      ||!f.volumes.clear(x,y,z,height))return null;
    for(const g of swept){
      if(y>=g.hi||y<=g.lo)continue;
      const dx=x-g.x,dz=z-g.z;
      const u=dx*g.c-dz*g.s,v=dx*g.s+dz*g.c;
      if(Math.abs(u)>g.spanU||Math.abs(v)>g.spanV)continue;
      // The fast bounds include empty corners. Clip the same interval of
      // travel (-1 to 1 about the midpoint) against all three slabs.
      // Parallel axes already passed the bounds check.
      let enter=-1,exit=1;
      if(g.du){
        const a=(u-g.u)/g.du,b=(u+g.u)/g.du;
        enter=Math.max(enter,Math.min(a,b));exit=Math.min(exit,Math.max(a,b));
      }
      if(g.dv){
        const a=(v-g.v)/g.dv,b=(v+g.v)/g.dv;
        enter=Math.max(enter,Math.min(a,b));exit=Math.min(exit,Math.max(a,b));
      }
      if(g.dy){
        const a=(y-g.top)/g.dy,b=(y-g.bottom)/g.dy;
        enter=Math.max(enter,Math.min(a,b));exit=Math.min(exit,Math.max(a,b));
      }
      if(enter<=exit)return null;
    }
    // Blockout already includes the visitor's footprint. Check additional
    // clearance for a wide body and avoid teetering over a bank.
    for(let i=0;i<4;i++){
      const d=Math.max(0,radius-.2), dx=i===0?1:i===1?-1:0, dz=i===2?1:i===3?-1:0;
      if(!dry(x+radius*dx,y,z+radius*dz) || d && !b.bodyClear(x+dx*d,y+.08,z+dz*d,height-.08))return null;
    }
    return y;
  };
  return {clear,solid};
}

// Foot targets are in the unscaled actor's space. Estimate a slope only
// across a continuous surface. Move soles off a sharp tread edge.
export function chrContacts(solid:ChrFloor,scale:number,root:ChrRoot):ChrGround {
  return (x,z,hint,margin,out)=>{
    x*=scale; z*=scale;
    const y=solid(x,z,hint*scale);
    if(y===null)return false;
    let nx=0,nz=0;
    if(margin>0){
      const h=.045, l=solid(x-h,z,y)??y, r=solid(x+h,z,y)??y;
      const b=solid(x,z-h,y)??y, t=solid(x,z+h,y)??y;
      nx=Math.abs(l-r)<.07?(l-r)/(2*h):0;
      nz=Math.abs(b-t)<.07?(b-t)/(2*h):0;
      const s=Math.sin(root.yaw),c=Math.cos(root.yaw), toe=margin*scale;
      const ahead=solid(x+toe*s,z+toe*c,y), behind=solid(x-toe*s,z-toe*c,y);
      const delta=toe*(s*nx+c*nz);
      const front=ahead===null||Math.abs(ahead-y+delta)>.065;
      const back=behind===null||Math.abs(behind-y-delta)>.065;
      if(front!==back){
        const shift=(front?-1:1)*toe*.75;
        const y1=solid(x+shift*s,z+shift*c,y);
        if(y1!==null&&Math.abs(y1-y)<.04){x+=shift*s;z+=shift*c;nx=nz=0;}
      }
    }
    out.at.x=x/scale;out.at.y=y/scale;out.at.z=z/scale;
    const m=1/Math.hypot(nx,1,nz);
    out.normal.x=nx*m;out.normal.y=m;out.normal.z=nz*m;
    return true;
  };
}

type ChrNode=ChrPoint & {i:number;j:number;cost:number;score:number;from?:ChrNode};
const chrDirs=[[1,0],[0,1],[-1,0],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
/** Rests before every question about the ground: whoever plans looks at the time there. */
function* chrWalkable(p:ChrPoint,x:number,z:number,floor:ChrFloor) {
  let y=p.y;
  const n=Math.ceil(Math.hypot(p.x-x,p.z-z)/.14);
  for(let k=1;k<=n;k++){
    yield;
    const v=k===n?floor(x,z,y):floor(p.x+(x-p.x)*k/n,p.z+(z-p.z)*k/n,y);
    if(v===null||Math.abs(y-v)>.245)return null;
    y=v;
  }
  return y;
}

// Bounded A*. Never choose a route by a time budget.
// A blocked goal uses the nearest reachable point instead.
export function* chrPath(start:ChrPoint,target:ChrPoint,floor:ChrFloor,center:ChrPoint,radius:number) {
  const cell=.36;
  // Open ground needs neither a search nor grid-shaped turns. Keep
  // height samples along the straight line for hilltops and stairways.
  const distance=chrGap(start,target);
  if(distance>.001&&chrGap(target,center)<=radius){
    const count=Math.ceil(distance/cell),straight:ChrPoint[]=[];
    let p=start;
    for(let i=1;i<=count;i++){
      // Close the circuit on the exact saved point, even at a tread edge.
      const x=i===count?target.x:start.x+(target.x-start.x)*i/count;
      const z=i===count?target.z:start.z+(target.z-start.z)*i/count;
      const y=yield* chrWalkable(p,x,z,floor);
      if(y===null)break;
      straight.push(p={x,y,z});
    }
    if(straight.length===count)return straight;
  }
  const seed:ChrNode={...start,i:0,j:0,cost:0,score:0};
  const open=[seed], seen=new Map<number,number>([[0,0]]);
  let best=seed;
  for(let n=0;n<480&&open.length;n++){
    yield;
    let at=0;
    for(let j=1;j<open.length;j++)if(open[j].score<open[at].score)at=j;
    const here=open[at];open[at]=open[open.length-1];open.pop();
    if(here.cost>seen.get(here.i*4096+here.j)!)continue;
    if(chrGap(here,target)<chrGap(best,target))best=here;
    if(chrGap(best,target)<cell*.78)break;
    for(const [di,dj] of chrDirs){
      const i=here.i+di,j=here.j+dj,key=i*4096+j;
      const cost=here.cost+cell*(di&&dj?Math.SQRT2:1);
      if(cost>=(seen.get(key)??Infinity)-1e-6)continue;
      const x=start.x+i*cell,z=start.z+j*cell;
      if(Math.hypot(x-center.x,z-center.z)>radius)continue;
      const y=yield* chrWalkable(here,x,z,floor);
      if(y===null)continue;
      seen.set(key,cost);
      open.push({i,j,x,y,z,cost,score:cost+Math.hypot(x-target.x,z-target.z),from:here});
    }
  }
  const result:ChrPoint[]=[];
  for(let p:ChrNode|undefined=best;p?.from;p=p.from)result.push({x:p.x,y:p.y,z:p.z});
  result.reverse();
  if(chrGap(best,target)<cell && chrGap(target,center)<=radius){
    const y=yield* chrWalkable(best,target.x,target.z,floor);
    if(y!==null&&chrGap(best,target)>.001)result.push({...target,y});
  }
  return result;
}

/** The shorter way around. Straight back is always the same side, whatever the last digit says. */
const chrTurn=(from:number,to:number)=>{
  const by=Math.atan2(Math.sin(to-from),Math.cos(to-from));
  return Math.abs(by)>Math.PI-1e-6?Math.PI:by;
};
export function chrTrack(points:ChrPoint[]):ChrRoute {
  const along=[0];
  for(let i=1;i<points.length;i++)along.push(along[i-1]+chrGap(points[i-1],points[i]));
  const length=along[along.length-1],headings:number[]=[],swept=[0];
  let heading=0,begun=false;
  for(let i=1;i<points.length;i++){
    const x=points[i].x-points[i-1].x,z=points[i].z-points[i-1].z;
    if(along[i]>along[i-1]){
      const to=Math.atan2(x,z);
      // Always the shorter way around, counted on: a circuit walked once has turned by 360 degrees.
      heading=begun?heading+chrTurn(heading,to):to;
      begun=true;
    }
    headings.push(heading);
    swept.push(swept[i-1]+heading*(along[i]-along[i-1]));
  }
  // Where the way is a circuit, its last corner is the one at the start.
  const first=headings.find((_,i)=>along[i+1]>along[i])??0,last=headings.at(-1)??0;
  const around=length>0&&chrGap(points[0],points[points.length-1])<.001
    ?last+chrTurn(last,first)-first:undefined;
  return {points,along,length,headings,swept,around};
}
/** Meters before and behind a corner on which somebody turns: a few steps, and never at once. */
const chrBend=.45;
/** The sum of all headings on the way so far. Before its start and behind its end it goes on. */
function chrSwept({along,length,headings,swept,around}:ChrRoute,d:number):number {
  if(around!==undefined&&(d<0||d>=length)){
    const lap=Math.floor(d/length),rest=d-lap*length;
    // Each time around, every heading is `around` more than the time before.
    return lap*swept[swept.length-1]+around*length*lap*(lap-1)/2+chrSweptOnce(along,headings,swept,rest)+around*lap*rest;
  }
  return chrSweptOnce(along,headings,swept,d);
}
function chrSweptOnce(along:number[],headings:number[],swept:number[],d:number){
  let lo=0,hi=along.length-1;
  while(hi-lo>1){const mid=(lo+hi)>>1;if(along[mid]<=d)lo=mid;else hi=mid;}
  return swept[lo]+headings[lo]*(d-along[lo]);
}

export function* chrCircuit(a:ChrAnchor,start:ChrRoot,floor:ChrFloor) {
  const path:ChrPoint[]=[{...start}],radius=a.ring/1000;
  for(let n=0;n<5;n++){
    const angle=start.yaw+2*Math.PI*n/5;
    const goal={x:start.x+radius*.82*Math.sin(angle),y:start.y,z:start.z+radius*.82*Math.cos(angle)};
    path.push(...yield* chrPath(path[path.length-1],goal,floor,start,radius));
  }
  const back=yield* chrPath(path[path.length-1],start,floor,start,radius);
  const end=back.at(-1)??path.at(-1)!;
  if(chrGap(end,start)<.001 && Math.abs(end.y-start.y)<.05)path.push(...back);
  else path.push(...path.slice(0,-1).reverse());
  return chrTrack(path);
}

// Walking distance comes exclusively from the saved anchor and sharedClock.
// A late join, a skipped frame and a different pose tier give the same point.
export function chrTravel(route:ChrRoute,distance:number,out:ChrRoot) {
  const {points,along,length}=route;
  if(!length)return Object.assign(out,points[0]);
  const d=Math.max(0,Math.min(length,distance));
  let lo=0,hi=points.length-1;
  while(hi-lo>1){const mid=(lo+hi)>>1;if(along[mid]<=d)lo=mid;else hi=mid;}
  const p=points[lo],q=points[hi],t=(d-along[lo])/(along[hi]-along[lo]);
  out.x=p.x+t*(q.x-p.x);out.z=p.z+t*(q.z-p.z);out.y=p.y+t*(q.y-p.y);
  // The mean of the headings around it. A place, a time and a way give the same one on every device.
  const yaw=(chrSwept(route,d+chrBend)-chrSwept(route,d-chrBend))/(2*chrBend);
  out.yaw=Math.atan2(Math.sin(yaw),Math.cos(yaw));
  return out;
}
export function chrRoam(route:ChrRoute,a:ChrAnchor,seconds:number,speed:number,out:ChrRoot){
  const d=route.length?(seconds*speed+route.length*((a.id*.618034)%1))%route.length:0;
  return chrTravel(route,d,out);
}

// What nobody walks on or into.
const chrLooks=new Set(["cast","scenes","speakers","lights","decals","paint","backdrop","sounds","wind","atmosphere","sky"]);
const chrAlike=(p:unknown,q:unknown)=>p===q||p!==undefined&&q!==undefined&&
  !(Array.isArray(p)&&(p.length>400||p.length!==(q as unknown[]).length))&&JSON.stringify(p)===JSON.stringify(q);
/** Where the ground, or what stands on it, isn't what it was: asked with a place and how far around it (m). Nothing: nowhere. */
export function chrChanges(was:Recipe,now:Recipe):((x:number,z:number,reach:number)=>boolean)|undefined {
  // A model is known by its hash.
  const parts=(s?:Studio):Record<string,unknown>=>({...s,models:s?.models?.map(m=>[m.hash,m.poses])});
  const a=parts(was.studio),b=parts(now.studio);
  if(!chrAlike([was.seed,was.terrain,was.boundsMm],[now.seed,now.terrain,now.boundsMm])||
     Object.keys({...a,...b}).some(k=>!chrLooks.has(k)&&!chrAlike(a[k],b[k])))return ()=>true;
  const before=new Map(was.edits.map(s=>[s.id,s])),changed:Stroke[]=[];
  for(const s of now.edits){
    const o=before.get(s.id);
    before.delete(s.id);
    if(o===s||o&&o.op===s.op&&o.radiusMm===s.radiusMm&&o.pointsMm.length===s.pointsMm.length&&
       String(o.pointsMm[0])===String(s.pointsMm[0])&&String(o.pointsMm.at(-1))===String(s.pointsMm.at(-1))&&
       JSON.stringify(o.profile)===JSON.stringify(s.profile))continue;
    changed.push(s);if(o)changed.push(o);
  }
  const boxes=[...changed,...before.values()].map(strokeBox);
  if(!boxes.length)return;
  return (x,z,reach)=>boxes.some(q=>1000*(x+reach)>q[0]&&1000*(x-reach)<q[3]&&1000*(z+reach)>q[2]&&1000*(z-reach)<q[5]);
}
export const chrSameWay=(p:ChrRoute,q:ChrRoute)=>p.points.length===q.points.length&&
  p.points.every((a,i)=>{const b=q.points[i];return Math.abs(a.x-b.x)+Math.abs(a.y-b.y)+Math.abs(a.z-b.z)<.001;});
