import { VAN_FORMAT,readVan } from "../van-placement.js";
/**
 * The Forge's recipe: what a world is, as an editable list, not as triangles (the owner's hash-to-world design, v0.2,
 * sections 3 and 5). A seed and a base terrain, then sculpt strokes in order. Every number is a whole millimetre or a
 * whole count. Its state root is the SHA-256 of its canonical form, every default written out (`normalize`).
 *
 * No world, kit or DOM dependency: this file can move into the kit as it is.
 */
export {DISTRICT_MM,strokeReach,touchesDistrict} from "./district.js";
import { needs53 } from "../bare-controls.js";
import { readFurniture } from "../studio-limits.js";
import { farScenery, FORMAT_WAITING } from "../far-switch.js";
import { isIdentity, readCurve, readRegions } from "./elevation-curve.js";
import { readErosion } from "./erosion-layer.js";
import { regions } from "./regions.js";
import { landscapes, type LandformMap } from "./heightmap.js";
import type { Process } from "./flow.js";
import type { Landform } from "./forms.js";
import { SCHEMA, DEFAULTS, WIDE_BOUNDS, LARGE_BOUNDS, int, normalizeEdits, landscapeBounds, coarse } from "./strokes.js";
export { DEFAULTS, WIDE_BOUNDS, LARGE_BOUNDS, LIMITS, normalizeEdits, landscapeBounds, landscapePitch } from "./strokes.js";
import { regionIndex } from "../regional-budget.js";
import { layout, type Studio } from "./studio.js";
import { needsStudio35 } from "../studio-assets.js";
import { editedEffects } from "../fx-data.js";
import { isSlot } from "../tree-slots.js";
import { isGrown, oldScale, type Species } from "../flora.js";
import { since22 } from "../decal-data.js";
import { canonical, sha256Hex } from "./canonical.js";
import { tallWater } from "./hydrology.js";
import { beyondUsual } from "../heights.js";

