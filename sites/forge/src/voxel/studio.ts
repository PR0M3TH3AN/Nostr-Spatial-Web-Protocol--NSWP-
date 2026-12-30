import { freeShape, readShape, SHAPE_HIGH, type FreeShape } from "./free-shapes.js";
import { readVans,type Van } from "../van-placement.js";
import { readFit } from "../far-switch.js";
import {readFloors,levels,type Storeys} from "./storeys.js";
import {readPlaced,compileDetails,type Placement} from "./placed.js";
import {readFittings,type Fitting} from "./fittings.js";
import {readCuts,type FaceCut} from "./face-cuts.js";
import { places, placesLimit, readSow, type Sow } from "../sown.js";
import type { Flare } from "./mouths.js";
import { isLow, isSpecies, type Species, maxScale } from "../flora.js";
import {entrance,readEntrance,readGone,readOpenings,stairWidth,type Host,type Opening} from "./openings.js";
import {architecture} from "./architecture.js";
import {checkRows} from "./skin-rows.js";
import {readLook,readSkins,type Look,type Skin} from "./skins.js";
import {readLoft,type Loft} from "./inn.js";
import { pondBounds } from "./pond.js";
import {largeLimits,checkRegions} from "../regional-budget.js";
import {readMotion, type Motion} from "../motion.js";
import {growth,specimenLimit,type Growth} from "../growth.js";
import {roadSettings,type Road} from "../road-data.js";
import {readAssets,fitBodies,type Asset} from "../studio-assets.js";
import {surfaces3D} from "../geology.js";
import {chrRead,type ChrAnchor} from "../character-level-data.js";
import { readScenes, readPeople, type Kept } from "../story-data.js";
import {readRanger,type Ranger} from "../ranger.js";
import {readRules,type PlayRule} from "../play-rules.js";
import {readInputs,type Inputs} from "../input-map.js";
import {decodeGameLayout,type GameLayout} from "../../../../packages/sdk/src/ui/game-layout.js";
import {apron} from "./basins.js";
import {climate,type Climate} from "../environment.js";
import {ownWaters,type OwnWater} from "../own-waters.js";
import {sites,type Site} from "../fx-data.js";
import {decals,type Decal} from "../decal-data.js";
import {zones,type Zone} from "../zones.js";
import {signs,type Sign} from "../signs.js";
import { entities, type Entity } from "../entities.js";
import { visitorPolicy, type Policy } from "../policy.js";
import { normalize, type Recipe } from "./recipe.js";
import { endpoints, stairCount, validateSketch, type Sketch } from "./sketch.js";
import { onTallMaps, usual } from "../heights.js";
import { boundsOK, samePlane, toPlan, validateFrame, type Frame } from "./frame.js";
import { links, sockets, type Joint } from "./joints.js";
import {windSettings,windSounds,type WindSettings,type WindSounds} from "../wind-settings.js";
import {day,type Day} from "../environment.js";
import { forms, profiles, type Profile, paint, type Paint } from "../catalog.js";

