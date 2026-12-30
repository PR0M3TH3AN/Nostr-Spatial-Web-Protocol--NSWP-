import { groundTiles } from "./ground-tiles.js";
import { bake } from "./material-bake.js";
import type { FinishLayer } from "./environment.js";
import { fineTiles } from "./surface-tiles.js";
import { allTiles } from "./close-tiles.js";
import { damageShape, type Damage } from "./damage-shapes.js";

type Ask = "close-ground" | FinishLayer | "fine-walls" | "close-walls" | { damage: readonly Damage[] };
self.onmessage = ({ data }: MessageEvent<Ask>) => {
  if (typeof data === "object" && "damage" in data) return self.postMessage(data.damage.map(damageShape));
  if (data === "close-ground") { const sheets = groundTiles(); return self.postMessage(sheets, { transfer: [sheets.buffer] }); }
  // "fine-walls" is asked by a page that was open before the release of 28 December. Can go with the one after.
  const result = data === "fine-walls" ? fineTiles() : data === "close-walls" ? allTiles(fineTiles()) : bake(data);
  self.postMessage(result, { transfer: [result.buffer] });
};
