import { BufferGeometry, Float32BufferAttribute, LineBasicMaterial, LineSegments, Plane, Vector3, type Ray } from "three";
import { faceCuts } from "./new-kinds.js";
import { limits, flatFace, readCuts, type FaceCut, type CutFace } from "./voxel/face-cuts.js";
import { toPlan } from "./voxel/frame.js";
import type { Point } from "./voxel/sketch.js";
import type { Block, Studio } from "./voxel/studio.js";

type Mode="Rectangle"|"Outline";
export function rectangle(x:number,y:number,X:number,Y:number):Point[]{return [[x,y],[X,y],[X,Y],[x,Y]];}
export function putCut(b:Block,cut:FaceCut){
  if(!faceCuts.open)throw Error("Drawing on a face isn't open in this build.");
  b.cuts=[...(b.cuts??[]),cut];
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
  mode?:Mode;
  private drag?:"draw"|"depth";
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
  constructor(){
    this.mesh.geometry.setAttribute("position",this.attribute);
    this.mesh.visible=this.mesh.frustumCulled=false;
    this.mesh.renderOrder=1000;
  }
  get drawing(){return !!this.drag;}
  get hint(){
    if(!this.mode)return;
    if(this.outside)return "Outside the face · Release to cancel";
    return this.face&&this.drag!=="draw"?"Drag up to pull out · Down to cut in or through · Esc cancels":
      "Draw "+(this.mode==="Rectangle"?"a rectangle":"a stepped outline")+" on an inside face · Esc cancels";
  }
  get size(){
    if(!this.face||!this.points.length)return "";
    const span=(k:number)=>{const a=this.points.map(p=>p[k]);return (Math.max(...a)-Math.min(...a))/1000;};
    const {b,on}=this.face;
    return span(0)+" × "+span(1)+" m"+(this.depth?" · "+this.depth/1000+" m"+(this.depth===-limits(b,on).thickness?" through":""):"");
  }
  cancel(){
    this.mode=this.drag=this.face=undefined;
    this.mesh.visible=this.outside=false;
    this.path=[];this.points=[];this.depth=0;
  }
  arm(mode:Mode){this.cancel();if(faceCuts.open)this.mode=mode;}
  project(ray:Ray,at:Vector3){
    if(!this.face)return;
    const hit=ray.intersectPlane(this.plane,at);
    if(!hit)this.outside=true;
    return hit;
  }
  begin(s:Studio,index:number,on:CutFace|undefined,at:Vector3,grid:number,up:Vector3){
    const b=s.blocks[index];
    if(!this.mode||!faceCuts.open||b?.type!=="room"||b.sketch||b.loft){this.cancel();return false;}
    if(this.face){
      if(this.face.b!==b){this.cancel();return false;}
      this.drag="depth";this.start.copy(at);
      this.up.copy(flatFace(this.face.on)?up:new Vector3(0,1,0)).normalize();
    }else{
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
    this.outside=x<t-1||y<a-1||x>u-t+1||y>v-a+1;
    if(this.drag==="depth"){
      const d=at.clone().sub(this.start).dot(this.up)*1000;
      this.depth=Math.max(-thickness,Math.min(3000,Math.round(d/25)*25));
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
  private preview(){
    const {b,on}=this.face!,ps=this.points;
    let n=0;
    const add=(p:Point,d:number)=>{const v=world(b,on,p,d);this.attribute.setXYZ(n++,v.x,v.y,v.z);};
    ps.forEach((p,i)=>{
      const q=ps[(i+1)%ps.length];
      add(p,0);add(q,0);
      if(this.depth){add(p,this.depth);add(q,this.depth);add(p,0);add(p,this.depth);}
    });
    this.attribute.needsUpdate=true;
    this.mesh.material.color.setHex(this.outside?0xff5544:this.depth<0?0xffb455:0x54ffcb);
    this.mesh.geometry.setDrawRange(0,n);this.mesh.visible=true;
  }
  release(s:Studio){
    const f=this.face;
    if(this.outside||!f||s.blocks[f.index]!==f.b||this.points.length<4){this.cancel();return s;}
    if(this.drag==="draw"){
      try{readCuts({...f.b,cuts:[{on:f.on,points:this.points,depth:-1}]});}
      catch(e){this.cancel();throw e;}
      this.drag=undefined;
      return s;
    }
    const next=structuredClone(s);
    if(this.depth)putCut(next.blocks[f.index],{on:f.on,points:this.points,depth:this.depth});
    const changed=!!this.depth;this.cancel();
    return changed?next:s;
  }
}
