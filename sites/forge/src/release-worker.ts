import { decodeTiles, type Pin, assemble, split, type Release } from "./release-codec.js";
import type { Document } from "./library.js";

type Job = {seed:number; parts:Pin[]; bodies:Uint8Array[]} | { doc: Document; tiled?:boolean } | { release: Release; bodies: Uint8Array[] };
self.onmessage = async ({ data }: MessageEvent<Job>) => {
  try {
    if("seed" in data){
      self.postMessage({value:await decodeTiles(data.seed,data.parts,data.bodies)});
      return;
    }
    const value = "doc" in data ? await split(data.doc,data.tiled) : await assemble(data.release, data.bodies);
    self.postMessage({ value }, { transfer: Array.isArray(value) ? value.map((p) => p.body.buffer) : [] });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : "Invalid release." });
  }
};
