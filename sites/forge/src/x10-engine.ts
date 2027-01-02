import type { Ran } from "./ran.js";
import { soon } from "./headset-load.js";
import { HeadsetClock, MeasuredRun, type CostPage, type RunRoom } from "./room-costs.js";
import { copyAt, engineStep, levels, whole, type EnginePath, type EngineStep, type Focus } from "./x10-engine-body.js";

type Reading = Record<string,unknown>;

/** The legacy speed build still has its original isolated entry. The
 * explicit diagnostic is local-only, including on an engine-sent build.
 * No build tag proves that this browser actually offers the probes. */
export function engineEntry(where:Pick<Location,"pathname"|"search"|"hash">, ran:Pick<Ran,"browser"|"browserBuild"|"engineVersion">) {
  if (where.pathname!=="/x10/" || where.hash!=="#diagnostics" || ran.browser!=="bitbrowser")return;
  const asks=new URLSearchParams(where.search).getAll("diagnostic");
  if(asks.length)return asks.length===1 && asks[0]==="engine" ? "local" : undefined;
  return /-speed$/.test(ran.browserBuild??"") ? "legacy" : undefined;
}
export type EngineAPI = {
  can(name:string):unknown;
  testSofterEdges(level:typeof levels[number] | Focus | null):unknown;
  gpuTime(seconds:number, copyTrial?:boolean):Promise<unknown>;
};
export const browser = () => (globalThis as {nswp?:EngineAPI}).nswp;
export const capable = (api?: EngineAPI): api is EngineAPI => {
  try { return !!api && typeof api.gpuTime === "function" && typeof api.testSofterEdges === "function" &&
    api.can("gpuTime") === true && api.can("testSofterEdges") === true; }
  catch { return false; }
};
async function read(api: EngineAPI, seconds:number, copyTrial:boolean) {
  try {
    const r = await soon(api.gpuTime(seconds,copyTrial).catch(()=>null), seconds*1000+3500);
    return r && typeof r==="object" ? r as Reading : null;
  } catch { return null; }
}
/** Earlier BitBrowser releases already have both methods. Check the actual result before offering a row. */
export async function probeEngine(api?: EngineAPI): Promise<EnginePath | undefined> {
  if (!capable(api)) return;
  const r = await read(api,3,false);
  if (r && r.copyTrial===false && r.foveationWhy!==undefined &&
      ["pictures","targetReturns","flushBetween","depthBeforeBreak","splitPictures"].every(k=>r[k]!==undefined) &&
      (r.backendPath==="angle-gles" || r.backendPath==="angle-vulkan")) return r.backendPath;
}

/** Ignore time while the command travels with the pose. Keep the median
 * only if the clock held throughout the interior of the copy window. */
export function copyTime(r:Reading) {
  const {readings,seconds,gpuMHz}=r;
  if (!Array.isArray(readings) || readings.length!==seconds || readings.length<16 ||
      readings.length>20 || whole(gpuMHz,2000,1)===null) return null;
  const times:number[]=[];
  for(const second of readings.slice(2,-1)){
    const time=whole(second?.gpuMs,60000,1);
    if(time===null || second?.gpuMHz!==gpuMHz)return null;
    times.push(time);
  }
  times.sort((a,b)=>a-b);
  return (times[Math.floor((times.length-1)/2)]!+times[Math.floor(times.length/2)]!)/2;
}

type Step = `${number}`;
export const watchSides = "Look to the sides with your eyes only. Don't turn your head.";
export const names = ["Off","","","Strong","Stronger","Strongest","Extreme","Maximum"];
export const focusOrder = (level:Focus) => [5,level,level,5] as const;

