import { ceiling, species } from "./flora.js";
import {addCanopy} from "./canopy-shade.js";
import { waterBuffers, type WaterBuffers } from "./water-geometry.js";
import { waterWays } from "./own-bodies.js";
import { Coast, type ReadyShore } from "./coast.js";
import { COLUMN, shoreGround, type ShoreGround } from "./voxel/shore-ground.js";
import { Landscape, small, waterHeight } from "./landscape.js";
import { plantHeight } from "./growth.js";
import { architecture, chipsOf, forShade, isBox, type BoxPart } from "./voxel/architecture.js";
import { inWay } from "./voxel/shapes.js";
import { tracedBoxes } from "./voxel/traced-boxes.js";
import { sockets } from "./voxel/joints.js";
import {original} from "./catalog.js";
import {prepareRoots,type PreparedRoots} from "./prepared-roots.js";
import { Contacts } from "./contact.js";
import { Vector3, Quaternion, Box3, Matrix4, Group } from "three";
import { radians, toPlan } from "./voxel/frame.js";
import { adjustedStudio, fieldReader, sculptedBasin } from "./voxel/field.js";
import type { Recipe } from "./voxel/recipe.js";
import type { Plant, Studio } from "./voxel/studio.js";

type Sample = (x:number,z:number)=>number;
type Clear = (x:number,y:number,z:number,h:number)=>boolean;

export const rootReach=(p:Plant)=>Math.round(375*(p.scale??100)/100);

// The interactive brush and background page builder use identical root tests.
export function plantFilter(plan: Landscape, state: Studio, sample: Sample, clear: Clear, maxHeightM=24) {
  return (p:Plant)=>{
    const level=waterHeight(plan,p.x,p.z);
    if(level>=maxHeightM*1000)return false;
    const y=sample(p.x,p.z),h=plantHeight(p,state.paint?.garden);
    if(!Number.isFinite(y)||y<level-30||y/1000+h>ceiling(p.scale,maxHeightM))return false;
    if(!small(p)){
      const reach=rootReach(p);
      for(const [dx,dz] of [[reach,0],[-reach,0],[0,reach],[0,-reach]]){
        const y2=sample(p.x+dx,p.z+dz);
        if(!Number.isFinite(y2)||Math.abs(y-y2)>reach*1.25)return false;
      }
    }
    return clear(p.x/1000,y/1000,p.z/1000,h);
  };
}

export type RegionCover={canopy?:Uint8Array;roots?:PreparedRoots;contacts?:ReturnType<Contacts["snapshot"]>;plan:Landscape;plants:Plant[];heights:Float64Array; clear:Uint8Array; water?:WaterBuffers;bed:ReturnType<typeof sculptedBasin>;
  /** All that the page would have learned while planting by itself: the ground it read, and what it decided on each place. */
  probes?:{at:Float64Array;top:Float64Array;tried:ReturnType<typeof packPlants>;decided:Uint8Array;whole:boolean}};

// Worker-only transport. Preserve the authored plants (including detached
// forms) in order, without structured-cloning every generated blade of grass.
// Coordinates and scales are integral recipe units. -1 is an omitted scale.
export function packPlants(plants:Plant[]){
  const rows=new Int32Array(plants.length*4);
  const specimens=new Map<number,Plant>();
  for(let i=0;i<plants.length;i++){
    const p=plants[i],at=4*i;
    rows[at]=p.x;
    rows[at+1]=p.z;
    rows[at+2]=species.indexOf(p.kind);
    rows[at+3]=p.scale??-1;
    if(p.form||p.detached)specimens.set(i,p);
  }
  return {rows,specimens};
}
export type WorkerCover=RegionCover & {packedPlants?:ReturnType<typeof packPlants>;shore?:ReadyShore};
export function* unpackPlants(cover:WorkerCover){
  if(!cover.packedPlants)return;
  const {rows,specimens}=cover.packedPlants;
  for(let i=0;i<rows.length;i+=4){
    const x=rows[i],z=rows[i+1],kind=species[rows[i+2]],scale=rows[i+3];
    cover.plants.push(specimens.get(i/4)??(scale<0 ? {x,z,kind} : {x,z,kind,scale}));
    if((i+4)%1024===0)yield;
  }
  delete cover.packedPlants;
}