export { SCHEMA } from "./strokes.js";
/**
 * World format: the newest feature level this editor reads. A recipe states `format` only when it uses a feature from
 * after level 0, so every older world keeps its bytes and hash. Raise it with each feature older editors can't read,
 * and say which in `formatNeeded`. An editor refuses a world whose format is newer than its own, by name.
 *   1: painted ground layer regions (`paint.regions`, `region` strokes), 2026-12-19.
 *   2: optional visual ocean beyond the map.
 *   3: enclosed pond outlines.
 *   4: framed BitPortal door entities.
 *   5: landscape displacement lattice and extended vertical domain.
 *   6: editable lofts.
 *   7: seeded heightmap terrain.
 *   8: regional landscapes and hydraulic erosion.
 *   9: elevation curves, painted regions and original channel freeboard.
 *  10: custom roofs, pinned windows and additional regional lights.
 *  11: per-wall fitted openings.
 *  12: plants and forests in real sizes.
 *  13: grown plants: coconut palm, tree fern, banana and the natural ground plants.
 *  14: a sea with waves that turn to the beach and break (`paint.waterFX.surf`).
 *  15: waves with their own direction (`heading`) and crests as steep as the builder wants (`steep`).
 *  16: strokes that keep rivers, lakes and the sea joined (`joins`), 2026-12-23.
 *  17: rivers that open at their mouths (`joins` on a river), 2026-12-23.
 *  18: waters with settings of their own (`waters`), 2026-12-23. Read, kept and drawn; no tool here writes one yet.
 *  19: a light chosen by the builder (`light`): the soft one of before, or the deep one without shadows, 2026-12-23.
 *  20: rooms with walls taken out (`gone`), 2026-12-24. Written since the release after that one.
 *  21: woods of any plants grown from a rule (`sow` on a forest stroke), 2026-12-24. Read, kept and grown; no tool here sows one yet.
 *  22: a material on one wall, floor or ceiling of a room (`skins`), the marks Split, Hairline and Settling, and an
 *      entrance with a size of its own (`doorWidth`, `doorHeight`), 2026-12-24. Wall materials and entrance sizes open in Build.
 *  23: a number for every piece and stroke, and who made it (`made`), 2026-12-24. Read and kept; it isn't part of the world
 *      itself nor of its hash (lasting-table.ts), so `formatNeeded` never asks for it.
 *  24: smooth strokes on a wall or a ceiling (`along` on a stroke), 2026-12-24. Read, kept and drawn; no tool here makes one yet.
 *  25: Tree Gen rule 1, garden designs, single specimens and forest mixes.
 *  27: outcrops and styled river stones.
 *  28: water palettes.
 *  29: world plant calendar.
 *  30: art-directed plant positions, turn and lift.
 *  31: surface displacement patches on layered ground.
 *  32: local room outlines with signed depths.
 *  33: room fittings and placed pieces, derived from openings and local wall spans.
 *  34: additional floors with interior stairs.
 *  35: Studio finishes, glass and lathes of the store's models.
 *  36: ground materials by slope and height (`layers` in the paint and in a painted area).
 *  46: strokes as coarse as the ground was drawn (strokes.ts `coarse`): a lift for narrower brushes and for Erode, 2026-12-28.
 *      Read, kept and drawn; no tool here makes one yet. A Smooth that coarse isn't among them: it gets a number of its own.
 *  47: a pattern of its own on one piece (`look`) or on one face of a room (`pattern`, `joint` on a skin), 2026-12-28. Read, kept and
 *      drawn; no tool here makes one yet.
 *  49: water at any height of a tall map (-128 to 384 m), and ponds that open into the water they touch and slope up into
 *      a hillside (`joins: 2` on a pond or a river, `bank` on a pond), 2026-12-29. Read since the release
 *      before the one that writes it (`highWater` and `openBanks` in new-kinds.ts).
 *  48: a world's own effects (`effects.own`, `own` on a placement), effects of more than one layer, and the settings that used
 *      to be fixed in the fire (effect-fields.ts), 2026-12-29. Always read, kept and drawn; the particle editor makes
 *      them. It came out after 49, so every Forge that reads 48 reads 49 too, and one that reads 49 may not read 48.
 *      A world that needs both therefore says 48.
 *  50: characters that stand or walk in a level (`cast`), 2026-12-29. Always read, kept and drawn; only a build with
 *      `--cast` places them yet. Every Forge that reads 50 reads all below it, so a world that needs 48 or 49 too says 50.
 *  51: models, effects, decals, signs, volumes, doors and the entrance at any height of a tall map (-128 to 384 m),
 *      2026-12-29. Always read, kept and drawn; only a build with --any-height lets one put them there (`anyHeight` in
 *      new-kinds.ts).
 *  52: arches, circles, slanted and bent outlines on a face, with materials of their own (`v` on a cut), and round or pointed
 *      tops for doors and windows (`top`, `doorTop`), 2026-12-29. Read, kept and drawn; no tool here makes one yet. Every Forge
 *      that reads 52 reads 51 and all below it, so 52 is asked first, then 51, then 50.
 *  53: trees in winter: crooked, bare, split or broken, hung with vines, fallen or as a pile of brush (`winterForm`, `gnarled`,
 *      `bare`, `splitStem`, `brokenTop`, `hangingVines` in a design, bare-controls.ts), 2026-12-29. Read, kept and drawn; no tool here makes
 *      one yet. A low plant may also be 5 to 400 % high (30 to 180 before), and a spruce, fir or pine may say `whorled`. Every Forge that reads 53 reads all below it.
 *  56: survey vans (`studio.vans`), 2026-12-29. Read with `--read-survey-van`, one release before `--survey-van` places them.
 *      Every Forge that reads 56 reads 53 and all below it (both came with one release), but it says nothing about later ones.
 *  58: what characters say, and when (`scenes`, `people`), 2026-12-29. Always read, kept and played; only a build with `--story`
 *      lets one write it, one release later. Every Forge that reads 58 reads 53 and all below it, and vans where it has them: a
 *      world with characters who talk and a van says 58, and a Forge without vans says that it needs a newer one.
 *  59: pieces that stand by themselves and aren't boxes (`type: "shape"`, free-shapes.ts), 2026-12-29. Read, kept and drawn; only
 *      --free-shapes offers the tools to make them. Every Forge that reads 59 also reads 58.
 *  A new number is always higher than every number a released Forge reads. Otherwise a world with two new things opens in an older
 *  Forge without one of them, and nobody is told. 54, 55 and 57 were never saved and stay unused.
 */
