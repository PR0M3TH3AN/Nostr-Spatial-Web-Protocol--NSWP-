import { TREE, readTree, type Summary, maxLeaves, readBranch, checkLeaves } from "./manifest-tree.js";
export { TREE, branches } from "./manifest-tree.js";
import { partition, readScene, compose, footprint, type Row } from "./spatial-pages.js";
import { hintProblem, isHex64 } from "@nswp/core";
import { checked, fileOf, MAX_BYTES, metadata, transform, verify, type Document, type Revision } from "./library.js";
import { cellOf, packEdits } from "./page-study.js";
import { newRecipe, normalize, type Recipe, type Stroke } from "./voxel/recipe.js";
import { strokeBox } from "./voxel/field.js";
import { sha256Hex, canonical } from "./voxel/canonical.js";

export const RELEASE = "forge-release/1";
export const MANIFEST_BYTES = 4096;
export const SPATIAL = "forge-release/3";
export const TILED = "forge-release/2";
export type Bounds = [number,number,number,number];
export type Region = {cell:string; part:number; bounds:Bounds; count:number};
type Part = { slot: "terrain" | "studio" | "scene" | "base" | "tile" | "branch"; subtree?:Summary; region?:Region; hash: string; bytes: number; decoded: number };
export type Pin = Part & { url: string };
export type Release = { format: typeof RELEASE | typeof TILED | typeof SPATIAL | typeof TREE; info: Revision; parts: Pin[] };
export type Pending = Part & { body: Uint8Array };
const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));
export const decode = (bytes: Uint8Array) => JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));

// A v4 index contains only the scene and one bounded layer of directories.
export function readRelease(input: unknown): Release {
  const r = input as Release;
  const spatial=r?.format===SPATIAL||r?.format===TREE;
  const tiled = spatial || r?.format === TILED;
  if (
    (!tiled && r?.format !== RELEASE) ||
    encode(r).length > (tiled ? 32768 : MANIFEST_BYTES) ||
    !Array.isArray(r.parts) ||
    !r.parts.length ||
    (tiled ? r.parts.length < 2 || r.parts.length > 33 : r.parts.length > 2)
  )
    throw Error("Unsupported game release.");
  const info = metadata(r.info);
  if (info.event || info.address || info.name !== r.info.name) throw Error("Invalid public release.");
  if(r.format===TREE)return {format:TREE,info,parts:readTree(r.parts,info.count)};
  let packed = 0,
    decoded = 0;
  let count=0;
  const seen=new Set<string>(), next=new Map<string,number>();
  const parts = r.parts.map((p, i) => {
    if (
      p?.slot !== (tiled ? (i ? "tile":spatial?"scene":"base") : (i ? "studio" : "terrain")) ||
      seen.has(p.hash) ||
      !isHex64(p.hash) ||
      !Number.isSafeInteger(p.bytes) ||
      p.bytes < 1 ||
      (packed += p.bytes) > MAX_BYTES ||
      !Number.isSafeInteger(p.decoded) ||
      p.decoded < 1 ||
      (decoded += p.decoded) > MAX_BYTES ||
      typeof p.url !== "string" ||
      p.url.length > 500 ||
      hintProblem(p.url, p.hash)
    )
      throw Error("Invalid Forge file reference.");
    const { slot, hash, bytes, decoded: size, url } = p;
    seen.add(hash);
    if(slot==="tile"){
      const g=p.region;
      if(!g || typeof g.cell!=="string" || !/^[0-4],[0-4]$/.test(g.cell) ||
        g.part!==(next.get(g.cell)??0) || p.decoded>256*1024 ||
        !Number.isSafeInteger(g.count) || g.count<(spatial?0:1) || (count+=g.count)>info.count ||
        !Array.isArray(g.bounds) || g.bounds.length!==4 ||
        !g.bounds.every(v=>Number.isSafeInteger(v)&&Math.abs(v)<=(spatial?1400000:1161000)) ||
        g.bounds[0]>g.bounds[2] || g.bounds[1]>g.bounds[3])throw Error("Invalid terrain tile.");
      next.set(g.cell,g.part+1);
      return {slot,hash,bytes,decoded:size,url,region:{cell:g.cell,part:g.part,bounds:g.bounds,count:g.count}};
    }
    if(p.region!==undefined)throw Error("Unexpected tile bounds.");
    return { slot, hash, bytes, decoded: size, url };
  });
  if(tiled && !spatial && count!==info.count)throw Error("Incomplete tile index.");
  return { format:r.format, info, parts };
}

