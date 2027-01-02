// Render-only heightfields. Both cuts start from the original grid, including
// any seam adjustments. An invalid cut must never take its sibling with it.
import type { ChunkMesh } from "./mc.js";

type Indices=ChunkMesh["indices"];
export type Cut={ next:Indices; error:number };
export const cutStats=()=>({
  attempts:0,retries:0,recovered:0,folds:0,invalid:0,ineffective:0,
  referenceCuts:0,gridFallbacks:0,midTriangles:0,farTriangles:0,workerMs:0,cutBytes:0,
});
export type CutStats=ReturnType<typeof cutStats>;

// Protect steep flanks and sharp ridges even if the absolute simplifier error
// alone would allow an edge collapse. Adjacent samples use the original mesh.
export function lockRidges({indices,normals:n}:ChunkMesh,locks:Uint8Array){
  for(let i=0;i<locks.length;i++)if(n[3*i+1]<.5)locks[i]=1;
  for(let i=0;i<indices.length;i++){
    const a=indices[i],b=indices[i%3===2?i-2:i+1],u=3*a,v=3*b;
    if(n[u]*n[v]+n[u+1]*n[v+1]+n[u+2]*n[v+2]<.85)locks[a]=locks[b]=1;
  }
}

export function checkedCut({indices,positions:p}:ChunkMesh,locks:Uint8Array,span:number,limit:number,
  maxIndices:number,stats:CutStats,reduce:(locks:Uint8Array,limit:number)=>Cut|undefined,retry=true):Cut|undefined {
  let pinned=locks;
  for(let attempt=0;attempt<2;attempt++){
    stats.attempts++;
    let cut:Cut|undefined;
    try { cut=reduce(pinned,limit); }
    catch { stats.invalid++;return; }
    if(!cut || !(cut.error>=0 && cut.error<=limit) || !cut.next.length || cut.next.length%3){
      stats.invalid++;return;
    }
    const ix=cut.next;
    if(ix.length>maxIndices){stats.ineffective++;return;}
    const used=new Uint8Array(locks.length);
    let bad:Uint8Array|undefined,area=0;
    for(let i=0;i<ix.length;i+=3){
      const a=ix[i],b=ix[i+1],c=ix[i+2];
      used[a]=used[b]=used[c]=1;
      const twice=(p[b*3+2]-p[a*3+2])*(p[c*3]-p[a*3])-(p[b*3]-p[a*3])*(p[c*3+2]-p[a*3+2]);
      if(!(twice>0)){
        stats.folds++;
        bad??=new Uint8Array(locks.length);
        bad[a]=bad[b]=bad[c]=1;
      }
      area+=twice;
    }
    if(!bad){
      // Grid coordinates and steps are binary-exact. No missing perimeter,
      // protected interior vertex or lost patch area is acceptable.
      if(area!==2*span*span || pinned.some((v,i)=>v!==0&&!used[i])){stats.invalid++;return;}
      if(attempt)stats.recovered++;
      return cut;
    }
    if(attempt||!retry)return;
    stats.retries++;
    // Read the failed set separately so the ring never grows recursively.
    pinned=locks.slice();
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i],b=indices[i+1],c=indices[i+2];
      if(bad[a]||bad[b]||bad[c])pinned[a]=pinned[b]=pinned[c]=1;
    }
  }
}

// Bounded fallback for the worker's 32x32 grid. A three-colouring assigns
// every source triangle to exactly one vertex. At an unlocked interior
// vertex, its six triangles form a convex hexagon. Retriangulate only this
// hexagon, keeping its perimeter. This cannot fold or change a shared edge.
// The piecewise-linear height difference reaches its extrema at the missing
// centre and the intersections of new chords with old spokes (midpoints).
export function gridCut({indices,positions}:ChunkMesh,locks:Uint8Array,limit:number):Cut|undefined {
  if(locks.length!==33*33 || indices.length!==32*32*6)return;
  const ring=[-1,32,33,1,-32,-33];
  const height=(v:number)=>positions[3*v+1];
  const removed=new Uint8Array(locks.length);
  const out:number[]=[];
  let error=0;
  for(let z=1;z<32;z++)for(let x=1;x<32;x++)if((x-z)%3===0){
    const i=z*33+x;
    if(locks[i])continue;
    let best=Infinity,axis=-1;
    // Fan from one corner. Across the diameter check the missing centre,
    // across each of the other two chords check the bisected spoke.
    for(let j=0;j<6;j++){
      const a=height(i+ring[j]),b=height(i);
      const h=(k:number)=>height(i+ring[(j+k)%6]);
      const delta=Math.max(Math.abs(a+h(3)-2*b),Math.abs(a+h(2)-b-h(1)),Math.abs(a+h(4)-b-h(5)))*.5;
      if(delta<best){best=delta;axis=j;}
    }
    if(best>limit || axis<0)continue;
    removed[i]=1;
    error=Math.max(error,best);
    for(let j=1;j<=4;j++)out.push(i+ring[axis],i+ring[(axis+j)%6],i+ring[(axis+j+1)%6]);
  }
  if(!out.length)return;
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    if(!removed[a]&&!removed[b]&&!removed[c])out.push(a,b,c);
  }
  return {next:new Uint16Array(out),error};
}
