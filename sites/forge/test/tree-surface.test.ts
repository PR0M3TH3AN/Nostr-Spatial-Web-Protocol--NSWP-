import { expect,it } from "vitest";
import { blankSurface,maxLayers,maxStrokes,readSurface,surfaceLooks } from "../src/tree-surface.js";
import { atlasMips,bakeSurface } from "../src/tree-surface-bake.js";
import { buildPlant } from "../src/tree-worker.js";
import { growth } from "../src/growth.js";

const bytes=4*128*128;
it("normalizes surface data and rejects invalid saves before worker dispatch",()=>{
  const surface=blankSurface();
  surface.leaf.layers.push([6,12,0,0,0,100]);
  surface.bark.strokes.push([64,24,64,104,4,0,0xffffff,95]);
  expect(readSurface(JSON.parse(JSON.stringify(surface)))).toStrictEqual(surface);
  expect(()=>readSurface({...surface,shader:""})).toThrow();
  expect(()=>readSurface({...surface,bark:surface.leaf})).toThrow();
  expect(()=>growth({surface},"oak")).toThrow();
  for(const patch of [
    {preset:surfaceLooks.length},{preset:0.2},{strokes:new Array(1)},
    {layers:Array(maxLayers+1).fill(surface.leaf.layers[0])},
    {strokes:Array(maxStrokes+1).fill(surface.bark.strokes[0])},
    {layers:[[1,64,0,0,0,Infinity]]},{strokes:[[128,0,0,0,4,30,0,80]]},
  ])expect(()=>readSurface({...surface,leaf:{...surface.leaf,...patch}})).toThrow();
});
it("bakes each upstream look and editable masks without changing cutout coverage",()=>{
  const surface=blankSurface();
  const input=Uint8Array.from({length:bytes*2},(_,i)=>i%256);
  for(let i=1;i<surfaceLooks.length;i++){
    surface.leaf.preset=surface.bark.preset=i;
    surface.leaf.layers=[[i%7,7,i%2,1,0x438822,70]];
    const output=input.slice();
    bakeSurface(readSurface(surface),output);
    expect(output.every((v,j)=>j%4!==3||v===input[j])).toBe(true);
    expect(output.some((v,j)=>v!==input[j])).toBe(true);
  }
});
it("wraps bark strokes and leaves the adjacent leaf atlas untouched",()=>{
  const surface=blankSurface();
  surface.bark.strokes.push([0,0,0,60,3,0,0xff0000,100]);
  const atlas=new Uint8Array(bytes*2).fill(255);
  bakeSurface(surface,atlas);
  expect([...atlas.slice(0,4)]).toEqual([255,0,0,255]);
  expect([...atlas.slice(bytes-4,bytes)]).toEqual([255,0,0,255]);
  expect(atlas.subarray(bytes).every(v=>v===255)).toBe(true);
});
it("uses identical geometry and carries surface changes into both LODs",()=>{
  const surface=blankSurface();
  surface.leaf.layers=[[0,7,0,0,0xff00ff,100]];
  surface.bark.layers=[[0,7,0,0,0x0000ff,100]];
  const a=buildPlant({kind:"treeA",key:"natural"}), b=buildPlant({kind:"treeA",key:"ink",form:{surface}});
  expect(b.shape.index.length).toBe(a.shape.index.length);
  expect(b.shape.position.every((v,i)=>v===a.shape.position[i])).toBe(true);
  expect(b.atlas.some((v,i)=>v!==a.atlas[i])).toBe(true);
  expect(b.card.data.some((v,i)=>v!==a.card.data[i])).toBe(true);
});
it.each([128,256])("keeps saved paint aligned at %i pixels and relights only sloped texels",n=>{
  const atlas=new Uint8Array(8*n*n).fill(100),stride=n*4;
  const normal=new Uint8Array(stride*n).fill(128),orm=new Uint8Array(stride*n).fill(255);
  normal[0]=220;normal[4]=36;
  const surface=blankSurface();
  surface.bark.strokes.push([64,32,64,96,2,0,0x00ddff,100]);
  bakeSurface(surface,atlas,[{normal,orm}]);
  expect(atlas[0]).toBeGreaterThan(100);
  expect(atlas[4]).toBeLessThan(100);
  expect(atlas[8]).toBe(100);
  const centre=(n/2)*stride+n*2;
  expect([...atlas.slice(centre,centre+4)]).toEqual([0,221,255,100]);
  expect(atlas[centre+4*(n/32)]).toBe(100);
  expect(atlas.subarray(stride*n).every(v=>v===100)).toBe(true);
});
it.each([128,256])("retains leaf colour outside the cutout and filters the two %i px maps independently",n=>{
  const atlas=new Uint8Array(8*n*n),bytes=n*n*4;
  for(let i=0;i<bytes;i+=4){
    atlas[i]=atlas[i+3]=255;
    if((i/4)%n%4===0)atlas[i+bytes+1]=atlas[i+bytes+3]=255;
  }
  const source={normal:new Uint8Array(bytes).fill(128),orm:new Uint8Array(bytes).fill(255)};
  bakeSurface(undefined,atlas,[undefined,source]);
  expect([...atlas.slice(bytes+4,bytes+8)]).toEqual([0,255,0,0]);
  const mips=atlasMips(atlas);
  expect(mips).toHaveLength(Math.log2(n)+1);
  for(const [i,{data,width,height}] of mips.entries()){
    expect(width).toBe(Math.max(1,n>>(i+1)));
    expect(height).toBe(n>>i);
    expect(data).toHaveLength(4*width*height);
    if(height===1)continue;
    expect([...data.slice(0,4)]).toEqual([255,0,0,255]);
    const leaf=data.subarray(data.length/2);
    expect(leaf.every((v,j)=>j%4!==0||!v)).toBe(true);
    if(width>=8)expect(leaf.some((v,j)=>j%4===3&&v>=110)).toBe(true);
  }
});
