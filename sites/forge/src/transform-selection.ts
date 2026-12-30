import { moveVan } from "./van-choice.js";
import { VAN, vanSize } from "./van-placement.js";
import {buildEnabled,buildMode} from "./build-mode.js";
import {anchorTransform} from "./build-anchor.js";
import { landscapeWriter } from "./landscape-writer.js";
import {treeGenWrite} from "./tree-tools.js";
import * as T from "three";
import type {Forge} from "./forge.js";
import {entrance} from "./entities.js";
import {specimenKey,type Plant,type Studio} from "./voxel/studio.js";
import {connected,rotate,toPlan,translate} from "./voxel/frame.js";
import {resize} from "./voxel/joints.js";
import {settle} from "./voxel/skins.js";
import {knots,reshape} from "./voxel/sketch.js";
import {copyChosen} from "./shape-tools.js";
import {sizeShape,standing,turnShape} from "./voxel/shape-edit.js";
import {boxOfPath,isPath,piecesOf,scalePath,type Rules} from "./voxel/long-path.js";
import {plantHeight} from "./growth.js";
import type {Operation,Subject} from "./transform-handles.js";
import {TransformHandles} from "./transform-handles.js";
import type {Site} from "./fx-data.js";

const wrap=(n:number)=>((n%360)+360)%360;
const rad=Math.PI/180;
const round=(n:number)=>Math.round(n)||0;
const xyz=(x:number,y:number,z:number)=>new T.Vector3(x,y,z).multiplyScalar(.001);
const size=(v:{w:number;h:number;d:number})=>xyz(v.w,v.h,v.d);
const all="xyzrs";
type Apply=(s:Studio,op:Operation,value:number)=>void;

export function transformBlock(s:Studio,index:number,op:Operation,v:number,rules:Omit<Rules,"like">={half:32000,tall:false,room:256}){
  const p=s.blocks[index];
  if(op==="turn")return rotate(s,index,(p.frame?.angle??0)-100*v);
  if(op==="x"||op==="z")return translate(s,index,op==="x"?v:0,op==="z"?v:0);
  if(op==="y"){
    for(const i of connected(s,index)){
      const b=s.blocks[i];
      b.y+=v;
      if(b.base && (b.base+=v)<=b.thickness)delete b.base;
      if(b.steps && (b.steps+=v)<100)delete b.steps;
    }
    return;
  }
  if(isPath(p))return scalePath(s,index,v,rules);
  if(p.shape){s.blocks[index]=sizeShape(p,{w:round(p.w*v),h:round(p.h*v),d:round(p.d*v)});return;}
  const x=p.x+p.w/2,z=p.z+p.d/2;
  let next={...p,w:round(p.w*v),h:round(p.h*v),d:round(p.d*v),thickness:T.MathUtils.clamp(round(p.thickness*v),100,500)};
  next.x=round(x-next.w/2);next.z=round(z-next.d/2);
  if(p.sketch){
    next=reshape(next,knots(p).map(([a,b])=>[round(x+(a-x)*v),round(z+(b-z)*v)]),
      p.sketch.width===undefined?undefined:round(p.sketch.width*v));
    if(p.sketch.grades)next.sketch!.grades=p.sketch.grades.map(h=>round(h*v));
  }
  resize(s,index,settle(p,next));
}

export function transformPlant(plants:Plant[],p:Plant,op:Operation,v:number){
  if(op==="size")p.scale=round((p.scale??100)*v);
  else if(op==="turn")p.turn=wrap((p.turn??0)+v);
  else if(op==="y")p.lift=(p.lift??0)+v;
  else{
    p.origin??=[p.x,p.z];
    p[op]+=v;
    if(p.x===p.origin[0]&&p.z===p.origin[1])delete p.origin;
    if(plants.some(q=>q!==p && (q.x===p.x&&q.z===p.z||specimenKey(q)===p.x*1048576+p.z)))
      throw Error("Another plant already uses this spot.");
  }
}

