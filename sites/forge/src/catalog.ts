import { landscapeWriter } from "./landscape-writer.js";
// Built-in data only. Catalog IDs identify presets. Recipes store the concrete values
// produced by tools so an author changing presets cannot change earlier saves.
import {readEffects,pumpKit,type Effects} from "./fx-data.js";
import {coatings,day,type Day,type Finishes} from "./environment.js";
import {processes} from "./voxel/flow.js";
import {landforms,type Landform} from "./voxel/forms.js";
import {highland,geology,surfaces3D,type Geology} from "./geology.js";
import {climate,type Climate} from "./environment.js";
import {windSounds,type WindSounds} from "./wind-settings.js";
import { canonical, sha256Hex } from "./voxel/canonical.js";
import type { Finish } from "./voxel/studio.js";

export const gridColors = { gray: 0x99a1ab, orange: 0xd56b28 } as const;
export const surfaces = {
  grass: [0.33, 0.47, 0.22],
  rock: [0.42, 0.38, 0.33],
  cliff: 45,
} as const;

export const choices = {
  snap: [250, 500, 1000, 2000],
  height: [2500, 3000, 3500, 4000, 5000, 6000],
  thickness: [100, 200, 250, 500],
};
type Construction = { snap: number; height: number; thickness: number; finish: Finish };
type ToolPreset =
  | { version: 1; id: string; op: "build"; settings: Construction }
  | { version: 1; id: string; op: "add" | "dig"; radiusMm: number };

export const construction = [
  { version: 1, id: "forge/standard", op: "build", settings: { snap: 500, height: 3000, thickness: 200, finish: "orange" } },
  { version: 1, id: "forge/fine", op: "build", settings: { snap: 250, height: 2500, thickness: 100, finish: "gray" } },
] as const satisfies readonly ToolPreset[];
export const sculpt = {
  add: { version: 1, id: "forge/raise", op: "add", radiusMm: 1500 },
  dig: { version: 1, id: "forge/dig", op: "dig", radiusMm: 1500 },
} as const satisfies Record<string, ToolPreset>;

// A future package selects an existing operation. Never interpret code, URLs or
// unknown fields. Only a previously pinned digest identifies the chosen revision.
export async function readPreset(text: string, expected: string): Promise<ToolPreset> {
  if (text.length > 1024) throw Error("Preset too large.");
  const p = JSON.parse(text);
  const invalid = () => { throw Error("Unsupported tool preset."); };
  if (!p || p.version !== 1 || typeof p.id !== "string" || !/^[a-z][a-z0-9-]{0,31}\/[a-z][a-z0-9-]{0,31}$/.test(p.id))
    return invalid();
  let result: ToolPreset;
  const { version, id, op } = p;
  if (op === "build") {
    const { snap, height, thickness, finish } = p.settings ?? {};
    if (!choices.snap.includes(snap) || !choices.height.includes(height) || !choices.thickness.includes(thickness) ||
        (finish !== "orange" && finish !== "gray")) return invalid();
    result = { version, id, op, settings: { snap, height, thickness, finish } };
  } else if (op === "add" || op === "dig") {
    const { radiusMm } = p;
    if (!Number.isInteger(radiusMm) || radiusMm < 500 || radiusMm > 1_000_000 || radiusMm % 250) return invalid();
    result = { version, id, op, radiusMm };
  } else return invalid();
  const encoded = canonical(result);
  if (canonical(p) !== encoded || await sha256Hex(encoded) !== expected) return invalid();
  return result;
}

