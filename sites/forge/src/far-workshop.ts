import type { Choice } from "./agent-library.js";
import { asBackdrop } from "./scenery.js";
import type { Backdrop } from "./voxel/studio.js";
import type { Draft } from "./workshop.js";
import type { Content } from "./workshop-names.js";

export const sceneryTool: Choice = {
  info: {asset:"far-scenery",name:"Far scenery",category:"effect",size:"world",cost:{draws:1},needs:[],
    description:"Adjust the attached copy. Use snapshot alone for a copy of the open 64 m world, remove alone to clear. Turn clockwise in degrees. X, Y and Z set the origin in the small model in meters.",
    takes:["snapshot","remove","turn","scale","x","y","z"]},
  source:{tool:"far-scenery"},
};
export function placement(v: Backdrop) {
  return {scale:v.scale,turn:(360-v.yaw)%360,x:v.x/1000,y:v.y/1000,z:v.z/1000,fitted:!!v.fit};
}
// Rehearsals have the open recipe only. No enumeration or retrieval of other saves.
export function sceneryStep(d: Draft, set: Content) {
  const old = d.lists.rest.get("backdrop")?.is as Backdrop | undefined;
  if (set.snapshot !== undefined || set.remove !== undefined) {
    if (Object.keys(set).length !== 1 || !(set.snapshot || set.remove))
      throw Error("Use snapshot or remove alone.");
    if (set.snapshot) return asBackdrop(d.page.recipe());
    if (!old) throw Error("There is no far scenery here.");
    return undefined;
  }
  if (!old || !Object.keys(set).length) throw Error("Choose a snapshot first, then set its position, turn or scale.");
  const next={...old};
  for (const k of ["x","y","z"] as const) if (set[k] !== undefined) next[k]=Math.round(Number(set[k])*1000);
  if (set.scale !== undefined) next.scale=Number(set.scale);
  if (set.turn !== undefined) next.yaw=((Math.round(-Number(set.turn))%360)+360)%360;
  return next;
}
