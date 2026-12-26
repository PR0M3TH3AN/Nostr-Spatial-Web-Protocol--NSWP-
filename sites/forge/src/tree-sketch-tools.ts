import * as THREE from "three";
import type { Forge } from "./forge.js";
import type { UiAction } from "nswp-sdk/ui";
import type { plantTools } from "./garden-tools.js";
import type { Growth } from "./growth.js";
import { original } from "./catalog.js";
import { flora } from "./flora.js";
import { prepareRoots } from "./prepared-roots.js";
import { pruneSketch, readSketch, sketchLimit, pointLimit, pencilRanges, type Pencil, type SketchPoint } from "./tree-sketch.js";

const up=new THREE.Vector3(0,1,0);
type Tip=Pencil & {parent:number;at:number};
const names={width:"Thickness",taper:"Tip width",shoots:"Shoots",reach:"Shoot length",foliage:"Foliage"};

// Use the same root transform as the renderer, including the per-instance
// jitter. The attachment guide approximates a procedural trunk as vertical.
// The worker resolves the actual attachment on the grown limb at each LOD.
function pose(f:Forge,g:Growth,tip:Tip,trunk:boolean){
  const b=f.blockout,p=b.selectedPlant;
  if(!p)return;
  const ground=b.halfExtent>32000?b.terrain??b.soil:b.soil??b.terrain;
  const {rows}=prepareRoots([p],ground,()=>true,b.state.paint??original,b.maxHeightM);
  if(!rows.length)return;
  const h=flora[p.kind].height*rows[4]/100;
  const yaw=Math.atan2(rows[6],rows[5]),height=h*(g.height??100),wide=h*(g.spread??100),lean=(g.lean??0)/100;
  const socket=(parent:number,at:number):THREE.Vector3=>{
    const branch=parent?g.sketch?.branches[parent-1]:undefined;
    const line=branch??g.sketch?.trunk;
    if(!line)return new THREE.Vector3(0,at/100,0);
    const base=branch?socket(branch.parent,branch.at):new THREE.Vector3();
    const offsets=line.points.map(p=>new THREE.Vector3(...p).multiplyScalar(.001));
    return base.add(new THREE.CatmullRomCurve3([new THREE.Vector3(),...offsets]).getPointAt(at/100));
  };
  const offset=trunk?new THREE.Vector3():socket(tip.parent,tip.at);
  offset.multiply(new THREE.Vector3(wide,height,wide));
  offset.x+=lean*Math.max(0,offset.y);
  const anchor=offset.applyAxisAngle(up,yaw).add(new THREE.Vector3(rows[1],rows[2],rows[3]));
  return {p,anchor,yaw,height,wide,lean};
}

