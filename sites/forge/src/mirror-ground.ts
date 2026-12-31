import * as T from "three";
import {woodAt,type WoodMap} from "./wood-shade.js";

type Cut={start:number;count:number};
/** `wear`: how bare and how hollow the ground is at each corner, as the ground itself has it. */
type Pack={pos:ArrayLike<number>;normal:ArrayLike<number>;wear:Uint8Array;index:ArrayLike<number>};
type Tile={g:T.BufferGeometry;cut:Cut};
/** What shades the ground: the wood around a place, and the crowns right above it (shade.ts). */
export type GroundShade={wood:{map?:WoodMap};crowns:number;crownAt(x:number,z:number):number};
type Group={tiles:Tile[];mesh?:T.Mesh;wood?:WoodMap;crowns?:number};
/** Up to here every triangle of the ground is drawn: the waterline and the bank above it. */
const nearM=48;

// The ground is drawn as far as the woods that stand on it: without the hill
// behind the shore its trees hang in the open sky. Beyond the near ring one of
// the tile's own coarser cuts does, where its error stays under three
// thousandths of the distance, a texel or two of the smaller picture.
export function mirrorCut(g:T.BufferGeometry,distance:number):Cut{
  const {fullCount:full,horizon,errors}=g.userData,all=g.index!.count;
  if(distance>nearM&&full!==all){
    if(horizon&&distance>330*(errors?.[1]??.3))return {start:horizon,count:all-horizon};
    if(horizon!==full&&distance>330*(errors?.[0]??.15))return {start:full,count:(horizon??all)-full};
  }
  return {start:0,count:full};
}

const alike=(a:Tile[],b:Tile[])=>a.length===b.length&&a.every((t,i)=>t.g===b[i].g&&t.cut.start===b[i].cut.start);