// Local palette preview. Level 26 is reserved for packed sizes in another branch. 37 to 45 were passed over: a world that says one
// of them holds something this editor doesn't know. 60 is reserved for more about doors.
const STORY_FORMAT = 58, current = 59;
export const FORMAT = farScenery ? FORMAT_WAITING : current;
/** Not read here. */
const passed = [26, 54, 55, 57];
const unknown = (format: number) => passed.includes(format) || format > 36 && format < 46 || format > current && format !== FORMAT || format === VAN_FORMAT && !readVan;
/**
 * The formats after 46 that this page reads. In co-op every page says its own, so that nobody writes what another one can't take.
 * 35 is among them where the Library is: a page without it knows the number, but not models up to 4 m or more than eight kinds.
 */
export const READS = [...(readFurniture ? [35] : []), ...Array.from({ length: current - 46 }, (_, i) => 47 + i).filter((format) => !unknown(format)), ...(farScenery ? [FORMAT_WAITING] : [])];
/** Whether the models of a world need 35, also where something else in it makes its format a later one. */
export const wideModels = (studio?: Studio) => !!studio?.models && (studio.models.length > 8 || studio.models.some(needsStudio35));
const newWater=(look?:string)=>look && ["Alpine","Karst","Peat","Silt","Spring"].includes(look);
export function formatNeeded(studio?: Studio, edits?: readonly Stroke[], terrain?: Recipe['terrain'], half = 32000) {
  if (farScenery && studio?.backdrop?.fit) return FORMAT_WAITING;
  const inside=studio?.backdrop?.source.format??0;
  if(studio?.blocks.some(b=>b.shape) || inside===59)return 59;
  // 58 comes before the van's number: every Forge that reads 58 either reads vans, too, or says so when it finds one.
  if(studio?.scenes?.length || studio?.people?.length || inside===STORY_FORMAT)return STORY_FORMAT;
  // A world with a van and with anything else that is newer needs a number of its own: a Forge that reads vans would open it without the rest.
  if(studio?.vans?.length || inside===VAN_FORMAT)return VAN_FORMAT;
  if(inside===53 || Object.values(studio?.paint?.garden??{}).some(needs53) || studio?.plants?.some(p=>needs53(p.form)))return 53;
  // Each of these is read only by a Forge that reads everything below it, so the latest comes first, whatever else is there.
  if(inside===52 || studio?.blocks.some(b=>b.doorTop || b.openings?.some(o=>o.top) || b.cuts?.some(c=>c.v)))return 52;
  // A miniature that holds such things keeps a Forge from before 51 out, too.
  if(beyondUsual(studio)||inside===51)return 51;
  if(studio?.cast?.length || inside===50)return 50;
  if(inside===48 || editedEffects(studio?.paint?.effects) || studio?.effects?.some(e=>e.own!==undefined))return 48;
  if(studio?.marks?.some(m=>m.joins===2 || tallWater(m)) || studio?.sea!==undefined && (studio.sea>24000 || studio.sea< -8000))return 49;
  // A miniature is a world of its own. From 47 on what it needs is said outside too, so that an older Forge says so before it opens it.
  const own=studio?.blocks.some(b=>b.look||b.skins?.some(k=>k.pattern)) ? 47 : 0;
  if(own || inside>=47)return Math.max(own,inside);
  if(edits?.some(coarse))return 46;
  if(studio?.paint?.layers||studio?.paint?.regions?.some(r=>r.layers))return 36;
  if(wideModels(studio))return 35;
  if(studio?.blocks.some(b=>b.floors))return 34;
  if(studio?.blocks.some(b=>b.fittings||b.placed))return 33;
  if(studio?.blocks.some(b=>b.cuts))return 32;
  if (edits?.some(s=>s.skin)) return 31;
  if(studio?.plants?.some(p=>p.origin||p.turn||p.lift))return 30;
  if(studio?.paint?.season)return 29;
  if(newWater(studio?.paint?.water)||studio?.waters?.some(w=>newWater(w.look)))return 28;
  if(studio?.marks?.some(m=>m.formation||m.falls?.stone))return 27;
  if (studio?.plants?.some(p=>isSlot(p.kind)) || Object.keys(studio?.paint?.garden ?? {}).some(isSlot) ||
      studio?.marks?.some(m=>m.sow?.plants.some(([k])=>isSlot(k)))) return 25;
  if (edits?.some(s=>s.along)) return 24;
  if (studio?.blocks.some(b=>b.skins || b.doorWidth!==undefined || b.doorHeight!==undefined) || studio?.decals?.some(d=>since22.includes(d.kind))) return 22;
  if (studio?.marks?.some(m=>m.sow)) return 21;
  if (studio?.blocks.some(b=>b.gone)) return 20;
  if (studio?.light) return 19;
  if (studio?.waters?.length) return 18;
  if (studio?.marks?.some(m=>m.joins)) return 17;
  if (edits?.some(s=>s.joins)) return 16;
  const waterFX = studio?.paint?.waterFX;
  if (waterFX?.heading !== undefined || waterFX?.steep !== undefined) return 15;
  if (waterFX?.surf !== undefined) return 14;
  if (studio?.plants?.some(p=>isGrown(p.kind)) || Object.keys(studio?.paint?.garden ?? {}).some(k=>isGrown(k as Species))) return 13;
  if (studio?.plants?.some(p=>(p.scale ?? 100) > oldScale) || studio?.marks?.some(m=>m.real)) return 12;
  if (studio?.blocks.some(b=>b.openings)) return 11;
  if (studio?.blocks.some(b=>b.roofStyle || b.openingProfile)) return 10;
  // A legacy 640 m save could already contain four lights in each region.
  if (studio && studio.lights.length > 4) {
    const counts = new Uint8Array(25);
    if (half !== 320000 || studio.lights.some(l => ++counts[regionIndex(l.x,l.z)] > 4)) return 10;
  }
  if (terrain?.map?.curve || terrain?.map?.regions?.length || studio?.marks?.some(m=>m.followBank!==undefined))return 9;
  if (terrain?.map) return terrain.map.erosion || Object.hasOwn(regions,terrain.map.kind) ? 8 : 7;
  if (studio?.blocks.some(b=>b.loft)) return 6;
  if (edits?.some(s=>s.profile?.pitchMm)) return 5;
  if (studio?.zones?.some(z=>z.kind==="bitportal")) return 4;
  if (studio?.marks?.some(m=>m.enclosed)) return 3;
  if (studio?.ocean) return 2;
  return studio?.paint?.regions || studio?.marks?.some((m) => m.kind === "region") ? 1 : 0;
}

