// Local effect comparisons. BitPulse's closed list of room parts has no names
// for these trials. Never report them under an unrelated part of the tour.
import * as T from "three";
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import type { GuardCosts } from "./room-costs-switches.js";
import type { CostTurn } from "./room-costs-plan.js";
import { HeadsetClock, MeasuredRun, type CostPage } from "./room-costs.js";
import { visit } from "./x10-visit.js";
import { x10 } from "./x10-spots.js";
import { tourSection } from "./x10-speed-tour.js";
import { setSoftParticles } from "./particle-contacts.js";
import { setParticleLighting } from "./particle-light.js";
import { setWaterGlass } from "./water-glass-options.js";
import { muzzleFire } from "./practice-rifle.js";
import { PlateWindow } from "./plate-window.js";
import { PlateDebris } from "./plate-debris.js";
import { plateOptions } from "./plate-options.js";
import { finish } from "./glazing.js";
import { glazing,lighting } from "./fx-data.js";
import { styleOf } from "./effect-style.js";

const labels={
  normal:"Desk",dry:"Wet floor",steam:"Steam",hard:"Soft edges",unlit:"Smoke lighting",
  flame:"Muzzle fire",flash:"Light + shadows",pane:"Window",flat:"Glass reflections",
  openings:"Light through openings",broken:"Breaking glass",
};
type Mode=keyof typeof labels;
type Turn=CostTurn<Mode>;
const desk:Mode[]=["normal","dry","normal","steam","hard","steam","unlit","steam"];
const shots:Mode[]=["normal","flame","flash","flame","normal"];
const windowModes:Mode[]=["pane","flat","pane","openings","pane","broken","pane"];
export function effectOrder(motion:boolean) {
  return [[...desk,...(motion?shots:[])],windowModes.slice()];
}
const delta=(n:number)=> (n>0?"+":"")+n.toFixed(1);
export function effectLines(turns:Turn[]) {
  const rows:string[]=[];
  const ms=(t:Turn)=>1000*t.seconds/t.frames;
  for(const [key,ref] of [["dry","normal"],["steam","normal"],["hard","steam"],["unlit","steam"],
    ["flame","normal"],["flash","flame"],["flat","pane"],["openings","pane"],["broken","pane"]] as const){
    const samples=turns.filter(t=>t.name===key);
    if(!samples.length)continue;
    const base=new Set<Turn>();
    for(const t of samples){
      const i=turns.indexOf(t);
      for(const other of [turns.slice(0,i).reverse().find(o=>o.name===ref),turns.slice(i+1).find(o=>o.name===ref)])
        if(other)base.add(other);
    }
    if(!base.size)continue;
    const off=["dry","hard","unlit","flat","openings"].includes(key);
    const [on,without]=off?[[...base],samples]:[samples,[...base]];
    const mean=(a:Turn[])=>a.reduce((v,t)=>v+ms(t),0)/a.length;
    const peak=(a:Turn[])=>Math.max(...a.map(t=>t.longestMs));
    rows.push(labels[key]+" · "+delta(mean(on)-mean(without))+" ms · worst "+peak(on).toFixed(0)+" vs "+peak(without).toFixed(0)+" ms");
  }
  return rows;
}

// A fresh copy, including its own detached pieces. A player's actual holes,
// collisions, saved level and even previously fallen shards are untouched.
function windowCopy(f:Forge) {
  const fx=f.fx,original=fx.fixtures.get(fx.list.findIndex(s=>s.kind==="Glass" && s.z===7697));
  if(!original?.parent)throw Error("Window missing");
  const sky=f.blockout.water.sky;
  const face=()=>finish(fx.probe,sky,fx.palette.glass??glazing,fx.palette.light??lighting);
  const sheet=new T.Mesh(new T.PlaneGeometry(),face()),debris=new PlateDebris(fx.root);
  sheet.position.copy(original.position);sheet.quaternion.copy(original.quaternion);sheet.scale.copy(original.scale);
  const visible=original.visible,mask=original.layers.mask;
  original.parent.add(sheet);original.visible=false;original.layers.mask=0;
  let cracked:PlateWindow|undefined;
  const reset=()=>{cracked?.restore();cracked=undefined;debris.clear();};
  return {
    reset,
    hit(){
      reset();
      cracked=new PlateWindow(sheet,debris,fx.probe,sky,plateOptions,face);
      cracked.strike(sheet.position,new T.Vector3(0,0,1));
    },
    tick(dt:number){cracked?.tick(dt);if(debris.count)debris.tick(dt,()=>0);},
    dispose(){reset();sheet.removeFromParent();sheet.geometry.dispose();sheet.material.dispose();original.visible=visible;original.layers.mask=mask;},
  };
}
const steam={...styleOf({},"Smoke").layers[0]!,life:630,area:160,high:450,start:370,end:690,lift:0,speed:360};
const at=new T.Vector3(4.99,1.26,6.38),way=new T.Vector3(.97,-.108,-.20).normalize();
const pipe=new T.Vector3(6.84,.69,6.08),up=new T.Vector3(0,1,0);

