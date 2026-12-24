import * as T from "three";
import { evergreenAtlas } from "./evergreen.js";
import { isGrown } from "./flora.js";
import { oakAtlas } from "./oak.js";
import { frondAtlas } from "./plant-recipe.js";
import type { Studio } from "./voxel/studio.js";

/** The pictures near plants are drawn with. The needles' takes a third of a second on a laptop, so a worker paints them. */
export const paint = { needles: evergreenAtlas, fronds: frondAtlas, oak: oakAtlas };
export type LeafPicture = keyof typeof paint;
type Copy = { data: Uint8Array; width: number; height: number };
/** One as a worker sends it: its points, its smaller copies, and how it is read. */
export type Painted = Copy & { mipmaps: Copy[]; how: Pick<T.DataTexture, (typeof kept)[number]> };
const kept = ["wrapS", "wrapT", "minFilter", "magFilter", "anisotropy", "generateMipmaps", "flipY", "colorSpace"] as const;

export function painted(name: LeafPicture): Painted {
  const t = paint[name](), { data, width, height } = t.image as unknown as Copy;
  return { data, width, height, mipmaps: t.mipmaps as unknown as Copy[], how: Object.fromEntries(kept.map((k) => [k, t[k]])) as Painted["how"] };
}
export function pictureOf({ data, width, height, mipmaps, how }: Painted) {
  const t = Object.assign(new T.DataTexture(data as Uint8Array<ArrayBuffer>, width, height), how);
  t.mipmaps = mipmaps as unknown as T.DataTexture["mipmaps"];
  t.needsUpdate = true;
  return t;
}
/** Those a world will want. One too many costs a worker a moment, one too few is painted on the page as it is asked for. */
export function picturesFor(s?: Studio): LeafPicture[] {
  const all = new Set<LeafPicture>();
  for (const p of s?.plants ?? []) if (isGrown(p.kind)) all.add("fronds"); else if (p.kind === "pine") all.add("needles"); else if (p.kind === "oak") all.add("oak");
  for (const m of s?.marks ?? []) if (m.kind === "forest") { if (!m.mix || m.mix[0]) all.add("oak"); if (!m.mix || m.mix[1]) all.add("needles"); }
  return [...all];
}

/** The leaf pictures of this page. Each is painted once. */
export class LeafPictures {
  private readonly ready = new Map<LeafPicture, T.DataTexture>();
  private readonly taken = new Set<LeafPicture>();
  /** Those that wait to be sent to the graphics chip. */
  get waiting() { return [...this.ready.values()]; }
  take(name: LeafPicture) {
    const t = this.ready.get(name) ?? paint[name]();
    this.ready.delete(name);
    this.taken.add(name);
    return t;
  }
  /** Has them painted beside the page. Where no worker can, they are painted when they are asked for. */
  async prepare(names: LeafPicture[]) {
    const want = names.filter((n) => !this.taken.has(n) && !this.ready.has(n));
    if (!want.length || typeof Worker === "undefined" || typeof document === "undefined") return;
    await new Promise<void>((done) => {
      let worker: Worker | undefined, left = want.length;
      const end = () => { clearTimeout(late); worker?.terminate(); done(); }, late = setTimeout(end, 15000);
      try {
        worker = new Worker(new URL("./plant-card-worker.js", document.baseURI), { type: "module" });
        worker.onmessage = ({ data }: MessageEvent<{ name: LeafPicture; picture: Painted }>) => {
          if (!this.taken.has(data.name)) this.ready.set(data.name, pictureOf(data.picture));
          if (!--left) end();
        };
        worker.onerror = (e) => { e.preventDefault(); end(); };
        for (const paint of want) worker.postMessage({ paint });
      } catch { end(); }
    });
  }
}
