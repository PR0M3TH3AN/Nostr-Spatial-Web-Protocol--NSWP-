import type {AtlasStore} from "./world-atlas.js";
import type {Document} from "./library.js";
import type {PageReuse} from "./page-reuse.js";
import {branches, readRelease, treeLeaves, TREE, LAYERED, type Pending, type Pin, type Release} from "./release-codec.js";
import {assembleParts, prepareParts, readPins, releaseOf} from "./release.js";
import {sha256Hex} from "./voxel/canonical.js";

// Local descriptors use the verified release schema but have no resolvable
// hosts. The only transport here is the caller's content-addressed store.
// Never call openRelease, public host discovery or a network fallback.
const local="https://forge-local.invalid/";
function descriptor({body,...part}:Pending):Pin{
  return {...part,url:local+part.hash};
}
async function persist(store:AtlasStore,part:Pending){
  // Unchanged files are usually already present in a neighbouring district
  // or previous revision. Verify their bytes before reusing the digest.
  const matches=async()=>{
    const bytes=await store.read(part.hash);
    return bytes instanceof Uint8Array && bytes.length===part.bytes && await sha256Hex(bytes)===part.hash;
  };
  if(await matches().catch(()=>false))return;
  if(await store.put(part.body)!==part.hash || !await matches())
    throw Error("Cannot verify saved district file.");
}

export async function packDistrict(store:AtlasStore,doc:Document,reuse?:PageReuse):Promise<Release>{
  const pages=await prepareParts(doc,true,reuse);
  const pins=pages.map(descriptor);
  const files=pages.concat(await (reuse?reuse.branches(pins):branches(pins)));
  const index=releaseOf(doc,files.map(descriptor));
  // Limit simultaneous IndexedDB transactions. A failed write must never
  // promote a new revision. Previously addressed files remain untouched.
  for(let i=0;i<files.length;i+=2)await Promise.all(files.slice(i,i+2).map(p=>persist(store,p)));
  return index;
}

export async function unpackDistrict(store:AtlasStore,index:Release):Promise<Document>{
  const release=readRelease(index);
  const read=async(p:Pin)=>{
    if(p.url!==local+p.hash)throw Error("Expected a local district file.");
    const bytes=await store.read(p.hash);
    if(!(bytes instanceof Uint8Array)||bytes.length!==p.bytes)throw Error("Missing district data.");
    // Assembly verifies hashes before decompression and transfers buffers
    // to the temporary worker. Do not detach buffers owned by the store.
    return new Uint8Array(bytes);
  };
  const bodies=await readPins(release.parts,undefined,read);
  if(release.format===TREE||release.format===LAYERED){
    const leaves=await treeLeaves(release,bodies);
    bodies.push(...await readPins(leaves,undefined,read));
  }
  return assembleParts(release,bodies);
}
