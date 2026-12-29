import { original } from "./catalog.js";
import { normalize } from "./voxel/recipe.js";
import { studio } from "./voxel/studio.js";

// Integration may open a fresh, local sample in the editor. Only the trial
// imports it here. A preview never replaces an open world or writes a save.
export function tourLandscape() {
  const peak = {id:1,op:"add",radiusMm:4000,pointsMm:[[-9200,4000,-4500]],
    profile:{curve:"round",form:"mountain",core:25,height:1600,noise:60,scale:3000}};
  const cave = {id:2,op:"dig",radiusMm:1300,pointsMm:[[-9200,3000,-4500],[-9200,3900,1100]]};
  return normalize({
    seed:20261108,terrain:{heightMm:1800},edits:[peak,cave,...Array.from({length:18},(_,i)=>({
      id:i+3,op:i%4===2?"dig":"add",radiusMm:1350,
      pointsMm:[[6500+(i%6)*1550,4000,-12500+Math.floor(i/6)*1850]],
      profile:{curve:"round",core:20,height:220,noise:45,scale:1200},
    }))],
    studio:{...studio(),surface:"natural",paint:original,
      blocks:[{type:"room",x:1600,y:3830,z:1000,w:5400,d:4400,h:3600,thickness:150,
        door:"-X",windows:true,roof:true,roofStyle:"gable",finish:"orange"}],
      marks:[
        {kind:"river",after:1,radius:1200,depth:700,natural:true,
          points:[[-23000,9200,4000],[-10500,7400,3900],[0,8100,3800],[9500,6500,3700],[23000,7300,3600]]},
        {kind:"forest",radius:7000,points:[[8000,-9000,4000],[14000,-8000,4000]],scale:90},
        {kind:"clear",radius:3000,points:[[11000,-8500,4000]]},
        {kind:"road",radius:1200,points:[[-1800,-16000,4000],[-1400,3000,4000],[500,3500,4000]],
          road:{surface:"dirt",line:"None",walk:0}},
      ],plants:[{kind:"pine",x:-3200,z:-3200}],
      rules:[{when:"enter",area:1,channel:2,set:"on"}],
    },
  });
}

// The Quest tour builds this module as its own short-lived worker. Project
// the same locked drawing onto three bases. No editor or live world enters.
import { captureLayers, reviewGround } from "./layers-ground.js";
import { drawingRecipe } from "./layers-drawing.js";
import { layersBuild, protect } from "./layers-seeds.js";
import { layerNames } from "./layers-list.js";
import { rootStride } from "./prepared-roots.js";
import { fieldReader } from "./voxel/field.js";

export function groundSamples() {
  const first = captureLayers(tourLandscape(), { protect });
  const locked = new Set(layerNames.filter(name => name !== "Ground"));
  const { seed, studio } = first.world;
  const segments = 64;
  const side = 48;
  const maps = [seed, seed + 1, seed + 2].map(number => {
    const view = number === seed ? first : reviewGround(first, { seed: number }, new Map(), locked).view;
    const { top } = fieldReader(drawingRecipe(view));
    const step = side * 1000 / segments;
    const heights = Float32Array.from({length:(segments+1)**2}, (_,i) =>
      top((i%(segments+1)-segments/2)*step, (Math.floor(i/(segments+1))-segments/2)*step)/1000);
    return { seed: number, heights };
  });
  const trees = [];
  const roots = first.roots?.rows;
  if (roots) for (let i=0;i<roots.length;i+=rootStride) {
    const y = roots[i+2], h = roots[i+10]-y;
    if (h>1) trees.push({ x:roots[i+1], y, z:roots[i+3], h });
  }
  const river = studio!.marks!.find(m => m.kind === "river")!;
  const room = studio!.blocks[0];
  return { side, segments, maps, trees, river, room };
}
export type GroundSamples = ReturnType<typeof groundSamples>;

if (layersBuild && typeof self !== "undefined" && typeof document === "undefined") {
  self.onmessage = () => self.postMessage(groundSamples());
}