export class EffectsTest {
  running=false;
  lines:string[]=[];
  private cancel?:()=>void;
  private progress="";
  constructor(private kit:WorldKit,private f:Forge,private room:GuardCosts,private page:CostPage,private busy:()=>boolean){}
  async start(){
    if(this.running||this.busy())return;
    const {kit,f,room,page}=this,c=kit.controls;
    const motion=!!c.theme.motion;
    const prop=f.group.getObjectByName("guard-desk-rifle");
    if(!prop || prop.parent!==f.group)return c.say("Return the rifle to the desk first.");
    this.running=true;this.lines=[];this.progress="Starting";
    const clock=page.inXR()?new HeadsetClock(page,paused=>c.say(paused?"Paused · put the headset on":"Continuing effects test")):undefined;
    const trip=visit(kit,f);
    let run:MeasuredRun<Mode>|undefined, pane:ReturnType<typeof windowCopy>|undefined;
    let stopped=false,mode:Mode|"full"="full",last=0,next=0,puffs=0,seed=0,hit=false;
    const reset=()=>{
      room.away("full");f.torch.clearFlash();f.torch.testFlash=false;
      setSoftParticles(true,false);setParticleLighting(true,false);setWaterGlass("reflection",true,false);
      f.fx.display.openings=true;pane?.reset();
    };
    const stop=()=>{if(stopped)return;stopped=true;run?.stop();if(!run)trip.restore();};
    this.cancel=stop;
    const timer=setInterval(()=>run?.watch(),500);
    addEventListener("pagehide",stop);
    try{
      page.hold(true);room.lend(true);c.add();
      const turns:Turn[]=[];
      for(const [i,order] of effectOrder(motion).entries()){
        const spot=i?{...x10[0],x:5.02,z:5.26,yaw:180}:x10[0];
        await trip.move(spot,clock);
        if(stopped)return;
        if(i)pane=windowCopy(f);
        const observed:CostPage={...page,listen:fn=>page.listen(fn&&((now,d,t,w)=>{
          try{
            fn(now,d,t,w);
            if(!run?.running||clock?.paused)return;
            const dt=Math.max(0,Math.min(.1,(now-last)*.001));last=now;
            pane?.tick(dt);
            if(mode==="steam"||mode==="hard"||mode==="unlit"){
              if(now>=puffs){f.fx.batch.add(steam,pipe,up,4,++seed);puffs=now+95;}
            }
            if(!run.countingFrames)return;
            if(mode==="broken" && !hit){pane!.hit();hit=true;}
            if((mode==="flame"||mode==="flash") && now>=next){
              muzzleFire(f.fx,at,way,++seed);
              if(mode==="flash" && c.theme.motion)f.torch.flash(prop,f.group.localToWorld(at.clone()),way.clone().transformDirection(f.group.matrixWorld));
              next=now+1400;
            }
          }catch{run?.stop("Could not draw this comparison.");}
        }))};
        const subject={
          lend(){},ready:()=>room.ready() && (mode!=="flash" || f.torch.prepared),
          inPlace:()=>!run?.countingFrames || mode!=="broken" || hit,
          measuringEvent:(name:Mode)=>name==="broken"||name==="flash"||name==="flame",
          away:(name:Mode|"full")=>{
            reset();mode=name;next=0;puffs=0;hit=false;seed=0;
            if(name==="full")return;
            if(name==="dry")room.away("reflections");
            if(name==="flat")setWaterGlass("reflection",false,false);
            if(name==="openings")f.fx.display.openings=false;
            if(name==="hard")setSoftParticles(false,false);
            if(name==="unlit")setParticleLighting(false,false);
            if(motion&&!i)f.torch.testFlash=true;
            this.progress=labels[name]+" · "+(run!.at+1)+"/"+order.length;c.add();
          }
        };
        run=new MeasuredRun<Mode>(subject,observed,order,()=>{}, {warmMs:350,settleMs:850,countMs:3900},
          seq=>["full",...new Set(seq),"full"],true,clock);
        const result=await run.start();
        if(stopped)return;
        if(result.why){c.say(result.why);return;}
        turns.push(...result.turns);
        this.lines=effectLines(turns);
        run=undefined;
      }
      await trip.move(undefined,clock);
      if(!stopped){c.say("Bunker effects measured.");c.signal("show:"+tourSection);}
    }catch{c.say("Could not finish the effects test.");}
    finally{
      clearInterval(timer);removeEventListener("pagehide",stop);
      run?.stop();reset();pane?.dispose();room.lend(false);page.hold(false);if(!stopped||run)trip.restore();
      this.cancel=undefined;this.running=false;c.add();
    }
  }
  rows():UiAction[]{
    const section=tourSection,hidden=()=>this.running||this.busy();
    return [
      {section,id:"fg-x10-effects-test",hidden:()=>!this.running&&this.busy(),
        label:()=>this.running?"Stop · "+this.progress:"Test bunker effects · about 2 min",
        act:()=>{if(this.running)this.cancel?.();else void this.start();}},
      {section,id:"fg-x10-effects-guide",kind:"line",hidden,act(){},label:()=>this.kit.controls.theme.motion?
        "Includes brief flashes and breaking glass. Stand still. Results stay here.":"Motion is off. Skips muzzle flashes. Results stay here."},
      {section,id:"fg-x10-effects-key",kind:"line",hidden:()=>hidden()||!this.lines.length,act(){},
        label:"Added frame time with effect on · worst frame on vs off. Target 13.9 ms."},
      ...Array.from({length:9},(_,i):UiAction=>({section,id:"fg-x10-effect-"+i,kind:"line",hidden:()=>hidden()||!this.lines[i],label:()=>this.lines[i]??"",act(){}})),
    ];
  }
}
