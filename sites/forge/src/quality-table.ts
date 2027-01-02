import {frameReadings} from "./frame-meter.js";
import {policyCodes,quality} from "./quality-trials.js";
import {parts,type CostTurn} from "./room-costs-plan.js";
import {terrainTrialsStats as cuts} from "./detail.js";
import {x10} from "./x10-spots.js";

const columns=[
  ["fps","fps"],["gpu","ms"],["page-p50","ms"],["page-p95","ms"],["page-p99","ms"],
  ["count","count"],["frame-delay","count"],["draws","count"],["triangles","count"],
  ["terrain-left","count"],["terrain-right","count"],["upload","bytes"]
] as const;
const value=(n:number|null|undefined,limit=100000000)=>n!=null&&n>=0&&n<=limit?Math.round(n):null;
const ms=(n?:number|null)=>n==null?null:value(n*100,6000000);
const ids=["full",...Object.keys(parts)];
// Fixed suite/row IDs. Only aggregates, never geometry, names or poses.
// "count" holds the frame count for each turn or the named scalar otherwise.
export function qualityTable(spot:string,turns:readonly CostTurn<string>[]){
  const id=x10.findIndex(s=>s.id===spot)+1;
  if(!id||!turns.length||turns.length>21)return;
  const rows:(string|number|null)[][]=[];
  for(const t of turns){
    const f=frameReadings.get(t),key=ids.indexOf(t.name)+1;
    if(!key||!f||f.work.length!==t.frames||!t.frames)return;
    const work=[...f.work].sort((a,b)=>a-b);
    const at=(q:number)=>ms(work[Math.ceil(work.length*q)-1]);
    rows.push([t.name==="full"?"full":"off-"+key,value(100*t.frames/t.seconds,50000),ms(t.gpuMs),
      at(.5),at(.95),at(.99),t.frames,value(f.missed),value(t.draws),value(t.triangles),
      value(f.left/t.frames),value(f.right/t.frames),value(f.upload/t.frames,4294967296)]);
  }
  const f=frameReadings.get(turns[0])!;
  const [a,b]=policyCodes(quality);
  for(const [name,n] of Object.entries({"quality-1":a,"quality-2":b,
    "world-width":f.width,"world-height":f.height,"world-samples":f.samples,
    "mesh":f.geometries,"textures":f.textures,"terrain":cuts.patches,
    "terrain-test":cuts.attempts,"terrain-after":cuts.recovered,"terrain-damage":cuts.folds})){
    const count=value(n);
    if(count!==null)rows.push([name,null,null,null,null,null,count,null,null,null,null,null,null]);
  }
  return {suite:"x10-world-"+id,columns,rows};
}
