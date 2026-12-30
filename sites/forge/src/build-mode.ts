import { posesOf } from "./van-choice.js";
import { Box3,Frustum,Matrix4,Vector3 } from "three";
import { canClip } from "./voxel/face-edit.js";
import { toPlan } from "./voxel/frame.js";
import type { Forge } from "./forge.js";
import type { Anchor } from "./build-anchor.js";
import type { Focus } from "./workspace.js";

declare const __buildMode:boolean;
export const buildEnabled=typeof __buildMode!=="undefined"&&__buildMode;
export const modes=["World","Build","Studio"] as const;
export const parts=["Object","Face","Edge","Point"] as const;
export type Workspace=typeof modes[number];
export type Part=typeof parts[number];
export type BuildPage="Room"|"Openings"|"Draw & pull"|"Materials";
function wristPage(key?:string):BuildPage|undefined{
  if(key==="room")return "Room";
  if(key==="draw")return "Draw & pull";
  if(key==="skins")return "Materials";
  if(key==="openings")return "Openings";
}
type Spot=ReturnType<typeof capture>;
function capture(f:Forge){
  const b=f.blockout;
  return {mode:f.mode,tool:b.tool,panel:f.panel,pick:b.pick&&{...b.pick},wall:b.wallTarget&&{...b.wallTarget},layer:b.layer,
    hit:b.materialTarget,choice:b.chosenFace,pen:b.penFace?.bookmark?.(),height:f.elevation?.bookmark?.(),
    object:b.selectedBlock??b.selectedLight,model:b.selectedCopy&&{...b.copy!,pose:b.selectedCopy},wrist:f.wrist.at};
}
export class BuildMode {
  constructor(private f:Forge){}
  place:"Build"|"World"="World";
  get name():Workspace{return this.f.panel==="studio"?"Studio":this.place;}
  spots:Partial<Record<Workspace,Spot>>={};
  panel:Partial<Record<Workspace,{shown:boolean;focus?:Focus}>>={};
  part:Part="Object";
  page?:BuildPage;
  request?:BuildPage;
  anchor:Anchor="piece";
  menu=false;
  view=false;
  projection?:"Top"|"Side";
  recent:"Materials"|"Pieces"|"Decals"="Materials";
  folded=new Set(["Special"]);
  looks:string[]=[];
  stamps:string[]=[];
  pieces=["Room","Wall","Floor","Light"];
  hot=false;
  pressed=false;
  revision=0;
  waiting?:{from:Workspace;name:Workspace;studio?:()=>void};
  get held(){
    const f=this.f;
    return f.busyDrawing || !!f.bench?.holdingTool || !!f.fx?.stroke;
  }
  afterRelease(){
    const w=this.waiting;
    if(!w || this.held || this.f.transitioning || this.f.ready===false)return;
    this.waiting=undefined;
    if(this.name===w.from&&!this.f.playing)chooseMode(this.f,w.name,w.studio);
  }
  desk?:{remember:(mode:Workspace)=>void;restore:(mode:Workspace,page?:BuildPage,tool?:boolean,asked?:boolean)=>void};
  remember(){
    this.desk?.remember(this.name);
    if(this.name==="Build"&&this.f.inXR)this.page=wristPage(this.f.wrist.at);
    if(this.name!=="Studio")this.spots[this.name]=capture(this.f);
  }
  update(){
    this.revision++;
    this.f.refreshActions();
  }
  /** `asked`: they took a tool that needs its page, so a phone opens it too. */
  show(page?:BuildPage,asked=false){
    const f=this.f;
    this.request=this.page=page;
    if(f.inXR)f.wrist.open(page==="Materials"?(f.blockout.selectedBlock?.type==="room"?"skins":"surface"):page==="Openings"?"openings":page==="Draw & pull"?"draw":page?"room":undefined);
    this.desk?.restore(this.name,page,true,asked);
    this.update();
  }
  select(part:Part,page?:BuildPage){
    const f=this.f,b=f.blockout;
    if(f.busyDrawing)return;
    f.panel="build";
    if(b.tool!=="select")f.setMode("off","select");
    f.library?.reset();f.modelInHand?.drop();
    f.placing=undefined;
    this.part=part;
    b.penFace?.cancel();b.fitOpening=b.shapeAct=undefined;
    if(part!=="Face"){b.wallTarget=undefined;b.chooseFace?.();}
    if(b.handles){
      b.handles.focus=part;
      b.handles.clip=part==="Point"&&!b.selectedBlock?.sketch&&canClip(b.selectedBlock,!!b.state.joints?.some(pair=>pair.includes(b.pick?.index??-1)))?b.selectedBlock:undefined;
    }
    b.highlight();
    this.show(page??(part==="Face"?"Materials":b.selectedBlock?.type==="room"?"Room":undefined),!!page);
  }
}
const sessions=new WeakMap<Forge,BuildMode>();
export function buildMode(f:Forge){
  let s=sessions.get(f);
  if(!s){s=new BuildMode(f);sessions.set(f,s);}
  return s;
}
export function resetBuild(f:Forge){
  const s=buildMode(f);
  f.blockout.building=false;
  f.blockout.handles.focus=undefined;
  s.waiting=undefined;
  s.place="World";
  s.page=s.request=undefined;
  s.hot=s.pressed=false;
  s.spots={};s.panel={};s.part="Object";s.menu=s.view=false;s.projection=undefined;
  s.revision++;
}
/** How far off a building may stand and still be the one they came to change (m). */
const REACH=30;
/** Whether a building stands before them. On the table every one does. */
function facing(f:Forge){
  const blocks=f.blockout.state.blocks,camera=f.editorCamera;
  if(f.view?.active||!camera)return !!f.view?.active&&blocks.length>0;
  camera.updateWorldMatrix(true,false);f.group.updateWorldMatrix(true,false);
  const eye=f.group.worldToLocal(camera.getWorldPosition(new Vector3()));
  const seen=new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorld.clone().invert()).multiply(f.group.matrixWorld));
  return blocks.some(q=>{
    const box=new Box3();
    for(const u of [q.x,q.x+q.w])for(const v of [q.z,q.z+q.d])for(const y of [q.y,q.y+q.h]){
      const p=toPlan(q.frame,u,v);
      box.expandByPoint(new Vector3(p.x,y,p.z).multiplyScalar(.001));
    }
    return box.distanceToPoint(eye)<REACH&&seen.intersectsBox(box);
  });
}
export function chooseMode(f:Forge,name:Workspace,studio?:()=>void){
  const s=buildMode(f),b=f.blockout;
  s.menu=s.view=false;
  s.waiting=undefined;
  if(s.name===name)return s.update();
  if(s.held){
    s.waiting={from:s.name,name,studio};
    return f.refuse("Finish the gesture to switch to "+name+".");
  }
  if(f.transitioning||f.playing||f.placing)return f.refuse("Finish the current action first.");
  // Object edits need a full drawing. Calling setMode with a brush on a stream
  // would start editStream and could load or copy a world on a mode press.
  if(name==="Build"&&f.stream)return f.refuse("Open Worlds and save a full copy to edit objects.");
  s.remember();
  const entry=s.spots[s.place];
  if(name==="Studio"){
    studio?.();
    return s.update();
  }
  if(s.name==="Studio")f.closeStudio(false);
  s.place=name;
  b.building=name==="Build";
  const spot=s.spots[name];
  f.panel=spot?.panel??(b.building?"build":"terrain");
  if(spot)b.layer=spot.layer;
  f.setMode(spot?.mode??"off",spot?spot.tool:b.building?(entry?.pick||entry?.model||facing(f)?"select":"room"):null,spot?.panel==="comments");
  const from=spot??(b.building?entry:undefined),pick=from?.pick;
  const target=pick&&(pick.light?b.state.lights:b.state.blocks)[pick.index];
  // An intervening paint edit can replace the room object without
  // changing the selected geometry. Never fall back to the next brush.
  const geometry=(item:unknown)=>JSON.stringify(item,(key,v)=>key==="skins"?undefined:v);
  b.pick=pick&&target&&(target===from.object||geometry(target)===geometry(from.object))?pick:null;
  // A chosen model goes along too, as long as it stands as it did.
  const model=b.pick?undefined:from?.model,pose=model&&posesOf(b.state,model.hash)?.[model.copy];
  b.copy=model&&b.tool==="select"&&JSON.stringify(pose)===JSON.stringify(model.pose)?{hash:model.hash,copy:model.copy}:undefined;
  const wall=from?.wall;
  if(b.pick && wall?.index===b.pick.index &&
     (b.selectedBlock?.gone?.includes(wall.wall) || wall.cut>=0 &&
      !b.selectedBlock?.openings?.filter(o=>o.wall===wall.wall)[wall.cut]))b.pick=null;
  b.wallTarget=b.pick && from?.wall?.index===b.pick.index?from.wall:undefined;
  b.restoreFace?.(b.pick?from?.hit:undefined,b.pick?from?.choice:undefined);
  if(b.pick && b.selectedBlock && from?.pen && !from.pen(b.selectedBlock,b.pick.index)){
    b.pick=null;b.wallTarget=undefined;b.restoreFace?.();
  }
  if(b.handles){b.handles.focus=b.building?s.part:undefined;b.handles.clip=undefined;}
  if(b.building){
    s.request=s.page??(!spot&&b.selectedBlock?.type==="room"?"Room":undefined);
    if(s.part==="Point"&&b.handles&&!b.selectedBlock?.sketch&&canClip(b.selectedBlock,!!b.state.joints?.some(pair=>pair.includes(b.pick?.index??-1))))b.handles.clip=b.selectedBlock;
  }
  b.highlight();
  if(f.inXR){if(spot?.wrist||b.building||f.editing)f.wrist.open(spot?.wrist);else f.wrist.home();}
  // After the wrist: its open and home both close the heightmap.
  spot?.height?.();
  s.desk?.restore(name);
  s.update();
}
/** Studio closes by itself (its ×, Escape, the wrist, a thing that goes into the world): as if they had chosen the mode they came from. */
export function leaveStudio(f:Forge){
  const s=buildMode(f);
  if(s.held||f.transitioning||f.playing||f.placing||!s.spots[s.place])return false;
  chooseMode(f,s.place);
  return f.panel!=="studio";
}
// Only after a completed room or Build brush gesture (never on load or Undo).
export function roomDrawn(f:Forge){
  const b=f.blockout,s=buildMode(f);
  if(!b.selectedBlock||b.selectedBlock.type!=="room"&&!b.building)return;
  if(s.name==="World"){
    s.remember();
    s.spots.World!.pick=null;
    s.place="Build";
  }
  b.building=true;
  // The tool stays in hand for the next piece. The new one is chosen, and its dots wait for Select: there a drag pulls, here it draws.
  s.part="Object";s.page=s.request=undefined;
  if(b.handles)b.handles.focus="Object";
  s.update();
}
/** Whether a drag in Build draws a wall, a room or a floor. */
export const drawsPieces=(f:Forge)=>buildEnabled&&!!f.blockout.building&&["room","wall","floor","shape"].includes(f.blockout.tool??"");
