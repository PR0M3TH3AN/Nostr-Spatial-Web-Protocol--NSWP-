import { expect, it, vi } from "vitest";
import { profileStereo } from "../../../trials/forge-gpu.mjs";

async function trial(mode: "timer"|"busy"|"disjoint"|"unsupported"|"lost"|"pending") {
  const before = vi.fn(), after = vi.fn(), freeze = vi.fn();
  const scene = { onBeforeRender:before, onAfterRender:after };
  const eyes = [0,1].map(x => ({viewport:{ x:x*100, y:0, z:100, w:80, clone(){return {...this};} }}));
  const camera = { cameras:eyes };
  const views = eyes.map(eye => eye.viewport);
  const ext = { TIME_ELAPSED_EXT:1, GPU_DISJOINT_EXT:2 };
  const other = {};
  let active:object|null = mode === "busy" ? other : null;
  const gl = {
    CURRENT_QUERY:3, QUERY_RESULT_AVAILABLE:4, QUERY_RESULT:5,
    getExtension:()=>mode === "unsupported" ? null : ext,
    getParameter:()=>mode === "disjoint",
    getQuery:()=>active,
    createQuery:vi.fn(()=>({})),
    beginQuery:vi.fn((_:number,q:object)=>{ expect(active).toBeNull(); active=q; }),
    endQuery:vi.fn(()=>{ expect(active).not.toBe(other); active=null; }),
    deleteQuery:vi.fn(),
    isContextLost:()=>mode==="lost",
    getQueryParameter:vi.fn((_:object,key:number)=>key===4?mode!=="pending":2500000),
  };
  const render = {calls:0, triangles:0};
  const draw = vi.fn(()=>{ render.calls++;render.triangles+=2; });
  const r = {xr:{enabled:true,getCamera:()=>camera},renderBufferDirect:draw,getContext:()=>gl,info:{render}};
  const objects = ["forge-heat","forge-weather","forge-particles","forge-spray","forge-water","forge-ribbons",
    "forge-terrain-batch","chunk 3","forge-oak","unrelated"].map(name=>({name,userData:name==="forge-oak"?{detail:0}:{}}));
  vi.stubGlobal("window",{__nswpTest:{console:{group:scene}},__forge:{freezeBudget:freeze}});
  try {
    const result = profileStereo();
    let quarter = 0;
    for(let i=0;scene.onBeforeRender!==before && i<60;i++){
      scene.onBeforeRender(r,scene,camera);
      if(eyes[0].viewport.z===50) {
        quarter++;
        expect(eyes[1].viewport).toMatchObject({x:100,y:0,z:50,w:40});
      }
      render.calls=render.triangles=0;
      for(const eye of eyes)for(const o of objects)r.renderBufferDirect(eye, scene, {}, {}, o);
      scene.onAfterRender(r,scene,camera);
      expect(r.renderBufferDirect).toBe(draw);
      for(let k=0;k<2;k++)expect(eyes[k].viewport).toBe(views[k]);
    }
    expect(scene.onBeforeRender).toBe(before);
    expect(scene.onAfterRender).toBe(after);
    expect(freeze.mock.calls).toEqual([[true],[false]]);
    expect(quarter).toBe(mode==="lost"?0:8);
    return { report:await result,gl };
  } finally {
    vi.unstubAllGlobals();
  }
}

it("samples both eyes and isolates fill, particles, water, foliage and terrain",async()=>{
  const {report,gl} = await trial("timer");
  expect(report.samples.map((s:{calls:number})=>s.calls)).toEqual([20,20,12,16,18,16]);
  for(const sample of report.samples)expect(sample).toMatchObject({gpuMs:2.5,gpuSamples:8});
  expect(gl.deleteQuery).toHaveBeenCalledTimes(48);
});

it.each(["busy","disjoint","unsupported"] as const)("never invents GPU time on %s timers",async mode=>{
  const {report,gl} = await trial(mode);
  for(const sample of report.samples)expect(sample).toMatchObject({gpuMs:null,gpuSamples:0});
  expect(gl.getQueryParameter).not.toHaveBeenCalled();
  expect(gl.deleteQuery).toHaveBeenCalledTimes(mode==="disjoint"?48:0);
  if (mode==="busy")expect(gl.endQuery).not.toHaveBeenCalled();
});

it("restores the budget and scene hooks on context loss",async()=>{
  await expect(trial("lost")).rejects.toThrow(/Lost WebGL/);
});

it("discards unready queries after bounded draining without blocking on a result",async()=>{
  const {report,gl} = await trial("pending");
  expect(gl.getQueryParameter.mock.calls.every(([,key])=>key===gl.QUERY_RESULT_AVAILABLE)).toBe(true);
  expect(gl.deleteQuery).toHaveBeenCalledTimes(48);
  for(const sample of report.samples)expect(sample.gpuMs).toBeNull();
});
