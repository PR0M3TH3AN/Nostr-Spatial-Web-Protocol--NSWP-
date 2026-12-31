// Standalone X10 diagnostics. No new BitPulse labels or stored settings.
// Use the same per-eye resolution, lighting and clocks as the nine-stop tour.
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { frameProfile } from "./frame-profile.js";
import { HeadsetClock, MeasuredRun, pace, type CostPage, type Pace, type RunRoom } from "./room-costs.js";
import type { CostTurn } from "./room-costs-plan.js";
import type { GuardCosts } from "./room-costs-switches.js";
import { CostSwitches } from "./cost-switches.js";
import { x10 } from "./x10-spots.js";
import { visit } from "./x10-visit.js";
import { mirrorPilot } from "./mirror-depth.js";

const trials = {
  ground: ["reference","flat","absent","absent","flat","reference"],
  engine: ["reference","layers","crowns","crowns","layers","reference"],
  turn: ["reference","suffix","slots","slots","suffix","reference"],
  sustain: Array.from({length:48},(_,i)=>i<16?"start":i<32?"middle":"end"),
} as const;
type Trial = keyof typeof trials;
const names:Record<string,string> = {
  reference:"Normal",flat:"Flat ground color",absent:"No ground",layers:"Direct layers",crowns:"Opaque trees",
  slots:"Plant uploads",suffix:"Terrain uploads",start:"First third",middle:"Middle",end:"Final third",
};

export function resultLine(label:string, turns:readonly CostTurn<string>[]) {
  const fps=turns.reduce((n,t)=>n+t.frames,0)/turns.reduce((n,t)=>n+t.seconds,0);
  const avg=(k:"gpuMs"|"cpuMs")=>turns.every(t=>t[k]!==null)?(turns.reduce((n,t)=>n+t[k]!,0)/turns.length).toFixed(1):"–";
  const tail=frameProfile(turns);
  return label+" · "+fps.toFixed(1)+" fps · GPU "+avg("gpuMs")+" ms · CPU "+avg("cpuMs")+" ms"+
    (tail?" · p95 "+tail.p95.toFixed(0)+" / p99 "+tail.p99.toFixed(0)+" ms · "+tail.above50+"/"+tail.frames+" over 50 ms":"");
}

// Report WebGL capabilities as advertised only. Native visibility masks, actual
// compositor presentations and input age are not exposed by this route.
export function extensions(gl:WebGLRenderingContext) {
  const list=gl.getSupportedExtensions();
  const has=(pattern:RegExp)=>list?list.some(n=>pattern.test(n))?"yes":"no":"unknown";
  return "WebGL reports multiview "+has(/^(OVR|OCULUS)_multiview/)+" · multi-draw "+has(/^WEBGL_multi_draw$/);
}

