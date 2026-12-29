import { carryLook } from "./voxel/look-moves.js";
import { checkArrival, defaultEntrance } from "./entities.js";
import { isLow } from "./flora.js";
import { Landscape, waterHeight } from "./landscape.js";
import { drawingRecipe } from "./layers-drawing.js";
import { checkedNumber, type LayerTools, type LayerStroke } from "./layers-seeds.js";
import { rootStride, type PreparedRoots } from "./prepared-roots.js";
import { prepareCover } from "./region-cover.js";
import { adjustedStudio, fieldReader, hillsHeight } from "./voxel/field.js";
import { connected, toPlan } from "./voxel/frame.js";
import { normalize, type Recipe } from "./voxel/recipe.js";
import type { Block, Mark } from "./voxel/studio.js";

import { suggested, type LayerName } from "./layers-list.js";
export type { LayerName } from "./layers-list.js";
export type HeightChoice = "stay" | "follow";
export type Target = { layer: LayerName; id: string; soil?:boolean };
export type Place = { x:number; z:number; target?:Target; y?:number };
export type Concern = { words:string; places:Place[] };
export type Ground = Pick<Recipe,"seed"> & { heightMm?:number };
export type LayerView = {
  world: Recipe;
  // Complete realized instances, including their original designs and poses.
  roots?: PreparedRoots;
  // Initial soil is separate from the maker's lift. Avoid switching the
  // heightmap cache between two seeds on every root in a large wood.
  soil?: Float64Array;
  // Read both original heights, so a round trip is bit exact even for
  // a canopy whose height in metres is not exactly representable.
  originalRows?: Float64Array;
  heights: Map<string, HeightChoice>;
  held: Map<string,number>;
  reaches: Map<number,{start:number;end:number}>;
};
export type Review = { view: LayerView; concerns: Concern[] };

export function markLayer(m: Mark): LayerName {
  switch (m.kind) {
    case "pond": case "river": case "drain": return "Water";
    case "forest": case "clear": case "grow": case "shrink": return "Plants";
    case "road": case "unroad": return "Buildings";
    default: return "Sculpting";
  }
}

// Only on New ground, in a worker. Keep the source editable, including
// clearings and specimens which couldn't be drawn on the previous ground.
export function captureLayers(source: Recipe, tools: Pick<LayerTools,"protect">): LayerView {
  if (source.district) throw Error("Open the whole landscape before changing the ground.");
  const world = tools.protect(structuredClone(source));
  const s = world.studio;
  const roots = s && (s.plants?.length || s.marks?.some(m=>m.kind==="forest"))
    ? prepareCover(world).roots : undefined;
  const top = fieldReader(world).top;
  const soil = roots && Float64Array.from({length:roots.rows.length/rootStride},(_,i)=>
    top(Math.round(roots.rows[i*rootStride+1]!*1000),Math.round(roots.rows[i*rootStride+3]!*1000)));
  // Legacy bank-following marks may show only a continuous part of
  // their route. Freeze that interval before the base changes. Sample it
  // without sculpting so later cuts still run exactly once.
  const reaches:LayerView["reaches"]=new Map();
  if (s?.marks?.some(m=>m.followBank!==undefined)) {
    const visible=adjustedStudio({...world,edits:[]})!.marks!;
    s.marks.forEach((m,i)=>{
      if (m.followBank===undefined) return;
      const points=visible[i]!.points;
      const start=points.length ? m.points.indexOf(points[0]!) : 0;
      if (start<0) throw Error("Check the river before changing the ground.");
      reaches.set(i,{start,end:start+points.length});
    });
  }
  return {world,roots,soil,originalRows:roots?.rows,heights:new Map(),held:new Map(),reaches};
}

function centre(b: Block) {
  const p = toPlan(b.frame,b.x+b.w/2,b.z+b.d/2);
  return {x:Math.round(p.x),z:Math.round(p.z)};
}

