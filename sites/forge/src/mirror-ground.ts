import * as T from "three";

// The source tiles already use metres in drawing space. Keep only the
// two attributes the mirror reads. Tiles are immutable and replaced on
// edit. A turn of the head never rebuilds the packet.
export class MirrorGround {
  private tiles:T.BufferGeometry[]=[];
  private packet?:T.Mesh;
  dispose(){
    this.packet?.geometry.dispose();
    this.packet=undefined;
    this.tiles=[];
  }
  collect(ground:Iterable<T.Mesh>,center:T.Vector3,level:number){
    const tiles:T.BufferGeometry[]=[],others:T.Mesh[]=[];
    let vertices=0,indices=0;
    for(const m of ground){
      const g=m.geometry,box=g.boundingBox;
      if(!m.visible||!g.drawRange.count||box&&(box.max.y<level||box.distanceToPoint(center)>48))continue;
      const count=g.userData.fullCount;
      // Leave custom meshes and unusually large tiles as individual
      // draws. Never substitute the distant outline at the waterline.
      if(!g.index||!count||vertices+g.attributes.position.count>160000||indices+count>960000){
        others.push(m);continue;
      }
      vertices+=g.attributes.position.count;
      indices+=count;
      tiles.push(g);
    }
    if(tiles.length!==this.tiles.length||tiles.some((g,i)=>g!==this.tiles[i])){
      this.dispose();
      if(tiles.length){
        const pos=new Float32Array(3*vertices),normal=new Float32Array(3*vertices);
        const index=vertices>65535?new Uint32Array(indices):new Uint16Array(indices);
        let base=0,at=0;
        for(const g of tiles){
          pos.set(g.attributes.position.array,base*3);
          normal.set(g.attributes.normal.array,base*3);
          const src=g.index!.array,count=g.userData.fullCount;
          for(let j=0;j<count;j++)index[at++]=base+src[j];
          base+=g.attributes.position.count;
        }
        const g=new T.BufferGeometry();
        g.setAttribute("position",new T.BufferAttribute(pos,3));
        g.setAttribute("normal",new T.BufferAttribute(normal,3));
        g.setIndex(new T.BufferAttribute(index,1));
        this.packet=new T.Mesh(g);
        this.tiles=tiles;
      }
    }
    if(this.packet)others.push(this.packet);
    return others;
  }
}
