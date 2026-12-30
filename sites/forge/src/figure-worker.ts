// Separate optional entry point. One job, then the receiving page terminates it.
import { figure } from "./figure-index.js";
self.onmessage = ({ data }: { data: string }) => {
  try {
    const result = figure(data);
    if (!result) throw Error("Unknown figure");
    const transfer = result.levels.flatMap((l) => Object.values(l).map((a) => a.buffer as ArrayBuffer));
    self.postMessage({ result }, { transfer });
  } catch (e) {
    self.postMessage({ error: (e as Error).message });
  }
};
