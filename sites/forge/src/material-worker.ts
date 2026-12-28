import { bake } from "./material-bake.js";
import type { FinishLayer } from "./environment.js";
import { fineTiles } from "./surface-tiles.js";
import { allTiles } from "./close-tiles.js";

self.onmessage = ({ data }: MessageEvent<FinishLayer | "fine-walls">) => {
  const result = data === "fine-walls" ? allTiles(fineTiles()) : bake(data);
  self.postMessage(result, { transfer: [result.buffer] });
};