// The source tiles already use metres in drawing space. Keep only what
// the mirror reads, in one mesh for each 32 metres of the
// shore and each 256 behind it, so that what the water can't show is left
// out. Tiles are immutable and replaced on edit. A turn of the head never
// rebuilds one, a step at most one in each picture.
export class MirrorGround {
  private groups=new Map<string,Group>();
  // Only the vertices of a cut, once per tile. A walk rebuilds the groups from these.
  private packs=new WeakMap<T.BufferGeometry,Map<number,Pack>>();
  private near=new WeakSet<T.BufferGeometry>();
  private here=new Set<T.BufferGeometry>();
  private settled?:T.BufferGeometry[];
  private center=new T.Vector3();
  dispose(){
    this.settled=undefined;
    for(const {mesh} of this.groups.values())mesh?.geometry.dispose();
    this.groups.clear();
  }
  private pack(g:T.BufferGeometry,{start,count}:Cut):Pack{
    const from=g.attributes.position.array,up=g.attributes.normal.array,source=g.index!.array;
    let cuts=this.packs.get(g);
    if(!cuts)this.packs.set(g,cuts=new Map());
    let pack=cuts.get(start);
    if(pack)return pack;
    const bare=g.getAttribute("exposureMask"),layers=g.getAttribute("landLayers");
    const worn=(count:number,of=(i:number)=>i)=>{
      const wear=new Uint8Array(2*count);
      for(let i=0;i<count;i++){
        const v=of(i);
        if(bare)wear[2*i]=Math.round(255*bare.getX(v));
        if(layers)wear[2*i+1]=Math.round(255*layers.getZ(v));
      }
      return wear;
    };
    if(!start){
      cuts.set(start,pack={pos:from,normal:up,wear:worn(from.length/3),index:source.subarray(0,count) as ArrayLike<number>});
      return pack;
    }
    const at=new Int32Array(g.attributes.position.count).fill(-1),used:number[]=[];
    const index=new Uint32Array(count);
    for(let i=0;i<count;i++){
      const v=source[start+i];
      if(at[v]<0){at[v]=used.length;used.push(v);}
      index[i]=at[v];
    }
    const pos=new Float32Array(3*used.length),normal=new Float32Array(3*used.length);
    for(const [i,v] of used.entries())for(let k=0;k<3;k++){
      pos[3*i+k]=from[3*v+k];
      normal[3*i+k]=up[3*v+k];
    }
    cuts.set(start,pack={pos,normal,wear:worn(used.length,i=>used[i]),index});
    return pack;
  }
  private merge(tiles:Tile[],shade?:GroundShade){
    const packs=tiles.map(({g,cut})=>this.pack(g,cut));
    let vertices=0,indices=0;
    for(const p of packs){vertices+=p.pos.length/3;indices+=p.index.length;}
    const pos=new Float32Array(3*vertices),normal=new Float32Array(3*vertices),wear=new Uint8Array(4*vertices);
    const index=vertices>65535?new Uint32Array(indices):new Uint16Array(indices);
    let base=0,at=0;
    const here={open:1,height:0};
    for(const p of packs){
      pos.set(p.pos,base*3);
      normal.set(p.normal,base*3);
      for(let i=0;i<p.pos.length/3;i++){
        // The shade of a wood on its floor, bare earth, hollows, and the crowns above.
        if(shade){
          const x=p.pos[3*i],z=p.pos[3*i+2];
          if(shade.wood.map)wear[4*(base+i)]=Math.round(255*(1-woodAt(shade.wood.map,x,z,here).open));
          wear[4*(base+i)+3]=Math.round(255*shade.crownAt(x,z));
        }
        wear[4*(base+i)+1]=p.wear[2*i];
        wear[4*(base+i)+2]=p.wear[2*i+1];
      }
      for(let i=0;i<p.index.length;i++)index[at++]=base+p.index[i];
      base+=p.pos.length/3;
    }
    const g=new T.BufferGeometry(),box=new T.Box3();
    g.setAttribute("position",new T.BufferAttribute(pos,3));
    g.setAttribute("normal",new T.BufferAttribute(normal,3));
    g.setAttribute("wear",new T.BufferAttribute(wear,4,true));
    g.setIndex(new T.BufferAttribute(index,1));
    for(const t of tiles)box.union(t.g.boundingBox!);
    g.boundingSphere=box.getBoundingSphere(new T.Sphere());
    return new T.Mesh(g);
  }
  // These are private merged meshes. Trim whole tiles at either end of
  // the original index order without uploading anything or changing LOD.
  trim(keep?:(box:T.Box3)=>boolean){
    for(const {mesh,tiles} of this.groups.values()){
      if(!mesh)continue;
      const g=mesh.geometry;
      if(!keep){g.setDrawRange(0,Infinity);continue;}
      let first=0,last=tiles.length,start=0,end=g.index!.count;
      while(first<last&&!keep(tiles[first].g.boundingBox!))start+=tiles[first++].cut.count;
      while(first<last&&!keep(tiles[last-1].g.boundingBox!))end-=tiles[--last].cut.count;
      g.setDrawRange(start,end-start);
    }
  }
  collect(ground:Iterable<T.Mesh>,center:T.Vector3,level:number,shade?:GroundShade){
    const active:T.BufferGeometry[]=[],out:T.Mesh[]=[];
    for(const m of ground){
      const g=m.geometry,box=g.boundingBox;
      this.here.add(g);
      if(!m.visible||!g.drawRange.count||box&&box.max.y<level)continue;
      // Leave custom meshes and unusually large tiles as individual
      // draws. Never substitute the distant outline at the waterline.
      if(!g.index||!box||!g.userData.fullCount||g.attributes.position.count>65535){out.push(m);continue;}
      active.push(g);
    }
    // Geometry is immutable. Recheck visibility, water level and overrides
    // above, but don't rebuild the same rings when the viewer turns.
    const last=this.settled;
    if(last && this.center.equals(center) && last.length===active.length && active.every((g,i)=>g===last[i])){
      let current=true;
      for(const group of this.groups.values()){
        if(group.wood!==shade?.wood.map || group.crowns!==shade?.crowns){current=false;break;}
      }
      if(current){
        this.here.clear();
        for(const {mesh} of this.groups.values())if(mesh)out.push(mesh);
        return out;
      }
    }
    this.settled=undefined;
    const wanted=new Map<string,Tile[]>();
    for(const g of active){
      const box=g.boundingBox!;
      // A tile on the edge of the ring keeps its cut over a few steps.
      const distance=box.distanceToPoint(center),close=distance<=nearM+(this.near.has(g)?8:0);
      if(close)this.near.add(g);else this.near.delete(g);
      const cell=close?32:256,key=cell+" "+Math.floor((box.min.x+box.max.x)/2/cell)+" "+Math.floor((box.min.z+box.max.z)/2/cell);
      const tiles=wanted.get(key),tile={g,cut:mirrorCut(g,close?0:distance)};
      if(tiles)tiles.push(tile);else wanted.set(key,[tile]);
    }
    // All at once for a place just come to, then one in each picture, the
    // ones that gain ground first: a tile between two of them is in both
    // for a moment, never in neither. Tiles are replaced on edit, so where
    // not one is left of those it holds, another world stands here now:
    // none of its hills may stay in this one's water.
    let first=true;
    for(const {tiles} of this.groups.values())if(tiles.some(t=>this.here.has(t.g))){first=false;break;}
    this.here.clear();
    if(first)this.dispose();
    let next:string|undefined,gain=-Infinity;
    const renew=(key:string)=>{
      const tiles=wanted.get(key);
      this.groups.get(key)?.mesh?.geometry.dispose();
      if(tiles)this.groups.set(key,{tiles,mesh:this.merge(tiles,shade),wood:shade?.wood.map,crowns:shade?.crowns});else this.groups.delete(key);
    };
    for(const key of new Set([...wanted.keys(),...this.groups.keys()])){
      const group=this.groups.get(key),now=group?.tiles??[],to=wanted.get(key)??[];
      if(alike(now,to)&&(!group||group.wood===shade?.wood.map&&group.crowns===shade?.crowns))continue;
      if(first){renew(key);continue;}
      const has=new Set(now.map(t=>t.g)),more=to.reduce((n,t)=>n+Number(!has.has(t.g)),0);
      if(more>gain){gain=more;next=key;}
    }
    if(next!==undefined)renew(next);
    else {
      // A partial renewal can leave other groups queued for the next call.
      this.settled=active;
      this.center.copy(center);
    }
    for(const {mesh} of this.groups.values())if(mesh)out.push(mesh);
    return out;
  }
}