export function effectAxes(p:Site){
  if(p.kind==="Cable" && (p.pinA||p.pinB))return "";
  // An effect of the world's own can blow to one side or fall in a long strip. The built-in ones are the same all round.
  if(p.kind==="Emitter"&&p.own)return "xyzr";
  if(p.kind==="Emitter"||p.kind==="Sound")return "xyz";
  if(p.kind==="Paint"){
    if(p.studioFace)return "s";
    if(p.support)return (p.wallAngle===undefined?"xz":p.wallAngle%1800===0?"xy":"yz")+"s";
    return p.wallAngle===undefined?"xyzrs":"xyzs";
  }
  return ["Lamp","Gust","Probe"].includes(p.kind)?"xyzs":all;
}
export function transformEffect(p:Site,op:Operation,v:number){
  const offset=(a:number[])=>{
    if(op==="size")return a.map(n=>round(n*v));
    const c=Math.cos(v*rad),s=Math.sin(v*rad);
    return [round(c*a[0]+s*a[2]),a[1],round(c*a[2]-s*a[0])];
  };
  if(op==="x"||op==="y"||op==="z"){p[op]+=v;return;}
  if(p.kind==="Cable"){
    if(p.end)p.end=offset(p.end);
    if(p.second)p.second=offset(p.second);
    return;
  }
  if(p.kind==="Paint"&&p.path)p.path=p.path.map(offset);
  if(op==="turn"){p.yaw=wrap(p.yaw+v);return;}
  p.w=round(p.w*v);
  if(p.kind!=="Paint"){
    p.h=round(p.h*v);
    if(p.kind!=="Lamp"&&p.kind!=="Glass")p.d=round(p.d*v);
  }
}

/** Materialised Studio stamps live in millimetres on a part's face.
 * Scale offsets and paths with that copy, preserving the 30 mm surface gap. */
export function resizeCopy(s:Studio,index:number,copy:number,factor:number){
  const asset=s.models![index],pose=asset.poses[copy];
  const next=round(pose.scale*factor),k=next/pose.scale;
  for(const stamp of s.effects??[]){
    if(stamp.studioFace?.hash!==asset.hash||stamp.studioFace.copy!==copy)continue;
    const angle=stamp.wallAngle;
    const normal=angle===undefined?[0,1,0]:[Math.sin(angle*rad/10),0,Math.cos(angle*rad/10)];
    (["x","y","z"] as const).forEach((axis,i)=>{
      stamp[axis]=round(stamp[axis]*k+30*normal[i]*(1-k));
    });
    transformEffect(stamp,"size",k);
  }
  pose.scale=next;
}

