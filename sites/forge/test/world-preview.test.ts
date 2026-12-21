import { afterEach, expect, it, vi } from "vitest";
import { newRecipe } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";
import { thumbnail, type Entry } from "../src/library.js";
import { previewFrame } from "../src/world-preview.js";
import { worldPictures } from "../src/world-pictures.js";

it("frames distant marks and buildings instead of shrinking them to the complete world",()=>{
  const r = newRecipe(18,320);
  expect(previewFrame(r)).toEqual({x:-160000,z:-160000,span:320000});
  r.studio = {
    ...studio(),
    marks:[{kind:"forest",points:[[152000,-153000,0]],radius:3000}],
    blocks:[{x:145000,z:-150000,w:6000,d:7000,y:4000,h:3000,type:"room",finish:"gray",thickness:240}],
  };
  const frame=previewFrame(r);
  expect(frame.span).toBeLessThan(20000);
  expect(frame.x).toBeLessThanOrEqual(145000);
  expect(frame.z).toBeLessThanOrEqual(-156000);
  expect(frame.x+frame.span).toBeGreaterThanOrEqual(155000);
  expect(frame.z+frame.span).toBeGreaterThanOrEqual(-143000);
  r.edits.push({op:"dig",id:1,radiusMm:3000,pointsMm:[[-158000,1000,158000]]});
  expect(previewFrame(r)).toEqual({x:-160000,z:-160000,span:320000});
});

it("keeps the portable index at 144 bytes and maps distant plants, buildings and terrain",()=>{
  const r=newRecipe(1,320);
  r.studio={...studio(), plants:[{kind:"pine",x:-120000,z:120000}],
    blocks:[{x:149000,z:-152000,w:6000,d:7000,y:4000,h:3000,type:"room",finish:"gray",thickness:240}]};
  const bytes=atob(thumbnail([[100,4,-100]],r));
  expect(bytes).toHaveLength(144);
  expect(bytes.charCodeAt(10*12+1)).toBe(252);
  expect(bytes.charCodeAt(11)).toBe(254);
  expect(bytes.charCodeAt(2*12+9)).toBe(95);
});

afterEach(()=>vi.unstubAllGlobals());

it("loads visible device copies sequentially, reuses completed pictures and releases the worker",async()=>{
  const drawImage=vi.fn();
  vi.stubGlobal("document",{baseURI:"https://example.invalid/",createElement:()=>({
    getContext:()=>({fillRect(){},drawImage})
  })});
  const workers:PreviewWorker[]=[];
  class PreviewWorker {
    constructor(){workers.push(this);}
    postMessage=vi.fn();
    terminate=vi.fn();
    onmessage?: (event:unknown)=>void;
  }
  vi.stubGlobal("Worker",PreviewWorker);
  const changed=vi.fn(), body=vi.fn(async(root:string)=>root==="remote"?null:"{}");
  const list=worldPictures(body,changed);
  const entry=(root:string)=>({root,thumb:"A".repeat(192)} as Entry);
  const a=list.image(entry("local"));
  const b=list.image(entry("remote"));
  list.image(entry("next"));
  await vi.waitFor(()=>expect(workers.length).toBe(1));
  expect(body).toHaveBeenCalledTimes(1);
  expect(workers[0].postMessage).toHaveBeenCalledTimes(1);
  const close=vi.fn();
  workers[0].onmessage!({data:{width:192,close}});
  await vi.waitFor(()=>expect(workers[0].postMessage).toHaveBeenCalledTimes(2));
  expect(close).toHaveBeenCalledOnce();
  expect(changed).toHaveBeenCalledOnce();
  expect(a.width).toBe(192);
  expect(b.width).toBe(120);
  expect(list.image(entry("local"))).toBe(a);
  expect(body).toHaveBeenCalledTimes(3);
  workers[0].onmessage!({data:null});
  await vi.waitFor(()=>expect(workers[0].terminate).toHaveBeenCalledOnce());
  expect(changed).toHaveBeenCalledOnce();
  list.forget("local");
  expect(list.image(entry("local"))).not.toBe(a);
  await vi.waitFor(()=>expect(workers.length).toBe(2));
  list.clear();
  expect(workers[1].terminate).toHaveBeenCalledOnce();
  expect(workers[1].onmessage).toBeNull();
  expect(drawImage).toHaveBeenCalledOnce();
});

it("queues only the latest landscape, drops stale images and never reads a save for a new world",async()=>{
  const drawImage=vi.fn();
  vi.stubGlobal("document",{baseURI:"https://example.invalid/",createElement:()=>({getContext:()=>({drawImage})})});
  const worker={postMessage:vi.fn(),terminate:vi.fn(),onmessage:null as null|((event:unknown)=>void)};
  vi.stubGlobal("Worker",class {constructor(){return worker;}});
  const changed=vi.fn(),read=vi.fn();
  const list=worldPictures(read,changed);
  list.landscape(1,640,"valley");
  list.landscape(2,640,"valley");
  const final=list.landscape(3,640,"islands");
  const close=vi.fn();
  worker.onmessage!({data:{width:128,close}});
  await vi.waitFor(()=>expect(worker.postMessage).toHaveBeenCalledTimes(2));
  expect(worker.postMessage).toHaveBeenLastCalledWith({landscape:[3,640,"islands"]});
  expect(changed).not.toHaveBeenCalled();
  worker.onmessage!({data:{width:128,close}});
  await vi.waitFor(()=>expect(worker.terminate).toHaveBeenCalledOnce());
  expect(read).not.toHaveBeenCalled();
  expect(close).toHaveBeenCalledTimes(2);
  expect(changed).toHaveBeenCalledOnce();
  expect(drawImage).toHaveBeenCalledOnce();
  expect(list.landscape(3,640,"islands")).toBe(final);
});
