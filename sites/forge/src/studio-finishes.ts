import { speedTests } from "./speed-flag.js";
import { concrete, paintedMetal, wornPaint } from "./bunker-materials.js";
import { starterMaterials } from "./finish-presets.js";
import { roomLooks } from "./room-looks.js";
import { textures, type FinishLayer, type Noise } from "./environment.js";
import type { Part } from "./studio-model.js";
import { readFurniture as furniture } from "./studio-limits.js";

const layered = ["Plaster", "Steel", "Concrete", "Rust", "Brick", "Painted steel"] as const;
type Building = (typeof layered)[number];
let recipes: Record<Building, FinishLayer> | undefined;

// Stable, local tiles. A change to a room's paint never repaints a pinned chair.
function presets(): Record<Building, FinishLayer> {
  const [brick, , alloy] = starterMaterials();
  const grain = (kind: "grain" | "strata", angle = 0): Noise =>
    [textures.indexOf(kind), 160, 31, 45, 3, angle, 28];
  function finish(color: number, low: number, high: number, rough: number, pattern: Noise, opacity = 62): FinishLayer {
    return { color, rough, bump: 14, layers: [
      { noise: pattern, ramp: [[0, low], [100, high]], blend: "Normal", opacity },
    ] };
  }
  return {
    Plaster: finish(roomLooks.Plaster.tint, 0xcac2b5, 0xf3f1df, 90, grain("grain")),
    Steel: { ...finish(alloy.layer.color!, 0x67747c, alloy.layer.tint!, alloy.layer.rough!, grain("strata"), 12), reflect: 36 },
    Concrete: concrete,
    Rust: { ...paintedMetal, color: 0x9a5132, rough: 83 },
    Brick: brick.layer,
    "Painted steel": wornPaint,
  };
}

export function buildingLayer(name: Part["finish"]) {
  if ((furniture || speedTests) && layered.includes(name as Building)) return (recipes ??= presets())[name as Building];
}