// Resolved paint is portable without the catalog. Grid pigments are sRGB hex,
// natural surfaces are linear RGB in thousandths to preserve the original shader.
export const cliffAngles = [25, 35, 45, 55, 65] as const;
export const cliffAngle = (p: Paint) => p.angle ?? p.cliff ?? surfaces.cliff;
export const waters = {
  Lagoon: [0x238f96, 0x0b4855, 0xe1cf94],
  Glacier: [0x539dc8, 0x193867, 0xc4d4dd],
  Marsh: [0x698452, 0x213e38, 0x917555],
  Alpine: [0x6ebdbc, 0x123c53, 0xb5b5ab],
  Karst: [0x59dbc7, 0x076266, 0xe4dbb7],
  Peat: [0x987547, 0x34271f, 0xa98d62],
  Silt: [0xb89c69, 0x645137, 0xceb381],
  Spring: [0x89c8d2, 0x266f92, 0xdad9ce],
  Plasma: [0x9956e8, 0x381b62, 0x62d4cb],
} as const;
export type WaterStyle = keyof typeof waters;
const classicWater: readonly WaterStyle[] = ["Lagoon","Glacier","Marsh","Plasma"];
const allWater = Object.keys(waters) as WaterStyle[];
export const waterChoices = () => landscapeWriter.open ? allWater : classicWater;
import {garden,oakStyles,type Garden} from "./growth.js";
import {groundLayers,type GroundLayer} from "./terrain-layers.js";
export type Paint = Record<Finish, number> & Finishes & {
  effects?:Effects;
  grass: number[]; rock: number[]; garden?:Garden;
  season?:number;
  geology?: Geology;
  soil?: number[];
  water?: WaterStyle;
  /** How much layered sediment shows through fractured stone, in percent. */
  bedding?: number;
  angle?:number; blend?:number; variation?:number; earthAngle?:number;
  cliff?: typeof cliffAngles[number];
  regions?: GroundRegion[];
  /** The world's ground materials by slope and height (world format 36). Without them the four rules above hold. */
  layers?: GroundLayer[];
};
/**
 * A painted set of ground layer rules (world format 1). Anything it leaves out is the world's own. Painted with
 * `region` strokes; where none is painted, the world's rules hold. Colours are sRGB and replace the cover, earth and
 * rock colours the geology would give, as `finishes.*.color` does for the whole world.
 */
