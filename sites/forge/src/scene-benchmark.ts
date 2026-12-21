import type { Forge } from "./forge.js";
import type { WorldKit } from "../../shared/world.js";

function q(xs: number[], p: number) {
  return +xs.sort((a, b) => a - b)[Math.ceil(p * xs.length) - 1].toFixed(2);
}
export function sampleView(name: string, frames: number[][], split: number) {
  if (!Number.isInteger(split) || split < 1) throw Error("Incomplete view");
  return {
    name,
    transitionPeakMs: q(frames.slice(0, split).map(f=>f[0]), 1),
    ...frameStats(frames.slice(split)),
  };
}
function frameStats(steady: number[][]) {
  if (steady.length < 3 || steady.some((f) => !f[1] || !f[2])) throw Error("Incomplete view");
  const gaps = steady.map((f) => f[0]);
  return {
    frames: gaps.length,
    p50Ms: q(gaps, 0.5),
    p95Ms: q(gaps, 0.95),
    peakMs: q(gaps, 1),
    calls: q(
      steady.map((f) => f[1]),
      0.5,
    ),
    triangles: q(
      steady.map((f) => f[2]),
      0.5,
    ),
    slowPct: (100 * gaps.filter((g) => g > 1500 / 72).length) / gaps.length,
  };
}

// The local run shares BitPulse's frame statistics but never produces a
// collector payload. Keep one bounded buffer only while the user is testing.
export class SceneRun {
  private first?: number;
  private last = 0;
  private frames: number[][] = [];
  frame(now:number, calls:number, triangles:number) {
    if (this.first === undefined) {
      this.first = this.last = now;
      return;
    }
    const gap = now - this.last;
    this.last = now;
    if (gap <= 0 || this.frames.length >= 16384) throw Error("Invalid timing");
    this.frames.push([gap, calls, triangles]);
    if (now - this.first < 30000) return;
    // Include all intervals. A local walk has no automatic jump phase.
    const row = frameStats(this.frames);
    return {...row, fps: +(1000 * row.frames / (now - this.first)).toFixed(1)};
  }
}

export function sceneBenchmark(kit:WorldKit, f:Forge, visiting:boolean) {
  const c=kit.controls;
  let status="";
  let lastRecipe:WeakRef<ReturnType<Forge['recipe']>>|undefined;
  let stop:()=>void;
  const toggle=()=>{
    if (f.sceneFrame) { stop(); return; }
    if (!f.ready || f.benchmarkFrame || !f.group.visible || document.hidden) {
      c.say("Finish loading or stop the other test first.");
      return;
    }
    const run=new SceneRun(), recipe=f.recipe(), session=kit.editorXR?.()?.getSession();
    const xr=f.inXR, play=f.playing, preview=f.previewMode.mode, lighting=f.previewMode.lighting;
    const baked=f.bakedGround, simple=f.blockout.planting.lowPoly;
    const mode=[xr?"VR":"Desktop",play?"Play":preview,
      lighting==="off" || play ? "" : lighting,baked?"baked":"live",simple?"simple trees":"detailed trees"].filter(Boolean).join(" · ");
    lastRecipe=new WeakRef(recipe);
    const cancel=()=>finish("Run interrupted");
    function finish(message:string) {
      f.sceneFrame=undefined;
      stop=()=>{};
      document.removeEventListener("visibilitychange",cancel);
      session?.removeEventListener("end",cancel);
      session?.removeEventListener("visibilitychange",cancel);
      status=message;
      c.add();
      c.say(status);
    }
    document.addEventListener("visibilitychange",cancel);
    session?.addEventListener("end",cancel);
    session?.addEventListener("visibilitychange",cancel);
    stop=()=>finish("Run discarded");
    status="";
    f.sceneFrame=(now,calls,triangles)=>{
      if (f.transitioning || !f.group.visible || f.recipe()!==recipe || f.benchmarkFrame ||
          xr!==f.inXR || play!==f.playing || preview!==f.previewMode.mode || lighting!==f.previewMode.lighting ||
          baked!==f.bakedGround || simple!==f.blockout.planting.lowPoly) return cancel();
      try {
        const r=run.frame(now,calls,triangles);
        if (r) finish(mode+" · "+r.fps+" FPS · p95 "+r.p95Ms+" ms · peak "+r.peakMs+" ms · "+r.calls+" draws · "+r.triangles+" triangles");
      } catch { cancel(); }
    };
    c.add();
    kit.closeEditor?.();
    c.say("BitPulse · Walk or look around for 30 seconds. Results stay on this device.");
  };
  const rows=(section:string,id:string,hidden:()=>boolean)=>c.add({
    id,section,hidden,
    label:()=>f.sceneFrame?"Stop and discard test":"BitPulse · Test this map locally · 30 s",
    act:toggle,
  },{
    id:id+"-result",section,kind:"line",hidden:()=>hidden() || !status || lastRecipe?.deref()!==f.recipe(),label:()=>status,act(){},
  });
  rows(visiting?"travel":"world-settings","fg-access-test-map",()=>false);
  return rows;
}
