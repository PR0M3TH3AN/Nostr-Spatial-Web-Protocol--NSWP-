import { concrete, paintedMetal, wornPaint } from "./bunker-materials.js";
import { starterMaterials } from "./finish-presets.js";
import { colors, roomLooks } from "./room-looks.js";
import { textures, type FinishLayer, type Noise } from "./environment.js";
import { building, type Part } from "./studio-model.js";
import { furniture } from "./studio-limits.js";

type Building = (typeof building)[number];
let recipes: Record<Building, FinishLayer> | undefined;

// Stable, local tiles. A change to a room's paint never repaints a pinned chair.
function presets(): Record<Building, FinishLayer> {
  const [brick, boards, alloy] = starterMaterials();
  const grain = (kind: "grain" | "strata", angle = 0): Noise =>
    [textures.indexOf(kind), 160, 31, 45, 3, angle, 28];
  function finish(color: number, low: number, high: number, rough: number, pattern: Noise, opacity = 62): FinishLayer {
    return { color, rough, bump: 14, layers: [
      { noise: pattern, ramp: [[0, low], [100, high]], blend: "Normal", opacity },
    ] };
  }
  const oak = boards.layer;
  const cloth = finish(colors.Sage, 0x52615d, 0xc0c7b5, 96, grain("strata"));
  cloth.layers!.push({ ...cloth.layers![0], noise: grain("strata", 90), blend: "Multiply", opacity: 35 });
  return {
    // One cut board per part. Keep the oak ramp and secondary grain, omit the plank joints.
    Oak: { ...oak, layers: [{ ...oak.layers![0], noise: grain("strata"), bump: [grain("strata"), 46, 54],
      opacity: 15 }, oak.layers![1]] },
    Walnut: finish(colors.Walnut, 0x482a1b, 0x916141, 53, grain("strata")),
    Plaster: finish(roomLooks.Plaster.tint, 0xcac2b5, 0xf3f1df, 90, grain("grain")),
    Steel: { ...finish(alloy.layer.color!, 0x67747c, alloy.layer.tint!, alloy.layer.rough!, grain("strata"), 12), reflect: 36 },
    Concrete: concrete,
    Rust: { ...paintedMetal, color: 0x9a5132, rough: 83 },
    Cloth: cloth,
    Brick: brick.layer,
    "Painted steel": wornPaint,
  };
}

export function buildingLayer(name: Part["finish"]) {
  if (furniture && building.includes(name as Building)) return (recipes ??= presets())[name as Building];
}
