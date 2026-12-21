import { expect, it, vi, afterEach } from "vitest";
import { sceneBenchmark, SceneRun } from "../src/scene-benchmark.js";
import { featureSize, landscapeTexture } from "../src/voxel/forms.js";

afterEach(()=>vi.unstubAllGlobals());

it("uses all 30 seconds of rendered frames including hitches and actual draw counts",()=>{
  const run=new SceneRun();
  for (let i=0;i<=2990;i++) expect(run.frame(i*10,105,171548)).toBeUndefined();
  expect(run.frame(30000,300,481660)).toMatchObject({fps:99.7,frames:2991,p95Ms:10,peakMs:100,calls:105,triangles:171548});
});
it("stops on a map change or an interruption without a network submission",()=>{
  vi.stubGlobal("document",new EventTarget());
  const send=vi.fn();
  vi.stubGlobal("fetch",send);
  const c={say:vi.fn(),add:vi.fn()};
  let r={};
  const f={ready:true,recipe:()=>r,group:{visible:true},blockout:{planting:{}},previewMode:{mode:"game"},sceneFrame:undefined as undefined|((ms:number)=>void)};
  sceneBenchmark({controls:c} as never,f as never,false);
  const start=c.add.mock.calls[0][0].act;
  start();
  r={};
  f.sceneFrame?.(500);
  expect(f.sceneFrame).toBeUndefined();
  start();
  document.dispatchEvent(new Event("visibilitychange"));
  expect(f.sceneFrame).toBeUndefined();
  start();
  start();
  expect(f.sceneFrame).toBeUndefined();
  expect(send).not.toHaveBeenCalled();
});
it("keeps the effective relief within half a wavelength on large new lifts",()=>{
  const t=landscapeTexture(34510,2000,42,1000);
  expect(t.noise*34510/100).toBeLessThanOrEqual(featureSize(t.scale,1000)/2);
  expect(t.noise).toBeGreaterThan(0);
  expect(landscapeTexture(610,2000,42,1000)).toEqual({noise:42,scale:2000});
  expect(landscapeTexture(2000,500,80)).toEqual({noise:80,scale:500});
});
