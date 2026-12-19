import { cleanFileName, fitsInSave, isHex64 } from "@nswp/core";
import { DEFAULTS, WIDE_BOUNDS, LARGE_BOUNDS, normalize, recipeText, stateRoot, type Recipe } from "./voxel/recipe.js";
import { contains, isStrip, knots, rail, worldPoint } from "./voxel/sketch.js";
import { toPlan } from "./voxel/frame.js";
import { strokeBox } from "./voxel/field.js";

export const MAX_BYTES = 1024 * 1024;
export const indexSlot = "forge-library-v1";
export const id = () => crypto.randomUUID().replaceAll("-", "").slice(0, 24);
export const title = (s: unknown) => Array.from(cleanFileName(s)).slice(0, 36).join("");
export type Revision = {
  world: string;
  name: string;
  root: string;
  date: number;
  seed: number;
  count: number;
  parent: string | null;
  thumb: string;
};
export type Entry = Revision & { event?: string; address?: string };
export type Document = { info: Revision; recipe: Recipe };
export const slot = (world: string) => "fg-h-" + world;
export const validId = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{24}$/.test(s);
export const localPrefix = (who: string | null) => (who ? "forge:user:" + who + ":" : "forge:");

export function metadata(o: Entry): Entry {
  if (
    !o ||
    !validId(o.world) ||
    !isHex64(o.root) ||
    (o.parent !== null && !isHex64(o.parent)) ||
    !Number.isSafeInteger(o.date) ||
    o.date < 0 ||
    o.date > 8640000000000000 ||
    !title(o.name) ||
    !Number.isInteger(o.seed) ||
    o.seed < 0 ||
    o.seed > 0xffffffff ||
    !Number.isInteger(o.count) ||
    o.count < 0 ||
    o.count > 8192 ||
    typeof o.thumb !== "string" ||
    !/^[a-zA-Z0-9+/]{192}$/.test(o.thumb) ||
    (o.event !== undefined && !isHex64(o.event)) ||
    (o.address !== undefined && !isHex64(o.address))
  )
    throw Error("Damaged world entry.");
  return {
    world: o.world,
    name: title(o.name),
    root: o.root,
    parent: o.parent,
    date: o.date,
    seed: o.seed,
    count: o.count,
    thumb: o.thumb,
    ...(o.event ? { event: o.event } : {}),
    ...(o.address ? { address: o.address } : {}),
  };
}

// Limit work before making any chunks. A valid recipe for a future generator may be far too large for this alpha.
export function checked(input: unknown): Recipe {
  const r = normalize(input);
  if (r.studio?.backdrop) {
    if (r.studio.backdrop.source.boundsMm[3]>32000) throw Error("Choose a 64 m world for the miniature skybox.");
    checkBudget(r.studio.backdrop.source);
  }
  checkBudget(r);
  return r;
}
// Run the candidate accounting in the scale study only. Existing clients
// must still be able to reopen everything the live editor accepts.
export function checkBudget(r: Recipe, studyColumns = false) {
  if ((![String(DEFAULTS.boundsMm),String(WIDE_BOUNDS),String(LARGE_BOUNDS)].includes(String(r.boundsMm))) || r.grid.cellMm !== 250 || r.grid.chunkCells !== 32)
    throw Error("This world needs a different terrain grid.");
  let work = 0;
  for (const s of r.edits) {
    work += strokeWork(r,s,studyColumns);
    if (work > SCULPT_BUDGET) throw Error(SCULPT_LIMIT);
  }
  return work;
}

export const SCULPT_BUDGET=600_000_000;
export const SCULPT_LIMIT="This stroke exceeds the sculpting budget. Try a smaller radius or a shorter stroke, or undo earlier sculpting.";
export function strokeWork(r:Recipe,s:Recipe["edits"][number],studyColumns=false) {
  const b = strokeBox(s);
  const samples = (i: number) => 1 + Math.ceil((Math.min(r.boundsMm[i+3], b[i+3]) - Math.max(r.boundsMm[i], b[i])) / 250);
  const n = s.pointsMm.length, depth = samples(1), volume = n * depth;
  // Profile projection walks the path once per column, then updates the
  // vertical samples. Reserve extra noise work and bound the discount.
  const cost = studyColumns && s.profile ? Math.min(volume, Math.max(volume/10, n+depth+8)) : volume;
  return samples(0) * samples(2) * cost;
}

