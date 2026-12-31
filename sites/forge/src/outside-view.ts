// An eye outside a closed box must see an enclosed object through a
// near-side opening. Follow the same room graph backwards, in the frame
// of the destination. An unknown room or an unfinished walk admits light.
import * as T from "three";
import {LandPanels} from "./solid-panels.js";
import type {Cell,Hole,Rooms} from "./room-view.js";
import {ViewInstances,worldBounds} from "./visibility.js";

const axes=["x","y","z"] as const;
const margin=.12;
function crosses(eye:T.Vector3,b:T.Box3,h:Hole){
  const a=h.axis,s=h.far?1:-1,at=h.min[a],d=s*(eye[a]-at);
  if(d< -margin)return false;
  if(d<margin)return true;
  const x=s*(at-b.min[a]),y=s*(at-b.max[a]);
  const first=(d-margin)/(d-margin+Math.max(0,x,y));
  const last=(d+margin)/(d+margin+Math.max(0,Math.min(x,y)));
  for(const u of axes)if(u!==a){
    const lo=eye[u]-margin,hi=eye[u]+margin;
    if(lo+(b.min[u]-lo)*(b.min[u]<lo?last:first)>h.max[u]+.01||
       hi+(b.max[u]-hi)*(b.max[u]>hi?last:first)<h.min[u]-.01)return false;
  }
  return true;
}

type Copy={bounds:T.Box3;next:number;inside?:{cell:Cell;local:T.Box3}};
type Batch={at:T.Matrix4;geometry:T.BufferGeometry;source:T.Box3;version:number;copies:Copy[];
  small:boolean;sizeStamp:number;projection:number;stamp:number;hidden:boolean};
