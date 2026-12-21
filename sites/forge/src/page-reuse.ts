import { transform } from "./library.js";
import { branches } from "./manifest-tree.js";
import { sha256Hex } from "./voxel/canonical.js";
import type { Pending, Pin } from "./release-codec.js";

type Packed = { body:Uint8Array; hash:string };
export type PackedPage = Packed & {raw:Uint8Array};
type Pack = (raw:Uint8Array)=>Promise<Packed>;
type Build = (pack:Pack)=>Promise<Pending[]>;
type Result = { files:Pending[]; pages:PackedPage[]; reused:number };

// The lookup key is only a bucket. Exact equality of freshly encoded bytes
// decides reuse, even if two cells have the same size or exchange positions.
// Headers, ordering and bounds are always rebuilt by the release codec.
export async function packChanged(previous:PackedPage[],build:Build):Promise<Result>{
  const buckets=new Map<number,PackedPage[]>();
  for(const p of previous){
    const bucket=buckets.get(p.raw.length);
    if(bucket)bucket.push(p);
    else buckets.set(p.raw.length,[p]);
  }
  const pages:PackedPage[]=[];
  let reused=0;
  const files=await build(async raw=>{
    const bucket=buckets.get(raw.length);
    const hit=bucket?.find(page=>same(raw,page.raw));
    if(hit){
      reused++;
      pages.push(hit);
      return hit;
    }
    const body=await transform(raw,true);
    const page={raw,body,hash:await sha256Hex(body)};
    pages.push(page);
    return page;
  });
  return {files,pages,reused};
}
function same(a:Uint8Array,b:Uint8Array){
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;
  return true;
}

// One previous review in memory per account and world. Never accept a cache
// entry from a recipe or relay, nor persist an unpublished design. A review
// may finish after sign-out. In that case it cannot repopulate this cache.
export class PageReuse {
  private world="";
  private revision=0;
  private pages:PackedPage[]=[];
  private indices:PackedPage[]=[];
  reused=0;
  reusedIndices=0;
  clear(){
    this.revision++;
    this.pages=[];
    this.indices=[];
    this.world="";
    this.reused=this.reusedIndices=0;
  }
  async review(world:string,run:(prior:PackedPage[])=>Promise<Result>){
    if(this.world!==world)this.clear();
    this.world=world;
    const current=++this.revision;
    const result=await run(this.pages);
    if(current===this.revision){
      this.pages=retain(result.pages);
      this.reused=result.reused;
      this.reusedIndices=0;
    }
    return result.files;
  }
  async branches(pins:Pin[]){
    const current=this.revision;
    const result=await packChanged(this.indices,pack=>branches(pins,pack));
    if(current===this.revision && result.pages.length){
      this.indices=retain(result.pages);
      this.reusedIndices=result.reused;
    }
    return result.files;
  }
}

// Pending bodies go to the signer, which can transfer or modify the array.
// Never let that detach or alter the private copy used on the next review.
function retain(pages:PackedPage[]){
  return pages.map(({raw,hash,body})=>({raw,hash,body:body.slice()}));
}