export async function verify(info: Revision, input: unknown): Promise<Document> {
  const recipe = checked(input);
  if (info.seed !== recipe.seed || info.count !== recipe.edits.length || (await stateRoot(recipe)) !== info.root)
    throw Error("The world does not match its saved hash.");
  return { info: metadata(info), recipe };
}

// A tiny topographic thumbnail. Sample the surface vertices already in memory, never render another scene.
export function thumbnail(geometry: Iterable<ArrayLike<number>>, recipe?: Recipe): string {
  const pixels = new Uint8Array(144);
  const [west,,north,east,,south] = recipe?.boundsMm ?? DEFAULTS.boundsMm;
  const span = east-west;
  const tile = (mm: number, offset=west) => Math.max(0, Math.min(11, Math.floor((mm-offset)*12/span)));
  for (const points of geometry) {
    for (let i = 0; i + 2 < points.length; i += 9) {
      const x = tile(1000*points[i]), z = tile(1000*points[i+2],north);
      const ix = z * 12 + x;
      pixels[ix] = Math.max(pixels[ix], Math.min(255, Math.round((points[i + 1] + 8) * 7.9)));
    }
  }
  for (const p of recipe?.studio?.plants ?? []) pixels[tile(p.z,north)*12+tile(p.x)]=252;
  for (const block of recipe?.studio?.blocks ?? []) {
    if (block.sketch) {
      const strip=isStrip(block);
      const rim=(strip ? rail(block) : knots(block)).map(q=>worldPoint(block,q));
      const color=block.finish==="orange"?255:254;
      for (let i=0;i<rim.length-Number(strip);i++) {
        const [x,z]=rim[i], [u,v]=rim[(i+1)%rim.length];
        const n=Math.ceil(Math.hypot(u-x,v-z)/2500) || 1;
        for (let k=0;k<=n;k++) pixels[tile(z+(v-z)*k/n,north)*12+tile(x+(u-x)*k/n)]=color;
      }
      if (!strip) for (let i=0;i<144;i++) {
        if (contains(rim,west+(i%12+.5)*span/12,north+(Math.floor(i/12)+.5)*(south-north)/12)) pixels[i]=color;
      }
      continue;
    }
    const corners = [block.x,block.x+block.w].flatMap(x => [block.z,block.z+block.d].map(z => toPlan(block.frame,x,z)));
    const xs = corners.map(p => tile(p.x)), zs = corners.map(p => tile(p.z,north));
    for (let z = Math.min(...zs); z <= Math.max(...zs); z++)
      for (let x = Math.min(...xs); x <= Math.max(...xs); x++) {
        const i = z * 12 + x;
        pixels[i] = block.finish === "orange" ? 255 : 254;
      }
  }
  for (const lamp of recipe?.studio?.lights ?? []) pixels[tile(lamp.z,north) * 12 + tile(lamp.x)] = 253;
  return btoa(String.fromCharCode(...pixels));
}

export function picture(info: Revision) {
  const c = document.createElement("canvas");
  c.width = c.height = 120;
  const ctx = c.getContext("2d")!;
  const heights = atob(info.thumb);
  ctx.fillStyle = "#1b2330";
  ctx.fillRect(0, 0, 120, 120);
  for (let z = 0; z < 12; z++)
    for (let x = 0; x < 12; x++) {
      const h = heights.charCodeAt(z * 12 + x);
      const offset = h >= 253 ? 19 : Math.min(31, Math.max(0, (h - 60) * 0.47));
      const u = 55 + (x - z) * 4.9,
        v = 31 + (x + z) * 3 - offset;
      ctx.fillStyle = h === 255 ? "#924321" : "#344453";
      ctx.fillRect(u, v, 10, offset + 8);
      ctx.fillStyle = h === 255 ? "#ee8f4e" : h === 254 ? "#bac8d3" : h === 253 ? "#fff1b0" : h===252 ? "#86b875" : "hsl(211 14% " + (24 + offset * 1.7) + "%)";
      ctx.fillRect(u, v, 10, 4);
    }
  return c;
}

export function readList(text: string | null): Entry[] {
  if (text === null) return [];
  const o = JSON.parse(text);
  if (o?.format !== "forge-library/1" || !Array.isArray(o.rows) || o.rows.length > 512) throw Error("Unreadable library. Kept unchanged.");
  return o.rows.map(metadata);
}
export function writeList(rows: Entry[]) {
  return JSON.stringify({ format: "forge-library/1", rows });
}