export class OutsideView{
  private ground?:LandPanels;
  private groundFrame=false;
  private readonly cells:Cell[]=[];
  private cursor=0;
  get preparing(){return this.cursor<this.rooms.walls.plans.length;}
  private readonly known=new WeakMap<ViewInstances,Batch>();
  private readonly eye=new T.Vector3(Infinity,0,0);
  private readonly local=new T.Vector3();
  private readonly box=new T.Box3();
  private readonly matrix=new T.Matrix4();
  private readonly instance=new T.Matrix4();
  private readonly size=new T.Vector2();
  private projection=0;
  private stamp=0;
  private level=-Infinity;
  private remaining=0;
  private until=0;
  constructor(private rooms:Rooms){}
  // Amortize the envelope calculations. Movement and geometry changes
  // invalidate the result, a turn in place does not.
  begin(eyes:T.Camera[],inverse:T.Matrix4,level=-Infinity){
    const {rooms}=this;
    if(!eyes.length||!inverse.determinant()||inverse.getMaxScaleOnAxis()>1.001)return false;
    const center=this.local.setFromMatrixPosition(eyes[0]!.matrixWorld);
    if(eyes.length>1)center.lerp(this.box.min.setFromMatrixPosition(eyes[1]!.matrixWorld),.5);
    center.applyMatrix4(inverse);
    if(this.eye.distanceToSquared(center)>.06**2||this.level!==level){
      this.eye.copy(center);this.level=level;this.stamp++;
    }
    for(const c of eyes){
      if(!(c instanceof T.PerspectiveCamera)||c.near>.12||this.local.setFromMatrixPosition(c.matrixWorld).applyMatrix4(inverse).distanceToSquared(this.eye)>margin**2)return false;
    }
    this.groundFrame=false;
    this.until=performance.now()+.45;
    const plans=rooms.walls.plans;
    while(this.cursor<plans.length&&rooms.may>0){
      const cell=rooms.room(this.cursor++);
      if(cell){this.cells.push(cell);this.stamp++;break;}
    }
    return true;
  }
  pixels(renderer:T.WebGLRenderer,eyes:T.Camera[]){
    this.projection=0;
    if(!renderer.getDrawingBufferSize)return;
    renderer.getDrawingBufferSize(this.size);
    for(const eye of eyes){
      const p=eye.projectionMatrix.elements,v=(eye as T.PerspectiveCamera).viewport;
      // Lipschitz bound for perspective across the sphere, including
      // asymmetric far corners. Never use a lower resolution than Quest.
      const scale=Math.max(Math.max(v?.z??this.size.x,1680)*p[0],Math.max(v?.w??this.size.y,1760)*p[5]);
      const diagonal=1+((1+Math.abs(p[8]))/p[0])**2+((1+Math.abs(p[9]))/p[5])**2;
      this.projection=Math.max(this.projection,scale*diagonal);
    }
  }
  private route(frame:number,room:Cell,depth:number):boolean{
    if(--this.remaining<0||depth>3||room.box.distanceToPoint(this.local)<.55||room.box.min.y<=this.level+.01)return true;
    for(const h of room.holes){
      if(!crosses(this.local,this.box,h))continue;
      const next=this.rooms.behind(frame,h);
      if(!next||this.route(frame,next,depth+1))return true;
    }
    return false;
  }
  private hidden(copy:Copy){
    // Rooms only append. Compile the static misses and the first enclosing
    // room once per pose. Recheck its openings from the current eye, and
    // still try overlapping rooms in order without growing a list per copy.
    const {bounds,inside}=copy;
    if(inside){
      const {cell,local}=inside;
      this.box.copy(local);
      this.local.copy(this.eye).applyMatrix4(this.rooms.walls.plans[cell.block]!.inverse);
      if(!this.route(cell.block,cell,0))return true;
    }
    for(let i=copy.next;i<this.cells.length;i++){
      const cell=this.cells[i]!;
      const plan=this.rooms.walls.plans[cell.block]!;
      if(!copy.inside)copy.next=i+1;
      if(!plan.bounds.intersectsBox(bounds))continue;
      worldBounds(this.box,bounds,plan.inverse);
      if(!cell.box.containsBox(this.box))continue;
      if(!copy.inside)copy.inside={cell,local:this.box.clone()};
      this.local.copy(this.eye).applyMatrix4(plan.inverse);
      if(!this.route(cell.block,cell,0))return true;
    }
    return false;
  }
  // begin() verified every eye against this cached center, including
  // head roll and movement since the last update. Wall edits replace
  // the Rooms and OutsideView together. No mirror calls this method.
  omitLand(m:T.Mesh){
    const ground=this.ground??=new LandPanels(this.rooms.walls);
    if(!this.groundFrame){
      ground.begin(this.eye);
      this.groundFrame=true;
    }
    return ground.omit(m,this.eye,margin);
  }
  omit(m:ViewInstances){
    if(!m.count||m.count>64||m.geometry.morphAttributes.position?.length||m.geometry.hasAttribute("forgeFlex")||m.children.length||!m.frustumCulled)return false;
    let a=this.known.get(m);
    const g=m.geometry,version=m.instanceMatrix.version;
    if(!a||a.geometry!==g||a.version!==version||a.copies.length!==m.count||!a.at.equals(m.matrix)||
       !g.boundingBox||!a.source.equals(g.boundingBox)){
      if(performance.now()>this.until)return false;
      if(!g.boundingBox)g.computeBoundingBox();
      const copies:Copy[]=[];
      for(let i=0;i<m.count;i++){
        m.getMatrixAt(i,this.instance);
        const bounds=worldBounds(new T.Box3(),g.boundingBox!,this.matrix.multiplyMatrices(m.matrix,this.instance)).expandByScalar(.002);
        copies.push({bounds,next:0});
      }
      a={at:m.matrix.clone(),geometry:g,source:g.boundingBox!.clone(),version,copies,
        small:false,sizeStamp:-1,projection:0,stamp:-1,hidden:false};
      this.known.set(m,a);
    }
    if(a.stamp!==this.stamp){
      this.remaining=64;
      if(performance.now()>this.until)return false;
      a.hidden=a.copies.every(copy=>this.hidden(copy));
      // A connection left unresolved by the room budget is tried again.
      if(this.rooms.may>0||a.hidden)a.stamp=this.stamp;
    }
    if(a.hidden)return true;
    if(!this.projection)return false;
    if(a.sizeStamp===this.stamp&&a.projection===this.projection)return a.small;
    const threshold=a.small?2:1.5;
    a.small=a.copies.every(({bounds:box})=>box.min.distanceTo(box.max)*this.projection*.5<threshold*(box.distanceToPoint(this.eye)-margin));
    a.sizeStamp=this.stamp;
    a.projection=this.projection;
    return a.small;
  }
}
