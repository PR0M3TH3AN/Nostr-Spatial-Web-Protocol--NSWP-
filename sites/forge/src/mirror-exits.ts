import * as T from "three";
import type {Cell,Hole,Rooms} from "./room-view.js";

// After crossing the bank, a reflected ray rises. Every point in the
// next room lies at eye + s*(door-eye) for some s >= 1. For each axis
// intersect the allowed interval of s with the other two. A single s
// must work on all three, even for a grazing ray across two doorways.
const axes=["x","y","z"] as const;
function reaches(eye:T.Vector3,door:T.Box3,target:T.Box3){
  let lo=1,hi=Infinity;
  for(const a of axes){
    const l=door.min[a]-eye[a],h=door.max[a]-eye[a];
    const near=target.min[a]-eye[a],far=target.max[a]-eye[a];
    // s*l <= far and s*h >= near
    if(l>0)hi=Math.min(hi,far/l);
    else if(l<0)lo=Math.max(lo,far/l);
    else if(far<0)return false;
    if(h>0)lo=Math.max(lo,near/h);
    else if(h<0)hi=Math.min(hi,near/h);
    else if(near>0)return false;
    if(lo>hi)return false;
  }
  return true;
}

export type MirrorLimit={areas:T.Box3[];allows:(box:T.Box3)=>boolean};

// Prove that ALL above-water openings lead into rooms whose exits
// cannot be reached. Treat sliding doors as open, just as Rooms does.
// Keep the old wider cut if a room is unknown or either eye can see on.
export function mirrorLimit(rooms:Pick<Rooms,"behind">,cell:Cell,holes:Hole[],eyes:T.Camera[],level:number):MirrorLimit|undefined{
  if(holes.length>4)return;
  const above=(box:T.Box3)=>{
    box.expandByScalar(.02);
    box.min.y=Math.max(box.min.y,level-.02);
    return box;
  };
  const origins=eyes.map(e=>new T.Vector3().setFromMatrixPosition(e.matrixWorld));
  const home=above(cell.box.clone()),areas=[home];
  const paths:{room:T.Box3;door:T.Box3}[]=[];
  for(const hole of holes){
    if(hole.axis==="y")return;
    const next=rooms.behind(cell.block,hole);
    if(!next||next.holes.length>32)return;
    const door=above(new T.Box3().set(hole.min,hole.max));
    if(door.isEmpty())return;
    for(const h of next.holes){
      const exit=above(new T.Box3().set(h.min,h.max));
      if(!exit.isEmpty()&&origins.some(eye=>reaches(eye,door,exit)))return;
    }
    const room=above(next.box.clone());
    // The entire opening must land in the next room. Do not bridge a gap.
    if(!room.containsBox(door))return;
    paths.push({room,door});
    areas.push(room);
  }
  return {areas,allows:box=>home.intersectsBox(box)||paths.some(p=>
    p.room.intersectsBox(box)&&origins.some(eye=>reaches(eye,p.door,box)))};
}
