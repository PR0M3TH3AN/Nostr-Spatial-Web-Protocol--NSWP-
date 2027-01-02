import { footOf,joinLeaves,joinWood,simplerTube,toWood,treeAxes,tubesOf } from "./tree-wood.js";
import { leafQuads } from "./leaf-size.js";
// The worker emits complete branch and leaf grids in first-use vertex order.
// Keep whole connected patches. Sampling triangles individually punches
// holes in the bark and leaves open wedges in folded blades.
import { fitOutline } from "./outline.js";
export type Shape={position:Float32Array;normal:Float32Array;uv:Float32Array;color:Float32Array;index:Uint16Array};
/** `wood`: so many of its indices are bark, and the rest leaves. */
export type MeshData=Shape & {flex:Float32Array;wood:number};
type Patch={start:number;end:number;cost:number;area:number};
export function middleTarget(low:boolean,trial=0){
  return low ? (trial===1?360:trial===2?260:480) : (trial===1?1300:trial===2?950:1750);
}
export function middlePlant(shape:Shape,flex:Float32Array,woodEnd:number,low:boolean,trial=0):MeshData|undefined {
  const {position:p,index:ix}=shape;
  // Already tiny designs can keep their original shape further out.
  const target=middleTarget(low,trial);
  if(ix.length<=target*3)return;
  function patches(begin:number,end:number){
    const list:Patch[]=[];
    let start=begin,highest=-1,area=0;
    for(let t=begin;t<=end;t+=3){
      const i=ix[t],j=ix[t+1],k=ix[t+2];
      if(t===end || (i>highest&&j>highest&&k>highest)){
        if(t>start)list.push({start,end:t,cost:(t-start)/3,area});
        start=t;area=0;
        if(t===end)break;
      }
      highest=Math.max(highest,i,j,k);
      const a=i*3,b=j*3,c=k*3;
      const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
      const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
      area+=Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u);
    }
    return list;
  }
  const wood=patches(0,woodEnd),leaves=patches(woodEnd,ix.length);
  const position:number[]=[],normal:number[]=[],color:number[]=[],uv:number[]=[],bend:number[]=[],index:number[]=[];
  const remap=new Int32Array(p.length/3).fill(-1);
  function append({start,end}:Patch,scale=1){
    let x=0,y=0,z=0;
    if(scale!==1){
      for(let i=start;i<end;i++){const a=ix[i]*3;x+=p[a];y+=p[a+1];z+=p[a+2];}
      x/=end-start;y/=end-start;z/=end-start;
    }
    for(let i=start;i<end;i++){
      const id=ix[i],a=id*3,b=id*2;
      if(remap[id]<0){
        remap[id]=position.length/3;
        position.push(x+(p[a]-x)*scale,y+(p[a+1]-y)*scale,z+(p[a+2]-z)*scale);
        normal.push(shape.normal[a],shape.normal[a+1],shape.normal[a+2]);
        color.push(shape.color[a],shape.color[a+1],shape.color[a+2]);
        uv.push(shape.uv[b],shape.uv[b+1]);bend.push(flex[b],flex[b+1]);
      }
      index.push(remap[id]);
    }
  }
  // The trunk comes first. Prefer large supporting branches over twigs.
  if(wood.length){
    const trunk=wood.shift()!;
    if(trunk.cost>target*.7)return;
    append(trunk);
    const allowance=leaves.length?Math.max(target*.43,trunk.cost+target*.09):target;
    wood.sort((a,b)=>b.area-a.area);
    for(const patch of wood)if(index.length/3+patch.cost<=allowance)append(patch);
  }
  const bark=index.length;
  // Spread the retained sprays over the entire crown, thickening small
  // sprays to compensate for the lost projected area. Keep large fronds.
  if(leaves.length){
    const available=target-index.length/3,total=(ix.length-woodEnd)/3;
    const keep=Math.min(1,available/total),scale=Math.min(1.55,keep**-.36);
    let used=0,seen=0;
    for(const patch of leaves){
      seen+=patch.cost;
      if(used+patch.cost>available || used>=seen*keep)continue;
      append(patch,patch.cost<=8?scale:1);
      used+=patch.cost;
    }
    if(!used)return;
  }
  if(!index.length)return;
  fitOutline(position,p);
  return {position:new Float32Array(position),normal:new Float32Array(normal),uv:new Float32Array(uv),
    color:new Float32Array(color),flex:new Float32Array(bend),index:new Uint16Array(index),wood:bark};
}
/**
 * A tree with twigs as pictures. Its wood keeps every limb, hanging root and branch it can, each with fewer sides, because a twig without a branch
 * hovers and a missing root is seen to go. The trunk pays for it. A twig nothing reaches is left out.
 */
