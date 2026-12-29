import * as T from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {viewCentre} from "./editor-eye.js";

export type Operation="x"|"y"|"z"|"turn"|"size";
export type Subject={
  parent:T.Object3D;
  center:T.Vector3;
  extent:T.Vector3;
  yaw:number;
  /** Vertical distance from the pivot to the centre of the outline, in metres. */
  rise?:number;
  basis?:number;
  /** Available translations, yaw and uniform scale. */
  axes:string;
  step:number;
  angle:number;
  /** Scenery uses a screen-facing height grip and the yaw ring together. */
  heightDot?:boolean;
  commit:(op:Operation,value:number)=>void;
  preview?:(op:Operation,value:number)=>void;
  restore?:()=>void;
};
export function allows(axes:string,op:Operation){
  return axes.includes(op==="turn"?"r":op==="size"?"s":op);
}
/** What the small toolbar beside the axes chooses: one kind of grip at a time. */
export type TransformTool="move"|"scale"|"rotate";
export const transformTools:readonly TransformTool[]=["move","scale","rotate"];
const gripsOf={move:"xyz",scale:"s",rotate:"r"} as const;
/** The grips a selection has for this tool. */
export const gripsFor=(axes:string,tool:TransformTool)=>[...gripsOf[tool]].filter(a=>axes.includes(a)).join("");
/** The chosen tool, or the first one this selection can use: a sound can't be turned. */
export const usableTool=(axes:string,tool:TransformTool)=>[tool,...transformTools].find(t=>gripsFor(axes,t));
const axes=["x","y","z"] as const;
const spokes=[...axes,"size"] as const;
const colors={x:0xff6258,y:0x69eda5,z:0x56acff,turn:0xc69aff,size:0xffcc65};
const unit=new T.Vector3(0,1,0);
const radius=1.22;
const neutral=(op:Operation)=>op==="size"?1:0;

// All five grips share one draw. Their pick tests are done on the projected
// centre lines, independent of which triangles the selection's LOD kept.
function makeHandles(){
  const pieces:T.BufferGeometry[]=[];
  const spans=new Map<Operation,[number,number]>();
  let count=0;
  for(const op of [...axes,"turn","size"] as const){
    const add=(g:T.BufferGeometry)=>{
      const flat=g.index?g.toNonIndexed():g;
      flat.deleteAttribute("normal");flat.deleteAttribute("uv");
      const n=flat.attributes.position.count;
      flat.setAttribute("color",new T.Float32BufferAttribute(new Float32Array(3*n),3));
      pieces.push(flat);
      count+=n;
    };
    const first=count;
    if(op==="turn")add(new T.TorusGeometry(radius,.031,4,36));
    else if(op==="size")add(new T.BoxGeometry(.24,.24,.24));
    else{
      add(new T.CylinderGeometry(.029,.029,.55,7).translate(0,.485,0));
      add(new T.ConeGeometry(.108,.285,9).translate(0,.89,0));
    }
    spans.set(op,[first,count]);
  }
  const geometry=mergeGeometries(pieces)!;
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,depthTest:false,depthWrite:false,transparent:true,toneMapped:false}));
  mesh.renderOrder=28;mesh.frustumCulled=false;mesh.name="forge-transform";
  mesh.raycast=()=>{};
  return {mesh,spans,base:geometry.attributes.position.clone()};
}