/** Optional, canonical extension. Older recipes without a layout keep their original hash. All lengths in mm. */
export type Brush = "room" | "wall" | "floor";
export type Finish = "gray" | "orange";
export const faces = ["+Z", "-X", "-Z", "+X"] as const;
export type Face = (typeof faces)[number];
export interface Block {
  floors?: Storeys;
  loft?: Loft;
  openings?: Opening[];
  /** The entrance's own top (format 52). */
  doorTop?: "round"|"pointed"; doorRise?: number;
  /** Walls taken out of a room (see `readGone`). */
  gone?: Host[];
  /** Materials of single walls, the floor or the ceiling (see `readSkins`). */
  skins?: Skin[];
  /** A pattern of its own on the whole piece (see `readLook`). */
  look?: Look;
  fittings?: Fitting[];
  placed?: Placement[];
  cuts?: FaceCut[];
  frame?: Frame;
  sketch?: Sketch;
  cladding?: "boards" | "stone" | "panels";
  door?: Face;
  /** The size of the entrance in mm where it isn't the standard one (see `readEntrance`). */
  doorWidth?: number;
  doorHeight?: number;
  steps?: number;
  base?: number;
  /** Editable width of the grading zone around a room, in mm. */
  blend?: number;
  profile?: Profile;
  openingProfile?: Profile; // window dimensions retained across kit changes
  roof?: true;
  roofStyle?: 'gable' | 'hip' | 'shed' | 'flat';
  roofPitch?: number; // rise per 100 units of full span
  windows?: true;
  trim?: true;
  tint?: number;
  type: Brush | "shape";
  /** Only on a "shape": what it is (free-shapes.ts). */
  shape?: FreeShape;
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  h: number;
  thickness: number;
  finish: Finish;
}
export interface Lamp {
  aboveSoil?: number;
  x: number;
  y: number;
  z: number;
  power: number;
  range: number;
  color: number;
}
export const specimenKey=(p:Plant)=>(p.origin?.[0]??p.x)*1048576+(p.origin?.[1]??p.z);
export type Plant = { origin?:[number,number]; lift?:number; turn?:number; detached?:true; form?:Growth; kind:Species; x:number; z:number; scale?:number };
export const MAX_TREES=3072, MAX_GRASS=16384;
function plants(input:Plant[]|undefined,half:number){
  if(input===undefined)return;
  const large=half===320000;
  const treeLimit=large?largeLimits.trees:MAX_TREES, grassLimit=large?largeLimits.grass:MAX_GRASS;
  if(!Array.isArray(input) || input.length>treeLimit+grassLimit) throw Error("Too many plantings.");
  let trees=0,grass=0,unique=0;
  const out=input.map(({kind,x,z,scale,form,detached,origin,lift,turn})=>{
    if (!isSpecies(kind)) throw Error("Unknown plant.");
    if(isLow(kind)) grass++; else trees++;
    if(detached!==undefined&&(detached!==true||!form))throw Error("Invalid detached plant.");
    if(form!==undefined&&++unique>specimenLimit)throw Error("Up to eight unique plants per world.");
    if((origin!==undefined || (lift!==undefined && lift!==0) || (turn!==undefined && turn!==0)) && !form)throw Error("Select one plant before posing it.");
    if(origin!==undefined && (!Array.isArray(origin)||origin.length!==2))throw Error("Invalid plant origin.");
    return {kind,...(origin?{origin:[n(origin[0],-half,half),n(origin[1],-half,half)] as [number,number]}:{}),
      ...(lift!==undefined&&lift!==0?{lift:n(lift,-5000,5000)}:{}),
      ...(turn!==undefined&&turn!==0?{turn:n(turn,0,359)}:{}),...(detached?{detached:true as const}:{}),...(form!==undefined?{form:growth(form,kind)}:{}),...(scale===undefined || scale===100 ? {} : {scale:n(scale,form?1:20,maxScale)}),x:n(x,-half,half),z:n(z,-half,half)};
  });
  if(trees>treeLimit || grass>grassLimit) throw Error("Up to "+treeLimit+" trees and "+grassLimit+" grass patches.");
  if(trees>MAX_TREES)checkRegions(out.filter(p=>!isLow(p.kind)),MAX_TREES,"trees");
  if(grass>MAX_GRASS)checkRegions(out.filter(p=>isLow(p.kind)),MAX_GRASS,"grass patches");
  return out.length?out:undefined;
}
export interface Backdrop {
  fit?: true;
  source: Recipe;
  scale: number;
  yaw: number;
  x: number;
  y: number;
  z: number;
}

// Only one scenery layer. Check this before descending, including for hostile imports.
function scenery(v: Backdrop): Backdrop {
  if (!v?.source || v.source.studio?.backdrop !== undefined) throw Error("Nested skyboxes are not supported.");
  return { source: normalize(v.source), scale: n(v.scale, 4, 12), yaw: n(v.yaw, 0, 359),
    x: n(v.x, -16000, 16000), y: n(v.y, -8000, 24000), z: n(v.z, -16000, 16000), ...readFit(v.fit) };
}

// Points are X,Z,Y. The last coordinate is a water level or paint contact in mm.
export const layers = ["pond","river","drain","grass","soil","rock","sand","mineral","restore","forest","clear","grow","shrink","road","unroad","region","outcrop"] as const;
export type Layer = typeof layers[number];
// Relative density of oak, pine, fern and grass. Missing means the original edge/shade ecology.
export type ForestMix = [number, number, number, number];
export type RockEdit = {id:number;x?:number;z?:number;scale?:number;hide?:true};
export const stoneTypes=["granite","slate","basalt","sandstone","rounded"] as const;
export type StoneType=typeof stoneTypes[number];
export type Formation={stone:StoneType;rise:number;density:number;seed:number};
export type Falls = {
  stone?:StoneType;
  layer?:true; style?:"silk"|"torrent"|"braid"; rocks?:number; seed?:number; rate?:number;
  edits?:RockEdit[];
};
function readFalls(m:Mark,half:number):Falls|undefined {
  const f=m.falls;
  if(f===undefined)return;
  if(!f || typeof f!=="object" || Array.isArray(f) || m.kind!=="river" ||
    (f.stone!==undefined&&!stoneTypes.includes(f.stone)) ||
    (f.layer!==undefined && (f.layer!==true || m.points.length<2)) ||
    (f.style!==undefined && !["silk","torrent","braid"].includes(f.style)))
    throw Error("Invalid waterfall settings.");
  const seen=new Set<number>();
  if(f.edits!==undefined && (!Array.isArray(f.edits)||f.edits.length>256)) throw Error("Too many waterfall rock edits.");
  const edits=f.edits?.map((e):RockEdit=>{
    const id=n(e.id,0,255);
    if(seen.has(id) || (e.hide!==undefined && e.hide!==true) || (e.x===undefined)!==(e.z===undefined))
      throw Error("Invalid waterfall rock edit.");
    seen.add(id);
    if(e.hide)return {id,hide:true};
    return {id,...(e.x===undefined?{}:{x:n(e.x,-half,half),z:n(e.z!,-half,half)}),
      ...(e.scale===undefined?{}:{scale:n(e.scale,25,300)})};
  }).sort((a,b)=>a.id-b.id);
  return {...(f.stone?{stone:f.stone}:{}),...(f.layer?{layer:true}:{}),style:f.style??"braid",rocks:n(f.rocks??0,0,100),
    seed:n(f.seed??1,0,65535),rate:n(f.rate??100,10,250),...(edits?.length?{edits}:{})};
}

