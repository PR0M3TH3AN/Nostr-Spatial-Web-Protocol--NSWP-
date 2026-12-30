import { Vector3 } from "three";
import { defaultEntrance } from "./entities.js";
import { finishShape } from "./room-material.js";
import { roomLooks } from "./room-looks.js";
import { sidesOf } from "./shape-tools.js";
import type { ShapeKind } from "./voxel/free-shapes.js";
import { newRecipe, normalize } from "./voxel/recipe.js";
import { asRound, copyPiece, cutShape, drawnShape, turnShape } from "./voxel/shape-edit.js";
import { studio, type Block } from "./voxel/studio.js";

const X = new Vector3(1, 0, 0), Z = new Vector3(0, 0, 1);

/** Everything that shapes are for, in one place: a stone bridge with ramps over a ditch, a wall with six leaning buttresses, a leaning wall with an arch, and the four by themselves. */
export function shapeTour() {
  const r = newRecipe(59, 64), s = studio();
  Object.assign(r.terrain, { baseMm: 0, heightMm: 0 });
  r.edits.push({ id: 1, op: "dig", radiusMm: 3000, pointsMm: [[0, 1000, -26000], [0, 1000, 26000]] });
  Object.assign(s, { surface: "natural", azimuth: 35, atmosphere: { minutes: 930, clouds: 20, scale: 65, speed: 6, haze: 10, shadows: true } });
  /** Drawn from one corner to the other, as by hand, in mm. */
  const made = (kind: ShapeKind, [x, y, z]: number[], [w, h, d]: number[], look: keyof typeof roomLooks, way = 1): Block => {
    const b = drawnShape({ type: "floor", x: x!, y: y!, z: z!, w: w!, h: h!, d: d!, thickness: 200, finish: "gray" }, kind, way > 0 ? [0, 0, 0] : [1, 0, 1], way > 0 ? [1, 0, 1] : [0, 0, 0]);
    return sidesOf(b.shape!).reduce((p, on) => finishShape(p, on, roomLooks[look]!), b);
  };
  const opened = (b: Block, open: [number, number], rise: number) => asRound(b, { ...b, shape: { ...b.shape!, open, rise } });
  const bridge = opened(made("arch", [-4000, -2000, -1500], [8000, 3600, 3000], "Stone"), [6000, 3000], 3000);
  s.blocks.push(bridge, made("wedge", [-9000, 0, -1500], [5000, 1600, 3000], "Stone"), made("wedge", [4000, 0, -1500], [5000, 1600, 3000], "Stone", -1));
  for (const z of [-1500, 1250]) {
    // End the rail on the flat deck, with a stone post at each ramp.
    s.blocks.push(made("block", [-3700, 1600, z], [7400, 800, 250], "Brick"));
    for (const x of [-4000, 3700]) s.blocks.push(made("block", [x, 1600, z < 0 ? z : 1200], [300, 1000, 300], "Stone"));
  }
  // A wall that leans on nothing, and what holds it.
  s.blocks.push(made("block", [8000, 0, -13000], [15000, 4500, 400], "Tile"));
  s.blocks.push(turnShape(made("block", [8600, -300, -12500], [600, 4000, 800], "Brick"), X, -16));
  for (let i = 0; i < 5; i++) copyPiece(s, s.blocks.length - 1, { x: 2600 });
  s.blocks.push(turnShape(made("block", [-14500, 200, -9000], [2000, 2000, 2000], "Stone"), Z, 25), made("wedge", [-11000, 0, -9000], [2500, 1800, 2000], "Brick"));
  const column = made("cylinder", [-7000, 0, -8800], [1400, 4000, 1400], "Stone");
  Object.assign(column.shape!, { base: 300, cap: 300 });
  s.blocks.push(column, cutShape(made("cylinder", [-5000, 0, -8800], [1400, 4000, 1400], "Stone"), new Vector3(-4300, 2600, -8100), new Vector3(.5, 1, 0)));
  // A wall that leans away, with an arch to walk through.
  s.blocks.push(turnShape(opened(made("arch", [-13500, -300, 9000], [7000, 4500, 500], "Brick"), [2400, 3300], 1200), X, 12));
  s.entities = [{ ...defaultEntrance, x: -12000, z: 6000, yaw: 300 }];
  return normalize({ ...r, studio: s });
}
