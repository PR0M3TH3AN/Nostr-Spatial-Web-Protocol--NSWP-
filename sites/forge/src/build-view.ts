import { Vector3 } from "three";
import { buildMode } from "./build-mode.js";
import { neighbors } from "./build-openings.js";
import { defaultEntrance } from "./entities.js";
import type { Forge } from "./forge.js";
import { corners } from "./voxel/face-edit.js";
import { connected, toPlan } from "./voxel/frame.js";
import { front } from "./voxel/openings.js";
import { contains } from "./voxel/sketch.js";
import { worldBasis } from "./voxel/skins.js";
import type { Block, Studio } from "./voxel/studio.js";

// Only the framing rectangle depends on selection. All world geometry remains
// under the same overview transform, including water and unrelated buildings.
export function framing(s:Studio,index:number){
  const ids=connected(s,index);
  for(const i of ids)for(const j of neighbors(s,i))if(!ids.has(j))
    for(const k of connected(s,j))ids.add(k);
  const b=s.blocks[index];
  if(ids.size===1)return b;
  let x=Infinity,y=Infinity,z=Infinity,right=-Infinity,back=-Infinity,top=-Infinity;
  for(const i of ids){
    const q=s.blocks[i];
    y=Math.min(y,q.y);top=Math.max(top,q.y+q.h);
    for(const u of [q.x,q.x+q.w])for(const v of [q.z,q.z+q.d]){
      const p=toPlan(q.frame,u,v);
      x=Math.min(x,p.x);right=Math.max(right,p.x);
      z=Math.min(z,p.z);back=Math.max(back,p.z);
    }
  }
  return {x,y,z,w:right-x,d:back-z,h:top-y};
}

// Check the visitor's own position, not the other seven arrival slots.
// A hole onto the floor below isn't a safe substitute for this floor.
function landing(f:Forge,b:Block){
  const rim=corners(b);
  for(const u of [.5,.25,.75,.125,.875])for(const v of [.5,.25,.75,.125,.875]){
    const x=b.x+b.w*u,z=b.z+b.d*v;
    if(!contains(rim,x,z))continue;
    const p=toPlan(b.frame,x,z);
    const spot=f.checkEntrance({...defaultEntrance,x:Math.round(p.x),z:Math.round(p.z),floor:b.y}).spots[0];
    if(!spot.issue&&Math.abs(spot.y-b.y)<=25)return new Vector3(spot.x,spot.y,spot.z).multiplyScalar(.001);
  }
}

export function buildView(f:Forge,inside:boolean,index=f.blockout.pick?.light?undefined:f.blockout.pick?.index){
  const b=f.blockout,s=buildMode(f);
  if(!b.building||s.name!=="Build"||f.playing||f.transitioning||!f.ready||s.held)
    return f.refuse("Finish this action before changing the view.");
  if(f.stream&&!f.stream.editing)return f.refuse("Choose an area to edit first.");
  const room=index===undefined?undefined:b.state.blocks[index];
  let point:Vector3|undefined,yaw:number|undefined;
  if(inside){
    if(room?.type!=="room")return f.refuse("Choose a room to stand inside.");
    point=landing(f,room);
    if(!point)return f.refuse("There’s no clear place to stand in this room.");
    const on=index===b.pick?.index?(b.penFace.selected?.cut.on??b.chosenFace?.on??b.wallTarget?.wall??b.materialTarget?.on):undefined;
    const wall=on===undefined||on==="floor"||on==="ceiling"?front(room):on;
    const [x,z]=worldBasis(room,wall,"out").out;
    yaw=Math.atan2(-x,-z)*180/Math.PI;
  }
  const {pick,wallTarget,materialTarget,chosenFace,fitOpening}=b,pen=b.penFace.bookmark(),state=b.state;
  f.toggleView(!inside,point,false,()=>{
    if(state!==b.state||!b.building)return;
    b.pick=pick;b.wallTarget=wallTarget;b.restoreFace(materialTarget,chosenFace);
    if(pick&&b.selectedBlock)pen?.(b.selectedBlock,pick.index);
    b.fitOpening=fitOpening;
    b.highlight();s.update();
  },{table:!inside&&room?framing(state,index!):undefined,yaw});
}
