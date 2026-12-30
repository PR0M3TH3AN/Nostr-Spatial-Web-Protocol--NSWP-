import { DoubleSide, Mesh, MeshBasicMaterial, ShapeUtils, Vector2, BufferGeometry, Float32BufferAttribute, LineBasicMaterial, LineSegments, Plane, Vector3, type Ray } from "three";
import { buildEnabled } from "./build-mode.js";
import { faceCuts } from "./new-kinds.js";
import { isRound, limits, flatFace, movedCut, readCuts, rimOf, straight, type FaceCut, type CutFace } from "./voxel/face-cuts.js";
import { toPlan } from "./voxel/frame.js";
import type { Point } from "./voxel/sketch.js";
import type { Block, Studio } from "./voxel/studio.js";

type Mode="Rectangle"|"Outline";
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
export class FacePen {
  mode?:Mode|"Pull";
  private drag?:"draw"|"depth"|"move"|"edge";
  private edge=0;
  private along=new Vector3();
  private initial=0;
  private depthAxis?:"along"|"vertical";
  private selection?:{room:number;index:number;cut:FaceCut};
  get selected(){return this.selection;}
  get editing(){return this.mode || this.drag;}
  private pending?:{room:number;index:number;cut:FaceCut};
  sync(b?:Block,room?:number){
    const keep=this.pending??this.selection;
    this.pending=undefined;
    if(!keep)return;
    const cut=b?.cuts?.[keep.index];
    if(!b||!cut||keep.room!==room||JSON.stringify(cut)!==JSON.stringify(keep.cut))return this.cancel();
    if(this.face?.b!==b)this.select(b,room!,keep.index);
  }
  select(b:Block,room:number,index:number,at?:Vector3){
    this.cancel();
    const cut=b.cuts![index],{on,depth}=cut,{points}=rimOf(cut);
    this.selection={room,index,cut};
    this.face={b,index:room,on,grid:50};
    this.points=points;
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
  pull(){
    if(!this.selection||!this.face)return;
    this.mode="Pull";
    this.initial=this.depth;
  }
  private face?:{b:Block;index:number;on:CutFace;grid:number};
  private path:Point[]=[];
  private points:Point[]=[];
  private plane=new Plane();
  private start=new Vector3();
  private up=new Vector3();
  private depth=0;
  private outside=false;
  readonly mesh=new LineSegments(new BufferGeometry(),new LineBasicMaterial({color:0x54ffcb,depthTest:false,transparent:true}));
  private attribute=new Float32BufferAttribute(new Float32Array(26*6*3),3);
  readonly body=new Mesh(new BufferGeometry(),new MeshBasicMaterial({side:DoubleSide,transparent:true,opacity:.19,depthTest:false,depthWrite:false}));
  private fill=new Float32BufferAttribute(new Float32Array(26*12*3),3);
  constructor(){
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
    const {face,mode,selection,points,depth,initial}=this;
    if(!mode&&!selection)return;
    const plane=this.plane.clone();
    return (b:Block,room:number)=>{
      if(face && room!==face.index)return false;
      if(selection){
        const cut=b.cuts?.[selection.index];
        if(!cut || JSON.stringify(cut)!==JSON.stringify(selection.cut))return false;
        this.select(b,room,selection.index);
        if(mode==="Pull")this.pull();
      }else{
        this.mode=mode;
        if(face){
          this.face={...face,b};
          this.plane.copy(plane);
          this.points=points;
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
    if(!this.mode)return this.selection?"Drag the middle to move · Drag edge to resize · Surfaces to pull again":undefined;
    if(this.outside)return "Outside the face · Release to cancel";
    return this.face&&this.drag!=="draw"?"Drag up to pull out · Down to cut in · Keep going to cut through · Esc cancels":
      "Draw "+(this.mode==="Rectangle"?"a rectangle":"a stepped outline")+" on an inside face · Esc cancels";
  }
  get size(){
    if(!this.face||!this.points.length)return "";
    const span=(k:number)=>{const a=this.points.map(p=>p[k]);return (Math.max(...a)-Math.min(...a))/1000;};
    const {b,on}=this.face;
    return span(0)+" × "+span(1)+" m"+(this.depth?" · "+this.depth/1000+" m"+(this.depth===-limits(b,on).thickness?" through":""):"");
  }
  cancel(){
    this.selection=this.pending=undefined;this.initial=0;this.body.visible=false;
    this.mode=this.drag=this.face=undefined;
    this.mesh.visible=this.outside=false;
    this.path=[];this.points=[];this.depth=0;
  }
  arm(mode:Mode){this.cancel();if(faceCuts.open)this.mode=mode;}
  project(ray:Ray,at:Vector3){
    if(!this.face||!this.editing)return;
    const hit=ray.intersectPlane(this.plane,at);
    if(!hit && this.drag==="depth")return at.copy(this.start).addScaledVector(this.up,(this.depth-this.initial)/1000);
    if(!hit)this.outside=true;
    return hit;
  }
  begin(s:Studio,index:number,on:CutFace|undefined,at:Vector3,grid:number,up:Vector3,view:Vector3){
    const b=s.blocks[index];
    if(!this.mode||!faceCuts.open||b?.type!=="room"||b.sketch||b.loft){this.cancel();return false;}
    if(this.face){
      if(this.face.b!==b){this.cancel();return false;}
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
    this.outside=this.drag==="draw"&&(x<t-1||y<a-1||x>u-t+1||y>v-a+1);
    if(this.drag==="depth"){
      const delta=at.clone().sub(this.start),vertical=delta.dot(this.up),along=delta.dot(this.along);
      if(!this.depthAxis){
        if(delta.lengthSq()<.02**2)return;
        this.depthAxis=Math.abs(along)>Math.abs(vertical)?"along":"vertical";
      }
      const d=this.depthAxis==="along"?along:vertical;
      const max=Math.min(3000,flatFace(on)?b.h-50:(on.endsWith("X")?b.w:b.d)-2*t-50);
      this.depth=Math.max(-thickness,Math.min(max,this.initial+Math.round(d*40)*25));
    }else if(this.drag==="move"||this.drag==="edge"){
      const from=localPoint(b,on,this.start),delta=[x,y].map((v,k)=>Math.round((v-from[k])/grid)*grid);
      const ps=rimOf(this.selection!.cut).points,i=this.edge,j=(i+1)%ps.length;
      this.points=ps.map((p,n)=>{
        const q:Point=[...p];
        for(const k of [0,1])if(this.drag==="move"||((n===i||n===j)&&ps[i][k]===ps[j][k]))q[k]+=delta[k];
        return q;
      });
    }else{
      const p:Point=[snap(x,t,u-t,grid),snap(y,a,v-a,grid)];
      if(!this.path.length)this.path=[p];
      if(this.mode==="Rectangle")this.points=rectangle(...this.path[0],...p);
      else{
        if(this.path.length<=24)bend(this.path,p);
        this.points=this.path.slice();
        bend(this.points,this.path[0]);
        if(this.points.length>1)this.points.pop();
      }
    }
    this.preview();
  }
  private room(points:number){
    if(this.attribute.count>=points*6)return;
    this.attribute=new Float32BufferAttribute(new Float32Array(points*6*3),3);
    this.fill=new Float32BufferAttribute(new Float32Array(points*12*3),3);
    this.mesh.geometry.setAttribute("position",this.attribute);
    this.body.geometry.setAttribute("position",this.fill);
  }
  private preview(){
    const {b,on}=this.face!,ps=this.points;
    this.room(ps.length);
    let n=0;
    const add=(p:Point,d:number)=>{const v=world(b,on,p,d);this.attribute.setXYZ(n++,v.x,v.y,v.z);};
    ps.forEach((p,i)=>{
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
  }
  release(s:Studio){
    const f=this.face;
    const {mode}=this,drawn=this.drag==="draw";
    // In Build the drawing tool stays in hand, or the next drag would move the room.
    const again=()=>{this.cancel();if(buildEnabled&&drawn&&mode&&mode!=="Pull")this.arm(mode);return this.mode;};
    if(this.outside||!f||s.blocks[f.index]!==f.b||this.points.length<4||buildEnabled&&drawn&&new Set(this.points.map(String)).size<4){
      if(again())throw Error("Nothing was drawn. Drag out a shape inside one face.");
      return s;
    }
    if(drawn){
      try{readCuts({...f.b,cuts:[{on:f.on,points:this.points,depth:-1}]});}
      catch(e){again();throw e;}
      this.drag=undefined;
      return s;
    }
    const sel=this.selection,old=sel&&rimOf(sel.cut).points[0];
    const cut:FaceCut=!sel||!isRound(sel.cut)&&straight(sel.cut)?{...sel?.cut,on:f.on,points:this.points,depth:this.depth}:
      {...movedCut(sel.cut,this.points[0][0]-old![0],this.points[0][1]-old![1]),depth:this.depth};
    if(!cut.depth || sel && JSON.stringify(sel.cut)===JSON.stringify(cut)){
      if(sel)this.select(f.b,f.index,sel.index);else this.cancel();
      return s;
    }
    const next=structuredClone(s),b=next.blocks[f.index];
    if(sel)changeCut(b,sel.index,cut);else putCut(b,cut);
    this.cancel();
    this.pending={room:f.index,index:sel?.index??b.cuts!.length-1,cut};
    return next;
  }
}
