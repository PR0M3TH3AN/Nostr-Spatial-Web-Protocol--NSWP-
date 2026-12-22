import { template } from "./planting.js";
import { needles } from "./needles.js";
import { oakAtlas } from "./oak.js";
import { takePictures, type Leaf } from "./plant-card.js";
import type { Growth } from "./growth.js";
import type { Species } from "./flora.js";

export type CardAsk = { key: string; kind: Species; form?: Growth };
const leaves = new Map<string, Leaf>();
/** The cut-out leaves the near plant is drawn with. A plant painted in plain colours has none. */
function leaf(kind: Species, form?: Growth): Leaf | undefined {
  const make = kind === "pine" ? needles : form?.style === 3 ? oakAtlas : undefined;
  if (!make) return;
  if (!leaves.has(kind)) { const { data, width, height } = make().image as unknown as { data: Uint8Array; width: number; height: number }; leaves.set(kind, { data, width, height, cut: kind === "pine" ? 0.43 : 0.44 }); }
  return leaves.get(kind);
}
/** Grows the near plant and takes its pictures. */
export function pictures({ kind, form }: Omit<CardAsk, "key">, tile?: number) {
  const g = template(kind, form, 2);
  return takePictures({ position: g.getAttribute("position").array, color: g.getAttribute("color").array, uv: g.getAttribute("uv")?.array, index: g.index!.array }, leaf(kind, form), tile);
}
if (typeof document === "undefined" && typeof self !== "undefined") self.onmessage = ({ data }: MessageEvent<CardAsk>) => {
  const card = pictures(data);
  (self as unknown as Worker).postMessage({ key: data.key, card }, [card.data.buffer]);
};
