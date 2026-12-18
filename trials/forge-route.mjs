// Shared fixture viewpoints. Only the sealed trial calls test hooks.
import { appendFileSync } from "node:fs";
import route from "../sites/forge/src/benchmark-route.json" with {type:"json"};
export {route};
export async function sampleStop(h, [name,x,z,yaw], seconds, editor=false) {
  const {ev,until,frames,page}=h;
  // Measure the transition separately, including the time waiting for workers.
  await ev(([x,z,yaw,editor])=>{
    const t=window.__nswpTest;
    if (!editor) {t.teleport(x,z); t.face(yaw,0);}
    let scene=t.console.group;
    while(scene.parent) scene=scene.parent;
    const prev=scene.onAfterRender;
    const meter=window.__routeMeter={frames:[],start:performance.now(),stop:()=>{scene.onAfterRender=prev;}};
    scene.onAfterRender=function(...args){
      prev.apply(this,args);
      const [r,,c]=args;
      if(!r.xr.enabled||c!==r.xr.getCamera())return;
      const time=performance.now(), d=t.drawn();
      meter.frames.push([time,d.calls,d.triangles,d.views]);
    };
  },[x,z,yaw,editor]);
  await frames(5);
  const ready=await until(()=>ev(([x,z,editor])=>{
    const a=window.__forge.adaptive();
    return !a.busy && !a.failed && (editor||Math.hypot(a.focus.x-x,a.focus.z-z)<9);
  },[x,z,editor]),45000);
  if(!ready)throw Error("Unsettled route stop "+name+" "+JSON.stringify(await ev(()=>window.__forge.adaptive())));
  await frames(8);
  const split=await ev(()=>window.__routeMeter.frames.length);
  await page.waitForTimeout(seconds*1000);
  const result=await ev((split)=>{
    const m=window.__routeMeter;
    m.stop();
    const a=window.__forge.adaptive(),steady=m.frames.slice(split);
    const gap=(r,i)=>i?r[0]-m.frames[i-1][0]:r[0]-m.start;
    const gaps=m.frames.map(gap);
    const q=(xs,p)=>+xs.sort((a,b)=>a-b)[Math.max(0,Math.ceil(xs.length*p)-1)].toFixed(2);
    if(steady.length<3 || steady.some(r=>r[3]!==2||!r[1]||!r[2]))throw Error("Incomplete stereo sample");
    const times=gaps.slice(split);
    const work=steady.map(r=>r[4]).filter(Number.isFinite);
    if(work.length<steady.length*.95)throw Error("App work counters missing");
    return {
      workMs:q(work,.5),workP95Ms:q(work,.95),frames:steady.length,p50Ms:q(times,.5),p95Ms:q(times,.95),peakMs:q(times,1),
      slowPct:100*times.filter(g=>g>1500/72).length/times.length,
      transitionPeakMs:q(gaps.slice(0,split),1),installMs:a.lastInstallMs,
      calls:q(steady.map(r=>r[1]),.5),triangles:q(steady.map(r=>r[2]),.5),
      peakCalls:q(steady.map(r=>r[1]),1),peakTriangles:q(steady.map(r=>r[2]),1),
      reads:a.stream?.reads??0,failures:a.stream?.failures??0,
      views:steady[0][3],budget:a.budget??0,terrainBatches:{...a.terrainBatches},
      resident:a.stream?.resident??0,trackedBytes:a.bytes+(a.stream?.bytes??0)+(a.maskBytes??0)+(a.terrainBatches?.bytes??0)+(a.horizon?.bytes??0)
    };
  },split);
  if(result.failures)throw Error("Failed fetch at "+name);
  // Capture a small RGB reference AFTER measurement.
  const shot=await page.screenshot();
  if (process.env.FORGE_DRAW_LOG) {
    // Attribute the next stereo colour pass after timing and screenshot. Use actual
    // renderer counter deltas so instanced counts and reduced draw ranges are included.
    const groups = await ev(() => new Promise(resolve => {
      let scene = window.__nswpTest.console.group;
      while (scene.parent) scene = scene.parent;
      const before = scene.onBeforeRender;
      scene.onBeforeRender = function (...args) {
        before.apply(this,args);
        const [r,,camera] = args;
        if (!r.xr.enabled || camera !== r.xr.getCamera()) return;
        scene.onBeforeRender = before;
        const draw = r.renderBufferDirect, after = scene.onAfterRender;
        const groups = Object.create(null);
        r.renderBufferDirect = function (...a) {
          const [eye,, ,material,object] = a;
          const info = r.info.render, calls = info.calls, triangles = info.triangles;
          const value = draw.apply(this,a);
          if (info.calls > calls && camera.cameras.includes(eye)) {
            let label = object.name || object.parent?.name || material.type;
            if (label.startsWith("chunk ") || label === "forge-terrain-batch") label = "terrain";
            if (object.userData.detail !== undefined) label = "plants-" + object.userData.detail;
            const group = groups[label] ??= { calls:0, triangles:0 };
            group.calls += info.calls - calls;
            group.triangles += info.triangles - triangles;
          }
          return value;
        };
        scene.onAfterRender = function (...args) {
          r.renderBufferDirect = draw;
          scene.onAfterRender = after;
          after.apply(this,args);
          resolve(groups);
        };
      };
    }));
    if (!Object.keys(groups).length) throw Error("Empty stereo draw capture");
    appendFileSync(process.env.FORGE_DRAW_LOG, JSON.stringify({name,groups})+"\n", {mode:0o600});
  }
  if (process.env.FORGE_GPU_LOG) {
    const { profileStereo } = await import("./forge-gpu.mjs");
    const report = await ev(profileStereo);
    appendFileSync(process.env.FORGE_GPU_LOG, JSON.stringify({ name, ...report })+"\n", {mode:0o600});
  }
  const rgb=await ev(async data=>{
    const img=new Image();
    img.src="data:image/png;base64,"+data;
    await img.decode();
    const canvas=document.createElement("canvas");
    canvas.width=64;canvas.height=36;
    const c=canvas.getContext("2d");
    c.imageSmoothingQuality="high";
    c.drawImage(img,0,0,64,36);
    return btoa(String.fromCharCode(...c.getImageData(0,0,64,36).data.filter((_,i)=>i%4!==3)));
  },shot.toString("base64"));
  console.error(name, result.calls, "draws",result.triangles,"triangles, p95",result.p95Ms,"ms");
  return {name,...result,rgb};
}
