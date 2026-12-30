import {afterEach, expect, it, vi} from "vitest";
import * as T from "three";
import {SurfacePreparation} from "../src/surface-prepare.js";
import {FineWalls} from "../src/surface-detail.js";
import {sheetBytes} from "../src/close-tiles.js";
import {allSheets} from "../src/wall-sheets.js";
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});
// By a reviewer of the guard room's mends.
function made(lost=false){
  const log:string[]=[];const waiting:(()=>void)[]=[];let n=0,stuck=false;
  const gl={LINK_STATUS:1,ACTIVE_UNIFORMS:2,ACTIVE_ATTRIBUTES:3,isContextLost:()=>lost,getProgramParameter:(_:unknown,k:number)=>lost?null:[0,1,0,0][k],getProgramInfoLog(){}};
  const renderer={info:{render:{frame:1}},getContext:()=>gl,getRenderTarget:()=>null,
    xr:{isPresenting:true,getSession:()=>({requestAnimationFrame:(f:()=>void)=>{if(stuck)waiting.push(f);else setTimeout(f,14);}})},
    properties:{get:()=>({currentProgram:{program:{},getUniforms(){}}})},
    compileAsync(o:T.Mesh){const id=++n;log.push("compile "+id);(o.material as T.Material).addEventListener("dispose",()=>log.push("thrown away "+id));return Promise.resolve();},
    initTexture(){}};
  return {log,renderer,stop:(on=true)=>{stuck=on;if(!on)for(const f of waiting.splice(0))setTimeout(f,14);}};
}
it("keeps the finished programs until the walls have been drawn when it gives up",async()=>{
  vi.useFakeTimers();
  const jobs:any[]=[];
  vi.stubGlobal("document",{baseURI:"https://example.invalid/"});
  vi.stubGlobal("Worker",class{onmessage:any;postMessage(){jobs.push(this);}terminate(){}});
  const {log,renderer,stop}=made(),fine=new FineWalls(),scene=new T.Scene(),cam=new T.PerspectiveCamera();
  fine.automatic(()=>true);
  const ms=[1,2,3].map(()=>{const m=new T.MeshLambertMaterial();fine.register(m);return m;});
  for(const m of ms)fine.prepare.remember(m,renderer as never,scene,cam,new T.Mesh(new T.BufferGeometry(),m));
  void fine.begin().then(()=>log.push("published"));
  await vi.advanceTimersByTimeAsync(400);
  stop();
  jobs[0].onmessage({data:new Uint8Array(allSheets*sheetBytes)});
  await vi.advanceTimersByTimeAsync(11000);
  expect(log).toContain("compile 3");
  expect(log).toContain("published");
  expect(log.filter(x=>x.startsWith("thrown")).length).toBe(0);
  // The first picture after it: the walls are drawn with what was finished.
  stop(false);
  await vi.advanceTimersByTimeAsync(200);
  expect(log.indexOf("thrown away 1")).toBeGreaterThan(log.indexOf("published"));
});
it("doesn't call a chip that is away for a moment unable to draw the walls",async()=>{
  vi.useFakeTimers();
  const jobs:any[]=[];
  vi.stubGlobal("document",{baseURI:"https://example.invalid/"});
  vi.stubGlobal("Worker",class{onmessage:any;postMessage(){jobs.push(this);}terminate(){}});
  const {renderer}=made(true),fine=new FineWalls();
  fine.automatic(()=>true);
  const m=new T.MeshLambertMaterial();fine.register(m);
  fine.prepare.remember(m,renderer as never,new T.Scene(),new T.PerspectiveCamera(),new T.Mesh(new T.BufferGeometry(),m));
  void fine.begin();
  await vi.advanceTimersByTimeAsync(9000);
  expect(fine.told.why).not.toBe("refused");
});
