import { atlasLink as link, atlasNote, atlasSibling as sibling, type AtlasLink } from "./cloud.js";
export { atlasNote, signedAtlas, type AtlasLink } from "./cloud.js";
import { PublicAtlas, type PublicDistrict } from "./atlas-publish.js";
import { MAX_ATLAS_BYTES, WorldAtlas, type AtlasStore } from "./world-atlas.js";
import { readBounded, readPublicPin, savePublicFile } from "./release.js";
import { sha256Hex } from "./voxel/canonical.js";
import type { Address } from "./atlas-editor.js";

export function remoteAtlas(source:AtlasLink,signal?:AbortSignal){
  const {root,url}=link(source.root,source.url,String(source.at[0]),String(source.at[1]));
  return new WorldAtlas({
    read:h=>readBounded(h,sibling(url,h),MAX_ATLAS_BYTES,signal),
    async put(){throw Error("Read-only atlas.");},
  },root);
}

// Build the entire selected branch set in memory. No device store can leak
// into this queue. Children are inserted before the root, one approval per file.
export async function stageAtlas(author:string, selected:readonly PublicDistrict[], reader=readPublicPin, current:()=>void=()=>{}){
  current();
  if(!selected.length || selected.length>256)throw Error("Select between 1 and 256 public districts.");
  const selection=structuredClone(selected);
  const at:Address=[...selection[0].at];
  const nodes=new Map<string,Uint8Array>();
  const store:AtlasStore={
    async read(h){const b=nodes.get(h);if(!b)throw Error("Missing staged index.");return b;},
    async put(b){const h=await sha256Hex(b);nodes.set(h,b);return h;},
  };
  const built=await new PublicAtlas(store,author).update(selection,reader,current);
  current();
  const root=built.root!;
  const files=[...nodes.keys()];
  let next=0, host="";
  return {
    get progress(){return [next,files.length] as const;},
    async save(signer:Parameters<typeof savePublicFile>[2],check:()=>void){
      const hash=files[next], body=nodes.get(hash);
      if(!body||signer.pubkey!==author)throw Error("Review this atlas again.");
      const url=await savePublicFile({slot:"atlas",hash,bytes:body.length},body.slice(),signer,check);
      link(hash,url,String(at[0]),String(at[1]));
      if(sibling(host||url,hash)!==url)throw Error("Use one Blossom folder and file extension for all atlas files.");
      host=url;
      next++;
    },
    async review(check:()=>void){
      if(next!==files.length||!host||files.at(-1)!==root)throw Error("Finish saving public indexes first.");
      for(const hash of files){
        check();
        const expected=nodes.get(hash)!;
        const bytes=await readBounded(hash,sibling(host,hash),MAX_ATLAS_BYTES,undefined,true);
        if(bytes.length!==expected.length)throw Error("District index changed.");
      }
      // An author can spend several minutes approving the index files.
      // Reopen the exact reviewed posts and their dependencies before signing.
      check();
      if(await built.update(selection,reader,check)!==built)throw Error("District selection changed.");
      check();
      return atlasNote({root,url:host,at});
    },
  };
}
