import { bake } from "./material-bake.js";
import type { FinishLayer } from "./environment.js";

self.onmessage = ({ data }: MessageEvent<FinishLayer>) => {
  const result = bake(data);
  self.postMessage(result, { transfer: [result.buffer] });
};