// Five 64 m columns per side, centred on the same origin as the 320 m editor.
// Points exactly at the positive world limit belong to the last column.
const width=64000, offset=160000;
export async function split(doc: Document, tiled=false): Promise<Pending[]> {
  const { recipe } = await verify(doc.info, doc.recipe);
  fileOf({ info: doc.info, recipe });
  if(tiled && recipe.boundsMm[3]>=offset && (recipe.boundsMm[3]>offset || recipe.studio?.plants?.length ||
    recipe.studio?.blocks.length || recipe.studio?.effects?.length || recipe.studio?.models?.length || recipe.studio?.lights.length ||
    recipe.studio?.marks?.some(m=>m.kind==="forest"||m.falls?.rocks))){
    const {scene,pages}=partition(recipe);
    if(pages.length){
      const pending:Pending[]=[];
      let total=0;
      const add=async(slot:"scene"|"tile",value:unknown,region?:Region)=>{
        const raw=encode(value);
        total+=raw.length;
        if(total>MAX_BYTES||pending.length>=1+maxLeaves)throw Error("Spatial file budget exceeded. Use a smaller release.");
        const body=await transform(raw,true);
        pending.push({slot,hash:await sha256Hex(body),bytes:body.length,decoded:raw.length,body,...(region?{region}:{})});
      };
      await add("scene",scene);
      for(const {rows,cell,part} of pages)await add("tile",rows,{cell,part,bounds:footprint(rows),count:rows.filter(([k])=>k==="edits").length});
      return pending;
    }
  }
  if(tiled && recipe.boundsMm[3]===offset && recipe.edits.length) {
    const grid=await packEdits(recipe.edits,width,offset);
    const pending:Pending[]=[];
    async function add(slot:"base"|"tile",raw:Uint8Array,region?:Region) {
      const body=await transform(raw,true);
      pending.push({slot,hash:await sha256Hex(body),bytes:body.length,decoded:raw.length,body,...(region?{region}:{})});
    }
    await add("base",encode({...recipe,edits:[]}));
    for(const {hash,cell,bounds,part} of grid.pages){
      const raw=grid.blobs.get(hash)!;
      await add("tile",raw,{cell,bounds,part,count:decode(raw).length});
    }
    return pending;
  }
  const { studio, ...terrain } = recipe;
  const parts: Pending[] = [];
  for (const slot of ["terrain", "studio"] as const) {
    if (slot === "studio" && !studio) break;
    const raw = encode(slot === "terrain" ? terrain : studio);
    const body = await transform(raw, true);
    parts.push({ slot, hash: await sha256Hex(body), bytes: body.length, decoded: raw.length, body });
  }
  return parts;
}

export async function unpackPart(p:Pin,body:Uint8Array) {
  if (body.length !== p.bytes || (await sha256Hex(body)) !== p.hash)
    throw Error("Game file does not match its hash.");
  const raw = await transform(body, false, p.decoded);
  if (raw.length !== p.decoded) throw Error("Game file size mismatch.");
  return decode(raw);
}

export function tileEdits(base:Recipe,region:Region,input:unknown):Stroke[] {
  if(!Array.isArray(input)||input.length!==region.count)throw Error("Wrong tile edit count.");
  const {edits}=normalize({seed:base.seed,boundsMm:base.boundsMm,edits:input});
  const bounds=[Infinity,Infinity,-Infinity,-Infinity];
  for(const s of edits){
    const [x,,z]=s.pointsMm[0];
    if(cellOf(x,z,width,offset)!==region.cell)throw Error("Wrong terrain tile owner.");
    const b=strokeBox(s);
    bounds[0]=Math.min(bounds[0],b[0]); bounds[1]=Math.min(bounds[1],b[2]);
    bounds[2]=Math.max(bounds[2],b[3]); bounds[3]=Math.max(bounds[3],b[5]);
  }
  if(edits.length!==region.count||canonical(bounds)!==canonical(region.bounds))
    throw Error("Wrong terrain tile bounds.");
  return edits;
}

export function tileBase(info:Revision,value:unknown) {
  const base=checked(value);
  if(base.seed!==info.seed||base.boundsMm[3]!==offset||base.edits.length) throw Error("Invalid tile base.");
  return base;
}

export async function unpackSpatial(parts:Pin[],bodies:Uint8Array[]){
  const out:Row[][]=[];
  for(const [i,p] of parts.entries())out.push(await unpackPart(p,bodies[i]));
  return out;
}

export async function decodeTiles(seed:number,parts:Pin[],bodies:Uint8Array[]){
  const base=newRecipe(seed,320);
  const pages:Stroke[][]=[];
  for(const [i,p] of parts.entries())
    pages.push(tileEdits(base,p.region!,await unpackPart(p,bodies[i])));
  return pages;
}

// Bodies follow signed root order, then directory order. Recheck in the
// assembly worker even if the loader already traversed these directories.
export async function treeLeaves(index:Release,bodies:Uint8Array[]){
  const tiles:Pin[]=[];
  for(let i=1;i<index.parts.length;i++){
    const p=index.parts[i];
    tiles.push(...readBranch(p,await unpackPart(p,bodies[i])));
  }
  checkLeaves(index.parts,tiles);
  return tiles;
}

export async function assemble(release: Release, bodies: Uint8Array[]): Promise<Document> {
  const index=readRelease(release);
  const { info }=index;
  let parts=index.parts;
  if(index.format===TREE){
    const leaves=await treeLeaves(index,bodies);
    bodies=[bodies[0],...bodies.slice(parts.length)];
    parts=[parts[0],...leaves];
  }
  if (parts.length !== bodies.length) throw Error("Missing game data.");
  const values:unknown[] = [];
  for (const [i, p] of parts.entries()) {
    values.push(await unpackPart(p,bodies[i]));
  }
  if(parts[0].slot==="scene"){
    const scene=readScene(values[0],info.seed);
    if(index.format===TREE && scene.work===undefined)throw Error("Missing regional budget.");
    const recipe=compose(scene,new Map(parts.slice(1).map((p,i)=>[p,values[i+1] as Row[]])),true);
    const doc=await verify(info,recipe);
    fileOf(doc);
    return doc;
  }
  if(parts[0].slot==="base"){
    const base=tileBase(info,values[0]);
    const edits=parts.slice(1).flatMap((p,i)=>tileEdits(base,p.region!,values[i+1])).sort((a,b)=>a.id-b.id);
    const doc=await verify(info,{...base,edits});
    fileOf(doc);
    return doc;
  }
  const [terrain, studio] = values;
  if (!terrain || typeof terrain !== "object" || Array.isArray(terrain) || "studio" in terrain)
    throw Error("Invalid terrain part.");
  const doc = await verify(info, studio === undefined ? terrain : { ...terrain, studio });
  fileOf(doc);
  return doc;
}