export class TransformHandles {
  readonly root=new T.Group();
  private dot?:T.BufferAttribute | T.InterleavedBufferAttribute;
  private art?:ReturnType<typeof makeHandles>;
  private reading?:T.Sprite;
  private label?:CanvasRenderingContext2D;
  private guide?:T.LineSegments<T.EdgesGeometry,T.LineBasicMaterial>;
  private readonly a=new T.Vector3();
  private readonly b=new T.Vector3();
  private readonly up=new T.Vector3();
  private readonly right=new T.Vector3();
  private readonly normal=new T.Vector3();
  private readonly eye=new T.Vector3();
  private readonly q=new T.Quaternion();
  private readonly tint=new T.Color();
  private readonly ray=new T.Ray();
  private readonly inverse=new T.Matrix4();
  private readonly plane=new T.Plane();
  private readonly at=new T.Vector3();
  private readonly start=new T.Vector3();
  private readonly directions={x:new T.Vector3(),y:new T.Vector3(),z:new T.Vector3(),size:new T.Vector3()};
  private readonly last=new T.Vector3(Infinity,0,0);
  private readonly lastUp=new T.Vector3();
  private subject?:Subject;
  private over?:Operation;
  private active?:Operation;
  private owner?:number;
  private span=1;
  private value=0;
  private previous=0;
  private sweep=0;
  hint="";
  /** Grips of one tool only. Undefined shows every grip at once, as a headset does until one is chosen there. */
  private only?:TransformTool;
  get grip(){return this.only;}
  set grip(next:TransformTool|undefined){
    if(next===this.only)return;
    this.cancel();
    this.only=next;
    this.over=undefined;
    if(this.art)this.paint();
    this.last.x=Infinity;
  }
  /** The tool whose grips this selection shows now. */
  get usable(){return this.subject&&this.only?usableTool(this.subject.axes,this.only):undefined;}
  private get grips(){
    const s=this.subject;
    if(!s)return "";
    if (s.heightDot) return s.axes;
    const tool=this.usable;
    return tool?gripsFor(s.axes,tool):s.axes;
  }
  constructor(){this.root.visible=false;this.root.name="forge-transform-overlay";}
  get xrOwner(){return this.owner!==undefined&&this.owner<0;}
  get dragging(){return this.owner!==undefined;}
  owns(id:number){return this.owner===id;}
  get hovering(){return this.visible?this.over:undefined;}
  get visible(){return this.root.visible;}
  get source(){return this.subject;}
  show(subject:Subject|undefined,camera:T.Camera,xr:boolean){
    if(subject!==this.subject){
      this.cancel();
      this.subject=subject;
      this.over=undefined;
      if(this.art)this.paint();
      this.last.x=Infinity;
      this.root.visible=false;
    }
    if(!subject||this.dragging)return;
    const {parent,center}=subject;
    if(!this.art){
      this.art=makeHandles();
      this.paint();
      this.guide=new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry()),new T.LineBasicMaterial({color:0xffedb6,depthTest:false,depthWrite:false,transparent:true,opacity:.86}));
      this.guide.renderOrder=27;
      this.guide.visible=false;
      this.root.add(this.art.mesh,this.guide);
    }
    if(this.root.parent!==parent)parent.add(this.root);
    parent.updateWorldMatrix(true,false);
    this.inverse.copy(parent.matrixWorld).invert();
    viewCentre(camera,this.eye);
    this.eye.applyMatrix4(this.inverse);
    this.normal.subVectors(this.eye,center);
    const distance=this.normal.length();
    this.root.visible=distance>.0001 && Number.isFinite(distance);
    if(!this.root.visible)return;
    this.normal.normalize();
    const view=(camera as T.ArrayCamera).cameras?.[0]??camera;
    if(this.a.setFromMatrixColumn(view.matrixWorld,2).transformDirection(this.inverse).dot(this.normal)<=0){
      this.root.visible=false;
      return;
    }
    this.up.setFromMatrixColumn(view.matrixWorld,1).transformDirection(this.inverse);
    this.right.crossVectors(this.up,this.normal).normalize();
    this.up.crossVectors(this.normal,this.right);
    this.span=distance*(xr?.085:.165/Math.max(.65,Math.abs(camera.projectionMatrix.elements[5])));
    this.root.position.copy(center);
    this.art.mesh.scale.setScalar(this.span);
    if(this.last.distanceToSquared(this.normal)<.0001&&this.lastUp.distanceToSquared(this.up)<.0001)return;
    this.last.copy(this.normal);this.lastUp.copy(this.up);
    // Give a foreshortened axis a screen-space grip even looking straight down.
    for(const axis of axes){
      const dir=this.directions[axis].set(0,0,0);
      dir[axis]=1;
      if(subject.basis)dir.applyAxisAngle(unit,subject.basis);
      dir.addScaledVector(this.normal,-dir.dot(this.normal));
      if(dir.lengthSq()<.065)dir.copy(this.up).addScaledVector(this.right,-1);
      dir.normalize();
    }
    // Separate coincident projections and keep the scale cube in a free quadrant.
    const placed=this.placed,grips=this.grips;
    placed.length=0;
    // Reserve the height dot first. At a quarter turn an axis can point straight up.
    if(subject.heightDot)placed.push(this.directions.y.copy(this.up));
    for(const op of spokes){
      if(!allows(grips,op) || (op==="y" && subject.heightDot))continue;
      const dir=this.directions[op];
      if(op==="size")dir.copy(this.right).add(this.up).normalize();
      for(let j=0;j<12&&placed.some(p=>p.dot(dir)>.77);j++)dir.applyAxisAngle(this.normal,Math.PI/6);
      placed.push(dir);
    }
    if(subject.heightDot)this.dot ??= new T.SphereGeometry(.145,6,4).toNonIndexed().attributes.position;
    const {mesh,base,spans}=this.art;
    const pos=mesh.geometry.attributes.position;
    for(const [op,[from,end]] of spans){
      if(op!=="turn"&&op!=="size")this.q.setFromUnitVectors(unit,this.directions[op]);
      const enabled=allows(grips,op);
      for(let i=from;i<end;i++){
        const a=this.a.fromBufferAttribute(base,i);
        if(!enabled)a.setScalar(0);
        else if(op==="y" && subject.heightDot){
          if(i-from<this.dot!.count)a.fromBufferAttribute(this.dot!,i-from).addScaledVector(this.up,.78);
          else a.setScalar(0);
        }
        else if(op==="turn")a.setScalar(0).addScaledVector(this.right,base.getX(i)).addScaledVector(this.up,base.getY(i)).addScaledVector(this.normal,base.getZ(i));
        else if(op==="size")a.addScaledVector(this.directions.size,.84);
        else a.applyQuaternion(this.q);
        pos.setXYZ(i,a.x,a.y,a.z);
      }
    }
    pos.needsUpdate=true;
  }
  private readonly placed:T.Vector3[]=[];
  private paint(){
    const colorsOut=this.art!.mesh.geometry.attributes.color;
    for(const [op,[from,to]] of this.art!.spans){
      const c=this.tint.setHex(op===this.over?0xffffff:colors[op]);
      for(let i=from;i<to;i++)colorsOut.setXYZ(i,c.r,c.g,c.b);
    }
    colorsOut.needsUpdate=true;
  }
  private project(ray:T.Ray){
    this.ray.copy(ray).applyMatrix4(this.inverse);
    return this.ray.intersectPlane(this.plane,this.at);
  }
  point(ray:T.Ray,id:number,down=false){
    const target=this.subject;
    if(!target||!this.visible||this.dragging)return false;
    this.plane.setFromNormalAndCoplanarPoint(this.normal,target.center);
    let hit:Operation|undefined;
    const grips=this.grips;
    if(this.project(ray)){
      const p=this.b.subVectors(this.at,target.center).divideScalar(this.span);
      if(allows(grips,"turn")&&Math.abs(p.length()-radius)<.123)hit="turn";
      let best=.18**2;
      for(const op of this.art!.spans.keys()){
        if(op==="turn"||!allows(grips,op))continue;
        const dir=this.directions[op];
        const reach=op==="size" ? .84 : op==="y" && target.heightDot ? .78 : T.MathUtils.clamp(p.dot(dir),.39,.95);
        const d=p.distanceToSquared(this.a.copy(dir).multiplyScalar(reach));
        if(d<best){best=d;hit=op;}
      }
    }
    if(this.over!==hit){this.over=hit;this.paint();}
    if(!hit)return false;
    if(down){
      this.active=hit;this.owner=id;
      this.value=neutral(hit);this.sweep=0;
      this.start.copy(this.at);
      this.previous=this.bearing();
      this.guide!.visible=!target.heightDot;
      this.preview();
    }
    return true;
  }
  /** Something else is under the pointer: nothing here stays lit. */
  leave(){
    if(!this.over||this.dragging)return;
    this.over=undefined;
    this.paint();
  }
  private bearing(){
    this.a.subVectors(this.at,this.subject!.center);
    return Math.atan2(this.a.dot(this.up),this.a.dot(this.right));
  }
  move(ray:T.Ray,id:number,fine=false){
    if(!this.owns(id)||!this.project(ray))return;
    const op=this.active!,s=this.subject!,delta=this.b.subVectors(this.at,this.start);
    let value:number;
    if(op==="turn"){
      if(this.at.distanceToSquared(s.center)<this.span*this.span*.04)return;
      const angle=this.bearing(),d=angle-this.previous;
      this.sweep+=Math.atan2(Math.sin(d),Math.cos(d));this.previous=angle;
      const step=fine?1:s.angle;
      value=Math.round(this.sweep*180/Math.PI/step)*step%360;
    }else{
      const projected=delta.dot(this.directions[op]);
      if(op==="size")value=T.MathUtils.clamp(Math.round((1+projected/this.span)*(fine?100:20))/(fine?100:20),.05,10);
      else{
        const step=fine?1:s.step;
        value=Math.round(projected*1000/step)*step;
      }
    }
    if(!Number.isFinite(value)||value===this.value)return;
    this.value=value;
    this.preview();
  }
  // One small reusable readout, uploaded only when a snapped value changes.
  private readout(){
    if(typeof document==="undefined")return;
    if(!this.label){
      const canvas=document.createElement("canvas");
      canvas.width=256;canvas.height=64;
      const ctx=canvas.getContext("2d");
      if(!ctx)return;
      this.label=ctx;
      const map=new T.CanvasTexture(canvas);
      map.colorSpace=T.SRGBColorSpace;map.generateMipmaps=false;map.minFilter=T.LinearFilter;
      this.reading=new T.Sprite(new T.SpriteMaterial({map,depthTest:false,depthWrite:false,toneMapped:false}));
      this.reading.raycast=()=>{};
      this.reading.renderOrder=29;
      this.root.add(this.reading);
    }
    const ctx=this.label,sprite=this.reading!;
    ctx.fillStyle="#182021";ctx.fillRect(0,0,256,64);
    ctx.font="bold 32px sans-serif";ctx.textAlign="center";ctx.fillStyle="#fff";
    ctx.fillText(this.hint,128,44,244);
    sprite.position.copy(this.up).multiplyScalar(this.span*1.59);
    sprite.scale.set(1.6,.4,1).multiplyScalar(this.span);
    sprite.material.map!.needsUpdate=true;sprite.visible=true;
  }
  private preview(){
    const op=this.active!,v=this.value,s=this.subject!,g=this.guide!;
    this.root.position.copy(s.center);
    if(op==="x"||op==="y"||op==="z"){
      const axis=this.a.set(0,0,0);
      axis[op]=1;
      if(s.basis)axis.applyAxisAngle(unit,s.basis);
      this.root.position.addScaledVector(axis,v/1000);
    }
    g.position.y=(s.rise??0)*(op==="size"?v:1);
    g.scale.copy(s.extent).multiplyScalar(op==="size"?v:1);
    g.rotation.y=s.yaw+(op==="turn"?v*Math.PI/180:0);
    this.hint=op==="turn"?"Turn "+v+"°":op==="size"?"Scale "+Math.round(v*100)+"%":op.toUpperCase()+" "+v/1000+" m";
    this.readout();
    s.preview?.(op,v);
  }
  end(id:number,cancel=false){
    if(!this.owns(id))return;
    const op=this.active!,s=this.subject!,v=this.value;
    this.active=undefined;this.owner=undefined;this.hint="";
    this.over=undefined;this.paint();
    this.guide!.visible=false;
    if(this.reading)this.reading.visible=false;
    this.root.position.copy(s.center);
    if(cancel||v===neutral(op))s.restore?.();
    else s.commit(op,v);
  }
  cancel(){if(this.owner!==undefined)this.end(this.owner,true);}
}
