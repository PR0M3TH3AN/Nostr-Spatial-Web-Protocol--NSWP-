// The worker emits complete branch and leaf grids in first-use vertex order.
// Keep whole connected patches. Sampling triangles individually punches
// holes in the bark and leaves open wedges in folded blades.
export type Shape={position:Float32Array;normal:Float32Array;uv:Float32Array;color:Float32Array;index:Uint16Array};
/** `wood`: so many of its indices are bark, and the rest leaves. */
export type MeshData=Shape & {flex:Float32Array;wood:number};
type Patch={start:number;end:number;cost:number;area:number};
export function middlePlant(shape:Shape,flex:Float32Array,woodEnd:number,low:boolean):MeshData|undefined {
  const {position:p,index:ix}=shape;
  // Already tiny designs can keep their original shape further out.
  const target=low?480:1750;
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
  return {position:new Float32Array(position),normal:new Float32Array(normal),uv:new Float32Array(uv),
    color:new Float32Array(color),flex:new Float32Array(bend),index:new Uint16Array(index),wood:bark};
}
