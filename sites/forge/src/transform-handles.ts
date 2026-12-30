import { precision, precisionWords, Travel } from "./ux-precision.js";
import * as T from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {viewCentre} from "./editor-eye.js";

export type Operation="x"|"y"|"z"|"turn"|"size";
/** Shapes also lean, about their own X and Z. */
export type Grip=Operation|"leanx"|"leanz";
export type Subject={
  parent:T.Object3D;
  center:T.Vector3;
  extent:T.Vector3;
  yaw:number;
  /** Vertical distance from the pivot to the centre of the outline, in metres. */
  rise?:number;
  basis?:number;
  /** Available translations, yaw, uniform scale, and leaning about X and Z (u and v). */
  axes:string;
  step:number;
  angle:number;
  /** Scenery uses a screen-facing height grip and the yaw ring together. */
  heightDot?:boolean;
  commit:(op:Operation,value:number)=>void;
  preview?:(op:Operation,value:number)=>void;
  /** Two more rings, turned by `yaw`. `pose`: how the thing stands now. */
  lean?:{yaw:number;pose:T.Quaternion;commit:(axis:"x"|"z",degrees:number)=>void;preview:(axis:"x"|"z",degrees:number)=>void};
  restore?:()=>void;
};
export function allows(axes:string,op:Grip){
  return axes.includes(op==="turn"?"r":op==="size"?"s":op==="leanx"?"u":op==="leanz"?"v":op);
}
/** What the small toolbar beside the axes chooses: one kind of grip at a time. */
export type TransformTool="move"|"scale"|"rotate";
export const transformTools:readonly TransformTool[]=["move","scale","rotate"];
const gripsOf={move:"xyz",scale:"s",rotate:"ruv"} as const;
/** The grips a selection has for this tool. */
export const gripsFor=(axes:string,tool:TransformTool)=>[...gripsOf[tool]].filter(a=>axes.includes(a)).join("");
/** The chosen tool, or the first one this selection can use: a sound can't be turned. */
export const usableTool=(axes:string,tool:TransformTool)=>[tool,...transformTools].find(t=>gripsFor(axes,t));
const axes=["x","y","z"] as const;
const colors={x:0xff6258,y:0x69eda5,z:0x56acff,turn:0xc69aff,size:0xffcc65,leanx:0xff6258,leanz:0x56acff};
const rings=["turn","leanx","leanz"] as const;
type Ring=typeof rings[number];
const isRing=(op:Grip):op is Ring=>op==="turn"||op==="leanx"||op==="leanz";
const unit=new T.Vector3(0,1,0);
const radius=1.22;
/** The part of an arrow that takes a press, and how far beside it one still does, in arrow lengths. */
const grab=[.36,1.03] as const,beside=.15;
/** Seen this nearly end-on (the sine of the angle), an arrow is gone, and up to the second it fades. */
const endOn=[.17,.34] as const;
/** The half of the ring behind the thing it turns. */
const behind=.3;
/** With three rings to choose from, how plainly the ones are seen that nothing points at. */
const waits=.45;
const neutral=(op:Grip)=>op==="size"?1:0;

