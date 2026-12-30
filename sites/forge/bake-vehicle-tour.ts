// Build tool only. From the joined tree: node --import tsx sites/forge/bake-vehicle-tour.ts
// All sampling, ageing, crack drawing, projections and mip filtering happen here.
import {createHash} from "node:crypto";
import {mkdirSync,writeFileSync} from "node:fs";
import {gzipSync} from "node:zlib";
import {cards,half,makeOld} from "./src/vehicle-tools.js";
import {grainPatch} from "./src/van-grain.js";
import {cabGlass} from "./src/van-fracture.js";
import {survey} from "./src/vehicle-recipe.js";
import {unwrap,form,bake} from "./src/vehicle-sheet.js";
import {cabPanes,glazing,windscreen} from "./src/vehicle-glass.js";
import {abandoned} from "./src/vehicle-wear.js";
import type {BufferSet} from "./src/vehicle-skin.js";

const level=process.argv.includes("--survey-van");
const root=new URL(level?"./survey-van/":"./field-party-07/",import.meta.url);
function revised(){
  const tiles=unwrap(survey(true),2048,144);
  return {...bake(tiles,2048,{...abandoned,coachwork:true}),levels:[0,1,2].map(i=>form(tiles,2048,i))};
}
const {levels,maps}=level?revised():makeOld(abandoned);
const glass=level?cabGlass():undefined;
const panes=glass??glazing(cabPanes(),windscreen);
const [colour,normal,finish]=maps;

// Keep the variation in the oxide and contact shade in a single colour
// lookup. The large shapes still receive the actual tour lights at runtime.
const views=cards(levels[1],maps);
const atlas=new Uint8Array(512*256*4);
views.forEach((view,i)=>{
  for(let y=0;y<128;y++){
    const row=y+128*Math.floor(i/4);
    atlas.set(view.subarray(y*512,(y+1)*512),row*2048+(i%4)*512);
  }
});
for(let k=0;k<colour.length;k+=4){
  const ao=finish[k+2]/255,up=normal[k+1]/127.5-1;
  const shade=Math.sqrt(.14+.86*ao)*(.96+.09*up);
  for(let c=0;c<3;c++)colour[k+c]=Math.min(255,Math.round(colour[k+c]*shade));
  colour[k+3]=level?finish[k]:255;
}
const paint=half(colour);
const farPaint=half(half(paint));

// Reduce imperceptible variation on the way to disk. Keep the sharp splits
// and the sign of the two components of each fracture's normal.
function chain(base:Uint8Array,width:number,height:number,linear=false){
  const blocks:Uint8Array[]=[];
  while(true){
    for(let i=0;i<base.length;i++){
      if(!linear&&i%4===3)continue;
      base[i]=Math.min(255,Math.round(base[i]/4)*4);
    }
    blocks.push(base);
    if(width===1&&height===1)return blocks;
    const w=Math.max(1,width>>1),h=Math.max(1,height>>1),next=new Uint8Array(4*w*h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let c=0;c<4;c++){
      const a=4*(2*y*width+2*x)+c,b=a+(width>1?4:0),d=height>1?4*width:0;
      const p=base[a],q=base[b],r=base[a+d],s=base[b+d];
      next[4*(y*w+x)+c]=Math.round(linear||c===3?(p+q+r+s)/4:Math.sqrt((p*p+q*q+r*r+s*s)/4));
    }
    base=next;width=w;height=h;
  }
}

// Little-endian GPU arrays in the order the adapter binds them. No runtime
// vertex unpacking, image decoder, recipe interpreter or world format.
function pack(name:string,meshes:BufferSet[],pixels:Uint8Array[][]){
  if(new Uint8Array(new Uint16Array([1]).buffer)[0]!==1)throw Error("Use a little-endian build host");
  const arrays:ArrayBufferView[]=[];
  const counts=meshes.map(g=>{
    const vertices=g.p.length/3;
    if(vertices>=65536||g.index.some(i=>i>=vertices)||g.p.some(x=>!Number.isFinite(x)||Math.abs(x)>3))
      throw Error("Out of bounds vehicle");
    const normals=Int8Array.from(g.n,x=>Math.round(127*x));
    const uv=Uint16Array.from(g.uv,(x,i)=>{
      // The other panes use plain dusty glass. Reserve the upper half
      // of U to distinguish them from the cracked driver's pane.
      const t=!level&&g===panes.geo&&i%2===0?(x>1?1:x*.5):x;
      return Math.round(t*65535);
    });
    arrays.push(g.p,normals,new Uint8Array((-normals.byteLength)&3),uv,Uint16Array.from(g.index),
      new Uint8Array((-g.index.length*2)&3));
    return [vertices,g.index.length/3];
  });
  arrays.push(...pixels.flat());
  const bytes=Buffer.concat(arrays.map(a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength)));
  const gzip=gzipSync(bytes,{level:6});
  const filename=name+"-"+createHash("sha256").update(gzip).digest("hex").slice(0,16)+".bin";
  writeFileSync(new URL(filename,root),gzip);
  const result={filename,compressed:gzip.length,bytes:bytes.length,counts};
  console.log(result);
  return result;
}
mkdirSync(root,{recursive:true});
const far=pack("far",[levels[2]],[chain(farPaint,256,256),chain(atlas,512,256)]);
if(glass){
  grainPatch(colour,abandoned.seed);
  const near=pack("near",[levels[0],levels[1],glass.geo],[chain(colour,2048,2048)]);
  writeFileSync(new URL("./src/van-assets.ts",import.meta.url),
    "// Generated with bake-vehicle-tour.ts --survey-van.\nexport const vanAssets = "+
    JSON.stringify({far,near,runs:glass.runs},null,2)+" as const;\n");
}else if("map" in panes){
  const near=pack("near",[levels[0],levels[1],panes.geo],[chain(paint,1024,1024),chain(panes.map,512,512,true)]);
  writeFileSync(new URL("./src/vehicle-tour-assets.ts",import.meta.url),
    "// Generated with bake-vehicle-tour.ts. Copy field-party-07/ beside the tour page.\n"+
    "export const fieldPartyAssets = "+JSON.stringify({far,near},null,2)+" as const;\n");
}
