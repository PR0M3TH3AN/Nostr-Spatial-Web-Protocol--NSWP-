// Only the main picture's index changes. Keep the complete geometry for
// water queries, a new build's page reuse, mirrors and the next edit.
import * as T from "three";
import type { Recipe } from "./voxel/recipe.js";
import { adjustedStudio, hillRange, strokeBox } from "./voxel/field.js";
import { bedPages, channels, resolveMouths } from "./voxel/basins.js";
import { padsFor } from "./voxel/foundations.js";

// Prove a lower bound over the WHOLE column, never from sampled heights.
// Admit neighbouring terrain vertices too. No inference under a rock roof,
// a free sculpt, a building or a stream bed. Unknown means keep the water.
function* ground(r:Recipe){
  const half=r.boundsMm[3]/1000, n=half/4;
  const low=new Float64Array(n*n).fill(NaN);
  const tile=(v:number)=>Math.max(0,Math.min(n-1,Math.floor((v+half)/8)));
  function reserve(x:number,z:number,u:number,v:number){
    const left=tile(x/1000-4),end=tile(u/1000+4)+1;
    for(let j=tile(z/1000-4);j<=tile(v/1000+4);j++)low.fill(-Infinity,j*n+left,j*n+end);
  }
  for(let i=0;i<r.edits.length;i++){
    if(i%64===63)yield;
    const s=r.edits[i]!;
    if(s.profile?.pitchMm)continue; // part of hillRange
    const b=strokeBox(s);
    reserve(b[0],b[2],b[3],b[5]);
  }
  const studio=adjustedStudio(r);
  for(const b of studio?.blocks??[])if(b.type==="room"){
    const box=padsFor([{...b,blend:b.blend||1}])[0]!.box;
    reserve(box[0]!,box[2]!,box[3]!,box[5]!);
  }
  yield;
  const marks=resolveMouths(channels({...r,studio}),studio?.sea);
  for(const key of bedPages(r,marks)){
    const x=(key%20-10)*32000,z=(Math.floor(key/20)-10)*32000;
    reserve(x,z,x+32000,z+32000);
  }
  return (x:number,z:number,u:number,v:number,highest:number)=>{
    if(highest<=r.boundsMm[1]/1000 || highest>=r.boundsMm[4]/1000)return false;
    for(let j=tile(z);j<=tile(v);j++)for(let i=tile(x);i<=tile(u);i++){
      const k=i+j*n;
      if(Number.isNaN(low[k]))low[k]=hillRange(r,i*8-half-4,j*8-half-4,16)[0]/1000;
      if(!(low[k]!>highest+.5))return false;
    }
    return true;
  };
}

type Patch={x:number;z:number;radius:number;fan:number[];far:boolean};
// Keep every original boundary vertex. Four by four cells become one
// patch with a fan around the original center, including transition edges.
type Surface={compact:T.BufferGeometry;adaptive:boolean;update(eye:T.Vector3,pixels:number):T.BufferGeometry};
export function* surfaceCells(g:T.BufferGeometry,r:Recipe,lift:number):Generator<void,Surface|undefined>{
  const a=g.index!.array,p=g.attributes.position!,channel=g.attributes.channel!;
  const buried=yield* ground(r);
  const next=new Int32Array(p.count).fill(-1),skip=new Uint8Array(a.length/6);
  const attrs=["current","shore","lateral","impact","channel"].map(k=>g.attributes[k]!);
  function calm(i:number){
    for(const attr of attrs)for(let j=0;j<attr.itemSize;j++)if(attr.array[i*attr.itemSize+j])return false;
    return true;
  }
  let removed=0;
  for(let k=0;k<a.length;k+=6){
    if(k%768===0)yield;
    const i=a[k]!,j=a[k+1]!,l=a[k+4]!,m=a[k+5]!;
    const x=p.getX(i),z=p.getZ(i),y=p.getY(i),u=p.getX(m),v=p.getZ(j);
    if(u<=x||v<=z||p.getY(j)!==y||p.getY(l)!==y||p.getY(m)!==y||
        channel.getX(i)||channel.getX(j)||channel.getX(l)||channel.getX(m))continue;
    if(buried(x,z,u,v,y+lift)){
      skip[k/6]=1;removed+=6;
    }else if(calm(i)&&calm(j)&&calm(l)&&calm(m))
      next[i]=k;
  }
  const patches:Patch[]=[],which=new Int32Array(skip.length);
  const grid=new Int32Array(25),cells=new Int32Array(16);
  outer:for(let start=0;start<a.length;start+=6){
    if(start%1536===0)yield;
    const nw=a[start]!;
    if(next[nw]!==start||which[start/6])continue;
    const x=p.getX(nw),z=p.getZ(nw),dx=p.getX(a[start+5]!)-x,dz=p.getZ(a[start+1]!)-z;
    if(dx>4||dz>4)continue;
    grid[0]=nw;
    for(let j=0;j<4;j++)for(let i=0;i<4;i++){
      const q=j*5+i,k=next[grid[q]!]!;
      if(k<0||which[k/6]||a[k]!==grid[q]||j>0&&a[k+5]!==grid[q+1]||i>0&&a[k+1]!==grid[q+5])continue outer;
      if(p.getX(a[k+4]!)!==x+(i+1)*dx||p.getZ(a[k+4]!)!==z+(j+1)*dz)continue outer;
      grid[q+1]=a[k+5]!;grid[q+5]=a[k+1]!;grid[q+6]=a[k+4]!;
      cells[j*4+i]=k/6;
    }
    const rim=[0,5,10,15,20,21,22,23,24,19,14,9,4,3,2,1],fan:number[]=[];
    for(let i=0;i<16;i++)fan.push(grid[12]!,grid[rim[i]!]!,grid[rim[(i+1)%16]!]!);
    patches.push({x:x+2*dx,z:z+2*dz,radius:2*Math.hypot(dx,dz),fan,far:false});
    for(const k of cells)which[k]=patches.length;
    which[start/6]=-patches.length;
  }
  if(!removed&&!patches.length)return;
  const compact=new T.BufferGeometry();
  for(const [key,attr] of Object.entries(g.attributes))compact.setAttribute(key,attr);
  compact.boundingSphere=g.boundingSphere;
  const index=new T.BufferAttribute(a.slice(),1);
  compact.setIndex(index);
  let fresh=true;
  return {compact,adaptive:patches.length>0,update(eye:T.Vector3,pixels:number){
    // Worst difference between two interpolants of [-lift,+lift].
    const limit=Math.max(32,4*lift*pixels)+1;
    let dirty=fresh;
    for(const patch of patches){
      const far=(eye.x-patch.x)**2+(eye.z-patch.z)**2>(limit+patch.radius)**2;
      if(far!==patch.far){dirty=true;patch.far=far;}
    }
    if(dirty){
      let count=0;
      for(let q=0;q<skip.length;q++){
        if(skip[q])continue;
        const id=which[q]!,patch=patches[Math.abs(id)-1];
        if(patch?.far){
          if(id<0){index.array.set(patch.fan,count);count+=patch.fan.length;}
        }else for(let i=q*6;i<q*6+6;i++)index.array[count++]=a[i]!;
      }
      compact.setDrawRange(0,count);
      index.clearUpdateRanges();
      if(count)index.addUpdateRange(0,count);
      index.needsUpdate=true;
      fresh=false;
    }
    return compact;
  }};
}

