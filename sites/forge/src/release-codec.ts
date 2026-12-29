import { readVersions, writeVersions } from "./studio-limits.js";
import { encodeOrder, restoreOrder } from "./page-order.js";
import { bake, read as readHorizon } from "./horizon.js";
import { detachSystems, restoreSystems, checkSystems, type System } from "./resident-systems.js";
import { layerLabel, type StreamLayer } from "./stream-layers.js";
import { LAYERED, TREE, readTree, type Summary, maxLeaves, readBranch, checkLeaves } from "./manifest-tree.js";
export { LAYERED, TREE, branches } from "./manifest-tree.js";
import { detachModels, readDefinition, partition, readScene, compose, footprint, type Row } from "./spatial-pages.js";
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
export type Region = {layer?:StreamLayer; cell:string; part:number; bounds:Bounds; count:number};
type Part = { layered?:true; system?:System; slot: "horizon" | "system" | "asset" | "terrain" | "studio" | "scene" | "base" | "tile" | "branch"; subtree?:Summary; region?:Region; hash: string; bytes: number; decoded: number };
export type Pin = Part & { url: string };
export type Release = { format: typeof LAYERED | typeof RELEASE | typeof TILED | typeof SPATIAL | typeof TREE; info: Revision; parts: Pin[] };
export type Pending = Part & { body: Uint8Array };
const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));
export const decode = (bytes: Uint8Array) => JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));

