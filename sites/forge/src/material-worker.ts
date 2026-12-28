import { bake } from "./material-bake.js";
import type { FinishLayer } from "./environment.js";
import { fineTiles } from "./surface-tiles.js";

self.onmessage = ({ data }: MessageEvent<FinishLayer | "fine-walls">) => {
  const result = data === "fine-walls" ? fineTiles() : bake(data);
  self.postMessage(result, { transfer: [result.buffer] });
};
