// Take the same views of the same full geometry as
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

// The opening library needs one angle per plant. Store the cropped front
// views separately from the world packs, requested only when browsing.
import {featured,library} from "./src/plant-shelf.ts";
import {woods,designHeight} from "./src/tree-design.ts";
export function shelf(out){
  const headers=[],pixels=[];
  const ids=new Set([...featured,...Object.values(woods).flatMap(rows=>rows.map(([model])=>model))]);
  for(const model of ids){
    const kind=library[model].family==="tree"?"treeA":"plantA";
    const {card}=buildPlant({kind,form:{model,height:designHeight(model)},key:String(model)},true);
    const [u,v,w,h]=card.rows[0],width=Math.round(w*card.width),height=Math.round(h*card.height);
    headers.push([model,width,height]);
    for(let y=0;y<height;y++){
      const offset=4*((Math.round(v*card.height)+height-1-y)*card.width+Math.round(u*card.width));
      pixels.push(card.data.subarray(offset,offset+4*width));
    }
  }
  const file=gzipSync(Buffer.concat([Buffer.from(JSON.stringify(headers)+"\n"),...pixels]));
  const name="plant-shelf-"+createHash("sha256").update(file).digest("hex").slice(0,16)+".bin";
  writeFileSync(join(out,name),file);
  return name;
}