// All grips share one draw. The arrows lie along the axes in space and the ring lies flat round the upright one, so each eye sees
// them where they are. Their pick tests are done on the centre lines.
function makeHandles(){
  const pieces:T.BufferGeometry[]=[];
  const spans=new Map<Grip,[number,number]>();
  let count=0;
  for(const op of [...axes,"turn","size","leanx","leanz"] as const){
    const add=(g:T.BufferGeometry)=>{
      const flat=g.index?g.toNonIndexed():g;
      flat.deleteAttribute("normal");flat.deleteAttribute("uv");
      const n=flat.attributes.position.count;
      flat.setAttribute("color",new T.Float32BufferAttribute(new Float32Array(4*n),4));
      pieces.push(flat);
      count+=n;
    };
    const first=count;
    if(isRing(op))add(new T.TorusGeometry(radius,.031,4,48).rotateX(Math.PI/2));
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
  private readonly spot=new T.Vector3();
  private readonly along=new T.Vector3();
  /** How plainly each arrow is to be seen: 0 where one looks along it. */
  private readonly clear={x:1,y:1,z:1};
  /** Radius reserved for the grips and their hit targets, in parent units. */
  get clearance(){return this.visible?this.span*1.55:0;}
  /** Position in arrow lengths from the center. */
  get corner(){return this.directions.size.clone().multiplyScalar(.84);}
  private readonly directions={x:new T.Vector3(),y:new T.Vector3(),z:new T.Vector3(),size:new T.Vector3()};
  private readonly last=new T.Vector3(Infinity,0,0);
  private readonly lastUp=new T.Vector3();
  private subject?:Subject;
  private over?:Grip;
  private active?:Grip;
  private owner?:number;
  private span=1;
  private value=0;
  private previous=0;
  private sweep=0;
  private travel?:Travel;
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
    // A hand turns a shape by itself. Three rings round it would only be in the way.
    if(this.xr&&s.lean)return this.byHand?"":tool?gripsFor(s.axes,tool):s.axes.replace(/[uv]/g,"");
    return tool?gripsFor(s.axes,tool):s.axes;
  }
  private xr=false;
  /** Whether a hand that takes the piece turns it with the wrist. */
  get byHand(){return this.xr&&!!this.subject?.lean&&this.usable==="rotate";}
  private readonly held=new T.Quaternion();
  private readonly turned=new T.Quaternion();
  private inHand=false;
  /** Whether a hand is turning the piece now. */
  get turning(){return this.inHand&&this.dragging;}
  /** A hand takes the piece. `q`: how the hand is held, in the world. */
  take(q:T.Quaternion,id:number){
    if(!this.byHand||this.dragging)return false;
    this.held.copy(q).invert();
    this.owner=id;this.inHand=true;this.active=undefined;this.value=0;
    return true;
  }
  /** The hand is held another way. The strongest direction wins, and it takes a clearly stronger one to change it. */
  turnBy(q:T.Quaternion,id:number,fine=false){
    if(!this.owns(id)||!this.turning)return;
    const s=this.subject!,d=this.turned.copy(q).multiply(this.held);
    if(d.w<0)d.set(-d.x,-d.y,-d.z,-d.w);
    const sine=Math.hypot(d.x,d.y,d.z),by=sine<1e-6?0:2*Math.atan2(sine,d.w)*180/Math.PI/sine;
    s.parent.getWorldQuaternion(this.q).invert();
    this.a.set(d.x,d.y,d.z).multiplyScalar(by).applyQuaternion(this.q);
    const about=(op:Ring)=>this.b.copy(unit).applyQuaternion(this.ringTurn(op)).dot(this.a);
    let op=this.active as Ring|undefined,most=op?Math.abs(about(op))*1.4:5;
    for(const ring of rings){const n=Math.abs(about(ring));if(n>most){most=n;op=ring;}}
    if(!op)return;
    const step=fine?1:s.angle,value=Math.round(about(op)/step)*step||0;
    if(op===this.active&&value===this.value)return;
    this.active=op;this.value=value;
    this.guide!.visible=true;
    this.preview();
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
    if(xr!==this.xr){this.xr=xr;this.last.x=Infinity;}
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
    for(const axis of axes){
      const dir=this.directions[axis].set(0,0,0);
      dir[axis]=1;
      if(subject.basis)dir.applyAxisAngle(unit,subject.basis);
      this.clear[axis]=T.MathUtils.smoothstep(Math.sqrt(Math.max(0,1-dir.dot(this.normal)**2)),...endOn);
    }
    // The scale cube belongs to no axis: it stands in a free corner of the screen. So does the height dot, straight up where that is free.
    const grips=this.grips,cube=this.directions.size;
    let free=-1;
    // From above, up and down is what the screen shows as such.
    if(subject.heightDot){this.directions.y.copy(this.up);this.clear.y=1;}
    for(const [x,y] of [...(subject.heightDot?[[0,Math.SQRT2]]:[]),[1,1],[-1,1],[1,-1],[-1,-1]]){
      const at=this.a.copy(this.right).multiplyScalar(x).addScaledVector(this.up,y).multiplyScalar(Math.SQRT1_2*.84);
      let room=1;
      for(const axis of axes)if(allows(grips,axis)&&this.clear[axis]&&!(axis==="y"&&subject.heightDot)){
        // As the arrow lies on the screen.
        const tip=this.b.copy(this.directions[axis]).addScaledVector(this.normal,-this.directions[axis].dot(this.normal));
        const t=T.MathUtils.clamp(at.dot(tip)/tip.lengthSq(),0,1);
        room=Math.min(room,at.distanceTo(tip.multiplyScalar(t)));
      }
      if(room>free+.05){free=room;cube.copy(at).normalize();}
      if(free>.4)break;
    }
    if(subject.heightDot)this.dot ??= new T.SphereGeometry(.145,6,4).toNonIndexed().attributes.position;
    const {mesh,base,spans}=this.art;
    const pos=mesh.geometry.attributes.position;
    for(const [op,[from,end]] of spans){
      if(op==="x"||op==="z")this.q.setFromUnitVectors(unit,this.directions[op]);
      else if(isRing(op))this.q.copy(this.ringTurn(op));
      else this.q.identity();
      const enabled=allows(grips,op);
      for(let i=from;i<end;i++){
        const a=this.a.fromBufferAttribute(base,i);
        if(!enabled)a.setScalar(0);
        else if(op==="y" && subject.heightDot){
          if(i-from<this.dot!.count)a.fromBufferAttribute(this.dot!,i-from).addScaledVector(this.directions.size,.84);
          else a.setScalar(0);
        }
        else if(op==="size")a.addScaledVector(this.directions.size,.84);
        else a.applyQuaternion(this.q);
        pos.setXYZ(i,a.x,a.y,a.z);
      }
    }
    pos.needsUpdate=true;
    this.paint();
  }
  /** How the level ring is turned to become this one, and the line it turns about. */
  private ringTurn(op:Ring){
    const q=this.ringPose;
    if(op==="turn")return q.identity();
    q.setFromAxisAngle(unit,this.subject?.lean?.yaw??0);
    return q.multiply(this.ringTip.setFromUnitVectors(unit,this.around.set(op==="leanx"?1:0,0,op==="leanz"?1:0)));
  }
  private readonly ringPose=new T.Quaternion();
  private readonly ringTip=new T.Quaternion();
  private readonly around=new T.Vector3();
  private readonly pivot=new T.Vector3();
  private paint(){
    const three=allows(this.grips,"leanx");
    const colorsOut=this.art!.mesh.geometry.attributes.color;
    for(const [op,[from,to]] of this.art!.spans){
      const c=this.tint.setHex(op===this.over?0xffffff:colors[op]),base=this.art!.base;
      const clear=op==="x"||op==="y"||op==="z"?this.clear[op]:1;
      // Seen from inside the ring's own plane, where its level half in front lies.
      const from2=isRing(op)?this.a.copy(this.normal).applyQuaternion(this.ringTurn(op).invert()):this.a,shown=three&&isRing(op)&&op!==this.over?waits:1;
      for(let i=from;i<to;i++)colorsOut.setXYZW(i,c.r,c.g,c.b,isRing(op)
        ? shown*T.MathUtils.lerp(behind,1,T.MathUtils.smoothstep(base.getX(i)*from2.x+base.getZ(i)*from2.z,-.12,.12)) : clear);
    }
    colorsOut.needsUpdate=true;
  }
  private project(ray:T.Ray){
    this.ray.copy(ray).applyMatrix4(this.inverse);
    return this.ray.intersectPlane(this.plane,this.at);
  }
  /** A drag along a line in space: on the plane through it that faces the viewer most. So what was taken stays under the pointer. */
  private follow(direction:T.Vector3){
    this.along.copy(direction);
    this.a.copy(this.normal).addScaledVector(direction,-this.normal.dot(direction)).normalize();
    this.plane.setFromNormalAndCoplanarPoint(this.a,this.start);
  }
  /** Whether the ring is seen from its side, where the pointer says how far along it goes and no longer which way. */
  private edge=false;
  point(ray:T.Ray,id:number,down=false){
    const target=this.subject;
    if(!target||!this.visible||this.dragging)return false;
    this.ray.copy(ray).applyMatrix4(this.inverse);
    let hit:Grip|undefined,best=Infinity;
    const grips=this.grips,{center}=target,span=this.span;
    const near=(op:Grip,from:T.Vector3,to:T.Vector3,reach:number)=>{
      const d=Math.sqrt(Math.max(0,this.ray.distanceSqToSegment(from,to,this.along)))/span;
      if(d<reach&&d/reach<best){best=d/reach;hit=op;this.start.copy(this.along);}
      return d<reach;
    };
    for(const axis of axes){
      if(!allows(grips,axis)||this.clear[axis]<.5||(axis==="y"&&target.heightDot))continue;
      const dir=this.directions[axis];
      near(axis,this.a.copy(center).addScaledVector(dir,grab[0]*span),this.b.copy(center).addScaledVector(dir,grab[1]*span),beside);
    }
    const corner=target.heightDot?"y":"size";
    if(allows(grips,corner)){
      this.a.copy(center).addScaledVector(this.directions.size,.84*span);
      near(corner,this.a,this.a,.18);
    }
    for(const ring of rings)if(allows(grips,ring)){
      const pose=this.ringTurn(ring);
      // From the side one ray meets the ring twice. The half in front is the bright one, so it is the one that is meant.
      const at=(n:number,v:T.Vector3)=>v.set(Math.cos(n*Math.PI/24),0,Math.sin(n*Math.PI/24)).applyQuaternion(pose);
      const half=(front:boolean)=>{
        let met=false;
        for(let i=0;i<48;i++)if((at(i+.5,this.a).dot(this.normal)>=0)===front)
          met=near(ring,at(i,this.a).multiplyScalar(radius*span).add(center),at(i+1,this.b).multiplyScalar(radius*span).add(center),.123)||met;
        return met;
      };
      if(!half(true))half(false);
    }
    if(this.over!==hit){this.over=hit;this.paint();}
    if(!hit)return false;
    if(down){
      this.active=hit;this.owner=id;
      this.value=neutral(hit);this.sweep=0;
      this.travel=precision.enabled?(hit==="size"?new Travel(-95,900):new Travel()):undefined;
      this.edge=false;
      if(isRing(hit)){
        const pivot=this.pivot.copy(unit).applyQuaternion(this.ringTurn(hit));
        this.plane.setFromNormalAndCoplanarPoint(pivot,center);
        this.edge=Math.abs(this.normal.dot(pivot))<.2||!this.project(ray);
        if(this.edge){
          this.spot.subVectors(this.start,center).projectOnPlane(pivot).normalize();
          this.follow(this.spot.cross(pivot).negate());
        }
      }else if(hit==="size"){
        this.along.copy(this.directions.size);
        this.plane.setFromNormalAndCoplanarPoint(this.normal,this.start);
      }else this.follow(this.directions[hit]);
      this.previous=this.edge?0:this.bearing();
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
    // As a turn round the upright axis counts, from wherever one looks.
    this.a.subVectors(this.at,this.subject!.center);
    if(this.active&&isRing(this.active))this.a.applyQuaternion(this.ringTurn(this.active).invert());
    return Math.atan2(-this.a.z,this.a.x);
  }
  move(ray:T.Ray,id:number,fine=false){
    if(!this.owns(id)||!this.project(ray))return;
    const op=this.active!,s=this.subject!,delta=this.b.subVectors(this.at,this.start);
    let value:number;
    if(isRing(op)){
      if(this.edge)this.sweep=delta.dot(this.along)/(radius*this.span);
      else{
        if(this.at.distanceToSquared(s.center)<this.span*this.span*.04)return;
        const angle=this.bearing(),d=angle-this.previous;
        this.sweep+=Math.atan2(Math.sin(d),Math.cos(d));this.previous=angle;
      }
      const step=fine?1:s.angle;
      const degrees=this.sweep*180/Math.PI;
      value=(this.travel?this.travel.step(degrees,fine,s.angle):Math.round(degrees/step)*step)%360;
    }else{
      const projected=delta.dot(this.along);
      if(this.travel)value=op==="size"?(100+this.travel.step(projected/this.span*100,fine,5))/100:this.travel.step(projected*1000,fine,s.step);
      else if(op==="size")value=T.MathUtils.clamp(Math.round((1+projected/this.span)*(fine?100:20))/(fine?100:20),.05,10);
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
    g.rotation.set(0,s.yaw+(op==="turn"?v*Math.PI/180:0),0);
    if(s.lean){
      g.quaternion.copy(s.lean.pose);
      if(isRing(op))g.quaternion.premultiply(this.q.setFromAxisAngle(this.a.copy(unit).applyQuaternion(this.ringTurn(op)),v*Math.PI/180));
    }
    this.hint=isRing(op)?(op==="turn"?"Turn ":"Lean ")+v+"°":op==="size"?"Scale "+Math.round(v*100)+"%":op.toUpperCase()+" "+v/1000+" m";
    if(this.travel)this.hint=isRing(op)?(op==="turn"?"Turn ":"Lean ")+precisionWords(v,"°"):
      op==="size"?"Scale "+precisionWords(Math.round(v*100),"%")+(v===.05?" min":v===10?" max":""):
      op.toUpperCase()+" "+precisionWords(v," mm");
    this.readout();
    if(op==="leanx"||op==="leanz")s.lean?.preview(op==="leanx"?"x":"z",v);
    else s.preview?.(op,v);
  }
  end(id:number,cancel=false){
    if(!this.owns(id))return;
    const op=this.active,s=this.subject!,v=this.value;
    this.active=undefined;this.owner=undefined;this.inHand=false;this.hint="";
    this.over=undefined;this.paint();
    this.guide!.visible=false;
    if(this.reading)this.reading.visible=false;
    this.root.position.copy(s.center);
    if(!op||cancel||v===neutral(op))s.restore?.();
    else if(op==="leanx"||op==="leanz")s.lean?.commit(op==="leanx"?"x":"z",v);
    else s.commit(op,v);
  }
  cancel(){if(this.owner!==undefined)this.end(this.owner,true);}
}