// Terrain edit ID at which this watercourse was drawn. Absent on older maps.
export type Mark = {
  formation?:Formation;
  /** Generated channel freeboard in mm when the route differs from its seed. */
  followBank?:number;
  /** A river that opens where it meets a lake or the sea (format 17). One without it keeps the width it was painted with.
   * 2: a pond that opens into the water it touches, and builds no bank there (format 49). */
  joins?:true|2;
  /** How far such a pond's bank may slope up into the hillside, in mm. */
  bank?:number;
  /** A wood of any plants, grown from a rule (format 21). `scale` is then in percent of a real plant. */
  sow?:Sow;
  /** Where it opens, worked out from the other water each time. Never saved. */
  flare?:Flare[];
  enclosed?:true;/** Region strokes: the ground layer set painted, 1–3, or 0 for the world's own (world format 1). */set?:number;falls?:Falls;after?:number;mix?:ForestMix;/** Forests: scale is in percent of a real plant. Older ones count from the small sizes. */real?:true;fringe?:number;road?:Road;kind:Layer; radius:number; points:[number,number,number][]; facing?:number[]; softness?:number; scale?:number;natural?:true;depth?:number};
function marks(input:Mark[]|undefined,half:number){
  if(input===undefined)return;
  if(!Array.isArray(input)||input.length>512) throw Error("Up to 512 landscape strokes.");
  let budget=0, followers=0;
  const list=input.map((m):Mark=>{
    if(!layers.includes(m.kind)||!Array.isArray(m.points)||!m.points.length||m.points.length>96)throw Error("Invalid landscape stroke.");
    if(m.fringe!==undefined&&m.kind!=="forest")throw Error("Unexpected forest edge.");
    if(m.real!==undefined&&(m.real!==true||m.kind!=="forest"))throw Error("Invalid plant size.");
    if(m.sow!==undefined&&(m.kind!=="forest"||m.mix!==undefined||m.real!==undefined))throw Error("Invalid planted area.");
    let mix:ForestMix|undefined;
    if(m.mix!==undefined){
      if(m.kind!=="forest"||!Array.isArray(m.mix)||m.mix.length!==4)throw Error("Invalid forest mix.");
      mix=[n(m.mix[0],0,100),n(m.mix[1],0,100),n(m.mix[2],0,100),n(m.mix[3],0,100)];
      if(!mix.some(Boolean))throw Error("A forest needs at least one species.");
    }
    if(m.joins!==undefined && !(m.joins===true && m.kind==="river" || m.joins===2 && (m.kind==="river" || m.kind==="pond" && m.natural)))throw Error("Unexpected river setting.");
    if(m.bank!==undefined && !(m.joins===2 && m.kind==="pond"))throw Error("Unexpected bank.");
    const falls=readFalls(m,half);
    const radius=n(m.radius,250,1_000_000);
    const points=m.points.map((p):[number,number,number]=>{
      if(!Array.isArray(p)||p.length!==3)throw Error("Bad landscape point.");
      const widePaint=(m.facing!==undefined||m.kind==="outcrop"||m.kind==="pond"||m.kind==="river") && half>=160000;
      return [n(p[0],-half,half),n(p[1],-half,half),widePaint?n(p[2],-128000,384000):n(p[2],-8000,24000)];
    });
    if(m.kind==="outcrop" || m.formation!==undefined){
      const a=m.formation;
      if(m.kind!=="outcrop" || !a || !stoneTypes.includes(a.stone) || m.facing!==undefined || m.road!==undefined || m.enclosed!==undefined || m.set!==undefined ||
        m.natural!==undefined || m.after!==undefined || m.followBank!==undefined || m.softness!==undefined || m.depth!==undefined)
        throw Error("Invalid outcrop.");
      return {kind:m.kind,radius,points,formation:{stone:a.stone,rise:n(a.rise,20,800),density:n(a.density,1,100),seed:n(a.seed,0,65535)}};
    }
    if(m.enclosed!==undefined){
      const last=points.at(-1)!;
      if(m.enclosed!==true||m.kind!=="pond"||!m.natural||points.length<4||last[0]!==points[0][0]||last[1]!==points[0][1])
        throw Error("Trace a closed pond.");
      const [x,z,u,v]=pondBounds(points);
      const area=points.slice(1).reduce((sum,[a,b],i)=>sum+points[i][0]*b-points[i][1]*a,0);
      if(Math.abs(area)<500000)throw Error("Trace a wider pond without doubling back.");
      if(Math.max(-x,-z,u,v)+radius+250>half)throw Error("Leave space for the pond bank inside the map.");
      budget+=(u-x+2*radius)*(v-z+2*radius);
    }
    if(m.after!==undefined && m.kind!=="pond" && m.kind!=="river")throw Error("Unexpected river history.");
    if(m.followBank!==undefined && (++followers>6 || !m.natural || m.after!==0 || m.enclosed || falls?.layer ||
       (m.kind==="pond" ? points.length!==1 : m.kind!=="river" || points.length<2 || points.length>81)))
      throw Error("Invalid generated channel.");
    const history=m.after===undefined?{}:{after:n(m.after,0,Number.MAX_SAFE_INTEGER),
      ...(m.followBank===undefined?{}:{followBank:n(m.followBank,120,293)})};
    if(m.natural!==undefined && (m.natural!==true || (m.kind!=="pond"&&m.kind!=="river")))throw Error("Invalid bank profile.");
    if(m.kind==="pond"&&points.some(p=>p[2]!==points[0][2]))throw Error("A pond needs one level.");
    if(m.kind==="river"&&points.some((p,i)=>i>0&&p[2]>points[i-1][2]))throw Error("A river must flow downhill.");
    if(m.road!==undefined&&m.kind!=="road")throw Error("Unexpected road settings.");
    const road=m.kind==="road"?roadSettings(m.road):undefined;
    const width=2*(radius+apron(m)+(road?.walk??0))+500;
    for(let i=0;i<points.length;i++){
      const [x,z]=points[i], [u,v]=points[Math.max(0,i-1)];
      budget+=Math.min(half*2+500,width+Math.abs(x-u))*Math.min(half*2+500,width+Math.abs(z-v));
    }
    if(budget>(half===32000?96_000_000_000:256_000_000_000))throw Error("Landscape brush budget reached. Undo a stroke.");
    if(m.set!==undefined&&m.kind!=="region")throw Error("Unexpected ground layer set.");
    if(m.kind==="region"){
      if(m.facing!==undefined)throw Error("Invalid ground layer stroke.");
      return {kind:m.kind,radius,points,set:n(m.set!,0,3),softness:n(m.softness??50,0,100)};
    }
    if(m.facing!==undefined){
      if(!surfaces3D.some(k=>m.kind===k)||!Array.isArray(m.facing)||m.facing.length!==points.length)throw Error("Invalid surface stroke.");
      return {kind:m.kind,radius,points,softness:n(m.softness!,0,100),facing:m.facing.map(f=>n(f,0,5))};
    }
    if(m.kind==="mineral"||m.softness!==undefined)throw Error("Missing paint surface.");
    return {kind:m.kind,radius,points,...(m.enclosed?{enclosed:true as const}:{}),...history,...(m.joins?{joins:m.joins}:{}),...(m.bank===undefined?{}:{bank:n(m.bank,500,24000)}),...(falls?{falls}:{}),...(road?{road}:{}),...(m.kind==="pond"||m.kind==="river"?{depth:n(m.depth??350,100,3000),...(m.natural?{natural:true as const}:{})}:{}),...(m.kind==="forest"?{...(m.fringe===undefined?{}:{fringe:n(m.fringe,0,100)}),scale:n(m.scale??100,20,250),...(m.real?{real:true as const}:{}),...(mix?{mix}:{}),...(m.sow===undefined?{}:{sow:readSow(m.sow)})}:{})};
  });
  if(list.reduce((sum,m)=>sum+(m.sow?places(m):0),0)>placesLimit)throw Error("Too much planted at once. Paint a smaller area, or fewer grasses.");
  return list.length?list:undefined;
}
export interface Studio {
  vans?:Van[];
  entities?: Entity[];
  signs?:Sign[];
  models?:Asset[];
  effects?:Site[];
  decals?:Decal[];
  zones?:Zone[];
  visitors?: Policy;
  motion?: Motion;
  inputs?: Inputs;
  rules?: PlayRule[];
  game?: GameLayout;
  cast?: ChrAnchor[];
  /** What they say, and who they are: name and voice (world format 58). */
  scenes?: Kept[];
  people?: Kept[];
  ranger?: Ranger;
  dive?: number; // Channel of refill stations, independent of meter visibility.
  wind?:WindSettings;
  sounds?:WindSounds;
  sea?:number;
  ocean?:true;
  /** Waters with settings of their own (world format 18). */
  waters?:OwnWater[];
  marks?: Mark[];
  backdrop?: Backdrop;
  plants?: Plant[];
  paint?: Paint;
  joints?: Joint[];
  blocks: Block[];
  lights: Lamp[];
  atmosphere?: Day;
  /**
   * What a builder chose instead of the deep light with its shadows (world format 19): `soft`, the light of before the
   * stronger sun, or `bare`, the deep light without shadows.
   */
  light?: "soft" | "bare";
  climate?:Climate;
  sky: number;
  fill: number;
  sun: number;
  azimuth: number;
  elevation: number;
  surface: Finish | "natural";
}
export const MAX_BLOCKS = 256,
  MAX_LIGHTS = 4, // shader slots, independent of authored light count
  REGION_LIGHTS = 24;
