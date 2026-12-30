import type { Schema } from "./workshop.js";
import { choices, selecting } from "./studio-select.js";

export const actions = [...choices,"status","object","face","edge","point","pick","add","box","hide","show","lock","unlock",
  "wire","through","separate","extrude","inset","move","turn","scale","distance"] as const;
export type SelectCommand = {
  action: typeof actions[number]; ids?: number[]; axis?: "x"|"y"|"z"; value?: number;
  rect?: number[]; each?: boolean;
};
export const studioCommands = (again:Schema) => selecting ? [{
  name:"studio_mesh",
  description:"Edit the active Studio box or plane. Start with face, edge or point. Status returns zero-based IDs and local centers in mm. Object leaves editing. Pick replaces, add extends. Box uses local bounds. Loop and ring follow edges. Move by mm on a local axis, turn about Y in degrees, scale by a factor. Extrude or inset selected faces 1–100 mm. Distance adjusts the last tool.",
  inputSchema: {
    type:"object",additionalProperties:false,required:["action"],properties:{
      id:again, action:{type:"string",enum:actions},
      ids:{type:"array",minItems:1,maxItems:768,items:{type:"integer",minimum:0}},
      axis:{type:"string",enum:["x","y","z"]},value:{type:"number"},each:{type:"boolean"},
      rect:{type:"array",description:"Box in local mm [minX,minY,minZ,maxX,maxY,maxZ].",minItems:6,maxItems:6,items:{type:"number"}},
    }
  } satisfies Schema
}] : [];