export function merge(...sets: Entry[][]): Entry[] {
  const seen = new Map<string, Entry>();
  for (const row of sets.flat()) {
    const key = row.world + "/" + row.root;
    const old = seen.get(key);
    if (!old || row.event || (!old.event && row.date > old.date)) seen.set(key, row);
  }
  return [...seen.values()].sort((a, b) => b.date - a.date || a.root.localeCompare(b.root));
}

export class Library {
  constructor(
    private store: Pick<Storage, "getItem" | "setItem"> | typeof import("./device.js").device,
    readonly who: string | null,
  ) {}
  get prefix() {
    return localPrefix(this.who);
  }
  list() {
    return readList(this.store.getItem(this.prefix + "library"));
  }
  put(info: Entry, recipe?: Recipe, last=false) {
    const rows = merge(this.list(), [metadata(info)]);
    if (rows.length > 512) throw Error("Library full. Existing saves preserved.");
    const entries:[string,string][]=[];
    if(recipe)entries.push([this.prefix+info.root,recipeText(recipe)]);
    entries.push([this.prefix+"library",writeList(rows)]);
    if(last)entries.push([this.prefix+"last",info.root]);
    if("write" in this.store)return this.store.write(this.prefix,entries);
    for(const [key,value] of entries)this.store.setItem(key,value);
  }
  private body(key:string){
    return "body" in this.store?this.store.body(key):this.store.getItem(key);
  }
  // Keep an unnamed autosave reachable before the next drawing moves the last pointer.
  async recoverDraft(current?:string|null) {
    const root=this.store.getItem(this.prefix+"last");
    if(!root || root===current || !isHex64(root) || this.list().some(r=>r.root===root))return;
    const recipe=checked(JSON.parse(await this.body(this.prefix+root)??"null"));
    if(await stateRoot(recipe)!==root) throw Error("Draft does not match its hash.");
    if(!recipe.studio && !recipe.edits.length && recipe.terrain.heightMm===0 && recipe.seed===1)return;
    if(!this.list().some(r=>r.root===root))await this.put({world:id(),root,name:"Recovered draft",date:Date.now(),thumb:thumbnail([],recipe),seed:recipe.seed,count:recipe.edits.length,parent:null});
  }
  async get(info: Entry) {
    const text = await this.body(this.prefix + info.root);
    if (!text) return null;
    return verify(info, JSON.parse(text));
  }
}

export function fileOf(doc: Document) {
  const { event, address, ...info } = metadata(doc.info);
  const bytes = new TextEncoder().encode(JSON.stringify({ format: "forge-terrain/1", info, recipe: doc.recipe }));
  if (bytes.length > MAX_BYTES) throw Error("This terrain exceeds the file budget.");
  return bytes;
}
export async function fromFile(bytes: Uint8Array) {
  if (bytes.length > MAX_BYTES) throw Error("Too large for this Forge version.");
  const o = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  if (o?.format !== "forge-terrain/1") throw Error("Choose a Forge terrain file.");
  return verify(metadata(o.info), o.recipe);
}

export async function transform(bytes: Uint8Array, compress: boolean, limit = MAX_BYTES) {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(compress ? new CompressionStream("gzip") : new DecompressionStream("gzip"));
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((total += value.length) > limit) {
      await reader.cancel();
      throw Error("World exceeds the import budget.");
    }
    parts.push(value);
  }
  const out = new Uint8Array(total);
  let n = 0;
  for (const p of parts) {
    out.set(p, n);
    n += p.length;
  }
  return out;
}

export async function pack(bytes: Uint8Array) {
  const data = await transform(bytes, true);
  let text = "";
  for (let i = 0; i < data.length; i += 8192) text += String.fromCharCode(...data.subarray(i, i + 8192));
  return btoa(text);
}
export async function unpack(text: string) {
  if (typeof text !== "string" || text.length > MAX_BYTES) throw Error("Unsupported world data.");
  return transform(
    Uint8Array.from(atob(text), (c) => c.charCodeAt(0)),
    false,
  );
}

export async function packIndex(rows: Entry[]) {
  const data = "fg1:" + (await pack(new TextEncoder().encode(writeList(rows))));
  if (!fitsInSave(data)) throw Error("Account library full. Your local save is safe.");
  return data;
}
export async function unpackIndex(data: string) {
  if (!data.startsWith("fg1:")) throw Error("Unknown library format.");
  return readList(new TextDecoder().decode(await unpack(data.slice(4))));
}