export const studio = (): Studio => ({
  blocks: [],
  lights: [],
  sky: 0x637184,
  fill: 115,
  sun: 195,
  azimuth: 45,
  elevation: 50,
  surface: "gray",
});

function n(x: number, min: number, max: number) {
  if (!Number.isSafeInteger(x) || x < min || x > max) throw Error("Layout parameter outside the editor limits.");
  return x || 0;
}
function finish(f: Finish) {
  if (f !== "gray" && f !== "orange") throw Error("Unknown material.");
  return f;
}
function chosenLight(v: unknown): "soft" | "bare" {
  if (v !== "soft" && v !== "bare") throw Error("Invalid light.");
  return v;
}
export function layout(input: unknown,half=32000,tall=false): Studio {
  // Only recipes with a landscape layer extend the vertical domain.
  // Lights and architecture move into that domain without growing the
  // reach of a source, the dimensions of a room or the size of a footing.
  if (tall && half!==160000 && half!==320000) throw Error("Unsupported landscape height.");
  const at=tall ? onTallMaps : usual, bottom=at.low, top=at.high;
  const point=(o:Block|Lamp,extent=half)=>({
    x:n(o.x,-extent,extent), y:n(o.y,bottom,top), z:n(o.z,-extent,extent)
  });
  const s = input as Studio;
  if(s?.ocean!==undefined && (s.ocean!==true || s.sea===undefined))throw Error("Infinite ocean needs a water level.");
  const large=half===320000;
  if (!s || !Array.isArray(s.blocks) || s.blocks.length > (large?largeLimits.blocks:MAX_BLOCKS) ||
    !Array.isArray(s.lights) || s.lights.length > (large?largeLimits.lights:REGION_LIGHTS))
    throw Error("Layout exceeds the editor limits.");
  const lights = s.lights.map((l) => ({
    ...point(l),
    ...(l.aboveSoil===undefined ? {} : {aboveSoil:n(l.aboveSoil,-32000,32000)}),
    color: n(l.color, 0, 0xffffff),
    power: n(l.power, 0, 300),
    range: n(l.range, 500, 24000),
  }));
  const blocks = s.blocks.map((b) => {
    const type = b.type;
    if (type !== "room" && type !== "wall" && type !== "floor" && type !== "shape") throw Error("Unknown brush.");
    if ((type === "shape") !== (b.shape !== undefined) || type === "shape" && (b.sketch || b.cladding)) throw Error("Unknown shape.");
    if (b.cladding!==undefined && !["boards","stone","panels"].includes(b.cladding)) throw Error("Unknown cladding.");
    const frame = validateFrame(b,half);
    const p = point(b,frame ? 4*half : half),
      w = n(b.w, 100, frame ? 91000 : 64000),
      d = n(b.d, 100, frame ? 91000 : 64000),
      h = n(b.h, 100, type === "shape" ? SHAPE_HIGH : 12000),
      thickness = n(b.thickness, 100, MOST_THICK);
    if ((!b.sketch && !boundsOK(frame,p.x,p.z,w,d,half)) || p.y + h > top || (type === "room" && (w < 3000 || d < 3000 || h < 2500)))
      throw Error("Keep the brush inside the map. Rooms need at least 3 × 3 m.");
    if (tall && type==="room" && p.y-thickness<bottom) throw Error("Raise the room floor.");
    if (b.door !== undefined && (type !== "room" || !faces.includes(b.door))) throw Error("Unsupported doorway.");
    if ([b.profile,b.openingProfile,b.roof,b.windows,b.trim,b.steps,b.base,b.blend].some(v => v !== undefined) && type !== "room")
      throw Error("Architecture needs a room.");
    if (b.openingProfile !== undefined && !profiles.includes(b.openingProfile)) throw Error("Unknown window dimensions.");
    if (b.profile !== undefined && !profiles.includes(b.profile)) throw Error("Unknown architecture.");
    for (const flag of [b.roof,b.windows,b.trim])
      if (flag !== undefined && flag !== true) throw Error("Unknown room option.");
    if (b.roofStyle !== undefined || b.roofPitch !== undefined) {
      if (!b.roof || !roofStyles.includes(b.roofStyle!)) throw Error("Choose a valid roof for the room.");
      if (b.roofPitch !== undefined) n(b.roofPitch, 5, 60);
    }
    if (b.roof && p.y + h + roofHeight(b) > top) throw Error("Lower the roof to fit the map.");
    const doorway=readEntrance(b);
    if (b.steps !== undefined) {
      const wide = stairWidth(b);
      const run = stairCount(n(b.steps, 100, 3000)) * 320;
      const side = b.door ?? "+Z";
      const across = side.endsWith("X");
      const x = across ? p.x + (side === "+X" ? w : -run) : p.x + w/2-wide/2;
      const z = across ? p.z+d/2-wide/2 : p.z + (side === "+Z" ? d : -run);
      if ((!b.sketch && !boundsOK(frame,x,z,across ? run : wide,across ? wide : run,half)) || p.y - b.steps < bottom) throw Error("Keep the stairs inside the map.");
    }
    const openings=readOpenings(b), gone=readGone(b), skins=readSkins(b), look=readLook(b), cuts=readCuts(b), fittings=readFittings(b), placed=readPlaced(b);
    const sketch=b.sketch===undefined ? undefined : validateSketch(b,half,tall);
    const shape=type==="shape" ? readShape({ ...p, w, d, h },b.shape) : undefined;
    if (shape) {
      // Leaning, it reaches out of its box.
      const { box: r }=freeShape({ ...p, w, d, h },shape);
      if (!boundsOK(frame,r.x,r.z,r.w,r.d,half) || r.y < bottom || r.y+r.h > top) throw Error("Keep the shape inside the map.");
    }
    return { ...p, type, w, d, h, thickness, finish: finish(b.finish),
      ...(shape ? { shape } : {}),
      ...(b.cladding ? { cladding:b.cladding } : {}),
      ...(b.floors!==undefined?{floors:readFloors(b,bottom,top-roofHeight(b))}:{}),
      ...(b.loft!==undefined?{loft:readLoft(b)}:{}),
      ...(sketch ? { sketch } : {}),
      ...(openings ? { openings } : {}),
      ...(gone ? { gone } : {}),
      ...(fittings ? { fittings } : {}),
      ...(placed ? { placed } : {}),
      ...(cuts ? { cuts } : {}),
      ...(skins ? { skins } : {}),
      ...(look ? { look } : {}),
      ...(frame ? { frame } : {}),
      ...(b.openingProfile ? {openingProfile:b.openingProfile} : {}),
      ...(b.profile ? { profile: b.profile } : {}),
      ...(b.roofStyle ? {roofStyle:b.roofStyle} : {}),
      ...(b.roofPitch !== undefined ? {roofPitch:b.roofPitch} : {}),
      ...(b.roof ? { roof: true as const } : {}),
      ...(b.windows ? { windows: true as const } : {}),
      ...(b.trim ? { trim: true as const } : {}),
      ...(b.blend !== undefined ? { blend: n(b.blend, 250, 4000) } : {}),
      ...(b.base !== undefined ? { base: n(b.base, 100, Math.min(12000, p.y - bottom)) } : {}),
      ...(b.steps !== undefined ? { steps: b.steps } : {}),
      ...(b.tint !== undefined ? { tint: n(b.tint, 0, 0xffffff) } : {}),
      ...(b.door && b.door !== "+Z" ? { door: b.door } : {}),
      ...doorway };
  });
  checkRows(blocks);
  const joints = links(blocks, s.joints);
  const combined=[...lights,...compileDetails(blocks,joints).lamps];
  if(combined.length>(large?largeLimits.lights:REGION_LIGHTS))throw Error("Light limit reached. Remove a lamp first.");
  checkRegions(combined,REGION_LIGHTS,"lights");
  if(blocks.some(b=>(b.floors||b.openings||b.cuts||b.fittings||b.placed)&&!b.sketch)){
    const ports=sockets(blocks,joints);
    blocks.forEach((b,i)=>{if((b.floors||b.openings||b.cuts||b.fittings||b.placed)&&!b.sketch)architecture(b,ports[i]);});
  }
  if(blocks.reduce((n,b)=>n+levels(b),0)>MAX_BLOCKS){
    if(blocks.length>MAX_BLOCKS&&joints?.length)throw Error("Connected buildings currently support up to 256 brushes per map.");
    // Preserve the original renderer and collider work bound. A simple
    // wall uses one instance, a standard room uses seven, a decorated room
    // reserves all 80 parts. Traced geometry has a separate mesh budget.
    let score=0, sketches=0;
    for(const b of blocks){
      if(b.sketch)sketches++;
      else score+=b.type!=="room"?1:b.roof||b.trim||b.windows||b.steps||b.base||b.loft||b.floors||b.openings||b.cuts||b.fittings||b.placed||b.gone?80*levels(b):7;
    }
    if(score>MAX_BLOCKS*80||sketches>MAX_BLOCKS)
      throw Error("Building detail budget reached. Simplify some rooms or traced brushes.");
    checkRegions(blocks.map(b=>{
      let left=Infinity,right=-Infinity,front=Infinity,back=-Infinity;
      for(const [u,v] of b.sketch?.points??[[0,0],[0,b.d],[b.w,b.d],[b.w,0]]){
        const p=toPlan(b.frame,b.x+u,b.z+v);
        left=Math.min(left,Math.floor(p.x)); right=Math.max(right,Math.ceil(p.x));
        front=Math.min(front,Math.floor(p.z)); back=Math.max(back,Math.ceil(p.z));
      }
      return {x:(left+right)/2,z:(front+back)/2};
    }),MAX_BLOCKS,"building brushes");
  }
  const models=s.models===undefined?undefined:readAssets(s.models,half,false,at);
  const palette=s.paint!==undefined?paint(s.paint):undefined;
  const rules=s.rules===undefined?undefined:readRules(s.rules);
  const effects=sites(s.effects,half,s.effects&&s.effects.length>24?{...s,models,rules,paint:palette}:undefined,at);
  if (effects) fitBodies(effects, models, at);
  for(const {studioFace: face} of effects??[]) if(face){
    const asset=models?.find(a=>a.hash===face.hash);
    if(!asset?.poses[face.copy] || !asset.model.parts.some(p=>p.id===face.part))
      throw Error("Missing Studio paint surface.");
  }
  const stickers=decals(s.decals,at);
  const placed=entities(s.entities,at),panels=signs(s.signs,at),volumes=zones(s.zones,at);
  const planting=plants(s.plants,half), strokes=marks(s.marks,half);
  const waters=s.waters===undefined?undefined:ownWaters(s.waters,half);
  // Asset and entity readers accept all world sizes. Keep legacy worlds bounded.
  for(const group of [stickers,placed,panels,volumes,effects,...(models??[]).map(m=>m.poses)]) {
    for(const p of group??[]) if(Math.max(Math.abs(p.x),Math.abs(p.z))>half)
      throw Error("Place the object inside the map.");
  }
  const inputs=s.inputs===undefined?undefined:readInputs(s.inputs);
  const scenes=readScenes(s.scenes),people=readPeople(s.people);
  if(panels?.some(p=>p.input&&!inputs?.[p.input]))throw Error("Assign a world action to this button.");
  return {
    ...(s.vans===undefined?{}:{vans:readVans(s.vans,half,bottom,top)}),
    ...(models?{models}:{}),
    ...(placed ? {entities:placed} : {}),
    ...(volumes?{zones:volumes}:{}),
    ...(effects?{effects}:{}),
    ...(stickers?{decals:stickers}:{}),
    ...(panels?{signs:panels}:{}),
    ...(s.backdrop !== undefined ? { backdrop: scenery(s.backdrop) } : {}),
    ...(inputs ? {inputs} : {}),
    ...(rules ? {rules} : {}),
    ...(s.game !== undefined ? {game:decodeGameLayout(s.game)} : {}),
    ...(s.cast !== undefined ? {cast:chrRead(s.cast,half)} : {}),
    ...(scenes ? {scenes} : {}),
    ...(people ? {people} : {}),
    ...(s.ranger !== undefined ? {ranger:readRanger(s.ranger)} : {}),
    ...(s.dive !== undefined ? {dive:n(s.dive,1,16)} : {}),
    ...(s.motion !== undefined ? {motion:readMotion(s.motion)} : {}),
    ...(s.visitors !== undefined ? { visitors: visitorPolicy(s.visitors) } : {}),
    ...(s.wind!==undefined ? {wind:windSettings(s.wind)} : {}),
    ...(s.sounds!==undefined ? {sounds:windSounds(s.sounds)} : {}),
    ...(s.ocean?{ocean:true as const}:{}),
    ...(s.sea!==undefined ? {sea:n(s.sea,half>=160000?-128000:-8000,half>=160000?384000:24000)} : {}),
    ...(waters ? {waters} : {}),
    ...(strokes ? {marks:strokes} : {}),
    ...(planting ? {plants:planting} : {}),
    ...(joints ? { joints } : {}),
    blocks,
    lights,
    ...(palette ? { paint: palette } : {}),
    ...(s.climate!==undefined?{climate:climate(s.climate)}:{}),
    ...(s.atmosphere!==undefined?{atmosphere:day(s.atmosphere)}:{}),
    ...(s.light!==undefined?{light:chosenLight(s.light)}:{}),
    sky: n(s.sky, 0, 0xffffff),
    fill: n(s.fill, 0, 400),
    sun: n(s.sun, 0, 600),
    azimuth: n(s.azimuth, 0, 359),
    elevation: n(s.elevation, 0, 90),
    surface: s.surface === "natural" ? "natural" : finish(s.surface),
  };
}

