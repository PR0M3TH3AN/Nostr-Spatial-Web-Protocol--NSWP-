import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, readFileSync, openSync, closeSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";
import { aggregate, compare, predict } from "../comparison.mjs";
import { fieldComparison } from "../field-comparison.mjs";
import { hardwareVulkan } from "../benchmark-gpu.mjs";
import route from "../src/benchmark-route.json";

const row=(name:string)=>({name,frames:175,p50Ms:16,p95Ms:18,peakMs:23,slowPct:1,
  transitionPeakMs:50,calls:100,triangles:100000});
const base=(n:number)=>({version:1,route:"bellwater640-1",build:n.toString(16).padStart(32,"0"),seconds:3});
const desk=(n=4)=>({...base(n),device:"desktop-stereo",profile:"dev1",browser:"159.0.8154.112",backend:"vulkan",
  verifiedGpu:true,rows:[...route.map(([name])=>name),"overview"].map(name=>({...row(String(name)),
    workMs:4,workP95Ms:5,trackedBytes:5000000,failures:0,rgb:"A".repeat(9216)}))});
const headset=(n=4)=>({...base(n),device:"quest_3s",profile:"quest3s-default",hz:72,refreshSource:"session",
  rows:route.map(([name])=>row(String(name)))});
const pairs=()=>[1,2,3].map(n=>[desk(n),headset(n)] as const);

describe("sealed desktop rendering",()=>{
  const angle="ANGLE (AMD, Vulkan 1.4.318 (AMD Radeon 840M Graphics), radv)";
  const gpu={auxAttributes:{glRenderer:angle},featureStatus:{webgl:"enabled"}};
  it("requires WebGL and browser process evidence and rejects CPU rasterizers",()=>{
    expect(hardwareVulkan(angle,gpu)).toBe(true);
    for(const fallback of ["ANGLE (Vulkan SwiftShader)","Vulkan llvmpipe","Vulkan lavapipe","ANGLE OpenGL","",null]){
      expect(hardwareVulkan(fallback,gpu)).toBe(false);
      expect(hardwareVulkan(angle,{...gpu,auxAttributes:{glRenderer:fallback}})).toBe(false);
    }
    expect(hardwareVulkan(angle,{...gpu,featureStatus:{webgl:"unavailable_software"}})).toBe(false);
  });
  it("isolates regressions including GPU-bound frame gaps and late frames",()=>{
    const after=desk();
    expect(compare(desk(),after).flatMap(r=>r.warnings)).toEqual([]);
    const changes=[["p95Ms",22],["slowPct",6],["workP95Ms",7],["calls",123],["triangles",121000],
      ["transitionPeakMs",71],["trackedBytes",7000000],["rgb","/".repeat(9216)]] as const;
    for(const [i,[key,value]] of changes.entries())Object.assign(after.rows[i],{[key]:value});
    expect(compare(desk(),after).flatMap(r=>r.warnings)).toEqual(changes.map(([key])=>key==="rgb"?"check image":key));
  });
  it("fails closed for missing fields, interrupted samples and mixed browsers",()=>{
    for(const bad of [{backend:undefined},{browser:undefined},{profile:"a"}, {browser:"159.2"}, {seconds:1}, {rows:[]}]){
      expect(()=>compare(desk(),{...desk(),...bad})).toThrow();
    }
    for(const bad of [{failures:1},{frames:0},{trackedBytes:-1},{trackedBytes:undefined},{slowPct:101},{calls:1.5},
      {name:"other"},{p95Ms:14},{workP95Ms:3},{rgb:"bad"},{peakMs:Infinity}]){
      const after=desk();
      Object.assign(after.rows[0],bad);
      expect(()=>compare(desk(),after)).toThrow();
    }
  });
});

describe("repeat summaries",()=>{
  it("takes the median across repeats and retains worst stalls and an actual frame",()=>{
    const a=desk(), b=desk(), c=desk();
    Object.assign(b.rows[0],{p95Ms:19,rgb:"B".repeat(9216)});
    Object.assign(c.rows[0],{p95Ms:22,peakMs:150,transitionPeakMs:450});
    const m=aggregate([a,b,c]);
    expect(m.repeats).toBe(3);
    expect(m.rows[0]).toMatchObject({p95Ms:19,rgb:b.rows[0].rgb,peakMs:23,worstGapMs:150,worstSwapMs:450});
    expect(aggregate([a,b]).rows[0].p95Ms).toBe(18.5);
    expect(compare(m,m).flatMap(r=>r.warnings)).toEqual([]);
    expect(()=>aggregate([m,m])).toThrow();
  });
  it("accepts repeated Quest samples and rejects mixed environments",()=>{
    expect(aggregate([headset(),headset()])).toMatchObject({hz:72,refreshSource:"session",repeats:2});
    for(const other of [desk(),headset(1),{...headset(),refreshSource:"declared"},{...headset(),hz:90}]){
      expect(()=>aggregate([headset(),other])).toThrow();
    }
    expect(()=>aggregate([desk()])).toThrow();
  });
});

