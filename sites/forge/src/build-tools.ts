import { buildEnabled, buildMode, chooseMode, type Part } from "./build-mode.js";
import type { Forge } from "./forge.js";
import type { ArmTool } from "./arm-workspace.js";
import { libraryEnabled } from "./library-switch.js";
import { roomLooks } from "./room-looks.js";
import { choices } from "./catalog.js";
import { shapeNames } from "./shape-tools.js";
import { shapeKinds } from "./voxel/free-shapes.js";
import { freeShapes, roundShapes } from "./new-kinds.js";
import { offered } from "./decal-data.js";
import { canClip,corners } from "./voxel/face-edit.js";
import { isStrip } from "./voxel/sketch.js";
import { toPlan } from "./voxel/frame.js";

/** A free wall takes neither openings nor finishes yet. */
export const onlyRooms="Only rooms take this for now.";
/** What was pulled out of a wall has the color of its room, and none of its own yet. */
export const noMaterialYet="This piece can't take a material yet.";
export const rack=[
  ["Tools",["Select","Pan","Library"]],
  ["Shape",["Room","Wall","Curve","Floor",...(freeShapes.open?["Shapes"] as const:[]),"Draw & pull"]],
  ["Openings",["Doors & windows"]],
  ["Surface",["Material","Decal"]],
  ["Special",["Volumes","Signs","Logic"]],
  ["Ground and light",["Dig","Light"]],
] as const;
export type ToolName=typeof rack[number][1][number];
export const symbols:Partial<Record<ToolName,ArmTool>>={Pan:"Pan",Library:libraryEnabled?"Library":"Kits","Doors & windows":"Room","Draw & pull":"Raise",Shapes:"Raise",Curve:"Trace",Material:"Surfaces",Decal:"Paint"};
/** Build goes down to 5 cm. */
export const grids=[50,100,...choices.snap];
/** The next smaller or larger grid. Below the smallest it is off. */
export function stepGrid(b:{free:boolean;snap:number},by:-1|1){
  const i=b.free?-1:grids.filter(mm=>mm<=b.snap).length-1,to=Math.min(grids.length-1,i+by);
  b.free=to<0;
  if(to>=0)b.snap=grids[to]!;
}
export const gridName=(b:{free:boolean;snap:number})=>"Grid "+(b.free?"off":b.snap/1000+" m");
export const tabs=["Materials","Pieces","Decals"] as const;
export type Tab=typeof tabs[number];
/** Rooms, walls and floors stand in the rack already. With shapes to build the strip has those. */
export const tabName=(tab:Tab)=>tab==="Pieces"&&freeShapes.open?"Shapes":tab;
export function track(list:string[],name:string){
  const i=list.indexOf(name);
  if(i>=0)list.splice(i,1);
  list.unshift(name);
}
export function recent(f:Forge,tab:Tab){
  const s=buildMode(f);
  return tab==="Materials"?[...new Set([...s.looks,...Object.keys(roomLooks)])]:
    tab==="Decals"?[...new Set([...s.stamps,...offered])]:freeShapes.open?Object.values(shapeNames):s.pieces;
}
export function partTool(f:Forge,part:Part){
  const b=f.blockout,s=buildMode(f);
  if(f.busyDrawing)return;
  if(!partFits(f,part))
    return f.refuse(b.selectedBlock!.type==="wall"?"A wall has only its ends to pull. Take Scale for them.":"Choose a separate room or a drawn outline for points.");
  s.select(part);
}
/** Whether the chosen piece has edges, or points, that can be taken hold of. With nothing chosen the part goes for the next one. */
export function partFits(f:Forge,part:Part){
  const b=f.blockout,p=b.selectedBlock;
  if(!p||part==="Object"||part==="Face")return true;
  if(part==="Edge")return p.sketch?!isStrip(p):p.type!=="wall";
  return !!p.sketch||canClip(p,!!b.state.joints?.some(pair=>pair.includes(b.pick!.index)));
}
export function toolOn(f:Forge,name:ToolName){
  const s=buildMode(f),b=f.blockout;
  // While the Library is open it is what they work with, as in World.
  if(name==="Library")return libraryEnabled?!!f.library?.active:f.panel==="kits";
  if(f.library?.active)return false;
  if(name==="Pan")return !f.editing;
  if(b.tool==="select")return name===(s.page==="Materials"?"Material":s.page==="Openings"?"Doors & windows":s.page==="Draw & pull"?s.page:"Select");
  if(name==="Wall"||name==="Curve")return b.tool==="wall"&&b.tracing===(name==="Curve");
  if(name==="Shapes")return b.tool==="shape";
  return name==="Dig"?f.digging:b.tool===(name==="Volumes"?"zone":name==="Signs"?"sign":name.toLowerCase());
}
export function useTool(f:Forge,name:ToolName,native:(name:ArmTool)=>void){
  if(f.busyDrawing||f.transitioning||f.playing)return;
  const s=buildMode(f),b=f.blockout;
  const room=name==="Draw & pull"||name==="Doors & windows";
  if(room&&b.selectedBlock&&b.selectedBlock.type!=="room")return f.refuse(onlyRooms);
  // The tool of a shape in hand opens its page, and the shape stays.
  if(name==="Draw & pull"&&b.penFace?.inHand){f.panel="build";return s.show(name,true);}
  // Looking for something changes no tool, and a finish goes on the face that is chosen.
  if(libraryEnabled&&name==="Library")return native("Library");
  b.handles.clip=undefined;b.handles.focus="Object";
  s.part="Object";s.page=s.request=undefined;
  switch(name){
    case "Select":f.putAway?.();return s.select("Object");
    case "Pan":
      // A model in hand goes away first, and the tool from before it is there again.
      if(f.putAway?.())return s.update();
      f.setMode("off");f.panel="build";s.update();return;
    case "Draw & pull": case "Doors & windows": case "Material":
      s.select("Face",name==="Draw & pull"?name:name==="Material"?"Materials":"Openings");
      if(!b.selectedBlock)f.refuse(room?"Press a room first.":"Press the wall, floor or ceiling you want first.");
      return;
    case "Decal": f.panel="entities";f.setMode("off","decal");return s.show();
    case "Library":return native("Kits");
    case "Room":case "Floor":case "Wall":case "Curve":case "Shapes":case "Light":
      track(s.pieces,name);
      f.panel=name==="Light"?"lighting":"build";
      f.setMode("off",name==="Light"?"light":name==="Room"?"room":name==="Floor"?"floor":name==="Shapes"?"shape":"wall");
      b.tracing=name==="Curve";
      // Which shape is chosen on its page, so a phone opens it.
      return s.show(undefined,name==="Shapes");
    default: native(name);
  }
}
/** Walls, rooms and floors are drawn in Build. Asked for in World they open it, with that tool in hand.
 *  A streamed world has no Build: there the tool asks for a full copy first. */