// A new drawing, even with an unchanged water level, immediately falls back
// to the full sheet. Spread the proof over spare fractions of a millisecond.
export class WaterCells {
  get preparing(){return !!this.work;}
  private source?:T.BufferGeometry;
  private world?:Recipe;
  private lift=-1;
  private work?:ReturnType<typeof surfaceCells>;
  private result?:Surface;
  private readonly point=new T.Vector3();
  private readonly other=new T.Vector3();
  private readonly size=new T.Vector2();
  private shown?:T.Mesh;
  private reset=()=>{
    const g=this.result?.compact;
    if(g){
      // Vertex buffers belong to the original, only the index is ours.
      for(const key in g.attributes)g.deleteAttribute(key);
      g.dispose();
    }
    this.source?.removeEventListener("dispose",this.reset);
    this.source=this.work=this.result=this.world=undefined;
  };
  begin(sheet:T.Mesh,r:Recipe,lift:number,model:T.Object3D,camera:T.Camera,renderer:T.WebGLRenderer){
    const g=sheet.geometry;
    if(!g.index || g.groups.length || r.studio?.motion?.ground===false || !sheet.visible)return;
    if(g!==this.source || this.world!==r || lift!==this.lift){
      this.reset();
      this.world=r;this.source=g;this.lift=lift;
      g.addEventListener("dispose",this.reset);
      this.work=surfaceCells(g,r,lift);
    }
    if(this.work){
      const until=performance.now()+.45;
      do{
        const part=this.work.next();
        if(part.done){this.result=part.value;this.work=undefined;break;}
      }while(performance.now()<until);
    }
    if(!this.result)return;
    if(!this.result.adaptive){
      this.shown=sheet;
      sheet.geometry=this.result.update(this.point,0);
      return;
    }
    const eyes=camera instanceof T.ArrayCamera?camera.cameras:[camera];
    if(!eyes.length)return;
    let pixels=0;
    renderer.getDrawingBufferSize(this.size);
    for(const c of eyes){
      if(!(c instanceof T.PerspectiveCamera))return;
      const e=c.projectionMatrix.elements,v=c.viewport;
      // Include the long diagonal ray and asymmetric projection.
      const scale=Math.max((v?.z??this.size.x)*e[0]!, (v?.w??this.size.y)*e[5]!)/2;
      pixels=Math.max(pixels,scale*(1+((1+Math.abs(e[8]!))/e[0]!)**2+((1+Math.abs(e[9]!))/e[5]!)**2));
    }
    this.point.setFromMatrixPosition(eyes[0]!.matrixWorld);
    for(const e of eyes)if(this.other.setFromMatrixPosition(e.matrixWorld).distanceToSquared(this.point)>1)return;
    model.worldToLocal(this.point);
    this.shown=sheet;
    sheet.geometry=this.result.update(this.point,pixels);
  }
  end(){
    if(this.shown&&this.source)this.shown.geometry=this.source;
    this.shown=undefined;
  }
}
