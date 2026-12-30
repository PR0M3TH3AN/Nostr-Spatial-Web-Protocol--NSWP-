import { farScenery } from "./far-switch.js";
import { sceneryCount, triangleLimit } from "./far-cost.js";
import { waterTools } from "./landscape.js";
import { isLow } from "./flora.js";
import { castsShadows } from "./solar.js";
import { modelTriangles, type Asset } from "./studio-assets.js";
import type { Step } from "./workshop.js";
import { MAX_LIGHTS, type Studio } from "./voxel/studio.js";
import type { State } from "./workshop-records.js";
import type { Content } from "./workshop-names.js";

// Planning allowances, not device limits. Both eyes together. See creation-checklist.md
// and the first simulated stereo camp (82 calls / 97,722 triangles before building).
const target = { hz: 72, draws: 180, triangles: 250000, points: MAX_LIGHTS, shadows: 1 };
const geometry = new WeakMap<Asset["model"], number>();
function cost(a: Asset) {
  let n = geometry.get(a.model);
  if (n === undefined) geometry.set(a.model, n = modelTriangles(a.model));
  return n;
}
export function estimate(s: Studio, at: {x:number;z:number}) {
  const near = (p:{x:number;z:number}, radius = 24) => (p.x/1000-at.x)**2+(p.z/1000-at.z)**2 <= radius**2;
  const points = s.lights.filter(l=>near(l,Math.max(24,l.range/1000))).length +
    s.blocks.reduce((n,b)=>n+(near(b,24+Math.hypot(b.w,b.d)/1000)?b.placed?.filter(p=>p.kind==="lamp").length??0:0),0);
  const effects = s.effects ?? [], lamp = effects.find(e=>e.kind==="Lamp");
  const fire = effects.some(e=>(e.kind==="Emitter"||e.kind==="Paint") && e.burst==="Fire");
  const spotShadow = !!lamp && !!(s.paint?.effects?.light?.shadow ?? 1);
  const shadows = +spotShadow + +castsShadows(s);
  const lights = Math.min(points,MAX_LIGHTS) + +!!lamp + +fire;
  const groups: {name:string;draws:number;triangles:number;load:number}[] = [];
  function add(name:string, draws:number, triangles:number, extra=0) {
    groups.push({name,draws,triangles,load:draws/target.draws+triangles/target.triangles+extra});
  }
  // The base includes the kit, ground and sky. Group copies by model and finish.
  add("ground and interface",82,97722);
  const scenery = farScenery && s.backdrop, count = scenery ? sceneryCount(scenery.source) : undefined;
  if (scenery) add("far scenery", 2, 2 * (count ?? triangleLimit));
  for (const a of s.models ?? []) {
    const count = a.poses.filter(p=>near(p)).length;
    if(count)add("studio:"+a.hash,2*new Set(a.model.parts.map(p=>p.finish)).size,2*cost(a)*count);
  }
  let trees=0, low=0;
  for(const p of s.plants??[])if(near(p))isLow(p.kind)?low++:trees++;
  if(trees||low)add("plants",(trees?8:0)+(low?4:0),trees*1600+low*32);
  // Blockout batches rectangular parts into boxes, including timber posts.
  // Reserve the existing detail allowance, a pair per roof style and up to 80 boxes per room.
  const blocks=s.blocks.filter(b=>near(b,24+Math.hypot(b.w,b.d)/1000));
  const roofs=new Set(blocks.filter(b=>b.roof).map(b=>b.roofStyle));
  if(blocks.length)add("building",12+2*roofs.size+2*blocks.filter(b=>b.sketch).length,
    blocks.reduce((n,b)=>n+(b.type==="room"||b.sketch?2000:24),0));
  if(s.signs?.length)add("signs",s.signs.length*2,s.signs.length*4);
  if(s.ranger?.actor)add("character",16,16000);
  if(s.climate)add("weather",2,1680,.04);
  // fx.ts uses one particle batch for every emitter and one heat plane for
  // the first fire. Additional sites still contribute particles and fill.
  const emitters=effects.filter(e=>e.kind==="Emitter"||e.kind==="Paint").length;
  if(effects.length)add("effects",4*(effects.length-emitters)+(emitters?2:0)+(fire?2:0),
    2200*effects.length,fire ? .12 : 0);
  if(lights||shadows)add("lighting",shadows*6,shadows*8000,.1*lights+.35*shadows);
  const draws=groups.reduce((n,g)=>n+g.draws,0), triangles=groups.reduce((n,g)=>n+g.triangles,0);
  const pressure=Math.max(1, draws/target.draws, triangles/target.triangles, points/target.points, shadows/target.shadows);
  const costly = groups.slice(1).sort((a,b)=>b.load-a.load)[0] ?? groups[0];
  const unsupported = s.marks?.some(m=>m.kind==="forest" || waterTools.some(k=>k===m.kind)) || s.waters?.length || s.sea!==undefined || effects.some(e=>e.kind==="Probe");
  const fits = unsupported ? null : pressure<=1;
  const reason = unsupported ? "The estimate omits water, painted forests or reflection probes." : shadows>target.shadows ? shadows+" shadow passes" : points>target.points ? points+" nearby point lights" :
    draws>target.draws ? draws+" draws" : triangles>target.triangles ? triangles+" triangles" : "";
  return { basis:"Quest 3S estimate, both eyes. Planning model only. No headset timing." + (scenery && count === undefined ? " Far scenery reserved at its 32,000 triangle limit per eye." : ""),at,radius:24,target,draws,triangles,
    lights,points,shadows,spotShadow,expensive:costly.name,expensiveDraws:costly.draws,expensiveTriangles:costly.triangles,remaining:{draws:target.draws-draws,triangles:target.triangles-triangles,
      points:target.points-points,shadows:target.shadows-shadows},fps:unsupported?null:Math.floor(target.hz/pressure),fits,reason };
}


