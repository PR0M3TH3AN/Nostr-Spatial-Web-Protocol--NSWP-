import { roomLooks } from "./room-looks.js";
import { original } from "./catalog.js";
import { defaultEntrance } from "./entities.js";
import { finishFace } from "./room-material.js";
import { extendRoom } from "./voxel/architecture.js";
import { DEFAULTS, normalize, type Recipe } from "./voxel/recipe.js";
import { studio } from "./voxel/studio.js";

/** The living room faces the lake. Look through the east passage into the study. */
export function lakeside(): Recipe {
  const s = studio();
  s.surface = "natural";
  s.entities = [{ ...defaultEntrance, x: -2000, z: 6500 }];
  s.atmosphere = { minutes: 945, clouds: 32, scale: 55, speed: 20, haze: 24, shadows: true };
  s.paint = {
    ...original, gray: 0x978373, orange: 0x997250,
    finishes: {
      gray: { pattern: "grain", mix: 23, tint: 0x685849, bump: 18, rough: 74 },
      orange: { pattern: "grain", mix: 32, tint: 0x684735, rough: 62 },
      cobble: { color: 0x929084, pattern: "clouds", tint: 0x504f47, mix: 63, bump: 48 },
      sidewalk: { color: 0xffe3b3, pattern: "clouds", mix: 12, rough: 85 },
    },
  };
  s.marks = [{ kind: "pond", enclosed: true, natural: true, depth: 2200, radius: 1500,
    points: [[-12000,-11500],[-7000,-8500],[1500,-8250],[9000,-10000],[13500,-16000],
      [9000,-21000],[-3000,-23500],[-13500,-19000],[-12000,-11500]].map(([x,z]) => [x,z,-250]) }];
  s.plants = [[-9500,1000],[-8200,-6000],[8600,-5200],[14000,-10500],[11000,5400],
    [-15100,-10500],[-16700,-16300],[5000,-24000],[-5000,-25800],[9600,-23100],
    [17000,-19000],[6100,9000],[-12000,10000]].map(([x,z]) => ({ kind: "pine", x, z }));
  s.blocks.push({ type: "room", x: -5000, y: 100, z: -5000, w: 6000, d: 5000, h: 3000, thickness: 200,
    finish: "gray", profile: "timber", trim: true, roof: true, roofStyle: "gable", roofPitch: 40,
    openings: [{ wall: "-Z", width: 3200, height: 1500, offset: 0, sill: 750 }] });
  extendRoom(s, 0, "+X", 4000);
  s.blocks[1].openings = [{ wall: "-Z", width: 1900, height: 1400, offset: 0, sill: 850 }];
  s.blocks[1].roofStyle = "gable";
  s.blocks[1].roofPitch = 34;
  s.lights = [-2000,3000].map(x => ({ x, y: 1320, z: x<0?-2820:-2050, color: 0xfff7ed, power: 19, range: 5500 }));
  finishFace(s, 0, { on: "floor" }, { finish: "orange", pattern: "boards", scale: 85, y: 75 });
  finishFace(s, 0, { on: "ceiling" }, { finish: "sidewalk", pattern: "boards", turn: 90 });
  for (const on of ["floor", "ceiling"] as const) finishFace(s, 1, { on }, { lineUp: true });
  finishFace(s, 1, { on: "+X", side: "in" }, { finish: "cobble", pattern: "stone", scale: 140 });
  for(const on of ["-Z","+Z","-X"] as const)finishFace(s,1,{on,side:"in"},roomLooks.Plaster);
  finishFace(s,0,{on:"-X",side:"in"},roomLooks.Stone);
  // Thin eaves share the construction batch and leave both roof planes intact.
  for (const z of [-5260,0]) s.blocks.push({type:"wall",x:-5160,y:3090,z,w:10320,d:260,h:170,thickness:170,finish:"orange"});
  return normalize({ seed: 32, boundsMm: DEFAULTS.boundsMm, terrain: { preset: "rolling-hills", baseMm: 0, heightMm: 0 },
    edits: [
      { id: 1, op: "add", radiusMm: 9500, pointsMm: [[-20000,-5200,-16000],[-21000,-4100,-5000],[-20000,-7000,8000]] },
      { id: 2, op: "add", radiusMm: 8500, pointsMm: [[-13000,-5500,-29500],[3000,-4100,-28700],[18000,-5400,-25000]] },
      { id: 3, op: "add", radiusMm: 9000, pointsMm: [[19000,-6500,-16000],[22000,-3800,-1000]] },
    ], studio: s });
}
