import * as T from "three";
import { chrFlat } from "../../../packages/sdk/src/characters/index.js";
import { ChrCast } from "./character-cast.js";
import { ChrActor, chrStep } from "./character-course.js";
import { chrExample } from "./character-examples.js";
import { chair, table, stove, locker, bookshelf, radio, lamp, crate } from "./furniture-models.js";
import { assetId } from "./studio-assets.js";
import { PlacedModels } from "./studio-instances.js";
import { farIds, type FarBody } from "./far-sheet.js";

const stock = [chair,table,stove,locker,bookshelf,radio,lamp,crate];
const ground = () => 0;
function setting(make:typeof chair,i:number) {
  const model=make();
  const poses=Array.from({length:4},(_,j)=>({
    x:(i-3.5)*2250+(j%2)*900, y:0, z:-2300-j*4400,
    yaw:((i+2*j)*23)%360, scale:100,
  }));
  return {model,hash:assetId(model),poses};
}

// Exercise the real placement and walk paths with the same geometry on
// either side of the comparison. No separate square-only picture code.
export class FarSquare {
  private started=performance.now();
  private placementMs:number;
  readonly group=new T.Group();
  private eye=new T.Vector3();
  private models=new PlacedModels(this.group);
  private assets=stock.map(setting);
  private cast;
  private elapsed=0;
  private time=0;
  private edited=false;
  private longest=0;
  private slowestAt=0;
  private longestModels=0;
  private upload={ms:0,work:"",layers:0};
  private slowestStep={ms:0,work:"",ticks:0,distance:0,props:0,selection:0,movement:0,drawing:0};
  private cost={selection:0,movement:0,drawing:0};
  private opening?:Generator<void>;
  private opened=false;
  constructor(bodies:Pick<FarBody,"figure">[]) {
    const drafts=bodies.map((b,i)=>{
      const id=farIds[i];
      return chrExample(id==="wolf"?"dog":id==="mara"||id==="tobin"?"villager":id,b.figure);
    });
    const actors=Array.from({length:28},(_,i)=>{
      const a=new ChrActor(drafts[i%9]);
      a.ground=chrFlat;
      return a;
    });
    this.models.setPictures(true);
    this.models.apply(this.assets,ground);
    this.cast=new ChrCast(actors.length,actors,true);
    this.group.add(this.cast.batch.group);
    this.placementMs=performance.now()-this.started;
  }
  change() {
    this.edited=!this.edited;
    const next=setting(chair,0);
    if (this.edited) {
      for (const p of next.model.parts) if (p.finish==="Oak") p.finish="Porcelain";
      next.hash=assetId(next.model);
    }
    this.assets[0]=next;
    this.models.apply(this.assets,ground);
  }
  private position() {
    for (let i=0;i<this.cast.actors.length;i++) {
      const a=this.cast.actors[i], row=Math.floor(i/7), sign=(row%2)*2-1;
      a.root.x=sign*((1.35+(i%7)*2.7+this.time*a.speed)%18.9-9.45);
      a.root.z=-row*4.4;
      a.root.yaw=sign*Math.PI/2;
    }
  }
  private record(before:number,distance:number,ticks:number,props:number,work?:string) {
    const ms=performance.now()-before;
    this.longestModels=Math.max(this.longestModels,props);
    if(ms<=this.longest) return;
    const {selection,movement,drawing}=this.cost;
    const peak=Math.max(props,selection,movement,drawing);
    work??=peak===props?"furniture":peak===selection?"select and sort":peak===movement?"walk and place":"skin and draw";
    this.longest=ms;
    this.slowestAt=distance;
    this.slowestStep={ms,work,ticks,distance,props,selection,movement,drawing};
  }
  // Keep the previous view until the first full set of poses is ready.
  // Each call is a separate animation frame, included in the same budget.
  prepare(eye:T.Vector3,distance:number) {
    if(this.opened) return true;
    const before=performance.now();
    if(!this.opening) {
      this.position();
      this.eye.copy(eye);
      this.eye.z+=distance;
      this.opening=this.cast.prepare(this.eye);
      this.models.viewer(this.eye);
      this.record(before,distance,0,performance.now()-before,"first furniture");
    } else {
      do {
        if(this.opening.next().done) {
          this.opened=true;
          this.opening=undefined;
          break;
        }
      } while(performance.now()-before<1.5);
      this.record(before,distance,0,0,"first walking poses");
    }
    return false;
  }
  update(eye:T.Vector3,distance:number,dt:number,enabled:boolean) {
    const before=performance.now();
    this.group.position.z=-distance;
    this.eye.copy(eye).sub(this.group.position);
    this.models.pictures!.enabled=this.cast.pictures!.enabled=enabled;
    this.models.viewer(this.eye);
    const props=performance.now()-before;
    this.cost.selection=this.cost.drawing=this.cost.movement=0;
    let ticks=0;
    this.elapsed=Math.min(.055,this.elapsed+dt);
    do {
      const advance=this.elapsed>=chrStep;
      if (advance) {
        ticks++;
        this.elapsed-=chrStep;
        this.time+=chrStep;
      }
      this.position();
      this.cast.frame(this.eye,!advance,this.elapsed<chrStep,this.cost);
    } while (this.elapsed>=chrStep);
    this.record(before,distance,ticks,props);
  }
  // Time actual layer submission separately from the renderer's other
  // work. initTexture consumes the same pending updates as render().
  submit(renderer:T.WebGLRenderer) {
    const props=this.models.pictures!.surface.texture, walks=this.cast.pictures!.surface.texture;
    const a=props.layerUpdates.size, b=walks.layerUpdates.size;
    if (!a && !b) return;
    const before=performance.now();
    if(a) renderer.initTexture(props);
    if(b) renderer.initTexture(walks);
    const ms=performance.now()-before;
    if(ms>this.upload.ms) this.upload={ms,work:a&&b?"both uploads":a?"furniture upload":"walker upload",layers:a+b};
  }
  stats() {
    const props=this.models.pictures!, walks=this.cast.pictures!;
    let draws=this.cast.batch.draws, triangles=this.cast.batch.triangles;
    for (const c of this.group.children) if (c.visible && c instanceof T.InstancedMesh && (c.name.startsWith("forge-object-") || c.name==="studio-contact")) {
      draws++;
      triangles+=c.count*(c.geometry.index?.count ?? c.geometry.attributes.position.count)/3;
    }
    const furniture=props.surface.mesh.geometry.instanceCount;
    if (furniture) { draws++; triangles+=2*furniture; }
    const people=walks.surface.mesh.geometry.instanceCount;
    const coverage=(pool:typeof props | typeof walks)=>{
      const g=pool.surface.mesh.geometry;
      return Array.from({length:g.instanceCount},(_,i)=>g.attributes.farMotion.getY(i));
    };
    const bytes=props.surface.bytes.length+walks.surface.bytes.length;
    return {
      furniture,people,draws,triangles,ready:props.ready+walks.ready,
      requested:props.requested+walks.requested,failed:props.failed+walks.failed,
      // Both CPU arrays and GPU storage, plus one shared worker delivery.
      bytes, peakPixelBytes:2*bytes+Math.max(props.peakDeliveryBytes,walks.peakDeliveryBytes),
      placementMs:this.placementMs, longestCopyMs:Math.max(props.longest,walks.longest), longestUpdateMs:this.longest,
      slowestStep:this.slowestStep, upload:this.upload,
      copySource:props.longest>walks.longest?"furniture":"walkers",
      longestPropUpdateMs:this.longestModels, slowestAt:this.slowestAt,
      coverage:[...coverage(props),...coverage(walks)],
    };
  }
  dispose() {
    this.cast.dispose();
    this.models.apply([],ground);
    this.group.removeFromParent();
  }
}