export class TreePen {
  private frame?:ReturnType<typeof pose>;
  private normal=new THREE.Vector3();
  private origin=new THREE.Vector3();
  private samples:THREE.Vector3[]=[];
  private spacing=0;
  mesh?:THREE.Line<THREE.BufferGeometry,THREE.LineBasicMaterial>;
  trunk=false;
  constructor(private f:Forge,private hidden:()=>boolean,private save:(points:SketchPoint[])=>Promise<void>){}
  get drawing(){return !!this.mesh;}
  enabled(){
    if(!this.frame)return false;
    if(!this.hidden()&&this.frame.p===this.f.blockout.selectedPlant)return true;
    if(!this.drawing)this.cancel();
    return false;
  }
  arm(g:Growth,tip:Tip,trunk:boolean){
    this.trunk=trunk;
    this.frame=pose(this.f,g,tip,trunk);
    if(!this.frame)this.f.refuse("Choose a visible tree to sketch on.");
  }
  // Freeze the plane on press, so moving a controller or crossing another
  // mesh never changes depth midway through the stroke.
  project(o:THREE.Vector3,d:THREE.Vector3){
    if(!this.drawing)this.normal.copy(d);
    const dot=d.dot(this.normal);
    if(dot<.1)return null;
    const t=this.frame!.anchor.clone().sub(o).dot(this.normal)/dot;
    return t>0?o.clone().addScaledVector(d,t):null;
  }
  begin(at:THREE.Vector3){
    this.origin.copy(at);
    this.spacing=this.frame!.height*.006;
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.BufferAttribute(new Float32Array(3*129),3));
    const m=new THREE.LineBasicMaterial({color:0xffdd66,transparent:true,depthWrite:false,depthTest:false});
    const mesh=this.mesh=new THREE.Line(g,m);
    mesh.frustumCulled=false;
    mesh.renderOrder=999;
    this.f.group.add(mesh);
    this.move(at);
  }
  move(at:THREE.Vector3){
    if(!this.mesh||!this.enabled())return;
    const q=at.clone().sub(this.origin),points=this.samples;
    if(points.length&&points[points.length-1].distanceTo(q)<this.spacing)return;
    if(points.length>=129){
      for(let i=1;i<=64;i++)points[i]=points[2*i];
      points.length=65;
      this.spacing*=2;
    }
    points.push(q);
    const {anchor}=this.frame!,g=this.mesh.geometry,a=g.attributes.position;
    for(let i=0;i<points.length;i++){
      const p=points[i];
      a.setXYZ(i,anchor.x+p.x,anchor.y+p.y,anchor.z+p.z);
    }
    a.needsUpdate=true;
    g.setDrawRange(0,points.length);
  }
  cancel(){
    this.frame=undefined;
    this.samples=[];
    this.mesh?.removeFromParent();
    this.mesh?.geometry.dispose();
    this.mesh?.material.dispose();
    this.mesh=undefined;
  }
  async end(){
    const frame=this.frame,line=this.samples,enabled=this.enabled();
    this.cancel();
    if(!enabled||!frame||line.length<2)return;
    const points:SketchPoint[]=[];
    const n=Math.min(line.length-1,pointLimit);
    for(let i=1;i<=n;i++){
      const q=line[Math.round(i*(line.length-1)/n)].applyAxisAngle(up,-frame.yaw);
      const point:SketchPoint=[Math.round((q.x-q.y*frame.lean)*1000/frame.wide),
        Math.round(q.y*1000/frame.height),Math.round(q.z*1000/frame.wide)];
      if(points.length===0&&this.trunk&&point[1]<=0)continue;
      if(point.some((x,k)=>x!==(points.at(-1)?.[k]??0)))points.push(point);
    }
    if(!points.length)throw Error("Turn the view sideways and draw upwards.");
    await this.save(points);
  }
}

