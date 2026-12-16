import { assemble, split, type Release } from "./release-codec.js";
import type { Document } from "./library.js";

type Job = { doc: Document } | { release: Release; bodies: Uint8Array[] };
self.onmessage = async ({ data }: MessageEvent<Job>) => {
  try {
    const value = "doc" in data ? await split(data.doc) : await assemble(data.release, data.bodies);
    self.postMessage({ value }, { transfer: Array.isArray(value) ? value.map((p) => p.body.buffer) : [] });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : "Invalid release." });
  }
};