export function drawInBuild(f:Forge,tool:string|null){
  const name=tool==="wall"?"Wall":tool==="room"?"Room":tool==="floor"?"Floor":undefined;
  if(!buildEnabled||!name||f.blockout.building||f.stream)return false;
  chooseMode(f,"Build");
  if(buildMode(f).name==="Build")useTool(f,name,()=>{});
  return true;
}
export function reuse(f:Forge,tab:Tab,label:string,native:(name:ArmTool)=>void,invoke:(id:string)=>void){
  if(!label||f.busyDrawing)return;
  if(tab==="Pieces"){
    const kind=freeShapes.open&&shapeKinds.find(k=>shapeNames[k]===label);
    if(!kind)return useTool(f,label as ToolName,native);
    f.blockout.shapeKind=kind;
    return useTool(f,"Shapes",native);
  }
  if(tab==="Decals"){
    useTool(f,"Decal",native);f.stickers.kind=label as typeof offered[number];f.stickers.erase=false;
    track(buildMode(f).stamps,label);buildMode(f).update();return;
  }
  const p=f.blockout.selectedBlock;
  if(p?.type!=="room")return f.refuse(p?onlyRooms:"Press the wall, floor or ceiling you want first.");
  if(f.blockout.penFace?.selected){
    if(!roundShapes.open)return f.refuse(noMaterialYet);
    return invoke("fg-skin-look-"+label.toLowerCase().replace(" ","-"));
  }
  useTool(f,"Material",native);
  invoke("fg-skin-look-"+label.toLowerCase().replace(" ","-"));
}

// A second orthographic drawing beside the live perspective, in world coordinates.
// Include adjacent rooms, but fit to the selection so a distant path cannot shrink the view.
export function projection(f:Forge,g:CanvasRenderingContext2D,w:number,h:number,view=buildMode(f).projection){
  const b=f.blockout,p=b.selectedBlock,side=view==="Side";
  g.save();g.beginPath();g.rect(0,0,w,h);g.clip();
  g.fillStyle="#192026";g.fillRect(0,0,w,h);
  if(p){
    const points=(a:typeof p)=>{
      const pts=corners(a).map(([x,z])=>toPlan(a.frame,x,z));
      if(!side)return pts;
      const xs=pts.map(k=>k.x),l=Math.min(...xs),r=Math.max(...xs);
      return [{x:l,z:-a.y},{x:r,z:-a.y},{x:r,z:-a.y-a.h},{x:l,z:-a.y-a.h}];
    };
    const pts=points(p),xs=pts.map(k=>k.x),zs=pts.map(k=>k.z);
    const x=(Math.min(...xs)+Math.max(...xs))/2,z=(Math.min(...zs)+Math.max(...zs))/2;
    const k=.72*Math.min(w/Math.max(2000,Math.max(...xs)-Math.min(...xs)),h/Math.max(2000,Math.max(...zs)-Math.min(...zs)));
    g.translate(w/2-x*k,h/2-z*k);
    g.strokeStyle="#34414a";g.lineWidth=1;g.beginPath();
    for(let i=Math.floor(x/1000-w/k/2000);i<=x/1000+w/k/2000;i++){g.moveTo(i*1000*k,z*k-h);g.lineTo(i*1000*k,z*k+h);}
    for(let i=Math.floor(z/1000-h/k/2000);i<=z/1000+h/k/2000;i++){g.moveTo(x*k-w,i*1000*k);g.lineTo(x*k+w,i*1000*k);}
    g.stroke();
    for(const a of b.state.blocks){
      g.beginPath();for(const pt of points(a))g.lineTo(pt.x*k,pt.z*k);
      g.closePath();g.strokeStyle=a===p?"#ffcf72":"#a9bcc5";g.lineWidth=a===p?3:1.5;g.stroke();
    }
  }else{g.fillStyle="white";g.fillText("Select a piece",14,35);}
  g.restore();
}
