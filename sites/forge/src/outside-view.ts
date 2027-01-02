// An eye outside a closed box must see an enclosed object through a
// near-side opening. Follow the same room graph backwards, in the frame
// of the destination. An unknown room or an unfinished walk admits light.
import * as T from "three";
import {LandPanels} from "./solid-panels.js";
import type {Cell,Hole,Rooms} from "./room-view.js";
import {ViewInstances,worldBounds} from "./visibility.js";

const axes=["x","y","z"] as const;
const margin=.12;
/**
 * A proof holds for every eye within its margin. One with plenty of room is still true several steps further on, so that a walk
 * has to renew few of them a picture. Where that much room is too much to ask, beside an opening, the narrow one is tried.
 */
const margins=[.4,margin] as const;
/** How far a walk goes before something that could not be left out is tried again. */
const again=.06;
function crosses(eye:T.Vector3,b:T.Box3,h:Hole,margin:number){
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
/** What was found, from where, and for how wide a place around it. */
type Proof={hidden:boolean;x:number;y:number;z:number;margin:number;level:number;rooms:number;copies?:Copy[];bounds:T.Box3;queued:boolean};
type Batch=Proof&{at:T.Matrix4;geometry:T.BufferGeometry;source:T.Box3;version:number;copies:Copy[];
  small:boolean;sizeStamp:number;projection:number};
const unknown=()=>({hidden:false,x:Infinity,y:0,z:0,margin:0,level:NaN,rooms:-1,queued:false});
export class OutsideView{
  private ground?:LandPanels;
  private groundFrame=false;
  private readonly land=new WeakMap<T.BufferGeometry,Proof>();
  /** The middle of the eyes in this picture, and how far from it the further one is. */
  private readonly now=new T.Vector3();
  private spread=0;
  /** Proofs that will soon need renewing, and things that may be left out by now: whatever time is over goes to them. */
  private readonly later:Proof[]=[];
  private turn=0;
  /** Milliseconds left in this picture to find out about things, and about land: neither can use up the other's. */
  private left=0;
  private landLeft=0;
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
  private margin=margin;
  constructor(private rooms:Rooms){}
  // Amortize the envelope calculations. Movement and geometry changes
  // invalidate the result, a turn in place does not.
  begin(eyes:T.Camera[],inverse:T.Matrix4,level=-Infinity){
    const {rooms,now}=this;
    if(!eyes.length||!inverse.determinant()||inverse.getMaxScaleOnAxis()>1.001)return false;
    const center=now.setFromMatrixPosition(eyes[0]!.matrixWorld);
    if(eyes.length>1)center.lerp(this.box.min.setFromMatrixPosition(eyes[1]!.matrixWorld),.5);
    center.applyMatrix4(inverse);
    if(this.eye.distanceToSquared(center)>.06**2||this.level!==level){
      this.eye.copy(center);this.level=level;this.stamp++;
    }
    let spread=0;
    for(const c of eyes){
      if(!(c instanceof T.PerspectiveCamera)||c.near>.12)return false;
      this.local.setFromMatrixPosition(c.matrixWorld).applyMatrix4(inverse);
      if(this.local.distanceToSquared(this.eye)>margin**2)return false;
      spread=Math.max(spread,this.local.distanceTo(center));
    }
    this.spread=spread;
    this.groundFrame=false;
    const plans=rooms.walls.plans,start=performance.now();
    while(this.cursor<plans.length&&rooms.may>0){
      const cell=rooms.room(this.cursor++);
      if(cell){this.cells.push(cell);this.stamp++;break;}
    }
    this.renew(start+.15);
    this.left=.45;
    return true;
  }
  /** What the last picture put off, a little of it each time, and each in its turn. */
  private renew(until:number){
    const {later}=this,n=later.length;
    for(let k=0;k<n;k++){
      const p=later[(this.turn+k)%n]!;
      p.queued=false;
      if(until>0){
        this.prove(p);
        if(performance.now()>=until){this.turn+=k+1;until=0;}
      }
    }
    later.length=0;
  }
  /** 0: it stands. 1: it stands, and is renewed when there is time. 2: it has to be found out now. */
  private age(p:Proof){
    if(p.level!==this.level)return 2;
    const d=Math.hypot(this.now.x-p.x,this.now.y-p.y,this.now.z-p.z);
    if(!p.hidden)return p.rooms!==this.cells.length&&p.copies?2:d>again?1:0;
    const room=p.margin-this.spread;
    return d>room?2:d>room/2?1:0;
  }
  private put(p:Proof){if(!p.queued){p.queued=true;this.later.push(p);}}
  private prove(p:Proof){
    const {now}=this;
    p.x=now.x;p.y=now.y;p.z=now.z;p.level=this.level;p.rooms=this.cells.length;p.hidden=false;
    for(const wide of margins){
      this.margin=p.margin=wide;
      // The rooms answer at most so many questions for one thing.
      this.remaining=64;
      if(p.copies?p.copies.every(copy=>this.hidden(copy)):this.ground!.hides(now,p.bounds,wide)){p.hidden=true;break;}
    }
    // A connection left unresolved by the room budget is tried again.
    if(!p.hidden&&this.rooms.may<1)p.rooms=-1;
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
    if(--this.remaining<0||depth>3||room.box.distanceToPoint(this.local)<.34+1.75*this.margin||room.box.min.y<=this.level+.01)return true;
    for(const h of room.holes){
      if(!crosses(this.local,this.box,h,this.margin))continue;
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
      this.local.copy(this.now).applyMatrix4(this.rooms.walls.plans[cell.block]!.inverse);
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
      this.local.copy(this.now).applyMatrix4(plan.inverse);
      if(!this.route(cell.block,cell,0))return true;
    }
    return false;
  }
  // begin() verified every eye against the center, including
  // head roll and movement since the last update. Wall edits replace
  // the Rooms and OutsideView together. No mirror calls this method.
  omitLand(m:T.Mesh){
    const ground=this.ground??=new LandPanels(this.rooms.walls),g=m.geometry,box=g.boundingBox;
    if(!this.groundFrame){
      ground.begin();
      this.groundFrame=true;
      this.landLeft=.18;
    }
    if(!ground.ready||!box||box.isEmpty()||!m.matrix.equals(identity))return false;
    let p=this.land.get(g);
    if(!p)this.land.set(g,p={...unknown(),bounds:box.clone()});
    else if(!p.bounds.equals(box)){p.bounds.copy(box);p.level=NaN;}
    return this.stands(p);
  }
  private stands(p:Proof){
    const age=this.age(p);
    if(age===2){
      if((p.copies?this.left:this.landLeft)<=0)return false;
      const start=performance.now();
      this.prove(p);
      const spent=performance.now()-start;
      if(p.copies)this.left-=spent;else this.landLeft-=spent;
    }else if(age)this.put(p);
    return p.hidden;
  }
  private readonly volumes=new WeakMap<T.Box3,Proof>();
  // Immutable, room-clipped hull in model space. The same route proof
  // and its stereo margin apply from the yard as for a single instance.
  omitVolume(bounds:T.Box3){
    if(bounds.isEmpty())return false;
    let proof=this.volumes.get(bounds);
    if(!proof){
      const padded=bounds.clone().expandByScalar(.02);
      this.volumes.set(bounds,proof={...unknown(),bounds:padded,copies:[{bounds:padded,next:0}]});
    }
    return this.stands(proof);
  }
  omit(m:ViewInstances){
    if(!m.count||m.count>64||m.geometry.morphAttributes.position?.length||m.geometry.hasAttribute("forgeFlex")||m.children.length||!m.frustumCulled)return false;
    let a=this.known.get(m);
    const g=m.geometry,version=m.instanceMatrix.version;
    if(!a||a.geometry!==g||a.version!==version||a.copies.length!==m.count||!a.at.equals(m.matrix)||
       !g.boundingBox||!a.source.equals(g.boundingBox)){
      if(this.left<=0)return false;
      const start=performance.now();
      if(!g.boundingBox)g.computeBoundingBox();
      const copies:Copy[]=[];
      for(let i=0;i<m.count;i++){
        m.getMatrixAt(i,this.instance);
        const bounds=worldBounds(new T.Box3(),g.boundingBox!,this.matrix.multiplyMatrices(m.matrix,this.instance)).expandByScalar(.002);
        copies.push({bounds,next:0});
      }
      a={...unknown(),bounds:new T.Box3(),at:m.matrix.clone(),geometry:g,source:g.boundingBox!.clone(),version,copies,
        small:false,sizeStamp:-1,projection:0};
      this.known.set(m,a);
      this.left-=performance.now()-start;
    }
    if(this.stands(a))return true;
    if(!this.projection)return false;
    if(a.sizeStamp===this.stamp&&a.projection===this.projection)return a.small;
    const threshold=a.small?2:1.5;
    a.small=a.copies.every(({bounds:box})=>box.min.distanceTo(box.max)*this.projection*.5<threshold*(box.distanceToPoint(this.eye)-margin));
    a.sizeStamp=this.stamp;
    a.projection=this.projection;
    return a.small;
  }
}
const identity=new T.Matrix4();