// Names refer to the frozen selection at the start of this preview.
// No edits or streamed arrivals may be spliced into it.
export function reviewGround(before: LayerView, ground: Ground, choices: ReadonlyMap<string,HeightChoice>,
  locked: ReadonlySet<LayerName>): Review {
  if (locked.has("Ground")) throw Error("Unlock Ground first.");
  const old = before.world;
  const heights = new Map(before.heights);
  const pending=new Set(choices.keys());
  function follow(layer:LayerName,id:string,defaultMode=suggested(id)) {
    if (pending.delete(id) && !locked.has(layer)) heights.set(id,choices.get(id)!);
    return !locked.has(layer) && (heights.get(id)??defaultMode)==="follow";
  }
  const world = structuredClone(old);
  world.seed = checkedNumber(ground.seed);
  world.terrain.heightMm = ground.heightMm ?? (old.terrain.heightMm || 4000);
  // Validate the new base alone. Projected strokes deliberately stay out
  // of normalization and the saved recipe.
  normalize({...world,edits:[],studio:undefined});
  const prior = {...old,edits:[]}, next = {...world,edits:[]};
  const rise = (x:number,z:number) => hillsHeight(next,x,z)-hillsHeight(prior,x,z);
  for (const stroke of world.edits) {
    if (!follow("Sculpting","stroke:"+stroke.id)) continue;
    const [x,,z] = stroke.pointsMm[0]!, dy = rise(x,z);
    for (const p of stroke.pointsMm) p[1] += dy;
  }
  const s = world.studio;
  s?.marks?.forEach((m,i)=>{
    if (!m.facing && m.kind!=="river" && m.kind!=="pond" && m.kind!=="outcrop") {
      if (choices.has("mark:"+i)) throw Error(markLayer(m)==="Plants"
        ? "Choose the plants in this wood." : "This paint follows the surface.");
      return;
    }
    if (!follow(markLayer(m),"mark:"+i)) return;
    // Move a whole reach rigidly. Never refit its course, grade or stone slots.
    const [x,z] = m.points[0]!, dy = rise(x,z);
    for (const p of m.points) p[2] += dy;
  });
  const moved = new Set<number>();
  s?.blocks.forEach((b,i)=>{
    if (moved.has(i)) return;
    const group=connected(s,i);
    let requested:HeightChoice|undefined;
    for (const j of group) {
      moved.add(j);
      const id="block:"+j;
      if (!pending.delete(id) || locked.has("Buildings")) continue;
      if (requested && requested!==choices.get(id)) throw Error("Choose one height for the joined pieces.");
      requested=choices.get(id);
    }
    if (requested) for (const j of group) heights.set("block:"+j,requested);
    if (!follow("Buildings","block:"+i)) return;
    const {x,z} = centre(b), dy = rise(x,z);
    for (const j of group) { s.blocks[j]!.y += dy; carryLook(s.blocks[j]!, 0, dy, 0); }
  });
  function shift(layer:LayerName,kind:string,list?: (Place & {y:number})[]) {
    list?.forEach((p,i)=>{ if (follow(layer,kind+":"+i)) p.y += rise(p.x,p.z); });
  }
  shift("Game","zone",s?.zones);
  shift("Buildings","effect",s?.effects);
  s?.models?.forEach((model,i)=>shift("Buildings","model:"+i,model.poses));

  const held = new Map<string,number>(), reaches=before.reaches;
  const was = fieldReader(drawingRecipe(before));
  function anchor(layer:LayerName,id:string,p:Place & {y:number},offset?:number) {
    if (offset===undefined) {
      if (follow(layer,id)) p.y+=rise(p.x,p.z);
    } else if (!follow(layer,id,"follow")) {
      const y=before.held.get(id) ?? (was.top(p.x,p.z)+offset);
      if (!Number.isFinite(y)) throw Error("Choose a solid place to hold this height.");
      held.set(id,y);
    }
  }
  s?.lights.forEach((p,i)=>anchor("Buildings","light:"+i,p,p.aboveSoil));
  s?.signs?.forEach((p,i)=>anchor("Game","sign:"+i,p,p.soil ? p.y : undefined));
  s?.decals?.forEach((p,i)=>anchor("Buildings","decal:"+i,p,p.soil ? 0 : undefined));
  const render=drawingRecipe({world,held,reaches});
  const field=fieldReader(render), top=field.top;
  const plan = new Landscape(world.boundsMm[3]/125);
  // Read water without regenerating the forest on the new terrain.
  if (s) {
    const water = adjustedStudio(render)!;
    plan.compile({...water,marks:water.marks?.filter(m=>markLayer(m)==="Water")},[],()=>false);
  }
  const wet = (x:number,z:number,y:number) => waterHeight(plan,x,z)>y+30;
  const groups = new Map<string,Place[]>();
  function warn(words:string,x:number,z:number,target?:Target) {
    const places = groups.get(words) ?? [];
    const y=top(x,z);
    places.push({x,z,target,y:Number.isFinite(y)?y:undefined});
    groups.set(words,places);
  }
  const roots = before.roots && {...before.roots,rows:before.roots.rows.slice()};
  const soil = before.soil?.slice();
  if (roots && soil) {
    const a = roots.rows;
    for (let k=0; k<a.length; k+=rootStride) {
      const x = Math.round(a[k+1]!*1000), z = Math.round(a[k+3]!*1000);
      const y = top(x,z), first = soil[k/rootStride]!;
      if (Number.isFinite(y)) soil[k/rootStride]=y;
      if (follow("Plants","plant:"+k/rootStride) && Number.isFinite(y) && Number.isFinite(first)) {
        const oldY = a[k+2]!;
        const original = before.originalRows!;
        const shift = (Math.round(oldY*1000)+y-first-Math.round(original[k+2]!*1000))/1000;
        a[k+2] = shift ? (Math.round(oldY*1000)+y-first)/1000 : original[k+2]!;
        a[k+10] = original[k+10]! + shift;
      }
      const root = Math.round(a[k+2]!*1000);
      const plant={layer:"Plants" as const,id:"plant:"+k/rootStride};
      if (wet(x,z,root)) warn(isLow(roots.designs[a[k]!]!.kind) ? "plants under water" : "trees under water",x,z,plant);
      else if (!Number.isFinite(y) || Math.abs(root-y)>300 && Math.abs(root-y)>Math.abs(Math.round(before.roots!.rows[k+2]!*1000)-first))
        warn("plants away from the ground",x,z,plant);
    }
  }
  if (pending.size) throw Error("This selection has changed. Choose again.");
  for (const cut of world.edits) {
    if (cut.op!=="dig" || cut.profile) continue;
    for (const [x,y,z] of cut.pointsMm) {
      if (was(x,y,z)>0 && field(x,y,z)<=0) {
        warn("The way through is blocked here",x,z,{layer:"Sculpting",id:"stroke:"+cut.id});
        break;
      }
      if (was.top(x,z)>y+250 && top(x,z)<=y+250) {
        warn("The cave opens to the sky here",x,z,{layer:"Sculpting",id:"stroke:"+cut.id});
        break;
      }
    }
  }
  s?.zones?.forEach((p,i)=>{
    const door=p.kind==="door"||p.kind==="portal"||p.kind==="bitportal";
    if (top(p.x,p.z)>=p.y+(door?300:p.h)) warn(door?"Ground blocks the door":"The ground covers a game area here",
      p.x,p.z,{layer:"Game",id:"zone:"+i});
  });
  s?.blocks.forEach((b,i)=>{
    const room:Target={layer:"Buildings",id:"block:"+i};
    const {x,z}=centre(b), y=top(x,z), floor=b.y-(b.steps??b.base??50);
    if(b.type==="room") {
      const face=b.door??"+Z";
      const door=toPlan(b.frame,b.x+(face==="-X"?0:face==="+X"?b.w:b.w/2),
        b.z+(face==="-Z"?0:face==="+Z"?b.d:b.d/2));
      const u=Math.round(door.x),v=Math.round(door.z);
      if(top(u,v)>b.y+300){
        warn("Ground blocks the door",u,v,room);
        return;
      }
    }
    if (wet(x,z,floor)) warn("Water reaches the floor here",x,z,room);
    else if (!Number.isFinite(y) || y<floor-300) warn("The floor hangs above the ground here",x,z,room);
    else if (y>floor+300) warn("The ground comes through the floor here",x,z,room);
  });
  for (const [i,m] of (render.studio?.marks??[]).entries()) {
    if (m.kind==="river" || m.kind==="pond") {
      for (const [x,z,h] of m.points) {
        if (top(x,z)>h+50) { warn("The water is covered here",x,z,{layer:"Water",id:"mark:"+i}); break; }
        if (top(x,z)<h-(m.depth??350)-600) { warn("The water hangs above the ground here",x,z,{layer:"Water",id:"mark:"+i}); break; }
      }
    }
    if (m.kind!=="road") continue;
    // Check between sparse controls too. One warning per failing reach.
    for (let i=1;i<m.points.length;i++) {
      const [a,b]=m.points[i-1]!, [u,v]=m.points[i]!;
      const length=Math.hypot(a-u,b-v), count=Math.ceil(length/1000);
      let last=top(a,b);
      for (let j=1;j<=count;j++) {
        const x=Math.round(a+(u-a)*j/count), z=Math.round(b+(v-b)*j/count), y=top(x,z);
        if (wet(x,z,y)) { warn("The road goes under water here",x,z); break; }
        if (!Number.isFinite(y) || Math.abs(y-last)>.25*length/count) {
          warn("The road climbs too steeply here",x,z); break;
        }
        last=y;
      }
    }
  }
  const entry = s?.entities?.[0] ?? defaultEntrance;
  const arrival = checkArrival(entry,{height:top,water:(x,z)=>waterHeight(plan,x,z),clear:()=>true},
    world.boundsMm[3],world.boundsMm[1],world.boundsMm[4]);
  for (const spot of arrival.spots) if (spot.issue) warn("Check the way in here",spot.x,spot.z);
  // Check editor bounds after a requested lift. Never silently clamp a
  // point, change its order or accept only part of a connected building.
  const edits = world.edits.map(({reliefSeed,...s}:Partial<LayerStroke>)=>s);
  normalize({...world,edits});
  const concerns = Array.from(groups,([words,places])=>({
    words:/^(trees|plants) /.test(words) ? places.length+" "+(places.length===1 ? words.replace("s "," ") : words) : words,
    places,
  }));
  const rank=(c:Concern)=>c.words==="Ground blocks the door"?0:
    c.places[0]!.target?.layer==="Buildings"?1:c.places[0]!.target?.layer==="Water"?2:c.places[0]!.target?3:4;
  concerns.sort((a,b)=>rank(a)-rank(b));
  return {view:{world,roots,soil,originalRows:before.originalRows,heights,held,reaches}, concerns};
}
