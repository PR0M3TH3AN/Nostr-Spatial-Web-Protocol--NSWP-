import * as T from "three";

type Cut={start:number;count:number};
type Pack={pos:Float32Array;normal:Float32Array;index:Uint32Array};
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

// The source tiles already use metres in drawing space. Keep only the
// two attributes the mirror reads. Tiles are immutable and replaced on
// edit. A turn of the head never rebuilds the packet.
export class MirrorGround {
  private packet?:T.Mesh;
  private key:unknown[]=[];
  // Only the vertices of a cut, once per tile. A walk rebuilds the packet from these.
  private packs=new WeakMap<T.BufferGeometry,Map<number,Pack>>();
  private near=new WeakSet<T.BufferGeometry>();
  dispose(){
    this.packet?.geometry.dispose();
    this.packet=undefined;
    this.key=[];
  }
  private pack(g:T.BufferGeometry,{start,count}:Cut){
    let cuts=this.packs.get(g);
    if(!cuts)this.packs.set(g,cuts=new Map());
    let pack=cuts.get(start);
    if(pack)return pack;
    const from=g.attributes.position.array,up=g.attributes.normal.array,source=g.index!.array;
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
    cuts.set(start,pack={pos,normal,index});
    return pack;
  }
  collect(ground:Iterable<T.Mesh>,center:T.Vector3,level:number){
    const tiles:{g:T.BufferGeometry;cut:Cut}[]=[],others:T.Mesh[]=[],key:unknown[]=[];
    let vertices=0,indices=0;
    for(const m of ground){
      const g=m.geometry,box=g.boundingBox;
      if(!m.visible||!g.drawRange.count||box&&box.max.y<level)continue;
      // Leave custom meshes and unusually large tiles as individual
      // draws. Never substitute the distant outline at the waterline.
      if(!g.index||!g.userData.fullCount){others.push(m);continue;}
      // A tile on the edge of the ring keeps its cut over a few steps.
      const distance=box?box.distanceToPoint(center):0,close=distance<=nearM+(this.near.has(g)?8:0);
      if(close)this.near.add(g);else this.near.delete(g);
      const cut=mirrorCut(g,close?0:distance);
      const size=Math.min(g.attributes.position.count,cut.count);
      if(vertices+size>160000||indices+cut.count>960000){others.push(m);continue;}
      vertices+=size;indices+=cut.count;
      tiles.push({g,cut});
      key.push(g,cut.start);
    }
    if(key.length!==this.key.length||key.some((k,i)=>k!==this.key[i])){
      this.dispose();
      if(tiles.length){
        const packs=tiles.map(({g,cut})=>this.pack(g,cut));
        vertices=packs.reduce((n,p)=>n+p.pos.length/3,0);
        const pos=new Float32Array(3*vertices),normal=new Float32Array(3*vertices);
        const index=vertices>65535?new Uint32Array(indices):new Uint16Array(indices);
        let base=0,at=0;
        for(const p of packs){
          pos.set(p.pos,base*3);
          normal.set(p.normal,base*3);
          for(const v of p.index)index[at++]=base+v;
          base+=p.pos.length/3;
        }
        const g=new T.BufferGeometry();
        g.setAttribute("position",new T.BufferAttribute(pos,3));
        g.setAttribute("normal",new T.BufferAttribute(normal,3));
        g.setIndex(new T.BufferAttribute(index,1));
        this.packet=new T.Mesh(g);
        this.key=key;
      }
    }
    if(this.packet)others.push(this.packet);
    return others;
  }
}
