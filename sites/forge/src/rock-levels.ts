import type { Box3,Vector3 } from "three";

export type Level = {
  box: Box3;
  stone: {scale:number};
  start:number; end:number;
  coarse:Uint16Array;
  middle?:Uint16Array;
  tier?:number;
  distance?:number;
};

/** Closest faces first. Distances are in radii, including while moving
 * the table. Keep detail inside a hysteresis band. Never touch hit data. */
export function levels(pieces:Level[],eye:Vector3,room:number,order:Level[]) {
  order.length=0;
  let remaining=room*3;
  for(const p of pieces){
    const d=p.box.distanceToPoint(eye)*1000/p.stone.scale;
    p.distance=d;
    remaining-=p.coarse.length;
    if(d<(p.tier===2?22:27))order.push(p);
  }
  order.sort((a,b)=>a.distance!-b.distance!);
  // Keep the middle outline on every stone in reach before spending the
  // rest on close fractures. This keeps a dense formation in one draw.
  let changed=false;
  for(const p of order){
    const cost=p.middle!.length-p.coarse.length;
    if(cost<=remaining)remaining-=cost;
    else p.distance=Infinity;
  }
  for(const p of order){
    if(p.distance===Infinity)continue;
    const extra=p.end-p.start-p.middle!.length;
    const near=p.distance!<(p.tier===0?9:7)&&extra<=remaining;
    if(near)remaining-=extra;
    const tier=near?0:1;
    if(p.tier!==tier){p.tier=tier;changed=true;}
  }
  for(const p of pieces)if(p.distance!>=(p.tier===2?22:27)&&p.tier!==2){p.tier=2;changed=true;}
  return changed;
}

/** Only a changed pose needs fresh contact points and face normals.
 * Resolve its normals from the full faces even when a simpler set of
 * indices currently draws it. Nothing else in the group is re-uploaded. */
export function moveVertices(g:import("three").BufferGeometry,base:number,xyz:Float32Array,ix:number[]){
  const pos=g.getAttribute("position") as import("three").BufferAttribute;
  const norm=g.getAttribute("normal") as import("three").BufferAttribute;
  const dst=3*base,n=norm.array;
  pos.array.set(xyz,dst);
  n.fill(0,dst,dst+xyz.length);
  for(let j=0;j<ix.length;j+=3){
    const a=3*ix[j],b=3*ix[j+1],c=3*ix[j+2];
    const x=xyz[b]-xyz[a],y=xyz[b+1]-xyz[a+1],z=xyz[b+2]-xyz[a+2];
    const u=xyz[c]-xyz[a],v=xyz[c+1]-xyz[a+1],w=xyz[c+2]-xyz[a+2];
    const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
    for(let i=j;i<j+3;i++){
      const k=dst+3*ix[i];
      n[k]+=nx;n[k+1]+=ny;n[k+2]+=nz;
    }
  }
  for(let k=dst;k<dst+xyz.length;k+=3){
    const by=1/(Math.sqrt(n[k]*n[k]+n[k+1]*n[k+1]+n[k+2]*n[k+2])||1);
    n[k]*=by;n[k+1]*=by;n[k+2]*=by;
  }
  for(const a of [pos,norm]){
    // Coalesce multiple controller events before the next draw.
    const last=a.updateRanges.at(-1);
    if(last?.start!==dst||last.count!==xyz.length)a.addUpdateRange(dst,xyz.length);
    a.needsUpdate=true;
  }
}
