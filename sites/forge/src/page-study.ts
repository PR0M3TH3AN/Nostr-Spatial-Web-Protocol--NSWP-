// Local experiment. No publication, decryption or network access. Addresses
// are supplied by the caller's *verified* revision. Bytes are uncompressed.
import {canonical,sha256Hex} from "./voxel/canonical.js";
import type {Stroke} from "./voxel/recipe.js";
import {strokeBox} from "./voxel/field.js";

const pageLimit=256*1024, maxPages=256, maxIndex=64*1024;
const text=new TextEncoder();
type Page = {cell:string; part:number; hash:string; bytes:number; bounds:[number,number,number,number]};
type Packed = {pages:Page[]; root:string; index:Uint8Array; blobs:Map<string,Uint8Array>};

// Store a stroke once by its first point. Return conservative dependencies
// for all crossed 32 m regions, including normal halos. A crossing must
// never be split into different gestures. Replay by original ID.
export function cellOf(x:number,z:number,cellMm:number,offset:number){
  const index=(v:number)=>Math.floor(((offset && v===offset?v-1:v)+offset)/cellMm);
  return index(x)+","+index(z);
}
export async function packEdits(edits:readonly Stroke[], cellMm=32000, offset=0):Promise<Packed> {
  const buckets=new Map<string,Stroke[]>();
  let previous=0;
  for (const e of edits) {
    if (e.id<=previous) throw Error("unordered edits");
    previous=e.id;
    const [x,,z]=e.pointsMm[0];
    const cell=cellOf(x,z,cellMm,offset);
    if (!buckets.has(cell)) buckets.set(cell,[]);
    buckets.get(cell)!.push(e);
  }
  const pages:Page[]=[], blobs=new Map<string,Uint8Array>();
  for(const cell of [...buckets.keys()].sort()) {
    let part=0, batch:string[]=[], length=2;
    let bounds:Page["bounds"]=[Infinity,Infinity,-Infinity,-Infinity];
    async function flush() {
      if (!batch.length) return;
      if (pages.length>=maxPages) throw Error("too many pages");
      const bytes=text.encode("["+batch.join(",")+"]");
      const hash=await sha256Hex(bytes);
      blobs.set(hash,bytes);
      pages.push({cell,part:part++,hash,bytes:bytes.length,bounds});
      bounds=[Infinity,Infinity,-Infinity,-Infinity];
      batch=[]; length=2;
    }
    for(const e of buckets.get(cell)!) {
      const entry=canonical(e), n=text.encode(entry).length;
      if (n+2>pageLimit) throw Error("oversized edit");
      if (length+n+(batch.length?1:0)>pageLimit) await flush();
      length+=n+(batch.length?1:0);
      const b=strokeBox(e);
      bounds=[Math.min(bounds[0],b[0]),Math.min(bounds[1],b[2]),Math.max(bounds[2],b[3]),Math.max(bounds[3],b[5])];
      batch.push(entry);
    }
    await flush();
  }
  const index=text.encode(canonical(pages));
  if (index.length>maxIndex) throw Error("index too large");
  return {root:await sha256Hex(index),index,blobs,pages};
}

export async function affectedCells(root:string,index:Uint8Array,x:number,z:number) {
  const cells=new Set<string>();
  for (const {bounds:b,cell} of await readIndex(root,index)) {
    if (b[0]>(x+1)*32000+250 || b[2]<x*32000-250 || b[1]>(z+1)*32000+250 || b[3]<z*32000-250) continue;
    cells.add(cell);
  }
  return cells;
}

async function readIndex(root:string, input:Uint8Array):Promise<Page[]> {
  if(input.byteLength>maxIndex) throw Error("index too large");
  const bytes=input.slice();
  if(await sha256Hex(bytes)!==root) throw Error("wrong index");
  const pages=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
  const counts=new Map<string,number>();
  if(!Array.isArray(pages) || pages.length>maxPages) throw Error("invalid index");
  for(const p of pages) {
    if (!p || typeof p.cell!=="string" || !/^-?\d{1,3},-?\d{1,3}$/.test(p.cell) ||
        typeof p.hash!=="string" || !/^[0-9a-f]{64}$/.test(p.hash) ||
        !Number.isSafeInteger(p.bytes) || p.bytes<1 || p.bytes>pageLimit ||
        !Array.isArray(p.bounds) || p.bounds.length!==4 || !p.bounds.every(Number.isSafeInteger) ||
        p.bounds[0]>p.bounds[2] || p.bounds[1]>p.bounds[3] ||
        p.part!==(counts.get(p.cell)??0)) throw Error("invalid page");
    counts.set(p.cell,p.part+1);
  }
  return pages;
}

export type Interests = {
  supports: ReadonlySet<string>; interactions: ReadonlySet<string>;
  visible: ReadonlySet<string>; predicted: ReadonlySet<string>;
};
type FetchPage=(hash:string,length:number,signal:AbortSignal)=>Promise<Uint8Array>;

// Only the bytes for one verified working set become active at once.
// The transport must bound its own input buffer and honour cancellation.
export class PageStudy {
  private active=new Map<string,Uint8Array>();
  private pending?:AbortController;
  private current?:string;
  get revision() { return this.current; }
  get residentBytes() { return [...this.active.values()].reduce((n,b)=>n+b.length,0); }
  constructor(private readonly limit:number) {
    if (!Number.isSafeInteger(limit) || limit<1 || limit>maxPages*pageLimit) throw Error("invalid capacity");
  }
  get(hash:string) { return this.active.get(hash)?.slice(); }
  async stage(root:string,index:Uint8Array,interest:Interests,read:FetchPage) {
    this.pending?.abort();
    const job=this.pending=new AbortController(), signal=job.signal;
    const sets=[interest.supports,interest.interactions,interest.visible,interest.predicted].map(s=>new Set(s));
    const pages=await readIndex(root,index);
    signal.throwIfAborted();
    const next=new Map<string,Uint8Array>();
    let bytes=this.residentBytes;
    const done=new Set<string>();
    for (const [priority,cells] of sets.entries()) for(const cell of cells) {
      if(done.has(cell)) continue;
      const parts=pages.filter(p=>p.cell===cell);
      if(!parts.length) {
        if(priority<2) throw Error("missing required cell");
        continue;
      }
      const extra=parts.reduce((n,p)=>n+(next.has(p.hash)||this.active.has(p.hash)?0:p.bytes),0);
      if(bytes+extra>this.limit) {
        if(priority<2) throw Error("insufficient staging capacity");
        continue;
      }
      for (const p of parts) {
        let data=next.get(p.hash)??this.active.get(p.hash);
        if(!data) {
          const body=await read(p.hash,p.bytes,signal);
          signal.throwIfAborted();
          if(body.byteLength!==p.bytes) throw Error("wrong page length");
          data=body.slice();
          if(await sha256Hex(data)!==p.hash) throw Error("wrong page hash");
          signal.throwIfAborted();
          bytes+=p.bytes;
        }
        if(data.length!==p.bytes) throw Error("wrong page length");
        next.set(p.hash,data);
      }
      done.add(cell);
    }
    this.active=next;
    this.current=root;
    return done;
  }
}
