import {isHex64} from "@nswp/core";
import {readRelease, type Release} from "./release-codec.js";
import {canonical, sha256Hex} from "./voxel/canonical.js";

// The caller authenticates the root and supplies its own host/consent policy.
// The transport must enforce this bound while streaming the response too.
export const MAX_ATLAS_BYTES=33792;
export type AtlasStore={
  read(hash:string):Promise<Uint8Array>;
  put(data:Uint8Array):Promise<string>;
};
export type AtlasChange={x:number;z:number;release:Release|null};
type Change={path:string;release:Release|null};
type Edge=[string,string];
type Node={v:1;path:string} & ({edges:Edge[]}|{release:Release});
type Cache=Map<string,Promise<Node>>;
const encoder=new TextEncoder(), decoder=new TextDecoder("utf-8",{fatal:true,ignoreBOM:true});
const invalid=():never=>{throw Error("Invalid Forge district atlas.");};

// Interleave signed coordinates a nibble at a time. Zigzag keeps districts
// on either side of the origin together. Compressed paths skip empty levels.
function pathOf(x:number,z:number){
  function axis(n:number){
    if(!Number.isInteger(n)||n< -2147483648||n>2147483647)invalid();
    return (n<0?-2*n-1:2*n).toString(16).padStart(8,"0");
  }
  const a=axis(x), b=axis(z);
  let path="";
  for(let i=0;i<8;i++)path+=a[i]+b[i];
  return path;
}
function common(a:string,b:string){
  let i=0;
  while(i<a.length && a.slice(i,i+2)===b.slice(i,i+2))i+=2;
  return a.slice(0,i);
}
function parse(bytes:Uint8Array):Node{
  const text=decoder.decode(bytes), raw=JSON.parse(text);
  if(raw?.v!==1 || typeof raw.path!=="string" || !/^(?:[a-f0-9]{2}){0,8}$/.test(raw.path))invalid();
  const path=raw.path;
  let node:Node;
  if(path.length===16){
    node={v:1,path,release:readRelease(raw.release)};
  }else{
    if(!Array.isArray(raw.edges)||raw.edges.length<2||raw.edges.length>256)invalid();
    let last="";
    const hashes=new Set<string>();
    for(const edge of raw.edges){
      if(!Array.isArray(edge)||edge.length!==2 || typeof edge[0]!=="string" ||
        !/^[a-f0-9]{2}$/.test(edge[0]) || edge[0]<=last || !isHex64(edge[1]) || hashes.has(edge[1]))invalid();
      last=edge[0];
      hashes.add(edge[1]);
    }
    node={v:1,path,edges:raw.edges};
  }
  // One byte representation per node, rejecting extra fields, duplicate
  // keys and releases that would normalize to something different.
  if(canonical(node)!==text)invalid();
  return node;
}

export class WorldAtlas {
  private cache:Cache=new Map();
  constructor(readonly store:AtlasStore,readonly root:string|null){
    if(root!==null&&!isHex64(root))invalid();
  }

  private async fetch(hash:string){
    const raw=await this.store.read(hash);
    if(!(raw instanceof Uint8Array)||!raw.length||raw.length>MAX_ATLAS_BYTES)invalid();
    const bytes=new Uint8Array(raw);
    if(await sha256Hex(bytes)!==hash)throw Error("District atlas hash mismatch.");
    return parse(bytes);
  }
  private remember(hash:string,load:Promise<Node>){
    if(this.cache.size>=64)this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(hash,load);
  }
  private async load(hash:string,prefix:string){
    const cached=this.cache.get(hash);
    const pending=cached??this.fetch(hash);
    if(!cached)this.remember(hash,pending);
    try{
      const node=await pending;
      // Recheck even cached nodes. A valid digest in the wrong slot must
      // never return a neighbouring district or silently turn into a gap.
      if(!node.path.startsWith(prefix))invalid();
      return node;
    }catch(error){
      if(this.cache.get(hash)===pending)this.cache.delete(hash);
      throw error;
    }
  }
  private async save(node:Node,prior?:string){
    const bytes=encoder.encode(canonical(node));
    if(bytes.length>MAX_ATLAS_BYTES)invalid();
    const hash=await sha256Hex(bytes);
    if(hash===prior)return hash;
    if(await this.store.put(bytes)!==hash)throw Error("District atlas write mismatch.");
    // Read through the transport, bypassing the cache. The new root is
    // never returned if the store lost or changed even one replacement.
    const verified=await this.fetch(hash);
    this.remember(hash,Promise.resolve(verified));
    return hash;
  }
  async get(x:number,z:number):Promise<Release|undefined>{
    const path=pathOf(x,z);
    let hash:string|undefined=this.root??undefined,prefix="";
    while(hash){
      const node=await this.load(hash,prefix);
      if(!path.startsWith(node.path))return;
      if("release" in node)return structuredClone(node.release);
      const edge=path.slice(node.path.length,node.path.length+2);
      prefix=node.path+edge;
      hash=node.edges.find(([label])=>edge===label)?.[1];
    }
  }

  private async revise(hash:string|null,prefix:string,batch:Change[]):Promise<string|null>{
    const old=hash?await this.load(hash,prefix):undefined;
    // An absent deletion never splits a compressed path.
    const edits=batch.filter(c=>c.release || old && c.path.startsWith(old.path));
    if(!edits.length)return hash;
    let path=old?.path??edits[0].path;
    for(const edit of edits)path=common(path,edit.path);
    if(path.length===16){
      const release=edits[0].release;
      return release?this.save({v:1,path,release},hash??undefined):null;
    }
    const edges=new Map<string,string>();
    const edge=(key:string)=>key.slice(path.length,path.length+2);
    if(old){
      if(old.path!==path)edges.set(edge(old.path),hash!);
      else if("edges" in old)for(const [slot,child] of old.edges)edges.set(slot,child);
    }
    // Fold the whole transaction into one write per changed branch.
    const groups=new Map<string,Change[]>();
    for(const edit of edits){
      const key=edge(edit.path);
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key)!.push(edit);
    }
    for(const [slot,group] of groups){
      const next=await this.revise(edges.get(slot)??null,path+slot,group);
      if(next)edges.set(slot,next);
      else edges.delete(slot);
    }
    if(!edges.size)return null;
    if(edges.size===1){
      const [slot,child]=edges.entries().next().value!;
      await this.load(child,path+slot);
      return child;
    }
    return this.save({v:1,path,edges:[...edges].sort(([a],[b])=>a<b?-1:1)},hash??undefined);
  }

  async update(changes:AtlasChange[]):Promise<WorldAtlas>{
    if(!Array.isArray(changes)||changes.length>256)invalid();
    if(!changes.length)return this;
    const seen=new Set<string>();
    const edits=changes.map(({x,z,release})=>{
      const path=pathOf(x,z);
      if(seen.has(path))invalid();
      seen.add(path);
      return {path,release:release===null?null:structuredClone(readRelease(release))};
    });
    const root=await this.revise(this.root,"",edits);
    if(root===this.root)return this;
    const next=new WorldAtlas(this.store,root);
    next.cache=this.cache;
    return next;
  }
}
