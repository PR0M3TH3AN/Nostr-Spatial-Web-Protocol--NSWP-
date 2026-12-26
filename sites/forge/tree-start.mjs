// Preview builds only. Take the same views of the same full geometry as
// the worker, at a smaller texture size. No mesh or generator in app.js.
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildPlant } from "./src/tree-worker.ts";
import mix from "./examples/fern-falls.wood.json" with {type:"json"};

export function starter(out){
  const headers=[],pixels=[];
  for(const [kind,form] of Object.entries(mix.designs)){
    const key=kind+JSON.stringify(form);
    const {card:{data,...meta}}=buildPlant({kind,form,key},true);
    headers.push([key,meta]);
    pixels.push(data);
  }
  const file=gzipSync(Buffer.concat([Buffer.from(JSON.stringify(headers)+"\n"),...pixels]));
  const name="tree-start-"+createHash("sha256").update(file).digest("hex").slice(0,16)+".bin";
  writeFileSync(join(out,name),file);
  return {name,keys:headers.map(([key])=>key)};
}
