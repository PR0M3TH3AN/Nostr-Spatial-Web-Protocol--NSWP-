import { pageAddress } from "./address.js";
import { scenes, singleTests, type Measurement } from "./speed-drivers.js";
import { weatherStop } from "./weather-stop.js";
import { skySpeed } from "./sky-speed.js";
import { fernRoot, fernRun } from "./fern.js";
import { prepareRoots } from "./prepared-roots.js";
import type { Plant } from "./voxel/studio.js";
import type { Forge } from "./forge.js";
import type { WorldKit } from "../../shared/world.js";
import { runningBuild } from "nswp-sdk/three";
import {
  pacedLine, perfLog, readoutRow, refreshCounts, saveJSON, sceneLine, sessionOf, short, timingLine, validHz, verdictLine, type Readout, type ReadoutRow,
} from "./test-readout.js";
import { goesWhere } from "./share-tests.js";
import { settingsTaken, testSettings } from "./test-settings.js";
import { chipLine, DrawnRun, drawnLine, knownRate, SpeedShare, visitLine, watchVR, type Measured } from "./speed-report.js";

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

const most = 16384;
export const warmupS = 3, measuredS = 30;
// Keep one bounded buffer only while the user is testing:
// fixed columns allocated once, so recording a frame allocates nothing. The
// first 3 s settle (menu closing, first uploads) and are not counted.
export class SceneRun {
  private first?: number;
  private start?: number;
  private last = 0;
  private n = 0;
  get measuring() { return this.start !== undefined; }
  /** The measured intervals so far. */
  get gaps() { return this.columns[0].subarray(0, this.n); }
  private readonly columns = [0, 1, 2, 3].map(() => new Float64Array(most));
  /** Each main render, by when its frame began; returns the row once 30 s have been measured. */
  frame(now:number, calls:number, triangles:number, work = NaN, gpuMs: () => number | null = () => null, settling = false): ReadoutRow | undefined {
    if (this.first === undefined) this.first = now;
    if (this.start === undefined) {
      // Measure only once the terrain full detail asked for is in, however long that takes a slow connection (to 30 s).
      const waited = now - this.first;
      if (waited < warmupS * 1000 || (settling && waited < 30000)) return;
      if (settling) throw Error("Terrain detail is still loading. Try again in a moment.");
      this.start = this.last = now;
      gpuMs();
      return;
    }
    const gap = now - this.last;
    this.last = now;
    if (gap <= 0 || this.n >= most) throw Error("Invalid timing");
    const [gaps, draws, tris, works] = this.columns, i = this.n++;
    gaps[i] = gap;
    draws[i] = calls;
    tris[i] = triangles;
    works[i] = work;
    if (now - this.start < measuredS * 1000) return;
    // Include all intervals. A local walk has no automatic jump phase.
    const n = this.n, cut = (c: Float64Array) => c.subarray(0, n);
    return readoutRow("map", cut(gaps), cut(draws), cut(tris), cut(works), gpuMs());
  }
}

// Stock Fern Falls has no built-in grass. Match the sealed picture trial
// without rebuilding its trees, changing a recipe, or adding collision.
function fernGrass(b:Forge["blockout"]) {
  const paint=b.state.paint, soil=b.soil;
  if(!paint || !soil)return;
  const patches:Plant[]=[];
  for(let j=0;j<18;j++)for(let i=0;i<32;i++){
    const x=(i-16)*540+(j%2)*170,z=6100-j*505;
    if(soil(x,z)>b.water.surfaceLevel(x,z))patches.push({kind:"grass",x,z});
  }
  return {roots:prepareRoots(patches,soil,(...a)=>b.clear(...a),paint),paint};
}

