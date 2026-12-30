// CPU-only reproduction of the page's refresh after the ground workers have answered.
// node --import tsx trials/speed-release-count.mjs
import { readFileSync } from "node:fs";
import { Group, Scene } from "three";
import { Blockout, groundMaterial } from "../sites/forge/src/blockout.ts";
import { crowded } from "../sites/forge/src/crowded.ts";
import { createHash } from "node:crypto";
import { normalize, recipeText } from "../sites/forge/src/voxel/recipe.ts";
import { adjustedStudio, fieldReader, chunksTouched, bedChunks, keyOf } from "../sites/forge/src/voxel/field.ts";
import { changedChannels } from "../sites/forge/src/voxel/basins.ts";
import { touchedGround } from "../sites/forge/src/voxel/touched.ts";
import { paint } from "../sites/forge/src/leaf-pictures.ts";

const budget=process.argv[3]==="headset"?20:8;
const needles=paint.needles;
let bark;
paint.needles=()=>bark??=needles();
const saved=JSON.parse(readFileSync("sites/forge/lantern-tarn.json","utf8"));
const tarn=normalize(saved.recipe??saved);
const many=crowded();
let id=many.edits.at(-1).id;
while(many.edits.length<5000){
  const i=many.edits.length;
  many.edits.push({id:++id,op:"add",radiusMm:500,pointsMm:[[-140000+(i%100)*2000,5000,25000+Math.floor(i/100)*2000]]});
}
const recipes=[["Tarn",tarn,[[-60,-60,32],[90,-30,32],[0,150,1],[20,150,1]]],
  ["Crowded",crowded(),[[65,-60,32],[60,-60,1],[80,-60,1],[-30,-10,32],[45,-60,72],[62,-60,16],[-12,24,25]]],
  ["Crowded-5000",normalize(many),[[65,-60,32],[60,-60,1],[80,-60,1],[-30,-10,32],[45,-60,72],[62,-60,16],[-12,24,25]]]];
for (const [name,base,places] of recipes) {
  if(process.argv[2] && !name.includes(process.argv[2]))continue;
  const b=new Blockout(new Scene(),new Group(),groundMaterial());
  b.halfExtent=base.boundsMm[3];
  b.maxHeightM=base.boundsMm[4]/1000;
  b.terrain=fieldReader(base).top;
  b.apply(adjustedStudio(base));
  b.refreshPlants(true);
  const scene={name,history:base.edits.length,roots:b.visiblePlants.length,decisions:b.decisions.length,probes:b.plantHeights.size};
  let stats={}, counts={};
  const level=b.plan.level;
  b.plan.level=function(...args){counts.level++;return level.apply(this,args);};
  const touchedPage=b.plan.touched;
  b.plan.touched=function(...args){counts.touched++;return touchedPage.apply(this,args);};
  function time(label,fn) {
    const now=performance.now(), result=fn();
    stats[label]=(stats[label]??0)+performance.now()-now;
    return result;
  }
  for(const [target,methods] of [[b,["refreshStroke","turned","swapPlants","refreshPlants","bindLandscape"]],
    [b.plan,["channelSteps","waterField","replant","compile","resettle","scatter","mulch","pack","places"]],
    [b.planting,["swapSteps","lift","apply","draw","selectDetail","darken","raise"]],[b.cladding.shade,["recanopy"]],
    [b.water,["rebuild","strokeSurface"]],[b.water.crags,["unchanged"]],[b.water.ribbons,["rebuild"]],[b.planting.shadeInWoods,["set"]]]) {
    for(const key of methods) {
      const fn=target?.[key];
      if(typeof fn!=="function")continue;
      target[key]=function(...args) {
        if(key==="turned")counts.changed=args[0].size;
        if(key==="recanopy")counts.canopyCandidates=args[1].length;
        if(key==="swapPlants")counts.turned=args[0].length;
        const result=time(target===b.water.ribbons?"ribbons":key,()=>fn.apply(this,args));
        if(typeof result?.next==="function"){
          const next=result.next.bind(result);
          result.next=()=>{
            const step=time(key,next);
            if(key==="swapPlants" && step.done)counts.swapped=step.value;
            return step;
          };
        }
        return result;
      };
    }
  }
  function update(from,to,s,show) {
    const land=adjustedStudio(to), cuts=changedChannels({...from,studio:adjustedStudio(from)},{...to,studio:land});
    const keys=[...new Set([...chunksTouched(to,s),...bedChunks(to,cuts)].map(keyOf))];
    const touched=cuts.length ? undefined : touchedGround(from,to);
    const top=fieldReader(to).top;
    b.terrain=(x,z)=>{counts.missed++;return top(x,z);};
    stats={};counts={level:0,touched:0,missed:0,keys:keys.length,recut:!!cuts.length};
    const places=time("plantPlaces",()=>b.plantPlaces(keys,8000,touched));
    const read=new Map();
    for(let i=0;i<places.length;i+=2)read.set(places[i]*1048576+places[i+1],top(places[i],places[i+1]));
    counts.read=read.size;
    b.resolvedLand(land,!!cuts.length);
    b.maxHeightM=to.boundsMm[4]/1000;
    if(!show)b.planting.restore();
    let step=b.refreshStroke(keys,8000,read,touched,true,show?()=>b.planting.restore():undefined,budget);
    let n=0;
    while(step)step=time("continuation"+ ++n,step);
    // Exclude output checks and worker preparation from the page phases.
    const steps=Object.entries(stats).filter(([k])=>k==="refreshStroke"||k.startsWith("continuation")).map(([,v])=>v);
    stats.longest=Math.max(...steps);
    stats.total=steps.reduce((a,b)=>a+b,0);
    const digest=createHash("sha256").update(recipeText(to)).update(b.plan.atlas).update(b.cladding.shade.data);
    for(const [,m] of b.planting.batches)if(m.count)digest.update(m.instanceMatrix.array.subarray(0,16*m.count));
    counts.output=digest.digest("hex");
    if(show)console.log(JSON.stringify({...scene,budget,at:s.pointsMm[0],length:s.pointsMm.length,...counts,
      ms:Object.fromEntries(Object.entries(stats).map(([k,v])=>[k,+v.toFixed(2)]))}));
    b.planting.pass();
    b.planting.fadeClock.value+=1;
    b.planting.pass();
  }
  for(let run=0;run<3;run++)for(const [x,z,length] of places){
    const s={id:base.edits.at(-1).id+1,op:"add",radiusMm:length===1?1500:length===72?25000:length===16?4500:length===25?5000:7000,
      pointsMm:Array.from({length},(_,i)=>[(x+i)*1000,6000,z*1000]),
      profile:{curve:"round",core:35,height:length===72?22000:length===16?2000:1500,...(length===72?{pitchMm:500}:{}),noise:30,scale:4000}};
    const next={...base,edits:[...base.edits,s]};
    update(base,next,s,true);
    update(next,base,s,false);
  }
}