// Resolve the immutable selection once. No LOD mesh references, per-frame
// scans of planted cells, or layout validation while the controller moves.
export function selection(f:Forge):Subject|undefined{
  const b=f.blockout,s=b.state,tool=b.tool,from=f.onScreen;
  const ground=(x:number,z:number)=>b.soil?.(x,z)??0;
  function subject(center:T.Vector3,extent:T.Vector3,axes:string,yaw:number,apply:Apply,rise=0,basis=0):Subject|undefined{
    if(!axes||!Number.isFinite(center.lengthSq()))return;
    return {center,extent,parent:f.group,axes,yaw,rise,basis,step:b.interval,angle:b.free?1:15,
      commit(op,value){
        // In co-op the world may have changed under the drag. It is worked out there, and told if it doesn't go.
        const team=!!f.team?.active;
        if((!team&&(b.state!==s||!f.ready))||f.playing||f.team?.outside||b.tool!==tool)return;
        try{
          const next=structuredClone(s);
          apply(next,op,value);
          if(buildEnabled&&b.building&&tool==="select")anchorTransform(s,next,buildMode(f).anchor);
          const road=b.selectedRoad,index=road?s.marks!.indexOf(road):-1;
          void f.change(next,undefined,team?from:undefined).then(()=>{
            if(index>=0&&b.state!==s&&b.tool===tool)b.resumeRoad(index);
          }).catch(e=>f.refuse(e.message));
        }catch(e){f.refuse((e as Error).message);}
      }};
  }
  // A placed model, chosen with Select or in the list of what moves.
  function copy(j:number,k:number){
    const a=s.models![j],pose=a.poses[k],matrix=f.objects?.placement(a.hash,k),box=f.objects?.frame?.(a.hash,k);
    const at=matrix?new T.Vector3().setFromMatrixPosition(matrix):xyz(pose.x,pose.y+(pose.liftMm??0),pose.z);
    return subject(at,box?.size??new T.Vector3().setScalar(pose.scale/200),all,pose.yaw*rad,(n,op,v)=>{
      const q=n.models![j].poses[k];
      if(op==="y"){q.liftMm=(q.liftMm??0)+v;if(!q.liftMm)delete q.liftMm;}
      else if(op==="turn")q.yaw=wrap(q.yaw+v);
      else if(op==="size"){
        const to=T.MathUtils.clamp(round(pose.scale*v),25,400);
        if(to===pose.scale)throw Error(v>1?"This model can't be larger.":"This model can't be smaller.");
        resizeCopy(n,j,k,to/pose.scale);
      }else{
        // What hangs on a wall, or stands on another model, keeps its height.
        const under=f.restsAt(q.x/1000,q.z/1000,q.y/1000),stood=under!==undefined&&Math.abs(under*1000-q.y)<150;
        q[op]+=v;
        if(!stood)return;
        // It stands on what is there: a step up, a slope, the floor below.
        const y=f.restsAt(q.x/1000,q.z/1000,q.y/1000);
        if(y!==undefined)q.y=round(y*1000);
      }
    },box?box.center.y-at.y:0);
  }
  if(tool==="select"&&b.selectedCopy){
    const c=b.copy!;
    if(c.hash===VAN){
      // It stands on its wheels and is as large as it is: along the ground and round, nothing else.
      const v=s.vans![c.copy],size=new T.Vector3(vanSize.x,vanSize.y,vanSize.z).divideScalar(1000);
      return subject(xyz(v.x,v.y,v.z),size,"xzr",v.yaw*rad,(n,op,by)=>moveVan(f,n,c.copy,op==="turn"?{yaw:v.yaw+by}:{[op]:v[op as "x"|"z"]+by}),vanSize.y/2000);
    }
    return copy(s.models!.findIndex(a=>a.hash===c.hash),c.copy);
  }
  if(tool==="select"||tool==="light"){
    const i=b.pick?.index,light=b.selectedLight,p=b.selectedBlock;
    if(i===undefined)return;
    if(light){
      const y=light.aboveSoil===undefined?light.y:ground(light.x,light.z)+light.aboveSoil;
      return subject(xyz(light.x,y,light.z),new T.Vector3().setScalar(light.range/500),"xyzs",0,(n,op,v)=>{
        const l=n.lights[i];
        if(op==="size")l.range=round(l.range*v);
        else if(op!=="turn"){
          l[op]+=v;
          if(op==="y"&&l.aboveSoil!==undefined)l.aboveSoil+=v;
        }
      });
    }
    if(!p||tool!=="select"||b.handles.clipping)return;
    const box=isPath(p)?{...p,...boxOfPath(s.blocks,piecesOf(s.blocks,i))}:p,c=toPlan(p.frame,box.x+box.w/2,box.z+box.d/2);
    const yaw=-(p.frame?.angle??0)*rad/100,made=subject(xyz(c.x,p.y+p.h/2,c.z),size(box),p.shape?all+"uv":all,yaw,(n,op,v)=>transformBlock(n,i,op,v,b.pathRules));
    if(made){
      const plain=made.commit;
      made.commit=(op,v)=>{if(b.copying&&(op==="x"||op==="y"||op==="z"))void copyChosen(f,{[op]:v});else plain(op,v);};
    }
    if(!made||!p.shape)return made;
    // Over its own side or its own end, whichever way it looks.
    const about=(axis:"x"|"y"|"z")=>new T.Vector3(+(axis==="x"),+(axis==="y"),+(axis==="z")).applyAxisAngle(new T.Vector3(0,1,0),yaw);
    made.lean={yaw,pose:standing(p),commit:(axis,v)=>void f.editShape(q=>turnShape(q,about(axis),v)),
      preview:(axis,v)=>b.draftShape(turnShape(p,about(axis),v))};
    made.preview=(op,v)=>{if(op==="turn")b.draftShape(turnShape(p,about("y"),v));};
    made.restore=()=>b.draftShape();
    return made;
  }
  if(tool==="plant"&&!b.pickPlant&&b.seed!=="erase"&&!f.treePen?.enabled()){
    const p=b.selectedPlant;
    if(!p)return;
    const i=s.plants!.indexOf(p),h=plantHeight(p,s.paint?.garden);
    const y=(b.halfExtent>32000?b.terrain?.(p.x,p.z):undefined)??ground(p.x,p.z);
    return subject(xyz(p.x,y+(p.lift??0),p.z),new T.Vector3(h*.54,h,h*.54),landscapeWriter.open?all:"s",(p.turn??0)*rad,
      (n,op,v)=>transformPlant(n.plants!,n.plants![i],op,v),h/2);
  }
  if(tool==="zone"){
    const i=s.zones?.findIndex(p=>p.id===b.zoneSelection)??-1,p=s.zones?.[i];
    if(!p)return;
    return subject(xyz(p.x,p.y+p.h/2,p.z),size(p),all,p.yaw*rad,(n,op,v)=>{
      const q=n.zones![i];
      if(op==="size"){q.w=round(q.w*v);q.d=round(q.d*v);q.h=round(q.h*v);}
      else if(op==="turn")q.yaw=wrap(q.yaw+v);
      else q[op]+=v;
    });
  }
  if(tool==="sign"){
    const i=s.signs?.findIndex(p=>p.id===f.displays.selected)??-1,p=s.signs?.[i];
    if(!p)return;
    return subject(xyz(p.x,p.y+(p.soil?ground(p.x,p.z):0),p.z),xyz(p.width,p.width*.5,30),all,p.yaw*rad,(n,op,v)=>{
      const q=n.signs![i];
      if(op==="size")q.width=round(q.width*v);
      else if(op==="turn")q.yaw=wrap(q.yaw+v);
      else q[op]+=v;
    });
  }
  if(tool==="spawn"){
    const p=entrance(s.entities);
    return subject(xyz(p.x,f.arrival?.spots[0]?.y??p.floor??ground(p.x,p.z),p.z),xyz(650,1800,500),"xzr",p.yaw*rad,(n,op,v)=>{
      const q={...p};
      if(op==="turn")q.yaw=wrap(q.yaw+v);
      else if(op==="x"||op==="z")q[op]+=v;
      n.entities=[q];
    },.9);
  }
  if(tool==="land"&&b.rockMode&&b.pickedRock){
    const p=b.pickedRock,piece=b.water.crags.find(p.mark,p.id);
    if(!piece)return;
    return subject(piece.box.getCenter(new T.Vector3()),piece.box.getSize(new T.Vector3()),"xzs",0,(n,op,v)=>{
      const falls=n.marks![p.mark].falls!;
      const edits=falls.edits??=[],prior=edits.find(e=>e.id===p.id);
      falls.edits=edits.filter(e=>e.id!==p.id);
      falls.edits.push({...prior,id:p.id,...(op==="size"?{scale:round(p.scale*v)}:{x:p.x+(op==="x"?v:0),z:p.z+(op==="z"?v:0)})});
    });
  }
  if(tool==="land"&&b.layer==="road"&&!b.pickingRoad&&b.selectedRoad){
    const r=b.selectedRoad,i=s.marks!.indexOf(r);
    const [x,z]=r.points[Math.floor(r.points.length/2)];
    return subject(xyz(x,ground(x,z),z),xyz(2*r.radius,150,2*r.radius),"xzrs",0,(n,op,v)=>{
      const q=n.marks![i],angle=op==="turn"?v*rad:0,c=Math.cos(angle),sn=Math.sin(angle),k=op==="size"?v:1;
      q.points=q.points.map(([u,w,y])=>[round(x+k*((u-x)*c+(w-z)*sn)+(op==="x"?v:0)),round(z+k*((w-z)*c-(u-x)*sn)+(op==="z"?v:0)),y]);
      q.radius=round(q.radius*k);
    });
  }
  if(tool!=="effect"||f.fx.testing||f.fx.anchor)return;
  const fx=f.fx,i=fx.selected,p=s.effects?.[i],ref=p?.studioBody;
  let slot=fx.propSelection?.()??fx.poseIndex;
  for(const [j,a] of (s.models??[]).entries()){
    const k=slot>=0?slot:ref?.hash===a.hash?ref.copy:-1;
    if(a.poses[k])return copy(j,k);
    if(slot>=0)slot-=a.poses.length;
  }
  if(!p||ref)return;
  const at=fx.paintOrigin(i)??xyz(p.x,p.y,p.z);
  const basis=p.support?(s.effects?.[p.support-1]?.yaw??0)*rad:0;
  return subject(at,size(p),effectAxes(p),basis+p.yaw*rad,(n,op,v)=>transformEffect(n.effects![i],op,v),0,basis);
}