// Absence means the original swept sphere / weather pass. Keep old roots intact.
export interface BrushProfile {
  curve: "round" | "ridge" | "linear" | "level";
  form?:Landform;
  pitchMm?: number; // Saved landscape control spacing. Absent on fine and legacy strokes.
  core: number; // percent of the radius at full influence
  height: number; // millimetres per pass, bounded by the brush depth
  noise: number; // percent
  scale: number; // noise wavelength, mm
}

/** One stroke: a swept brush that adds, digs or weathers the field. */
export interface Stroke {
  /** Stable, increasing: the n-th stroke made in this world's history. */
  id: number;
  op: "add" | "dig" | "erode" | "smooth";
  profile?: BrushProfile;
  pattern?: "runoff" | "strata" | "gullies" | "scree" | Process;
  flow?:number[];
  // Absent on legacy strokes, which also exposed material.
  shapeOnly?:true;
  /** Sculpt after water in saves created before marks recorded their stroke order. */
  bank?:true;
  /**
   * Water stays joined where this stroke meets it: a lake it is sculpted beside stays the surface, a river runs down
   * from the lake's edge, and a dug shore becomes a sloping bank (format 16). A stroke without it moves the water as it
   * did when it was made, so an older world opens exactly as it was left.
   */
  joins?:true;
  strength?: number;
  /**
   * Smooth with the ball on a wall or a ceiling: for each point the way its surface faces, from the ground into the air,
   * in thousandths (format 24). Without it the ball smooths a floor, as it always did.
   */
  along?: [number, number, number][];
  /** Format 31. One oriented surface displacement patch per original brush contact. */
  skin?: {patches:string[]};
  radiusMm: number;
  /** Integer millimetres, in order; consecutive equal points are one. */
  pointsMm: [number, number, number][];
}

