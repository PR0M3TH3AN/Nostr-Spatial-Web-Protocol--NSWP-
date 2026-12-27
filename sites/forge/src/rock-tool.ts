import * as T from "three";
import type { UiAction } from "nswp-sdk/ui";
import { rockMaterial } from "./rock-finish.js";
import { levels, moveVertices } from "./rock-levels.js";
import { Crags, triangleLimit } from "./crags.js";
import type { Forge } from "./forge.js";
import type { Operation, Subject } from "./transform-handles.js";
import { kinds, titles, stoneTint, seated, fitHeight, sequence, specimen, type Rock, type Shape } from "./rock-shape.js";
import { rockPicture } from "./rock-picture.js";

// Both the editor and the disposable tour supply only the local controls
// and bed needed by the rock tool. No world or save interface is required.
type RockHost = Pick<Forge, "group"|"ready"|"team"|"stream"|"panel"|"setMode"|"note"|"refuse"|
  "editorCamera"|"inXR"|"busyDrawing"|"rockStep"> & {
  handles: Pick<Forge["handles"],"show">;
  blockout: Pick<Forge["blockout"], "halfExtent"|"soil"|"terrainRevision"|"interval"|"free"> & {
    water: {crags:Crags};
  };
};
type State = { list:Rock[]; selected:number };
const empty = ():State=>({list:[],selected:-1});
const tint = (r:Rock) => stoneTint[kinds.indexOf(r.kind)];

export class RockTool {
  active=false;
  group=false;
  state=empty();
  private roll=27;
  private cards:(HTMLCanvasElement|undefined)[]=[];
  private readonly shapes=new Map<string,Shape>();
  private readonly pieces:Crags;
  private holding?:Rock;
  private ghost?:T.Mesh;
  private draft?:Rock[];
  private subject?:Subject;
  private revision=-1;
  // Untouched poses and their foot contacts are immutable until the bed
  // changes. Dragging one handle shouldn't query the ground for every rock.
  private contacts = new WeakMap<Rock,Float32Array>();
  private blocked=false;
  private readonly soil=(x:number,z:number)=>this.f.blockout.soil?.(x,z)??NaN;

  constructor(private f:RockHost,private refresh:()=>void,private readonly choiceRadius=1450) {
    this.pieces=new Crags(f.group,{finish:rockMaterial,levels,moveVertices});
  }
  get drawing(){return !!this.draft;}
  get inHand(){return !!this.holding;}
  get selected(){return this.state.list[this.state.selected];}
  private shape(r:Rock) {
    const key=r.kind+"/"+r.seed;
    let s=this.shapes.get(key);
    if(!s) {
      if(this.shapes.size>=96)this.shapes.delete(this.shapes.keys().next().value!);
      this.shapes.set(key,s=specimen(r.kind,r.seed));
    }
    return s;
  }
  choice(i:number):Rock {
    return {kind:kinds[i],seed:(this.roll+i*65537)>>>0,radius:this.choiceRadius,x:0,z:0,yaw:0};
  }
  private card(i:number) {
    const rock=this.choice(i);
    return this.cards[i]??=rockPicture(this.shape(rock),tint(rock));
  }
  actions(add:(a:UiAction)=>void) {
    const hidden=()=>!this.active;
    add({id:"fg-form-rock",label:"One rock",on:()=>this.active,
      hidden:()=>!!this.f.team?.active||!!this.f.stream,act:()=>this.open()});
    add({id:"fg-rock-visit",label:"Rocks stay for this visit only.",kind:"line",hidden,act(){}});
    for(const [i,label] of titles.entries())add({id:"fg-rock-"+kinds[i],label,kind:"tile",hidden,
      picture:()=>this.card(i),on:()=>this.holding?.kind===kinds[i],act:()=>this.hold(this.choice(i))});
    add({id:"fg-rock-next",label:"Another shape",hidden,act:()=>{
      this.roll=(Math.imul(this.roll,1664525)+1013904223)>>>0;
      this.cards=[];this.drop();this.refresh();
    }});
    add({id:"fg-rock-copy",label:"Copy",hidden:()=>hidden()||!this.selected,act:()=>this.hold(this.selected)});
    add({id:"fg-rock-group",label:"Paint a group",on:()=>this.group,
      hidden:()=>hidden()||!(this.selected||this.holding),act:()=>this.hold(this.holding??this.selected,!this.group)});
    add({id:"fg-rock-select",label:"Pick a rock",hidden,act:()=>{this.drop();this.refresh();}});
    add({id:"fg-rock-remove",label:"Remove rock",hidden:()=>hidden()||!this.selected,act:()=>{
      if(this.f.ready)this.commit(this.state.list.filter(p=>p!==this.selected),-1);
    }});
  }
  open() {
    if(!this.f.ready||this.f.team?.active||this.f.stream)return;
    this.f.setMode("off",null,false,true);
    this.f.panel="terrain";
    this.active=true;
    this.f.note();
    this.refresh();
  }
  private drop() {
    this.holding=undefined;
    this.group=false;
    this.subject=undefined;
    if(this.ghost)this.ghost.visible=false;
  }
  close() {
    if(!this.active)return;
    this.cancel();
    this.drop();
    this.active=false;
    if(this.f.editorCamera)this.f.handles.show(undefined,this.f.editorCamera,this.f.inXR);
  }
  reset(){
    this.close();
    if(this.state.list.length)this.restore(empty());
  }