export const roofStyles = ["flat", "gable", "hip", "shed"] as const;
export function roofHeight(b: Block) {
  const pitch = b.roofStyle === "flat" ? 0 : b.roofStyle ? (b.roofPitch ?? 25)/100 : forms[b.profile ?? "civic"].pitch;
  return 180 + Math.min(3000, Math.round(Math.min(b.w, b.d) * pitch));
}
export { stairCount };

/** A room is a single editable brush with a floor, three walls and a split fourth wall with its entrance. */
export function pieces(b: Block) {
  if (b.type !== "room") return [b];
  const { x, y, z, h, thickness: t } = b;
  const across = b.door === "+X" || b.door === "-X";
  const w = across ? b.d : b.w, d = across ? b.w : b.d;
  const door = entrance(b), side = (w - door.width) / 2;
  return [
    [x, y - t, z, w, t, d],
    [x, y, z, w, h, t],
    [x, y, z + t, t, h, d - 2 * t],
    [x + w - t, y, z + t, t, h, d - 2 * t],
    [x, y, z + d - t, side, h, t],
    [x + w - side, y, z + d - t, side, h, t],
    [x + side, y + door.height, z + d - t, door.width, h - door.height, t],
  ].map(([u, y, v, width, h, depth]) => {
    if (b.door === "-X" || b.door === "-Z") v = z + d - (v - z) - depth;
    return across
      ? { ...b, x: x + (v - z), y, z: z + (u - x), w: depth, h, d: width }
      : { ...b, x: u, y, z: v, w: width, h, d: depth };
  });
}

