import { Color, DoubleSide, Mesh, MeshBasicMaterial, ShapeUtils, Vector2, BufferGeometry, Float32BufferAttribute, LineBasicMaterial, LineSegments, Plane, Vector3, type Ray } from "three";
import { buildEnabled } from "./build-mode.js";
import { faceCuts, roundShapes } from "./new-kinds.js";
import { isRound, leastRound, limits, flatFace, movedCut, readCuts, rimOf, span, straight, type FaceCut, type CutFace } from "./voxel/face-cuts.js";
import { archIn, circleIn, cornersOf, dotsOf, dragDot, meantArch, simplified, squared, tidy, withTop, type ArchTop, type Dot } from "./voxel/shape-dots.js";
import { toPlan } from "./voxel/frame.js";
import type { Point } from "./voxel/sketch.js";
import type { Block, Face, Studio } from "./voxel/studio.js";

export type Mode="Rectangle"|"Arch"|"Circle"|"Outline";
export type Way="in"|"through"|"out";
const round=(mode?:string)=>mode==="Arch"||mode==="Circle";
export function rectangle(x:number,y:number,X:number,Y:number):Point[]{return [[x,y],[X,y],[X,Y],[x,Y]];}
export function putCut(b:Block,cut:FaceCut){
  if(!faceCuts.open)throw Error("Drawing on a face isn't open in this build.");
  b.cuts=[...(b.cuts??[]),cut];
}
export function changeCut(b:Block,index:number,cut?:FaceCut){
  if(!faceCuts.open || !Number.isInteger(index) || !b.cuts?.[index])throw Error("Choose an existing shape.");
  const cuts=b.cuts.slice();
  if(cut)cuts[index]=cut;else cuts.splice(index,1);
  if(cuts.length)b.cuts=cuts;else delete b.cuts;
}
export function localPoint(b:Block,on:CutFace,at:Vector3):Point {
  const p=toPlan(b.frame,at.x*1000,at.z*1000,true);
  return [on.endsWith("X")?p.z-b.z:p.x-b.x,flatFace(on)?p.z-b.z:at.y*1000-b.y];
}
function world(b:Block,on:CutFace,[u,v]:Point,d=0) {
  const t=b.thickness;
  const x=on==="-X"?t+d:on==="+X"?b.w-t-d:u;
  const z=on==="-Z"?t+d:on==="+Z"?b.d-t-d:on.endsWith("X")?u:v;
  const y=on==="floor"?d:on==="ceiling"?b.h-d:v;
  const p=toPlan(b.frame,b.x+x,b.z+z);
  return new Vector3(p.x,b.y+y,p.z).multiplyScalar(.001);
}
function snap(v:number,a:number,b:number,grid:number) {
  for(const p of [a,b,(a+b)/2])if(Math.abs(p-v)<Math.min(75,grid/2+10))return Math.round(p);
  return Math.max(a,Math.min(b,Math.round(v/grid)*grid));
}