describe("Quest screening",()=>{
  it("requires independent same-build pairs, a separate candidate, verified GPU and 72 Hz",()=>{
    const p=pairs();
    expect(predict(p.slice(0,2),desk())[0].reason).toContain("three");
    expect(()=>predict([...p,p[0]],desk())).toThrow();
    expect(()=>predict(p,desk(1))).toThrow();
    expect(()=>predict(p,{...desk(),verifiedGpu:false})).toThrow();
    for(const bad of [{hz:null,refreshSource:"unknown"},{hz:90},{build:desk(10).build},{refreshSource:"declared"}]){
      const modified=pairs();
      Object.assign(modified[0][1],bad);
      expect(()=>predict(modified,desk())).toThrow();
    }
  });
  it("labels declared refresh, responds to CPU change and never predicts editor from gameplay",()=>{
    const p=pairs();
    for(const [,q] of p)q.refreshSource="declared";
    const c=desk();
    c.rows[0].workMs=4.8;
    c.rows[0].workP95Ms=6;
    const rows=predict(p,c);
    expect(rows[0].estimatedQuestP95Ms).toBeGreaterThan(rows[1].estimatedQuestP95Ms);
    expect(rows[1].rangeMs[0]).toBeLessThan(rows[1].estimatedQuestP95Ms);
    expect(rows[0].caveat).toContain("declared");
    expect(rows.at(-1).reason).toContain("editor");
  });
  it("withholds claims for capped, sparse, shifted or inconsistent data",()=>{
    const p=pairs(),c=desk();
    for(const [,q] of p)Object.assign(q.rows[0],{p50Ms:13.8,p95Ms:14});
    p[0][1].rows[1].calls=150;
    Object.assign(p[0][1].rows[2],{p95Ms:38,peakMs:43});
    p[0][1].rows[3].frames=9;
    c.rows[4].workP95Ms=9;
    const reasons=predict(p,c).map(r=>r.reason);
    for(const [i,msg] of ["headroom","workload","Held-out","Insufficient","range"].entries())expect(reasons[i]).toContain(msg);
  });
});

describe("offline field data",()=>{
  const report={v:2,project:"forge",test:"bellwater640",view:{mode:"player",preview:"game",scalePpm:1000000},
    location:{x:1,y:4,z:31},hardware:{cpuMs:3,gpuMs:null,heapMiB:120},device:"quest_3s",seconds:30,
    synthetic:false,nonce:"a".repeat(32),metrics:{fps:70,hz:72,peakMs:44,calls:120,triangles:231000,
      terrainPct:38,plantsPct:null},areas:{}};
  it("displays only nonidentifying observations, isolated from calibration",()=>{
    const [summary]=fieldComparison([report]);
    expect(summary).toMatchObject({test:"bellwater640",cpuMs:3,gpuMs:null,fps:70});
    expect(summary).not.toHaveProperty("location");
    expect(summary).not.toHaveProperty("nonce");
    expect(()=>predict([[desk(),report]],desk())).toThrow();
  });
  it("refuses synthetic, unexpected, malformed and incompatible reports",()=>{
    for(const bad of [{synthetic:true},{test:"custom"},{id:"a"},{test:"bellwater"},{v:1},
      {metrics:{...report.metrics,peakMs:null}},{location:{x:0,y:0,z:32769}},{hardware:{...report.hardware,gpuMs:70000}}]){
      expect(()=>fieldComparison([report,{...report,...bad}])).toThrow();
    }
  });
});

it("runs the local aggregate and gate CLI without overwriting repeats",()=>{
  const dir=mkdtempSync(join(tmpdir(),"forge-compare-"));
  const cli=fileURLToPath(new URL("../compare.mjs",import.meta.url));
  const log=join(dir,"stdout.txt");
  const run=(...args:string[])=>{
    const fd=openSync(log,"w");
    try {
      const r=spawnSync(process.execPath,[cli,...args],{stdio:["ignore",fd,fd]});
      if(r.error) throw r.error;
      return {status:r.status,stdout:readFileSync(log,"utf8")};
    }finally{closeSync(fd);}
  };
  try{
    const [a,b,out,slower]=["a","b","out","slower"].map(f=>join(dir,f+".json"));
    const r=desk();
    writeFileSync(a,JSON.stringify(r));
    writeFileSync(b,JSON.stringify(r));
    r.rows[0].p95Ms=22;
    writeFileSync(slower,JSON.stringify(r));
    expect((run("aggregate",out,a,b)).status).toBe(0);
    expect((run("aggregate",out,a,b)).status).not.toBe(0);
    expect((run("compare",out,a,"--gate")).status).toBe(0);
    expect((run("compare",out,slower)).status).toBe(0);
    const gate=run("compare",out,slower,"--gate");
    expect(gate.status).toBe(1);
    expect(gate.stdout).toContain("p95Ms");
  }finally{rmSync(dir,{recursive:true});}
});