export function middleTree(shape:Shape,flex:Float32Array,woodEnd:number,crossed=false,trial=0):MeshData|undefined {
  const {position:p,index:ix}=shape,target=middleTarget(false,trial);
  if(ix.length<=target*3)return;
  const tubes=tubesOf(ix,woodEnd).filter(t=>t.rings.length>1);
  if(!tubes.length)return;
  let top=0;
  for(let i=1;i<p.length;i+=3)top=Math.max(top,p[i]);
  const size=treeAxes(p,tubes).map(({at,radius})=>{
    const a=at[0],b=at.at(-1)!,run=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    return {area:run*(radius[0]+radius.at(-1)!),steep:Math.abs(b[1]-a[1])>run*.8};
  });
  const allowance=target*.5,order=size.map((_,i)=>i).slice(1).sort((a,b)=>size[b].area-size[a].area),kept=new Map<number,number[]>([[0,simplerTube(p,tubes[0],6,8,1.7)]]);
  let wood=kept.get(0)!.length/3;
  const thick=wood+(allowance-wood)*.6;
  for(const i of order){
    const part=simplerTube(p,tubes[i],...(wood<thick?[2,3]:[1,size[i].steep?3:1]) as [number,number]);
    if(wood+part.length/3>allowance)continue;
    kept.set(i,part);wood+=part.length/3;
  }
  const position:number[]=[],normal:number[]=[],color:number[]=[],uv:number[]=[],bend:number[]=[],index:number[]=[];
  function append(corners:number[],about?:number[],scale=1){
    const seen=new Map<number,number>();
    for(const id of corners){
      let at=seen.get(id);
      if(at===undefined){
        at=position.length/3;seen.set(id,at);
        for(let k=0;k<3;k++){const v=p[id*3+k];position.push(about?about[k]+(v-about[k])*scale:v);normal.push(shape.normal[id*3+k]);color.push(shape.color[id*3+k]);}
        uv.push(shape.uv[id*2],shape.uv[id*2+1]);bend.push(flex[id*2],flex[id*2+1]);
      }
      index.push(at);
    }
    return [...seen.values()];
  }
  // In growing order, so that each finds what carries it. A ring of a simpler piece is still a ring.
  for(const i of [...kept.keys()].sort((a,b)=>a-b))append(kept.get(i)!);
  const bark=index.length,axes=joinWood(position,tubesOf(index,bark));
  const quads:Face[]=[],triangles=new Map<number,number[]>();
  for(let t=woodEnd;t<ix.length;t+=3)for(let k=0;k<3;k++){const list=triangles.get(ix[t+k])??[];list.push(t);triangles.set(ix[t+k],list);}
  leafQuads(shape,woodEnd,corners=>{
    const own=[...new Set([...corners].flatMap(i=>triangles.get(i)!))].sort((a,b)=>a-b);
    quads.push({corners:own.flatMap(t=>[ix[t],ix[t+1],ix[t+2]]),foot:footOf(p,shape.uv,corners)});
  });
  // The generator writes two faces per oak shoot, in succession. Sampling
  // faces separately leaves a straight opaque line when seen along one.
  // Check the shared foot too: an earlier triangle limit may split a pair.
  const shoots=crossed?pairedShoots(quads,top):quads;
  const reached=shoots.map(q=>({...q,...toWood(q.foot,axes)})).filter(q=>q.gap<top*.09);
  const available=target-bark/3,total=reached.reduce((n,q)=>n+q.corners.length/3,0);
  if(!total)return;
  const keep=Math.min(1,available/total),scale=Math.min(1.35,keep**-.36);
  const pairs:number[][]=[];
  let used=0,seen=0;
  for(const {corners,foot,gap,step} of reached){
    const cost=corners.length/3;
    seen+=cost;
    if(used+cost>available||used>=seen*keep)continue;
    used+=cost;
    const own=append(corners,foot,scale);
    if(crossed&&own.length===8){
      pairs.push(own);
      // Fewer overlapping shoots shade each other less. Lift the baked
      // shade by up to 3.5% in linear light, keeping the sun-facing normals.
      for(const i of own)for(let k=0;k<3;k++)color[i*3+k]*=1+.1*(scale-1);
    }
    if(gap>0)for(const i of own)for(let k=0;k<3;k++)position[i*3+k]+=step[k];
  }
  // As wide and as tall as the whole one, so that one blends into the other inside one outline. Then back on what carries it.
  fitOutline(position,p);
  if(pairs.length)crossShoots(position,uv,pairs,Math.min(1.7,keep**-.56));
  const pieces:Set<number>[]=[];
  leafQuads({position,uv:new Float32Array(uv),index},bark,corners=>pieces.push(corners));
  joinLeaves(position,uv,pieces,joinWood(position,tubesOf(index,bark)));
  return {position:new Float32Array(position),normal:new Float32Array(normal),uv:new Float32Array(uv),color:new Float32Array(color),
    flex:new Float32Array(bend),index:new Uint16Array(index),wood:bark};
}

