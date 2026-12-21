import * as T from "three";
import { canopy } from "./canopy.js";
import { type Horizon, plantOffset, roomOffset } from "./horizon.js";
import { ViewInstances } from "./visibility.js";
import type { BlossomTiles } from "./blossom-tiles.js";

type Source=Pick<BlossomTiles,"horizon"|"activePages">;

// At most three opaque instanced draws. Share the miniature canopy shapes
// and stereo culling with nearby planting. A skyline is never pickable and
// never casts a shadow or provides an artificial walking surface.
export class HorizonRender {
  private horizon?:Horizon;
  private pages?:Source["activePages"];
  private readonly batches:(ViewInstances|undefined)[]=[];
  readonly stats={bytes:0,trees:0,rooms:0};
  constructor(private group:T.Group){}
  sync(stream?:Source) {
    const data=stream?.horizon;
    if(this.horizon===data && (!data || this.pages===stream?.activePages))return;
    if(this.horizon!==data){
      for(const mesh of this.batches)if(mesh){
        mesh.removeFromParent();
        mesh.dispose();
        mesh.geometry.dispose();
        (mesh.material as T.Material).dispose();
      }
      this.batches.length=0;
      this.horizon=data;
      this.stats.bytes=this.stats.trees=this.stats.rooms=0;
      this.pages=undefined;
      if(!data)return;
      const capacities=[0,0,0];
      for(const [kind] of data.entries)capacities[kind]++;
      capacities.forEach((capacity,kind)=>{
        if(!capacity)return;
        const room=kind===2;
        const g=room?new T.BoxGeometry():canopy(kind===0?"pine":"oak",{},true);
        g.deleteAttribute("forgeFlex");
        const m=new ViewInstances(g,new T.MeshLambertMaterial({vertexColors:!room}),capacity,true,true);
        m.raycast=()=>{};
        m.name="forge-horizon-"+kind;
        m.userData.detail=0;
        m.instanceMatrix.setUsage(T.DynamicDrawUsage);
        this.group.add(m);
        this.batches[kind]=m;
        // Reserve the instance arrays and the power-of-two bounds cache.
        this.stats.bytes+=capacity*76+37*2**Math.ceil(Math.log2(capacity))+g.index!.array.byteLength;
        for(const attr of Object.values(g.attributes))this.stats.bytes+=attr.array.byteLength;
      });
    }
    if(!data||!stream)return;
    this.pages=stream.activePages;
    const live=new Set<number>();
    for(const [pin,rows] of this.pages){
      const layer=pin.region?.layer;
      if(layer && layer!=="vegetation" && layer!=="architecture")continue;
      for(const row of rows)if(Array.isArray(row)){
        const [key,id]=row;
        if(key==="blocks")live.add(roomOffset+id);
        if(key==="plants")live.add(plantOffset+id);
        if(key==="marks")live.add(id);
      }
    }
    const matrix=new T.Matrix4(),color=new T.Color(),size=new T.Vector3();
    this.stats.rooms=this.stats.trees=0;
    for(const m of this.batches)if(m)m.count=0;
    for(const row of data.entries){
      const [kind,id,x,y,z]=row;
      if(live.has(id))continue;
      const m=this.batches[kind]!;
      if(row[0]===2){
        matrix.makeRotationY(-row[8]*Math.PI/180).scale(size.set(row[5]/10,row[6]/10,row[7]/10))
          .setPosition(x/10,(y+row[6]/2)/10,z/10);
        color.setHex(row[9]);
        this.stats.rooms++;
      }else{
        const hash=(Math.imul(x,73856093)^Math.imul(z,19349663))>>>0;
        const scale=row[5]/100;
        matrix.makeRotationY((hash%628)/100).scale(size.set(scale*1.12,scale,scale*1.12))
          .setPosition(x/10,y/10-.1,z/10);
        color.setScalar(.78+.24*(hash%31)/30);
        this.stats.trees++;
      }
      m.setMatrixAt(m.count,matrix);
      m.setColorAt(m.count++,color);
    }
    for(const m of this.batches)if(m){
      m.visible=m.count>0;
      if(!m.visible)continue;
      m.instanceMatrix.needsUpdate=true;
      m.instanceColor!.needsUpdate=true;
    }
  }
}