export function sceneBenchmark(kit:WorldKit, f:Forge, visiting:boolean) {
  const c=kit.controls, sky=skySpeed(kit,f), scenery=f.far && skySpeed(kit,f,true);
  const share=new SpeedShare(kit,f), off=()=>!!f.sceneFrame;
  watchVR(kit.editorXR?.());
  let status="", verdict="", identity="", drawing="", chip="", paced="", visit="", local="", result:Readout|undefined, load:Measured["load"]=null;
  let lastRecipe:WeakRef<ReturnType<Forge['recipe']>>|undefined;
  let stop:(()=>void)|undefined;
  let complete: ((result?: Measurement) => void) | undefined;
  const fern=()=>f.performanceSample?.test==="fern-falls" && f.root===fernRoot;
  const toggle=(tier?:boolean,grass=false)=>{
    if (sky.active || scenery?.active) return;
    if (f.sceneFrame) { stop?.(); return; }
    if (!f.ready || f.benchmarkFrame || !f.group.visible || (complete ? f.unseen : document.hidden)) {
      c.say("Finish loading or stop the other test first.");
      return;
    }
    let run=new SceneRun(), first:{row:ReadoutRow;run:SceneRun}|undefined;
    const recipe=f.recipe(), xrManager=kit.editorXR?.(), session=xrManager?.getSession();
    const xr=f.inXR, play=f.playing, preview=f.previewMode.mode, lighting=f.previewMode.lighting;
    const compare=fern();
    if (tier!==undefined && !compare) return;
    if (compare && (!play || lighting && lighting!=="off")) {
      c.say("Open Fern Falls in My Worlds to start at the waterfall in Play.");
      return;
    }
    const plants=f.blockout.planting;
    if(grass && (f.coverPreview.size || f.coverPreview.busy || f.coverPreview.painting)){
      c.say("Clear the temporary cover before testing grass.");
      return;
    }
    // The test's own settings and full detail for the whole run, so every run of a map measures the same thing on the headset and the laptop.
    const middle=tier??true, settings=testSettings(kit,f,{middle,walks:xr && play});
    let trial:ReturnType<typeof plants.measureGrass>|undefined;
    try{ if(grass)trial=plants.measureGrass(compare && !plants.hasGrass ? fernGrass(f.blockout) : undefined); }catch(e){ void settings.release(); throw e; }
    if(grass && !trial){
      void settings.release();
      c.say("Choose a map with grass or open Fern Falls.");
      return;
    }
    const mode=[xr?"VR":"Desktop",play?"Play":preview,
      lighting==="off" || play ? "" : lighting,compare?(middle?"mid-range on":"mid-range off"):""].filter(Boolean).join(" · ");
    lastRecipe=new WeakRef(recipe);
    const rate=()=>xr?validHz(session?.frameRate):null, source=f.performanceSample, sample=source?.test;
    const drawn=new DrawnRun(xr?xrManager:undefined,f.tileSmoothing);
    // Only a visitor's own view of a map compares: in Play, lit as the game is.
    const plain=!trial && xr && play && (!lighting || lighting==="off");
    let over=false;
    const identity0={
      kind:"forge-readout" as const,version:1 as const,test:"map" as const,
      // Set only by a verified arrival or a built-in sample, and cleared by any edit.
      mapName:trial ? null : compare ? fernRun(middle) : sample && /^[a-z0-9-]{1,48}$/.test(sample) ? sample : null,
      build:short(runningBuild()),map:short(f.root),session:sessionOf(xr),
      level:settings.level,reach:settings.reach,warmupS,seconds:measuredS,
    };
    const log=perfLog(identity0.session);
    let measuring=false, asking=!!session, hz:number|null=null;
    // The 3 s of settling hold until the headset has answered.
    void settings.rate().finally(()=>{asking=false;});
    const cancel=()=>finish("Run interrupted");
    const hidden=()=>{ if (!complete || f.unseen) cancel(); };
    function finish(message:string, done?:Readout, more?:Measured) {
      if (over) return;
      over=true;
      void drawn.end();
      f.sceneFrame=undefined;
      f.testClock.gpu.stop();
      trial?.release();
      const narrowed=settings.narrows();
      void settings.release();
      stop=undefined;
      document.removeEventListener("visibilitychange",hidden);
      session?.removeEventListener("end",cancel);
      session?.removeEventListener("visibilitychange",cancel);
      // Three wrist lines: the answer, what ran and how fast, then the counts and where it
      // ran, so one screenshot holds everything a laptop run is set against.
      result=done;
      load=more?.load??null;
      status=done?message+" · "+timingLine(done.rows[0]):message;
      verdict=done?verdictLine(done):"";
      identity=done?sceneLine(done):"";
      if(done && trial){
        const [on,bare]=done.rows;
        verdict="Grass on · "+timingLine(on);
        status="Grass off · "+timingLine(bare);
        identity=on.calls+" / "+bare.calls+" draws · "+on.triangles+" / "+bare.triangles+" triangles · "+mode;
      }
      drawing=done&&more?drawnLine(more):"";
      chip=done&&more?chipLine(done.rows,more):"";
      paced=done?pacedLine(done.rows):"";
      visit=done&&more&&xr?visitLine(more):"";
      share.clear();
      if(done&&more&&plain&&settingsTaken.send) share.offer(done,more,source,verdict);
      local=!done?"":trial?"This comparison stays on this device.":!xr?"Only a test in VR can be sent. This one stays on this device."
        :!source?"Only Forge's own public maps can be sent. This one stays on this device."
        :!plain?"To share a result, test in Play with the game's light."
        :settingsTaken.send?"":"This test's results aren't sent at the moment. You can save this one as a file.";
      if(done && narrowed)local=["Your view narrows while you walk. The test left that on.",local].filter(Boolean).join(" ");
      c.add();
      if (complete) {
        const send = complete;
        complete = undefined;
        void share.receipt().then(result => send(done ? { answer: trial ? verdict + " · " + status : status, result } : undefined), () => send());
      } else c.say(verdict || status);
    }
    document.addEventListener("visibilitychange",hidden);
    session?.addEventListener("end",cancel);
    session?.addEventListener("visibilitychange",cancel);
    stop=()=>finish("Run discarded");
    status=verdict=identity=drawing=chip=paced=visit=local="";
    result=undefined;
    share.clear();
    f.testClock.gpu.stop();
    const gpu=()=>f.testClock.gpu.take();
    const frame:NonNullable<Forge["sceneFrame"]>=(now,calls,triangles,work)=>{
      if ((compare && (!fern() || source!==f.performanceSample)) || f.transitioning || !f.group.visible || f.recipe()!==recipe || f.benchmarkFrame ||
          xr!==f.inXR || play!==f.playing || preview!==f.previewMode.mode || lighting!==f.previewMode.lighting ||
          !settings.same() ||
          ((measuring || first) && rate()!==hz) ||
          (trial && (!plants.grassCover || f.coverPreview.size || f.coverPreview.painting))) return cancel();
      try {
        const growing=compare && plants.generated.ready.size<8 || !!trial && plants.grass.pending;
        const row=run.frame(now,calls,triangles,work,gpu,f.settling || asking || growing);
        if (!measuring && run.measuring) {
          measuring=true;
          f.testClock.takeMirrored();
          hz=rate();
          log.start("map");
          drawn.start(measuredS);
        }
        if (!row) return;
        const mirrored=f.testClock.takeMirrored() ?? undefined;
        log.end("map");
        // Views actually rendered on the last frame (the kit's XR camera holds one per view).
        const eyes=xr?xrManager?.getCamera?.()?.cameras?.length||2:1;
        // Still running, but nothing more is counted while the browser is asked what the graphics chip did.
        f.sceneFrame=()=>{};
        if(trial && !first){
          first={row:{...row,name:"Grass on"},run};
          drawn.read().then(()=>{
            if(over)return;
            trial.off();
            run=new SceneRun();
            measuring=false;
            f.sceneFrame=frame;
          }).catch(cancel);
          return;
        }
        drawn.read().then(()=>drawn.end()).then(()=>{
          if (over) return;
          const gaps=first?[first.run.gaps,run.gaps]:[run.gaps];
          const { rows, more }=drawn.finish(first?[first.row,{...row,name:"Grass off"}]:[row]);
          const known=knownRate(hz,gaps,identity0.session);
          rows.forEach((r,i)=>{r.refreshes=refreshCounts(gaps[i],known.hz);});
          const readout:Readout={...identity0,settings:settings.word,water:settings.water,mirrored,...known,eyes,rows};
          log.result(readout);
          finish(mode,readout,more);
        }).catch(cancel);
      } catch (error) { finish(compare && plants.generated.ready.size<8 ? "Plants still loading. Try again." : f.settling && error instanceof Error ? error.message : "Run interrupted"); }
    };
    f.sceneFrame=frame;
    c.add();
    kit.closeEditor?.();
    if (!complete) c.say(trial?"Hold the same view. Grass on, then bare ground. Each takes 3 s to settle and 30 s to measure.":"BitPulse · Walk or look around: 3 s to settle, then 30 s measured.");
  };
  if (f.speedCommand && !visiting) {
    singleTests.set(f,()=>sky.active ? sky.cancel : scenery?.active ? scenery.cancel : complete ? undefined : stop);
    scenes.set(f,(signal,key) => new Promise(resolve => {
      if (signal.aborted || f.sceneFrame || complete) return resolve(undefined);
      const cancel = () => stop?.();
      complete = value => { signal.removeEventListener("abort",cancel); resolve(value); };
      signal.addEventListener("abort",cancel,{once:true});
      toggle(key === "detail" ? false : undefined, key === "grass");
      if (!f.sceneFrame) { complete?.(); complete = undefined; }
    }));
  }
  const rows=(section:string,id:string,hidden:()=>boolean)=>{
    const shown=()=>!hidden() && lastRecipe?.deref()===f.recipe();
    c.add({
      id,section,hidden:()=>hidden() || sky.active || !!scenery?.active,
      label:()=>f.sceneFrame?"Stop speed test":fern()?"Fern Falls · Mid-range LOD on · 30 s":"Speed test · this map · 30 s",
      act:()=>toggle(),
    },...sky.rows(section,id,hidden),...(scenery?.rows(section,id,hidden) ?? []),{
      id:id+"-off",section,hidden:()=>hidden() || off() || !fern(),
      label:"Fern Falls · Mid-range LOD off · 30 s",act:()=>toggle(false),
    },{
      id:id+"-grass",section,hidden:()=>hidden() || off() || (!fern() && !f.blockout.planting.hasGrass),
      label:"Grass on, grass off",act:()=>toggle(undefined,true),
    },{
      id:id+"-goes",section,kind:"line",hidden:()=>hidden() || off() || !settingsTaken.send || !f.performanceSample || !f.inXR,label:()=>goesWhere,act(){},
    },{
      id:id+"-verdict",section,kind:"line",hidden:()=>!shown() || !verdict,label:()=>verdict,act(){},
    },{
      id:id+"-result",section,kind:"line",hidden:()=>!shown() || !status,label:()=>status,act(){},
    },{
      id:id+"-identity",section,kind:"line",hidden:()=>!shown() || !identity,label:()=>identity,act(){},
    },{
      id:id+"-chip",section,kind:"line",hidden:()=>!shown() || !chip,label:()=>chip,act(){},
    },{
      id:id+"-paced",section,kind:"line",hidden:()=>!shown() || !paced,label:()=>paced,act(){},
    },{
      id:id+"-visit",section,kind:"line",hidden:()=>!shown() || !visit,label:()=>visit,act(){},
    },{
      id:id+"-drawn",section,kind:"line",hidden:()=>!shown() || !drawing,label:()=>drawing,act(){},
    },{
      id:id+"-local",section,kind:"line",hidden:()=>!shown() || !local,label:()=>local,act(){},
    },...share.rows(section,id,()=>!shown() || !result || off()),...share.details(section,id,()=>!shown() || !result || off()),{
      id:id+"-save",section,hidden:()=>!shown() || !result || !!f.sceneFrame,label:"Save as a file",
      act(){ if (result) saveJSON(load?{...result,load}:result,"forge-map-test.json"); },
    });
  };
  const section = visiting ? "travel" : "world-settings";
  if (!f.speedCommand || visiting) rows(section,"fg-access-test-map",()=>false);
  // Play-only examples live on /. Leave the visibility of published game levels to their authors.
  if (!visiting || pageAddress()?.pathname === "/") c.add(...weatherStop(kit, f, section));
  if(!visiting && !f.speedCommand) rows("my-worlds","fg-fern-test",()=>!fern());
  return rows;
}
