import { highWater } from "./new-kinds.js";
import { highestRiver, middleLevel, riverLevel, riverNetwork } from "./landscape-rivers.js";
import { hillsHeight } from "./voxel/field.js";
import { normalize, type Recipe } from "./voxel/recipe.js";
import type { Mark } from "./voxel/studio.js";

const candidate=(m:Mark)=>m.after===0 && m.natural && !m.enclosed && !m.falls?.layer &&
  (m.kind==="river" || m.kind==="pond" && m.points.length===1);
function sameChannel(a:Mark,b:Mark) {
  return a.kind===b.kind && a.radius===b.radius && a.depth===b.depth &&
    a.points.length===b.points.length &&
    a.points.every(([x,z,h],i)=>x===b.points[i][0] && z===b.points[i][1] && h===b.points[i][2]);
}

const bankOf=(generated:Mark[])=>Math.round(generated.at(-1)!.radius*.15);
// What this map's seed gives: as rivers are traced now, and as they were while no water lay above 24 m. A world made then
// has those, and they follow their ground like any other.
function* networks(base:Recipe) {
  for(const tall of highWater.open ? [true,false] : [false]) {
    const generated=riverNetwork(base,tall);
    if(generated.length)yield generated;
  }
}

// Only the original, ordered prefix can contain generated channels. Even
// before the first sculpt, hand-painted water can have natural:true/after:0,
// so require a complete match of geometry and level to the generator output.
// Never replace a network: a deleted branch must stay deleted.
function freeboards(base:Recipe,marks:Mark[]) {
  const banks=new Map<number,number>();
  for(const [i,m] of marks.entries())if(m.followBank!==undefined)banks.set(i,m.followBank);
  const prefix=marks.slice(0,6);
  const left=()=>prefix.some((m,i)=>candidate(m) && !banks.has(i));
  if(!left())return banks;
  for(const generated of networks(base)) {
    const bank=bankOf(generated);
    for(const [i,m] of prefix.entries()) {
      if(!candidate(m) || banks.has(i))continue;
      const index=generated.findIndex(other=>sameChannel(m,other));
      if(index<0)continue;
      generated.splice(index,1);
      banks.set(i,bank);
    }
    if(!left())break;
  }
  return banks;
}

// Apply in the creation worker, once per committed curve/sea adjustment.
// Sampling the base without sculpt history is essential. adjustedStudio
// will replay those bank edits later, exactly once. Plant rows are untouched:
// prepareCover samples the resulting field and hides submerged roots.
export function followLandscape(before:Recipe,after:Recipe):Recipe {
  const marks=after.studio?.marks, map=after.terrain.map;
  if(!map || !before.terrain.map || !marks?.some(candidate))return after;
  const banks=freeboards({...before,edits:[]},marks);
  if(!banks.size)return after;
  const base={...after,edits:[]};
  const at=(x:number,z:number)=>hillsHeight(base,x,z);
  const sea=after.studio?.sea;
  const shared=new Map<number,number>();
  const key=(x:number,z:number)=>x*1048576+z;
  // Odd nodes on 320 m and 640 m maps are intermediate samples.
  const stride=map.spanMm>64000 ? 2 : 1;
  // Tributaries are written upstream first. A lowered branch can therefore
  // push its parent reach downhill. Later, snap all mouths to their join.
  const next=marks.map((m,i)=>{
    const bank=banks.get(i);
    if(bank===undefined)return m;
    if((m.points.length-1)%stride)throw Error("Incomplete generated reach.");
    const points:Mark["points"]=[];
    let previous=highestRiver();
    for(let j=0;j<m.points.length;j+=stride) {
      const [x,z]=m.points[j];
      const k=key(x,z);
      const level=Math.min(previous,shared.get(k)??highestRiver(),riverLevel(at(x,z),bank,sea));
      shared.set(k,level);
      if(j && stride===2) {
        const [u,v]=m.points[j-1];
        points.push([u,v,middleLevel(previous,level,at(u,v),bank)]);
      }
      points.push([x,z,level]);
      previous=level;
    }
    return {...m,points,followBank:bank};
  });
  const seeds=[...networks(base)];
  for(const [i,bank] of banks) {
    const m=next[i];
    const last=m.points.at(-1)!;
    last[2]=shared.get(key(last[0],last[1]))!;
    // Drop the anchor exactly when this map's seed reproduces the same
    // channel. In particular reset restores the original recipe bytes.
    if(seeds.some(generated=>bank===bankOf(generated) && generated.some(other=>sameChannel(m,other))))delete m.followBank;
  }
  return normalize({...after,studio:{...after.studio,marks:next}});
}
