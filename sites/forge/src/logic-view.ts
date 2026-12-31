import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, Vector3, type Camera, type Group, type Ray } from "three";
import type { UiAction } from "nswp-sdk/ui";
import type { Forge } from "./forge.js";
import type { Studio } from "./voxel/studio.js";
import { viewCentre } from "./editor-eye.js";
import { button } from "./signs.js";
import { chain, wiring, type Link, type Mark } from "./wiring.js";

export const maySeeLogic=(f:Forge)=>!f.playing&&!f.team?.outside;
export function showLogic(f:Forge){
  if(!maySeeLogic(f)||f.busyDrawing||f.transitioning)return;
  f.panel="entities";
  f.setMode("off","logic");
  f.refreshActions();
  if(f.inXR)f.wrist.open();
  else f.openInspector?.();
}

// Two unlit batches. No sprites, textures or lights. Only rebuild on a new
// drawing or a press. World coordinates stay local when the table turns.
class Batch {
  xyz:number[]=[];
  rgb:number[]=[];
  add(color:Color,...points:Vector3[]){
    for(const p of points){this.xyz.push(p.x,p.y,p.z);this.rgb.push(color.r,color.g,color.b);}
  }
  geometry(){
    const g=new BufferGeometry();
    g.setAttribute("position",new Float32BufferAttribute(this.xyz,3));
    g.setAttribute("color",new Float32BufferAttribute(this.rgb,3));
    return g;
  }
}
const mint=new Color(0x62fbd0), amber=new Color(0xffc15a), blue=new Color(0x81caff),
  dim=new Color(0x576373),white=new Color(0xfffbe4),ink=new Color(0x132431);
const up=new Vector3(0,1,0),side=new Vector3(1,0,0);
function diamond(batch:Batch,p:Vector3,r:number,c:Color){
  const top=p.clone().addScaledVector(up,r*1.25),bottom=p.clone().addScaledVector(up,-r*1.25);
  const ring=[side,new Vector3(0,0,1),new Vector3(-1,0,0),new Vector3(0,0,-1)].map(v=>p.clone().addScaledVector(v,r));
  for(let i=0;i<4;i++){
    const a=ring[i],b=ring[(i+1)%4];
    batch.add(c,top,a,b);
    batch.add(c===dim?dim:c.clone().multiplyScalar(.52),bottom,b,a);
  }
}
function arrow(batch:Batch,a:Vector3,b:Vector3,c:Color){
  const v=b.clone().sub(a).normalize(),tip=a.clone().lerp(b,.7);
  const base=tip.clone().addScaledVector(v,-Math.min(.18,a.distanceTo(b)*.25));
  const x=v.clone().cross(Math.abs(v.y)>.9?side:up).normalize().multiplyScalar(.065),z=x.clone().cross(v);
  for(const axis of [x,z])batch.add(c,tip,base.clone().add(axis),base.clone().sub(axis));
}
// Freeze the view at the press. The drawing can be a turned, scaled table,
// and the headset's render matrices include the rig and the two eye offsets.
function viewpoint(camera:Camera,group:Group){
  const eye=new Vector3(),ahead=new Vector3();
  viewCentre(camera,eye,ahead);
  group.worldToLocal(eye);
  const inverse=group.matrixWorld.clone().invert();
  ahead.transformDirection(inverse).y=0;
  // Looking straight down on the table, screen up is forward.
  if(ahead.lengthSq()<1e-6){
    ahead.setFromMatrixColumn(camera.matrixWorld,0).transformDirection(inverse);
    ahead.crossVectors(up,ahead);
  }
  return {eye,ahead:ahead.normalize()};
}
const directions=["straight ahead","ahead on your right","to your right","behind you on your right",
  "right behind you","behind you on your left","to your left","ahead on your left"];
function bearing({eye,ahead}:ReturnType<typeof viewpoint>,p:Vector3){
  const d=p.clone().sub(eye),distance=d.length();
  if(distance<.1)return "here";
  const angle=Math.atan2(d.z*ahead.x-d.x*ahead.z,d.dot(ahead));
  const dir=Math.hypot(d.x,d.z)<.1?(d.y>0?"directly above you":"directly below you"):
    directions[(Math.round(angle*4/Math.PI)+8)%8];
  const floor=Math.abs(d.y)+1e-9>=2.2?(d.y>0?", one floor up":", one floor down"):"";
  return distance.toFixed(distance+1e-9>=3?0:1)+" m "+dir+floor;
}