// Use the same collision pieces as Blockout.clear, in recipe millimetres.
// Traced architecture needs its sketch collider and stays on the editor path.
export function clearance(s:Studio,contacts?:Contacts):Clear{
  const ports=sockets(s.blocks,s.joints);
  const blocks=s.blocks.map((block,i)=>{
    const pieces=architecture(block,ports[i]).filter(p=>!p.detail);
    if(contacts){
      const frame=block.frame;
      const turn=new Matrix4().makeRotationY(-radians(frame));
      if(frame){
        const x=frame.x/1000,z=frame.z/1000,e=turn.elements;
        turn.setPosition(x-x*e[0]-z*e[8],0,z-x*e[2]-z*e[10]);
      }
      const rotation=new Quaternion().setFromRotationMatrix(turn);
      for(const piece of pieces)for(const p of chipsOf(piece,forShade)){
        const box=new Box3(new Vector3(p.x,p.y,p.z).multiplyScalar(.001),
          new Vector3(p.x+p.w,p.y+p.h,p.z+p.d).multiplyScalar(.001));
        contacts.add(box.getCenter(new Vector3()).applyMatrix4(turn),box.getSize(new Vector3()),rotation,undefined,isBox(piece)?undefined:piece.shape);
      }
    }
    if(contacts)for(const t of tracedBoxes(block,forShade)){
      const turn=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),Math.atan2(-t.along[1],t.along[0]));
      const at=toPlan(block.frame,t.x,t.z);
      contacts.add(new Vector3(at.x,(t.low+t.high)/2,at.z).multiplyScalar(.001),new Vector3(t.w,t.high-t.low,t.d).multiplyScalar(.001),
        new Quaternion().setFromAxisAngle(new Vector3(0,1,0),-radians(block.frame)).multiply(turn),undefined,t.one);
    }
    return {frame:block.frame,pieces};
  });
  const overlaps=(b:BoxPart,x:number,z:number)=>Math.max(0,b.x-x,x-b.x-b.w)**2+Math.max(0,b.z-z,z-b.z-b.d)**2<230**2;
  return (x,y,z,h)=>{
    for(const {frame,pieces} of blocks){
      const local=toPlan(frame,x*1000,z*1000,true);
      for(const b of pieces)if(isBox(b) ? b.y<(y+h+.12)*1000 && b.y+b.h>y*1000+25 && overlaps(b,local.x,local.z)
        : inWay(b.shape,local.x,local.z,y*1000+25,(y+h+.12)*1000,230))return false;
    }
    return true;
  };
}

/**
 * The whole shore of a large map from its ground. Where there may be water under a roof of rock only the page can look, by the
 * drawn ground: those columns are left unknown, and it reads them again.
 */
export function prepareShore(recipe:Recipe,plan:Landscape,ground:ShoreGround):ReadyShore|undefined{
  if(!plan.wet||plan.half<=32000)return;
  const ways=waterWays(adjustedStudio(recipe)!,plan),coast=new Coast(new Group());
  const n=2*plan.half/COLUMN, roofed=new Set<number>(), cell=(v:number)=>Math.floor((v+plan.half)/COLUMN);
  let top:Sample|undefined;
  coast.own=ways.own;
  coast.stage(ground);
  coast.update(plan,(x,z)=>{roofed.add(cell(x)+n*cell(z));return NaN;},ways.rolls?{surf:1}:undefined,undefined,columns=>shoreGround(recipe,top??=fieldReader(recipe).top,columns));
  const ready=coast.pack();
  for(const c of roofed)ready.known[c]=0;
  return ready;
}

export function prepareCover(recipe:Recipe,learned=false):RegionCover{
  const s=adjustedStudio(recipe)!;
  const plan=new Landscape(recipe.boundsMm[3]/125),sample=fieldReader(recipe).top;
  const heights=new Map<number,number>();
  let whole=true;
  const ground=(x:number,z:number)=>{
    const key=x*1048576+z;
    let value=heights.get(key);
    if(value===undefined){
      value=sample(x,z);
      if(heights.size<64000)heights.set(key,value);
      else whole=false;
    }
    return value;
  };
  const contacts=s.blocks.length?new Contacts():undefined;
  const allowed=clearance(s,contacts);
  contacts?.bake(s.effects);
  const filter=plantFilter(plan,s,ground,allowed,recipe.boundsMm[4]/1000),tried:Plant[]=[],decided:number[]=[];
  const plants=plan.compile(s,s.plants??[],learned?p=>{const yes=filter(p);tried.push(p);decided.push(+yes);return yes;}:filter,ground);
  const roots=Float64Array.from(plants,p=>ground(p.x,p.z));
  // Planting.apply also checks a minimum clearance for the walking capsule,
  // which can be taller than a scaled-down specimen.
  const clear=Uint8Array.from(plants,(p,i)=>Number(allowed(p.x/1000,roots[i]/1000,p.z/1000,small(p)?.25:2)));
  const ways=plan.wet ? waterWays(s,plan) : undefined, water=ways && waterBuffers(plan,ways.swell,ways.rolls,ways.own);
  const width=recipe.boundsMm[3]/500,side=width>320?512:256;
  let canopy:Uint8Array|undefined;
  for(const p of plants)if(!small(p)){
    const radius=plantHeight(p,s.paint?.garden)*.55;
    if(!Number.isFinite(radius)||radius<.4)continue;
    canopy??=new Uint8Array(side*side*4);
    addCanopy(canopy,side,width,p.x/1000,p.z/1000,radius);
  }
  const probes=learned?{at:Float64Array.from(heights.keys()),top:Float64Array.from(heights.values()),tried:packPlants(tried),decided:Uint8Array.from(decided),whole}:undefined;
  return {probes,plan,plants,canopy,roots:prepareRoots(plants,roots,clear,s.paint??original,recipe.boundsMm[4]/1000,width),contacts:contacts?.snapshot(),bed:sculptedBasin(recipe),heights:roots,clear,water};
}
