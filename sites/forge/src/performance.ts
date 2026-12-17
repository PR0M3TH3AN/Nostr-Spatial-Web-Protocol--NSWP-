import type { Planting } from "./planting.js";

type Terrain = { full: number; triangles: number; reduced: number };

export function detailReading(terrain: Terrain, planting: Planting) {
  // Selected geometry before frustum culling. Count copies, not draw calls.
  const plants = { high: 0, mid: 0, low: 0 };
  for (const mesh of planting.batches.values()) {
    if (!mesh.visible) continue;
    const level = mesh.userData.detail;
    plants[level === 0 ? "low" : level === 1 ? "mid" : "high"] += mesh.count;
  }
  const saved = terrain.full ? Math.round(100 * (terrain.full - terrain.triangles) / terrain.full) : null;
  return { saved, reduced: terrain.reduced, plants };
}
