// The plant dab: what one press or drag step of the plant brush does to the draft plants (pick a specimen, erase,
// or scatter with spacing and regional limits). Moved out of blockout.ts; StrokeInput calls it and it calls back
// Blockout.refreshPlants() as before.
import * as THREE from "three";
import { largeLimits, regionIndex } from "./regional-budget.js";
import { small, waterHeight } from "./landscape.js";
import { plantHeight, design, specimenLimit } from "./growth.js";
import { spacing } from "./planting.js";
import { MAX_GRASS, MAX_TREES, type Plant } from "./voxel/studio.js";
import type { StrokeInput } from "./stroke-input.js";

// Index one spacing class for the duration of a stroke. A gap-sized
// cell and its eight neighbours cover every possible spacing conflict.
// Preserve insertion order in the actual draft for undo and co-op.
export class PlantGrid {
  readonly counts=new Uint16Array(25);
  private readonly cells: (Plant[] | undefined)[] = [];
  private readonly stride: number;
  count = 0;
  constructor(readonly plants: Plant[], readonly gap: number, readonly grass: boolean) {
    this.stride = Math.floor(640000 / gap) + 3;
    for (const p of plants) if (grass === small(p)) this.add(p);
  }
  private cell(x: number, z: number) {
    return 1 + Math.floor((x + 320000) / this.gap) +
      this.stride * (1 + Math.floor((z + 320000) / this.gap));
  }
  add(p: Plant) {
    this.counts[regionIndex(p.x,p.z)]++;
    (this.cells[this.cell(p.x, p.z)] ??= []).push(p);
    this.count++;
  }
  occupied(x: number, z: number) {
    const at = this.cell(x, z);
    for (let row = at - this.stride; row <= at + this.stride; row += this.stride) {
      for (let i = row - 1; i <= row + 1; i++) {
        const bucket = this.cells[i];
        if (!bucket) continue;
        for (const p of bucket) if ((x-p.x)**2 + (z-p.z)**2 < this.gap**2) return true;
      }
    }
    return false;
  }
}

export function plant(input:StrokeInput,at:THREE.Vector3){
  const blockout=input.blockout, list=blockout.draftPlants!, kind=blockout.seed;
  const x=Math.round(at.x*1000),z=Math.round(at.z*1000);
  if(Math.abs(x)>blockout.halfExtent || Math.abs(z)>blockout.halfExtent)return;
  if(blockout.pickPlant){
    if(input.plantChanged||input.traceError)return;
    let match:Plant|undefined,score=Infinity;
    for(const p of blockout.visiblePlants){
      const d=Math.hypot(x-p.x,z-p.z);
      if(d<=Math.max(350,(small(p)?6:17)*(p.scale??100))&&d<score){score=d;match=p;}
    }
    if(!match){input.traceError="Tap a plant at its base.";return;}
    if(!match.form&&list.filter(p=>p.form).length>=specimenLimit){input.traceError="Eight unique plants already. Rejoin one to its species first.";return;}
    const i=list.findIndex(p=>p.x===match!.x&&p.z===match!.z);
    blockout.specimen=match.x*1048576+match.z;
    list[i<0?list.length:i]={...match,...(i<0?{detached:true as const}:{}),form:{...design(match,blockout.state.paint?.garden)}};
    blockout.seed=match.kind;
    input.plantChanged=true;
    return;
  }
  if(blockout.selectedPlant)return;
  const r=blockout.plantRadius;
  if (input.lastDab && (x-input.lastDab[0])**2+(z-input.lastDab[1])**2 < Math.min(r*.3,350)**2) return;
  input.lastDab=[x,z];
  if(kind==="erase"){
    const kept=list.filter(p=>(x-p.x)**2+(z-p.z)**2>r*r);
    if(kept.length===list.length)return;
    blockout.draftPlants=kept;
  } else {
    const grass=kind==="grass"||kind==="fern";
    const gap=1000*spacing[kind], regional=grass?MAX_GRASS:MAX_TREES;
    const limit=blockout.halfExtent===320000?(grass?largeLimits.grass:largeLimits.trees):regional;
    if (input.plantGrid?.plants !== list || input.plantGrid.gap !== gap || input.plantGrid.grass !== grass)
      input.plantGrid = new PlantGrid(list,gap,grass);
    const grid = input.plantGrid;
    let left=limit-grid.count;
    if(!left){if(!input.plantChanged)input.traceError="Planting limit reached. Clear a patch first.";return;}
    const before=list.length;
    let full=false;
    const h=plantHeight({kind,x,z,scale:blockout.plantScale},blockout.state.paint?.garden);
    // One centre placement for a small dab. Spread a finite number of
    // candidates over even a world-sized disk. Upload instances once per dab.
    const reach=Math.min(r,Math.ceil(blockout.halfExtent*2*Math.SQRT2));
    const count=reach<gap?1:1+Math.min(limit*2,Math.floor(2.6*(reach/gap)**2));
    const turn=(x*13+z*7)*.001;
    for(let i=0;i<count&&left;i++){
      const a=turn+i*2.39996323,d=i?reach*Math.sqrt(i/(count-1)):0;
      const u=x+Math.round(Math.cos(a)*d),v=z+Math.round(Math.sin(a)*d);
      if(Math.abs(u)>blockout.halfExtent||Math.abs(v)>blockout.halfExtent||blockout.plan?.roads.has(u,v))continue;
      if(grid.counts[regionIndex(u,v)]>=regional){full=true;continue;}
      if(grid.occupied(u,v))continue;
      const ground=i?(blockout.soil??blockout.terrain)?.(u,v)??at.y*1000:at.y*1000;
      if(!Number.isFinite(ground)||ground<waterHeight(blockout.plan,u,v)-30||
        ground/1000+h>blockout.maxHeightM||!blockout.clear(u/1000,ground/1000,v/1000,h))continue;
      const plant = {kind,x:u,z:v,...(blockout.plantScale!==100?{scale:blockout.plantScale}:{})};
      grid.add(plant);
      list.push(plant);
      left--;
    }
    if(before===list.length){
      if(!input.plantChanged)input.traceError=full?"This region is full. Paint farther away.":"Choose open ground away from roads and other plants.";
      return;
    }
  }
  input.plantChanged=true;
  input.traceError="";
  blockout.refreshPlants();
}