export function sketchTools(f:Forge,add:(a:UiAction)=>void,slider:Parameters<typeof plantTools>[2],
  hidden:()=>boolean,form:()=>Growth,write:(patch:Growth)=>Promise<void>,refresh:()=>void){
  const sketch=()=>form().sketch;
  const count=()=>sketch()?.branches.length??0;
  const closed=()=>hidden()||!f.blockout.selectedPlant;
  const tip:Tip={at:55,parent:0,width:100,taper:6,shoots:4,reach:100,foliage:100};
  // -1 configures the next stroke. 0 edits the trunk, 1..N edit older
  // branches. Redrawing in place preserves every downstream attachment.
  let selected=-1;
  const current=()=>selected===0?sketch()?.trunk:sketch()?.branches[selected-1];
  const target=()=>current()?selected:-1;
  const value=():Tip=>{
    const row=current();
    return row?{...tip,...row}:tip;
  };
  const property=(patch:Partial<Tip>)=>{
    const prev=sketch();
    if(!current()||!prev){Object.assign(tip,patch);refresh();return;}
    return write({sketch:readSketch(selected===0?{...prev,trunk:{...prev.trunk,...patch}}:
      {...prev,branches:prev.branches.map((b,i)=>selected===i+1?{...b,...patch}:b)})});
  };
  const pen:TreePen=new TreePen(f,closed,async points=>{
    const {at,parent,...settings}=value(),prev=sketch()??{branches:[]};
    const index=target();
    const next=pen.trunk?{...prev,trunk:{...settings,points}}:
      index>0?{...prev,branches:prev.branches.map((b,i)=>i+1===index?{...b,points}:b)}:
      {...prev,branches:[...prev.branches,{...settings,at,parent,points}]};
    await write({sketch:readSketch(next)});
    refresh();
  });
  f.treePen=pen;
  add({id:"fg-plant-sketch-help",kind:"line",hidden,label:()=>closed()?"Place one or pick a tree first":
    pen.enabled()?"Drag from the tree · release to grow":"Turn to the side before drawing",act(){}});
  for(const trunk of [false,true])add({
    id:"fg-plant-sketch-"+(trunk?"trunk":"branch"),
    hidden:()=>closed()||(trunk?target()>0:target()===0||target()<0&&count()>=sketchLimit),
    label:()=>pen.enabled()&&pen.trunk===trunk?"Cancel drawing":trunk?"Redraw trunk":target()>0?"Redraw branch "+target():"Draw branch · "+count()+"/"+sketchLimit,
    on:()=>pen.enabled()&&pen.trunk===trunk,
    act(){
      if(closed()||pen.drawing)return;
      const cancel=pen.enabled()&&pen.trunk===trunk;
      pen.cancel();
      if(tip.parent>count())tip.parent=0;
      if(!cancel)pen.arm(form(),value(),trunk);
      refresh();
    }});
  const idle=()=>closed()||pen.enabled();
  add({id:"fg-plant-sketch-edit",hidden:()=>idle()||!sketch(),
    label:()=>target()<0?"Edit · Next stroke":target()===0?"Edit · Trunk":"Edit · Branch "+target(),
    act(){
      selected=target()+1;
      if(!selected&&!sketch()?.trunk)selected++;
      if(selected>count())selected=-1;
      refresh();
    }});
  const brushes=[{name:"Leafy",width:100,shoots:4,foliage:100},
    {name:"Twig",width:55,shoots:1,foliage:65},{name:"Bare",width:100,shoots:0,foliage:0}];
  const brush=()=>brushes.findIndex(p=>p.width===value().width&&p.shoots===value().shoots&&p.foliage===value().foliage);
  add({id:"fg-plant-sketch-brush",hidden:idle,label:()=>"Brush · "+(brushes[brush()]?.name??"Custom"),
    act(){const {width,shoots,foliage}=brushes[(brush()+1)%brushes.length];return property({width,shoots,foliage});}});
  const hosts=()=>target()<0?count():target()-1;
  const parent=()=>value().parent<=hosts()?value().parent:0;
  add({id:"fg-plant-sketch-parent",hidden:()=>idle()||hosts()<1,
    label:()=>"Attach to "+(parent()?"branch "+parent():"trunk"),
    act(){return property({parent:(parent()+1)%(hosts()+1)});}});
  slider("fg-plant-sketch-at","Attach along limb",()=>idle()||target()===0,()=>value().at,n=>property({at:n}),100,0,n=>n+"%");
  for(const k of Object.keys(pencilRanges) as (keyof Pencil)[]){
    const [lo,hi]=pencilRanges[k];
    slider("fg-plant-sketch-"+k,names[k],idle,()=>value()[k],n=>property({[k]:n}),hi,lo,n=>n+(k==="shoots"?"":"%"));
  }
  add({id:"fg-plant-sketch-last",hidden:()=>idle()||!count()||target()===0,label:()=>target()>0?"Remove branch and forks":"Remove last branch",act(){
    const prev=sketch();
    if(!prev||!prev.branches.length)return;
    const next=pruneSketch(prev,target()>0?target():count());
    selected=-1;tip.parent=0;
    return write({sketch:next});
  }});
  add({id:"fg-plant-sketch-reset",hidden:()=>idle()||!sketch()?.trunk,label:"Restore grown trunk",
    act(){selected=-1;const branches=sketch()?.branches;return write({sketch:branches?.length?{branches}:undefined});}});
  add({id:"fg-plant-sketch-clear",hidden:()=>idle()||!sketch(),label:"Clear drawing",
    act(){selected=-1;tip.parent=0;return write({sketch:undefined});}});
}
