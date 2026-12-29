import { canClip } from "./voxel/face-edit.js";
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
  return {mode:f.mode,tool:b.tool,panel:f.panel,pick:b.pick,wall:b.wallTarget,layer:b.layer,
    object:b.selectedBlock??b.selectedLight,wrist:f.wrist.at};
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
  desk?:{remember:(mode:Workspace)=>void;restore:(mode:Workspace,page?:BuildPage,tool?:boolean)=>void};
  remember(){
    this.desk?.remember(this.name);
    if(this.name==="Build"&&this.f.inXR)this.page=wristPage(this.f.wrist.at);
    if(this.name!=="Studio")this.spots[this.name]=capture(this.f);
  }
  update(){
    this.revision++;
    this.f.refreshActions();
  }
  show(page?:BuildPage){
    const f=this.f;
    this.request=this.page=page;
    if(f.inXR)f.wrist.open(page==="Materials"?(f.blockout.selectedBlock?.type==="room"?"skins":"surface"):page==="Openings"?"openings":page==="Draw & pull"?"draw":page?"room":undefined);
    this.desk?.restore(this.name,page,true);
    this.update();
  }
  select(part:Part,page?:BuildPage){
    const f=this.f,b=f.blockout;
    if(f.busyDrawing)return;
    f.panel="build";
    if(b.tool!=="select")f.setMode("off","select");
    this.part=part;
    b.penFace?.cancel();b.fitOpening=undefined;
    if(part!=="Face")b.wallTarget=undefined;
    if(b.handles){
      b.handles.focus=part;
      b.handles.clip=part==="Point"&&!b.selectedBlock?.sketch&&canClip(b.selectedBlock,!!b.state.joints?.some(pair=>pair.includes(b.pick?.index??-1)))?b.selectedBlock:undefined;
    }
    b.highlight();
    this.show(page??(part==="Face"?"Materials":b.selectedBlock?.type==="room"?"Room":undefined));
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
  s.place="World";
  s.page=s.request=undefined;
  s.hot=s.pressed=false;
  s.spots={};s.panel={};s.part="Object";s.menu=s.view=false;s.projection=undefined;
  s.revision++;
}
export function chooseMode(f:Forge,name:Workspace,studio?:()=>void){
  const s=buildMode(f),b=f.blockout;
  s.menu=s.view=false;
  if(f.transitioning||f.playing||f.busyDrawing||f.placing)return f.refuse("Finish the current action first.");
  if(s.name===name)return s.update();
  // Object edits need a full drawing. Calling setMode with a brush on a stream
  // would start editStream and could load or copy a world on a mode press.
  if(name==="Build"&&f.stream)return f.refuse("Open Worlds and save a full copy to edit objects.");
  const entry=capture(f);
  s.remember();
  if(name==="Studio"){
    studio?.();
    return s.update();
  }
  if(s.name==="Studio")f.closeStudio();
  s.place=name;
  b.building=name==="Build";
  const spot=s.spots[name];
  f.panel=spot?.panel??(b.building?"build":"terrain");
  if(spot)b.layer=spot.layer;
  f.setMode(spot?.mode??"off",spot?spot.tool:b.building?(entry.pick?"select":"room"):null,spot?.panel==="comments");
  const from=spot??(b.building?entry:undefined),pick=from?.pick;
  const target=pick&&(pick.light?b.state.lights:b.state.blocks)[pick.index];
  b.pick=pick&&target&&(target===from.object||JSON.stringify(target)===JSON.stringify(from.object))?pick:null;
  b.wallTarget=b.pick?from?.wall:undefined;
  if(b.handles){b.handles.focus=b.building?s.part:undefined;b.handles.clip=undefined;}
  if(b.building){
    s.request=s.page??(!spot&&b.selectedBlock?.type==="room"?"Room":undefined);
    if(s.part==="Point"&&b.handles&&!b.selectedBlock?.sketch&&canClip(b.selectedBlock,!!b.state.joints?.some(pair=>pair.includes(b.pick?.index??-1))))b.handles.clip=b.selectedBlock;
  }
  b.highlight();
  if(f.inXR){if(spot?.wrist||b.building||f.editing)f.wrist.open(spot?.wrist);else f.wrist.home();}
  s.desk?.restore(name);
  s.update();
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
  s.select("Object");
}