type Face={corners:number[];foot:number[]};
function pairedShoots(faces:Face[],height:number){
  const pairs:Face[]=[];
  for(let i=1;i<faces.length;i++){
    const a=faces[i-1],b=faces[i];
    if(a.corners.length!==6||b.corners.length!==6||a.foot.some((v,k)=>Math.abs(v-b.foot[k])>height*.0001))continue;
    pairs.push({foot:a.foot,corners:a.corners.concat(b.corners)});
    i++;
  }
  return pairs.length?pairs:faces;
}

// The two pictures bend differently. Run both down one spine, or the
// projecting tip of either still makes a needle. Replace the area lost
// where they overlap across the shoot, without lengthening the stem.
// trueLeaves measures the finished faces so individual leaves keep their size.
function crossShoots(p:number[],uv:number[],pairs:number[][],width:number){
  const low=[0,0,0],high=[0,0,0];
  for(let i=0;i<p.length;i++){
    const k=i%3;
    low[k]=Math.min(low[k],p[i]);high[k]=Math.max(high[k],p[i]);
  }
  const byRow=(a:number,b:number)=>uv[b*2+1]-uv[a*2+1];
  for(const pair of pairs){
    const a=pair.slice(0,4).sort(byRow),b=pair.slice(4).sort(byRow);
    for(const row of [0,2])for(let k=0;k<3;k++){
      const i=a[row]*3+k,j=a[row+1]*3+k,u=b[row]*3+k,v=b[row+1]*3+k;
      const centre=(p[i]+p[j]+p[u]+p[v])*.25;
      const room=Math.min(centre-low[k],high[k]-centre);
      const x=Math.max(-room,Math.min(room,(p[i]-p[j])*.5*width));
      const y=Math.max(-room,Math.min(room,(p[u]-p[v])*.5*width));
      p[i]=centre+x;p[j]=centre-x;p[u]=centre+y;p[v]=centre-y;
    }
  }
}
