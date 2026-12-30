import { soon } from "./headset-load.js";
import { HeadsetClock, MeasuredRun, type CostPage, type RunRoom } from "./room-costs.js";
import { copyAt, engineStep, levels, whole, type EnginePath, type EngineStep } from "./x10-engine-body.js";

type Reading = Record<string,unknown>;
export type EngineAPI = {
  can(name:string):unknown;
  testSofterEdges(level:typeof levels[number] | null):unknown;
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
export const names = ["Off","","","Strong","Stronger","Strongest"];
export function measureEngine(page:CostPage, room:Pick<RunRoom<Step>,"ready"|"inPlace"|"waitingFor">, api:EngineAPI, path:EnginePath, clock:HeadsetClock,
                              progress:(i:number)=>void, receive:(i:number,s:EngineStep)=>void, quick=false) {
  const start = path==="angle-vulkan" ? 9 : 0;
  const order = levels.map((_,i)=>String(i) as Step).slice(start);
  const pace = { warmMs:quick?200:10_000, settleMs:quick?100:2000, countMs:0 };
  let requested=false, at=start, answer:Reading | null=null, pending:object|undefined, draining:object|undefined;
  const set = (level:typeof levels[number] | null) => {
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
      requested=set(levels[at]!);
      // Never measure the previous level when the browser refuses a change.
      if (!requested) set(null);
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
    receive(Number(t.name),engineStep(Number(t.name),answer??{},t,requested));
  },pace,()=>["full"],true,clock);
  return run;
}

/** Include the middle Off. A changed view, a changed clock or a missing reading cannot become a saving. */
export function summary(rows:readonly EngineStep[]) {
  const controls = [0,4,8].map(i=>rows[i]);
  const stable = (group:readonly EngineStep[]) => {
    const first=group[0]!;
    return group.every(s=>s?.accepted && s.counted?.[3] && s.counted[4] && s.counted[5]>=2 &&
      s.picture.slice(0,5).every(v=>v!==null) &&
      s.counted[4]===first.counted?.[4] && JSON.stringify(s.picture)===JSON.stringify(first.picture));
  };
  const ms=(s:EngineStep)=>s.counted![3]!/100;
  const even=(a:number,b:number)=>Math.abs(a-b)*2 < .03*(a+b);
  const lines:string[]=[];
  if(controls[0]){
    const off=controls as EngineStep[];
    if(!stable(off) || ![3,7,8].every(k=>{
      const ns=off.map(t=>t.counted![k]);
      return ns.every((n): n is number=>n!==null && n!==undefined) && even(Math.min(...ns),Math.max(...ns));
    })) lines.push("The Off views differed or were incomplete. Edges can't be compared.");
    else {
      const low=Math.min(...off.map(ms));
      for (const n of [3,4,5]){
        const pair=[rows[n-2]!,rows[10-n]!];
        if(pair.some(s=>!s.accepted)) lines.push(names[n]+" was not confirmed by the headset.");
        else if(!stable([...off,...pair]) || !even(ms(pair[0]!),ms(pair[1]!))) lines.push(names[n]+" varied too much.");
        else lines.push(names[n]+" · "+((ms(pair[0]!)+ms(pair[1]!))/2).toFixed(1)+" ms graphics · Off "+low.toFixed(1)+" ms or more.");
      }
    }
  }
  const copy=rows.slice(9,13);
  if(copy.length===4 && stable(copy) && copy.every(s=>s.counted![5]>=16 &&
      s.picture[0]===1680 && s.picture[1]===1760 && s.picture[2]===4 &&
      s.picture[3]==="base" && s.picture[4]==="inPlace")){
    const [a,b,c,d]=copy.map(ms) as [number,number,number,number];
    const gain=Math.min(a-b,d-c);
    lines.push(!even(a,d)||!even(b,c) ? "The copy readings varied too much." :
      gain>=2 && gain>Math.abs(a-d)+Math.abs(b-c) ? "Graphics time fell by at least "+(Math.floor(gain*10)/10).toFixed(1)+" ms." :
      "No clear change in copy time.");
  } else lines.push("The copy readings or settings could not be confirmed.");
  return lines;
}