/** Only infer from an unambiguous, level approach. Never rewrite a neighbour.
 * Keep the opening free of head-height obstructions and high thresholds. */
export function approach(room: Block, neighbours: Block[]): Face | undefined {
  if (room.type !== "room" || room.w < 3000 || room.d < 3000) return;
  let result: Face | undefined;
  const door = entrance(room);
  for (const side of faces) {
    const across = side === "+X" || side === "-X";
    const positive = side === "+X" || side === "+Z";
    const edge = across ? room.x + (positive ? room.w : 0) : room.z + (positive ? room.d : 0);
    const center = across ? room.z + room.d / 2 : room.x + room.w / 2;
    let path = false;
    for (const p of neighbours) {
      if (p.sketch?.width) {
        const mid=toPlan(room.frame, across?edge:center, across?center:edge);
        if (endpoints(p).some(q=>Math.abs(q.y-room.y)<=250 && Math.hypot(q.x-mid.x,q.z-mid.z)<=400)) path=true;
        continue;
      }
      if (p.sketch || !samePlane(room,p) || p === room || p.y + p.h <= room.y - 500 || p.y >= room.y + door.height) continue;
      const start = across ? p.x : p.z, end = start + (across ? p.w : p.d);
      const near = positive ? start - edge : edge - end;
      const far = positive ? end - edge : edge - start;
      const lo = across ? p.z : p.x, hi = lo + (across ? p.d : p.w);
      if (lo >= center + door.width/2 || hi <= center - door.width/2 || near > 500 || far <= -room.thickness) continue;
      if (p.type !== "floor" || p.y + p.h > room.y + 500 ||
          (near < 230 && p.y + p.h > room.y + 200)) {
        path = false;
        break;
      }
      if (Math.abs(near) <= 250 && far >= 750 && lo <= center - 500 && hi >= center + 500) path = true;
    }
    if (path) {
      if (result) return;
      result = side;
    }
  }
  return result;
}