// Keys are list positions within one drawing. Resolve just the marks being
// read, never carry an index or a sentence over to the new drawing.
function successor(m:Mark,old:Studio,next:Studio,marks:Mark[]){
  const peers=marks.filter(n=>n.kind===m.kind);
  if(m.kind==="sign")return peers.find(n=>next.signs![n.index].id===old.signs![m.index].id);
  if(m.kind==="zone")return peers.find(n=>next.zones![n.index].id===old.zones![m.index].id);
  if(m.kind==="rule"){
    const r=old.rules![m.index];
    const matches=peers.filter(n=>n.name===m.name&&next.rules![n.index].when===r.when);
    return matches.find(n=>{
      const t=next.rules![n.index];
      return t.channel===r.channel&&t.area===r.area&&t.cue===r.cue&&t.input===r.input&&t.require===r.require;
    })??(matches.length===1?matches[0]:undefined);
  }
  if(m.kind==="effect"){
    const e=old.effects![m.index];
    const same=(v:typeof e)=>v.kind===e.kind&&v.channel===e.channel;
    const place=(v:typeof e)=>[v.x,v.y,v.z].join(",");
    // An unchanged twin must not inherit the selection when this one goes.
    const fixed=new Set(old.effects!.filter(v=>v!==e&&same(v)).map(place));
    let nearest:Mark|undefined,best=Infinity;
    for(const n of peers){
      const v=next.effects![n.index];
      if(!same(v))continue;
      const d=(e.x-v.x)**2+(e.y-v.y)**2+(e.z-v.z)**2;
      if(!d)return n;
      if(d<best&&!fixed.has(place(v))){nearest=n;best=d;}
    }
    return nearest;
  }
  const matches=peers.filter(n=>n.name===m.name);
  return matches.find(n=>n.at?.every((v,i)=>v===m.at?.[i]))??(matches.length===1?matches[0]:undefined);
}
function removed(m:Mark,s:Studio){
  const noun=m.kind==="sign"?(button(s.signs![m.index])?"button":"sign"):
    m.kind==="zone"?"area":m.kind==="rule"?"rule":m.kind==="effect"?m.name.toLowerCase():"mark";
  return "That "+noun+" was just removed.";
}