export class X10Bench {
  running=false;
  runActive=false;
  lines:string[]=[];
  turns:CostTurn<string>[]=[];
  private cancel?:()=>void;
  private progress="";
  private reverse=false;
  constructor(private kit:WorldKit,private f:Forge,private room:GuardCosts,private page:CostPage,
    private busy:()=>boolean,private timing:()=>Pace=()=>pace){}
  private async start(test:Trial) {
    const {kit,f,room,page}=this,c=kit.controls;
    if(this.running||this.busy()||!kit.drawnWith?.camera.parent)return;
    const ground=f.blockout.terrainMaterial(false);
    const material=ground as {landFast?:(on:boolean)=>void;landFastEnabled?:boolean};
    const packets=f["terrainBatches"], plants=f.blockout.planting;
    const original={layers:!!material.landFastEnabled,opaque:plants.opaqueCrowns,suffix:packets.suffix,slots:plants.instanceRanges};
    const spot=x10.find(s=>s.id==="mountain")!;
    const order:string[]=[...trials[test]];
    // Alternate which path starts and ends a matched comparison.
    if(this.reverse && test!=="sustain")order.push(...order.splice(0,order.length/2));
    const live=page.inXR();
    let trip:ReturnType<typeof visit>|undefined, switches:CostSwitches|undefined;
    let run:MeasuredRun<string>|undefined, timer:ReturnType<typeof setInterval>|undefined;
    let cancelled=false, mode="full", eligible=0, layers=false;
    const priorDraw=plants.crowns.onDraw;
    const stop=()=>{cancelled=true;run?.stop();trip?.restore();trip=undefined;};
    const reset=()=>{
      if(test==="engine"){material.landFast?.(original.layers);plants.opaqueCrowns=original.opaque;}
      if(test==="turn"){packets.suffix=original.suffix;plants.instanceRanges=original.slots;}
    };
    this.cancel=stop;
    this.running=true;
    this.lines=[];this.turns=[];
    this.progress="Going to the mountain";
    addEventListener("pagehide",stop);
    try {
      trip=visit(kit,f);
      room.lend(true);page.hold(true);room.spot=spot;
      c.add();
      const clock=live?new HeadsetClock(page,paused=>c.say(paused?"Paused · put the headset on":"Resuming test")):undefined;
      await trip.move(spot,clock);
      if(cancelled)return;
      if(test==="ground")switches=new CostSwitches(m=>f.programOf(m),kit.scene,()=>f.blockout.seaM??-1000);
      const traffic=()=>({request:0,baseline:0,changes:0,motion:0});
      const normal=traffic(), suffix=traffic();
      if(test==="engine")plants.crowns.onDraw=()=>{if(run?.countingFrames)eligible++;};
      const orientation=kit.drawnWith.camera.quaternion.clone();

      const observed:CostPage={...page,listen:fn=>page.listen(fn && ((now,d,t,w)=>{
        if(test==="turn"){
          const q=kit.drawnWith!.camera.quaternion;
          if(run?.countingFrames && mode!=="slots"){
            const u=packets.uploads, metric=packets.suffix?suffix:normal;
            metric.request+=u.rangeBytes;metric.baseline+=u.prefixBytes;metric.changes+=u.changes;
            metric.motion+=orientation.angleTo(q);
          }
          orientation.copy(q);
        }
        fn(now,d,t,w);
      }))};
      const subject:RunRoom<string>={
        lend:()=>{},ready:()=>room.ready(),inPlace:()=>{
          if(!room.inPlace())return false;
          if(mode==="flat")return !!f.programOf(ground)?.includes("|cost:ground");
          if(test==="engine" && material.landFastEnabled && f.programOf(ground)?.includes("-layers-"))layers=true;
          return true;
        },
        away:part=>{
          mode=part;
          switches?.set(part==="flat"?"ground":"usual");
          room.away(part==="absent"?"land":"full");
          if(test==="engine"){
            material.landFast?.(part==="layers"?!original.layers:original.layers);
            plants.opaqueCrowns=part==="crowns"?!original.opaque:original.opaque;
          }
          if(test==="turn"){
            packets.suffix=part==="suffix"?!original.suffix:original.suffix;
            plants.instanceRanges=part==="slots"?!original.slots:original.slots;
          }
          if(part==="full")return;
          this.progress=(run!.at+1)+" of "+order.length+" · "+names[part];
          if(test!=="sustain"||run!.at%16===0)c.say(this.progress+(test==="turn"?" · Turn slowly left and right":""));
          c.add();
        },
      };
      const timing=this.timing();
      const profile=test==="sustain" && timing===pace?{...pace,countMs:12000}:timing;
      run=new MeasuredRun(subject,observed,order,()=>{},profile,seq=>["full",...new Set(seq),"full"],true,clock);
      timer=setInterval(()=>run?.watch(),500);
      this.runActive=true;
      const result=await run.start();
      if(result.why || result.stillChanging){c.say(result.why||"Scene was changing. Repeat this test.");return;}
      this.turns=result.turns;
      const lines=Array.from(new Set(order),k=>resultLine(names[k]!,result.turns.filter(t=>t.name===k)));
      if(test==="engine"){
        if(!layers)lines.push("No specialized terrain program was drawn. Ignore that comparison.");
        lines.push(eligible?eligible+" opaque tree draws timed.":"No opaque tree draws. Ignore the tree comparison.");
      }
      if(test==="turn"){
        for(const [name,t] of [["Normal",normal],["Partial",suffix]] as const)
          lines.push(name+" · "+t.changes+" packet changes · "+t.request+" bytes requested vs "+t.baseline+" for full prefixes.");
        if([normal,suffix].some(t=>!t.changes||t.motion<.5))lines.push("Too little turning or terrain change. Repeat while looking left and right.");
      }
      lines.push(extensions(kit.drawnWith.renderer.getContext()));
      if(mirrorPilot.discard)lines.push("Private cube depth · "+mirrorPilot.discarded+" of "+mirrorPilot.checked+" faces discarded.");
      this.lines=lines;
      await trip?.move(undefined,clock);
      if(!cancelled)c.say("Results are in Travel.");
    } catch(error) {
      c.say("Could not complete the mountain test.");
      console.error(error);
    } finally {
      if(test==="engine")plants.crowns.onDraw=priorDraw;
      clearInterval(timer);removeEventListener("pagehide",stop);
      run?.stop();trip?.restore();switches?.dispose();reset();
      room.away("full");room.spot=undefined;room.lend(false);page.hold(false);
      this.runActive=false;this.running=false;this.cancel=undefined;c.add();
    }
  }
  rows():UiAction[]{
    const section="travel",hidden=()=>this.running||this.busy();
    const button=(key:Trial,label:string):UiAction=>({section,id:"fg-x10-bench-"+key,hidden,label,act:()=>void this.start(key)});
    return [
      {section,id:"fg-x10-bench-guide",kind:"line",hidden,label:"Mountain tests use opening settings and bring you back. Stand still unless asked to turn. Results stay here. Times measure the page, not headset presentation." ,act(){}},
      button("ground","Terrain cost · flat color, then hidden · 40 s"),
      button("engine","Compare terrain and tree shaders · 40 s"),
      button("turn","Turn left and right · compare uploads · 40 s"),
      button("sustain","Sustained mountain speed · about 10 min"),
      {section,id:"fg-x10-bench-order",hidden,label:()=>this.reverse?"Trial order · alternatives first":"Trial order · normal first",act:()=>{if(!hidden()){this.reverse=!this.reverse;this.kit.controls.add();}}},
      {section,id:"fg-x10-bench-stop",hidden:()=>!this.running,label:()=>"Stop · "+this.progress,act:()=>this.cancel?.()},
      ...Array.from({length:8},(_,i):UiAction=>({section,id:"fg-x10-bench-result-"+i,kind:"line",hidden:()=>this.running||!this.lines[i],label:()=>this.lines[i]??"",act(){}})),
    ];
  }
}