export type GroundRegion = Pick<Paint, "angle" | "earthAngle" | "blend" | "variation" | "bedding" | "geology" | "layers"> & {
  name?: string; cover?: number; earth?: number; rock?: number;
};
export const maxRegions = 3;
function regions(list: GroundRegion[]): GroundRegion[] {
  if (!Array.isArray(list) || !list.length || list.length > maxRegions) throw Error("Up to " + maxRegions + " ground layer sets.");
  const n = (v: number, max: number) => {
    if (!Number.isSafeInteger(v) || v < 0 || v > max || Object.is(v, -0)) throw Error("Invalid ground layer set.");
    return v;
  };
  return list.map((r) => {
    if (!r || typeof r !== "object" || Array.isArray(r) ||
      Object.keys(r).some((k) => !["name", "angle", "earthAngle", "blend", "variation", "bedding", "geology", "cover", "earth", "rock", "layers"].includes(k)))
      throw Error("Invalid ground layer set.");
    if (r.name !== undefined && (typeof r.name !== "string" || !/^[A-Za-z0-9][A-Za-z0-9 '_-]{0,23}$/.test(r.name)))
      throw Error("Name a ground layer set with 1–24 letters, numbers or spaces.");
    return {
      ...(r.name !== undefined ? { name: r.name } : {}),
      ...(r.angle !== undefined ? { angle: n(r.angle, 90) } : {}),
      ...(r.earthAngle !== undefined ? { earthAngle: n(r.earthAngle, 90) } : {}),
      ...(r.blend !== undefined ? { blend: n(r.blend, 45) } : {}),
      ...(r.variation !== undefined ? { variation: n(r.variation, 100) } : {}),
      ...(r.bedding !== undefined ? { bedding: n(r.bedding, 100) } : {}),
      ...(r.geology !== undefined ? { geology: geology(r.geology) } : {}),
      ...(r.cover !== undefined ? { cover: n(r.cover, 0xffffff) } : {}),
      ...(r.earth !== undefined ? { earth: n(r.earth, 0xffffff) } : {}),
      ...(r.rock !== undefined ? { rock: n(r.rock, 0xffffff) } : {}),
      ...(r.layers !== undefined ? { layers: groundLayers(r.layers) } : {}),
    };
  });
}
/** The paint a region set shades with: the world's, with the set's rules and colours over it. Set 0 is the world. */
export function regionPaint(p: Paint, set: number): Paint {
  const r = set > 0 ? p.regions?.[set - 1] : undefined;
  if (!r) return p;
  const { name: _, cover, earth, rock, ...rules } = r;
  const finishes = { ...p.finishes };
  for (const [slot, color] of [["grass", cover], ["soil", earth], ["rock", rock]] as const)
    if (color !== undefined) finishes[slot] = { ...finishes[slot], color };
  const { layers, ...world } = p;
  // An area that was given rules before there were layers keeps them. One without any rules is the world's own.
  const older = Object.keys(rules).length > 0 || cover !== undefined || earth !== undefined || rock !== undefined;
  return { ...world, ...(layers && !older ? { layers } : {}), ...rules, finishes };
}
export const original: Paint = {
  ...gridColors,
  grass: surfaces.grass.map(c => c * 1000),
  rock: surfaces.rock.map(c => c * 1000),
};

export function paint(p: Paint): Paint {
  const bounded = (v: number, max: number) => {
    if (!Number.isSafeInteger(v) || v < 0 || v > max || Object.is(v, -0)) throw Error("Invalid pigment.");
    return v;
  };
  function rgb(a: number[]) {
    if (!Array.isArray(a) || a.length !== 3) throw Error("Expected three channels.");
    return a.map(v => bounded(v, 1000));
  }
  if (p.water !== undefined && (typeof p.water !== "string" || !Object.hasOwn(waters,p.water))) throw Error("Invalid water style.");
  if (p.cliff !== undefined && !cliffAngles.includes(p.cliff)) throw Error("Invalid cliff angle.");
  return {
    gray: bounded(p.gray, 0xffffff), orange: bounded(p.orange, 0xffffff), grass: rgb(p.grass), rock: rgb(p.rock),
    ...coatings(p),
    ...(p.effects!==undefined?{effects:readEffects(p.effects)}:{}),
    ...(p.season!==undefined&&p.season!==0?{season:bounded(p.season,365)}:{}),
    ...(p.garden!==undefined?{garden:garden(p.garden)}:{}),
    ...(p.angle!==undefined?{angle:bounded(p.angle,90)}:{}),
    ...(p.earthAngle!==undefined?{earthAngle:bounded(p.earthAngle,90)}:{}),
    ...(p.blend!==undefined?{blend:bounded(p.blend,45)}:{}),
    ...(p.variation!==undefined?{variation:bounded(p.variation,100)}:{}),
    ...(p.geology!==undefined?{geology:geology(p.geology)}:{}),
    ...(p.water ? {water:p.water} : {}),
    ...(p.bedding !== undefined ? { bedding: bounded(p.bedding, 100) } : {}),
    ...(p.soil !== undefined ? { soil: rgb(p.soil) } : {}),
    ...(p.cliff !== undefined ? { cliff: p.cliff } : {}),
    ...(p.regions !== undefined ? { regions: regions(p.regions) } : {}),
    ...(p.layers !== undefined ? { layers: groundLayers(p.layers) } : {}),
  };
}

// These are shape vocabularies. The same room, opening and movement
// semantics survive a change of kit. Never derive behaviour from its name.
export const profiles = ["timber", "tower", "hull", "civic"] as const;
export type Profile = typeof profiles[number];
export const forms = {
  timber: { window: 1200, sill: 950, head: 2100, pitch: 0.28, trim: 130 },
  tower: { window: 3200, sill: 600, head: 2250, pitch: 0, trim: 75 },
  hull: { window: 1050, sill: 1150, head: 1950, pitch: 0.09, trim: 220 },
  civic: { window: 2200, sill: 1050, head: 2100, pitch: 0, trim: 160 },
} as const;
// Kits supply trim and facade details. Existing opening geometry can be pinned
// independently for rectangular brushes, traced rooms and both storeys.
export function roomStyle(room:{profile?:Profile; openingProfile?:Profile}) {
  const style=forms[room.profile??"civic"];
  return room.openingProfile ? {...forms[room.openingProfile],trim:style.trim} : style;
}
export type ToolBrush={
  op:"add"|"dig"|"erode"|"smooth"; radius:number; height:number; noise:number; scale:number; core:number; curve:"round"|"ridge"|"linear"|"level"|"volume";
  form?:Landform; pattern?:typeof patterns[number]; strength?:number;
};
export const patterns=["runoff","strata","gullies","scree",...processes] as const;
export function kitBrush(b:ToolBrush):ToolBrush{
 const int=(n:number,lo:number,hi:number)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi;
 const sculpt=b.op==="add"||b.op==="dig";
 if(!sculpt&&b.op!=="erode"&&b.op!=="smooth"||!int(b.radius,500,1_000_000)||b.radius%250||
    !int(b.height,10,sculpt && b.radius>=16000 && !["volume","level"].includes(b.curve)?Math.min(320000,b.radius):2000)||!int(b.scale,500,8000)||!int(b.noise,0,100)||!int(b.core,0,85)||
    !["round","ridge","linear",...(sculpt?["level","volume"]:[])].includes(b.curve)||
    b.form!==undefined&&(!sculpt||!landforms.includes(b.form)||["level","volume"].includes(b.curve))||
    (b.op==="erode"?!patterns.some(p=>p===b.pattern):b.pattern!==undefined)||
    (sculpt?b.strength!==undefined:!int(b.strength!,1,3)))throw Error("Invalid terrain brush.");
 return {op:b.op,radius:b.radius,height:b.height,noise:b.noise,scale:b.scale,core:b.core,curve:b.curve,
   ...(b.form?{form:b.form}:{}),...(b.pattern?{pattern:b.pattern}:{}),...(b.strength?{strength:b.strength}:{})};
}
export type Coating={layer:typeof surfaces3D[number];radius:number;softness:number};
function coating(b:Coating):Coating{
  if(!b||!surfaces3D.includes(b.layer)||!Number.isSafeInteger(b.radius)||b.radius<250||b.radius>1_000_000||
     !Number.isSafeInteger(b.softness)||b.softness<0||b.softness>100)throw Error("Invalid paint brush.");
  return {layer:b.layer,radius:b.radius,softness:b.softness};
}
export type Collection = {
  atmosphere?:Day;
  climate?:Climate;
  coating?:Coating;
  brush?:ToolBrush;
  sounds?: WindSounds;
  profile?: Profile;
  v: 1;
  name: string;
  paint: Paint;
  build: Construction;
  raise: number;
  dig: number;
};
export const pumpPaint:Paint={...original,gray:0xc5b698,orange:0x266468,effects:pumpKit,finishes:{gray:{pattern:"brick",scale:150,mix:28,reflect:68,rough:30,shine:56},orange:{pattern:"grain",mix:17,reflect:82,rough:28,shine:80}}};
export const collections: Collection[] = [
  { v: 1, name: "Studio", paint: original, build: construction[0].settings, raise: 1500, dig: 1500 },
  {
    v: 1, name: "Orchard", sounds:{air:"Breeze",rustle:"Leaves",creak:"Timber"}, profile: "timber", build: construction[1].settings, raise: 3000, dig: 750,
    paint: { water: "Marsh", gray: 0xebe0bb, orange: 0xad583d, grass: [200, 385, 157], rock: [510, 457, 365], soil: [249, 142, 70], cliff: 55, bedding: 85 },
  },
  {
    v: 1, name: "Fjord", sounds:{air:"Whistle",rustle:"Needles",creak:"Timber"}, profile: "hull", build: { snap: 500, height: 4000, thickness: 250, finish: "orange" }, raise: 4000, dig: 1250,
    paint: { water: "Glacier", gray: 0xb9d5d5, orange: 0x486576, grass: [144, 325, 279], rock: [260, 308, 374], soil: [121, 99, 81], cliff: 35, bedding: 25 },
  },
  {
    v: 1, name: "Neon", sounds:{air:"Whistle",rustle:"Off",creak:"Off"}, profile: "tower", build: { snap: 500, height: 3500, thickness: 200, finish: "gray" },
    raise: 2000, dig: 1000,
    paint: { water: "Plasma", gray: 0x39435c, orange: 0x48edce, grass: [100,145,196], rock: [90,80,146], soil: [176,77,153], cliff: 25, bedding: 100 },
  },
  {
    v: 1, name: "Atrium", sounds:{air:"Breeze",rustle:"Leaves",creak:"Bamboo"}, profile: "civic", build: { snap: 1000, height: 4000, thickness: 250, finish: "gray" },
    raise: 2500, dig: 1000,
    paint: { water: "Lagoon", gray: 0xddd9c9, orange: 0x465968, grass: [201,310,170], rock: [360,365,370], soil: [210,186,148], cliff: 45, bedding: 10 },
  },
  {v:1,name:"Highlands",paint:{...original,geology:highland},build:construction[0].settings,raise:4000,dig:2000},
  {v:1,name:"Badlands",paint:{...original,cliff:35,bedding:75,geology:{...highland,stone:"sandstone",soil:"clay",cover:"desert",snow:25000,damp:0,accent:"ripples"}},build:construction[0].settings,raise:4000,dig:1750},
  {v:1,name:"Moraine",paint:{...original,cliff:35,geology:{...highland,stone:"slate",cover:"ice",soil:"talus",accent:"snow",snow:9000}},build:construction[0].settings,raise:3500,dig:3000},
  // Low-poly and Painterly are no longer offered. A saved kit that has one keeps it.
  ...oakStyles.slice(3).map((style):Collection=>({
    v:1,name:"Oak "+style,build:construction[0].settings,raise:1500,dig:1500,
    paint:{...original,garden:{oak:{style:3,roots:105,seed:73}}},
  })),
];
export const pumpCollection:Collection={ v:1,name:"Pump House",paint:pumpPaint,build:construction[0].settings,raise:1500,dig:1500 };

function checked(c: Collection): Collection {
  if (!c || c.v !== 1 || typeof c.name !== "string" || !/^[a-z0-9][a-z0-9 _-]{0,27}$/i.test(c.name))
    throw Error("Use 1–28 letters, digits, spaces, _ or - for the kit name.");
  const { snap, height, thickness, finish } = c.build;
  if (!choices.snap.includes(snap) || !choices.height.includes(height) || !choices.thickness.includes(thickness) ||
      (finish !== "orange" && finish !== "gray")) throw Error("Unknown construction settings.");
  for (const r of [c.raise, c.dig])
    if (!Number.isInteger(r) || r < 500 || r > 1_000_000 || r % 250) throw Error("Invalid sculpt radius.");
  if (c.profile !== undefined && !profiles.includes(c.profile)) throw Error("Unsupported architecture.");
  return { v: 1, name: c.name,...(c.climate!==undefined?{climate:climate(c.climate)}:{}),...(c.atmosphere!==undefined?{atmosphere:day(c.atmosphere)}:{}),...(c.coating!==undefined?{coating:coating(c.coating)}:{}),...(c.brush!==undefined?{brush:kitBrush(c.brush)}:{}), ...(c.sounds!==undefined?{sounds:windSounds(c.sounds)}:{}), ...(c.profile ? { profile: c.profile } : {}), paint: paint(c.paint), build: { snap, height, thickness, finish }, raise: c.raise, dig: c.dig };
}

// A checksum catches corruption, it makes no claim about who made a kit.
// Only this bounded data shape is accepted. There is no URL or script loader.
export async function encodeKit(c: Collection) {
  const body = canonical(checked(c));
  // Keep the old envelope for simple kits. The field can carry a full
  // nine-slot library. Co-op messages have their own, smaller wire budget.
  const limit=c.atmosphere?.globe||c.paint.effects||c.paint.layers||c.paint.regions?.some(r=>r.layers)||Object.values(c.paint.finishes??{}).some(f=>f.layers)?24576:3072;
  if(body.length+69>limit)throw Error("Kit exceeds the sharing budget.");
  return "fg1." + await sha256Hex(body) + "." + body;
}
export async function decodeKit(code: string): Promise<Collection> {
  if (code.length > 24576 || !/^fg1\.[a-f0-9]{64}\./.test(code)) throw Error("Expected a Forge kit.");
  try {
    const c = checked(JSON.parse(code.slice(69)));
    if (await encodeKit(c) === code) return c;
  } catch { /* No untrusted content in error messages. */ }
  throw Error("Damaged or unsupported Forge kit.");
}