export function measureEngine(page:CostPage, room:Pick<RunRoom<Step>,"ready"|"inPlace"|"waitingFor">, api:EngineAPI, path:EnginePath, clock:HeadsetClock,
                              progress:(i:number)=>void, receive:(i:number,s:EngineStep)=>void, quick=false, focus?:Focus) {
  if(focus && path!=="angle-gles")throw Error("Sharp-center trials require OpenGL ES.");
  const local=focus && focusOrder(focus);
  const start = path==="angle-vulkan" ? 9 : 0;
  const order = (local ?? levels).map((_,i)=>String(i) as Step).slice(start);
  const pace = { warmMs:quick?200:10_000, settleMs:quick?100:2000, countMs:0 };
  let requested=false, at=start, answer:Reading | null=null, pending:object|undefined, draining:object|undefined;
  const set = (level:typeof levels[number] | Focus | null) => {
    try { return api.testSofterEdges(level)===true; } catch { return false; }
  };
  const switches:RunRoom<Step> = {
    lend(){}, ready:()=> (!draining || pending!==draining) && room.ready(),
    inPlace:()=>room.inPlace(), get waitingFor(){return room.waitingFor;},
    away(what) {
      current=undefined; draining=pending;
      if(what==="full"){set(null);return;}
      at=Number(what);
      answer=null;
      requested=set((local ?? levels)[at]!);
      // Never measure the previous level when the browser refuses a change.
      if (!requested) {
        if (local) { run.stop("The browser refused "+names[local[at]!] + ". Use a BitBrowser build with narrower centers."); return; }
        set(null);
      }
      pace.countMs=!requested ? 0 : quick?1100 : at<9?16_500:18_500;
      progress(at);
    },
  };
  const timed:CostPage = {...page, graphics(){page.graphics();return null;},
    load(){
      if(!requested)return;
      const index=at, token=current=pending={};
      const result=read(api,index<9?17:20,copyAt(index)).finally(()=>{if(pending===token)pending=undefined;});
      return {end:async()=>{
        const r=await result;
        if (current===token) answer=r;
        const gpu=r && index>=9 ? copyTime(r) : whole(r?.gpuMs,60000,1), mhz=whole(r?.gpuMHz,2000,1);
        return {overlap:null,load:gpu===null?null:{gpuMs:[gpu,gpu],gpuMHz:mhz===null?null:[mhz,mhz],seconds:whole(r?.seconds,20,2)}};
      }};
    },
  };
  let current:object|undefined;
  // The tour's cumulative 25 s room budget is for short amenity switches.
  // Give each long gpuTime reading its own normal readiness timeout instead.
  class Visit extends MeasuredRun<Step> { protected override expired(){return false;} }
  const run:MeasuredRun<Step>=new Visit(switches,timed,order,turns=>{
    const t=turns.at(-1)!;
    if(requested && (!answer || answer.backendPath!==path)){
      run.stop("The browser could not confirm the same renderer. Try again in VR.");
      return;
    }
    const i=Number(t.name), step=engineStep(i,answer??{},t,requested,local?.[i]);
    if (local && step.drawing.foveation!==local[i]) {
      run.stop("The browser did not apply "+names[local[i]!] + ".");
      return;
    }
    receive(i,step);
  },pace,()=>["full"],true,clock);
  return run;
}

const stable = (group:readonly EngineStep[]) => {
  const first=group[0]!;
  return group.every(s=>s?.accepted && s.counted?.[3] && s.counted[4] && s.counted[5]>=2 &&
    s.picture.slice(0,5).every(v=>v!==null) &&
    s.counted[4]===first.counted?.[4] && JSON.stringify(s.picture)===JSON.stringify(first.picture));
};
const comparable=(rows:readonly EngineStep[],minimum:number) => stable(rows) &&
  rows.every(s=>s.counted![5]>=minimum && s.counted![10]===0) &&
  [7,8].every(k=>{
    const values=rows.map(s=>s.counted![k]??0);
    return even(Math.min(...values),Math.max(...values));
  });
const ms=(s:EngineStep)=>s.counted![3]!/100;
const even=(a:number,b:number)=>Math.abs(a-b)*2 < .03*(a+b);

