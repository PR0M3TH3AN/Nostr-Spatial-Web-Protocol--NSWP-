import type { Part } from "./room-costs-plan.js";

// Feet in metres, yaw in degrees, zero towards -Z. The visitor keeps their
// own head height. Only the stable IDs below are reportable.
export type CostSpot = { id:string; name:string; x:number; y:number; z:number; yaw:number; parts:readonly Part[] };
const face = (dx:number,dz:number) => Math.atan2(-dx,-dz)*180/Math.PI;
export const x10 = [
  { id:"desk", name:"Guard room", x:4.4,y:0,z:6.55,yaw:face(2.3,-.15), parts:["close-up","evening","furniture","contact-shadows"] },
  { id:"corridor", name:"Corridor", x:.64,y:0,z:-8.65,yaw:face(-1.39,-2.9), parts:["close-up","small-pieces","marks"] },
  { id:"control", name:"Control room", x:3.34,y:0,z:.89,yaw:face(2.56,-2.01), parts:["close-up","contact-shadows"] },
  { id:"lab", name:"Lab", x:3.67,y:0,z:-7.77,yaw:face(2.78,-3.65), parts:["close-up","small-pieces"] },
  { id:"plant", name:"Generator room", x:-5.55,y:0,z:1.14,yaw:face(-1.61,-2.44), parts:["furniture","small-pieces"] },
  { id:"flooded", name:"Flooded floor", x:8.18,y:-3,z:-24.87,yaw:face(-1.18,-1.98), parts:["reflections","water","close-up"] },
  { id:"yard", name:"Yard", x:0,y:-.012,z:14,yaw:0, parts:["outside","plants","marks"] },
  { id:"road", name:"Road", x:-.48,y:-.834,z:27.05,yaw:face(-1.16,-6.95), parts:["plants","marks"] },
  { id:"mountain", name:"Mountain from the road", x:12,y:-.473,z:50,yaw:face(-12,-52), parts:["plants","land"] },
] as const satisfies readonly CostSpot[];
export type X10Map = `x10-${typeof x10[number]["id"]}`;
/** When a spot cannot finish its first pass, use its own timings first.
 * Break ties in itinerary order except at the desk, where furniture led the first run. */
export function shortOrder(spot: CostSpot): readonly Part[] {
  return spot.id === "desk" ? ["furniture", "close-up", "evening", "contact-shadows"] : spot.parts;
}
/** Only in a build made with --x10-speed-tour: until BitPulse knows the nine spots and the new parts, it turns them away. */
declare const __x10SpeedTour: boolean;
export const tellsTour = typeof __x10SpeedTour !== "undefined" && __x10SpeedTour;
/** What the guard room's own tests call it. Before X10 it was another room, and its figures don't mix with these. */
export const guardMap = tellsTour ? "x10-desk" as const : "guard" as const;