export class LogicView {
  private lines?:LineSegments<BufferGeometry,LineBasicMaterial>;
  private shapes?:Mesh<BufferGeometry,MeshBasicMaterial>;
  private state?:Studio;
  private positions=new Map<string,Vector3>();
  private marks=new Map<string,Mark>();
  private selected="";
  private index=0;
  private both?:ReturnType<typeof viewpoint>;
  private notice="";
  graph:ReturnType<typeof wiring>={marks:[],links:[],message:""};
  path:Link[]=[];
  constructor(private group:Group){}
  get batches(){return this.lines&&this.shapes?[this.lines,this.shapes]:[];}
  private clear(){
    for(const mesh of this.batches){mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose();}
    this.lines=this.shapes=undefined;
  }
  dispose(){
    this.clear();
    this.state=undefined;
    this.selected=this.notice="";
    this.index=0;this.both=undefined;
    this.positions.clear();this.marks.clear();this.path=[];
    this.graph={marks:[],links:[],message:""};
  }
  sync(s:Studio,soil?:(x:number,z:number)=>number){
    if(s===this.state)return;
    const graph=wiring(s,soil),current=this.current,both=this.both;
    const picked=this.marks.get(this.selected);
    const follow=(key:string)=>successor(this.marks.get(key)!,this.state!,s,graph.marks)?.key;
    const selected=picked&&follow(picked.key);
    const notice=picked&&!selected?removed(picked,this.state!):"";
    const find=(link:Link)=>{
      const from=follow(link.from),to=follow(link.to);
      return graph.links.find(l=>l.from===from&&l.to===to&&l.kind===link.kind&&l.channel===link.channel);
    };
    const link=current&&!notice?find(current):undefined;
    const first=selected&&current?this.index===0?link:find(this.path[0]):undefined;
    this.dispose();
    this.state=s;
    this.graph=graph;
    for(const m of this.graph.marks){
      this.marks.set(m.key,m);
      if(m.at)this.positions.set(m.key,new Vector3(...m.at));
    }
    // A card lives beside its receiver, or beside its input if it has no
    // physical receiver. Consecutive cards can lead to one another.
    const cards=this.graph.marks.filter(m=>!m.at);
    for(let pass=0;pass<=cards.length;pass++){
      let moved=false;
      for(const m of cards){
        if(this.positions.has(m.key))continue;
        const links=this.graph.links;
        const end=links.find(l=>l.from===m.key&&this.positions.has(l.to))?.to ??
          links.find(l=>l.to===m.key&&this.positions.has(l.from))?.from;
        if(!end)continue;
        const p=this.positions.get(end)!.clone();
        p.y+=.32;p.x+=m.index%2?.26:-.26;
        this.positions.set(m.key,p);
        moved=true;
      }
      if(!moved)break;
    }
    this.notice=notice;
    if(selected)this.focus(selected,first);
    else if(link)this.path=graph.links; // Next link without a pick browses the whole drawing.
    if(link&&this.path.includes(link)){
      this.index=this.path.indexOf(link);
      this.both=both;
    }
    this.draw();
  }
  get current(){return this.path[this.index];}
  get message(){return this.current?.text??(this.notice||this.graph.message);}
  get label(){
    const l=this.current;
    if(!l)return "";
    const a=this.marks.get(l.from)!,b=this.marks.get(l.to)!;
    return (this.index+1)+" of "+this.path.length+" · "+a.name+(a===b?"":" → "+b.name);
  }
  get ends(){
    const l=this.current,pose=this.both;
    if(!l||!pose)return "";
    const describe=(key:string)=>{
      const m=this.marks.get(key)!,p=this.positions.get(key);
      if(!p)return "Not shown here yet";
      const name=m.kind==="sign"||m.kind==="rule"?"“"+m.name+"”":"The "+m.name.toLowerCase();
      return name+" is "+bearing(pose,p)+".";
    };
    return l.from===l.to?describe(l.from):describe(l.from)+" "+describe(l.to);
  }
  get edit(){
    const l=this.current;
    return l&&this.marks.get(this.index===0&&this.selected?this.selected:l.from);
  }
  back(){this.selected=this.notice="";this.index=0;this.both=undefined;this.path=[];this.draw();}
  next(){
    if(!this.path.length)this.path=this.graph.links;
    else this.index=(this.index+1)%this.path.length;
    this.both=undefined;this.draw();
  }
  showEnds(camera:Camera|null){
    this.both=this.both||!camera?undefined:viewpoint(camera,this.group);
    this.draw();
  }
  pick(ray:Ray){
    const closest=new Vector3(),onRay=new Vector3();
    let best=Infinity,key="",hit:Link|undefined;
    for(const [id,p] of this.positions){
      const d=ray.origin.distanceTo(p),off=ray.distanceToPoint(p);
      const score=off+.003*d;
      if(off<Math.max(.16,Math.min(.65,d*.014))&&score<best){key=id;best=score;}
    }
    if(!key)for(const l of this.graph.links){
      const a=this.positions.get(l.from),b=this.positions.get(l.to);
      if(!a||!b||a.equals(b))continue;
      const off=ray.distanceSqToSegment(a,b,onRay,closest),d=ray.origin.distanceTo(onRay);
      if(off<Math.max(.06,Math.min(.4,d*.008))**2&&off<best){best=off;hit=l;}
    }
    if(!key&&!hit)return false;
    this.focus(key||hit!.from,hit);
    this.draw();return true;
  }
  private focus(key:string,hit?:Link){
    this.notice="";
    this.selected=key;
    this.path=chain(this.graph.links,this.selected);
    // Explain the lock or the machine before echoes such as the label on a second switch.
    const first=hit??this.path.find(l=>l.to===key&&l.kind==="unlock")??
      this.path.find(l=>l.from===key&&l.to!==key&&this.marks.get(l.to)?.kind==="effect")??
      this.path.find(l=>l.from===key&&this.marks.get(l.to)?.kind==="rule")??
      this.path.find(l=>l.to===key&&l.from!==key)??this.path.find(l=>l.from!==l.to);
    if(first)this.path.unshift(...this.path.splice(this.path.indexOf(first),1));
    this.index=0;this.both=undefined;
  }
  private draw(){
    this.clear();
    if(!this.positions.size)return;
    const lines=new Batch(),shapes=new Batch(),lit=new Set(this.path);
    const bright=new Set(this.path.flatMap(l=>[l.from,l.to]));
    const locks=new Set(this.graph.links.filter(l=>l.kind==="unlock").map(l=>l.to));
    const active=this.current;
    for(const l of this.graph.links){
      const a=this.positions.get(l.from),b=this.positions.get(l.to);
      if(!a||!b||a.equals(b))continue;
      const dashed=l.kind==="condition"||l.kind==="unlock";
      const c=active===l?white:active&&!lit.has(l)?dim:dashed?amber:mint;
      if(dashed){
        const n=Math.min(48,Math.max(2,Math.ceil(a.distanceTo(b)/.28)));
        for(let i=0;i<n;i++)lines.add(c,a.clone().lerp(b,i/n),a.clone().lerp(b,(i+.6)/n));
      }else lines.add(c,a,b);
      arrow(shapes,a,b,c);
    }
    for(const [id,p] of this.positions){
      const m=this.marks.get(id)!,end=active&&(id===active.from||id===active.to);
      const r=end?(this.both?.21:.14):active&&!bright.has(id)?.055:.095;
      const c=end?white:active&&!bright.has(id)?dim:m.kind==="rule"?amber:m.kind==="zone"?blue:mint;
      diamond(shapes,p,r,c);
      // A padlock over the receiver distinguishes permission from movement.
      if(locks.has(id)){
        const dot=(x:number,y:number)=>p.clone().add(new Vector3(x*r,y*r,0));
        const a=dot(-.65,1.5),b=dot(.65,1.5),d=dot(-.65,2.4),e=dot(.65,2.4);
        shapes.add(c===dim?dim:amber,a,b,d,d,b,e);
        shapes.add(ink,dot(-.13,2),dot(.13,2),dot(0,1.6));
        lines.add(c,dot(-.4,2.4),dot(-.4,3),dot(-.4,3),dot(.4,3),dot(.4,3),dot(.4,2.4));
      }
    }
    const options={vertexColors:true,transparent:true,depthWrite:false,toneMapped:false,fog:false};
    this.lines=new LineSegments(lines.geometry(),new LineBasicMaterial({...options,opacity:.9}));
    this.shapes=new Mesh(shapes.geometry(),new MeshBasicMaterial({...options,side:DoubleSide,depthTest:false}));
    this.shapes.material.forceSinglePass=true;
    this.lines.name="Logic links";this.shapes.name="Logic marks";
    this.lines.renderOrder=11;this.shapes.renderOrder=12;
    this.group.add(this.lines,this.shapes);
  }
}

