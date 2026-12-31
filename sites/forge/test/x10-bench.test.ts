import { expect, it } from "vitest";
import { frameProfile, profile, recordIntervals } from "../src/frame-profile.js";
import { extensions, resultLine } from "../src/x10-bench.js";
import { renderDefaults } from "../src/render-defaults.js";
import type { CostTurn } from "../src/room-costs-plan.js";

it("keeps per-frame timings out of stored or sent figures and pools samples across unequal turns",()=>{
  const a={frames:80,seconds:4,cpuMs:2,gpuMs:10} as CostTurn;
  const b={frames:20,seconds:2,cpuMs:4,gpuMs:20} as CostTurn;
  const before=JSON.stringify([a,b]);
  recordIntervals(a,Array(80).fill(50));
  recordIntervals(b,Array.from({length:20},(_,i)=>51+i));
  expect(frameProfile([a,b])).toEqual({frames:100,p95:65,p99:69,longest:70,above50:20});
  expect(resultLine("Test",[a,b])).toContain("16.7 fps · GPU 15.0 ms · CPU 3.0 ms · p95 65 / p99 69 ms");
  expect(JSON.stringify([a,b])).toEqual(before);
  expect(profile([])).toBeUndefined();
});
it("distinguishes unavailable WebGL extension data from missing extensions",()=>{
  const report=(names:string[]|null)=>extensions({getSupportedExtensions:()=>names} as WebGLRenderingContext);
  expect(report(null)).toContain("unknown");
  expect(report(["WEBGL_multi_draw","OVR_multiview2"])).toContain("multiview yes · multi-draw yes");
  expect(report(["ANGLE_instanced_arrays"])).toContain("multiview no · multi-draw no");
});
it("keeps all unverified pilots opt-in",()=>{
  expect(Object.isFrozen(renderDefaults)).toBe(true);
  expect(renderDefaults.reliefDepth).toBe(1);
  expect(Object.values(renderDefaults)).not.toContain(true);
});