// A v4 index contains only the scene and one bounded layer of directories.
export function readRelease(input: unknown): Release {
  const r = input as Release;
  const spatial=r?.format===SPATIAL||r?.format===TREE||r?.format===LAYERED;
  const tiled = spatial || r?.format === TILED;
  if (
    (!tiled && r?.format !== RELEASE) ||
    encode(r).length > (tiled ? 32768 : MANIFEST_BYTES) ||
    !Array.isArray(r.parts) ||
    !r.parts.length ||
    (tiled ? r.parts.length < 2 || r.parts.length > 33 + (r.format===LAYERED ? readVersions-writeVersions : 0) : r.parts.length > 2)
  )
    throw Error("Unsupported game release.");
  const info = metadata(r.info);
  if (info.event || info.address || info.name !== r.info.name) throw Error("Invalid public release.");
  if(r.format===TREE||r.format===LAYERED)return {format:r.format,info,parts:readTree(r.parts,info.count,r.format===LAYERED)};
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
      if(!g || (!spatial&&g.layer!==undefined) || typeof g.cell!=="string" || !/^[0-4],[0-4]$/.test(g.cell) ||
        g.part!==(next.get(g.cell)??0) || p.decoded>256*1024 ||
        !Number.isSafeInteger(g.count) || g.count<(spatial?0:1) || (count+=g.count)>info.count ||
        !Array.isArray(g.bounds) || g.bounds.length!==4 ||
        !g.bounds.every(v=>Number.isSafeInteger(v)&&Math.abs(v)<=(spatial?1400000:1161000)) ||
        g.bounds[0]>g.bounds[2] || g.bounds[1]>g.bounds[3])throw Error("Invalid terrain tile.");
      next.set(g.cell,g.part+1);
      return {slot,hash,bytes,decoded:size,url,region:{cell:g.cell,part:g.part,bounds:g.bounds,count:g.count,...layerLabel(g.layer)}};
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
export async function split(doc: Document, tiled=false, pack?:(raw:Uint8Array)=>Promise<{body:Uint8Array;hash:string}>): Promise<Pending[]> {
  const { recipe } = await verify(doc.info, doc.recipe);
  fileOf({ info: doc.info, recipe });
  const s=recipe.studio;
  const landscape=!!recipe.terrain.map || recipe.edits.some(e=>e.profile?.pitchMm);
  const layers=s && (s.plants?.length || s.decals?.length || s.blocks.length || s.effects?.length ||
    s.models?.length || s.lights.length || s.marks?.length || s.signs?.length || s.zones?.length ||
    s.ranger || s.rules || s.sounds || s.inputs || s.game || s.dive || s.cast?.length || s.scenes?.length || s.speakers?.length);
  if(tiled && recipe.boundsMm[3]>=offset && (recipe.boundsMm[3]>offset || layers || landscape)){
    const {scene,pages}=partition(recipe);
    const {packs,scene:detached}=detachSystems(scene);
    if(pages.length || packs.length){
      const pending:Pending[]=[];
      let total=0;
      const skyline=recipe.boundsMm[3]===320000 && !!(s?.blocks.length || s?.plants?.length ||
        s?.marks?.some(m=>m.kind==="forest"));
      const layered=!!(scene.assets?.length || scene.decalCount || packs.length || skyline);
      if(pages.length>maxLeaves)throw Error("Spatial file budget exceeded. Use a smaller release.");
      const add=async(slot:"scene"|"tile"|"asset"|"system"|"horizon",value:unknown,region?:Region,system?:System)=>{
        const raw=encode(value);
        total+=raw.length;
        if(total>MAX_BYTES)throw Error("Spatial file budget exceeded. Use a smaller release.");
        const cached=await pack?.(raw);
        const body=cached?.body??await transform(raw,true);
        pending.push({slot,hash:cached?.hash??await sha256Hex(body),bytes:body.length,decoded:raw.length,body,...(region?{region}:{}),...(system?{system}:{}),...(layered&&slot==="scene"?{layered:true}:{})});
      };
      const head=layered?{...detached,layered:true,assets:detachModels(scene).assets}:scene;
      if(layered){
        const content=encode(head).length + (scene.assets??[]).reduce((n,a)=>n+encode(a.model).length,0)
          +packs.reduce((n,p)=>n+encode(p).length,0)+pages.reduce((n,p)=>n+encode(p.rows).length,0);
        const order=encodeOrder(pages,MAX_BYTES-content-16);
        await add("scene",{...head,order});
      }else await add("scene",head);
      for(const entry of scene.assets??[])await add("asset",entry.model);
      for(const file of packs)await add("system",file,undefined,file.system);
      for(const {rows,cell,part,layer} of pages)await add("tile",rows,{cell,part,...layerLabel(layer),bounds:footprint(rows),count:rows.filter(([k])=>k==="edits").length});
      // A derived skyline never pushes an otherwise valid world over budget.
      if(skyline && pages.length && total<MAX_BYTES-32768){
        let horizon;
        try{
          const generated=bake(recipe,scene.base);
          if(generated)horizon=readHorizon(generated);
        }catch{/* Invalid optional silhouettes never prevent a valid world save. */}
        if(horizon && encode(horizon).length<=32768)await add("horizon",horizon);
      }
      return pending;
    }
  }
  if(tiled && recipe.boundsMm[3]===offset && !landscape && recipe.edits.length) {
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
    if(p.slot==="branch")tiles.push(...readBranch(p,await unpackPart(p,bodies[i])));
  }
  checkLeaves(index.parts,tiles);
  return tiles;
}

export function decodeScene(index:Release,raw:unknown,payloads:unknown[]){
  const files=index.parts.filter(p=>p.slot==="system");
  const versions=index.parts.filter(p=>p.slot==="asset").length;
  const scene=readScene(restoreSystems(raw,files,payloads),index.info.seed,index.format===LAYERED?versions:undefined);
  if(index.format===LAYERED)checkSystems(scene,payloads);
  if(index.format===TREE && scene.work===undefined)throw Error("Missing regional budget.");
  return scene;
}

export async function assemble(release: Release, bodies: Uint8Array[]): Promise<Document> {
  const index=readRelease(release);
  const { info }=index;
  let parts=index.parts;
  const versions=index.parts.filter(p=>p.slot==="asset").length;
  const systemsEnd=1+versions+index.parts.filter(p=>p.slot==="system").length;
  const prefix=systemsEnd+(index.parts[systemsEnd]?.slot==="horizon"?1:0);
  if(index.format===TREE||index.format===LAYERED){
    const leaves=await treeLeaves(index,bodies);
    bodies=[...bodies.slice(0,prefix),...bodies.slice(parts.length)];
    parts=[...parts.slice(0,prefix),...leaves];
  }
  if (parts.length !== bodies.length) throw Error("Missing game data.");
  const values:unknown[] = [];
  for (const [i, p] of parts.entries()) {
    values.push(await unpackPart(p,bodies[i]));
  }
  if(parts[0].slot==="scene"){
    const scene=decodeScene(index,values[0],values.slice(1+versions,systemsEnd));
    if(systemsEnd!==prefix)readHorizon(values[systemsEnd]);
    const definitions=new Map<string,ReturnType<typeof readDefinition>>();
    for(const [i,entry] of (scene.assets??[]).entries()){
      if("triangles" in entry)definitions.set(entry.hash,readDefinition(entry,values[1+i]));
    }
    const recipe=compose(scene,new Map(parts.slice(prefix).map((p,i)=>[p,restoreOrder(scene.order,p,values[i+prefix] as Row[])])),true,definitions);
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
