import type { Solve } from "./probe-grid.js";
import { solve } from "./probe-solve.js";
self.onmessage = ({data}:MessageEvent<Solve>) => {
  const result=solve(data);
  self.postMessage(result,{transfer:[result.data.buffer]});
};
