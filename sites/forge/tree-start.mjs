// Take the same views of the same full geometry as
// the worker, at a smaller texture size. No mesh or generator in app.js.
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildPlant,growPlant,finishPlant } from "./src/tree-worker.ts";
import { bakeSurface } from "./src/tree-surface-bake.ts";
import { packGrown } from "./src/stand-pack.ts";
import { standIns,shapeOf } from "./src/old-plants.ts";
import mix from "./examples/fern-falls.wood.json" with {type:"json"};

export function starter(out){
  const headers=[],pixels=[];
  for(const [kind,form] of Object.entries(mix.designs)){
    const key=kind+JSON.stringify(form);
    const {card:{data,...meta}}=buildPlant({kind,form,key},true);
    headers.push([key,meta]);
    pixels.push(data);
  }
  return {name:write(out,"tree-start",[Buffer.from(JSON.stringify(headers)+"\n"),...pixels]),keys:headers.map(([key])=>key)};
}
function write(out,kind,parts){
  const file=gzipSync(Buffer.concat(parts),{level:9});
  const name=kind+"-"+createHash("sha256").update(file).digest("hex").slice(0,16)+".bin";
  writeFileSync(join(out,name),file);
  return name;
}

// The designs that stand in for the oldest kinds (src/old-plants.ts): their far pictures in one file for the first sight of a world, and
// each one's shape in a file of its own for the plant worker, which then has only to stretch and tint it.
export function stands(out){
  const headers=[],pixels=[],packs={};
  for(const plant of standIns){
    const ask={key:plant.name,kind:plant.kind,form:shapeOf(plant),stand:plant.stand},{sources,...grown}=growPlant(ask);
    bakeSurface(undefined,grown.atlas,sources);
    packs[plant.name]=write(out,"plant-"+plant.name,[packGrown(grown)]);
    const {card:{data,...meta}}=finishPlant(grown,ask,true);
    headers.push([plant.name,meta]);
    pixels.push(data);
  }
  return {name:write(out,"plants-start",[Buffer.from(JSON.stringify(headers)+"\n"),...pixels]),keys:standIns.map(p=>p.name),packs};
}

// The opening library needs one angle per plant. Store the cropped front
// views separately from the world packs, requested only when browsing.
import {featured,library} from "./src/plant-shelf.ts";
import {woods,designForm} from "./src/tree-design.ts";
export function shelf(out){
  const headers=[],pixels=[];
  const ids=new Set([...featured,...Object.values(woods).flatMap(rows=>rows.map(([model])=>model)).filter(model=>typeof model==="number")]);
  for(const model of ids){
    const kind=library[model].family==="tree"?"treeA":"plantA";
    const {card}=buildPlant({kind,form:designForm(model),key:String(model)},true);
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