/** Only compare the same two views in both directions. No local step is sent. */
export function focusSummary(rows:readonly EngineStep[], level:Focus) {
  const order=focusOrder(level);
  if(rows.length!==4 || !order.every((n,i)=>rows[i]?.level===n) || !stable(rows) ||
      rows.some(s=>s.counted![5]<15 || s.counted![10]!==0 || s.copyTrial))
    return ["Could not confirm both settings, clock and picture. No comparison."];
  const [a,b,c,d]=rows.map(r=>r.counted![3]!) as [number,number,number,number];
  const line=(i:number,j:number)=>{
    const u=rows[i]!.counted!, v=rows[j]!.counted!;
    const fps=100*(u[0]+v[0])/(u[1]+v[1]);
    return names[order[i]!] + " · "+fps.toFixed(1)+" fps · "+ms(rows[i]!).toFixed(2)+" / "+ms(rows[j]!).toFixed(2)+" ms";
  };
  const lines=[line(0,3),line(1,2)];
  const changed=[7,8].some(k=>{
    const counts=rows.map(r=>r.counted![k] ?? 0);
    return !even(Math.min(...counts),Math.max(...counts));
  });
  const saved=Math.min(a-b,d-c);
  lines.push(changed || !even(a,d) || !even(b,c) ? "View or timing varied too much." :
    saved>Math.abs(a-d)+Math.abs(b-c) ? "Saved at least "+(saved/100)+" ms both ways." :
    "No clear saving over Strongest.");
  return lines;
}

/** Include the middle Off. A changed view, a changed clock or a missing reading cannot become a saving. */
export function summary(rows:readonly EngineStep[]) {
  const controls = [0,4,8].map(i=>rows[i]);
  const lines:string[]=[];
  if(controls[0]){
    const off=controls as EngineStep[];
    if(!comparable(off,15) || off.some(s=>s.level!==0 || s.copyTrial) || !even(Math.min(...off.map(ms)),Math.max(...off.map(ms)))) lines.push("The Off views differed or were incomplete. Edges can't be compared.");
    else {
      const low=Math.min(...off.map(ms));
      for (const n of [3,4,5]){
        const pair=[rows[n-2]!,rows[10-n]!];
        if(pair.some(s=>!s?.accepted || s.level!==n || s.copyTrial)) lines.push(names[n]+" was not confirmed by the headset.");
        else if(!comparable([...off,...pair],15) || !even(ms(pair[0]!),ms(pair[1]!))) lines.push(names[n]+" varied too much.");
        else {
          // Use the fastest of all three Off windows, including the middle.
          // A gain must beat both the control spread and the repeat spread.
          const a=ms(pair[0]!), b=ms(pair[1]!), gain=low-Math.max(a,b);
          const spread=Math.max(...off.map(ms))-low+Math.abs(a-b);
          lines.push(names[n]+" · "+a.toFixed(2)+" / "+b.toFixed(2)+" ms · "+
            (gain>spread ? "at least "+(Math.floor(gain*100)/100).toFixed(2)+" ms faster both ways" : "no clear gain vs Off"));
        }
      }
    }
  }
  const copy=rows.slice(9,13);
  if(copy.length===4 && comparable(copy,16) && copy.every((s,i)=>s.level===0 && s.copyTrial===copyAt(i+9) && s.pictures===39 &&
      s.picture[0]===1680 && s.picture[1]===1760 && s.picture[2]===4 &&
      s.picture[3]==="base" && s.picture[4]==="inPlace")){
    const [a,b,c,d]=copy.map(ms) as [number,number,number,number];
    const gain=Math.min(a-b,d-c);
    lines.push(!even(a,d)||!even(b,c) ? "The copy readings varied too much." :
      gain>=2 && gain>Math.abs(a-d)+Math.abs(b-c) ? "Alternate copy setting · graphics time fell by at least "+(Math.floor(gain*10)/10).toFixed(1)+" ms." :
      "No clear gain with the alternate copy setting.");
  } else lines.push("The copy readings or settings could not be confirmed.");
  return lines;
}