export function logicRows(f:Forge):UiAction[]{
  const v=()=>f.logic!;
  const refresh=()=>f.refreshActions();
  // Only show a refusal the last play actually recorded. Silence is not
  // evidence that a condition was missing.
  const lastPlay=()=>{
    const link=v().current;
    if(!link)return "";
    const s=f.blockout.state,trace=f.displays.signals.trace;
    if(link.kind==="unlock"){
      const door=s.effects?.[Number(link.to.split(":")[1])];
      const attempt=door&&trace.find(t=>t.channel===door.channel);
      if(attempt?.reason==="LOCKED"&&s.effects?.filter(e=>e.kind==="Gate"&&e.channel===door?.channel).length===1)
        return "Last time you played, this door was locked.";
    }
    if(link.kind==="condition"){
      const slot=Number(link.to.split(":")[1]),r=s.rules?.[slot];
      const attempt=r&&trace.find(t=>t.channel===r.channel&&t.source==="Rule "+(slot+1)+" · "+r.when);
      if(attempt?.reason==="NEEDS "+link.channel)return "Last time you played, this condition was missing.";
    }
    return "";
  };
  const disabled=()=>!maySeeLogic(f)||!f.logic||f.blockout.tool!=="logic";
  function row(id:string,label:UiAction["label"],act:()=>void,hidden=()=>false,line=false):UiAction{
    return {id:"fg-logic-"+id,label,...(line?{kind:"line" as const}:{}),
      hidden:()=>disabled()||hidden(),act(){
        if(disabled()||f.transitioning)return;
        v().sync(f.blockout.state,f.blockout.soil);
        if(!hidden()){act();refresh();}
      }};
  }
  return [
    row("link",()=>v().label,()=>{},()=>!v().current,true),
    row("words",()=>v().message,()=>{},undefined,true),
    row("last",lastPlay,()=>{},()=>!lastPlay(),true),
    row("direction",()=>v().ends,()=>{},()=>!v().ends,true),
    row("next","Next link",()=>v().next(),()=>!v().graph.links.length),
    row("ends","Show both ends",()=>v().showEnds(f.editorCamera),()=>!v().current),
    row("edit","Edit",()=>{
      const m=v().edit!,b=f.blockout;
      if(m.kind==="sign"){f.displays.selected=b.state.signs![m.index].id;f.setMode("off","sign");}
      if(m.kind==="zone"){b.zoneSelection=b.state.zones![m.index].id;f.setMode("off","zone");}
      if(m.kind==="effect")f.fx.choose?.(m.index);
      if(m.kind==="rule"){f.setMode("off");f.panel="hud";f.openRule?.(m.index);}
      if(f.inXR)f.wrist.open();else f.openInspector?.();
    },()=>!v().edit||v().edit?.kind==="other"),
    row("back","Back",()=>{
      if(v().current)v().back();
      else {f.setMode("off");if(f.inXR)f.wrist.home();else f.clearMap?.();}
    }),
  ];
}
