import type {Shape} from "./tree-middle.js";
import type {Twigs} from "./leaf-size.js";

/**
 * A plant as it was grown, before anyone stretched, leaned or tinted it: what the build keeps ready for the designs that stand in for the
 * oldest kinds (tree-start.mjs), so that a headset needn't grow them. Positions to 1/65535 of the plant's box, normals and colours to a byte.
 */
export type Grown = {shape:Shape;atlas:Uint8Array;n:number;woodIndices:number;barkOffset:number;twigs?:Twigs};
type Head = {vertices:number;indices:number;n:number;wood:number;bark:number;low:number[];size:number[];tint:number;tex:number;twigs?:Twigs};

// Neighbours are alike, so their differences pack better. A plane at a time, for the same reason.
function put(out:Uint8Array,at:number,a:ArrayLike<number>,step:number,bytes:number){
  const n=a.length/step;
  for(let k=0;k<step;k++)for(let b=0;b<bytes;b++){
    let last=0;
    for(let i=0;i<n;i++){const v=a[i*step+k]>>8*b&255;out[at++]=v-last;last=v;}
  }
  return at;
}
function take(from:Uint8Array,at:number,count:number,step:number,bytes:number){
  const out=new Uint32Array(count),n=count/step;
  for(let k=0;k<step;k++)for(let b=0;b<bytes;b++){
    let last=0;
    for(let i=0;i<n;i++){last=last+from[at++]&255;out[i*step+k]|=last<<8*b;}
  }
  return out;
}
export function packGrown({shape:s,atlas,n,woodIndices,barkOffset,twigs}:Grown):Uint8Array {
  const vertices=s.position.length/3,low=[0,1,2].map(k=>Infinity),high=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<s.position.length;i++){low[i%3]=Math.min(low[i%3],s.position[i]);high[i%3]=Math.max(high[i%3],s.position[i]);}
  const size=low.map((v,k)=>high[k]-v||1),tint=s.color.reduce((m,v)=>Math.max(m,v),1),tex=s.uv.reduce((m,v)=>Math.max(m,Math.abs(v)),1);
  const head:Head={vertices,indices:s.index.length,n,wood:woodIndices,bark:barkOffset,low,size,tint,tex,twigs};
  const text=new TextEncoder().encode(JSON.stringify(head)+"\n");
  const out=new Uint8Array(text.length+vertices*16+s.index.length*2+atlas.length);
  out.set(text);
  let at=text.length;
  at=put(out,at,Array.from(s.position,(v,i)=>Math.round((v-low[i%3])/size[i%3]*65535)),3,2);
  at=put(out,at,Array.from(s.normal,v=>Math.round(v*127)+128),3,1);
  at=put(out,at,Array.from(s.color,v=>Math.round(v/tint*255)),3,1);
  // The sign says leaf or bark, so a leaf never rounds to nothing.
  at=put(out,at,Array.from(s.uv,(v,i)=>{const r=Math.round(v/tex*32767);return (i%2&&v<0?Math.min(-1,r):r)+32768;}),2,2);
  at=put(out,at,s.index,3,2);
  // Two bits less in each colour: nobody sees it, and it packs a third smaller. The cut-out edge keeps its eight.
  put(out,at,Uint8Array.from(atlas,(v,i)=>i%4===3?v:Math.min(255,(v+2>>2)*4)),4,1);
  return out;
}
export function readGrown(bytes:Uint8Array):Grown {
  const start=bytes.indexOf(10)+1;
  if(!start)throw Error("Missing plant.");
  const h=JSON.parse(new TextDecoder().decode(bytes.subarray(0,start))) as Head;
  if(bytes.length!==start+h.vertices*16+h.indices*2+8*h.n*h.n)throw Error("Short plant.");
  let at=start;
  const next=(count:number,step:number,b:number)=>{const a=take(bytes,at,count,step,b);at+=count*b;return a;};
  const position=Float32Array.from(next(h.vertices*3,3,2),(v,i)=>h.low[i%3]+v/65535*h.size[i%3]);
  const normal=Float32Array.from(next(h.vertices*3,3,1),v=>(v-128)/127);
  const color=Float32Array.from(next(h.vertices*3,3,1),v=>v/255*h.tint);
  const uv=Float32Array.from(next(h.vertices*2,2,2),v=>(v-32768)/32767*h.tex);
  const index=Uint16Array.from(next(h.indices,3,2)),atlas=Uint8Array.from(next(8*h.n*h.n,4,1));
  return {shape:{position,normal,color,uv,index},atlas,n:h.n,woodIndices:h.wood,barkOffset:h.bark,twigs:h.twigs};
}
export async function fetchGrown(url:URL):Promise<Grown> {
  const response=await fetch(url,{credentials:"omit"});
  if(!response.ok||!response.body)throw Error("No ready plant.");
  return readGrown(new Uint8Array(await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()));
}