export class EditorHandles extends TransformHandles {
  private state?:Studio;
  private tool?:string|null;
  private key?:unknown;
  private detail?:unknown;
  private secondary?:unknown;
  private snap=0;
  private parent?:T.Object3D;
  sync(f:Forge,blocked:boolean){
    const camera=f.editorCamera,b=f.blockout,bench=f.bench?.active?f.bench:undefined;
    if(!camera){this.cancel();return;}
    // Somebody else's change came in while this is being dragged: it stays in the hand.
    if(this.dragging&&!blocked&&f.team?.active&&!f.bench?.active&&this.tool===b.tool){this.show(this.source,camera,f.inXR);return;}
    const tool=bench?"studio":b.tool;
    let key:unknown,detail:unknown,secondary:unknown;
    if(!blocked&&(!f.busyDrawing||this.dragging)){
      switch(tool){
        case "studio":
          if (bench?.canHandle) {
            if (bench.mesh) {
              key = bench.mesh.hands.selected;
              detail = bench.mesh.hands.tool;
              secondary = bench.mesh.hands.busy;
            } else {
              key = bench.draft.part;
              detail = bench.edit.editing ? bench.edit.picked : bench.draft.selection.depth;
              secondary = bench.draft.model;
            }
          }
          break;
        case "select":
          // A room grip in front of a face must not take either press of a cut.
          if(!b.handles.clipping&&!b.shapeAct&&!b.penFace?.editing&&!b.penFace?.selected)key=b.pick??b.copy;
          break;
        case "light":if(!b.handles.clipping)key=b.pick;break;
        case "spawn":key=f.arrival??b.state.entities??b;break;
        case "plant":if(treeGenWrite&&!b.pickPlant&&!f.treePen?.enabled()&&b.seed!=="erase")key=b.specimen;break;
        case "zone":key=b.zoneSelection||undefined;break;
        case "sign":key=f.displays.selected||undefined;break;
        case "land":key=b.rockMode?b.pickedRock:b.layer==="road"&&!b.pickingRoad?b.selectedRoad:undefined;break;
        case "effect":if(!f.fx.testing&&!f.fx.anchor){
          detail=f.fx.propSelection?.()??f.fx.poseIndex;
          if(f.fx.selected>=0||Number(detail)>=0)key=f.fx.selected;
        }break;
      }
    }
    const parent=bench?.view?.parts.group??f.group;
    const snap=bench?bench.transform.snap*(bench.transform.rotateSnap?1:-1):b.interval;
    let subject=this.source;
    if(this.state!==b.state||this.key!==key||this.tool!==tool||this.detail!==detail||this.secondary!==secondary||this.snap!==snap||this.parent!==parent){
      this.state=b.state;this.tool=tool;this.key=key;this.detail=detail;this.secondary=secondary;this.snap=snap;this.parent=parent;
      subject=key==null?undefined:bench?bench.handleSubject():selection(f);
    }
    this.show(subject,camera,f.inXR);
  }
}