/** A world of a later format, which only a newer Forge reads. */
export const needsNewer = (r: unknown) => unknown((r as Recipe | null)?.format ?? 0);
export const newerWords = (n: number) => n === 1
  ? "1 world was made with a newer Forge. Reload this page to open it."
  : n.toLocaleString("en-US") + " worlds were made with a newer Forge. Reload this page to open them.";

export interface Recipe {
  schema: typeof SCHEMA;
  /** The feature level this world needs, when above 0 (see FORMAT). Written by `normalize`. */
  format?: number;
  seed: number;
  /** Optional signed X/Z address, on the 640 m grid only. */
  district?: [number,number];
  units: "mm";
  /** [minX, minY, minZ, maxX, maxY, maxZ]: nothing is made or edited outside. */
  boundsMm: [number, number, number, number, number, number];
  grid: { cellMm: number; chunkCells: number; fieldEncoding: "i16-mm-v1" };
  terrain: { preset: "rolling-hills" | "heightmap-v1"; map?: LandformMap; baseMm: number; heightMm: number };
  edits: Stroke[];
  studio?: Studio;
}

/**
 * The recipe with every default written out, checked, and its strokes made canonical: consecutive equal points
 * merged, and a stroke that changes nothing (no points, or a radius of 0) left out. Throws on anything out of bounds,
 * fractional or unknown. Two recipes that make the same world by these rules normalize to the same bytes.
 */