type At = {x:number;z:number};
type Plan = { tag:string; world:Studio; job:string; from:string; steps:Step[]; at:At };
export class Budget {
  private plan?: Plan;
  // Rewrite only the original builder's new placements. Never delete something
  // already standing, or remove a rule, its button or a linked fixture to save a draw.
  suggest(state:State,s:Studio,at:At,names:string[]) {
    const b=estimate(s,at), changes:Step[]=[], phrases:string[]=[];
    const added=new Set(names), {light,effect,thing}=state.lists;
    const lamp=[...effect].find(([n,v])=>added.has(n)&&v.kind==="Lamp");
    const beside=(v:Content,r=24)=>Math.hypot(Number(v.x)/1000-at.x,Number(v.z)/1000-at.z)<=r;
    const over=b.points-target.points;
    if(over>0) {
      const own=[...light].filter(([n,l])=>added.has(n)&&beside(l,Math.max(24,Number(l.range)/1000)));
      if (own.length>=over) {
        for(const [piece] of own.slice(-over))changes.push({do:"remove",piece});
        phrases.push("Remove "+over+" new "+(over===1?"light":"lights"));
      }
    }
    let draws=b.draws-target.draws, triangles=b.triangles-target.triangles;
    if(b.spotShadow && lamp && (b.shadows>target.shadows || b.fits || draws>0 || triangles>0)){
      changes.push({do:"change",piece:lamp[0],set:{shadow:false}});
      phrases.push("Keep the lamp without its shadow");
      draws-=6;
      triangles-=8000;
    }
    if(draws>0 || triangles>0) {
      let copies=0;
      const assets=[...s.models??[]].sort((a,b)=>cost(b)-cost(a));
      const things=[...thing].reverse();
      for(const a of assets){
        const local=things.filter(([,v])=>v.hash===a.hash&&beside(v));
        const own=local.filter(([piece])=>added.has(piece));
        if(triangles<=0 && own.length!==local.length)continue;
        let removed=0;
        for(const [piece] of own){
          if(draws<=0 && triangles<=0)break;
          changes.push({do:"remove",piece});
          copies++;
          triangles-=2*cost(a);
          if(++removed===local.length)draws-=2*new Set(a.model.parts.map(p=>p.finish)).size;
        }
      }
      if(copies)phrases.push("Leave out "+copies+" new model "+(copies===1?"copy":"copies"));
    }
    const proposal=phrases.join(" and ") || (b.fits?"Keep this scene":"Try a smaller build");
    const line=b.fits===null?"Quest fit unknown · test this view":b.fits?"Fits a Quest · estimate":
      "Too much for a Quest · "+b.reason+". "+proposal+"? (estimate)";
    return {report:{...b,line,proposal}, changes};
  }
  // The preview uses temporary names. Translate suggestions back to the submitted
  // commands before offering fit, then run the usual checks on the revised build.
  revise(steps:Step[],pieces:string[],changes:Step[]){
    const byName=new Map(changes.map(c=>[c.piece,c]));
    const revised:Step[]=[];
    for(const [i,step] of steps.entries()){
      const c=byName.get(pieces[i]);
      if(!c)revised.push(step);
      else if(c.do==="change")revised.push({...step,asset:step.asset==="light"?"effect:Lamp":step.asset,set:{...step.set,...c.set}});
    }
    return revised;
  }
  remember(world:Studio,at:At,tag:string,job:string,from:string,steps:Step[]) {
    this.plan=steps.length?{tag,world,job,from,steps,at}:undefined;
    return this.plan?{apply:{command:"fit",job,from}}:{};
  }
  changes(s:Studio,tag:string,job:string,from:string){
    const p=this.plan;
    if(!p||p.tag!==tag||s!==p.world||job!==p.job||from!==p.from)throw Error("No current fit proposal for this build. Check the scene again.");
    return p;
  }
}