  hold(r:Rock,group=false) {
    if(!this.active||!this.f.ready)return;
    this.holding={...r};
    this.group=group;
    this.subject=undefined;
    const s=this.shape(r),g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(s.xyz,3));
    g.setAttribute("specimenPosition",g.getAttribute("position"));
    const c=new T.Color(tint(r));
    g.setAttribute("color",new T.Float32BufferAttribute(s.shade.flatMap(w=>[w*c.r,w*c.g,w*c.b]),3));
    g.setAttribute("rockKind",new T.Float32BufferAttribute(new Float32Array(s.shade.length).fill(kinds.indexOf(r.kind)),1));
    g.setIndex(s.indices);
    g.computeVertexNormals();
    if(!this.ghost){
      this.ghost=new T.Mesh(g,rockMaterial());this.ghost.name="forge-rock-in-hand";
      this.f.group.add(this.ghost);
    }else{
      this.ghost.geometry.dispose();this.ghost.geometry=g;
    }
    this.ghost.visible=false;
    this.ghost.scale.setScalar(r.radius/1000);
    this.ghost.rotation.y=r.yaw*Math.PI/180;
    this.refresh();
  }
  hover(p:T.Vector3|null) {
    if(!this.ghost)return;
    this.ghost.visible=!!p && !!this.holding && !this.draft;
    if(p)this.ghost.position.copy(p);
  }
  aim(o:T.Vector3,d:T.Vector3,ground:T.Vector3|null) {
    if(this.holding)return ground;
    const hit=this.pieces.hit(new T.Ray(o,d));
    return hit && (!ground || hit.distanceToSquared(o)<ground.distanceToSquared(o)) ? hit : ground;
  }
  begin(p:T.Vector3) {
    if(!this.holding){
      this.state={...this.state,selected:this.pieces.pick(p)?.id??-1};
      this.subject=undefined;
      this.refresh();
      return false;
    }
    this.draft=[];
    this.blocked=false;
    this.move(p);
    this.hover(null);
    return true;
  }
  private allowed(r:Rock) {
    return Math.max(Math.abs(r.x),Math.abs(r.z))<=this.f.blockout.halfExtent &&
      Number.isFinite(this.soil(r.x,r.z));
  }
  move(p:T.Vector3) {
    const draft=this.draft,r=this.holding;
    if(!draft||!r||this.blocked)return;
    const x=Math.round(p.x*1000),z=Math.round(p.z*1000);
    const count=draft.length;
    // A long step from a controller or a two-point command paints the
    // intervening stones too. Spacing is in the world, never in frames.
    for(;;){
      let next={...r,x,z};
      if(this.group && draft.length){
        const prev=draft.at(-1)!,dx=x-prev.x,dz=z-prev.z;
        const distance=Math.hypot(dx,dz),step=1.5*r.radius;
        if(distance<step)break;
        const rand=sequence(r.seed^Math.imul(0x9e3779b9,draft.length));
        next={...next,x:prev.x+Math.round(dx*step/distance),z:prev.z+Math.round(dz*step/distance),
          seed:Math.floor(rand()*4294967296),yaw:Math.floor(rand()*360),
          radius:Math.min(12000,Math.max(150,Math.round(r.radius*(.68+.51*rand()))))};
      }
      if(!this.allowed(next))break;
      if(!this.group)draft.length=0;
      if(!this.fits(this.state.list.concat(draft,next))){
        this.blocked=true;
        this.f.refuse("No room for more rocks. Undo a group or remove a rock.");
        break;
      }
      draft.push(next);
      if(!this.group)break;
    }
    if(draft.length!==count || !this.group)this.draw(this.state.list.concat(draft));
  }
  cancel(){
    if(this.draft){this.draft=undefined;this.draw(this.state.list);}
  }
  end() {
    const draft=this.draft;
    this.draft=undefined;
    if(!draft?.length){this.draw(this.state.list);return;}
    const list=this.state.list.concat(draft);
    this.drop();
    this.commit(list,list.length-1);
  }
  private fits(list:Rock[]) {
    let n=this.f.blockout.water.crags.triangles;
    for(const r of list)n+=this.shape(r).middle.length/3;
    return n<=triangleLimit;
  }
  private drawn:Rock[]=[];
  private draw(list:Rock[]) {
    const host=this.f.blockout.water.crags;
    if(this.revision!==this.f.blockout.terrainRevision)this.contacts=new WeakMap();
    else if(this.drawn.length===list.length){
      const i=list.findIndex((r,i)=>r!==this.drawn[i]);
      if(i<0)return;
      const r=list[i],old=this.drawn[i];
      if(r.kind===old.kind && r.seed===old.seed && list.every((p,j)=>i===j||p===this.drawn[j])){
        const s=this.shape(r),xyz=this.contacts.get(r)??seated(s,r,this.soil);
        if(xyz&&this.pieces.moveSpecimen({mark:-1,id:i,x:r.x,z:r.z,scale:r.radius},xyz,s.indices)){
          this.contacts.set(r,xyz);
          this.drawn=list;
          return;
        }
      }
    }
    this.drawn=list;
    const parts=[];
    for(const [id,r] of list.entries()){
      const s=this.shape(r),xyz=this.contacts.get(r)??seated(s,r,this.soil);
      if(!xyz)continue;
      this.contacts.set(r,xyz);
      parts.push({stone:{mark:-1,id,x:r.x,z:r.z,scale:r.radius},xyz,local:s.xyz,indices:s.indices,middle:s.middle,far:s.far,kind:kinds.indexOf(r.kind),shade:s.shade,tint:tint(r)});
    }
    this.pieces.specimens(parts,triangleLimit-host.triangles);
    host.chosen=parts.length ? this.pieces : undefined;
    this.revision=this.f.blockout.terrainRevision;
  }
  /** A small resident bed can move every frame. Only update a stone
   * when its centre or a buried foot changes. The floating point test
   * uses the same rounding as the position buffer. */
  followBed(){
    for(let id=0;id<this.state.list.length;id++){
      const r=this.state.list[id],xyz=this.contacts.get(r);
      if(!xyz)continue;
      const s=this.shape(r);
      if(!fitHeight(s,r,this.soil,xyz))continue;
      this.pieces.moveSpecimen({mark:-1,id,x:r.x,z:r.z,scale:r.radius},xyz,s.indices);
      this.subject=undefined;
    }
  }
  frame(){
    if(this.state.list.length && this.revision!==this.f.blockout.terrainRevision && !this.f.busyDrawing){
      this.draw(this.state.list);
      this.subject=undefined;
    }
  }
  private restore(state:State){
    this.drop();
    this.state=state;
    this.draw(state.list);
    this.refresh();
  }
  private commit(list:Rock[],selected:number){
    const before=this.state,after={list,selected};
    this.f.rockStep(redo=>this.restore(redo?after:before));
    this.restore(after);
  }

  handles(blocked:boolean){
    const f=this.f,camera=f.editorCamera,p=this.selected;
    if(!camera)return;
    if(blocked || !p || this.holding || this.draft){
      f.handles.show(undefined,camera,f.inXR);
      return;
    }
    if(!this.subject){
      const box=this.pieces.find(-1,this.state.selected)?.box;
      if(!box)return;
      const pose=(op:Operation,v:number)=>{
        const q={...p};
        if(op==="turn")q.yaw=(q.yaw+v+360)%360;
        if(op==="size")q.radius=Math.max(150,Math.min(12000,Math.round(q.radius*v)));
        if(op==="x"||op==="z")q[op]+=v;
        return this.state.list.map(r=>r===p && this.allowed(q)?q:r);
      };
      const center=new T.Vector3(p.x,this.soil(p.x,p.z),p.z).multiplyScalar(.001);
      this.subject={parent:f.group,center,extent:box.getSize(new T.Vector3()),yaw:0,axes:"xzrs",
        rise:box.getCenter(new T.Vector3()).y-center.y,step:f.blockout.interval,angle:f.blockout.free?1:15,
        preview:(op,v)=>this.draw(pose(op,v)),restore:()=>this.draw(this.state.list),
        commit:(op,v)=>{
          const list=pose(op,v);
          if(!f.ready||p!==this.selected||list.includes(p))this.draw(this.state.list);
          else this.commit(list,this.state.selected);
        }};
    }
    f.handles.show(this.subject,camera,f.inXR);
  }
}