/** The most that a piece's `thickness` can say. */
export const MOST_THICK = 500;
/** The most that Build draws a straight wall or a floor with. */
export const THICKEST = 3000;
export function footprint(type: Brush | "shape", start: number[], end: number[], snap: number, height: number, thickness: number, finish: Finish, edge?: 0 | 2, exactStart=false, exactEnd=false): Block {
  const round = (v: number) => Math.round((v * 1000) / snap) * snap || 0;
  // When extending an off-grid building, keep its seam and storey exact
  // even if the next corner uses the spacing grid.
  const x = exactStart || edge === 0 ? Math.round(start[0]*1000) : round(start[0]),
    z = exactStart || edge === 2 ? Math.round(start[2]*1000) : round(start[2]),
    x1 = exactEnd ? Math.round(end[0]*1000) : round(end[0]),
    z1 = exactEnd ? Math.round(end[2]*1000) : round(end[2]);
  const w = Math.abs(x1 - x),
    d = Math.abs(z1 - z),
    y = exactStart || snap === 1 || edge !== undefined ? Math.round(start[1]*1000) || 0 : Math.round((start[1] * 1000) / 50) * 50 || 0;
  const b = { type, x: Math.min(x, x1), z: Math.min(z, z1), y, w, d, h: height, thickness: Math.min(MOST_THICK, thickness), finish };
  if (type === "wall") {
    if (w >= d) {
      b.z = z - thickness / 2;
      b.d = thickness;
    } else {
      b.x = x - thickness / 2;
      b.w = thickness;
    }
  }
  if (type === "floor") b.h = thickness;
  if (type === "room") b.y += 50; // A small threshold above the support prevents coplanar flicker.
  return b;
}