// Draw an orthogonal path. The longer movement determines the first edge.
function bend(points:Point[],p:Point){
  const q=points.at(-1)!;
  if(p[0]===q[0]&&p[1]===q[1])return;
  if(p[0]!==q[0]&&p[1]!==q[1])bend(points,Math.abs(p[0]-q[0])>Math.abs(p[1]-q[1])?[p[0],q[1]]:[q[0],p[1]]);
  const a=points.at(-2),b=points.at(-1)!;
  if(a && (a[0]===b[0]&&b[0]===p[0]||a[1]===b[1]&&b[1]===p[1]))points.pop();
  if(points.at(-1)![0]!==p[0]||points.at(-1)![1]!==p[1])points.push(p);
}
const near=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export class FacePen {
  mode?:Mode|"Pull";
  /** The top the next arch gets. */
  top:ArchTop="round";
  /** Shift, or the grip in a headset: a line stays straight or at 45 degrees, a circle round. */
  even=false;
  /** Where somebody looks from, in metres of the world. The dots look as large from afar. */
  readonly eye=new Vector3();
  /** A finger needs more room than a pointer. */
  touch=false;
  private drag?:"draw"|"depth"|"move"|"edge"|"dot";
  private dot?:Dot;
  /** The dot under the pointer, where one was found by the last `reach`. */
  over?:Dot;
  /** The corners of an outline that isn't closed yet, and the hand's own line since the last press. */
  private corners:Point[]=[];
  private stroke:Point[]=[];
  private cursor?:Point;
  private edge=0;
  private along=new Vector3();
  private initial=0;
  private depthAxis?:"along"|"vertical";
  private selection?:{room:number;index:number;cut:FaceCut};
  get selected(){return this.selection;}
  get editing(){return this.mode || this.drag;}
  private pending?:{room:number;index:number;cut:FaceCut;mode?:Mode};
  /** A drawn shape that waits for its depth. */
  get drawn():FaceCut|undefined{return !this.selection&&!this.drag&&!this.corners.length&&this.face?this.shape:undefined;}
  /** A shape that is chosen, waits for its depth or isn't closed yet. */
  get inHand(){return roundShapes.open&&(!!this.selection||!!this.drawn||!!this.corners.length);}
  /** An outline with corners, still open. */
  get unclosed(){return this.corners.length;}
  sync(b?:Block,room?:number){
    const {pending,selection}=this;
    this.pending=undefined;
    if(!pending&&!selection)return;
    const same=(keep?:{room:number;index:number;cut:FaceCut})=>!!keep&&!!b?.cuts?.[keep.index]&&keep.room===room&&JSON.stringify(b.cuts[keep.index])===JSON.stringify(keep.cut);
    if(pending&&same(pending)){if(this.face?.b!==b)this.select(b!,room!,pending.index,undefined,pending.mode);return;}
    // A change that was refused leaves what was drawn or chosen as it is.
    if(pending&&!selection&&this.shape&&this.face?.b===b)return;
    // Taken back: the tool stays in hand, to draw it again.
    if(!same(selection))return b&&roundShapes.open&&this.kept?this.arm(this.kept):this.cancel();
    if(this.face?.b!==b)this.select(b!,room!,selection!.index,undefined,this.kept);
  }
  /** `mode`: the drawing tool that stays in hand beside the chosen shape. */
  select(b:Block,room:number,index:number,at?:Vector3,mode?:Mode){
    this.cancel();
    this.mode=mode;
    const cut=b.cuts![index],{on,depth}=cut,{points}=rimOf(cut);
    this.selection={room,index,cut};
    this.face={b,index:room,on,grid:50};
    this.shape=cut;
    this.depth=depth;
    const normal=world(b,on,[0,0],1).sub(world(b,on,[0,0])).normalize();
    this.plane.setFromNormalAndCoplanarPoint(normal,at??world(b,on,[0,0]));
    if(at){
      this.start.copy(at);
      this.drag="move";
      const p=localPoint(b,on,at);
      let distance=75;
      // Keep a strip down the middle of even a very thin shelf for moving it.
      // An arch and a slanted outline move as a whole.
      if(straight(cut))points.forEach((a,i)=>{
        const q=points[(i+1)%points.length],k=a[0]===q[0]?0:1,j=1-k;
        if(p[j]<Math.min(a[j],q[j])-1||p[j]>Math.max(a[j],q[j])+1)return;
        const d=Math.abs(a[k]-p[k]),prev=points[(i+points.length-1)%points.length];
        if(d<distance&&d<Math.abs(prev[k]-a[k])*.27){distance=d;this.edge=i;this.drag="edge";}
      });
    }
    this.preview();
  }
  /** The drawing tool, unless it only pulls. */
  get kept():Mode|undefined{return this.mode==="Pull"?undefined:this.mode;}
  /** The dot of the chosen shape, or the first corner of an open outline, that this ray meets. */
  reach(ray:Ray,out:Vector3){
    this.over=undefined;
    if(!roundShapes.open||!this.face||!this.selection||this.drag||this.mode==="Pull")return;
    const {b,on}=this.face;
    if(Math.abs(this.radius/this.shown-1)>.15)this.drawDots();
    let best=(this.radius*(this.touch?3:1.65))**2;
    for(const dot of dotsOf(this.selection.cut)){
      const at=world(b,on,dot.at),d=ray.distanceSqToPoint(at);
      if(d<best&&at.sub(ray.origin).dot(ray.direction)>0){best=d;this.over=dot;}
    }
    // On the plane itself, or a slanted look at the wall would move the shape at the first touch.
    if(this.over)return ray.intersectPlane(this.plane,out)??out.copy(world(b,on,this.over.at));
  }
  /** Takes the dot that was found. */
  take(at:Vector3){
    if(!this.over)return false;
    this.dot=this.over;
    this.drag="dot";
    this.start.copy(at);
    return true;
  }
  /** Half a dot, in metres: as large as it looks well from there, and small enough for the shape. */
  private get radius(){
    if(!this.shape||!this.face)return .05;
    const [u,v,U,V]=span(this.shape),far=world(this.face.b,this.face.on,[(u+U)/2,(v+V)/2]).distanceTo(this.eye);
    return Math.max(.02,Math.min(far*.009,.4,this.corners.length?.4:Math.min(U-u,V-v)/7000));
  }
  private shown=1;
  /** The arch somebody meant who drew this one in steps. */
  get meant(){
    const cut=this.selection?.cut??this.drawn;
    if(!roundShapes.open||!cut)return;
    if(this.lastMeant?.cut!==cut)this.lastMeant={cut,arch:meantArch(cut)};
    return this.lastMeant.arch;
  }
  private lastMeant?:{cut:FaceCut;arch?:FaceCut};
  /** The depth of a drawn or chosen shape that goes all the way in, half of it, or out into the room. */
  depthOf(way:Way){
    const {b,on}=this.face!,{thickness}=limits(b,on);
    return way==="through"?-thickness:way==="out"?200:-Math.round(thickness/2);
  }
  /** Which of the three the shape is now. */
  get way():Way|undefined{
    const d=this.selection?.cut.depth;
    return d===undefined||!this.face?undefined:d>0?"out":d===-limits(this.face.b,this.face.on).thickness?"through":"in";
  }
  /** Puts this shape in place of the drawn or chosen one, as the change of a studio. It stays chosen. */
  put(s:Studio,cut:FaceCut){
    const {face,selection}=this;
    if(!face||s.blocks[face.index]?.type!=="room")throw Error("Choose the shape again.");
    const b=s.blocks[face.index];
    if(selection)changeCut(b,selection.index,cut);else putCut(b,cut);
    // As it will be read again, so that it is known again.
    b.cuts=readCuts(b)!;
    const index=selection?.index??b.cuts.length-1;
    this.pending={room:face.index,index,cut:b.cuts[index],mode:this.kept};
  }
  pull(){
    if(!this.selection||!this.face)return;
    this.mode="Pull";
    this.initial=this.depth;
  }
  private face?:{b:Block;index:number;on:CutFace;grid:number};
  private path:Point[]=[];
  /** What is drawn or chosen. Its depth is `depth`. */
  private shape?:FaceCut;
  private get points():Point[]{return this.shape?rimOf(this.shape).points:[];}
  private set points(points:Point[]){this.shape=points.length?{on:this.face!.on,points,depth:-1}:undefined;}
  private plane=new Plane();
  private start=new Vector3();
  private up=new Vector3();
  private depth=0;
  private outside=false;
  readonly mesh=new LineSegments(new BufferGeometry(),new LineBasicMaterial({color:0x54ffcb,depthTest:false,transparent:true}));
  private attribute=new Float32BufferAttribute(new Float32Array(26*6*3),3);
  readonly body=new Mesh(new BufferGeometry(),new MeshBasicMaterial({side:DoubleSide,transparent:true,opacity:.19,depthTest:false,depthWrite:false}));
  private fill=new Float32BufferAttribute(new Float32Array(26*12*3),3);
  readonly dots=new Mesh(new BufferGeometry(),new MeshBasicMaterial({vertexColors:true,side:DoubleSide,depthTest:false,depthWrite:false,transparent:true}));
  private spots=new Float32BufferAttribute(new Float32Array(48*12*3),3);
  private tints=new Float32BufferAttribute(new Float32Array(48*12*3),3);
  constructor(){
    this.dots.geometry.setAttribute("position",this.spots);
    this.dots.geometry.setAttribute("color",this.tints);
    this.dots.visible=this.dots.frustumCulled=false;
    this.dots.renderOrder=29.3;
    this.mesh.add(this.dots);
    this.body.geometry.setAttribute("position",this.fill);
    this.body.visible=this.body.frustumCulled=false;
    this.body.renderOrder=29.1;
    this.mesh.add(this.body);
    this.mesh.geometry.setAttribute("position",this.attribute);
    this.mesh.visible=this.mesh.frustumCulled=false;
    // Over the arrows, and behind the menu that a headset shows.
    this.mesh.renderOrder=29.2;
  }
  // A released outline is still a drawing. Hold only its local geometry
  // between tools. The shared preview mesh stays with the live scene.
  bookmark(){
    const {face,mode,selection,shape,corners,depth,initial}=this;
    if(!mode&&!selection)return;
    const plane=this.plane.clone();
    return (b:Block,room:number)=>{
      if(face && room!==face.index)return false;
      if(selection){
        const cut=b.cuts?.[selection.index];
        if(!cut || JSON.stringify(cut)!==JSON.stringify(selection.cut))return false;
        this.select(b,room,selection.index,undefined,mode==="Pull"?undefined:mode);
        if(mode==="Pull")this.pull();
      }else{
        this.mode=mode;
        if(face){
          this.face={...face,b};
          this.plane.copy(plane);
          this.shape=shape;
          this.corners=corners.slice();
          this.depth=depth;
          this.initial=initial;
          this.preview();
        }
      }
      return true;
    };
  }
  get drawing(){return !!this.drag;}
  get hint(){
    if(roundShapes.open){
      if(this.drag==="dot")return this.dot!.does==="bend"?"Pull the edge into a curve · Back to the line makes it straight":"Drag"+(this.dot!.does==="corner"?" · Hold Shift for straight or 45°":this.selection&&isRound(this.selection.cut)&&this.selection.cut.kind==="circle"?" · Hold Shift for a true circle":"");
      if(this.selection&&this.mode!=="Pull")return "Drag a dot to change it · Drag the middle to move it"+(this.mode?" · Drag beside it to draw another":"");
      if(!this.outside){
        if(this.corners.length)return "Press the next corner · Hold Shift for straight or 45° · "+(this.corners.length>2?"Press the first corner to close":"Esc cancels");
        if(this.drawn)return "Choose In, Through or Out · Or drag up to pull out, down to cut in · Esc cancels";
        if(this.mode==="Arch"||this.mode==="Circle")return "Drag "+(this.mode==="Arch"?"an arch":"a circle")+" on an inside face · Esc cancels";
        if(this.mode==="Outline"&&!this.face)return "Press corner by corner, or draw the whole line · Esc cancels";
      }
    }
    if(!this.mode)return this.selection?"Drag the middle to move · Drag edge to resize · Surfaces to pull again":undefined;
    if(this.outside)return "Outside the face · Release to cancel";
    return this.face&&this.drag!=="draw"?"Drag up to pull out · Down to cut in · Keep going to cut through · Esc cancels":
      "Draw "+(this.mode==="Rectangle"?"a rectangle":"a stepped outline")+" on an inside face · Esc cancels";
  }
  get size(){
    if(!this.face||!this.shape)return "";
    const metres=(mm:number)=>Math.round(mm/10)/100;
    const span=(k:number)=>{const a=this.points.map(p=>p[k]);return metres(Math.max(...a)-Math.min(...a));};
    const {b,on}=this.face,deep=metres(Math.abs(this.depth))+" m";
    return span(0)+" × "+span(1)+" m"+(!this.depth?"":this.depth>0?", "+deep+" out":this.depth===-limits(b,on).thickness?", goes through a "+deep+" "+(flatFace(on)?on:"wall"):", "+deep+" deep");
  }
  cancel(){
    this.selection=this.pending=this.over=this.dot=this.cursor=undefined;this.initial=0;this.body.visible=this.dots.visible=false;
    this.mode=this.drag=this.face=undefined;
    this.mesh.visible=this.outside=false;
    this.path=[];this.corners=[];this.stroke=[];this.shape=undefined;this.depth=0;
  }
  arm(mode:Mode){this.cancel();if(faceCuts.open)this.mode=mode;}
  project(ray:Ray,at:Vector3){
    if(!this.face||!this.editing||this.selection&&!this.drag&&this.mode!=="Pull")return;
    const hit=ray.intersectPlane(this.plane,at);
    // The next edge of an open outline goes along with the pointer.
    if(hit&&this.corners.length&&!this.drag){this.cursor=this.placed(at);this.open();}
    if(!hit && this.drag==="depth")return at.copy(this.start).addScaledVector(this.up,(this.depth-this.initial)/1000);
    if(!hit)this.outside=true;
    return hit;
  }
  begin(s:Studio,index:number,on:CutFace|undefined,at:Vector3,grid:number,up:Vector3,view:Vector3){
    const b=s.blocks[index];
    // Beside the chosen shape the tool in hand draws the next one.
    if(this.selection&&this.kept)this.arm(this.kept);
    if(!this.mode||!faceCuts.open||b?.type!=="room"||b.sketch||b.loft){this.cancel();return false;}
    if(this.face){
      if(this.face.b!==b){this.cancel();return false;}
      if(this.corners.length){this.drag="draw";this.stroke=[];this.move(at);return true;}
      this.drag="depth";this.depthAxis=undefined;this.start.copy(at);
      // Measure on a screen-facing plane even when the ray leaves the wall.
      this.along.copy(this.plane.normal).projectOnPlane(view);
      if(this.along.length()<.24)this.along.setScalar(0);else this.along.normalize();
      this.up.copy(up);
      if(!flatFace(this.face.on)&&!up.y)this.up.set(0,1,0);
      this.up.projectOnPlane(view).normalize();
      if(!this.up.lengthSq())this.up.set(0,1,0);
      this.plane.setFromNormalAndCoplanarPoint(view,at);
    }else{
      // Wall selection leaves the bottom 10 cm for the floor. A doorway
      // can start in that strip. Accept only a hit on an inside wall plane,
      // never a point on the floor, a missing wall or the outside surface.
      const height=at.y*1000-b.y;
      if(!on&&height>=1&&height<100){
        on=(["-X","+X","-Z","+Z"] as const).find(side=>{
          const p=localPoint(b,side,at);
          return !b.gone?.includes(side)&&p[0]>=b.thickness&&p[0]<=limits(b,side).u-b.thickness&&
            world(b,side,p).distanceToSquared(at)<1e-6;
        });
      }
      // An arch begun on the floor just before a wall stands in that wall.
      if(this.mode==="Arch"&&roundShapes.open&&(!on||on==="floor")&&height>-1&&height<100){
        const gap=(side:Face)=>world(b,side,localPoint(b,side,at)).distanceTo(at);
        const side=(["-X","+X","-Z","+Z"] as const).filter(w=>!b.gone?.includes(w)).sort((p,q)=>gap(p)-gap(q))[0];
        if(side&&gap(side)<.3){on=side;const [q]=localPoint(b,side,at);at=world(b,side,[q,0]);}
      }
      if(!on||world(b,on,localPoint(b,on,at)).distanceTo(at)>.015)return false;
      this.face={b,index,on,grid:Math.min(100,grid)};
      this.plane.setFromNormalAndCoplanarPoint(world(b,on,[0,0],1).sub(world(b,on,[0,0])).normalize(),world(b,on,[0,0]));
      this.drag="draw";
    }
    this.move(at);
    return true;
  }
  move(at:Vector3){
    if(!this.face||!this.drag)return;
    const {b,on,grid}=this.face,{u,v,thickness,margin:t}=limits(b,on);
    const [x,y]=localPoint(b,on,at),a=flatFace(on)?t:0;
    // A little past the edge still means the edge.
    const slip=roundShapes.open?300:1;
    this.outside=this.drag==="draw"&&(x<t-slip||y<a-slip||x>u-t+slip||y>v-a+slip);
    if(this.drag==="dot"){
      const from=this.dot!,c=this.selection!.cut,raw:Point=[x-this.offset[0],y-this.offset[1]];
      const p:Point=from.does==="bend"?raw:[snap(raw[0],t,u-t,grid),snap(raw[1],a,v-a,grid)];
      // A press alone changes nothing, also where the dot isn't on the grid.
      this.shape=near(raw,from.at)<20?c:dragDot(c,from,from.does==="corner"?this.lined((c as {points:Point[]}).points,from.i,p):p,this.even);
    }else    if(this.drag==="depth"){
      const delta=at.clone().sub(this.start),vertical=delta.dot(this.up),along=delta.dot(this.along);
      if(!this.depthAxis){
        if(delta.lengthSq()<.02**2)return;
        this.depthAxis=Math.abs(along)>Math.abs(vertical)?"along":"vertical";
      }
      const d=this.depthAxis==="along"?along:vertical;
      const max=Math.min(3000,flatFace(on)?b.h-50:(on.endsWith("X")?b.w:b.d)-2*t-50);
      this.depth=Math.max(-thickness,Math.min(max,this.initial+Math.round(d*40)*25));
    }else if(this.drag==="move"&&!straight(this.selection!.cut)){
      const from=localPoint(b,on,this.start),delta=[x,y].map((v,k)=>Math.round((v-from[k])/grid)*grid);
      // What stands on the floor stays there as long as the hand is about there.
      const foot=span(this.selection!.cut)[1];
      if(!a&&!foot&&Math.abs(delta[1])<200)delta[1]=0;
      this.shape=movedCut(this.selection!.cut,delta[0],delta[1]);
    }else if(this.drag==="move"||this.drag==="edge"){
      const from=localPoint(b,on,this.start),delta=[x,y].map((v,k)=>Math.round((v-from[k])/grid)*grid);
      const ps=(this.selection!.cut as {points:Point[]}).points,i=this.edge,j=(i+1)%ps.length;
      const points=ps.map((p,n)=>{
        const q:Point=[...p];
        for(const k of [0,1])if(this.drag==="move"||((n===i||n===j)&&ps[i][k]===ps[j][k]))q[k]+=delta[k];
        return q;
      });
      const next={...this.selection!.cut,points} as FaceCut;
      this.shape=roundShapes.open?tidy(next):next;
    }else if(this.mode==="Outline"&&roundShapes.open){
      const last=this.stroke.at(-1),p:Point=[Math.max(t,Math.min(u-t,x)),Math.max(a,Math.min(v-a,y))];
      if(!last||near(last,p)>20)this.stroke.push(p);
      this.cursor=undefined;
      this.open();
      return;
    }else{
      const p:Point=[snap(x,t,u-t,grid),snap(y,a,v-a,grid)];
      // An arch that begins or ends just above the floor stands on it.
      if(this.mode==="Arch"&&!a&&p[1]<200)p[1]=0;
      if(!this.path.length)this.path=[p];
      if(this.mode==="Arch")this.shape=archIn(on,this.path[0],p,this.top,-thickness);
      else if(this.mode==="Circle")this.shape=circleIn(on,this.path[0],p,-thickness,[[t,u-t],[a,v-a]]);
      else if(this.mode==="Rectangle")this.points=rectangle(...this.path[0],...p);
      else{
        if(this.path.length<=24)bend(this.path,p);
        this.points=this.path.slice();
        bend(this.points,this.path[0]);
        if(this.points.length>1)this.points.pop();
      }
    }
    this.preview();
  }
  /** Where the hand took a dot, beside its middle. */
  private get offset():Point{
    const {b,on}=this.face!,p=localPoint(b,on,this.start),q=this.dot!.at;
    return [p[0]-q[0],p[1]-q[1]];
  }
  private placed(at:Vector3):Point{
    const {b,on,grid}=this.face!,{u,v,margin:t}=limits(b,on),a=flatFace(on)?t:0,[x,y]=localPoint(b,on,at);
    return this.next([snap(x,t,u-t,grid),snap(y,a,v-a,grid)]);
  }
  /** A corner that is nearly in line with the one before is in line with it. */
  private next(p:Point):Point{
    const a=this.corners.at(-1);
    return a?this.beside(a,p):p;
  }
  private beside(a:Point,p:Point):Point{
    if(this.even)return squared(a,p);
    const x=Math.abs(p[0]-a[0]),y=Math.abs(p[1]-a[1]);
    return y<x*.09?[p[0],a[1]]:x<y*.09?[a[0],p[1]]:p;
  }
  private lined(points:Point[],i:number,p:Point):Point{
    const n=points.length,a=points[(i+n-1)%n],c=points[(i+1)%n];
    if(this.even)return squared(a,p);
    return [Math.abs(p[0]-a[0])<75?a[0]:Math.abs(p[0]-c[0])<75?c[0]:p[0],Math.abs(p[1]-a[1])<75?a[1]:Math.abs(p[1]-c[1])<75?c[1]:p[1]];
  }
  /** The corners a stroke stands for. A press without a way is one corner. */
  private strokeCorners():Point[]{
    const {b,on,grid}=this.face!,{u,v,margin:t}=limits(b,on),a=flatFace(on)?t:0,{stroke}=this;
    if(!stroke.length)return [];
    const put=(p:Point):Point=>[snap(p[0],t,u-t,grid),snap(p[1],a,v-a,grid)];
    const first=stroke[0],tap=stroke.every(p=>near(p,first)<60);
    const line=tap?[stroke.at(-1)!]:this.even?[first,squared(first,stroke.at(-1)!)]:simplified(stroke,Math.max(60,grid*.8));
    const out:Point[]=[];
    for(const p of line){
      const from=out.at(-1)??this.corners.at(-1),q=from?this.beside(from,put(p)):put(p);
      if(!from||near(from,q)>=20)out.push(q);
    }
    return out;
  }
  /** Shows an outline that isn't closed yet. */
  private open(){
    const all=[...this.corners,...this.strokeCorners(),...(this.cursor?[this.cursor]:[])];
    this.shape=all.length?{on:this.face!.on,points:all,depth:-1}:undefined;
    this.preview(true);
  }
  /** Closes the outline, if it has corners enough. */
  close(){
    if(!this.face||this.drag||this.corners.length<3)return false;
    this.finish(this.corners);
    return true;
  }
  /** Takes back the last corner of an open outline. */
  back(){
    if(!this.corners.length||this.drag)return false;
    this.corners.pop();this.cursor=undefined;
    if(this.corners.length)this.open();else{const mode=this.kept!;this.arm(mode);}
    return true;
  }
  private finish(points:Point[]){
    const f=this.face!,mode=this.kept!,cut=tidy({on:f.on,points:cornersOf(points),depth:-1});
    try{readCuts({...f.b,cuts:[cut]});}
    catch(e){this.cancel();this.arm(mode);throw e;}
    this.corners=[];this.cursor=undefined;
    this.shape=cut;
    this.preview();
  }
  private room(points:number){
    if(this.attribute.count>=points*6)return;
    this.attribute=new Float32BufferAttribute(new Float32Array(points*6*3),3);
    this.fill=new Float32BufferAttribute(new Float32Array(points*12*3),3);
    this.mesh.geometry.setAttribute("position",this.attribute);
    this.body.geometry.setAttribute("position",this.fill);
  }
  private spot(at:Point,does:Dot["does"],count:number,r:number,lit:boolean){
    const {b,on}=this.face!,turned=does==="bend"||does==="curve",c=new Color();
    for(const [size,color] of [[r*1.45,0x10191b],[r,lit?0xffffff:does==="bend"?0x7fc4ff:does==="curve"?0xffb455:0x54ffcb]] as const){
      const ps=(turned?[[0,-1.3],[1.3,0],[0,1.3],[-1.3,0]]:[[-1,-1],[1,-1],[1,1],[-1,1]]).map(([x,y])=>world(b,on,[at[0]+x*size*1000,at[1]+y*size*1000]));
      c.setHex(color);
      for(const i of [0,1,2,0,2,3]){this.spots.setXYZ(count,ps[i].x,ps[i].y,ps[i].z);this.tints.setXYZ(count++,c.r,c.g,c.b);}
    }
    return count;
  }
  private drawDots(){
    const {over,dot}=this,cut=this.selection&&this.mode!=="Pull"?this.shape:undefined;
    this.dots.visible=roundShapes.open&&(!!cut||!!this.corners.length);
    if(!this.dots.visible)return;
    const list=cut?dotsOf(cut):this.corners.map((at,i):Dot=>({at,does:"corner",i})),r=this.shown=this.radius,hot=dot&&this.drag==="dot"?dot:over;
    let n=0;
    // The largest first, so that a corner lies over the middle of a short edge.
    for(const d of [...list].reverse())n=this.spot(d.at,d.does,n,r,cut?d.does===hot?.does&&d.i===hot.i:!d.i&&list.length>2);
    this.spots.needsUpdate=this.tints.needsUpdate=true;
    this.dots.geometry.setDrawRange(0,n);
  }
  /** Lights the dot under the pointer. */
  light(){
    if(this.shape&&this.lit!==this.over){this.lit=this.over;this.drawDots();}
  }
  private lit?:Dot;
  private preview(unclosed=false){
    const {b,on}=this.face!,ps=this.points;
    this.room(ps.length);
    let n=0;
    const add=(p:Point,d:number)=>{const v=world(b,on,p,d);this.attribute.setXYZ(n++,v.x,v.y,v.z);};
    ps.forEach((p,i)=>{
      if(unclosed&&i===ps.length-1)return;
      const q=ps[(i+1)%ps.length];
      add(p,0);add(q,0);
      if(this.depth){add(p,this.depth);add(q,this.depth);add(p,0);add(p,this.depth);}
    });
    this.body.visible=!!this.depth;
    if(this.depth){
      let count=0;
      const vertex=(i:number,d:number)=>{
        const v=world(b,on,ps[i],d);
        this.fill.setXYZ(count++,v.x,v.y,v.z);
      };
      for(const tri of ShapeUtils.triangulateShape(ps.map(p=>new Vector2(...p)),[]))
        for(const d of [0,this.depth])for(const i of tri)vertex(i,d);
      for(let i=0;i<ps.length;i++){
        const j=(i+1)%ps.length;
        vertex(i,0);vertex(j,0);vertex(j,this.depth);
        vertex(i,0);vertex(j,this.depth);vertex(i,this.depth);
      }
      this.fill.needsUpdate=true;
      this.body.geometry.setDrawRange(0,count);
      this.body.material.color.setHex(this.depth<0?0xffa032:0x32ecc4);
    }
    this.attribute.needsUpdate=true;
    this.mesh.material.color.setHex(this.outside?0xff5544:this.depth<0?0xffb455:0x54ffcb);
    this.mesh.geometry.setDrawRange(0,n);this.mesh.visible=true;
    this.drawDots();
  }
  release(s:Studio){
    const f=this.face;
    const {mode}=this,drawn=this.drag==="draw",free=drawn&&mode==="Outline"&&roundShapes.open;
    if(free&&f&&s.blocks[f.index]===f.b&&!this.outside)return this.released(s);
    // A dot or an outline half drawn: letting go outside only leaves it as it was.
    if(free&&this.corners.length){this.drag=undefined;this.stroke=[];this.outside=false;this.open();return s;}
    // In Build the drawing tool stays in hand, or the next drag would move the room.
    const again=()=>{this.cancel();if((buildEnabled||roundShapes.open)&&drawn&&mode&&mode!=="Pull")this.arm(mode);return this.mode;};
    if(this.outside||!f||s.blocks[f.index]!==f.b||this.points.length<(roundShapes.open?3:4)||(buildEnabled||roundShapes.open)&&drawn&&(new Set(this.points.map(String)).size<4||round(mode)&&(this.shape as {size:Point}).size.some(n=>n<leastRound))){
      if(again())throw Error("Nothing was drawn. Drag out a shape inside one face.");
      return s;
    }
    // An arch or a circle is a hole at once. In and Out are one press away, and the dots are there for the rest.
    if(drawn&&round(mode)){
      const next=structuredClone(s),cut={...this.shape!,depth:flatFace(f.on)?this.depthOf("in"):this.depthOf("through")};
      this.drag=undefined;
      try{this.put(next,cut);}catch(e){again();throw e;}
      const {pending}=this;
      this.cancel();this.pending=pending;
      return next;
    }
    if(drawn){
      try{readCuts({...f.b,cuts:[{on:f.on,points:this.points,depth:-1}]});}
      catch(e){again();throw e;}
      this.drag=undefined;
      return s;
    }
    const sel=this.selection,kept=this.kept;
    const cut:FaceCut={...this.shape!,depth:this.depth};
    if(!cut.depth || sel && JSON.stringify(sel.cut)===JSON.stringify(cut)){
      if(sel)this.select(f.b,f.index,sel.index,undefined,kept);else this.cancel();
      return s;
    }
    const next=structuredClone(s),b=next.blocks[f.index];
    if(sel)changeCut(b,sel.index,cut);else putCut(b,cut);
    this.cancel();
    this.pending={room:f.index,index:sel?.index??b.cuts!.length-1,cut,...(roundShapes.open&&kept?{mode:kept}:{})};
    return next;
  }
  /** The end of one press on an outline: a corner, an edge, or a whole line drawn by hand. */
  private released(s:Studio){
    const add=this.strokeCorners(),first=this.corners[0]??add[0],alone=!this.corners.length;
    this.drag=undefined;
    this.stroke=[];
    const all=[...this.corners,...add],last=all.at(-1)!,reach=Math.max(120,Math.min(400,this.radius*1650));
    // Pressed again on the same place, or back on the first corner.
    const back=!alone&&this.corners.length>2&&(!add.length||near(last,first)<=reach);
    if(back)this.finish(all.length>3&&near(all.at(-1)!,first)<=reach?all.slice(0,-1):all);
    else if(alone&&cornersOf(add.length>3&&near(last,first)<=reach?add.slice(0,-1):add,false).length>2)this.finish(near(last,first)<=reach&&add.length>3?add.slice(0,-1):add);
    else if(all.length>24)throw Error("An outline has 24 corners at most. Close this one.");
    else{this.corners=all;this.open();}
    return s;
  }
  /** The top of the chosen arch, or of the next one. A plain rectangle on a wall becomes an arch with it. */
  get crown():ArchTop|undefined{
    const c=this.selection?.cut??this.drawn;
    if(!c)return this.mode==="Arch"?this.top:undefined;
    return isRound(c)?c.top:!flatFace(c.on)&&c.points.length===4&&straight(c)?"flat":undefined;
  }
  /** What the chosen shape becomes with another top. */
  topped(top:ArchTop):FaceCut|undefined{
    const c=this.selection?.cut??this.drawn;
    this.top=top;
    if(!c||!this.crown||this.crown===top)return;
    if(isRound(c))return withTop(c,top);
    const [u,v,U,V]=span(c);
    return {...archIn(c.on,[u,v],[U,V],top,c.depth),...(c.skins?{skins:c.skins}:{})};
  }
  /** Puts the drawing tool away. A chosen shape stays chosen. */
  stow(){
    if(this.selection&&!this.drag)this.mode=undefined;else this.cancel();
  }
  /** Shift is this pen's own while it is over a dot or an outline is open. */
  get shifts(){return roundShapes.open&&(!!this.over||this.mode==="Outline"&&!!this.corners.length);}
}