export function normalize(input: unknown): Recipe {
  if (typeof input !== "object" || input === null || Array.isArray(input)) throw new Error("a recipe is an object");
  const r = input as Record<string, unknown>;
  for (const k of Object.keys(r)) if (!["schema", "format", "seed", "district", "units", "boundsMm", "grid", "terrain", "edits", "studio", "made"].includes(k)) throw new Error(`unknown key "${k}"`);
  const schema = r.schema ?? SCHEMA;
  if (schema !== SCHEMA) throw new Error(`schema "${String(schema)}" is not ${SCHEMA}`);
  if (r.format !== undefined) {
    const format = int(r.format, "format", 1);
    if (unknown(format)) throw new Error(`This world needs a newer Forge: world format ${format}, and this one reads up to ${FORMAT}. Reload to get the newest.`);
  }
  if ((r.units ?? "mm") !== "mm") throw new Error("units must be mm");
  const seed = int(r.seed, "seed", 0, 0xffffffff);
  const b = (r.boundsMm ?? DEFAULTS.boundsMm) as unknown[];
  if (!Array.isArray(b) || b.length !== 6) throw new Error("boundsMm is six whole numbers");
  const t = (r.terrain ?? {}) as Record<string, unknown>;
  const generated = t.preset === "heightmap-v1";
  const boundsMm = landscapeBounds(b.map((v, i) => int(v, `boundsMm[${i}]`, -1_000_000, 1_000_000)) as Recipe["boundsMm"], r.edits, generated);
  if (!(boundsMm[0] < boundsMm[3] && boundsMm[1] < boundsMm[4] && boundsMm[2] < boundsMm[5])) throw new Error("boundsMm: each min below its max");
  const g = (r.grid ?? {}) as Record<string, unknown>;
  const grid: Recipe["grid"] = {
    cellMm: int(g.cellMm ?? DEFAULTS.grid.cellMm, "grid.cellMm", 50, 2000),
    chunkCells: int(g.chunkCells ?? DEFAULTS.grid.chunkCells, "grid.chunkCells", 4, 64),
    fieldEncoding: "i16-mm-v1",
  };
  if ((g.fieldEncoding ?? "i16-mm-v1") !== "i16-mm-v1") throw new Error("grid.fieldEncoding must be i16-mm-v1");
  for (const v of boundsMm) if (v % (grid.cellMm * grid.chunkCells) !== 0) throw new Error("boundsMm must fall on chunk borders");
  let district:Recipe["district"];
  if(r.district!==undefined){
    if(!Array.isArray(r.district)||r.district.length!==2||boundsMm.some((v,i)=>v!==landscapeBounds(LARGE_BOUNDS,r.edits,generated)[i])||
      grid.cellMm!==250||grid.chunkCells!==32)throw Error("District requires two coordinates and a 640 m landscape.");
    district=[int(r.district[0],"district X",-2147483648,2147483647)||0,
      int(r.district[1],"district Z",-2147483648,2147483647)||0];
  }
  if (!generated && ((t.preset ?? "rolling-hills") !== "rolling-hills" || t.map!==undefined))
    throw new Error("Unknown terrain preset.");
  let map: LandformMap | undefined;
  if (generated) {
    const m=t.map as LandformMap;
    if (!m || typeof m.kind!=="string" || !Object.hasOwn(landscapes,m.kind) ||
        ![64000,320000,640000].includes(m.spanMm) ||
        Object.keys(m).some(k=>!["kind","spanMm","roughness","erosion","curve","regions"].includes(k)))
      throw Error("Invalid heightmap settings.");
    map={kind:m.kind,spanMm:m.spanMm,roughness:int(m.roughness,"roughness",0,100)};
    if(m.erosion!==undefined)map.erosion=readErosion(m.erosion,m.spanMm);
    if(m.curve!==undefined){
      const curve=readCurve(m.curve);
      if(!isIdentity(curve))map.curve=curve;
    }
    if(m.regions!==undefined){
      const regions=readRegions(m.regions);
      if(regions.length)map.regions=regions;
    }
  }
  const terrain: Recipe["terrain"] = {
    preset: generated ? "heightmap-v1" : "rolling-hills",
    ...(map ? {map} : {}),
    baseMm: int(t.baseMm ?? DEFAULTS.terrain.baseMm, "terrain.baseMm", boundsMm[1], boundsMm[4]),
    heightMm: int(t.heightMm ?? DEFAULTS.terrain.heightMm, "terrain.heightMm", generated ? 1 : 0, generated ? 240000 : 16000),
  };
  if (generated && (terrain.baseMm+terrain.heightMm>boundsMm[4]-250 ||
      terrain.baseMm-terrain.heightMm/4<boundsMm[1]+250))
    throw Error("The heightmap exceeds this world's elevation range.");
  const edits = normalizeEdits(r.edits, boundsMm, district);
  const tall = boundsMm[1]===-128000 && boundsMm[4]===384000 && (generated || edits.some(s=>s.profile?.pitchMm));
  const studio = r.studio === undefined ? undefined : layout(r.studio,
    boundsMm[3] === 320000 || boundsMm[3] === 160000 ? boundsMm[3] : 32000, tall);
  if(studio?.marks?.some(m=>(m.facing || tallWater(m)) && m.points.some(p=>p[2]<boundsMm[1] || p[2]>boundsMm[4])))
    throw Error("Paint and water must stay within the landscape's height range.");
  if(studio?.sea!==undefined && (studio.sea<boundsMm[1] || studio.sea>boundsMm[4]))throw Error("The sea must stay within the landscape's height range.");
  const format = formatNeeded(studio, edits, terrain, boundsMm[3]);
  return { schema: SCHEMA, ...(format ? { format } : {}), seed, ...(district?{district}:{}), units: "mm", boundsMm, grid, terrain, edits, ...(studio ? { studio } : {}) };
}

// Capture the immutable part of a verified recipe once per layout. In the
// canonical key order only boundsMm and district precede edits. Neither can
// contain a string. Never search for the closing bracket in a nested stroke.
export function strokeFrame(r: Recipe) {
  const verified = normalize(r);
  const empty = canonical({ ...verified, edits: [] });
  const marker = '"edits":[]';
  const i = empty.indexOf(marker);
  if (i < 0) throw Error("Missing edit history.");
  const frame = { before: empty.slice(0, i + marker.length - 2), after: empty.slice(i + marker.length) };
  return { frame, text: frame.before + canonical(verified.edits) + frame.after };
}

/** The recipe's canonical bytes (UTF-8 of its JCS text), normalized first. */
export function recipeText(r: unknown): string {
  return canonical(normalize(r));
}

/** SHA-256 of the recipe's canonical bytes: the name of exactly this world. */
export function stateRoot(r: unknown): Promise<string> {
  return sha256Hex(recipeText(r));
}

/** A new, empty recipe from a seed, every default written. */
export function newRecipe(seed: number, side:64|320|640=64): Recipe {
  return normalize({ seed, boundsMm:side===640 ? LARGE_BOUNDS : side===320 ? WIDE_BOUNDS : DEFAULTS.boundsMm });
}
