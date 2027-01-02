import {streamBudget} from "./stream-budget.js";
import {quality} from "./quality-trials.js";
import { wristNumber } from "./precision-wrist.js";
import { GripGuard, precision, worldTransform, keepWorldTarget } from "./ux-precision.js";
import { Shadows } from "./coop-shadow.js";
import { desktop } from "./panel-layout.js";
import { fingersTurn, ScrollKind, spreads } from "./touchpad.js";
import { ViewSteer, type Steer } from "./view-steer.js";
import {Surroundings} from "./surroundings.js";
import {WaterReflections} from "./water-reflections.js";
import {mirrorThings} from "./mirror-light.js";
import { buildEnabled, buildMode, drawsPieces, leaveStudio, resetBuild, roomDrawn } from "./build-mode.js";
import { separated } from "./build-openings.js";
import { anchorTransform } from "./build-anchor.js";
import { readVan, VAN } from "./van-placement.js";
import { VanLine } from "./van-line.js";
import type { editFeedback } from "./edit-feedback.js";
import { layoutName } from "./ux-history.js";
import { uxFixes } from "./ux-fixes.js";
import { GrassCovers } from "./grass-covers.js";
import { landscapeWriter } from "./landscape-writer.js";
import {excavation,FloorCover} from "./floor-tools.js";
/**
 * The Forge, in the world: its terrain drawn from the recipe (src/voxel), sculpted at a desk with the mouse and in a
 * headset with the trigger, undone and redone, its state root shown, and the visitor kept on its ground.
 *
 * Two things here stand in for kit hooks that don't exist yet (see the PR, and docs/backlog/forge-hash-to-world.md):
 * - the kit's walk keeps the visitor's feet at y = 0, so the Forge lowers its terrain under them instead
 *   (`groundOffset`), eased only while they walk, never while they stand and sculpt;
 * - the kit draws its own floor at y = 0 across everything, so the Forge hides it (`hideKitFloor`).
 */
import type { OfferWords } from "./offer.js";
import { drawnFrom, writeDrawing, type From } from "./day-names.js";
import type { Beside } from "./stream-writer.js";
import type { Author } from "./workshop-names.js";
import { begunBefore } from "./library.js";
import type { Keeping } from "./kept-bar.js";
import { GROUND_HERE, NOT_WRITTEN, SOMETHING_HERE } from "./standing.js";
import { ELSEWHERE } from "./stream-state.js";
import { DarkMoment } from "./dark-moment.js";
import { onlyFace, chosen } from "./delete-chosen.js";
import { forField } from "./list-keys.js";
import { isTestMap } from "./test-maps.js";
import { landscapeTexture } from "./voxel/forms.js";
import { ElevationEditor } from "./elevation-tools.js";
import { prepareElevation } from "./elevation-preview.js";
import { Landscape, waterHeight } from "./landscape.js";
import { CHANGED, CLOSED_IN, Landing, STEP_BACK, TOO_NEAR, type Site } from "./landing.js";
import type { Landed } from "./landing-job.js";
import type { RecordStep } from "./workshop-records.js";
import type { AgentGuest } from "./agent-guest.js";
import { HELD } from "./around.js";
import type { Builder } from "./builder.js";
import { EditorErrors, type Context as IssueContext } from "./editor-errors.js";
import {briskPress,handsOff,heardPad,isPhoto,noteWorld,repliesUp,startingForm,type BriskGround} from "nswp-sdk/three";
import {SWIM_DEEP,VerticalMotion,motionOf} from "./motion.js";
import {BedLine,Swimming,firstSwim} from "./swimming.js";
import {keepStrokes} from "./stroke-place.js";
import type { TerrainEditor } from "./terrain-editor.js";
import { RegionMaps, RegionStage } from "./region-stage.js";
import { firstShaders, warmLights } from "./first-shaders.js";
import { bedsAhead, regionCover, regionTiles } from "./release.js";
import { newBeds } from "./beds-ahead.js";
import { unpackPlants, type RegionCover, type WorkerCover } from "./region-cover.js";
import type { CostPart } from "./costs.js";
import type { ShadowPart } from "./shadow-test.js";
import type { SizePart } from "./size-test.js";
import type { BlossomTiles, Stage } from "./blossom-tiles.js";
import { EditorPreview } from "./editor-preview.js";
import { TerrainBatches, terrainMesh } from "./terrain-batches.js";
import { HorizonRender } from "./horizon-render.js";
import { combineStudio, separateEyes, StereoDraw } from "./stereo-draw.js";
import { Visibility } from "./visibility.js";
import { RoomView } from "./room-view.js";
import { detailReading } from "./performance.js";
import { cornersCarry } from "./pixel-work.js";
import { cantDraw } from "./cant-draw.js";
import { openThings } from "./things-choice.js";
import {FrameBudget} from "./frame-budget.js";
import {fullSizeCuts, questBudget, terrainPressure as terrainLoadFor} from "./quest-budget.js";
import {TestClock} from "./test-readout.js";
import {ViewSample,terrainDetail} from "./detail.js";
import { scaleGuide } from "./scale-guide.js";
import { showsLines } from "./still-gray.js";
import { Wrist } from "./wrist.js";
import { CommentPen } from "./comment-pen.js";
import { hypot3 } from "@nswp/core";
import * as THREE from "three";
import type { WorldKit } from "../../shared/world.js";
import { sha256Hex, canonical } from "./voxel/canonical.js";
import {featureSize,presets,type Landform} from "./voxel/forms.js";
import { BrushInHand, firstAtTable, drawnPitch, finest, shownErosion, type Sizes } from "./brush-in-hand.js";
import {Mechanics} from "./mechanics.js";
import { StoryShow } from "./story-show.js";
import {Workshop} from "./fx.js";
import {Stickers} from "./decals.js";
import {changedSurfaces} from "./voxel/surface.js";
import {smoothTarget} from "./voxel/smooth.js";
import {HOLLOW_MIN,clearOf,floorOf,mayHollow,overCave,reachDown,room,touched} from "./voxel/hollow.js";
import {brushPatch} from "./voxel/skin-brush.js";
import {foundations} from "./voxel/foundations.js";
import { boxColumns, chunkColumns, COLUMN, shoreColumns, shoreGround, type ShoreGround } from "./voxel/shore-ground.js";
import {foundationChunks,liftedBox,strokeBox,STROKE_MARGIN_MM} from "./voxel/field.js";
import {BasinCache,channel,changedChannels,basin,nextStrokeId} from "./voxel/basins.js";
import { groundSample } from "./recent-ground.js";
import { sameWaters,sculptedBasin,adjustedStudio,bedChunks,candidateChunks, chunksTouched, fieldReader, keyOf, parseKey } from "./voxel/field.js";
import {physical,flowPoints} from "./voxel/flow.js";
import { pullAt, pulledProfile, pulledRadius, pulledStrength, reaches } from "./brush-reach.js";
import { RidgeDrag } from "./voxel/sculpt-drag.js";
import type { StrokeFrame, PreparedStroke } from "./voxel/stroke-job.js";
import { LatePress } from "./late-press.js";
import { updateProbes } from "./lighting-probes.js";
import { LooseThings } from "./loose-things.js";
import { comingNext, freeShapes, roundShapes, tooHigh, tooNew, waterJoins } from "./new-kinds.js";
import { planCommand, type Page } from "./workshop.js";
import type { SelectCommand } from "./studio-select-commands.js";
import { previewCloudShadows, previewSkyEffect, type CloudPreview } from "./sky-controls.js";
import { canMend, mended, mendWords } from "./water-mend.js";
import { newRecipe, LIMITS, normalizeEdits, landscapePitch, landscapeBounds, formatNeeded, recipeText, strokeFrame, type BrushProfile, type Recipe, type Stroke } from "./voxel/recipe.js";
import { groundMaterial, Blockout, type Tool } from "./blockout.js";
import { copyChosen } from "./shape-tools.js";
import { waterName } from "./water-choice.js";
import { picturesFor } from "./leaf-pictures.js";
import { FreshGround } from "./fresh-ground.js";
import { toPlan } from "./voxel/frame.js";
import { knots, lerp } from "./voxel/sketch.js";
import { outside, validateClearance } from "./voxel/architecture.js";
import { studio, layout, type Block, stairCount, type Studio } from "./voxel/studio.js";
import {EditorHandles} from "./transform-selection.js";
import type {TransformTool} from "./transform-handles.js";
import { checkArrival, withinWalkArea, defaultEntrance, entrance, type Spawn, type ArrivalCheck } from "./entities.js";
import { ArrivalMarkers } from "./markers.js";
import { facing, lastBuilt, LOOK_MS, standAt } from "./arriving.js";
import { Volumes } from "./volumes.js";
import { Displays } from "./displays.js";
import { soil } from "./support.js";
import { EditorEye, toMiddle, viewCentre, keepsRig } from "./editor-eye.js";
import { atLens, Flashlight, spotAhead, torchAir, torchSpot, wallAhead } from "./flashlight.js";
import { Overview, CLOSEST} from "./overview.js";
import {surfaces3D,highland} from "./geology.js";
import { sculpt,type Coating,type ToolBrush } from "./catalog.js";
import type { Coop } from "./coop.js";
import type { Focus as Palette } from "./workspace.js";
import { GroundBaker } from "./ground-bake.js";
import { stalePages, volumePages } from "./bake-plan.js";
import { applyEdit, difference } from "./collaboration.js";
import { farScenery } from "./far-switch.js";
import { FarScenery } from "./far-scenery.js";
import { onto, whyWords } from "./coop-join.js";
import { Skybox } from "./skybox.js";
import { PlacedModels } from "./studio-instances.js";
import { noRoom, titleOf, type Piece } from "./library-models.js";
import { withVans } from "./van-choice.js";
import { looseProp } from "./fx-data.js";
import { editChosen, refusesMark } from "./model-choice.js";
import { resizedMap, type MapSide } from "./map-size.js";
import { putModel, assetId, studioStamps, type Pose } from "./studio-assets.js";
import type { Model } from "./studio-model.js";
import { device } from "./device.js";
import { checked, countWork, MAX_BYTES, SCULPT_BUDGET, SCULPT_LIMIT, sculptWork, thumbnail } from "./library.js";
import { readBudget } from "./voxel/sculpt-budget.js";
import { stillRight, type Drawn } from "./voxel/drawn.js";
import { stillColumns } from "./voxel/touched.js";
import { airDistance,tilePlan,activeFocus,previewTiles,streamedPlan,nextFocus,type Focus,type Tile } from "./voxel/residency.js";
import { Planting } from "./planting.js";
import type { Plant } from "./voxel/studio.js";
import { MeshJobs } from "./jobs.js";
import { groundAhead } from "./voxel/ahead.js";
import type { MeshAnswer } from "./voxel/worker.js";
import { StrokeClock } from "./stroke-clock.js";
import { undone, type Undone } from "./undone.js";
import { HandButtons, shortWord, toolWord, type HandNow } from "./hand-buttons.js";
import { tapStays } from "./held-press.js";
import { HeldLight } from "./held-light.js";

type Mode = "off" | Stroke["op"];
const brushColor = (mode: Mode) => mode === "erode" ? 0x69def1 : mode === "dig" ? 0xff9a3c : 0x8cff6a;
type ElevationState=Pick<Recipe,"terrain"|"studio">;
type DrawingEdit = {at:number;from:number;whole:true;before:Recipe;after:Recipe;later?:Stroke[];others?:[Stroke[],Stroke[]];visit?:(redo:boolean)=>void} | { at: number; before?: Studio; after: Studio | undefined; gone?: Undone; theirs?: RecordStep[]; visit?:(redo:boolean)=>void };
type Change = "layout" | "load" | "commit" | "undo" | "redo";

// Requests can outpace the workers. Only the completed snapshot is public.
interface Snapshot {
  recipe: Recipe;
  frame?: StrokeFrame;
  work?: number;
  root: string | null;
  /** The strokes Undo goes through: those of the world as it was opened and the person's own, done and undone. */
  history: Stroke[];
  /** Strokes on screen that others made since. They stand in the recipe by their numbers, and no Undo of this person counts them. */
  others?: Stroke[];
  revision: number;
  saved: boolean;
  /** The recipe's canonical words, whose hash the root is. */
  text?: string;
  saveBytes?: number;
}

/** The brushes one starts with on foot (m), and the height they share (mm). */
const usualBrushes = { add: sculpt.add.radiusMm / 1000, dig: sculpt.dig.radiusMm / 1000, erode: 2.5, smooth: 2.5, height: 400 };
const BRUSH_MIN_M = 0.5,
  POINT_SPACING = 0.25;
/** Faster than this along the ground (m/s) is walking: the ground under them is followed. Slower, it is kept. */
const WALKING = 0.35;
// In play, measure from the last ground sample so slow steps accumulate, but tracking jitter does not.
const FOOT_SPACING = 0.012;
/** How far above their feet a spot may be clear for them to step there (m): no walking into a wall. */
const STEP_UP = 1.2;
/** Where the ground is looked at round somebody's feet, in metres: under them, and within reach. */
/** What somebody builds that can move the ground: water, houses that level it, and the settings that take it away. */
const GROUND: ReadonlySet<string> = new Set(["rest", "mark", "water", "block", "joint", "volume"]);
/** And what they could stand in, or hold. */
const SOLID: ReadonlySet<string> = new Set([...GROUND, "thing", "model", "plant", "sign", "entrance"]);
/** Why something can't stand there just now, though it can as soon as they are elsewhere or let go. */
const LATER: ReadonlySet<string> = new Set([STEP_BACK, TOO_NEAR, CLOSED_IN, HELD]);
/** One whose brush comes no nearer than this, in mm, isn't at their feet. */
const NEAR = 1300;
const REACH = [[0, 0], ...[0.5, 1].flatMap((far) => Array.from({ length: 8 }, (_, i) => [far * Math.cos(i * Math.PI / 4), far * Math.sin(i * Math.PI / 4)]))] as [number, number][];
// Keep the terrain slope allowance separate from the thickest walkable construction step.
const SLAB_STEP = 0.501;
/** In the livelier way of moving: how much higher than their feet a slope, or a floor, may be come down on (m). */
const AIR_SLOPE = 0.35;
/** How far apart (m) the eye's room is looked at down a fall. */
const FALL_LOOK = 0.1;
const AIR_STEP = 0.05;
/** And how fast the ground under a walk is caught up with: a sprint climbs four metres in a second. */
const BRISK_EASE = 18;
const NO_ROOM = "The ground would push you into what is above you.";
/** How long a standing visitor takes to settle onto ground an edit changed under them (s): one eased move. */
const SETTLE_S = 0.3;
/** Where a floor goes from under them it takes longer: so much more for each metre down (s), and never more than this in all. */
const DOWN_S = 0.3, DOWN_MOST_S = 1.8;
/** Air kept round the eye (m): the eye and a point this far each way along each axis. The camera's near plane is 0.05 m. */
const EYE_CLEAR = 0.3;
/** The same in the livelier way of moving, where a crouch or a fall takes the eye down past a bulge: this near is in it. */
const EYE_CLOSE = 0.1;
/** Up out of rock by more than this (m) is no way for somebody who only jumped at a cliff. */
const OUT_MOST = 0.6;
/** How far above the ground under it a sign hangs (m), and where each stands (the recipe's frame, m: x, z). */
const SIGN_LIFT = 1.7;
export const WELCOME_AT: [number, number] = [-1.6, -3];
const noPreviews: ReadonlyMap<string, THREE.Mesh | null> = new Map();
const HASH_AT: [number, number] = [1.5, -3];
/** How a ray is stepped through the field to find the ground (m), and how far it looks. */
const AIM_STEP_M = 0.125,
  AIM_FAR_M = 60,
  BRUSH_OPACITY = 0.25;
/** Bounded rolling timings. Reuse the summary across input and status notifications. */
class Timings {
  private readonly values: number[] = [];
  private count = 0;
  private last = { n: 0, p50: null as number | null, p95: null as number | null };
  push(ms: number): void {
    this.values[this.count++ % 128] = ms;
  }
  summary() {
    if (this.last.n !== this.count) {
      const sorted = [...this.values].sort((a, b) => a - b);
      const pct = (p: number) => Math.round(sorted[Math.floor(sorted.length * p)]! * 10) / 10;
      this.last = { n: this.count, p50: pct(0.5), p95: pct(0.95) };
    }
    return this.last;
  }
}

/** The ground as it has just come in. `plants`: they keep the height they were shown at, and are planted a picture later. */
interface Past { edits: readonly Stroke[]; tiles?: ReadonlyMap<string, Tile>; plants?: boolean }

/** A world being opened, ready to be put in. */
type Prepared = { meshes: (THREE.Mesh | null)[]; maps: RegionMaps; cover?: WorkerCover; hideHeat?:(root:THREE.Group)=>Generator<string,void>|undefined };
type Opened = { meshes: (THREE.Mesh | null)[]; maps: RegionMaps; cover: WorkerCover };
type Crossing = {
  r:Recipe; focus:Focus; plan:ReturnType<typeof streamedPlan>;
  encoded:ReturnType<typeof strokeFrame>; hash:string;
  answers:MeshAnswer[]; meshes:(THREE.Mesh|null)[]; edge:THREE.Group;
  dx:number; dz:number; stream?:BlossomTiles; consumed:boolean; shore?:ShoreGround;
};
/** Where the next opened world sets somebody down in place of its entrance: the ground to make first (m), and the arrival itself. False: the entrance after all. */
/** The person's strokes with others' among them, by their numbers. Two with the same number: only while one that has gone still waits to go. */
function woven(line: Stroke[], others?: readonly Stroke[]): Stroke[] {
  if (!others?.length) return line;
  const all: Stroke[] = [];
  let i = 0, last = 0;
  const add = (s: Stroke) => {
    const id = Math.max(s.id, last + 1);
    last = id;
    if (id !== s.id) {
      const kept = renumbered.get(s);
      if (kept?.id === id) s = kept; else renumbered.set(s, (s = { ...s, id }));
    }
    all.push(s);
  };
  for (const o of others) {
    while (i < line.length && line[i]!.id <= o.id) add(line[i++]!);
    add(o);
  }
  while (i < line.length) add(line[i++]!);
  return all;
}
const TOO_FULL = "Keep the landscape and skybox below 1 MiB including save details.";
const HIGH_UP = "Something stands high up on it. Take that away first.";
const renumbered = new WeakMap<Stroke, Stroke>();
const alike = (a: readonly Stroke[], b: readonly Stroke[]) => a.length === b.length && a.every((s, i) => s === b[i]);
const atFeet = (s: Stroke, { x, z }: { x: number; z: number }) => { const b = strokeBox(s); return b[0] <= x * 1000 + NEAR && b[3] >= x * 1000 - NEAR && b[2] <= z * 1000 + NEAR && b[5] >= z * 1000 - NEAR; };
/** The same world with these strokes: they can widen it upwards, or need a newer form. */
function grounded(r: Recipe, edits: Stroke[]): Recipe {
  const { format: _, ...rest } = r, boundsMm = landscapeBounds(r.boundsMm, edits, !!r.terrain.map), format = formatNeeded(r.studio, edits, r.terrain, boundsMm[3]);
  return { ...rest, edits, boundsMm, ...(format ? { format } : {}) } as Recipe;
}
/** How many strokes two rows begin with together. */
function shared(a: readonly Stroke[], b: readonly Stroke[]) {
  let n = 0;
  while (n < a.length && a[n] === b[n]) n++;
  return n;
}
/** Others' steps, how one of the person's own layouts from before is told with them in it, and what names the pieces in those. */
export type Theirs = { steps: RecordStep[]; name(layouts: readonly (Studio | undefined)[]): void; carry(s: Studio | undefined, steps: readonly RecordStep[]): Studio | undefined; /** These strokes as they are now: with another number, or gone. */ strokes(list: readonly Stroke[]): (Stroke | undefined)[]; /** `r`'s layout with these steps in it, where they aren't on screen. `was`: the one before it. */ weave(was: Recipe, r: Recipe, steps: readonly RecordStep[], by?: Author): Studio | undefined; /** The same layout made anew: its pieces have the names of these. */ again(from: Studio, to: Studio): void; /** Who made these. */ whose(list: readonly Stroke[], steps?: readonly RecordStep[]): string };
export type Arrival = { x: number; z: number; land(): boolean; signal?: AbortSignal };
const FLOOR_ONLY="Under ground, Smooth works on the floor for now, not on walls and ceilings.", NARROW="It is too narrow here for Smooth. Try the middle of the floor.",
  THIN="The ground over this cave is too thin for Smooth.", SMALLER="There is a cave below. The brush got smaller, so the cave stays as it is.";
export class Forge {
  private gizmo?:EditorHandles;
  get handles(){return this.gizmo??=new EditorHandles();}
  /** The small toolbar's choice: move, scale or rotate. One for the world and for Studio. */
  transformTool:TransformTool="move";
  /** A headset shows every grip at once until one kind is chosen on the wrist. */
  private handTool?:TransformTool;
  /** What is in force on the display one looks at. */
  get gripTool(){return this.inXR?this.handTool:this.transformTool;}
  private steers?:ViewSteer;
  /** The view moved without a mouse: by the buttons in the corner, or two fingers on a touchpad. */
  get steering(){
    return this.steers??=new ViewSteer({
      group:this.group,
      free:()=>(this.view.active||!!this.bench?.active)&&!!this.camera&&!this.inXR&&!this.playing&&!this.shut,
      camera:()=>this.camera as THREE.PerspectiveCamera,
      studio:()=>this.bench?.active?this.bench:undefined,
      chosen:()=>{this.syncHandles();return this.handles.source?.center;},
      ahead:(eye,way)=>this.sight(eye,way),
      near:metres=>{this.nearest=metres;},
      turn:(at,turn,tip)=>{this.stepView(part=>this.view.orbit(at,turn*part,tip*part));},
      move:(from,to)=>{this.stepView(part=>this.view.drag(from,from.clone().lerp(to,part),0));},
      zoom:(eye,at,ratio)=>{this.zoomView(eye,at,ratio);},
      tool:()=>[this.mode,this.blockout.tool,this.pen.enabled,this.view.landing,!!this.bench?.active].join(),
      changed:()=>{this.brush.visible=false;this.note();},
    });
  }
  setTransformTool(tool:TransformTool){
    this.steers?.keep(undefined);
    if(this.inXR)this.handTool=this.handTool===tool?undefined:tool;
    else this.transformTool=tool;
    // A piece just drawn is still chosen while its drawing tool is in hand. Its widgets belong to Select.
    const b=this.blockout;
    if(!this.bench?.active&&b.pick&&b.tool&&b.tool!=="select"&&(b.selectedBlock||b.tool!=="light"))this.setMode("off","select");
    this.syncHandles();
    this.kit.controls.add();
  }
  private syncHandles(){
    if (this.far?.sync(this,!this.inXR && !!this.kit.editorCovered?.())) return;
    const b=this.blockout,grips=this.gripTool;
    if(b.grips!==grips&&!b.drawing){b.grips=grips;b.highlight();}
    if(this.gizmo||grips)this.handles.grip=grips;
    if(this.landforms?.rocks.active)return this.landforms.rocks.handles(this.playing||this.switching||
      !!this.pending||!!this.team?.active||!!this.stream||(!this.inXR&&!!this.kit.editorCovered?.()));
    if(this.cast?.active)return this.cast.handles(this.playing||this.switching||!!this.pending||
      !!this.team?.blocked||!!this.stream||this.view.landing||(!this.inXR&&!!this.kit.editorCovered?.()));
    if(!this.handles.source&&!this.bench?.active&&(this.playing||!b.tool||
      (b.tool==="land"&&!b.rockMode&&b.layer!=="road")))return;
    this.handles.sync(this,this.playing||this.shut||!this.built||!!this.opening||!!this.pending||
      !!this.team?.outside||!!this.stream||!!this.placing||this.view.landing||this.pen.enabled||this.elevation.open||
      (!this.inXR&&!!this.kit.editorCovered?.()));
  }
  library?: import("./library-panel.js").Library;
  /** The plant panel's own part of the inspector: what a held slider tries out, and the way back to the brush (tree-tools.ts). */
  plantMenu?: { trying(id: string, value: number): boolean; leave(): boolean };
  visitLibraryExamples?: () => void;
  store?: import("./store-panel.js").Store;
  modelInHand?: import("./model-in-hand.js").ModelInHand;
  /** What the R key and the stick turn: a model in hand, or a character. */
  private get turnable(){return this.modelInHand?.held?this.modelInHand:this.cast?.inHand?this.cast:undefined;}
  /** The stick that turns a model in hand: on foot the one that turns the person otherwise. */
  private get turnSide(){return !this.view.active && this.kit.comfort?.moveHand==="right" ? "left" : "right";}
  private sideways(src:unknown){return heardPad(this.renderer?.xr.getSession(), src as Parameters<typeof heardPad>[1])?.axes[2] ?? 0;}
  private turnHeld(palette:boolean,src:{handedness:string}|undefined|null){
    if(!palette && src?.handedness===this.turnSide)this.turnable?.turn(this.sideways(src));
  }
  /** On foot with a model in hand that stick turns the model, and the person stays as they are. */
  get turnsModel(){
    if(!this.inXR || this.view.active || !this.turnable || this.kit.editingBlocked?.() || this.kit.editorPaletteOpen?.())return false;
    const src=this.hands.find(h=>h?.handedness===this.turnSide);
    return !!src && Math.abs(this.sideways(src))>.1;
  }
  declare cast?: import("./character-level.js").ChrLevel;
  declare chrUpdate?: (dt: number) => void;
  /** The Studio branch says that its own tools are on the screen: the world's sheet then stays shut in Studio. */
  studioShell=false;
  /** The particle editor (particle-tool.ts), and what opens it, on one effect if that is given. Not in a build with --no-particles. */
  particles?: import("./particle-tool.js").ParticleTool;
  openParticles?:(effect?:import("./effect-editor.js").Key)=>void;
  /** The full-size panel over the view, if one is open (full-panel.ts). */
  fullPanel?:{close():void};
  bench?: import("./studio-bench.js").Workbench &
    Partial<Pick<import("./painted-model-bench.js").PaintedBench, "importedHistory" | "brushPointer" | "dragPaint" | "openModel">>;
  /** `back`: to the mode they came from, with what they had chosen and in hand there. */
  closeStudio(back = true) {
    if (this.panel !== "studio" || buildEnabled && back && leaveStudio(this)) return;
    this.panel = "terrain";
    this.bench?.frame();
    this.kit.controls.add();
  }
  team?: Coop;
  readonly group = new THREE.Group();
  readonly objects=new PlacedModels(this.group);
  /** Takes a placed model to the Studio, as a copy to work on (tools.ts). */
  editModel?:(asset:import("./studio-assets.js").Asset)=>void;
  get farPictures(){return this.objects.picturesOn;}
  set farPictures(on:boolean){this.objects.setPictures(on);}
  readonly previewMode = new EditorPreview();
  readonly visibility = new Visibility();
  readonly stereoDraw=separateEyes||combineStudio?new StereoDraw(separateEyes,combineStudio):undefined;
  readonly roomView = new RoomView();
  readonly terrainStats={reduced:0,triangles:0,full:0};
  readonly frameBudget=new FrameBudget(questBudget);
  private readonly budgetEye=new THREE.Vector3();
  private terrainLoad=0;
  private terrainXR=false;
  private readonly terrainSample=new ViewSample();
  private readonly terrainBatches=new TerrainBatches();
  private readonly floorCover=new FloorCover();
  private readonly horizon=new HorizonRender(this.group);
  readonly mechanics:Mechanics;
  readonly story:StoryShow;
  impact(object:THREE.Object3D,at:THREE.Vector3,origin=this.localEye){
    if (!this.playing || this.switching || this.view.active || this.blockout.state.visitors?.items === "none") return;
    this.group.worldToLocal(at);
    const direction = at.clone().sub(origin);
    this.blockout.water.ripples?.shot(origin,direction);
    const hit = this.fx.strike(object, at, direction);
    if (!hit) return;
    if (hit.site.kind === "Crate") this.mechanics.impact(hit.id, direction);
    const ch = hit.site.onHit;
    if (ch) this.displays.signals.send(ch, !this.fxSignal(ch), "impact");
  }
  readonly localEye=new THREE.Vector3();
  /** What steel in a visitor's hand reflects of a place whose light is finished ahead of time. Not there before such a place is. */
  private heldLight?:HeldLight;
  private readonly heldLooks=new THREE.Vector3();
  private actionButtons = 0;
  private holdPointers = new Set<number>();
  private buttons(pressed: number, allowed: boolean) {
    const changed = pressed ^ this.actionButtons;
    if (!changed) return;
    this.actionButtons = pressed;
    const names = ["xr:A", "xr:B", "xr:Y", "xr:Trigger"];
    for (let i = 0; i < names.length; i++) if (changed & ~pressed & (1 << i)) this.displays.release(names[i]);
    if (!allowed) return;
    for (let i = 0; i < names.length; i++) {
      if (!(changed & pressed & (1 << i))) continue;
      if (i === 0 && (pressed & 8)) continue;
      if (this.displays.activate(names[i])) break;
    }
  }
  private get rightHand() {
    return this.hands[0]?.handedness === "right" ? 0 : this.hands[1]?.handedness === "right" ? 1 : -1;
  }
  /**
   * What a hand holds down, by button, as far as the world may hear it, by the kit's rule: nothing while the headset's
   * own keyboard or menu is in front, nor what was already down as that went, until it is let go. Read no pad directly.
   */
  private pressing(source?: XRInputSource | null) {
    return source ? heardPad(this.renderer?.xr.getSession(), source as Parameters<typeof heardPad>[1])?.buttons : undefined;
  }
  // Only reserve A in worlds that opted in. X remains jump, including when
  // pointing at a panel. The kit asks before it dispatches the jump edge.
  get usingPrimary() {
    return this.inXR && this.displays.inputs.vr === "A" &&
      !!this.pressing(this.hands[this.rightHand])?.[4]?.pressed;
  }
  readonly surroundings?:Surroundings;
  /** What the water shows on this device, where this build can show more than the sky. */
  readonly reflections?:WaterReflections;
  /** Set while Studio is open for somebody who came on foot (studio-return.ts). */
  afterStudio?:()=>void;
  /** "Reflections in water" as it is set, or as this device can do it. */
  private showWater(){
    const {surroundings:water,reflections:shown}=this;
    if(!water||!shown)return;
    if(water.showing&&water.plane?.broken)shown.broken=true;
    water.show(shown.shore);
    // Only pictures with a reflection in them, and with nothing else on its way, tell how fast this device is for it.
    if(water.plane?.count&&this.ready&&!this.settling&&!this.busyDrawing&&!document.hidden&&!this.frameBudget.holding)shown.drawn(performance.now());
    else shown.rest();
  }
  updateEffects(dt:number){
    this.dark.tick(dt);
    this.afterStudio?.();
    this.builder?.update(dt);
    this.guest?.update();
    if(this.particles?.frame(dt))return;
    if (!this.standingTest) this.objects.animate(dt,this.playing,this.fxSignal,this.fx.pose,this.fx.preview,this.trackSignal);
    const rooms=this.blockout.coatings.shade.rooms;
    if(!rooms.reflections)this.fx.probe.endRoom();
    else if(this.renderer && this.ready && !this.refining && !this.busyDrawing && !this.fx.stroke && this.group.visible &&
        (this.playing || this.previewMode.mode==="game") && (!this.bench?.active || rooms.testing))
      this.fx.roomCapture(this.renderer,dt);
    if(this.surroundings&&this.renderer&&this.camera&&this.built){
      this.showWater();
      this.surroundings.step(this.renderer,this.meshes.values(),
        this.recipe(),this.localEye,dt,!this.ready||this.busyDrawing||this.settling||!!this.fx.stroke||!!this.placing||
        !!this.kit.crossingActive?.()||!!this.bench?.active);
    }
    this.fx.tick(dt,this.renderer,this.localEye,this.view.active,this.playing,this.fxSignal,this.trackSignal,this.camera,
      readVan && this.view.active && this.camera ? this.editorEye.position : this.localEye, !!this.standingTest);
    if (this.standingTest) return;
    this.bakeStep();
    const blocked = this.switching || (this.inXR ? this.kit.editingBlocked?.() : this.kit.editorCovered?.());
    const ray = this.inXR && this.playing && this.rightHand >= 0
      ? this.renderer!.xr.getController(this.rightHand) : undefined;
    this.displays.update(this.localEye,blocked || this.inXR ? null : this.camera,!blocked && ray?.visible ? ray : undefined,
      this.inXR && !!this.pressing(this.hands[this.rightHand])?.[1]?.pressed);
    if(!this.playing)this.playedOn=undefined;
    this.mechanics.tick(dt,this.localEye,this.playing?this.playedOn??this.root:null,this.fxSignal,this.published,this.displays.signals);
    this.story.update(dt,this.localEye,this.camera,this.inXR);
    if(this.renderer)this.blockout.water.ripples?.frame(this,this.renderer,dt,this.kit.controls.theme.motion&&!handsOff(this.headset),this.hands);
    this.fx.lines();
    if (ray) {
      const right = this.pressing(this.hands[this.rightHand]);
      const other = this.hands[1-this.rightHand];
      const left = other?.handedness === "left" ? this.pressing(other) : undefined;
      this.buttons((this.usingPrimary ? 1 : 0) | (right?.[5]?.pressed ? 2 : 0) |
        (left?.[5]?.pressed ? 4 : 0) | (right?.[0]?.pressed ? 8 : 0), !!ray.visible && !blocked);
    } else this.buttons(0,false);
    this.displays.send(this.renderer);
  }
  private trackSignal=(channel:number,on:boolean)=>{
    if(this.playing && !this.mechanics.following && this.displays.signals.active(channel)!==on)this.displays.signals.send(channel,on,"timeline");
  };
  private fxSignal=(channel:number)=>this.displays.signals.active(channel);
  private readonly editorEye=new EditorEye();
  /** The flashlights on what people hold. */
  readonly torch: Flashlight;
  private readonly torchEnds: ReturnType<typeof wallAhead>;
  private readonly torchStands: ReturnType<typeof atLens>;
  private readonly betweenEyes=new THREE.Vector3();
  private readonly fromHead=new THREE.Vector3();
  private viewOnMap=false;
  private waitingFocus?:Focus;
  private waitingSince=0;
  private widen=false;
  /** Read the pages a wider reach now covers, though nobody moved: the rings otherwise only follow a changed focus. */
  widenDetail(){this.widen=!!this.stream?.spatial;}
  /** Terrain detail is still on its way. */
  get settling(){return this.refining||this.widen;}
  updateDetail(head: {x:number;y:number;z:number},dt=0) {
    if(quality.stream)streamBudget.frame(this.inXR && this.playing && this.ready && !this.view.active, this.renderer?.xr.getSession()?.frameRate || 72);
    this.group.worldToLocal(this.localEye.set(head.x,head.y,head.z));
    const table=this.view.active && this.camera;
    this.viewOnMap=!!table && this.editorEye.update(table,this.group,this.recipe().terrain.baseMm/1000,this.view.side/2,this.blockout.soil);
    // Both eyes share what is chosen for the head, so it is chosen for the middle between them.
    const eye=table?this.editorEye.position:this.betweenEyes.set(head.x,head.y,head.z);
    if(!table){
      if(this.camera)eye.add(toMiddle(this.camera,this.fromHead));
      this.group.worldToLocal(eye);
    }
    // All the way in, trees in the narrow view are as good as nearer. Not on the way, or every frame would choose again.
    const closer=this.kit.closerLook?.()??1;
    this.blockout.planting.closer=closer>3?closer:1;
    this.surveyVans?.update(this.blockout.state.vans,eye,this.view.active);
    const budget=this.frameBudget;
    if(!this.inXR || !this.playing)budget.reset();
    // Nobody walks or falls so far from one picture to the next.
    const {fine,shade}=this.blockout.coatings,travelled=this.budgetEye.distanceTo(this.localEye)>4;
    this.budgetEye.copy(this.localEye);
    if(!this.inXR || !this.playing || !this.ready || travelled || fine?.preparing || shade.programs.preparing)budget.arrive();
    const terrainXR=this.inXR && this.playing;
    const targetLoad=terrainLoadFor(budget.level,terrainXR);
    // A stationary switch back to editing must restore the ordinary cuts.
    if(targetLoad!==this.terrainLoad || ((fullSizeCuts || quality.land>0) && terrainXR!==this.terrainXR)){
      this.terrainXR=terrainXR;
      this.terrainLoad=targetLoad;
      this.terrainSample.invalidate();
    }
    this.fx.batch.pressure=this.blockout.water.pressure=this.material.terrainPressure.value=budget.pressure;
    this.recycle(24);
    this.fx.updateSpray();
    // An edit, account change or entry into the table cancels the preview
    // even if adaptive detail is paused or this scene no longer has ground.
    if(this.approachDistrict && this.approached && (!this.playing || this.view.active || !this.tiles)){
      this.approached=false;
      this.approachDistrict(0,0);
    }
    if(this.tiles || this.stream?.spatial)this.updateAdaptive(eye);
    void this.lighten();
    if(!this.switching)this.horizon.sync(this.stream);
    if(this.woods)for(const trees of this.woods){
      trees.lowPoly=this.blockout.planting.lowPoly;
      trees.middleLOD=this.blockout.planting.middleLOD;
      trees.closer=this.blockout.planting.closer;
      trees.viewer(head.x,head.z,false,head.y,eye,dt,this.camera);
    }
    this.blockout.planting.viewer(head.x,head.z,this.view.active,head.y,eye,dt,this.camera);
    this.covers?.view();
    if(!this.view.active)this.blockout.atmosphere.follow(eye,this.blockout.halfExtent/1000);
    this.blockout.water.coast.viewer(eye);
    this.objects.viewer(eye);
    this.objects.shades(this.blockout.atmosphere.shadeAt,()=>this.blockout.atmosphere.stirs());
    this.blockout.measure(showsLines(this,this.recipeNow));
    this.blockout.viewer(eye,this.view.active,!this.playing && !this.bench?.active,dt);
    if (this.terrainSample.moved(eye)) {
      const stats=this.terrainStats;
      stats.reduced=stats.triangles=stats.full=0;
      for(const m of this.meshes.values()){
        const g=m.geometry;
        const previous=g.drawRange.start;
        terrainDetail(g,eye,this.terrainLoad,terrainXR);
        if(previous!==g.drawRange.start)this.terrainBatches.dirty=true;
        if(g.drawRange.start)stats.reduced++;
        stats.triangles+=g.drawRange.count/3;
        stats.full+=g.userData.fullCount/3;
      }
    }
    if(this.landforms?.frame(this.jobs,this.meshes,this.brush,this.tiles))this.terrainBatches.dirty=true;
    if(this.terrainBatches.dirty)this.terrainBatches.rebuild(this.meshes,!!this.tiles);
  }
  /** `back`: gives back the tool of Build that made way for it. */
  placing?:{model:Model;yaw:number;scale:number;loose:boolean;placed?:boolean;back?:()=>void;like?:Pose;own?:Piece["own"]};
  /** `onFoot`: also at a person's own size, where they stand. Whoever asks for that says how it is put down. */
  placeModel(model:Model,yaw:number,scale:number,loose=false,onFoot=false,duplicate=false){
    if(!(this.view.active||onFoot)||!this.ready&&!this.goesIn)return this.refuse("Open the overview and finish the current edit first.");
    // In Studio nothing was in hand. What was before it comes back, and waits behind the thing to place.
    const studio=buildEnabled&&this.panel==="studio",back=studio||(!duplicate&&(!buildEnabled||!this.blockout.building))?undefined:this.placing?.back??this.toolInHand();
    if(studio)this.closeStudio();
    else this.setMode("off");
    this.placing={model,yaw,scale,loose,back};
    if(!onFoot)this.kit.controls.say("Point and press to place copies. Pan or put the tool away to finish.");
    if (!this.inXR) this.kit.closeEditor?.();
    this.note();
    this.kit.controls.add();
  }
  /** Build's tool and what is chosen, to be there again once a model in hand is put away. */
  private toolInHand(){
    const {mode,panel}=this,{tool}=this.blockout,again=this.blockout.holdChoice();
    if(!tool&&mode==="off")return;
    return ()=>{
      this.panel=panel;
      this.setMode(mode,tool);
      again();
      this.blockout.highlight();
    };
  }
  /** A duplicate returns to its source selection. Build may also have a waiting tool. */
  putAway(){
    const b=this.blockout;
    if(!this.placing)return this.cast?.putCopyAway()??false;
    if(this.placing.back)this.placing.back();
    else if(!b.building||!b.tool)return false;
    this.modelInHand?.drop();
    this.placing=undefined;
    this.kit.controls.add();
    return true;
  }
  readonly fx:Workshop;
  readonly surveyVans?:VanLine;
  readonly stickers=new Stickers(this.group);
  readonly blockout: Blockout;
  roomLight(on?:boolean|null,reflections=false){
    return this.blockout.coatings.shade.rooms.preview(this.blockout,on,reflections);
  }
  readonly far = farScenery ? new FarScenery() : undefined;
  readonly skybox = new Skybox(this.group, why => why ? this.refuse(why) : this.note());
  showSigns = false;
  showScale = true;
  private guide?: ReturnType<typeof scaleGuide>;
  toggleScale() {
    this.showScale = !this.showScale;
    this.placeSigns();
    this.note();
    this.kit.controls.add();
  }
  /** Open the desktop inspector, optionally on one palette or as the current tool's properties. */
  /** A thing is in hand to be put down: a panel that covers the map goes away. */
  clearMap?:()=>void;
  openInspector?:(palette?:Palette,forTool?:boolean)=>void;
  /** Open the terrain material editor, on the whole world (0) or one of the painted areas. */
  terrain?: TerrainEditor;
  openTerrain?:(area?:number)=>void;
  reviewWorld: () => string | null = () => null;
  /** The versions on this device that led to the one that is open. */
  cameFrom: () => Promise<string[]> = async () => [];
  /** The name of the world that is open, and the versions its list knows. */
  reviewAbout: () => { name: string | null; versions: { root: string; date: number }[] } = () => ({ name: null, versions: [] });
  /** An agent that builds here with them (agent-guest.ts). */
  guest?: AgentGuest;
  /** This version as a world of its own on this device, beside the open one, before this agent is let in. */
  keepAside: (agent: string) => Promise<void> = async () => { throw Error("There is no device to keep it on."); };
  saveState: () => { account: boolean; kept: "account" | "going" | "device" | "none" } = () => ({ account: false, kept: "none" });
  /** Its work gets saved as this world's newest version, as Save would do it. */
  keepAfter: () => Promise<void> = async () => {};
  /** The drawing from before the agent, into this world again, as one step of Undo. False: there is none, or it couldn't. */
  goBack: () => Promise<boolean | "unkept" | "busy"> = async () => false;
  saveNow: () => void = () => {};
  readonly elevation:ElevationEditor;
  readonly wrist = new Wrist(this);
  readonly pen = new CommentPen(this, () => this.kit.controls.add(), text => this.kit.controls.say(text));
  panel: "studio" | "comments" | "hud" | "team" | "visit" | "entities" | "build" | "lighting" | "terrain" | "nature" | "kits" | "particles" = "terrain";
  private covers?: GrassCovers;
  get coverPreview() {
    return this.covers ??= new GrassCovers(this,full=>{
      if(full)this.kit.controls.say("Preview full. Undo a stroke or clear the preview.");
      this.kit.controls.add();
    });
  }
  treePen?: import("./tree-sketch-tools.js").TreePen;
  private building: number | "mouse" | null = null;
  private get hand() {
    return this.elevation.hand ?? this.pen.hand ?? this.building ?? this.stroke?.hand ?? this.early?.hand;
  }
  /** Something somebody built is kept on this device: the drawing in front of them, or a world on their shelf. */
  get keptHere(): boolean {
    const r = this.recipe(), shelf = device.getItem(this.prefix + "library");
    return this.displayed.saved && (r.edits.length > 0 || !!r.studio) || !!shelf && shelf.length > 2;
  }
  get editing() {
    return !!this.cast?.active || !!this.landforms?.rocks.active || this.elevation.paintingRegion || !!this.placing || this.pen.enabled || !!this.blockout.tool || this.mode !== "off";
  }
  /** A line is drawn on the map with what is chosen. What one press puts down or picks isn't: at the map's edge nobody meant it. */
  private get drawsOnMap() {
    const b = this.blockout;
    return this.view.active && !this.view.landing && !this.elevation.open && !this.placing && !this.pen.enabled && !this.bench?.active &&
      (b.tool ? !b.rockMode && !b.pickingRoad && ["land", "plant", "path", "wall"].includes(b.tool) : this.mode !== "off");
  }
  rockStep(rocks:(redo:boolean)=>void) { this.localStep(rocks); }
  get lastLocal(){
    const edit=this.changes[this.cursor-1];
    return edit&&"local" in edit&&this.requested===edit.at ? edit.local : undefined;
  }
  localStep(local:(redo:boolean)=>void) {
    this.changes.splice(this.cursor);
    this.changes.push({at:this.strokes,local});
    if(this.changes.length>128)this.changes.shift();
    this.cursor=this.changes.length;
  }
  private readonly changes: ({at:number;local:(redo:boolean)=>void} | {at:number;mend:true;before:Recipe;after:Recipe} | DrawingEdit | {at:number;elevation:true;before:ElevationState;after:ElevationState} | { at:number; resize:true; before:MapSide; after:MapSide })[] = [];
  private cursor = 0;
  readonly view = new Overview(this.group);
  /** An edit being put in, or its undoing; or another place, or the way up to the map and down again. */
  private turning: false | "layout" | "edit" | "place" = false;
  /** Something else has the world at the moment: no tool, no save and no key does anything. */
  private get switching() { return !!this.turning || this.away; }
  private set switching(on: boolean) { this.turning = on && "edit"; }
  /** A same-world edit still blocks input while its replacement is pending. */
  get applyingLayout() { return this.turning === "layout" && !this.away; }
  /** Its account has gone, and this page has the only copy (alone.ts): nobody sees the world or reaches it. */
  away = false;
  private readonly shroud = new THREE.Mesh(new THREE.SphereGeometry(6, 16, 8), new THREE.MeshBasicMaterial({ color: 0x383838, side: THREE.BackSide, fog: false }));
  hide(on: boolean) {
    if (on === this.away) return;
    if (on) { this.setMode("off"); this.resetMotion(); }
    this.away = on;
    this.group.visible = !on;
    if (this.bench?.view) this.bench.view.root.visible = !on;
    // Around their head: the sky is the world's, too.
    this.shroud.frustumCulled = false;
    if (on) this.kit.scene.add(this.shroud);
    else this.kit.scene.remove(this.shroud);
    this.note();
    this.kit.controls.add();
  }
  /** Whether they have worlds, from this device or their account; nothing while that is being looked up (worlds.ts). */
  hasWorlds?: () => boolean | undefined;
  prepareRefresh?: () => Promise<boolean>;
  refreshSafe?: () => boolean;
  /** Leaving the page now would lose something (leaving.ts). My Worlds knows; a page without it keeps nothing. */
  leavingCosts?: () => boolean;
  /** The last change isn't on this device: it is being written, or couldn't be. */
  unkept = false;
  /** The last change couldn't be written to this device; and when one was last written, since this world was opened. */
  unwritten = false;
  keptAt?: number;
  /** What My Worlds knows of where this world is kept. */
  keeping?: Keeping;
  /** When the first thing was built in what is open since it was opened or saved. */
  begun?: number;
  /** The saved world that what is drawn now goes on from, as My Worlds knows it. */
  goesOnFrom?: () => From | undefined;
  /** What goes along with the drawing of a finished change, in the same change of the store. `by`: who made it, if not the person. */
  beside?: (r: Recipe, by?: Author) => Beside | undefined;
  /** Who has something built just now: by a landing, or the usual way. */
  private lands?: {by?:Author; touched?:(old:object)=>boolean};
  /** What a builder has just put in, until the device writes it down: it is told as theirs before anything of anybody else is. */
  private landed?: { r: Recipe; by?: Author };
  /** Before anything is saved or comes in: what stands here already is its builder's. */
  tellBuilt() { const l = this.landed; this.landed = undefined; return l && { r: l.r, beside: this.beside?.(l.r, l.by) }; }
  /** What was done, for the device to write down beside the drawing: by hand, or by `by`. */
  private tell(r: Recipe, by?: Author) { const built = this.tellBuilt(); return built?.r === r ? built.beside : this.beside?.(r, by); }
  private builds?: Forge["lands"];
  private layoutInput?: Studio;
  /** A command's change goes in, an agent's or one from the person's own rows, which has no author. */
  private commanded=false;
  /** Drawings with a later change on them that is on its way to the device with its edit, and whether it got there. */
  private readonly passed = new WeakMap<Recipe, Promise<boolean>>();
  private readonly dotRay = new THREE.Ray();
  private readonly dotFrame = new THREE.Matrix4();
  /** The arrows and the ring take a press, unless one of the chosen room's own dots is under it: the ring crosses them. */
  private turnOrMove(ray: THREE.Ray, id: number, down = false) {
    if (!this.handles.dragging && this.blockout.onDot(this.dotRay.copy(ray).applyMatrix4(this.dotFrame.copy(this.group.matrixWorld).invert()))) {
      this.handles.leave();
      return false;
    }
    return this.handles.point(ray, id, down);
  }
  get busyDrawing() { return this.handles.dragging || this.hand != null || this.blockout.drawing; }
  /** Drawing, or the ground of what was drawn is still being made. */
  get unfinished() { return this.busyDrawing || !!this.pending; }
  get transitioning() { return this.switching; }
  /** The page has the view: over the map, and on the way to it or to another place. */
  get hasView() { return this.view.active || this.away || this.turning === "place"; }
  /** An edit is being put in while they stand in it: no step is taken for as long, and where they look stays theirs. */
  get holdsStep() { return (this.turning === "edit" || this.turning === "layout") && !this.hasView; }
  // A world-local choice. Never overwrite the visitor's movement preference in other worlds.
  startOffer?: { visible(): boolean; name(): string; picture(): CanvasImageSource | null; now(): OfferWords;
    /** The bright button, and the one beside it. */
    go(): void; other(): void; dismiss(): void };
  openWorlds?:()=>void;
  closeWorlds?: () => void;
  worldsShown?: () => boolean;
  /** The list of worlds was opened on a page. */
  worldsOpened?: () => void;
  // A visiting workshop replaces its own watcher. The local plan belongs to the editor.
  localPlan?: { copy(s:Studio):Studio; shown(r:Recipe,other:boolean,by?:Author,touched?:(old:object)=>boolean,input?:Studio):void; play(on:boolean):void };
  private onFoot = false;
  get exploring(){return this.onFoot;}
  set exploring(on:boolean){this.onFoot=on;this.localPlan?.play(this.playing);}
  published = false;
  /** Strokes on somebody's shared world stand in this browser for the first time. */
  builtIn?: () => void;
  /** Another tab has built in this shared world too: theirs stays in this place, and what is on screen has one of its own. */
  builtApart?: (stream: BlossomTiles, place: string) => void;
  hudInspect = false;
  inspectingComments = false;
  /** Something covers the panel of Comments, or somebody signed in from there: it opens again once nothing covers it. */
  commentsBack = false;
  gameSession = 0;
  studioController(side: "left" | "right", ray = false) {
    const i = this.hands.findIndex(source => source?.handedness === side && !source.hand);
    const grip = this.inXR && i >= 0 ? (ray ? this.renderer?.xr.getController(i) : this.renderer?.xr.getControllerGrip(i)) : undefined;
    return grip?.visible ? grip : undefined;
  }
  get inXR() { return !!this.renderer?.xr.isPresenting; }
  /** Nobody can see a picture. In VR the session says so: its page may count as hidden behind it. */
  get unseen() { return (this.inXR ? this.renderer!.xr.getSession() : document)?.visibilityState === "hidden"; }
  get headset(): XRSession | null { return this.renderer?.xr.getSession() ?? null; }
  /** Which program draws a material, for "What costs what". Nothing where it wasn't drawn since it last changed: then the old one says nothing. */
  programOf(m: THREE.Material) {
    const kept = this.renderer?.properties.get(m) as { currentProgram?: { cacheKey?: string }; __version?: number } | undefined;
    return kept?.__version === m.version ? kept.currentProgram?.cacheKey : undefined;
  }
  /** Whether the browser offers the cheap way to smooth edges, for a speed test's report. */
  get tileSmoothing() { return !!this.renderer?.extensions.has("WEBGL_multisampled_render_to_texture"); }
  refreshActions() { this.kit.controls.add(); }
  get playing() { return this.published || this.exploring; }
  private readonly recipeNow=()=>this.recipe();
  get cursorFree() { return !this.exploring || this.view.active || this.editing || this.switching; }
  private returnAbove=false;
  /** Before a measurement: the memory that only sculpting needs goes back. */
  restGround() { this.jobs.forget(); }
  explore(on: boolean) {
    if (this.team?.active) return this.refuse("End co-op to walk the landscape.");
    if (this.switching) return;
    if(!on && this.stream && !this.stream.editing)return this.editStream?.();
    const returning=this.exploring&&!on;
    if(on&&!this.exploring)this.returnAbove=this.view.active&&!this.afterStudio;
    if(on&&!this.ready)return this.refuse("Finish editing before exploring.");
    this.resetMotion();
    this.exploring = on;
    if (on) this.arrivedAt = performance.now();
    this.setMode("off");
    if(on)this.jobs.forget();
    if(returning){
      if(document.pointerLockElement&&document.pointerLockElement===this.renderer?.domElement)document.exitPointerLock();
      if(this.returnAbove&&!this.view.active)this.toggleView(true);
      this.returnAbove=false;
    }
    if (on) this.issues.stopSharing?.();
    if (on && this.view.active) {
      this.toggleView(false, undefined, true);
      if (!this.switching && this.view.active) { this.exploring = false; this.setMode("off"); }
    }
    this.kit.controls.add();
  }
  readonly displays:Displays;
  readonly volumes:Volumes;
  prefix = "forge:";
  get ready() { return !this.pending && this.still; }
  /** An edit is just going in, one's own or somebody else's, and is there in a moment. */
  private get goesIn() { return this.team?.active ? !!this.accepting : this.entering>0 && this.soonReady && !this.stream && !this.playing && !this.bench?.active; }
  /** How many are on their way in, outside co-op: what another device or an agent did, and the person's own. */
  private entering=0;
  /** Runs one of them. What was pressed meanwhile is done after it. */
  private async enters<T>(work:()=>Promise<T>):Promise<T>{
    this.entering++;
    try{return await work();}
    finally{this.entering--;this.doEarly();}
  }
  /** Not ready, and will be by itself: nothing is in the person's hands, and no first world is on its way. */
  private get soonReady() {
    return !this.ready && this.built && !this.opening && !this.handles.dragging && this.elevation.hand===undefined && this.pen.hand===undefined && !this.stroke && this.building===null;
  }
  /** Nothing is pressed or looked round now, but while a change goes in. */
  private get shut() { return this.switching && !this.goesIn; }
  /** That world. Its things are on screen a moment before it is the open one, while the device writes it down. */
  private going?: Recipe;
  /** The world whose things are on screen: what a press now is meant for. */
  get onScreen(): Recipe { const g=this.going; return g?.studio && g.studio===this.blockout.state ? g : this.recipe(); }
  /** Presses and lines begun just then, in order. They are done as soon as that is in, each at the place and with the tool it was meant for. */
  private kept: {hand:number|"mouse";path:{at:THREE.Vector3;ray:THREE.Ray}[];mode:Mode;tool:Tool|null;ended?:boolean;same?:()=>boolean;in:number}[]=[];
  /** Counts the worlds opened on this page: what was pressed or built in one is never done in another. */
  private worlds=0;
  private soonEarly?:ReturnType<typeof setTimeout>;
  /** The one still in the hand. */
  private get early() { const h=this.kept.at(-1); return h?.ended ? undefined : h; }
  private keepPress(at:THREE.Vector3) {
    const {path}=this.early!;
    if(path.length>=240)return;
    // In the world's own space: the table may be moved, or the person walk, before it is done.
    const ray=this.pointed.clone();
    this.group.worldToLocal(ray.origin);
    ray.direction.applyQuaternion(this.group.quaternion.clone().invert());
    path.push({at:at.clone(),ray});
  }
  private doEarly() {
    const all=this.kept,b=this.blockout;
    if(!all.length)return;
    if(!this.team?.active&&(this.entering||!this.ready)){
      // The ground they drew may still be settling, with nothing to tell when it has.
      clearTimeout(this.soonEarly);
      if(!this.entering)this.soonEarly=setTimeout(()=>this.doEarly(),30);
      return;
    }
    this.kept=[];
    const now=this.pointed.clone(),again=({ray}:{ray:THREE.Ray})=>this.hit(this.group.localToWorld(ray.origin.clone()),ray.direction.clone().applyQuaternion(this.group.quaternion));
    for(const h of all){
      if(h.in!==this.worlds)continue;
      if(this.team?.active?this.goesIn:this.entering||!this.ready){this.kept.push(h);continue;}
      const {mode}=this,{tool}=b,[first,...rest]=h.path;
      // They may have taken another tool since.
      this.mode=h.mode;b.tool=h.tool;
      try{
        const at=again(first!);
        // Something else is there by now: nothing is done to that instead. Both places are in the world's own meters, at any size of the table.
        if(!at||at.distanceTo(first!.at)>.5||h.same&&!h.same())this.refuse("What you pointed at just changed. Press again.");
        else if(this.begin(at,h.hand)){
          for(const p of rest)this.extend(again(p)??p.at);
          if(h.ended)void this.end();
        }
      }finally{this.mode=mode;b.tool=tool;}
    }
    this.pointed.copy(now);
    if(this.kept.length&&!this.team?.active&&!this.entering)this.doEarly();
  }
  private shadows?: import("./coop-shadow.js").Shadows;
  /** What one built and the others don't have yet stands there pale. */
  showWaiting(all: import("./coop-shadow.js").Waits[]) {
    if(!all.length&&!this.shadows)return;
    (this.shadows??=new Shadows(this.group)).show(all);
  }
  private get still() {
    return !this.handles.dragging && this.elevation.hand === undefined && this.pen.hand === undefined && this.built && !this.opening && !this.stroke && this.building === null && !this.switching && !this.due?.counts;
  }
  /** Ready but for strokes that wait until somebody steps aside: what is there can be saved without them. */
  get waitsAside() { return !!this.aside?.waits && this.still; }
  /** The drawing with what waits aside, as the device has it: a closed page opens with that one. */
  get asideRoot() { return this.aside?.root; }
  snapshot() {
    if(this.stream)throw Error("Open Worlds and save a full copy first.");
    if (!(this.ready || this.waitsAside) || !this.root) throw Error("Finish sculpting first.");
    return {
      root: this.root,
      recipe: checked(this.world()),
      thumb: this.fromAbove(),
    };
  }
  /** The tiny map of it that travels with the list of worlds. */
  fromAbove() {
    return thumbnail(Array.from(this.meshes.values(), (m) => m.geometry.getAttribute("position").array), this.recipe());
  }
  /** `valid`: whoever asked is still there, and so is the landscape. Else nothing of these strokes is put in. */
  async startRegionalEdit(strokes:Stroke[], valid=()=>true){
    const stream=this.stream;
    if(!stream?.spatial || this.published || !this.ready || !valid())throw Error("Select an editable landscape.");
    const r=stream.withOverlay(this.recipe(),strokes);
    stream.editing=true;
    if(strokes.length){
      this.turning="place";
      try{
        if(!await this.replace(r,r.edits,[],"load",false,valid)){
          stream.editing=false;
          throw Error("What you built here couldn't be put back on this world.");
        }
        stream.overlay=r.edits.slice(-strokes.length);
        this.requested=this.strokes;
      }finally{this.switching=false;}
    }
    this.explore(false);
    if(!this.view.active&&!this.switching)this.toggleView(true);
  }
  private speedSceneRoot?: string;
  get temporarySpeedScene() { return !!this.speedSceneRoot && this.root === this.speedSceneRoot; }
  async load(recipe: Recipe, prefix: string, valid = () => true, stream?:BlossomTiles, test?: AbortSignal) {
    test?.throwIfAborted();
    if (!this.ready) throw Error("Finish sculpting first.");
    if (this.team?.active) throw Error("End co-op before opening a different world.");
    // The open world once more: with what waits near their feet.
    const r = checked(recipe === this.recipe() ? this.world() : recipe);
    this.particles?.close();
    this.covers?.clear();
    this.pen.leaving();
    this.guest?.leaving();
    const keys = r.boundsMm[3]>=160000 ? [] : [...new Set([...candidateChunks(r).map(keyOf), ...[...this.meshes.keys()].filter(k=>!k.includes("/"))])];
    this.turning = "place";
    const before = this.prefix;
    const old=this.stream;
    old?.cancel();
    this.stream=stream;
    this.prefix = prefix;
    // The ordinary sculpting test also passes a cancellation signal but keeps its usual saves.
    const temporary = !!test && (test !== this.sculptVisit?.signal || !!this.speedCommand);
    try {
      if (!(await this.replace(r, r.edits, [...keys], "load", !stream && !temporary, () => !test?.aborted && valid()))) {
        this.stream=old;
        this.prefix = before;
        throw Error("Could not open. Kept the previous landscape.");
      }
      if(buildEnabled)resetBuild(this);
      this.speedSceneRoot = temporary ? this.root ?? undefined : undefined;
      this.gameSession++;
      if (this.sculptVisit && this.sculptVisit.signal !== test) this.sculptVisit.abort();
      this.requested = this.strokes;
      this.setMode("off");
    } finally {
      this.switching = false;
      this.note();
    }
  }

  private readonly material = groundMaterial();
  private baker?: GroundBaker;
  private bakedRecipe?: Recipe;
  /** Baked ground: a local test switch, off by default and never saved. Steep ground and caves stay live. */
  get bakedGround() { return !!this.baker?.enabled; }
  set bakedGround(on: boolean) {
    if (!on) {
      this.baker?.dispose();
      this.baker = this.bakedRecipe = undefined;
      return;
    }
    const half = this.recipe().boundsMm[3];
    if (this.baker?.half !== half) {
      this.baker?.dispose();
      this.baker = new GroundBaker(half, this.material.bake);
      this.bakedRecipe = undefined;
    }
    this.baker.enabled = true;
  }
  /** Pages baked so far and pages on the map, for the switch's label. */
  get bakeProgress() { return this.baker ? { baked: this.baker.baked, pages: this.baker.n ** 2 } : undefined; }
  // One page a frame, only while the terrain on screen matches the recipe.
  private bakeStep() {
    const b = this.baker;
    if (!b || !this.renderer || !this.camera || !this.ready || !this.group.visible) return;
    const r = this.recipe();
    if (r.boundsMm[3] !== b.half) {
      this.bakedGround = false;
      this.bakedGround = true;
      return;
    }
    if (r !== this.bakedRecipe) {
      b.stale(stalePages(this.bakedRecipe, r));
      b.setVolumes(volumePages(r));
      this.bakedRecipe = r;
    }
    const eye = this.group.worldToLocal(this.camera.getWorldPosition(new THREE.Vector3()));
    b.step(this.renderer, this.group, eye.x, eye.z);
  }
  private readonly meshes = new Map<string, THREE.Mesh>();
  /** The points the land is drawn with, in metres, for the terrain editor's picture of its slopes and heights. */
  *groundPoints() {
    for (const { geometry: g } of this.meshes.values()) yield { position: g.getAttribute("position"), normal: g.getAttribute("normal") };
  }
  private readonly jobs: MeshJobs;
  private woods?:Planting[];
  populateGroves(groups:Plant[][]) {
    const r=this.recipe();
    if (!this.tiles || this.woods || !r.studio?.paint) return;
    const ground=this.reader(r).top;
    // One planting for all of them: each has a worker, pictures and an allowance of whole trees of its own.
    this.woods=[groups.flat()].map(group=>{
      const trees=new Planting(this.group,this.blockout.wind,this.localEye);
      trees.lowPoly=this.blockout.planting.lowPoly;
      trees.middleLOD=this.blockout.planting.middleLOD;
      trees.apply(group,ground,r.studio!.paint!,()=>true);
      return trees;
    });
  }

  stream?:BlossomTiles;
  editStream?:()=>void|Promise<void>;
  /** The sculpting test, from its row under My Worlds. */
  sculptTest?:()=>void;
  /** Only the guide's own map changes may carry it across a load. */
  sculptVisit?:AbortController;
  /** "Watch a house go up" (watch-house.ts). */
  houseTest?: () => void;
  /** They open Lantern Tarn or Bellwater in place of this map, and the way back. All keep the current edit first. */
  openLantern?:(signal?:AbortSignal)=>Promise<boolean>;
  /** The same with the sculpting test's crowded map. */
  openCrowded?:(signal?:AbortSignal)=>Promise<boolean>;
  openBellwater?:(arrival:Arrival)=>Promise<boolean>;
  leaveTest?:()=>void;
  /** Bellwater's speed test, from this map. */
  speedTest?:()=>void;
  speedCommand?: import("./workshop.js").Page["speedTests"];
  speedExtras?: () => boolean;
  speedCounts(out={geometries:0,textures:0,programs:0}) {
    const info=this.renderer?.info;
    if (!info) return;
    out.geometries=info.memory.geometries; out.textures=info.memory.textures; out.programs=info.programs?.length ?? 0;
    return out;
  }
  private retryAt=0;
  private target?:Focus;
  private tiles?: Map<string,Tile>;
  private focus?: Focus;
  private refining=false;
  private detailError=false;
  private swaps=0;
  private generationMs=0;
  private lastInstallMs=0;
  private preparing?:RegionStage;
  // Removed terrain leaves all draws and collision immediately. Bound GPU
  // buffer deletion per frame. Drain the previous batch before a new swap
  // so a fast traveller cannot retain more than one retired terrain set.
  private retired:THREE.BufferGeometry[]=[];
  private recycle(limit:number){
    while(this.retired.length&&limit-->0)this.retired.pop()!.dispose();
  }

  adaptiveReading() {
    const levels:Record<number,number>={};
    let bytes=0, triangles=0;
    for (const [key,{geometry:g}] of this.meshes) {
      const span=this.tiles?.get(key)?.span ?? 8;
      levels[span]=(levels[span]??0)+1;
      triangles+=g.userData.fullCount/3;
      for(const name of ["position","normal","exposureMask","landWeights"]) bytes+=g.getAttribute(name).array.byteLength;
      bytes+=g.index!.array.byteLength;
    }
    return {generationMs:this.generationMs,lastInstallMs:this.lastInstallMs,maskBytes:this.blockout.plan?.pages.maskBytes,stream:this.stream?.stats,busy:this.settling||this.blockout.planting.cards.taking||this.blockout.planting.generated.taking,failed:this.detailError,focus:this.focus,swaps:this.swaps,
      patches:this.tiles?.size,meshes:this.meshes.size,triangles,bytes,levels,budget:this.terrainLoad,terrainBatches:{...this.terrainBatches.stats},horizon:{...this.horizon.stats}};
  }

  private probeFocus?:Focus;
  async captureEntrance(check:()=>void) {
    check();
    if(this.playing||!this.renderer||this.probeFocus||this.team?.active)
      throw Error("Capture from the solo editor.");
    const spawn=entrance(this.blockout.state.entities);
    const focus=this.probeFocus=nextFocus(spawn.x/1000,spawn.z/1000);
    try {
      const start=performance.now();
      while(this.tiles && (this.focus!==focus||this.refining)){
        if(this.detailError||performance.now()-start>15000)throw Error("Entrance detail unavailable. Try again.");
        await new Promise(resolve=>setTimeout(resolve,50));
        check();
      }
      const arrival=this.checkEntrance();
      if(!arrival.ok)throw Error(arrival.message);
      const {x,y,z}=arrival.spots[0], eye=new THREE.Vector3(x/1000,y/1000+1.6,z/1000);
      const {spawnProbe}=await import("./spawn-probe.js");
      return await spawnProbe(this.renderer,this.kit.scene,this.group,eye,this.previewExclusions(),()=>{
        this.blockout.viewer(eye,false,false);
        this.blockout.water.coast.viewer(eye);
        this.blockout.planting.viewer(eye.x,eye.z,false,eye.y,eye);
        for(const trees of this.woods??[]) trees.viewer(eye.x,eye.z,false,eye.y,eye);
        this.objects.viewer(eye);
      },check);
    } finally { this.probeFocus=undefined; }
  }
  private detailFocus(eye:THREE.Vector3,prior?:Focus) {
    if(this.probeFocus)return this.probeFocus;
    if(!this.view.active)return nextFocus(eye.x,eye.z,prior?.radius||prior?.minSpan?undefined:prior);
    if(this.brush.visible){
      const {x,z}=this.brush.position;
      // Keep exact sampling for undercuts. Surface profiles can use
      // the displayed grid until the author zooms back into the area.
      return activeFocus(eye,{x,z,radius:this.brush.scale.x},prior,this.spherical?1:this.group.scale.x);
    }
    if(this.viewOnMap)return activeFocus(this.editorEye.target,undefined,prior,this.group.scale.x);
    // No table in the centre of view. Hold the last patch through menu glances.
    return prior??{x:0,z:0};
  }
  // The two local performance tests' frame hooks. `work` is the app's own
  // time this frame (ms, NaN when unseen); the clock also samples GPU time.
  /** Each frame of a running speed test, with the moment that frame began. */
  sceneFrame?: (began:number, calls:number, triangles:number, work:number)=>void;
  /** Begins this test map's nine views, or its drawing orders, with no other press. False while it can't yet. */
  /** `size`: the smaller-picture test, with the parts measured before this page. */
  startTest?: (order: boolean, size?: SizePart[], costs?: CostPart[], shadows?: ShadowPart[]) => boolean;
  /** What a test chosen under My Worlds still waits for, in words. Undefined once it has begun, by itself or by a press. */
  testWaits?: string;
  benchmarkFrame?: (began:number, calls:number, triangles:number, work:number)=>void;
  readonly testClock=new TestClock();
  // Keep both landing sites resident until the comfort transition completes.
  // The next normal focus update releases the origin, including after cancellation.
  async benchmarkLanding(x:number,z:number,yaw:number,current:()=>boolean) {
    const stream=this.stream;
    if(!(this.published || this.speedCommand && this.playing) || !isTestMap(this.performanceSample?.test) || !stream?.bundled ||
      !this.ready || this.refining || !current() || !this.kit.editView)return false;
    const focus=nextFocus(x,z);
    this.refining=true;
    const valid=()=>this.ready && this.stream===stream && current();
    try {
      const stage=await stream.stage(focus,undefined,true);
      if(!valid())return false;
      await this.swapRegion(focus,stage,valid);
      if(!valid() || !stream.covered(x,z))return false;
      const r=this.recipe();
      const ground=this.footing(r,x,z,r.boundsMm[4]/1000);
      if(ground===null)return false;
      return await new Promise<boolean>(resolve=>{
        let expired=false;
        const timer=setTimeout(()=>{expired=true;resolve(false);},3000);
        this.kit.editView!(()=>{
          clearTimeout(timer);
          if(expired || !valid()){resolve(false);return false;}
          this.kit.plantBody?.();
          const old=this.groundOffset;
          this.groundOffset=ground;
          if(!this.canStand(x,z)){this.groundOffset=old;resolve(false);return false;}
          this.resetMotion();
          this.walkingTarget=this.settle=this.lastFoot=null;
          this.group.position.y=-ground;
          resolve(true);
        },[x,z],yaw);
      });
    }finally{
      if(this.stream===stream)this.focus=undefined;
      this.refining=false;
    }
  }
  private approached=false;
  districtExit?:[number,number];
  approachDistrict?:(x:number,z:number)=>void;

  // Build just one adjacent working set. Keep the active scene intact while
  // the workers run. Only the facing strip is visible before the handoff.
  async prepareDistrict(input:Recipe,step:[number,number],focus:Focus,signal:AbortSignal,stream?:BlossomTiles){
    const r=checked(input);
    if(!r.district||r.studio?.motion?.ground===false)return;
    const plan=streamedPlan(r,focus,undefined,[],true);
    if(plan.keys.length>512)return;
    const encoded=strokeFrame(r);
    if(new TextEncoder().encode(encoded.text).length>MAX_BYTES-4096)return;
    const hash=await sha256Hex(encoded.text);
    const edge=new THREE.Group();
    const staged:Crossing={r,encoded,hash,focus,plan,answers:[],meshes:[],edge,dx:-640*step[0],dz:-640*step[1],stream,consumed:false};
    edge.position.set(-staged.dx,0,-staged.dz);
    const release=()=>{
      if(staged.consumed)return;
      edge.removeFromParent();
      for(const m of staged.meshes)m?.geometry.dispose();
      staged.meshes.length=staged.answers.length=0;
      stream?.cancel();
    };
    signal.throwIfAborted();
    signal.addEventListener("abort",release,{once:true});
    let bytes=0;
    try{
      for(let i=0;i<plan.keys.length;i+=24){
        signal.throwIfAborted();
        const answers=await this.jobs.run(r,plan.keys.slice(i,i+24),false,undefined,undefined,false,plan.tiles);
        signal.throwIfAborted();
        for(const a of answers){
          if(a.mesh)for(const data of Object.values(a.mesh))if(ArrayBuffer.isView(data))bytes+=data.byteLength;
          if(bytes>24*1024*1024){release();return;}
          const mesh=this.makeMesh(a);
          staged.answers.push(a);
          staged.meshes.push(mesh);
          const p=plan.tiles.get(a.key)!;
          if(mesh && edge.children.length<48 && Math.hypot(p.x+p.span/2-focus.x,p.z+p.span/2-focus.z)<40){
            mesh.castShadow=false;
            edge.add(mesh);
          }
        }
        await new Promise(resolve=>setTimeout(resolve,0));
      }
      const wet=r.boundsMm[3]>=160000 ? shoreColumns(adjustedStudio(r),r.boundsMm[3]) : [];
      if(wet.length)staged.shore=await this.jobs.shore(r,wet).catch(()=>undefined);
      signal.throwIfAborted();
      this.group.add(edge);
      return staged;
    }catch(e){release();throw e;}
  }

  // Conservative landing checks. A blocked pass still has explicit Travel.
  clearPass({r,dx,dz,stream}:Crossing,x:number,z:number){
    const u=dx?Math.sign(dx)*319.75:x,v=dz?Math.sign(dz)*319.75:z;
    if(stream&&!stream.covered(u,v))return false;
    const X=Math.round(u*1000),Z=Math.round(v*1000),s=r.studio;
    const y=this.reader(r).top(X,Z)/1000;
    if(!Number.isFinite(y)||Math.abs(y-this.groundOffset)>STEP_UP||
       !this.eyeClear(r,u,y+(this.lastHead?.y??1.6),v))return false;
    if(!s)return true;
    const near=(p:{x:number;z:number},radius:number)=>Math.hypot(p.x-X,p.z-Z)<radius+1200;
    return !s.blocks.some(b=>{
      const p=toPlan(b.frame,X,Z,true);
      return Math.abs(p.x-b.x-b.w/2)<b.w/2+1200&&Math.abs(p.z-b.z-b.d/2)<b.d/2+1200;
    })&&!s.plants?.some(p=>near(p,1600))&&!s.signs?.some(p=>near(p,p.width))&&
      !s.zones?.some(p=>near(p,Math.hypot(p.w,p.d)))&&!s.effects?.some(p=>near(p,Math.hypot(p.w,p.d)))&&
      !s.models?.some(m=>m.poses.some(p=>near(p,16000)));
  }

  async crossDistrict(stage:Crossing,valid:()=>boolean){
    if(!this.kit.shiftDistrict||!this.ready||this.refining||!valid())return false;
    this.turning="place";
    try{
      if(!await this.replace(stage.r,stage.r.edits,[],"load",false,valid,false,undefined,stage))return false;
      this.gameSession++;
      this.sculptVisit?.abort();
      this.requested=this.strokes;
      return true;
    }finally{this.switching=false;this.note();}
  }
  private updateAdaptive(eye:THREE.Vector3) {
    // The menu says how fine the brush works, and that follows the ground's drawing.
    if(this.detail!==this.saidDetail){this.saidDetail=this.detail;this.kit.controls.add();}
    if (this.elevation.active || !this.ready || this.hydrating || this.detailError || performance.now()<this.retryAt) return;
    const stream=this.stream;
    if(this.refining){
      if(stream && !this.view.active && !this.hydrating && this.target && Math.hypot(eye.x-this.target.x,eye.z-this.target.z)>24)stream.cancel();
      return;
    }
    const focus=this.detailFocus(eye,this.focus);
    if(this.playing && !this.view.active && this.tiles && this.approachDistrict &&
      (this.approached || (this.recipe().district && Math.max(Math.abs(eye.x),Math.abs(eye.z))>=276))){
      this.approached=Math.max(Math.abs(eye.x),Math.abs(eye.z))>=264;
      this.approachDistrict(eye.x,eye.z);
    }
    if(this.switching||this.holding)return;
    if (focus===this.focus && !this.widen) {this.waitingFocus=undefined;return;}
    // Let local surface hovering settle before refining. A live stroke
    // uses the grid already displayed, while caves and walking stay exact.
    if(this.view.active && this.focus && (!this.brush.visible || (!stream && this.mode!=="off" && !this.spherical))){
      const now=performance.now();
      if(!this.waitingFocus || this.waitingFocus.x!==focus.x || this.waitingFocus.z!==focus.z){
        this.waitingFocus=focus;
        this.waitingSince=now;
        return;
      }
      if(now-this.waitingSince<100)return;
    }
    this.waitingFocus=undefined;
    if(stream?.spatial&&!stream.editing)stream.pressure.sample(this.adaptiveReading(),this.kit.monitor?.reading);
    const before=this.recipe();
    this.refining=true;
    this.target=focus;
    const current=()=>before===this.recipe() && this.ready && stream===this.stream && !this.hydrating &&
      (stream && !this.view.active ? Math.hypot(this.localEye.x-focus.x,this.localEye.z-focus.z)<=16 :
        this.detailFocus(this.localEye,focus)===focus);
    const refine=async()=>{
      const stage=stream ? await stream.stage(focus) : undefined;
      if(!current())return;
      await this.swapRegion(focus,stage,current);
      if(current())this.widen=false;
    };
    void refine().catch(err=>{
      if(!current())return;
      if(!this.retryAt)this.issues.record(this,"",{tool:"terrain",operation:"preview",reason:stream?"network":"render",disposition:"failure"});
      if(stream){
        if(!this.retryAt)this.kit.controls.say("Terrain file unavailable. Keeping the last verified ground and retrying.");
        this.retryAt=performance.now()+5000;
      }else{
        this.detailError=true;
        console.warn("Terrain refinement paused",err);
        this.kit.controls.say("Terrain detail paused. Reload to try again.");
      }
    }).finally(()=>{this.refining=false;this.target=undefined;});
  }
  private async swapRegion(focus:Focus,stage:Stage|undefined,current:()=>boolean){
      const recipe=stage?.recipe??this.recipe(), prior=this.tiles??new Map<string,Tile>(),stream=this.stream;
      const floating=recipe.studio?.motion?.ground===false;
      const valid=()=>current()&&!stage?.signal.aborted;
      const tiles=floating?new Map<string,Tile>():stream?.spatial && this.inXR && recipe.boundsMm[3]===320000
        ? await regionTiles(recipe,focus,!!stage) : tilePlan(recipe,[focus]);
      if(!valid())return;
      const ground=stage?.ground??[];
      // A changed watercourse may alter the banks of a downstream crossing.
      if(stage && stream?.spatial){
        const priorLand=adjustedStudio(this.recipe()),land=adjustedStudio(recipe);
        for(const m of changedChannels({...this.recipe(),studio:priorLand},{...recipe,studio:land})){
          const xs=m.points.map(p=>p[0]),zs=m.points.map(p=>p[1]),r=m.radius+8000;
          ground.push([Math.min(...xs)-r,Math.min(...zs)-r,Math.max(...xs)+r,Math.max(...zs)+r]);
        }
      }
      const additions:string[]=[];
      for(const [key,t] of tiles){
        // Include removed pages too. Dirty whole columns and both sides
        // of stitched edges including the coarse grid's normal samples.
        const halo=t.span*1000/16;
        if(!prior.has(key)||ground.some(([a,b,c,d])=>{
          return a<=(t.x+t.span)*1000+halo && b<=(t.z+t.span)*1000+halo &&
            c>=t.x*1000-halo && d>=t.z*1000-halo;
        }))additions.push(key);
      }
      if(!stage&&!additions.length && tiles.size===prior.size){this.focus=focus;return;}
      const started=performance.now();
      // Limit work ahead of the next press. Keep the old scene and
      // discard a superseded background refinement between batches.
      const refine=async()=>{
        const batch=24;
        if(!additions.length)return [];
        if(stream || !this.view.active || additions.length<=batch)
          return this.jobs.run(recipe,additions,false,undefined,undefined,false,tiles);
        const results:MeshAnswer[]=[];
        for(let i=0;i<additions.length;i+=batch){
          if(!valid())return [];
          const part=additions.slice(i,i+batch);
          results.push(...await this.jobs.run(recipe,part,false,undefined,undefined,false,tiles));
        }
        return results;
      };
      const half=recipe.boundsMm[3],moved=stage && stream?.spatial && !floating ? boxColumns(ground,half) : undefined;
      const [answers,shore,cover]=await Promise.all([
        refine(),
        moved && half>=160000 ? this.jobs.shore(recipe,this.shoreWanted(adjustedStudio(recipe),half,moved)).catch(()=>undefined) : undefined,
        stage && stream?.spatial && (ground.length || stage.changed.some(p=>!["lights","studio","particles","decals"].includes(p.region?.layer??""))) ? regionCover(recipe,this.inXR) : undefined,
      ]);
      if(!valid())return;
      const models=stage && stream?.spatial && this.renderer && this.inXR ? this.objects.prepare(recipe.studio?.models) : undefined;
      const maps=cover||models?new RegionMaps(cover):undefined;
      if(maps)maps.models=models;
      let staged:(THREE.Mesh|null)[]|undefined;
      if(this.renderer && (maps||answers.length>16||this.retired.length>24)){
        const preparing=this.preparing=new RegionStage(this.kit.scene,this.renderer);
        try{
          staged=await preparing.prepare(answers,a=>this.makeMesh(a),valid,maps);
          if(staged && valid() && cover?.packedPlants){
            await preparing.assemble(unpackPlants(cover),valid);
          }
          if(staged && valid() && cover && maps && recipe.studio?.marks?.some(m=>m.kind==="river"||m.kind==="outcrop")){
            const next=new Map(answers.map((answer,i)=>[answer.key,staged![i]] as const));
            const rocks=this.blockout.water.crags.stage(adjustedStudio(recipe)?.marks??[],cover.plan,
              (x,z,limit)=>soil(this.meshes,next,x,z,limit,tiles));
            maps.crags=await preparing.assemble(rocks,valid);
            if(maps.crags && valid())await preparing.flush();
          }
          if(staged && valid() && maps && recipe.studio && this.inXR){
            if(models){
              await preparing.assemble(models.build(),valid);
              if(valid())await preparing.flush();
            }
            maps.structures=await preparing.assemble(this.blockout.stageStructures(recipe.studio),valid);
            if(maps.structures && valid())await preparing.flush();
            if(cover && valid()){
              maps.vegetation=await preparing.assemble(this.blockout.stagePlants(cover,recipe.studio),valid);
              if(maps.vegetation && valid())await preparing.flush();
            }
          }
          // A rapid second swap must not delete hundreds of GPU buffers
          // on the commit frame. updateDetail normally drains these first.
          while(staged && this.retired.length>24 && valid()){
            const count=this.retired.length;
            await preparing.flush();
            if(this.retired.length===count)this.recycle(24); // suspended session
          }
          if(!staged||!valid()){
            for(const mesh of staged??[])mesh?.geometry.dispose();
            maps?.dispose();
            return;
          }
        }catch(err){
          for(const mesh of staged??[])mesh?.geometry.dispose();
          maps?.dispose();
          throw err;
        }finally{
          if(this.preparing===preparing)this.preparing=undefined;
        }
      }
      const installing=performance.now();
      this.recycle(Infinity);
      this.draw(answers,false,true,staged);
      for(const [k,mesh] of this.meshes)if(!tiles.has(k)){
        mesh.removeFromParent();
        this.retired.push(mesh.geometry);
        this.meshes.delete(k);
      }
      if(stage){
        stream!.commit(stage);
        this.tiles=floating?undefined:tiles;
        if(moved)this.blockout.water.coast.stale(moved);
        this.blockout.water.coast.stage(shore);
        try{this.installRegion(recipe,ground,cover,maps);}finally{maps?.dispose();}
        this.blockout.terrainRevision++;
        if(!stream!.spatial)this.blockout.resettlePlants(stage.changed.map(p=>p.region!.bounds));
        this.blockout.atmosphere.invalidate();
      }
      this.stats.chunks=this.meshes.size;
      this.tiles=floating?undefined:tiles;
      this.focus=focus;
      this.lastInstallMs=Math.round(performance.now()-installing);
      this.generationMs=Math.round(performance.now()-started);
      this.swaps++;
      this.retryAt=0;
  }
  /** The columns of the shore to read for this world: those that changed, and those that nobody has read. */
  private shoreWanted(land:Studio|undefined,half:number,moved?:Set<number>,still?:Set<number>){
    const all=shoreColumns(land,half);
    if(!moved)return all;
    const unread=new Set(this.blockout.water.coast.unread(all,half));
    return all.filter(c=>moved.has(c)&&!still?.has(c)||unread.has(c));
  }
  private installRegion(recipe:Recipe,ground:number[][],cover?:RegionCover,maps?:RegionMaps){
    try{this.installPieces(recipe,ground,cover,maps);}
    catch(error){
      // Half in place: the next stroke must not trust what it knew of the plants.
      this.blockout.forgetPlants();
      throw error;
    }
  }
  private installPieces(recipe:Recipe,ground:number[][],cover?:RegionCover,maps?:RegionMaps){
    const before=this.recipe();
    const redo=this.displayed.history.slice(this.strokes),waits=this.aside?.waits&&{after:this.drainHistory.slice(this.strokes),more:this.requested-this.strokes};
    this.vanSurface(recipe);
    this.displayed={...this.displayed,recipe,text:undefined,saveBytes:undefined,frame:undefined,work:undefined,history:recipe.edits.concat(redo)};
    this.requested=this.strokes;
    this.historyLength=this.displayed.history.length;
    // What waits goes on waiting, on the ground that has come in.
    if(waits){
      this.drainHistory=recipe.edits.concat(waits.after);
      this.requested+=waits.more;
      this.historyLength=this.drainHistory.length;
      this.aside!.moved=true;
    }
    this.blockout.maxHeightM=recipe.boundsMm[4]/1000;
    if(!this.stream?.spatial)return;
    this.blockout.apply(recipe.studio??studio(),true,cover,maps?.structures);
    const land=adjustedStudio(recipe);
    const wet=land?.marks?.filter(channel)??[];
    // A dry valley can change without rebuilding the lake on another hill.
    const waterChanged=JSON.stringify(wet)!==JSON.stringify(adjustedStudio(before)?.marks?.filter(channel)??[]) ||
      wet.some(m=>{
        const xs=m.points.map(p=>p[0]),zs=m.points.map(p=>p[1]),r=m.radius+8000;
        const w=Math.min(...xs)-r,e=Math.max(...xs)+r,n=Math.min(...zs)-r,s=Math.max(...zs)+r;
        return ground.some(([a,b,c,d])=>a<=e&&b<=s&&c>=w&&d>=n);
      });
    this.blockout.resolvedLand(land,waterChanged || (land?.sea!==undefined&&!!ground.length));
    if(!cover)this.blockout.invalidateGround(ground);
    this.blockout.refreshPlants(false,!ground.length,undefined,false,cover,maps);
    // Tracked models and their supports stay pinned for the entire visit.
    this.objects.apply(recipe.studio?.models,(x,z,from)=>this.groundBelow(recipe,x,z,from)??
      this.groundBelow(recipe,x,z,recipe.boundsMm[4]/1000,from),recipe.studio?.effects,true,maps?.models);
    this.fx.apply(false,true);
    if(ground.length || JSON.stringify(before.studio?.decals)!==JSON.stringify(recipe.studio?.decals))this.stickers.apply(this.blockout,true);
  }
  hydrating=false;
  private displayed: Snapshot;
  private pending: Promise<void> | null = null;
  // While a commit drains, the history it is working toward. A stroke
  // released meanwhile joins it instead of being refused.
  private drainHistory: Stroke[] = [];
  private commitQueued = false;
  private lastStrokeId = 0;
  private baseCache?: { recipe: Recipe; history: Stroke[]; requested: number; base: Recipe };
  private requested = 0;
  private historyLength = 0;
  private readonly previews = new Map<string, THREE.Mesh | null>();
  /** Of which ground each preview was made (voxel/drawn.ts). */
  private readonly made = new Map<string, Drawn>();
  /** Previews that are the finished ground of the stroke being finished: nothing throws them away any more. */
  private readonly finished = new Map<string, THREE.Mesh>();
  /** Pieces kept as they were drawn, still without lighter copies for a distance. */
  private readonly heavy = new Set<string>();
  private lightening = false;
  private landedAt = 0;
  /** A preview of the stroke in the hand had to go: it is drawn anew as a whole. */
  private lost = false;
  private stroke: { s: Stroke; remaining:number; contacts?:number; ridge?:RidgeDrag; hand: number | "mouse"; surface?:BrushProfile; under?:boolean; over?:boolean; sourceY?:number[]; slow?:boolean; pull:number; held?:boolean; } | null = null;
  private readerBeds = new BasinCache();
  private readonly readers = new WeakMap<Recipe, ReturnType<typeof fieldReader>>();
  private previewField: Recipe | null = null;
  private previewPlan?: Map<string,Tile>;
  /** Solid pieces of a tunnel being drawn, and the flat piece each stands for. That one is hidden for as long. */
  private readonly over = new Map<string,string>();
  private previewBusy = false;
  private previewWanted: Stroke[] = [];
  /** The stroke let go of last, until its finished ground is there or anything else changes the ground: its last preview may still land. */
  private ending: object | null = null;
  mode: Mode = "off";
  materialsOpen = false;
  paintErosion = false;
  radiusM = sculpt.add.radiusMm / 1000;
  readonly radii: Partial<Record<Stroke["op"], number>> = {};
  pattern: NonNullable<Stroke["pattern"]> = "runoff";
  strength = 2;
  readonly profile: BrushProfile = { curve:"round", core:10, height:400, noise:0, scale:2000 };
  lastBrush?:ToolBrush;
  lastCoating?:Coating;
  captureCoating(){
    const b=this.blockout;
    const layer=surfaces3D.find(k=>k===b.layer);
    return b.tool==="land"&&layer?{layer,radius:b.landRadius,softness:b.softness??(b.state.paint?.geology??highland).softness}:this.lastCoating;
  }
  landforms?: import("./voxel/mountain-tool.js").Landforms;
  form?:Landform;
  useForm(form:Landform){
    this.panel="terrain";
    this.lowering=form==="glacier"||form==="karst"||form==="fault";
    this.setMode(this.lowering?"dig":"add");
    const [radius,height,noise,scale]=presets[form];
    this.radiusM=radius/1000;
    this.form=form;
    this.volume=false;
    Object.assign(this.profile,{curve:"round",core:form==="cliff"||form==="terrace"?70:25,height,noise,scale});
    if(form==="mountain")this.landforms?.choose();
    this.note();
  }
  volume = false;
  /** Raise or lower moves the ground's surface; lower is a profile dig. */
  lowering = false;
  get shaping() { return this.mode === "add" || this.mode === "dig"; }
  /** The one Raise or lower tool: the surface pushed up, or down without cutting under it. */
  get shapingGround() { return this.mode === "add" || (this.mode === "dig" && !this.volume); }
  /** Dig: a sphere cut out where the brush is, for tunnels and caves. */
  get digging() { return this.mode === "dig" && this.volume; }
  /** What a press on nothing says. */
  private get noSpot() {
    return this.pen.enabled ? "Choose terrain or a building surface." :
      this.blockout.building && this.mode === "off" ? "Nothing there: that is sky, or too far away." :
      "Point at the ground to sculpt it: that is sky, or too far away.";
  }
  useShape() {
    this.volume = false;
    this.setMode(this.lowering ? "dig" : "add");
    this.note();
  }
  useDig() {
    this.volume = true;
    this.form = undefined;
    this.setMode("dig");
    this.note();
  }
  /** Flip Raise or lower between its two directions, keeping the brush's size. */
  toggleLower() {
    this.lowering = !this.lowering;
    if (this.shapingGround) {
      this.releaseSculptBrush?.();
      const radius = this.radiusM;
      this.volume = false;
      this.setMode(this.lowering ? "dig" : "add");
      this.radiusM = radius;
    }
    this.note();
  }
  captureBrush():ToolBrush|undefined{
    if(this.mode==="off")return this.lastBrush;
    return {op:this.mode,radius:Math.round(this.radiusM*1000),height:this.brushHeight,core:this.profile.core,scale:this.profile.scale,noise:this.profile.noise,
      curve:this.spherical?"volume":this.curve,...(this.shaping&&this.form&&!this.spherical&&this.curve!=="level"?{form:this.form}:{}),
      ...(!this.shaping?{strength:this.strength}:{}),...(this.mode==="erode"?{pattern:this.pattern}:{})};
  }
  private readonly inHand = new BrushInHand();
  /** The sculpting test asks everybody for the same two brushes: they stay as they are while it runs. */
  sizeHeld = false;
  /** Return the guide's temporary size before a tool switch remembers or copies it. */
  releaseSculptBrush?: () => void;
  /** Every shaping brush used so far, and the height they share. Nothing where none was used yet: a first brush starts at its own size. */
  private brushSizes():Sizes|undefined {
    const radii:Sizes={...this.radii,...(this.mode!=="off"?{[this.mode]:this.radiusM}:{})};
    return this.sizeHeld || !Object.keys(radii).length ? undefined : {...radii,height:this.profile.height};
  }
  private readonly brushFits=(key:string,v:number)=>key==="height" ? Math.max(10,Math.min(320000,v)) : Math.max(BRUSH_MIN_M,Math.min(LIMITS.radiusMm/1000,this.mapSide/2,v));
  private useSizes({height,...radii}:Sizes) {
    Object.assign(this.radii,radii);
    if(this.mode!=="off")this.radiusM=radii[this.mode]!;
    this.profile.height=height!;
    this.landforms?.followed();
  }
  /** The first brushes at the table, as large in the hand on every map. */
  private firstBrushes(){ return firstAtTable(usualBrushes,this.view.small,this.view.grain,this.brushFits); }
  /** The person has pinched, scrolled or fitted the world: the brush stays as large in the hand. */
  private zoomed(was:number) {
    const now=this.view.grain, sizes=was===now ? undefined : this.brushSizes();
    if(sizes)this.useSizes(this.inHand.zoom(was,now,sizes,this.brushFits));
  }
  /** How far apart the ground's points stand under the brush, as it is drawn now (mm). At one's own size always the finest. */
  get drawnPitch(){ return this.view.active ? drawnPitch(this.focus?.minSpan) : finest; }
  /**
   * How fine the brush works here (mm), or nothing where that isn't a question (level, tunnels) or can't be promised: an Erode
   * and a Smooth still move the finest ground, more in places than the picture shows, until they are kept as coarsely as drawn.
   */
  get detail(){
    if((this.mode!=="add" && this.mode!=="dig") || this.spherical || this.curve==="level")return;
    return this.brushPitch ?? finest;
  }
  private saidDetail?:number;
  get availablePitch(){
    if(this.mapSide<320 || !this.shaping || this.spherical || this.curve==="level")return;
    return landscapePitch(Math.round(this.radiusM*1000));
  }
  get brushPitch(){
    const pitch=this.availablePitch;
    if(!pitch)return;
    if(this.landforms?.mountain || this.radiusM>=64 || (this.view.active && this.group.scale.x<.01))return pitch;
  }
  /** How much of its strength the brush has at a place: all of it from above, less the further one stands from it on foot. */
  private brushPull(at:THREE.Vector3){ return this.view.active ? 1 : pullAt(at.distanceTo(this.localEye)); }
  private get narrows(){ return this.spherical || this.curve==="level"; }
  softenPeaks=true;
  brushTexture(scale=this.profile.scale) {
    if(this.mode==="erode")return shownErosion(scale,this.profile.noise,this.drawnPitch,this.radiusM*1000);
    return landscapeTexture(this.brushHeight,scale,this.profile.noise,this.softenPeaks?this.brushPitch:undefined);
  }
  brushFeature(scale:number){ return featureSize(scale,this.brushPitch); }
  get heightLimit(){
    return this.brushPitch ? Math.min(320000,Math.floor(this.radiusM*1000)) : Math.min(2000,Math.floor(this.radiusM*45)*10);
  }
  get brushHeight() { return Math.min(this.profile.height, this.heightLimit); }
  get patternLabel(){return this.pattern==="rainshadow"?"Rain shadow":this.pattern[0]!.toUpperCase()+this.pattern.slice(1)}
  get transport(){return physical(this.pattern)}
  get spherical() { return this.shaping && this.volume; }
  get curve() { return !this.shaping && this.profile.curve === "level" ? "round" : this.profile.curve; }
  get curveLabel() { return this.spherical ? "Volume" : this.curve[0]!.toUpperCase() + this.curve.slice(1); }
  adjustCore(step:number) {
    if (this.spherical) return;
    this.profile.core = Math.max(0,Math.min(85,this.profile.core+step));
    this.note();
    this.kit.controls.add();
  }
  get intensity() { return ["Light", "Medium", "Deep"][this.strength - 1]!; }
  get root(): string | null {
    return this.due ? this.due.root : this.displayed.root;
  }
  /**
   * The livelier way of moving at a desk (nswp-sdk, brisk.ts): on foot, exploring or building. A game whose maker set
   * its own gravity keeps that. While they swim it is on, and rests. The kit leaves phones and headsets out of it.
   */
  get brisk() { return !this.view.active && motionOf(this.recipe().studio).gravity === 100; }
  /** How they are held in it, or null while it isn't on. */
  private get lively() { return this.kit?.briskBody?.() ?? null; }
  /** The visitor's feet (m, the recipe's frame), in the air too, and their eye over them: standing, unless they crouch. */
  get feet() { return this.groundOffset + (this.lively?.feet ?? 0); }
  private get tall() {
    const body = this.lively;
    return body ? body.down ? body.tall : Math.max(body.tall, 1.6) : this.lastHead?.y ?? 1.6;
  }
  /** Whether the last press on the view used something or went to a tool: it doesn't look closer then. */
  pressMeant = false;
  /** Keys held with a letter that leave it to the browser. Alt walks slowly in the livelier way, and Ctrl may crouch. */
  private heldAway(e: KeyboardEvent) { return this.lively ? !briskPress(e) : e.altKey || e.ctrlKey || e.metaKey; }
  /** Where they stood when the floor under them was last looked for, and whether what holds them there is no floor. */
  private readonly stood = new THREE.Vector2(NaN, NaN);
  private perched = false;
  /** The floors and ceilings of this landscape, for the livelier way of moving: heights from `groundOffset`. */
  readonly ground: BriskGround = {
    floor: feet => {
      const { x, z } = this.kit.head, r = this.seenGround, at = this.groundOffset + feet;
      if (!this.built || this.opening || this.view.active) return feet;
      if (this.lively?.airborne) {
        this.stood.set(NaN, NaN);
        const y = this.footing(r, x, z, at + AIR_SLOPE, at + AIR_STEP) ?? this.footing(r, x, z, at + STEP_UP, at + AIR_STEP);
        return y === null ? feet : Math.max(y, this.fx.platform(x, z, at + .2, null) ?? y) - this.groundOffset;
      }
      // Standing still, on a floor being shaped or settling onto one: nothing drops them, but a gate that opens under them.
      if (this.stroke || this.settle) return 0;
      const still = this.stood.x === x && this.stood.y === z;
      if (still && (!this.perched || this.ground.holds!(-.05))) return 0;
      this.stood.set(x, z);
      const base = this.walkingTarget ?? this.groundOffset;
      if (this.blockout.stairHeight(this.lastFoot && { x: this.lastFoot.x, z: this.lastFoot.y }, base, x, z) !== undefined) return 0;
      const y = this.footing(r, x, z, base + 1.6, base + SLAB_STEP) ?? this.footing(r, x, z, base + AIR_SLOPE, base + AIR_SLOPE);
      this.perched = y !== null && y < base - .02 && this.ground.holds!(base - this.groundOffset - .05);
      if (y === null || this.perched) return 0;
      if (y < base - .5) return y - this.groundOffset;
      if (still) this.walkingTarget = y;
      return 0;
    },
    // The eyes stay a hand's width over the water one wades in, however low they crouch. On a deeper bed they are under it anyway.
    lowest: () => {
      const { x, z } = this.kit.head, at = this.groundOffset, level = this.blockout.water.waterLevel(x * 1000, z * 1000) / 1000;
      return level > at + .5 && level < at + 1.6 && this.openWater(this.seenGround, x, z, level, at) ? level + .1 - at : 0;
    },
    fits: (feet, tall) => this.roomFor(this.kit.head.x, this.groundOffset + feet, this.kit.head.z, tall),
    holds: feet => {
      const { x, z } = this.kit.head, y = this.groundOffset + feet;
      return !this.blockout.bodyClear(x, y, z, 0) || !this.fx.clear(x, y, z, .1) || !this.displays.clear(x, y, z, .1) || !this.volumes.clear(x, y, z, .1) || !this.clearOfTrees(x, y, z, .1);
    },
    land: feet => {
      if (!feet) return;
      this.groundOffset += feet;
      this.settle = this.walkingTarget = null;
      const { x, z } = this.kit.head;
      (this.lastFoot ??= new THREE.Vector2()).set(x, z);
      if (this.view.active) return;
      this.group.position.y = -this.groundOffset;
      // Come down on rising ground: the last of it is walked up, not jumped to.
      const y = this.built ? this.footing(this.seenGround, x, z, this.groundOffset + AIR_SLOPE, this.groundOffset + AIR_STEP) : null;
      if (y !== null && y > this.groundOffset) this.walkingTarget = y;
    },
  };
  /** Room for a body with its feet at `y` and its eye `tall` over them, for somebody stepping there `from` beside it. */
  private roomFor(x: number, y: number, z: number, tall: number, from: THREE.Vector3 | null | undefined = this.lastHead, air = EYE_CLEAR) {
    return this.clearOfTrees(x, y, z, tall, from) && this.fx.clear(x, y, z, tall) && this.displays.clear(x, y, z, tall) &&
      this.volumes.clear(x, y, z, tall) && this.blockout.bodyClear(x, y, z, tall, from) && this.eyeClear(this.seenGround, x, y + tall, z, air);
  }
  /** Down from the top of a wall, where the usual way of moving has no floor: onto the nearest free place beside it. */
  private stepDown(r: Recipe, h: THREE.Vector3) {
    const tall = h.y, up = this.groundOffset;
    for (let far = .2; far < 6; far += .2) for (let i = 0; i < 16; i++) {
      const x = h.x + far * Math.cos(i * Math.PI / 8), z = h.z + far * Math.sin(i * Math.PI / 8);
      if (!withinWalkArea(x * 1000, z * 1000, r.boundsMm[3])) continue;
      const y = this.footing(r, x, z, up + .1, up + .05);
      if (y === null || !this.roomFor(x, y, z, tall, null)) continue;
      this.kit.editView?.(() => {
        this.groundOffset = y;
        this.group.position.y = -y;
        this.lastFoot = null;
      }, [x, z]);
      return;
    }
  }
  /** The last place they stood free, in the livelier way of moving (x, the ground, z), and until when they go back there. */
  private readonly lastFree = new THREE.Vector3(NaN, 0, 0);
  private backUntil = 0;
  private noteFree(head: THREE.Vector3, body: { tall: number; airborne: boolean }) {
    if (body.airborne || this.switching || this.settle || Math.hypot(head.x - this.lastFree.x, head.z - this.lastFree.z) < .25) return;
    if (this.roomFor(head.x, this.groundOffset, head.z, body.tall)) this.lastFree.set(head.x, this.groundOffset, head.z);
  }
  /** Rock at the eye by a jump or a fall at a cliff: back to where they last stood, not up onto it. False for ground raised over them. */
  private backOut(r: Recipe, h: THREE.Vector3, headY: number, tall: number) {
    if (performance.now() < this.backUntil) return true;
    const { x, y, z } = this.lastFree;
    if (this.stroke || !this.kit.editView || !(this.clearAbove(r, h.x, h.z, headY, tall) > this.feet + OUT_MOST) || !this.roomFor(x, y, z, tall, null)) return false;
    this.backUntil = performance.now() + 1000;
    this.kit.editView(() => {
      this.kit.plantBody?.();
      this.resetMotion();
      this.groundOffset = y;
      this.group.position.y = -y;
      this.lastFoot = this.walkingTarget = this.settle = null;
      this.backUntil = 0;
    }, [x, z]);
    return true;
  }
  private wasBrisk = false;
  /** The terrain's height at the visitor's feet (m, the recipe's frame): the group sits this far down. */
  groundOffset = 0;
  private readonly vertical = new VerticalMotion();
  private rising = false;
  private diving = false;
  private tap = false;
  private touchStroke = 0;
  moveVertically(direction: 1 | -1) {
    if (this.playing && this.customMotion) this.touchStroke = direction * .35;
  }
  private resetMotion() {
    this.vertical.reset();
    this.touchStroke = 0;
    this.rising = this.diving = this.tap = false;
  }
  private swimming?: Swimming;
  private bedLine?: BedLine;
  /** Whether they swim now: the livelier way of moving rests meanwhile. */
  get swimsNow() { return !!this.swimming?.on; }
  /** Whether nothing lies between feet at this height and the surface over them: a cellar isn't a lake. */
  private openWater(r: Recipe, x: number, z: number, level: number, feet: number) {
    const top = this.footing(r, x, z, level + .05);
    return top !== null && top < feet + .5;
  }
  /** The eye over their feet when they were last seen swimming. */
  private swamTall = 1.6;
  /** They fell in with this very picture, and were moved for it already. */
  private fellIn = false;
  /** The floor a swimmer finds at (x, z): higher than a step where they climb out. */
  private swimFloor(r: Recipe, x: number, z: number) {
    const at = this.groundOffset, swim = this.swimming!;
    return this.footing(r, x, z, at + swim.reach(at, STEP_UP), at + swim.reach(at, SLAB_STEP));
  }
  /** At the edge of something to climb out onto: nothing to stand on is over them here, that they would be lifted through. */
  private openEdge(r: Recipe, x: number, z: number, floor: number | null) {
    const top = this.swimming!.highest;
    return this.footing(r, x, z, top, top) === floor;
  }
  /** Whether up and down are the visitor's own now: in deep water, and in a world with other gravity. */
  get customMotion() {
    return motionOf(this.recipe().studio).gravity !== 100 || !!this.swimming?.on;
  }
  /** Looks whether deep water takes the visitor, or lets go of them. Everywhere else they walk as ever. */
  private swims(r: Recipe, head: THREE.Vector3): boolean {
    const m = motionOf(r.studio), s = this.swimming ??= new Swimming(), feet = this.feet;
    const able = m.swim && m.ground && m.gravity === 100, wet = this.playing && able;
    const open = (level: number) => this.openWater(r, head.x, head.z, level, feet);
    if (this.kit) (this.bedLine ??= new BedLine()).look(performance.now(), this.kit.controls, () => {
      const level = !this.playing && able ? this.blockout.water.waterLevel(head.x*1000, head.z*1000)/1000 : -Infinity;
      return level - feet >= SWIM_DEEP && open(level);
    }, () => this.inXR ? this.renderer?.xr.getSession()?.visibilityState !== "hidden" :
      !this.kit.editorCovered?.() && !globalThis.document?.hidden && !globalThis.document?.querySelector?.("dialog[open]"));
    s.look(head, this.kit?.gamePosition?.(), wet ? this.blockout.water.waterLevel(head.x*1000, head.z*1000)/1000 : -Infinity, feet, this.walkingTarget === null, !!this.inXR);
    if (!wet) s.stop();
    else if (!s.on && s.enters(m, feet, this.inXR, !!this.inXR && !!this.pressing(this.hands.find(h => h?.handedness === "left"))?.[4]?.pressed, () => open(s.level))) {
      s.on = true;
      this.vertical.reset();
      const body = this.lively;
      if (body) {
        // In with the speed they have, and from where their feet are. The water slows them, and brings them up.
        this.swamTall = body.tall;
        this.vertical.enter(body.speed);
        this.fellIn = body.airborne;
        if (body.airborne) this.kit.plantBody?.();
      }
      firstSwim(words => this.kit.controls.say(words), this.inXR ? "headset" : startingForm() === "touch" ? "touch" : "desk");
    }
    return s.on;
  }
  respawns = 0;
  /** Times a visitor standing still was settled onto ground an edit changed under them. */
  settles = 0;
  /** Where the last respawn was (the recipe's frame, mm), what the field read there, and the stroke being made. */
  private lastRespawn: { headMm: number[]; f: number; offset: number; stroking: unknown } | null = null;
  declare previewPass?:import("./preview-opening.js").PreviewPass;
  declare previewLanding?:(height:number)=>void;
  private walkingTarget: number | null = null;
  private lastFoot: THREE.Vector2 | null = null;
  private lastHead: THREE.Vector3 | null = null;
  private settle: { from: number; to: number; t: number; ms: number; frames: number } | null = null;
  private lastSettle: { ms: number; frames: number; m: number } | null = null;
  private built = false;
  private renderer: THREE.WebGLRenderer | null = null;
  private camera: THREE.Camera | null = null;
  get editorCamera() { return this.camera; }
  private readonly ray = new THREE.Raycaster();
  // The kit only needs to know whether the terrain claims this trigger. Avoid a second raycast
  // against every triangle in every chunk each time it checks for a pointed-at action.
  private readonly inputSurface = new THREE.Object3D();
  private readonly inputBox = new THREE.Box3();
  private readonly localRay = new THREE.Ray();
  private readonly inverse = new THREE.Matrix4();
  // Set only by verified arrivals or built-in sample loaders. Each edit
  // or document replacement invalidates this capability, even after Undo.
  performanceSample?: {test:string};
  // Error counts belong to the open document, independent of benchmark eligibility.
  editorSample?: {test:string};
  /** Told the name of one of Forge's own maps when it opens, and nothing when any world loads or changes. */
  mapNamed?:(name?:string)=>void;
  openSample(test:string) {
    this.performanceSample={test};
    this.editorSample={test};
  }
  frameProbe?:import("./stress-frame.js").FrameProbe;
  performancePlace=():import("./stress-frame.js").Place|undefined=>{
    if(this.previewMode.lighting && this.previewMode.lighting!=="off")return;
    const mode=this.published?"player":this.exploring?"explore":"editor";
    const preview=this.playing?"game":this.previewMode.mode;
    const scale=this.group.scale.x;
    if(this.view.active){
      // Never inverse-transform a physical headset or controller pose.
      const {x,z}=this.brush.visible?this.brush.position:(this.focus??{x:0,z:0});
      const y=this.brush.visible?this.brush.position.y:(this.blockout.soil?.(Math.round(x*1000),Math.round(z*1000))??0)/1000;
      return {mode,preview,scale,x,y,z};
    }
    const rig=this.kit.gamePosition?.();
    if(rig)return {mode,preview,scale,x:rig.x,y:rig.y+this.groundOffset,z:rig.z};
  };
  private readonly brush: THREE.Mesh;
  private means: { done(): void } | null = null;
  private rootSign: THREE.Sprite | null = null;
  /** Signs held above the ground under them, wherever a stroke puts it: each with the top of that ground (m). */
  private readonly signs: { sprite: THREE.Object3D; x: number; z: number; top: number }[] = [];
  /** Whether each hand's B or Y was down last frame: a press is its going down. */
  private readonly upper = [false, false];
  /** Whether each hand's trigger was down last frame: a stroke begins, or is refused, as it goes down. */
  private readonly triggerWas = [false, false];
  private readonly late = new LatePress();
  /** The last press the Forge would not make a stroke of, and why (said to the visitor), and how many. */
  refused: { why: string; n: number } = { why: "", n: 0 };
  get refusalCount() { return this.refused.n; }
  readonly stats = {
    chunkMs: new Timings(),
    fieldMs: new Timings(),
    meshMs: new Timings(),
    strokeMs: new Timings(),
    previewMs: new Timings(),
    swapMs: new Timings(),
    loadMs: 0,
    initialSwapMs: 0,
    chunks: 0,
    hillHits: 0,
    /** Pieces of finished strokes that were the finished ground already as they were drawn. */
    kept: 0,
    bytes: 0,
    triangles: 0,
  };

  constructor(
    private readonly kit: WorldKit,
    recipe: Recipe,
    private readonly hands: readonly (XRInputSource | null)[] = [null, null],
  ) {
    if(typeof __forgePreview!=="undefined"&&__forgePreview)this.previewLanding=height=>{
      this.kit.plantBody?.();
      this.view.exit(height);
      this.groundOffset=height;
      this.lastHead=this.lastFoot=this.walkingTarget=this.settle=null;
      this.blockout.cutaway(false);
      this.blockout.arrive();
      this.explore(true);
      this.placeSigns();
    };
    this.handButtons = new HandButtons(kit);
    if (kit.monitor) kit.monitor.options.detail = () => detailReading(this.terrainStats, this.blockout.planting);
    kit.controls.onSignal?.(name => {
      // The console signals before its open flag changes. It also steps aside
      // temporarily for the XR keyboard, which still blocks editing.
      if (name === "menuOpen") this.wrist.opens();
      if (name === "menuClose" && this.pen.finishing) queueMicrotask(() => {
        if (!kit.editingBlocked?.()) this.pen.resume();
      });
      // Put away with the Library on it, the menu takes the Library along: left open it would hold the trigger, with nothing to see.
      if (name === "menuClose" && this.library?.active && this.inXR) queueMicrotask(() => {
        if (!kit.editingBlocked?.()) this.library?.close();
      });
    });
    this.displayed = { recipe, root: null, history: recipe.edits, revision: 0, saved: false };
    this.requested = recipe.edits.length;
    cornersCarry(kit.drawnWith?.renderer.capabilities.maxVaryings);
    this.blockout = new Blockout(kit.scene, this.group, this.material);
    this.blockout.models=readVan?withVans(this.objects,()=>this.blockout.state.vans):this.objects;
    const {shade,fine}=this.blockout.coatings;
    if(fine){openThings(fine);shade.things=()=>fine.thingsAsked;}
    this.objects.receive=material=>{
      shade.loose(material);
      const part=material instanceof THREE.MeshStandardMaterial && fine?.studio(material);
      if(part)shade.programs.own(material,part);
    };
    this.torch = new Flashlight(kit.scene, this.blockout.roomSun, this.group, this.blockout);
    this.torchEnds = wallAhead(this.blockout, this.group); this.torchStands = atLens(this.blockout, this.group, (ray, far) => this.fx?.models?.pick(ray, far)?.at.distanceTo(ray.origin)); torchSpot.find = spotAhead(this.blockout, this.group);
    new LooseThings(kit.scene,shade);
    cantDraw(this,text=>kit.controls.say(text),()=>kit.controls.add());
    this.fx=new Workshop(this.group,this.blockout,this.stickers,kit.audio,this.objects);
    if(readVan)this.surveyVans=new VanLine(this.group,this.fx.probe,line=>this.warning(line),undefined,
      ()=>this.renderer&&this.camera?{renderer:this.renderer,scene:this.kit.scene,camera:this.camera}:undefined);
    if(this.fx.probe.outside){
      if(mirrorThings)this.material.coating.reflection=this.fx.probe;
      this.surroundings=new Surroundings(this.blockout,this.group,this.fx.probe);
      if(this.surroundings.plane){
        this.reflections=new WaterReflections(()=>this.inXR);
        // Before the first picture, so that no program is made for nothing.
        this.surroundings.show(this.reflections.shore);
        this.surroundings.plane.inside=()=>this.playing && this.ready && !this.view.active && !this.viewOnMap ? this.roomView : undefined;
        this.surroundings.plane.starts=(r,camera)=>this.clockStarts(r,camera);
      }
    }
    this.mechanics=new Mechanics(kit,this.fx,this.blockout);
    this.displays=new Displays(this.group,kit,this.blockout,this.mechanics);
    this.displays.lampInHand=()=>!!kit.lamps?.has("").lamp;
    this.story=new StoryShow(kit,this);
    this.blockout.coatings.fine?.automatic(()=>this.ready && !this.settling,()=>this.playing ? this.frameBudget.pressure : 0);
    if(typeof window!=="undefined")window.addEventListener("keydown",e=>{
      if(!this.playing||this.switching||this.inXR||kit.editorCovered?.()||e.defaultPrevented||e.isComposing||this.heldAway(e)||
        e.composedPath().some(el=>el instanceof HTMLElement&&(el.isContentEditable||el.matches("input,textarea,select,[role=textbox]"))))return;
      if (this.customMotion && (e.code === "Space" || e.code === "KeyQ") &&
          !e.composedPath().some(el => el instanceof HTMLElement && el.matches("button,[role=button]"))) {
        if (e.code === "Space") {
          if (!e.repeat) this.tap = true;
          this.rising = true;
        } else this.diving = true;
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if(!e.repeat&&this.displays.activate(e.code)){e.preventDefault();e.stopImmediatePropagation()}
    },true);
    if(typeof window!=="undefined"){
      if (startingForm() === "touch") {
        for (const direction of [1,-1] as const) kit.controls.add({
          id: direction > 0 ? "forge-rise" : "forge-dive",
          section: "moving", hotbar: true, icon: "step",
          label: direction > 0 ? "Rise / jump" : "Descend",
          hidden: () => !this.playing || !this.customMotion || this.inXR ||
            (direction < 0 && !!motionOf(this.recipe().studio).gravity && !motionOf(this.recipe().studio).swim),
          act: () => this.moveVertically(direction),
        });
      }
      window.addEventListener("keyup", e => {
        if (e.code === "Space") this.rising = false;
        if (e.code === "KeyQ") this.diving = false;
        this.displays.release(e.code);
      }, true);
      window.addEventListener("blur", () => this.resetMotion());
      window.addEventListener("blur",()=>this.displays.release());
      document.addEventListener("visibilitychange",()=>{if(document.hidden){this.resetMotion();this.displays.release();}});
      const stop=(e:PointerEvent)=>{
        this.displays.release("pointer:"+e.pointerId);
        // Swallow the matching up even if focus was lost during this press.
        if(this.holdPointers.delete(e.pointerId)) e.stopImmediatePropagation();
      };
      window.addEventListener("pointerup",stop,true);
      window.addEventListener("pointercancel",stop,true);
      window.addEventListener("lostpointercapture",e=>this.displays.release("pointer:"+e.pointerId),true);
    }
    this.volumes=new Volumes(this.group,kit,this.displays.signals);
    this.fx.failure = (channel, source, reason) => this.displays.signals.refused(channel, source, reason);
    this.volumes.sharedMachines=()=>this.mechanics.sharedPlayback;
    this.blockout.onZonePreview=p=>this.volumes.previewZone(p);
    this.blockout.soil=(x,z)=>soil(this.meshes,this.previews,x,z,Infinity,this.previewPlan??this.tiles);
    this.blockout.bed=(x,z,ceiling)=>soil(this.meshes,this.previews,x,z,ceiling,this.previewPlan??this.tiles);
    this.blockout.onSpawnPreview=(draft)=>this.showEntrance(draft);
    this.blockout.facingAt=(x,y,z)=>{
      const {x:a,y:b,z:c}=this.paintNormal(x,y,z);
      const peak=Math.max(Math.abs(a),Math.abs(b),Math.abs(c));
      return peak===Math.abs(b)?(b>=0?2:3):peak===Math.abs(a)?(a>=0?0:1):(c>=0?4:5);
    };
    this.blockout.terrain=(x,z)=>{
      const r=this.recipe();
      return r.studio?.motion?.ground === false ? NaN : this.reader(r).top(x, z);
    };
    this.blockout.shore=columns=>{const r=this.recipe();return shoreGround(r,this.reader(r).top,columns);};
    this.inputBox.min.fromArray(recipe.boundsMm).multiplyScalar(0.001);
    this.inputBox.max.fromArray(recipe.boundsMm, 3).multiplyScalar(0.001);
    this.group.name = "forge-terrain";
    this.group.add(this.inputSurface);
    this.inputSurface.raycast = (caster, hits) => {
      this.group.updateWorldMatrix(true, false);
      const ray = this.localRay.copy(caster.ray).applyMatrix4(this.inverse.copy(this.group.matrixWorld).invert());
      const p = ray.intersectBox(this.inputBox, new THREE.Vector3());
      if (!p) return;
      const point = p.applyMatrix4(this.group.matrixWorld);
      hits.push({ object: this.inputSurface, point, distance: caster.ray.origin.distanceTo(point) });
    };
    kit.scene.add(this.group);
    this.brush = new THREE.Mesh(
      new THREE.SphereGeometry(1, 24, 16),
      new THREE.MeshBasicMaterial({ color: 0x8cff6a, transparent: true, opacity: BRUSH_OPACITY, depthWrite: false }),
    );
    // Shade the existing sphere at its vertices. No extra geometry or render pass.
    (this.brush.material as THREE.MeshBasicMaterial).onBeforeCompile = shader => {
      shader.vertexShader = "varying float edge, glint;\n" + shader.vertexShader.replace(
        "#include <project_vertex>", "#include <project_vertex>\nvec3 n = normalize(normalMatrix * normal); edge = 1.0 - abs(dot(n, normalize(-mvPosition.xyz))); glint = pow(max(0., dot(n,vec3(-.39,.5,.77))), 18.);");
      shader.fragmentShader = "varying float edge, glint;\n" + shader.fragmentShader.replace(
        "#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.), .8 * glint); diffuseColor.a *= .66 + 2.3 * edge * edge + 1.4 * glint;");
    };
    this.brush.name = "forge-brush";
    // Draw after transparent water, spray and snow. Terrain still clips the sphere.
    this.brush.renderOrder = 3;
    this.brush.visible = false;
    this.group.add(this.brush);
    this.elevation=new ElevationEditor(this,this.brush,()=>kit.controls.add());
    const n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
    this.jobs = new MeshJobs(n, () => this.playing);
  }

  previewExclusions(): THREE.Object3D[] {
    return [this.handles.root,...(this.bench?.view ? [this.bench.view.root] : []), ...(this.guide ? [this.guide] : []), ...(this.rootSign ? [this.rootSign] : []), this.brush, ...(this.treePen?.mesh?[this.treePen.mesh]:[]), ...(this.pen.mesh ? [this.pen.mesh] : []), this.fx.helpers,this.volumes.overlays, ...(this.markers?[this.markers.mesh]:[]), ...this.blockout.overlays()];
  }

  recipe(): Recipe {
    return this.displayed.recipe;
  }

  /**
   * The open world with all that counts as part of it: also what others did at a spot that waits until the person stands
   * elsewhere (`due`). Whatever saves, names or compares goes by this one. `recipe` is what is on screen.
   */
  world(): Recipe {
    return this.due?.r ?? this.recipe();
  }
  /** The strokes Undo counts, up to where it stands. */
  private line(): Stroke[] {
    return this.displayed.others?.length ? this.displayed.history.slice(0, this.strokes) : this.recipe().edits;
  }

  /** The ground a new stroke builds on: the displayed recipe, or the one a running commit is working toward. */
  private editBase(): Recipe {
    const recipe = this.recipe();
    if (!this.pending) return recipe;
    const c = this.baseCache;
    if (c && c.recipe === recipe && c.history === this.drainHistory && c.requested === this.requested) return c.base;
    const edits=woven(this.drainHistory.slice(0,this.requested),this.displayed.others);
    const base = { ...recipe, edits, boundsMm:landscapeBounds(recipe.boundsMm,edits,!!recipe.terrain.map) };
    this.baseCache = { recipe, history: this.drainHistory, requested: this.requested, base };
    return base;
  }

  private sample(r: Recipe, x: number, y: number, z: number): number {
    if (r.studio?.motion?.ground === false) return 32767;
    const read = this.reader(r);
    return this.playing && r === this.displayed?.recipe ? groundSample(read, x, y, z) : read(x, y, z);
  }

  /** The top of the ground in mm at places the helpers read in this very recipe, by `x * 1048576 + z` in mm: the first question to a reader of its own costs the page a tenth of a second. */
  private readonly tops = new WeakMap<Recipe, ReadonlyMap<number, number>>();
  // Bind to the actual mesh installation. A device write can leave
  // recipe() on the preceding drawing for several more rendered frames.
  private vanSurface(r:Recipe){
    this.surveyVans?.setGround((x,z)=>r.studio?.motion?.ground===false?NaN:this.reader(r).top(x,z));
  }
  private reader(r: Recipe) {
    let reader = this.readers.get(r);
    if (!reader) {
      sculptedBasin(r,this.readerBeds);
      reader = fieldReader(r);
      this.readers.set(r, reader);
    }
    return reader;
  }

  get terrainUnavailable() { return this.jobs.failed; }

  /** The first world is on its way in, or in place and waiting for its shaders. */
  private opening = false;
  /** The first world. It shows once it is whole and its shaders are made. Later ones take the place of what is on show. */
  /** `dress`: what a place adds to itself once it stands, still out of sight, so that its shaders are made with the others. */
  async build(save = true, adaptive = false, dress?: () => void | Promise<void>): Promise<boolean> {
    const shown = this.group.visible;
    let whole = false;
    this.opening = true;
    this.group.visible = false;
    try {
      whole = await this.first(save, adaptive);
      if (!whole) return false;
      await dress?.();
      const { renderer, camera } = this;
      if (renderer && camera) {
        const stage = this.preparing = new RegionStage(this.kit.scene, renderer, true);
        await firstShaders(renderer, this.group, camera, this.kit.scene,
          () => this.blockout.atmosphere.before(renderer, this.view.active), () => stage.flush());
        if (this.preparing === stage) this.preparing = undefined;
      }
      return true;
    } finally {
      this.opening = false;
      this.group.visible = shown;
      // What was noted while it waited said that it isn't ready.
      if (whole) this.note();
    }
  }
  private first(save: boolean, adaptive: boolean): Promise<boolean> {
    const r = this.recipe();
    if (r.boundsMm[3]>=160000 || (adaptive && this.published)) {
      this.focus=nextFocus(this.kit.head.x,this.kit.head.z);
      return this.replace(r,r.edits,[],"load",save && !this.published);
    }
    return this.replace(r, r.edits, candidateChunks(r).map(keyOf), "load", save);
  }

  private makeMesh(a: MeshAnswer): THREE.Mesh | null {
    return a.mesh ? terrainMesh(a.key,a.mesh,this.recipe().grid,this.blockout.terrainMaterial(a.mesh.worn)) : null;
  }

  /** `past`: these strokes are finished ground now, and what was drawn on top of them in the meantime stays. */
  private clearPreviews(past?: Past): void {
    this.lost = false;
    const n = past?.edits.length ?? 0, stay = new Map<string, THREE.Mesh | null>();
    for (const [key, mesh] of this.previews) {
      const base = this.made.get(key)?.base.edits;
      if (this.finished.get(key) === mesh && mesh) {
        if (!past) stay.set(key, mesh);
        continue;
      }
      if (past && this.stroke && base && n && base.length >= n && base[n - 1] === past.edits[n - 1] && (past.tiles?.has(key) || past.tiles?.has(this.over.get(key) ?? ""))) {
        stay.set(key, mesh);
        continue;
      }
      if (this.stroke && (!base || this.made.get(key)!.stroke.id === this.stroke.s.id)) this.lost = true;
      if (mesh) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
      }
      // Under a line that is given up lies the one before it, which is on its way in.
      const under = this.finished.get(key);
      if (under && !past) {
        under.visible = true;
        stay.set(key, under);
        continue;
      }
      const original = this.meshes.get(key);
      if (original) original.visible = true;
    }
    const previewed=this.previews.size>0;
    if (!past?.plants) this.blockout.planting.restore();
    this.previews.clear();
    for (const [key, mesh] of stay) this.previews.set(key, mesh);
    for (const key of this.made.keys()) if (!stay.has(key)) this.made.delete(key);
    this.previewPlan=undefined;
    if(previewed)this.blockout.followSoil();
    for (const [key, flat] of this.over) if (!stay.has(key)) {
      this.over.delete(key);
      const mesh = this.meshes.get(flat);
      if (mesh) mesh.visible = !this.previews.has(flat);
    }
    for (const flat of this.over.values()) { const mesh = this.meshes.get(flat); if (mesh) mesh.visible = false; }
    if (!stay.size || !past) this.previewField = null;
    this.ending = null;
  }

  /** The stroke whose ground was kept didn't come in after all. */
  private dropFinished(): void {
    for (const [key, mesh] of this.finished) if (this.previews.get(key) !== mesh) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    this.finished.clear();
  }

  /** The drawn ground without the line in the hand. */
  private readonly atRest=(x:number,z:number)=>soil(this.meshes,noPreviews,x,z,Infinity,this.tiles);

  /** The line in the hand stays on the table while the one before it comes in. Its plants stand on it again. */
  private liftPreviewed(): void {
    this.liftOn(this.previews.keys(), this.atRest);
  }
  /** The plants on these pieces of ground stand on it as it is drawn now, until they are planted anew. */
  private liftOn(pieces: Iterable<string>, rest?: (x: number, z: number) => number): void {
    const columns = new Set<number>();
    for (const key of pieces) {
      const tile = this.tiles?.get(key) ?? this.tiles?.get(this.over.get(key) ?? "");
      if (tile) for (let i = tile.x / 8; i < (tile.x + tile.span) / 8; i++) for (let j = tile.z / 8; j < (tile.z + tile.span) / 8; j++) columns.add(i * 128 + j);
    }
    this.blockout.planting.preview(columns, this.blockout.soil!, this.blockout.halfExtent, rest);
    this.blockout.followSoil();
  }

  /** Pieces kept as they were drawn get their lighter copies in a pause, a few at a time: the ground is the same. */
  private async lighten(): Promise<void> {
    if (!this.heavy.size || this.lightening || !this.ready || this.stream || performance.now() - this.landedAt < 600) return;
    const r = this.recipe(), tiles = this.tiles, keys: string[] = [];
    for (const key of this.heavy) {
      if (!this.meshes.has(key) || !tiles?.has(key)) this.heavy.delete(key);
      else if (keys.push(key) === 8) break;
    }
    if (!keys.length) return;
    this.lightening = true;
    try {
      const answers = await this.jobs.run(r, keys, false, undefined, undefined, false, tiles);
      if (this.ready && this.recipe() === r && this.tiles === tiles) this.draw(answers.filter((a) => this.heavy.has(a.key)), false, true);
    } catch { this.heavy.clear(); }
    finally { this.lightening = false; }
  }

  /** Stage the entire batch before touching the scene. A preview never disposes committed geometry. */
  private draw(answers: MeshAnswer[], preview: boolean, refining=false,prepared?:(THREE.Mesh|null)[],of?:Drawn,past?:Past): void {
    const start = performance.now();
    if(!preview){
      if(!refining&&(answers.length||this.finished.size))this.blockout.atmosphere.invalidate();
      this.terrainSample.invalidate();
      this.terrainBatches.dirty=true;
    }
    const staged = prepared??answers.map((a) => this.makeMesh(a));
    if (!preview) {
      this.clearPreviews(past);
      for (const [key, mesh] of this.finished) {
        const old = this.meshes.get(key);
        if (old) { old.removeFromParent(); old.geometry.dispose(); }
        this.meshes.set(key, mesh);
        mesh.visible = !this.previews.has(key);
        this.heavy.add(key);
      }
      this.finished.clear();
    }
    const target = preview ? this.previews : this.meshes;
    answers.forEach((a, i) => {
      if (!refining && a.hillHit) this.stats.hillHits++;
      if (!refining && a.mesh) {
        const { positions, normals, wear, indices } = a.mesh;
        this.stats.bytes += positions.byteLength + normals.byteLength + wear.byteLength + a.mesh.paint.byteLength + indices.byteLength;
        this.stats.triangles += a.mesh.fullCount / 3;
      }
      if (!refining) {
        this.stats.fieldMs.push(a.fieldMs);
        this.stats.meshMs.push(a.meshMs);
        this.stats.chunkMs.push(a.fieldMs + a.meshMs);
      }
      const old = target.get(a.key);
      if (old && preview && this.finished.get(a.key) === old) old.visible = false;
      else if (old) {
        old.removeFromParent();
        if(refining)this.retired.push(old.geometry);
        else old.geometry.dispose();
      }
      const m = staged[i]!;
      if (preview) {
        const original = this.meshes.get(a.key);
        if (original) original.visible = false;
        this.previews.set(a.key, m);
        if (of && !a.slow) this.made.set(a.key, of); else this.made.delete(a.key);
      } else if (m) {
        this.meshes.set(a.key, m);
        m.visible = !this.previews.has(a.key);
        this.heavy.delete(a.key);
      }
      else this.meshes.delete(a.key);
      if (m) this.group.add(m);
    });
    this.stats.chunks = this.meshes.size;
    if (!this.built) this.stats.initialSwapMs = performance.now() - start;
    else if(!refining) this.stats.swapMs.push(performance.now() - start);
  }

  // ---- Strokes.

  private toMm = (p: THREE.Vector3): [number, number, number] => {
    const b = this.recipe().boundsMm;
    const c = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v * 1000))) || 0;
    return [c(p.x, b[0], b[3]), c(p.y, b[1], b[4]), c(p.z, b[2], b[5])];
  };

  /**
   * A press the Forge won't make a stroke of is never quietly nothing: the visitor is told why in a few words (the
   * kit's `say`, in a headset too), with the kit's error sound, and the brush flashes. Kept in the note for a trial.
   */
  readonly issues = new EditorErrors();
  warning(text:string, context?:IssueContext){
    this.issues.record(this,text,context);
    if(this.kit.warn)this.kit.warn(text);
    else this.kit.controls.say(text);
  }
  /** The last change couldn't be written. Beside the map that stands in the box with the world's name, with a button. */
  private notWritten(): void {
    const as:IssueContext={tool:"world",operation:"save",reason:"storage"};
    if(!this.inXR&&this.view.active&&this.keeping?.said()?.warn)this.issues.record(this,NOT_WRITTEN,as);
    else this.warning(NOT_WRITTEN,as);
  }
  refuse(why: string, context?:IssueContext): void {
    this.refused = { why, n: this.refused.n + 1 };
    if (this.editFeedback && (context?.operation==="move" || context?.operation==="create")) {
      this.issues.record(this,why,context);
      this.kit.sound("notice");
      this.editFeedback.display(why);
    } else this.warning(why, context);
    const m = this.brush.material as THREE.MeshBasicMaterial;
    m.color.set(0xff4a4a);
    setTimeout(() => m.color.set(brushColor(this.mode)), 450);
    this.note();
  }

  /** The ray of the last `hit`. */
  private readonly pointed = new THREE.Ray();
  /** A press on a placed fire takes that one in hand, with Select and while another effect is out. `at`: what the press met behind it. */
  private takeEffect(at: THREE.Vector3 | null): boolean {
    const { fx, blockout: b } = this, ground = fx.current.kind === "Paint" && fx.selected < 0;
    if (b.tool === "effect" ? fx.testing || fx.anchor || ground : b.tool !== "select" || b.penFace.mode || b.fitOpening) return false;
    if (!fx.choose || !this.ready&&!this.goesIn || this.stream || this.team?.outside || this.placing || this.pen.enabled || this.elevation.open || this.view.landing || this.treePen?.enabled()) return false;
    const found = fx.pick(this.pointedHere(), at);
    // A picture on a model is part of it: a press there takes the model.
    if (found < 0 || (b.tool === "select" && b.overModel && fx.list[found]?.studioFace)) return false;
    fx.choose(found);
    if (!this.inXR && matchMedia(desktop).matches) this.openInspector?.(undefined, true);
    return true;
  }
  /** The ray of the last `hit`, in the world's own metres. */
  private pointedHere() {
    return new THREE.Ray(this.group.worldToLocal(this.pointed.origin.clone()), this.pointed.direction.clone().applyQuaternion(this.group.quaternion.clone().invert()).normalize());
  }
  begin(at: THREE.Vector3, hand: number | "mouse"): boolean {
    if(this.library?.active)return false;
    this.editFeedback?.clear();
    this.editFeedback?.point(at);
    if(this.elevation.open)return this.elevation.begin(at,hand);
    if(this.stream && (!this.stream.editing||this.hydrating||this.placing||this.blockout.tool||this.pen.enabled))return false;
    if(this.pen.enabled) return !!this.camera && this.pen.begin(at, hand, this.camera);
    if (this.team?.outside) return (this.refuse("The host hasn't let you in yet."), false);
    if(this.cast?.active){if(this.ready&&this.cast.begin(at))this.building=hand;return this.building===hand;}
    if(this.placing){
      if(!this.ready&&!this.goesIn)return false;
      try{
        const hand=this.placing,{model,yaw,scale,loose,like,own}=hand;
        if(own){void own.put(this,at,yaw).catch(e=>this.refuse(e.message));return false;}
        const state=this.blockout.state;
        // Asked at each press: what fitted as it was taken in hand may be one too many by now.
        const full=noRoom(state.models,model,this.blockout.halfExtent,{x:at.x*1000,z:at.z*1000});
        if(full)return (this.refuse(full),false);
        const models=putModel(state.models,model,{...like,x:Math.round(at.x*1000),y:Math.round(at.y*1000),z:Math.round(at.z*1000),yaw,scale});
        const next = {...state,models};
        if(loose){
          const hash = assetId(model), asset = models.find(a=>a.hash===hash)!;
          next.effects=[...(state.effects??[]),looseProp(asset.hash,asset.poses.length-1)];
        }
        if(model.parts.some(p=>p.stamp))next.effects=[...(next.effects??[]),...studioStamps(models,model)];
        void this.change(next).then(()=>{
          if(this.placing!==hand||!this.modelInHand?.held)return;
          const hash=assetId(model),count=(s:Studio)=>s.models?.find(a=>a.hash===hash)?.poses.length??0;
          if(count(this.blockout.state)<=count(state))return;
          hand.placed=true;
          this.kit.controls.say("Placed · Press again for another copy.");
        }).catch(e=>this.refuse(e.message));
      }catch(e){this.refuse((e as Error).message)}
      return false;
    }
    if (this.recipe().studio?.motion?.ground === false &&
        (this.blockout.tool === "land" || this.blockout.tool === "plant" || this.mode !== "off")) {
      this.refuse("Enable ground terrain in Settings to use this brush.");
      return false;
    }
    if(this.goesIn&&(this.blockout.tool||this.mode!=="off")){
      if(this.early)return false;
      this.kept.push({hand,path:[],mode:this.mode,tool:this.blockout.tool,same:this.blockout.tool==="select"?this.blockout.holdAim():undefined,in:this.worlds});
      this.keepPress(at);
      return true;
    }
    if (this.landforms?.rocks.active) {
      if(!this.ready || this.team?.active || this.stream || this.building!==null)return false;
      if(this.recipe().studio?.motion?.ground===false){this.refuse("Choose a place with ground.");return false;}
      if(this.landforms.rocks.begin(at))this.building=hand;
      return this.building!==null;
    }
    if (this.blockout.tool) {
      if (!this.ready) return false;
      if(this.blockout.tool==="select"&&this.cast?.taken(at)){this.building=hand;return true;}
      if(this.treePen?.enabled()){this.treePen.begin(at);this.building=hand;return true;}
      if(this.covers?.begin(at)){this.building=hand;return true;}
      if(this.blockout.tool==="effect"){
        try{
          if(!this.fx.testing&&this.fx.current.kind==="Paint"){this.fx.beginPaint(at);this.building=hand;return true;}
          if(this.blockout.onSoil)this.blockout.faceNormal.copy(this.paintNormal(Math.round(at.x*1000),Math.round(at.y*1000),Math.round(at.z*1000)));
          const effects=this.fx.place(at);
          if(effects)void this.change({...this.blockout.state,effects}).catch(e=>this.refuse(e.message));
        }catch(e){this.refuse((e as Error).message);}
        return false;
      }
      if(this.blockout.tool==="decal"){
        if(refusesMark(this,this.pointedHere(),at))return false;
        try {
          if(this.blockout.onSoil)this.blockout.faceNormal.copy(this.paintNormal(Math.round(at.x*1000),Math.round(at.y*1000),Math.round(at.z*1000)));
          const decals=this.stickers.place(this.blockout,at);
          void this.change({...this.blockout.state,decals}).catch(e=>this.refuse(e.message));
        } catch(e){this.refuse((e as Error).message);}
        return false;
      }
      if(this.blockout.tool==="sign"){
        const signs=this.displays.place(at);
        if(signs)void this.change({...this.blockout.state,signs}).catch(err=>this.refuse(err.message));
        return false;
      }
      if (this.blockout.tool==="water") {
        const found = this.blockout.chooseWater(at);
        this.kit.controls.say(found ? waterName(found) : "No water here.");
        if (found) this.setMode("off", null);
        this.kit.controls.add();
        return false;
      }
      if (this.blockout.tool==="land" && this.blockout.layer==="road" && this.blockout.pickingRoad) {
        const hit = this.blockout.pickRoad(at);
        this.kit.controls.say(hit ? "Road selected. Adjust the brush and apply." : "No road here.");
        this.resize(0);
        this.kit.controls.add();
        return false;
      }
      if (this.blockout.begin(at)) {
        if(this.blockout.penFace.selected)this.panel="build";
        this.building = hand;
      }
      else {
        if (this.blockout.selectedCopy) this.panel = "build";
        if (this.blockout.pick) this.panel = this.blockout.pick.light ? "lighting" : "build";
        if(buildEnabled&&this.blockout.building&&this.blockout.penFace.mode)this.refuse("Draw on an inside face of the chosen room.");
        else if(this.blockout.selectedBlock?.type==="room")void this.library?.applyToRoom();
        else if(uxFixes.open && !this.blockout.selectedCopy && !this.blockout.copy && this.blockout.tool==="select" && !this.blockout.pick && !this.blockout.penFace.mode &&
          this.blockout.pointsAtWater(at)) {
          const words="Water → Choose one water by pointing";
          if(this.editFeedback)this.editFeedback.display(words);
          else this.kit.controls.say(words);
        }
        else this.kit.controls.say(this.blockout.selectedBlock?.type ?? (this.blockout.selectedLight ? "Point light" : (this.blockout.copy && (this.blockout.copy.hash===VAN ? "Survey van" : titleOf(this.blockout.state.models!.find(a=>a.hash===this.blockout.copy!.hash)!.model))) ?? "Selection cleared"));
        this.kit.controls.add();
      }
      this.note();
      return this.building !== null;
    }
    if (this.mode === "off") return false;
    if (this.stroke) return (this.refuse("One stroke at a time: finish this one first."), false);
    // A commit still draining is no reason to refuse: the new stroke builds
    // on the ground that commit is working toward and joins it on release.
    if (!this.built || this.switching) return (this.refuse("Finishing the ground. Try again in a moment."), false);
    // Starting a new line before the drain finishes must not inherit a
    // preview on another tile from a queued line that was just undone.
    if (this.commitQueued && this.requested < this.drainHistory.length && this.previews.size) this.clearPreviews();
    const base = this.editBase();
    if (base.edits.length >= LIMITS.strokes) return (this.refuse("Undo some strokes to make room."), false);
    const id = Math.max(this.stream?.nextId??0,nextStrokeId(base), (this.due?.others.at(-1)?.id ?? 0) + 1, (this.displayed.history.at(-1)?.id ?? 0) + 1, this.pending ? this.lastStrokeId + 1 : 0);
    if (!Number.isSafeInteger(id)) return (this.refuse("No more stroke IDs are available."), false);
    this.lastStrokeId = id;
    const pull = this.brushPull(at), strength = pulledStrength(this.strength,pull);
    const erosion = this.mode === "smooth" ? {strength} : this.mode === "erode" ? { pattern: this.pattern, strength, ...(!this.paintErosion?{shapeOnly:true as const}:{}) } : {};
    // Freeze the settings on press. Peers and undo replay the gesture alone.
    const under = !landscapeWriter.open && this.mode === "smooth" ? this.underGround(at) : undefined;
    if (typeof under === "string") return (this.refuse(under), false);
    const pulled = Math.round(pulledRadius(this.radiusM,pull,this.narrows) * 1000), radiusMm = !under ? pulled : under.over ? Math.min(pulled, under.radius) : under.radius;
    const pitchMm=this.brushPitch;
    const shape = this.spherical || under ? {} : { profile:pulledProfile({...this.profile,...this.brushTexture(),...(pitchMm?{pitchMm}:{}), height:this.brushHeight, curve:this.curve,...(this.shaping&&this.form&&this.curve!=="level"?{form:this.form}:{})},pull) };
    const legacy = this.stream?.editing || this.recipe().studio?.marks?.some(m => channel(m) && m.after === undefined);
    const r=base;
    const remaining=SCULPT_BUDGET-(this.stream?.sculptWork(r) ?? (this.due ? countWork({...r,edits:woven(this.pending?this.drainHistory.slice(0,this.requested):this.line(),this.due.others)}) : r===this.recipe() ? this.displayed.work : undefined) ?? countWork(r));
    this.stroke = { remaining, s: { id, op: this.mode, ...(legacy ? {bank:true as const} : waterJoins.open && base.studio?.marks?.some(channel) ? {joins:true as const} : {}), ...shape, ...erosion, radiusMm, pointsMm: [landscapeWriter.open ? this.toMm(at) : this.sculptPoint(at,under && radiusMm,under?.over)] }, hand, pull, under: !!under && !under.over, over: !!under?.over,
      sourceY:(landscapeWriter.open ? this.mode==="smooth" || shape.profile?.curve==="level" : this.stream && this.mode==="smooth") ? [this.toMm(at)[1]] : undefined };
    if(landscapeWriter.open && !this.project(base,this.stroke)){
      this.stroke=null;
      this.refuse("Point directly at the surface to start a stroke.");
      return false;
    }
    // The saved frame already contains all previous strokes. Count only
    // pending additions and reserve the largest possible contact so a long
    // drag ends at a valid point even when the save is almost full.
    if(landscapeWriter.open && shape.profile && !pitchMm){
      const shown=this.displayed;
      // A freshly opened recipe can precede its first canonical frame.
      // Key order does not affect the size of plain recipe JSON.
      const size=shown.saveBytes??=new TextEncoder().encode(shown.text??JSON.stringify(shown.recipe)).length;
      let left=MAX_BYTES-4096-size;
      if(base!==shown.recipe){
        for(let i=base.edits.length-1;i>=0 && base.edits[i]!==shown.recipe.edits[i];i--)
          left-=canonical(base.edits[i]).length+1;
      }
      const cap=this.team?.active?Math.min(left,3200):left;
      const contacts=Math.floor((cap-320)/150);
      if(contacts<1){
        this.stroke=null;
        this.refuse("Almost out of save space. Undo an edit before sculpting again.");
        return false;
      }
      this.stroke.contacts=contacts;
      if(this.team?.active && this.stroke.s.skin)
        this.kit.controls.say("In co-op, long surface strokes finish automatically. Press again to continue.");
      if(left<320+LIMITS.points*150)
        this.kit.controls.say("Near the save limit. This brush will stop before the world runs out of space.");
    }
    if(sculptWork(r,this.stroke.s)>this.stroke.remaining){
      this.stroke=null;
      this.refuse(SCULPT_LIMIT);
      return false;
    }
    if(this.tiles && this.view.active)this.stroke.ridge=RidgeDrag.forStroke(this.stroke.s,this.group.scale.x);
    this.landforms?.begin(this.stroke.s,base,pull);
    if (this.aimed) this.jobs.ahead();
    this.strokeClock.begin(performance.now());
    this.preview({...this.stroke.s,pointsMm:this.stroke.s.pointsMm.slice()});
    this.note();
    return true;
  }

  /** Smooth under ground: how large its ball may be here, words when it can't be, nothing in the open. */
  private underGround(at:THREE.Vector3){
    const [x,y,z]=this.toMm(at),g=this.reader(this.editBase()),where=touched(g,x,y,z);
    const brush=Math.round(this.radiusM*1000);
    if(where==="open"){
      if(!this.caveBelow(g,x,this.sculptPoint(at)[1],z,brush,this.spherical ? brush+500 : reachDown(brush)))return;
      let radius=brush;
      // Its middle lies where the ground is wanted, and that depends on its size.
      for(let i=0;i<3;i++)radius=clearOf(this.caveBelow(g,x,this.sculptPoint(at,radius,true)[1],z,radius,radius+500)??Infinity,radius);
      if(radius<HOLLOW_MIN && radius<brush)return THIN;
      if(radius<brush*.8)this.kit.controls.say(SMALLER);
      return {radius,over:true};
    }
    if(where==="other")return FLOOR_ONLY;
    const first=room(g,x,y,z,brush);
    const radius=first<HOLLOW_MIN ? first : room(g,x,this.sculptPoint(at,first)[1],z,first);
    return radius<HOLLOW_MIN && radius<brush ? NARROW : {radius,over:false};
  }
  private hollowing?:{of:readonly Stroke[];made:Stroke[]};
  /** How near a cave is below a place of open ground, or nothing. */
  private caveBelow(g:ReturnType<Forge["reader"]>,x:number,y:number,z:number,radius:number,depth:number){
    const r=this.editBase();
    if(this.hollowing?.of!==r.edits)this.hollowing={of:r.edits,made:r.edits.filter(mayHollow)};
    if(!this.hollowing.made.length)return;
    const near=overCave(g,this.hollowing.made,x,y,z,radius,depth,r.boundsMm[1]);
    return Number.isFinite(near) ? near : undefined;
  }
  /** `under`: the radius of a stroke under ground, which keeps to the floor of its hollow. */
  private sculptPoint(at:THREE.Vector3,under=this.stroke?.under||this.stroke?.over?this.stroke.s.radiusMm:undefined,over=!!this.stroke?.over){
    const p=this.toMm(at);
    if(this.mode!=="smooth")return p;
    const r=this.editBase(),g=this.reader(r);
    p[1]=Math.max(r.boundsMm[1],Math.min(r.boundsMm[4],
      smoothTarget(under===undefined||over?g.top:floorOf(g,p[0],p[1],p[2]),p[0],p[1],p[2],under??Math.round(this.radiusM*1000))));
    return p;
  }
  /** Why a smooth stroke can't go on to this place. Under ground it may get smaller here. */
  private leaves(st:{s:Stroke;under?:boolean;over?:boolean},at:THREE.Vector3,y:number){
    const [x,h,z]=this.toMm(at),g=this.reader(this.editBase()),where=touched(g,x,h,z);
    if(!st.under){
      if(where!=="open")return "The ground under the hill needs a stroke of its own.";
      // A cave below: the whole stroke becomes a ball that ends above it, and goes on. On the way here there may be one too.
      const [a,b,c]=st.s.pointsMm.at(-1)!,was=st.s.radiusMm,parts=Math.max(1,Math.ceil(Math.hypot(x-a,z-c)/Math.max(500,was)));
      let radius=was;
      for(let i=1;i<=parts;i++){
        const t=i/parts,near=this.caveBelow(g,Math.round(a+(x-a)*t),b+(y-b)*t,Math.round(c+(z-c)*t),radius,st.s.profile ? reachDown(radius) : radius+500);
        if(near===undefined)continue;
        radius=clearOf(near,radius);
        if(radius<HOLLOW_MIN && radius<was)return THIN;
        if(st.s.profile || radius<was){
          this.preview({...st.s,pointsMm:st.s.pointsMm.slice()});
          if(!st.over && radius<was*.8)this.kit.controls.say(SMALLER);
          delete st.s.profile;
          st.s.radiusMm=radius; st.over=true;
        }
      }
      return;
    }
    if(where==="other")return FLOOR_ONLY;
    const radius=room(g,x,y,z,st.s.radiusMm);
    if(radius<HOLLOW_MIN && radius<st.s.radiusMm)return NARROW;
    // The hollow is lower or narrower here: the whole stroke gets smaller, and goes on. What it no longer reaches is drawn again.
    if(radius<st.s.radiusMm){
      this.preview({...st.s,pointsMm:st.s.pointsMm.slice()});
      st.s.radiusMm=radius;
    }
  }

  private layered?:{edits:readonly Stroke[];boxes:number[][]};
  private touchesLayers(r:Recipe,s:Stroke,p:Stroke["pointsMm"][number],prev=s.pointsMm.at(-1)??p){
    if(this.layered?.edits!==r.edits)this.layered={edits:r.edits,boxes:r.edits.filter(mayHollow).map(e=>liftedBox(r,e))};
    // The ball box includes a distance-field halo outside the actual cut.
    const pad=s.radiusMm-STROKE_MARGIN_MM;
    return this.layered.boxes.some(b=>Math.min(p[0],prev[0])-pad<=b[3] && Math.max(p[0],prev[0])+pad>=b[0] &&
      Math.min(p[2],prev[2])-pad<=b[5] && Math.max(p[2],prev[2])+pad>=b[2]);
  }
  /** Heightfields without volume cuts have exactly one surface. Keep their
   * fast column path and the landscape lattice for broad elevation changes. */
  private project(r:Recipe,st:{s:Stroke;surface?:BrushProfile;sourceY?:number[]}){
    const s=st.s,profile=st.surface??s.profile;
    if(!profile || profile.pitchMm)return true;
    if(st.surface || s.pointsMm.some((p,i)=>this.touchesLayers(r,s,p,s.pointsMm[Math.max(0,i-1)]))){
      const g=this.reader(r);
      st.surface=profile;
      delete s.profile;
      s.skin={patches:[]};
      for(const [i,p] of s.pointsMm.entries()){
        if(st.sourceY)p[1]=st.sourceY[i];
        const patch=brushPatch(r,g,s,profile,p,i);
        if(!patch)return false;
        s.skin.patches.push(patch);
      }
    }else if(st.sourceY && s.op==="smooth"){
      for(const [i,p] of s.pointsMm.entries())p[1]=this.average(r,p,st.sourceY[i],s.radiusMm);
    }
    return true;
  }

  private average(r:Recipe,p:Stroke["pointsMm"][number],y:number,radius:number){
    return Math.max(r.boundsMm[1],Math.min(r.boundsMm[4],smoothTarget(this.reader(r).top,p[0],y,p[2],radius)));
  }

  extend(at: THREE.Vector3): void {
    if(this.early)return this.keepPress(at);
    if(this.elevation.hand!==undefined)return this.elevation.extend(at);
    if(this.pen.enabled) return this.pen.move(at);
    if(this.fx.stroke)return this.fx.paint(at);
    if(this.treePen?.drawing)return this.treePen.move(at);
    if(this.covers?.painting)return this.covers.move(at);
    if (this.landforms?.rocks.drawing) return this.landforms.rocks.move(at);
    if(this.cast?.dragging)return this.cast.extend(at);
    if (this.building !== null) {
      this.blockout.move(at);
      if(this.editFeedback){
        this.editFeedback.point(at);
        if(this.blockout.tool==="room")this.editFeedback.display(this.blockout.dimensions,true);
      }
      return;
    }
    const st = this.stroke;
    if (!st) return;
    // It waits at the edge of its reach, and goes on once one points nearer again.
    if(!reaches(st.pull,this.brushPull(at))){
      if(!st.held)this.kit.controls.say("That is too far away for this stroke. Point nearer, or walk closer.");
      st.held=true;
      return;
    }
    const last = st.s.pointsMm[st.s.pointsMm.length - 1]!;
    let previous: Stroke | undefined;
    let p: Stroke["pointsMm"][number];
    let rawY:number;
    if(!landscapeWriter.open){
      rawY=st.sourceY ? this.toMm(at)[1] : 0;
      if(st.s.op==="smooth" && Math.hypot(at.x*1000-last[0],at.z*1000-last[2]) < Math.max(100, st.s.radiusMm * POINT_SPACING))return;
      p = this.sculptPoint(at);
      const leaves = st.s.op==="smooth" ? this.leaves(st,at,p[1]) : undefined;
      if(leaves){
        if(!st.held)this.kit.controls.say(leaves);
        st.held=true;
        return;
      }
    }else{
      p=this.toMm(at);rawY=p[1];
      const spacing=Math.max(100,Math.min(st.s.skin?1000:Infinity,st.s.radiusMm*POINT_SPACING));
      if(!this.landforms?.peak && hypot3(p[0]-last[0],p[1]-(st.sourceY?.at(-1)??last[1]),p[2]-last[2])<spacing)return;
      if(st.s.profile && !st.s.profile.pitchMm && this.touchesLayers(this.editBase(),st.s,p)){
        if(st.s.pointsMm.length>=(st.contacts??Infinity)){
          if(!st.held)this.kit.controls.say("Start a new stroke on this surface.");
          st.held=true;
          return;
        }
        const candidate={...st,surface:st.s.profile,s:{...st.s,pointsMm:st.s.pointsMm.map(p=>[...p] as typeof p)}};
        if(!this.project(this.editBase(),candidate) || sculptWork(this.recipe(),candidate.s)>candidate.remaining){
          if(!st.held)this.kit.controls.say("Start a new stroke on this surface.");
          st.held=true;
          return;
        }
        previous=st.s;
        st.s=candidate.s; st.surface=candidate.surface;
      }
      if(st.s.skin){
        if(st.s.pointsMm.length>=(st.contacts??Infinity)){void this.end();return;}
        const r=this.editBase(),patch=brushPatch(r,this.reader(r),st.s,st.surface!,p);
        if(!patch){
          if(previous){st.s=previous; st.surface=undefined;}
          if(!st.held)this.kit.controls.say("Start a new stroke on the other face.");
          st.held=true;
          return;
        }
        st.held=false;
        st.ridge=undefined;
        st.s.skin.patches.push(patch);
      }else if(st.s.op==="smooth")p[1]=this.average(this.editBase(),p,rawY,st.s.radiusMm);
    }
    if (this.landforms?.peak && st.s.profile) {
      const points = this.landforms.peak.move(p);
      if (!points) {
        if (this.landforms.peak.full && !st.held) {
          this.kit.controls.say("This range is full. Release and start another.");
          st.held=true;
        }
        return;
      }
      if (sculptWork(this.recipe(),{...st.s,pointsMm:points})>st.remaining) {
        this.kit.controls.say("Stopped at the sculpting limit. Try a smaller brush.");
        void this.end();
        return;
      }
      st.s.pointsMm=points;
      this.strokeClock.point(performance.now());
      return;
    }
    if (st.s.skin && this.landforms?.live) this.landforms.cancel();
    if (st.s.profile?.curve === "level") p[1] = st.s.pointsMm[0]![1];
    if (!st.s.skin && hypot3(p[0] - last[0], p[1] - last[1], p[2] - last[2]) < Math.max(100, st.s.radiusMm * POINT_SPACING)) return;
    const replace=st.ridge?.canExtend(st.s.pointsMm,p)??false;
    const replacedY=replace?st.sourceY?.pop():undefined;
    if(replace)st.s.pointsMm.pop();
    st.s.pointsMm.push(p);
    st.sourceY?.push(rawY);
    // Only the chunks the newest piece reaches change.
    if(sculptWork(this.recipe(),st.s)>st.remaining){
      // Keep the last valid gesture rather than losing the entire range.
      st.s.pointsMm.pop();
      if(replace)st.s.pointsMm.push(last);
      st.sourceY?.pop();
      if(replacedY!==undefined)st.sourceY!.push(replacedY);
      st.s.skin?.patches.pop();
      this.issues.record(this,"",{tool:"terrain",reason:"limit"});
      this.kit.controls.say("Stopped at the sculpting limit. Reduce the brush radius for the next stroke.");
      void this.end();
      return;
    }
    const skipped=st.ridge?.accept(last,replace)??0;
    // Reprojecting a column gesture changes the entire footprint. Invalidate
    // both bounds together so the next preview sees the new rule throughout.
    if(previous){
      this.previewWanted.push(previous);
      this.preview({...st.s,pointsMm:st.s.pointsMm.slice()});
    }else this.preview({ ...st.s, pointsMm: replace ? [st.s.pointsMm[st.s.pointsMm.length-2],last,p] : [last,p] });
    if (st.s.pointsMm.length+skipped >= (physical(st.s.pattern)?flowPoints:this.team?.active ? 96 : LIMITS.points) ||
        st.s.skin && st.s.pointsMm.length >= (st.contacts??Infinity)) void this.end();
  }

  /** Lights the ground a line has just raised, while the sculpting test asks for it. */
  lightLines=false;
  private fresh?:FreshGround;
  clearSculptLight() { this.fresh?.clear(); }
  private lightLine(line:Stroke){
    if(!this.lightLines)return;
    if(!this.fresh)this.group.add((this.fresh=new FreshGround()).root);
    this.fresh.landed(line);
  }
  /** Hand to ground, for the Quest test and trials. */
  readonly strokeClock = new StrokeClock();

  /** Whether a preview of this stroke belongs on the ground: while it is drawn, and its last one until the finished ground is there. */
  private mayShow(st: object): boolean {
    return this.stroke ? this.stroke === st : this.ending === st && !this.playing && !this.switching && !this.kit.crossingActive?.();
  }
  private aimed?: { recipe: Recipe; tiles: ReadonlyMap<string,Tile>; x: number; y: number; z: number; radius: number; volume: boolean; near: ReadonlyMap<string,Tile> };
  private lookedAhead = 0;
  /** Where the brush came to rest, and when. */
  private resting = { x: 0, y: 0, z: 0, since: 0 };
  /** The ground as it was at the last look, and since when. */
  private calm = { recipe: undefined as Recipe | undefined, since: 0 };
  /**
   * While a sculpting brush is over the ground, helpers with nothing to do work out what the older strokes made of the pieces
   * under it and around it, nearest first. The first stroke at a place then finds them ready. While one is drawn, it looks a
   * little ahead of the hand, and what the hand itself waits for always goes first. For half a second after a stroke or an
   * Undo it makes nothing: somebody who goes on at once has the helpers alone.
   */
  private lookAhead(now: number): void {
    if (!groundAhead.open || now - this.lookedAhead < 100) return;
    this.lookedAhead = now;
    const radius = Math.round(this.radiusM*1000), { tiles } = this;
    // A broad stroke moves all the ground it reaches, so nothing kept would help it.
    if (!tiles || this.stream || this.pending || (this.spherical && this.stroke) || this.mode === "off" || !this.brush.visible || !this.built || this.switching || this.playing || this.brushPitch || radius > 12000 ||
        this.elevation.open || this.pen.enabled || this.blockout.tool || this.placing || this.bench?.active) {
      if (this.aimed) this.jobs.ahead();
      this.aimed = undefined;
      return;
    }
    const recipe = this.editBase(), [x,y,z] = this.toMm(this.brush.position), was = this.aimed, still = this.resting;
    // A hand that only passes over the map asks for nothing.
    if (hypot3(still.x-x,still.y-y,still.z-z) > 2000) this.resting = { x, y, z, since: now };
    if (this.calm.recipe !== recipe) this.calm = { recipe, since: now };
    if (now - this.calm.since < 500 || !this.stroke && now - this.resting.since < 200) return this.jobs.ahead();
    if (!was || was.recipe !== recipe || was.tiles !== tiles || was.radius !== radius || was.volume !== this.spherical || hypot3(was.x-x,was.y-y,was.z-z) > 1000) {
      // A tunnel needs solid blocks even where the displayed tile is a height grid.
      // Pass the same conversion map and radius as the real preview (8 m cutoff).
      const wanted = new Map<string,Tile>(), reach = this.spherical ? radius : radius + 4000;
      previewTiles(recipe, tiles, { id: 1, op: "add", radiusMm: reach, pointsMm: [[x,y,z]],
        ...(this.spherical ? {} : { profile: { curve: "round", core: 0, height: this.brushHeight, noise: 0, scale: 4000 } }) }, wanted, this.spherical ? new Map() : undefined);
      const on = this.stroke && was ? Math.min(3, 4000/Math.max(1,Math.hypot(x-was.x,z-was.z))) : 0, X = x + (was ? x-was.x : 0)*on, Z = z + (was ? z-was.z : 0)*on;
      const far = ({ x: a, z: c, cy, span, surface }: Tile) => {
        const off = (v: number, from: number) => Math.max(0, from*1000 - v, v - (from + span)*1000);
        return Math.hypot(off(X,a), off(Z,c), surface ? 0 : off(y,cy*span));
      };
      const near = new Map([...wanted].map(([key,tile]) => [far(tile),key,tile] as const).sort((a,b) => a[0] - b[0]).slice(0,24).map(([,key,tile]) => [key,tile] as const));
      this.aimed = { recipe, tiles, x, y, z, radius, volume: this.spherical, near };
    }
    this.jobs.ahead(recipe, this.aimed!.near, this.inXR || matchMedia("(pointer:coarse)").matches ? 1 : 2);
  }

  /** A preview of the stroke so far: one job at a time; what is asked meanwhile goes with the next. */
  private preview(segment?:Stroke): void {
    if(this.landforms?.live) {
      if(segment) {
        this.strokeClock.point(performance.now());
        this.landforms.rain();
      }
      return;
    }
    if(segment){
      // Transport needs the completed simulation. Large swept spheres
      // can change topology across a whole map and must remesh on release.
      // On a tiled map a wide sphere still previews on the fine tiles shown
      // now; coarse height tiles keep their shape until the release.
      if((physical(segment.pattern) && !segment.skin) || (segment.radiusMm>8000 && !this.tiles))return;
      this.previewWanted.push(segment);
      this.strokeClock.point(performance.now());
    }
    if (this.previewBusy || !this.stroke || !this.previewWanted.length) return;
    const r=this.editBase(), segments=this.previewWanted.splice(0);
    let patches: Map<string,Tile>|undefined;
    const over=new Map<string,string>();
    let send: string[];
    if(this.tiles){
      patches=new Map();
      for(const part of segments)previewTiles(r,this.tiles,part,patches,over,key=>this.previews.has(key));
      send=[...patches.keys()];
    }else send=[...new Set(segments.flatMap(part=>chunksTouched(r,part).map(keyOf)))];
    if (!send.length) return;
    this.previewBusy = true;
    const st = this.stroke;
    const start = performance.now(), batch = this.strokeClock.send(start, send.length);
    const extra = { ...st.s, pointsMm: st.s.pointsMm.slice(), ...(st.s.skin?{skin:{patches:st.s.skin.patches.slice()}}:{}) };
    const preview = { ...r, edits: [...r.edits, extra], boundsMm: extra.profile?.pitchMm ? landscapeBounds(r.boundsMm,[extra]) : r.boundsMm };
    void this.jobs
      .preview(r, extra, send, patches, this.pending ? this.recipe().edits.length : undefined)
      .then((answers) => {
        if (!this.mayShow(st)) return;
        const answered = performance.now();
        const slow = answers.find((a) => a.slow)?.slow;
        if (slow && !st.slow) {
          // Seen only as a slow brush, so say it once a stroke: a fixed word in the fault log, the reason in the console.
          st.slow = true;
          noteWorld("part", { stopped: "world-code" });
          console.warn("Forge brush preview cut every stream: " + slow);
        }
        // Check a transient overlay without rebuilding the index of earlier strokes.
        if(!this.view.active && r.boundsMm[1]===-8000 && !extra.profile?.pitchMm && !basin(r) && !foundations(r).length)this.readers.set(preview, fieldReader({ ...r, edits: [extra] }, this.reader(r)));
        const h = this.lastHead;
        if (!this.view.active && h && !this.eyeClear(preview, h.x, this.groundOffset + h.y, h.z)) {
          this.clearPreviews();
          return;
        }
        this.draw(answers, true, false, undefined, { base: r, stroke: extra });
        for(const [key,flat] of over)if(this.previews.has(key)){
          this.over.set(key,flat);
          const mesh=this.meshes.get(flat);
          if(mesh)mesh.visible=false;
        }
        this.lightLine(extra);
        if(!this.stroke)this.fresh?.release(performance.now());
        const columns=new Set<number>();
        if(patches){
          // The soil index is keyed by immutable plan. Only copy it when
          // a mixed column grows into a previously unoccupied layer.
          const prior=this.previewPlan??this.tiles!;
          let extended:Map<string,Tile>|undefined;
          for(const [key,tile] of patches){
            if(!prior.has(key)){
              (extended??=new Map(prior)).set(key,tile);
              const flat=over.get(key);
              if(flat)extended.delete(flat);
            }
            const {x,z,span}=tile;
            for(let i=x/8;i<(x+span)/8;i++)for(let j=z/8;j<(z+span)/8;j++)columns.add(i*128+j);
          }
          if(extended)this.previewPlan=extended;
        }else for(const key of send){
          const {cx,cz}=parseKey(key);
          columns.add(cx*128+cz);
        }
        this.blockout.planting.preview(columns, this.blockout.soil!,this.blockout.halfExtent,this.atRest);
        this.blockout.followSoil();
        this.previewField = preview;
        const drawn = performance.now();
        this.stats.previewMs.push(drawn - start);
        this.strokeClock.drew(batch, answered, drawn, answers);
      })
      .catch((err) => {
        if (this.stroke === st) {
          this.clearPreviews();
          this.refuse("Preview unavailable. " + err.message,{tool:"terrain",operation:"preview",reason:"render",disposition:"failure"});
        }
      })
      .finally(() => {
        this.previewBusy = false;
        if (this.stroke) this.preview();
      });
  }

  cancel(): void {
    if(this.early)this.kept.pop();
    this.editFeedback?.clear();
    this.handles.cancel();
    this.covers?.cancel();
    this.cast?.cancel();
    this.treePen?.cancel();
    this.elevation.cancel();
    this.fx.stroke=undefined;
    this.pen.cancel();
    if (this.building !== null) {
      this.building = null;
      if(this.landforms?.rocks.drawing)this.landforms.rocks.cancel();
      else this.blockout.cancel();
      this.note();
    }
    if (!this.stroke) return;
    this.stroke = null;
    this.previewWanted = [];
    if(this.landforms?.live){this.landforms.cancel();this.terrainSample.invalidate();}
    this.strokeClock.drop();
    this.fresh?.clear();
    this.clearPreviews();
    this.note();
  }

  async end(): Promise<void> {
    this.editFeedback?.finish();
    if(this.early){this.early.ended=true;return;}
    if(this.elevation.hand!==undefined)return this.elevation.end();
    if(this.pen.enabled) return this.pen.end();
    if (this.building !== null) {
      this.building = null;
      try {
        if(this.cast?.dragging){await this.cast.end();this.note();return;}
        if(this.landforms?.rocks.drawing){this.landforms.rocks.end();this.note();return;}
        if(this.treePen?.drawing){await this.treePen.end();this.note();return;}
        if(this.covers?.painting){this.covers.end();this.note();return;}
        if(this.fx.stroke){
          const effects=[...this.fx.list],stroke=this.fx.stroke;
          if(!stroke.path!.length&&this.fx.selected<0&&this.fx.draft.path){
            const draft=this.fx.draft;
            const reorient=(draft.wallAngle===undefined)!==(stroke.wallAngle===undefined);
            stroke.path=reorient?draft.path!.map(([x,y,z])=>[x,z,y]):draft.path;
          }
          this.fx.stroke=undefined;
          if(this.fx.selected>=0)effects[this.fx.selected]=stroke;else effects.push(stroke);
          await this.change({...this.blockout.state,effects});return;
        }
        const {pressed}=this.blockout;
        if(pressed&&drawsPieces(this)){
          // Pressed, not drawn: they want that piece.
          this.blockout.cancel();
          this.blockout.pick={index:pressed.index,light:false};
          buildMode(this).select("Object");
          return;
        }
        const next = this.blockout.finishDrag(this.recipe().edits.at(-1)?.id ?? 0, !!(this.recipe().edits.length || this.recipe().terrain.heightMm));
        if (next !== this.blockout.state) {
          const {aside}=this.blockout,n=this.refused.n;
          const drawn=buildEnabled&&(this.blockout.tool==="room"||this.blockout.building&&["wall","floor","shape"].includes(this.blockout.tool!))&&next.blocks.length>this.blockout.state.blocks.length;
          if(buildEnabled&&this.blockout.building&&this.blockout.tool==="select")anchorTransform(this.blockout.state,next,buildMode(this).anchor);
          await this.change(next);
          if(drawn&&this.refused.n===n&&this.blockout.state.blocks.length===next.blocks.length)roomDrawn(this);
          if(aside && this.refused.n===n)this.kit.controls.say(aside);
          this.offerArch();
        }
        else if(this.blockout.pickedRock)this.kit.controls.add();
        // Pressed, not pulled: one wall of the room, or the room again.
        else if(this.blockout.tool==="select"&&this.blockout.selectedBlock?.type==="room"){
          if(this.library?.painting && await this.library.applyToRoom())return;
          const offered=this.offerArch();
          this.askDepth();
          if(this.inXR && !offered && this.blockout.penFace.hint)this.kit.controls.say(this.blockout.dimensions+" · "+this.blockout.penFace.hint.replace(" · Esc cancels",""));
          this.kit.controls.add();
        }
      } catch (err) {
        this.refuse((err as Error).message,{operation:this.blockout.tool==="select"?"move":"create"});
      }
      this.note();
      return;
    }
    const st = this.stroke;
    if (!st) return;
    const live=this.landforms?.release();
    if(live) {
      try { await this.finishStroke(st,live); }
      finally { this.landforms!.draw.hide(live.stroke.id); this.terrainSample.invalidate(); }
      return;
    }
    return this.finishStroke(st);
  }

  /** Recomputes a stroke from its original pointer heights, once the ground under it is the one it goes into. */
  private readAnew(st: NonNullable<Forge["stroke"]>) {
    if(landscapeWriter.open){
      if(!this.project(this.recipe(),st))throw Error("The touched surface changed. Try again.");
    }else if(st.sourceY){
      const r=this.recipe(),g=this.reader(r),{top}=g;
      for(const [i,p] of st.s.pointsMm.entries()){
        if(st.under){
          p[1]=smoothTarget(floorOf(g,p[0],st.sourceY[i],p[2]),p[0],st.sourceY[i],p[2],st.s.radiusMm);
          st.s.radiusMm=Math.min(st.s.radiusMm,room(g,p[0],p[1],p[2],st.s.radiusMm));
          if(st.s.radiusMm<=0)throw Error("It is too narrow here for Smooth.");
          continue;
        }
        p[1]=i && st.s.profile?.curve==="level" ? st.s.pointsMm[0][1] :
          Math.max(r.boundsMm[1],Math.min(r.boundsMm[4],smoothTarget(top,p[0],st.sourceY[i],p[2],st.s.radiusMm)));
        if(st.s.op!=="smooth")continue;
        // The cave below may have been too coarse to see while it was drawn.
        const near=this.caveBelow(g,p[0],p[1],p[2],st.s.radiusMm,st.s.profile ? reachDown(st.s.radiusMm) : st.s.radiusMm+500);
        if(near===undefined)continue;
        delete st.s.profile;
        st.s.radiusMm=clearOf(near,st.s.radiusMm);
        if(st.s.radiusMm<=0)throw Error(THIN);
      }
    }
  }
  /** Whether a stroke meets ground that others changed and that isn't on screen yet. */
  private meetsDue(s: Stroke): boolean {
    const due=this.due;
    if(!due)return false;
    const r=this.recipe(),shown=new Set(this.displayed.others),to=new Set(due.others),wide=STROKE_MARGIN_MM+(physical(s.pattern)?2*s.radiusMm:0),b=liftedBox(r,s);
    return [...due.others.filter(o=>!shown.has(o)),...[...shown].filter(o=>!to.has(o))].some(o=>{const c=liftedBox(due.r,o);return c[0]<=b[3]+wide&&c[3]>=b[0]-wide&&c[2]<=b[5]+wide&&c[5]>=b[2]-wide;});
  }
  private async finishStroke(st: NonNullable<Forge["stroke"]>,live?:import("./voxel/mountain-tool.js").Pass) {
    this.stroke = null;
    this.ending = st;
    this.previewWanted = [];
    this.strokeClock.release(st.s.id, performance.now());
    this.fresh?.release(performance.now());
    const stream=this.stream;
    // Loading neighbours and moving sediment both change the ground under a
    // running commit, so they wait for it. New presses are held meanwhile.
    // One that waits until somebody steps aside changes nothing meanwhile: it holds still for them instead (stepsAside).
    if(this.pending && !this.aside?.waits && ((stream && !stream.covers(st.s)) || physical(st.s.pattern))){
      this.switching=true;
      try{while(!!this.pending && !this.aside?.waits)await Promise.race([this.pending.catch(()=>undefined),new Promise(go=>setTimeout(go,50))]);}
      finally{this.switching=false;}
    }
    if(stream && !stream.covers(st.s)){
      this.switching=true;
      this.clearPreviews();
      try{
        const [x,,z]=st.s.pointsMm.at(-1)!;
        const focus=this.view.active && st.s.profile
          ? activeFocus(this.localEye,{x:x/1000,z:z/1000,radius:st.s.radiusMm/1000},this.focus,this.group.scale.x)
          : nextFocus(x/1000,z/1000);
        const stage=await stream.stage(focus,st.s);
        await this.swapRegion(focus,stage,()=>this.stream===stream);
        if(!stream.covers(st.s))throw Error("Incomplete ground.");
        // A preview may have sampled a coarse proxy.
        this.readAnew(st);
      }catch(e){
        this.refuse("Stroke unchanged. Could not verify the adjacent regions. "+String(e),{tool:"terrain",operation:"load",disposition:"failure"});
        return;
      }finally{this.switching=false;this.note();}
    }
    // Others changed the ground right here, and it waits: it comes first, and the stroke is worked out on it.
    // Not while a stroke of theirs waits for them to step aside: this one waits behind it, and nobody waits for that here.
    if(!this.aside?.waits && this.meetsDue(st.s)){
      this.switching=this.fetching=true;
      this.clearPreviews();
      try{
        let came=false;
        const all=this.allIn().finally(()=>{came=true;});
        while(!came && !this.aside?.waits)await Promise.race([all,new Promise(go=>setTimeout(go,50))]);
        if(came)await all;
        this.readAnew(st);
      }
      catch(e){this.refuse((e as Error).message);return;}
      finally{this.switching=this.fetching=false;this.note();}
    }
    const r = this.editBase();
    if(physical(st.s.pattern) && !st.s.skin){
      this.switching=true;
      try{
        const shown=live && this.landforms?.flow(live,r,st.s);
        const flow=shown ?? (await this.jobs.run(r,["transport"],false,st.s))[0]?.flow;
        if(!flow?.some(Boolean))throw Error("No sediment moved here. Try a steeper slope or a larger radius.");
        st.s.flow=flow;
        if(live && !shown)this.landforms?.draw.show(st.s.id,r,st.s);
        if(this.team?.active)checked({...r,edits:[...r.edits,st.s]});
      }catch(e){
        this.refuse((e as Error).message);
        return;
      }finally{this.switching=false;this.note()}
    }
    if (this.team?.active) {
      this.clearPreviews();
      this.team.propose({ stroke: st.s });
      return;
    }
    const added=live?.range?.strokes() ?? [st.s];
    const line = this.pending ? this.drainHistory.slice(0, this.requested) : this.line(), history = [...line, ...added];
    // Reject a bad gesture before it can enter the next press's base. The
    // worker validates the full ordered history and budget before any swap.
    try {
      if (history.length + (this.due?.others ?? this.displayed.others ?? []).length > LIMITS.strokes || st.s.id <= (r.edits.at(-1)?.id ?? 0) ||
          normalizeEdits(added,landscapeBounds(r.boundsMm,[...r.edits,...added],!!r.terrain.map),r.district).length!==added.length) throw Error("Invalid terrain stroke.");
    }
    catch(err){this.clearPreviews();this.refuse((err as Error).message);return;}
    if(added.length>1){
      if(added.reduce((sum,s)=>sum+sculptWork(r,s),0)>st.remaining)return this.refuse(SCULPT_LIMIT);
      this.landforms!.group(added);
      this.lastStrokeId=added.at(-1)!.id;
    }
    this.requested = history.length;
    await this.schedule(history, true);
  }

  // Watercourses and graded room footprints can also recut the terrain.
  private async setLayout(value: Studio | undefined, branch: boolean, valid = () => true) {
    this.turning = branch ? "layout" : "edit";
    try {
      const r = { ...this.recipe() };
      if (value) r.studio = layout(value,this.blockout.halfExtent,this.blockout.maxHeightM>24);
      else delete r.studio;
      const format=formatNeeded(r.studio,r.edits,r.terrain,r.boundsMm[3]);
      if(format)r.format=format;
      else delete r.format;
      const history = branch ? this.line() : this.displayed.history;
      // Effects and sky use this path even with a builder. Keep a disposable rehearsal off the device here too.
      this.layoutInput=value;
      if (!(await this.replace(r, history, [], "layout", this.landing?.keeps !== false, valid))) return false;
      this.historyLength = history.length;
      return true;
    } finally {
      this.layoutInput=undefined;
      this.switching = false;
      this.note();
      this.kit.controls.add();
    }
  }
  // Resolve the local support once. Reopening the recipe never guesses at
  // the author's intended approach from whatever happens to be visible.
  supportDepth(b: Block, stairs: boolean) {
    const sample = (x: number, z: number) => {
      const ground = this.groundBelow(this.recipe(),x,z,b.y/1000 + 0.05,b.y/1000 - 0.001);
      if (ground === null) throw Error("Choose a clear landing.");
      return Math.round(b.y - 1000*ground);
    };
    if (!stairs) {
      const pts = b.sketch ? knots(b) : undefined;
      const probes = pts ? pts.flatMap((p,i)=>[p,lerp(p,pts[(i+1)%pts.length],.5)]) :
        [b.x+50,b.x+b.w-50].flatMap(x => [b.z+50,b.z+b.d-50].map(z => [x,z]));
      const depth = Math.max(...probes.map(([x,z])=>{ const p=toPlan(b.frame,x,z); return sample(p.x/1000,p.z/1000); }));
      if (depth <= b.thickness) throw Error("The room already rests on its support.");
      return depth;
    }
    const first = outside(b,300);
    const depth = sample(first.x,first.z);
    if (depth < 100 || depth > 3000) throw Error("Raise the room 0.1–3 m above the approach.");
    const count = stairCount(depth);
    for (let i=0; i<=count; i++) {
      const p = outside(b,i*320 + 160);
      const rise = sample(p.x,p.z);
      if (rise < Math.round((i+1)*depth/(count+1))-25 ||
          (i === count && Math.abs(rise-depth) > 100)) throw Error("Level the approach first.");
    }
    return depth;
  }

  get mapSide() { return this.recipe().boundsMm[3] / 500 as MapSide; }

  async applyElevation(source:Recipe,target:ElevationState,replay=false):Promise<boolean>{
    if(this.due && source===this.recipe() && await this.allIn())source=this.recipe();
    if(this.due || !this.ready || this.busyDrawing || this.playing || this.stream || this.team?.active || this.team?.blocked ||
       this.hydrating || source!==this.recipe() || source.district || !source.terrain.map){
      this.refuse("Open a local heightmap and finish the current edit first.");
      return false;
    }
    this.switching=true;
    try{
      const next=checked({...source,terrain:target.terrain,studio:target.studio});
      if(!replay && JSON.stringify(next.terrain.map)===JSON.stringify(source.terrain.map) &&
        next.studio?.sea===source.studio?.sea)return true;
      // Keep the exact stroke objects. The history drain detects branches by
      // reference, and replay must not turn old strokes into a new suffix.
      const validated=replay?next:checked(await prepareElevation(source,next));
      const r={...validated,edits:source.edits};
      const keys=this.mapSide===64?candidateChunks(r).map(keyOf):[];
      const valid=()=>this.recipe()===source && !this.team?.active && !this.team?.blocked && !this.stream;
      if(!await this.replace(r,replay?this.displayed.history:this.line(),keys,"load",true,valid,true))return false;
      if(!replay){
        this.changes.splice(this.cursor);
        this.changes.push({at:this.strokes,elevation:true,
          before:{terrain:source.terrain,studio:source.studio},after:{terrain:r.terrain,studio:r.studio}});
        if(this.changes.length>128)this.changes.shift();
        this.cursor=this.changes.length;
      }
      return true;
    }catch(e){
      this.refuse((e as Error).message);
      return false;
    }finally{
      this.switching=false;
      this.note();
      this.kit.controls.add();
    }
  }

  /** Whether this world's water was joined the old way. A world opened from elsewhere stays as its maker left it. */
  get canMendWater(){return waterJoins.open && this.ready && !this.stream && !this.hydrating && !this.team?.active && !this.recipe().district && canMend(this.recipe());}
  /**
   * Join an older world's rivers and lakes the way new ones are, in one change with one Undo. Nothing is saved over the
   * builder's own copy until they save.
   */
  async mendWater(to?:Recipe):Promise<boolean>{
    if(this.due)await this.allIn();
    const source=this.recipe();
    if(this.due || !this.ready || this.busyDrawing || this.playing || this.placing || this.stream || this.hydrating || this.team?.active || this.team?.blocked || source.district){
      this.refuse("Finish the current edit first.");
      return false;
    }
    const next=to ?? mended(source);
    if(!next){this.kit.controls.say(mendWords(source,undefined));return true;}
    this.switching=true;
    try{
      // A replay puts back the exact stroke objects: the history drain detects branches by reference.
      const edits=to?.edits, valid=checked(next), r=edits ? {...valid,edits} : valid;
      const keys=this.mapSide===64?candidateChunks(r).map(keyOf):[];
      const {line,others}=this.apart(r.edits),history=edits ? line.concat(this.displayed.history.slice(this.strokes)) : line;
      if(!await this.replace(r,history,keys,"load",true,()=>this.recipe()===source,true,undefined,undefined,others))return false;
      if(!to){
        this.changes.splice(this.cursor);
        this.changes.push({at:this.strokes,mend:true,before:source,after:r});
        if(this.changes.length>128)this.changes.shift();
        this.cursor=this.changes.length;
        this.kit.controls.say(mendWords(source,next));
      }
      return true;
    }catch(e){
      this.refuse((e as Error).message);
      return false;
    }finally{
      this.switching=false;
      this.note();
      this.kit.controls.add();
    }
  }

  /** How many steps of Undo were made: a run of them can be undone together. */
  get steps(){return this.cursor;}
  /** An independent rock edit can be newer without changing the recipe. */
  canUndoLayout(r:Recipe){
    const last=this.changes[this.cursor-1];
    return r===this.recipe() && !!last && last.at===this.strokes && "after" in last && last.after===r.studio;
  }
  /** Another drawing takes this one's place, in the same world and as one step of Undo. False: it couldn't. */
  async exchange(next:Recipe):Promise<boolean>{
    if(this.due)await this.allIn();
    const source=this.recipe();
    if(this.due || !this.ready || this.busyDrawing || this.playing || this.placing || this.stream || this.hydrating || this.team?.active || this.team?.blocked || source.district){
      this.refuse("Finish the current edit first.");
      return false;
    }
    if(next.boundsMm.join()!==source.boundsMm.join()){this.refuse("The map had another size then. Open it from My Worlds.");return false;}
    this.switching=true;
    try{
      const r=checked(next),{line,others}=this.apart(r.edits),was=this.displayed.others??[],from=this.strokes;
      if(!await this.wholly(r,line,others,()=>this.recipe()===source))return false;
      this.changes.splice(this.cursor);
      const visit=this.cast?.exchanged(source.studio?.cast,r.studio?.cast);
      this.changes.push({at:line.length,from,whole:true,before:source,after:r,others:[was,others],visit});
      if(this.changes.length>128)this.changes.shift();
      this.cursor=this.changes.length;
      return true;
    }catch(e){
      this.refuse((e as Error).message);
      return false;
    }finally{
      this.switching=false;
      this.note();
      this.kit.controls.add();
    }
  }
  /** The strokes of a whole world: those Undo goes through, and those that others made here since. */
  private apart(edits:Stroke[],theirs=this.displayed.others??[]):{line:Stroke[];others:Stroke[]}{
    if(!theirs.length)return {line:edits,others:[]};
    const has=new Map(theirs.map(s=>[s.id,canonical(s)])),is=(s:Stroke)=>has.get(s.id)===canonical(s);
    return {line:edits.filter(s=>!is(s)),others:edits.filter(is)};
  }
  private async wholly(r:Recipe,history:Stroke[],others:Stroke[],valid=()=>true){
    // A whole drawing brings its own layout history, even inside the same world.
    const restored=this.restoredLayout;
    if(this.far)this.restoredLayout??=r.studio;
    this.exchanging=true;
    try{if(!await this.replace(r,history,this.mapSide===64?candidateChunks(r).map(keyOf):[],"load",true,valid,true,undefined,undefined,others))return false;}
    finally{this.restoredLayout=restored;this.exchanging=false;}
    this.requested=this.strokes;
    return true;
  }
  /** Another drawing is taking this one's place under somebody who stays where they are. */
  private exchanging=false;
  /** Undo and Redo of such a step: the very strokes come back, and what could be redone after them. */
  private async exchangeBack(to:Recipe,later:Stroke[],theirs:Stroke[]=[],current?:()=>boolean){
    if(this.due&&(!await this.allIn()||!this.ready))return false;
    this.switching=true;
    this.restoredLayout=to.studio;
    try{const {line,others}=this.apart(to.edits,theirs);return await this.wholly(to,line.concat(later),others,current);}
    finally{this.restoredLayout=undefined;this.switching=false;this.note();this.kit.controls.add();}
  }

  async resizeMap(side: MapSide, replay = false) {
    const reject = (why:string) => this.refuse(why,{tool:"world"});
    if (side === this.mapSide) return true;
    if (this.due && !await this.allIn()) return reject("Step aside first. Somebody changed the ground here.");
    if (this.stream || this.hydrating || this.team?.active || this.team?.blocked)
      return reject("Save a full local copy and end co-op before resizing.");
    if (!this.ready || this.playing || this.busyDrawing || this.placing || this.bench?.active || this.pen.enabled)
      return reject("Finish the current tool and return to the editor before resizing.");
    if (!this.view.active && side < this.mapSide && Math.max(Math.abs(this.kit.head.x), Math.abs(this.kit.head.z)) >= side/2 - .5)
      return reject("Return to the map overview before shrinking past your position.");
    const before = this.mapSide;
    this.switching = true;
    try {
      // Undoing an expansion may include strokes originally clipped by its
      // old boundary. Restore that exact boundary and keep future strokes.
      const r = replay ? checked({...this.recipe(), boundsMm: newRecipe(this.recipe().seed, side).boundsMm})
        : resizedMap(this.recipe(), side);
      const { line, others } = this.apart(r.edits);
      const keys = side === 64 ? candidateChunks(r).map(keyOf) : [];
      if (!await this.replace(r, replay ? this.displayed.history : line, keys, "load", true, () => true, true, undefined, undefined, others)) return false;
      if (!replay) {
        this.changes.splice(this.cursor);
        this.changes.push({at:this.strokes, resize:true, before, after:side});
        if (this.changes.length > 128) this.changes.shift();
        this.cursor = this.changes.length;
      }
      return true;
    } catch (e) {
      reject((e as Error).message);
      return false;
    } finally {
      this.switching = false;
      this.note();
      this.kit.controls.add();
    }
  }

  private takesBack=false;
  /** What somebody else did is taken back: one step of the person's own, and what they have chosen stays chosen. */
  async putBack(value:Studio){
    this.takesBack=true;
    try{await this.change(value);}finally{this.takesBack=false;}
  }
  /** Changes the chosen shape, as one step of Undo. */
  async editShape(edit:(b:Block)=>Block){
    const b=this.blockout,i=b.pick?.index;
    if(i===undefined||!b.selectedBlock?.shape)return this.refuse("Choose a shape first.");
    try{
      const next=structuredClone(b.state);
      next.blocks[i]=edit(next.blocks[i]);
      await this.change(next);
    }catch(e){this.refuse((e as Error).message);}
  }
  /** The changes that wait for their turn, one after the other. */
  private turns?:Promise<unknown>;
  /** Counts what others did that came on screen. */
  private others=0;
  /**
   * A change of the person's. While another one is just going in, their own or somebody else's, it waits for that, and is then made
   * in the world as it is by then.
   */
  async change(value: Studio, visit?:(redo:boolean)=>void, from=this.onScreen, valid?:()=>boolean):Promise<void> {
    if(this.stream||this.team?.active||!(this.turns||this.soonReady))return this.changeNow(value,visit,from,valid);
    const {worlds,others}=this,before=this.turns;
    const mine=(async()=>{
      await before?.catch(()=>{});
      if(!await this.settled(worlds)||valid?.()===false)return;
      const now=this.recipe();
      if(now===from)return this.changeNow(value,visit,undefined,valid);
      // Who may come in, and the sky's picture, go by themselves: they are no part of an edit that is told to others.
      const was=from.studio??studio(),next=layout(value,this.blockout.halfExtent,this.blockout.maxHeightM>24),{visitors,backdrop}=was;
      const alone=(["visitors","backdrop"] as const).filter(k=>JSON.stringify(was[k])!==JSON.stringify(next[k]));
      const edit=onto(difference(was,{...next,visitors,backdrop}),from,now,others===this.others);
      if(typeof edit==="string")return this.refuse(whyWords[edit]);
      const put={...applyEdit(now,edit).studio??studio()};
      for(const k of alone)if(next[k]===undefined)delete put[k];else Object.assign(put,{[k]:next[k]});
      return this.changeNow(put,visit,undefined,valid);
    })();
    this.turns=mine;
    try{await mine;}finally{if(this.turns===mine)this.turns=undefined;}
  }
  /** Once nothing goes in any more. False: another world was opened meanwhile, or it takes too long, and that is said. */
  private async settled(worlds:number):Promise<boolean>{
    const until=performance.now()+20_000;
    while(!this.ready&&this.worlds===worlds&&performance.now()<until)await new Promise(go=>setTimeout(go,20));
    if(this.worlds!==worlds)return false;
    if(!this.ready)this.refuse("Finish the current edit first.");
    return this.ready;
  }
  /** A press on a panel while something is just going in: it is done right after that, and this says so. */
  soon(act:()=>unknown):boolean{
    if(!this.soonReady||this.team?.active)return false;
    void this.settled(this.worlds).then(yes=>{if(yes)return act();}).catch(e=>this.refuse((e as Error).message));
    return true;
  }
  private changeNow(value:Studio,visit?:(redo:boolean)=>void,from=this.onScreen,valid?:()=>boolean):Promise<void>{
    return this.team?.active?this.makes(value,visit,from,valid):this.enters(()=>this.makes(value,visit,from,valid));
  }
  private async makes(value: Studio, visit: ((redo:boolean)=>void)|undefined, from: Recipe, valid?: () => boolean):Promise<void> {
    if(this.stream)return this.refuse("Open Worlds and save a full copy to edit objects.");
    // In co-op it waits its turn (coop.ts), also while somebody else's is just going in.
    if (!this.ready&&!this.team?.active) return this.refuse("Finish the current edit first.");
    if (tooNew(value) && !tooNew(this.blockout.state)) return this.refuse(comingNext);
    const high = tooHigh(value, this.blockout.state, this.blockout.maxHeightM > 24);
    if (high) return this.refuse(high);
    validateClearance(value, this.blockout.state);
    let remains=false;
    const dug=excavation(this.recipe(),value,()=>{remains=true;});
    const warn=()=>{if(remains)this.kit.controls.say("The hole for the cellar stays. Undo brings the room back.");};
    if(dug){
      if(this.team?.active||this.playing||this.recipe().district)return this.refuse("Open a local drawing in the editor to excavate a cellar.");
      const selected=this.blockout.pick;
      if(!await this.exchange(dug))return;
      warn();
      if(selected&&!selected.light&&value.blocks[selected.index]?.floors){
        this.blockout.pick=selected;
        this.blockout.highlight();
        this.kit.controls.add();
      }
      return;
    }
    const {pick}=this.blockout,state=this.team?.active?from.studio??studio():this.blockout.state,apart=this.blockout.building&&pick&&!pick.light&&!!state.blocks[pick.index]&&separated(state,value,pick.index);
    if (this.team?.active){
      // On its way, or in line. In co-op Undo may not reach it.
      if(this.team.propose(difference(state,layout(value,this.blockout.halfExtent,this.blockout.maxHeightM>24)),from)&&apart)this.kit.controls.say("The openings no longer line up.");
      return;
    }
    const now = this.recipe(), before = now.studio;
    // What Undo will take away, named while the pieces that stay are still the same objects: afterwards all of them are copies.
    const gone = undone({ ...now, studio: value }, { ...now, studio: this.blockout.state });
    if (await this.setLayout(value, true, valid)) {
      warn();
      if(apart)this.kit.controls.say("The openings no longer line up. Undo to bring them back together.");
      this.changes.splice(this.cursor);
      this.changes.push({ at: this.strokes, before, after: this.recipe().studio!, gone, visit });
      if (this.changes.length > 128) this.changes.shift();
      this.cursor = this.changes.length;
      visit?.(true);
    }
  }
  /** Building goes on while somebody tries the world out: crates, lifts and signals stay the ones they began with. */
  private playedOn?: string|null;
  private holding = false;
  /** While a builder is there, its changes and their Undo go up a little in each picture (landing.ts). */
  landing?: Landing<Prepared>;
  builder?: Builder;
  showBuilder(b?: Builder) {
    this.builder=b;
    if(b)this.group.add(b.figure.group);
  }
  private readonly here = {x:0,y:0,z:0,head:0};
  /** Where they stand, in the recipe's frame. Nothing in the overview: nobody stands there. */
  get standing() {
    const h=this.lastHead;
    if(this.view.active||!h)return;
    return Object.assign(this.here,{x:h.x,y:this.feet,z:h.z,head:h.y+this.groundOffset-this.feet});
  }
  /** The height in meters something stands at that is moved here from the height `from`: on a step of up to 60 cm, else on the ground, else below. */
  restsAt(x: number, z: number, from: number): number | undefined {
    const r = this.recipe(), soil = r.studio?.motion?.ground === false ? undefined : this.blockout.soil?.(Math.round(x * 1000), Math.round(z * 1000));
    const near = this.groundBelow(r, x, z, from + .6);
    if (near !== null) return near;
    return soil !== undefined && Number.isFinite(soil) ? soil / 1000 : undefined;
  }
  /** The pieces they have in hand or selected. */
  held(): object[] {
    const b=this.blockout,pose=this.fx.poseIndex<0?undefined:this.fx.pose;
    return [b.selectedBlock,b.pick?.light?b.state.lights[b.pick.index]:undefined,b.selectedPlant,b.selectedCopy,b.state.signs?.find(s=>s.id===this.displays.selected),pose].filter(o=>!!o) as object[];
  }
  /** The landing's way into this page. Made when a builder comes. */
  landingSite(theirs=false): Site<Prepared> {
    const b=this.blockout;
    let warmed=0;
    return {
      recipe:()=>this.recipe(),
      saved:()=>({root:this.displayed.root,text:this.displayed.text??=strokeFrame(this.recipe()).text}),
      tiles:()=>this.tiles, focus:()=>this.focus, body:()=>this.standing, ready:()=>this.ready,
      room:up=>{const h=this.standing;return !h||b.bodyClear(h.x,h.y,h.z,up+h.head)||!b.bodyClear(h.x,h.y,h.z,h.head);},
      hold:on=>{this.holding=on;return !this.refining;},
      stage:patient=>{
        // Without a screen there are no pictures to wait for.
        const stage=new RegionStage(this.kit.scene,this.renderer??{} as THREE.WebGLRenderer,false,this.renderer?patient:{ms:patient.ms,finish:true,wait:0});
        this.landingStage=stage;
        return stage;
      },
      meshes:(r,a)=>{
        if(!a.wet)sameWaters(this.recipe(),r);
        return this.jobs.run(r,a.keys,false,undefined,undefined,false,a.plan?.tiles);
      },
      prepare:async(stage,r,a,answers,valid,time)=>{
        const s=r.studio!,cover=a.cover?{...a.cover,plan:Landscape.restore(a.cover.plan)}:undefined,maps=new RegionMaps(cover);
        const meshes=this.renderer?await stage.prepare(answers,a=>this.makeMesh(a),valid,maps):answers.map(a=>this.makeMesh(a));
        const made:Prepared={meshes:meshes??[],maps,cover};
        const drop=()=>{this.dropPrepared(made);return undefined;};
        if(!meshes||!valid())return drop();
        if(cover){
          await stage.assemble(time("plants",unpackPlants(cover)),valid);
          if(a.scene && valid())await stage.flush();
          const planting=a.firstGrass?{...cover,roots:a.firstGrass}:cover;
          if(valid())maps.vegetation=await stage.assemble(time("plants",b.stagePlants(planting,s)),valid);
        }
        if(a.scene && valid())await stage.flush();
        if(valid())maps.structures=await stage.assemble(time("building",b.stageStructures(s)),valid);
        if(a.scene && valid())await stage.flush();
        if(a.scene&&this.renderer&&valid()){
          const {warmFurniture}=await import("./agent-landing.js");
          await warmFurniture(s,stage,valid,time);
        }
        const models=this.objects.prepare(s.models);
        if(models&&valid()){maps.models=models;await stage.assemble(time("things",models.build()),valid);}
        const more=b.moreLights(s);
        if(a.scene && this.renderer && this.camera && valid()){
          try {
            await stage.flush();
            const { warmScene } = await import("./agent-landing.js");
            made.hideHeat=await warmScene(this.renderer,this.group,this.camera,this.kit.scene,s,maps,stage,valid,time,b.halfExtent===320000,this.fx.batch.mesh,this.kit,b,this.groundOffset);
          } catch(e) { drop(); throw e; }
        } else if(more>warmed&&this.renderer&&this.camera&&valid()){
          warmed=more;
          await stage.assemble(time("shaders",warmLights(this.renderer,this.group,this.camera,this.kit.scene,Array.from({length:more},()=>new THREE.PointLight()))),valid);
        }
        return valid()?made:drop();
      },
      drop:made=>this.dropPrepared(made),
      held:next=>{
        // Built here while something waits near their feet: all of it has to fit into one world.
        if(!theirs&&this.due)try{this.wholeOf({...this.recipe(),studio:next},this.line(),this.lands?.by);}catch(e){return (e as Error).message;}
        const texts=new Set<string>(),all=[...next.blocks,...next.lights,...next.plants??[],...next.signs??[],...(next.models??[]).flatMap(m=>m.poses)];
        const held=this.held();
        if(!held.length)return;
        for(const o of all)texts.add(canonical(o));
        return held.every(o=>texts.has(canonical(o)))?undefined:HELD;
      },
      install:(r,a,answers,made,branch)=>this.installLanding(r,a,answers,made,branch),
      stood:()=>{const due=this.due;if(due?.counts){delete due.counts;due.root="";}},
      write:async(root,text)=>{
        const at=this.displayed,due=this.due;
        // Others' work that waited: the device has had it since it came.
        if(this.bringing&&device.getItem(this.prefix+"last")===this.root){at.saved=true;return;}
        if(due)try{due.root=await sha256Hex(due.text);}catch{
          // Without its hash it can't be saved, and must not be saved under another one: the next change works it out again.
          due.root="";
          this.unwritten=true;
          this.notWritten();
          return;
        }finally{delete due.counts;}
        // Somebody drew on it before it came to this: what they drew has it in it, and is the later one.
        const later=at.root!==root,passed=this.passed.get(at.recipe);
        if(passed){at.saved=await passed;return;}
        if(due){
          if(this.landing?.keeps!==false)await this.writeDue(due);
          return;
        }
        try{
          if(this.landing?.keeps!==false){this.pen.becomes(root,()=>JSON.parse(text));const beside=this.tell(at.recipe);if(beside&&later)return;await writeDrawing(device,this.prefix,root,text,this.begun,this.goesOnFrom?.(),beside?.entries);beside?.kept();at.saved=true;if(this.displayed===at)this.unkept=false;this.unwritten=false;this.keptAt=Date.now();}
        }catch{
          this.unwritten=true;
          this.notWritten();
        }
        this.updateSignSoon();
      },
    };
  }
  private landingStage?: RegionStage;
  /** Work that asked to go on in the next picture. */
  private readonly breathing:(()=>void)[]=[];
  private dropPrepared({meshes,maps}:Prepared){
    for(const m of meshes)m?.geometry.dispose();
    maps.dispose();
  }
  /** A landing takes its place: first all that is stood on and walked into, together; then the rest, a step in a picture. */
  private *installLanding(r:Recipe,a:Landed,answers:MeshAnswer[],{meshes,maps,cover,hideHeat}:Prepared,branch:boolean):Generator<string,void>{
    const b=this.blockout,before=this.displayed,was=before.recipe.studio,s=r.studio!,moved=a.keys.length>0,again=this.holdChoice(this.accepting==="own");
    // One built here while something waits near their feet.
    const by=branch?this.lands?.by:undefined,whole=this.due&&!this.taken?this.wholeOf(r,this.line(),by):undefined;
    this.switching=true;
    try{
      if(this.playing&&this.playedOn===undefined)this.playedOn=this.root;
      if(moved){
        this.draw(answers,false,true,meshes);
        if(a.plan){
          for(const k of a.plan.removed){const mesh=this.meshes.get(k);if(mesh){mesh.removeFromParent();this.retired.push(mesh.geometry);this.meshes.delete(k);}}
          this.tiles=a.plan.tiles;
        }
        this.stats.chunks=this.meshes.size;
      }
      b.apply(s,!a.scene,cover??({contacts:a.contacts} as RegionCover),maps.structures);
      if(a.scene){
        this.skybox.apply(r,b.skyState.atmosphere?b.water.sky:undefined);
        this.fx.apply(false);
        this.displays.equipment(this.fx);
        this.terrainBatches.dirty=true;
      }
      // The first tree gives the whole ground another material, the last one gives it back: also where nothing was cut.
      for(const mesh of this.meshes.values()){
        const material=b.terrainMaterial(mesh.userData.worn);
        if(mesh.material!==material){b.atmosphere.cloudGround(material);mesh.material=material;this.terrainBatches.dirty=true;}
      }
      b.resolvedLand(adjustedStudio(r),false);
      if(moved&&!cover)b.forgetPlants();
      // One that changes water goes the usual way (landing.ts).
      // The camp grass can wait a picture. A tree or any unseen roots must land with the ground.
      let grass:(()=>void)|undefined;
      if(a.lowOnly && maps.vegetation){
        const draw=maps.vegetation;
        maps.vegetation=()=>{grass=draw;};
      }
      const refresh=()=>{
        b.waterStays=true;
        try{b.refreshPlants(moved,!moved,moved?a.keys:undefined,false,cover,maps);}finally{b.waterStays=false;}
        b.planted=r;
      };
      const later=a.lowOnly&&!moved&&!a.built&&!!maps.vegetation;
      if(!later)refresh();
      if(moved)b.terrainRevision++;
      const history=branch?before.history.slice(0,this.strokes):before.history;
      this.vanSurface(r);
      this.displayed={recipe:r,text:a.text,frame:a.frame,work:undefined,history,others:before.others,root:a.hash,revision:before.revision+1,saved:false};
      if(whole)this.due={...this.due!,...whole,counts:true};
      if(by&&this.landing?.keeps!==false)this.landed={r:whole?.r??r,by};
      this.taken?.();
      // What a test builds is nobody's to keep.
      if(this.landing?.keeps!==false)this.unkept=true;
      this.begun??=Date.now();
      this.historyLength=history.length;
      if(branch){
        this.changes.splice(this.cursor);
        // Group only contiguous stages of this exact proposal. A hand edit always gets its own entry.
        const prior=this.changes.at(-1);
        if(this.landing?.plan?.previous===before.recipe && prior && "after" in prior && prior.after===was && prior.at===this.strokes) prior.after=s;
        else this.changes.push({at:this.strokes,before:was,after:s});
        if(this.changes.length>128)this.changes.shift();
        this.cursor=this.changes.length;
      }
      again();
      this.localPlan?.shown(r,false,branch?this.lands?.by:undefined,branch?this.lands?.touched:undefined);
      this.seen?.(s,false,this.restoredLayout);
      if(this.lastHead)this.follow(this.lastHead,0);
      this.settleOnto(r);
      const heat=hideHeat?.(this.fx.root);
      yield "in place";
      if(heat)yield* heat;
      if(later){refresh();yield "plant maps";}
      if(grass){
        grass();yield "grass";
        if(a.firstGrass&&cover){
          const rest=b.stagePlants(cover,s);
          let step=rest.next();
          while(!step.done){yield "roots";step=rest.next();}
          step.value?.();
          yield "remaining grass";
        }
      }
      if(a.built||moved||was?.models!==s.models){
        // Things that move or have physics are pinned as they are; a change to one of those is drawn afresh.
        const tied=(s.models??[]).some(m=>m.poses.some(p=>p.track)||s.effects?.some(e=>e.studioFace?.hash===m.hash||e.studioBody?.hash===m.hash))&&!!a.change.models;
        const work=this.objects.placing(s.models,(x,z,from)=>this.groundBelow(r,x,z,from)??this.groundBelow(r,x,z,r.boundsMm[4]/1000,from),s.effects,!tied,maps.models);
        while(!work.next().done)yield "things in place";
        if(tied){this.fx.apply(false);yield "effects";}
      }
      if(was?.signs!==s.signs||moved||a.scene){this.displays.apply(s.signs,!!a.scene && was?.rules!==s.rules);this.displays.play(this.playing);yield "signs";}
      if(s.decals?.length||was?.decals?.length){this.stickers.apply(b,moved);yield "decals";}
      this.performanceSample=undefined;
      if(this.elevation.open)this.elevation.reset();
    }catch(error){
      // What is stood on and saved is in place already: the change stands, and says what couldn't be drawn.
      if(this.displayed.root!==a.hash)throw error;
      console.error("A part of the change couldn't be drawn",error);
      this.warning("A part of what was built couldn't be drawn. Reload to see it.",{tool:"object",operation:"edit",reason:"render",disposition:"failure"});
    }finally{
      maps.dispose();
      this.switching=false;
    }
    this.note();
    this.kit.controls.add();
    yield "menu";
  }
  private updateSignSoon(){if(this.showSigns)this.updateSign();else this.note();}
  private seen?: Parameters<Page["watch"]>[0];
  private restoredLayout?: Studio;
  /** What the workshop (workshop.ts) may use of this page. Nothing opens a way to it yet. */
  offerCamp(){return planCommand(this,"camp");}
  workshopPage(): Page & CloudPreview {
    const b=this.blockout,forge=this;
    return {
      get cast(){return forge.cast;},
      recipe:()=>this.recipe(),
      myModels:(command,input,by)=>import("./mine-workshop.js").then(m=>m.modelCommand(this,command,input,by)),
      studioMesh: Object.assign((input:SelectCommand) => {
        const bench=this.bench;
        if (!bench?.active || bench.saving || bench.importedHistory || bench.mesh || bench.transform.active || this.handles.dragging || this.playing || this.switching)
          return {ok:false,error:"Open a Studio part and finish any current drag first."};
        return bench.edit.command(input);
      }, {captureTarget:(input:SelectCommand)=>{
        const bench=this.bench, part=bench?.draft.partKey;
        const active=!!bench?.active, distance=input.action==="distance" ? bench?.edit.distanceOperation : undefined;
        return ()=>active && bench===this.bench && bench.draft.partKey===part &&
          (distance===undefined || bench.edit.distanceOperation===distance);
      }}),
      get speedTests() { return forge.speedCommand; },
      skyEffect: async (key,on) => { const answer = await previewSkyEffect(this,key,on); this.refreshActions(); return answer; },
      cloudShadows: async on => { const answer = await previewCloudShadows(this, on); this.refreshActions(); return answer; },
      rehearsing:()=>this.landing?.keeps===false,
      capture:()=>this.landing?.keeps===false&&!this.team?.active&&!this.view.active&&this.renderer?.readRenderTargetPixelsAsync
        ?{renderer:this.renderer,group:this.group,scene:this.kit.scene,exclude:[...this.previewExclusions(),...this.builder?[this.builder.figure.group]:[]]}
        :undefined,
      startPreview:preview=>{
        if(!this.landing||this.landing.keeps)return;
        this.landing.rehearsal=true;
        if(this.builder)preview.dress(this.builder.figure,()=>this.camera);
      },
      standing:()=>this.standing,
      sayBudget:line=>this.kit.controls.say(line),
      effectInHand:()=>this.fx.draft.own,
      selectedEffect:at=>at===undefined?this.fx.selected:(this.fx.selected=at),
      sculpt:async({x,y,z,radius},op,preview)=>{
        const r=this.recipe();
        if(this.playing||this.pending||this.due||this.displayed.others?.length||this.placing||this.hydrating||r.district||this.landing?.keeps===false||this.busyDrawing)
          return "Finish editing and return to a local world first.";
        const id=Math.max(nextStrokeId(r),(this.displayed.history.at(-1)?.id??0)+1);
        const waters=r.studio?.marks?.filter(channel);
        const stroke:Stroke={id,op,radiusMm:radius,pointsMm:[[x,y,z]],...(waters?.some(m=>m.after===undefined)?{bank:true as const}:waterJoins.open&&waters?.length?{joins:true as const}:{})};
        if(countWork(r)+sculptWork(r,stroke)>SCULPT_BUDGET)return SCULPT_LIMIT;
        const history=[...this.line(),stroke],next=checked(grounded(r,history));
        if(new TextEncoder().encode(recipeText(next)).length>MAX_BYTES-4096)return "The world is full.";
        if(preview)return;
        this.lastStrokeId=id;
        this.requested=history.length;
        await this.schedule(history,true);
        if(this.recipe().edits.at(-1)?.id!==id)return "The terrain stroke did not land.";
      },
      ground:(x,z)=>b.terrain!(Math.round(x*1000),Math.round(z*1000))/1000,
      water:(x,z)=>b.water.waterLevel(x*1000,z*1000)/1000,
      busy:()=>this.stream ? "This world loads in pieces. It needs a full copy first." : this.team?.active || this.team?.blocked ? "People are building together here." :
        this.published ? "This is somebody's published world." : this.playing && !this.landing ? "The world is being tried out." : !this.ready || this.busyDrawing ? "The person is in the middle of a change." : undefined,
      check:s=>this.landing?.check(s),
      breathe:()=>this.landing&&this.renderer?new Promise(done=>this.breathing.push(done)):undefined,
      prepareScenery:source=>this.skybox.prepare(source),
      take:async (s,by,beforeSwap,visit,removeLayout,touched)=>{
        if(visit&&s===this.recipe().studio){
          const stop=beforeSwap?.();if(stop)return stop;
          this.localStep(visit);
          visit(true);
          return;
        }
        if(this.landing&&!excavation(this.recipe(),s)){
          this.lands={by,touched};
          const landing=this.landing;
          landing.beforeSwap=beforeSwap;
          const said=await landing.land(s,true,undefined,removeLayout).finally(()=>{this.lands=undefined;landing.beforeSwap=undefined;});
          if(said!==false)return said;
          if(this.playing)this.playedOn??=this.root;
        }
        const stale=beforeSwap?.();if(stale)return stale;
        if (removeLayout) {
          const before = this.recipe().studio;
          const current = () => !!this.far && this.landing?.keeps === false && !beforeSwap?.() && this.recipe().studio === before;
          if (!current() || !await this.setLayout(undefined,true,current)) return "The rehearsal changed. Try again.";
          this.changes.splice(this.cursor);
          this.changes.push({at:this.strokes,before,after:undefined});
          if(this.changes.length>128)this.changes.shift();
          this.cursor=this.changes.length;
          return;
        }
        const n=this.refused.n, before=this.recipe();
        this.builds={by,touched};this.commanded=true;
        // At once or not at all: whoever asked tries again, and nothing else is told as theirs.
        try{await this.changeNow(s,visit);}finally{this.builds=undefined;this.commanded=false;}
        if(this.recipe()!==before)return;
        return this.refused.n===n ? undefined : this.refused.why;
      },
      kept:()=>this.displayed.saved,
      watch:seen=>{this.seen=seen;},
    };
  }
  /** Whose edit goes in now: in co-op, and a step of the person's own Undo or Redo. */
  private accepting?: "own" | "theirs";
  /** Cards of a panel that are open by their place in a list, such as a rule of the game: each finds its own again, or closes. */
  readonly openCards:((own:boolean)=>()=>void)[]=[];
  private holdOpen(own=false){
    const finds=this.openCards.map(card=>card(own));
    return ()=>{for(const find of finds)find();};
  }
  /** Taken before an edit that isn't the person's own, to find what they chose again once it stands. */
  private holdChoice(own=false){
    const finds=[this.blockout.holdChoice(own),this.fx.holdChoice(own),this.holdOpen(own),...this.cast?[this.cast.holdChoice(own)]:[]];
    return ()=>{for(const find of finds)find();};
  }
  // One atomic swap after host approval and hash verification. Mesh only changed stroke bounds.
  async accept(r: Recipe, valid: () => boolean, own = false) {
    // `r` was worked out from what is on screen: never over something that isn't there yet.
    if (this.stream || this.due || !this.ready || !this.view.active || !valid()) return false;
    this.switching = true;
    this.accepting = own ? "own" : "theirs";
    this.going = r;
    try {
      const old = this.recipe().edits;
      const dirty = new Set<string>();
      if (old.length !== r.edits.length) {
        const longer = old.length > r.edits.length ? old : r.edits;
        const shorter = old.length > r.edits.length ? r.edits : old;
        const stroke = longer.find((s, i) => s.id !== shorter[i]?.id)!;
        for (const chunk of chunksTouched(r, stroke, !!this.tiles)) dirty.add(keyOf(chunk));
      }
      if (!(await this.replace(r, r.edits, [...dirty], dirty.size ? "commit" : "layout", true, valid, false, undefined, undefined, null))) return false;
      this.cursor = 0;
      this.changes.length = 0;
      this.requested = this.historyLength = r.edits.length;
      return true;
    } finally {
      this.accepting = this.going = undefined;
      this.switching = false;
      this.doEarly();
      this.note();
    }
  }

  /**
   * What others did on another device goes into the open world, a little in each picture and never into what the person holds
   * or where they stand. It is no step of their Undo, and none of their steps takes it back. `swap`: in the moment it stands;
   * nothing from it stops that. Words: not now, and nothing was taken. `false`: it takes opening the world again. `pressed`: they asked to see it, and so the ground may change where they stand.
   *
   * Strokes come after it, as somebody's own do, and those that would change the ground near their feet in a headset wait there
   * alone (`due`). All of it is part of this world from the same moment on, and is written down so.
   */
  takeIn(got:Recipe,swap:()=>Theirs|undefined,pressed=false):Promise<string|false|undefined>{
    return this.inLine(()=>this.takeInNow(got,swap,pressed));
  }
  /** What comes from others goes in one after the other. */
  private inLine<T>(work:()=>Promise<T>):Promise<T>{
    // The person's own goes first where both wait.
    const one=this.coming.then(()=>this.turns?.catch(()=>{})).then(()=>this.enters(work));
    this.coming=one.catch(()=>{});
    return one;
  }
  private coming:Promise<unknown>=Promise.resolve();
  private async takeInNow(got:Recipe,swap:()=>Theirs|undefined,pressed:boolean):Promise<string|false|undefined>{
    if(this.stream||this.team?.active||this.team?.blocked||this.published||this.builder||this.landing)return false;
    const words=(s?:Studio)=>s&&canonical(s),next=words(got.studio)===words(this.world().studio)?undefined:got.studio;
    // Something built that moves the ground at their feet: it waits as strokes do, and what else came goes in without it.
    // So does what stands higher than the ground on screen allows, until its mountain is there.
    let waits=!!this.due?.steps||(!!next&&!(this.fits(next,this.recipe(),got)&&this.mayStand(next,pressed)));
    const text=recipeText(got),root=await sha256Hex(text);
    let had:{due?:Forge["due"];carries?:Theirs}={};
    const takes=()=>{const was={due:this.due,carries:this.carries},no=this.takes(swap,got,text,root,waits);if(!no)had=was;return no;};
    try{
      let said=next&&!waits?await this.takeLayout(next,takes,pressed):undefined;
      // It would stand on them, or take away what they hold: that waits, too, and nothing else does.
      if(waits||!next||(said&&LATER.has(said))){waits||=!!next;said=await this.takeGround(takes);}
      if(said===undefined)await this.bringNow(pressed);
      return said;
    }finally{
      // Told, and it didn't stand after all: whoever asked opens the world again.
      if(this.taken){this.taken=undefined;this.due=had.due;this.carries=had.carries;}
    }
  }
  /** It is part of the world, and nothing on screen has changed yet. */
  private async takeGround(takes:()=>string|undefined):Promise<string|undefined>{
    if(!this.ready)return CHANGED;
    this.switching=true;
    try{
      const before=this.root,no=takes();
      if(no)return no;
      const all=this.due!;
      if(this.playing)this.playedOn??=before;
      this.taken!();
      this.unkept=true;
      await this.writeDue(all);
      return undefined;
    }finally{this.switching=false;this.note();this.kit.controls.add();}
  }
  /** The names say whose it is, and this person's own steps are told with it from now on. */
  private takes(swap:()=>Theirs|undefined,got:Recipe,text:string,root:string,waits:boolean):string|undefined{
    this.tellBuilt();
    const theirs=swap();
    if(!theirs)return CHANGED;
    this.carries=theirs;
    const steps=waits?[...this.due?.steps??[],...theirs.steps]:undefined;
    // A step that puts a whole world back would take theirs along. Of what was done, it goes, and the ones before it. Of what
    // was undone, it goes, and the ones after it, which were made on it. What lies between stays, and so does the place in it.
    const puts=(e:(typeof this.changes)[number])=>"whole" in e||"mend" in e;
    let done=this.cursor;
    while(done && !puts(this.changes[done-1]!))done--;
    const undone=this.changes.findIndex((e,i)=>i>=this.cursor&&puts(e));
    if(undone>=0)this.changes.splice(undone);
    this.changes.splice(0,done);
    this.cursor-=done;
    const own=this.changes.flatMap((e,i)=>"after" in e&&!("elevation" in e||"resize" in e||"whole" in e||"mend" in e)?[{e,done:i<this.cursor}]:[]);
    // Steps from before the world had names: from what is there now back to the first, and on through what was undone.
    theirs.name(own.filter(o=>o.done).reverse().flatMap(({e})=>[e.after,e.before]));
    theirs.name(own.filter(o=>!o.done).flatMap(({e})=>[e.before,e.after]));
    if(!steps)for(const {e} of own)e.theirs=[...e.theirs??[],...theirs.steps];
    // Whatever is written down from this moment on is all of it. The strokes are sorted once the layout stands.
    this.due={others:[],r:got,root,text,since:this.due?.since??performance.now(),told:this.due?.told,still:this.due?.still,...(steps?.length?{steps}:{})};
    this.taken=()=>{this.taken=undefined;this.others++;this.sortStrokes(theirs,got,root,text);};
    return undefined;
  }
  private async takeLayout(next:Studio,takes:()=>string|undefined,pressed:boolean):Promise<string|false|undefined>{
    const site=this.landingSite(true),landing=this.landing=new Landing(site) as Landing<never>;
    const stands=()=>{
      // The usual way takes its time too: where they stand now, and whether they have room there on what comes.
      if(landing.crowds()||!this.mayStand(next,pressed))return STEP_BACK;
      return takes();
    };
    try{
      // At their press also where they stand: then at once, in the dark (`darkens`).
      const said=pressed&&!this.mayStand(next)?false:await landing.land(next,false,stands);
      if(said!==false)return said;
      // Light, sky, water and what is cut into the ground: at once, as when they change it themselves.
      const held=site.held(next);
      if(held)return held;
      if(!this.ready)return CHANGED;
      if(this.playing)this.playedOn??=this.root;
      let no:string|undefined=CHANGED;
      this.othersWork=true;
      return await this.setLayout(next,false,()=>!(no=stands()))?undefined:this.mayStand(next,pressed)?no??false:STEP_BACK;
    }finally{
      this.othersWork=false;
      this.ahead=undefined;
      landing.end();
      if(this.landing===landing)this.landing=undefined;
    }
  }
  private carries?:Theirs;
  /**
   * What counts as part of the world and isn't all on screen yet. `others`: the strokes of others as they will stand; those on
   * screen are `displayed.others`. `steps`: what they built that isn't on screen. `r`, `text`, `root`: the whole world with all
   * of it, its words and their hash.
   */
  private due?:{others:Stroke[];steps?:RecordStep[];r:Recipe;root:string;text:string;since:number;by?:string;told?:boolean;looked?:string;still?:{x:number;z:number;at:number};
    /** `r` is new, and its words and hash are still being worked out: nothing is saved, and nothing else comes, until they are. */
    counts?:true};
  /** What waits near their feet, and whose it is, once it isn't just for a moment. */
  get groundWaits():string|undefined{
    const due=this.due;
    if(!due||!this.inXR||performance.now()-due.since<2000)return;
    return (due.by||ELSEWHERE)+(this.groundIn(due)?GROUND_HERE:SOMETHING_HERE);
  }
  /** Whether what waits changes the ground, and isn't only something that stands on it. */
  private groundIn({steps,others}:NonNullable<Forge["due"]>){return !steps||steps.some(s=>GROUND.has(s[1]))||!alike(others,this.displayed.others??[]);}
  /** The layout of an arrival is just going in: done as it stands. */
  private taken?:()=>void;
  private brings?:{pressed:boolean};
  /** Nothing of their own is being worked out: a finished stroke waits for others' ground to come first. */
  private fetching=false;
  private bringing=false;
  private lookingDue?:ReturnType<typeof setTimeout>;
  /** The world with this layout and these strokes of the person, and all that is the others'. What is new in it is `by`'s, or the person's. */
  private wholeOf(r:Recipe,line:Stroke[],by?:Author):{r:Recipe;text:string}{
    const {steps,others}=this.due!,all=steps&&this.carries!.weave(this.recipe(),r,steps,by);
    if(steps&&!all)throw Error("Somebody changed the world where you stand. Step aside first.");
    const whole=grounded(all?{...r,studio:all}:r,woven(line,others));
    if(!this.fits(whole.studio,whole,r,this.due!.r))throw Error(HIGH_UP);
    // As when it is opened again: what waits counts, too.
    readBudget(whole);
    const text=recipeText(whole);
    if(new TextEncoder().encode(text).length>MAX_BYTES-4096)throw Error(TOO_FULL);
    return {r:whole,text};
  }
  /** Whether all of this layout lies within the heights of that world: only its tall strokes open those of a mountain. It is asked where the layout is from a taller one. */
  private fits(s:Studio|undefined,{boundsMm:[,low,,half,high]}:Recipe,...from:Recipe[]):boolean{
    if(!s||!from.some(f=>f.boundsMm[4]>high))return true;
    const out=(y:number)=>y<low||y>high;
    if((s.sea!==undefined&&out(s.sea))||s.marks?.some(m=>(m.facing||m.kind==="pond"||m.kind==="river")&&m.points.some(p=>out(p[2]))))return false;
    try{layout(s,half,false);return true;}catch{return false;}
  }
  /**
   * Which strokes Undo goes through, now that others' are among them: the person's own, and those of the world as it was opened.
   * One the other took back leaves that row. It stays on screen until it goes from there.
   */
  private sortStrokes(theirs:Theirs,got:Recipe,root:string,text:string){
    const d=this.displayed,n=this.strokes,done=d.history.slice(0,n),had=d.others??[],now=theirs.strokes(done),kept=theirs.strokes(had);
    const line=now.filter(s=>!!s) as Stroke[],own=new Set(line),others=got.edits.filter(s=>!own.has(s));
    const shown=[...had.map((s,i)=>kept[i]??s),...done.filter((_,i)=>!now[i])].sort((a,b)=>a.id-b.id);
    const before=(at:number)=>at-now.slice(0,at).filter(s=>!s).length;
    for(const e of this.changes){e.at=before(e.at);}
    this.openedWith=before(this.openedWith);
    // What was undone is made anew when it is redone: after all there is.
    let id=Math.max(0,...[got.edits,shown].map(all=>all.at(-1)?.id??0));
    const later=d.history.slice(n).map(s=>({...s,id:++id})),history=line.concat(later),was=new Map(d.history.map((s,i)=>[s,i<n?now[i]:later[i-n]]));
    // What Undo takes back in one press stays one: a mountain is several strokes. One that lost a stroke is none any more.
    const forms=this.landforms,at=(i:number,redo:boolean)=>forms?.stride(d.history,i,redo)??1;
    const again=(from:number,size:number)=>{const now=d.history.slice(from,from+size).map(s=>was.get(s));if(size>1&&now.every(s=>!!s))forms!.group(now as Stroke[]);};
    for(let i=n,size;i>0;i-=size){size=at(i,false);again(i-size,size);}
    for(let i=n,size;i<d.history.length;i+=size){size=at(i,true);again(i,size);}
    const edits=woven(line,shown),same=edits.length===d.recipe.edits.length&&edits.every((s,i)=>s.id===d.recipe.edits[i]!.id),recipe={...d.recipe,edits};
    if(this.blockout.planted===d.recipe)this.blockout.planted=recipe;
    const stood=this.tops.get(d.recipe);
    if(stood)this.tops.set(recipe,stood);
    this.requested=line.length;
    this.historyLength=history.length;
    this.drainHistory=history;
    const all=alike(shown,others)&&!this.due!.steps;
    this.displayed={...d,recipe:all?{...recipe,edits:got.edits}:recipe,history,others:shown,...(all?{root,text}:same?{}:{root:null,text:undefined})};
    this.due=all?undefined:{...this.due!,others,r:got,root,text,since:this.due!.since,by:theirs.whose(others.filter(s=>!shown.includes(s)),this.due!.steps)};
  }
  /** Writes down all that counts, as the open drawing. */
  private async writeDue({r,root,text}:{r:Recipe;root:string;text:string}){
    this.begun??=Date.now();
    const at=this.displayed;
    try{
      this.pen.becomes(root,()=>r);
      const beside=this.tell(r);
      await writeDrawing(device,this.prefix,root,text,this.begun,this.goesOnFrom?.(),beside?.entries);
      beside?.kept();
      this.displayed.saved=true;
      if(this.displayed===at)this.unkept=false;
      this.unwritten=false;
      this.keptAt=Date.now();
    }catch{
      this.unwritten=true;
      this.notWritten();
    }
    this.updateSignSoon();
  }
  /** Others' strokes go on screen, behind the person's own that are on their way. `pressed`: also where they stand. */
  bring(pressed=false):Promise<void>{return this.inLine(()=>this.bringNow(pressed));}
  private async bringNow(pressed:boolean):Promise<void>{
    // A change of their own that is still being worked out was made without this, and would land over it: it comes to its end first.
    while(this.due&&(this.due.counts||(this.switching&&!this.pending&&!this.fetching)))await new Promise(go=>setTimeout(go,20));
    if(!this.due)return;
    if(!alike(this.due.others,this.displayed.others??[])){
      this.brings={pressed:pressed||!!this.brings?.pressed};
      await (this.pending??this.schedule(this.displayed.history));
    }
    if(this.due?.steps&&this.ready&&!this.landing){
      await this.bringBuilt(pressed);
      // What was built there has gone, and now the ground under it can.
      if(this.due&&this.mayCome(pressed)){this.brings={pressed};await (this.pending??this.schedule(this.displayed.history));}
    }
    this.lookDue();
  }
  /** They pressed Show it: all of it, or why not yet. */
  async show():Promise<void>{
    await this.bring(true);
    if(!this.due||this.aside?.waits)return;
    this.kit.controls.say(this.due.steps&&this.landing&&alike(this.due.others,this.displayed.others??[])?"Something is being built for you here. This shows once that is done."
      :(this.groundIn(this.due)?NO_ROOM:"It would stand where you are.")+" Step aside and it shows.");
  }
  /** What they built, as far as it may stand now: each piece with all that was done to it, in turn. */
  private async bringBuilt(pressed:boolean){
    const due=this.due!,steps=due.steps!,was=this.recipe(),may=(s?:Studio)=>!!s&&this.fits(s,was,due.r)&&this.mayStand(s,pressed);
    const by=(go:(s:RecordStep)=>boolean)=>this.carries!.carry(was.studio,steps.filter(go)),name=(s:RecordStep)=>s[1]+" "+s[2];
    let go=new Set(steps.map(name)),to=due.r.studio;
    if(!may(to)){
      // What can change the ground stays behind, and of that, too, as much as may comes.
      let cuts=[...new Set(steps.filter(s=>GROUND.has(s[1])).map(name))];
      for(const n of cuts)go.delete(n);
      if(!may(to=by(s=>go.has(name(s))))){cuts=[...go,...cuts];go=new Set();to=was.studio;}
      for(const n of cuts.slice(0,8)){
        const more=by(s=>go.has(name(s))||name(s)===n);
        if(may(more)){go.add(n);to=more;}
      }
    }
    if(!go.size||!to)return;
    const stands=()=>{
      if(this.due!==due)return CHANGED;
      this.taken=()=>{
        this.taken=undefined;
        this.others++;
        const left=steps.filter(s=>!go.has(name(s))),came=steps.filter(s=>go.has(name(s))),r=this.displayed.recipe;
        for(const e of this.changes)if("after" in e&&!("elevation" in e||"resize" in e||"whole" in e||"mend" in e))e.theirs=[...e.theirs??[],...came];
        if(r.studio)this.carries!.again(to!,r.studio);
        if(left.length){this.due={...due,steps:left};return;}
        const {steps:_,...rest}=due;
        if(alike(this.displayed.others??[],due.others)){Object.assign(this.displayed,{root:due.root,text:due.text});this.due=undefined;}
        else this.due=rest;
      };
      return undefined;
    };
    this.bringing=true;
    try{
      const said=await this.takeLayout(to,stands,pressed);
      if(!said||!LATER.has(said))return;
      // Something solid would stand on them: light, weather, effects and paint go in without it.
      go=new Set([...go].filter(n=>!SOLID.has(n.slice(0,n.indexOf(" ")))));
      to=by(s=>go.has(name(s)));
      if(go.size&&may(to))await this.takeLayout(to!,stands,pressed);
    }finally{this.bringing=false;this.taken=undefined;}
  }
  /** One turn of it: all that may come now, in one swap. */
  private async comeIn(){
    const {pressed}=this.brings!,due=this.due,d=this.displayed;
    this.brings=undefined;
    if(!due)return;
    const unkept=this.unkept,next=this.mayCome(pressed),r=next&&grounded(d.recipe,woven(this.line(),next));
    if(!r)return;
    if(this.playing)this.playedOn??=this.root;
    this.othersWork=true;
    try{
      if(!await this.replace(r,d.history,[],"redo",false,()=>this.due===due,false,shared(d.recipe.edits,r.edits),undefined,next))return;
    }finally{this.othersWork=false;}
    this.others++;
    this.displayed.saved=d.saved;
    this.unkept=unkept;
    if(alike(next,due.others)&&!due.steps){Object.assign(this.displayed,{root:due.root,text:due.text});this.due=undefined;}
  }
  /** Others' strokes as they may stand on screen now. Nothing: no more than there are. */
  private mayCome(pressed:boolean):Stroke[]|undefined{
    const shown=this.displayed.others??[],to=this.due!.others,at=this.standing,line=this.line(),was=this.recipe();
    if(alike(shown,to))return;
    const may=(others:Stroke[])=>{const r=grounded(was,woven(line,others));return this.fits(r.studio,r,was)&&(!at||this.maySee(r,was,pressed));};
    if(may(to))return to;
    const here=new Set(shown),there=new Set(to),cut=shown.filter(s=>!there.has(s)),all=[...cut,...to.filter(s=>!here.has(s))].sort((a,b)=>a.id-b.id);
    const go=new Set(all.filter(s=>!atFeet(s,at!))),as=()=>[...shown.filter(s=>there.has(s)||!go.has(s)),...to.filter(s=>go.has(s))].sort((a,b)=>a.id-b.id);
    // One far off can still move the bed of a river that runs by their feet: then each is asked by itself, as those close by are.
    if(go.size&&!may(as()))go.clear();
    for(const s of all.slice(0,8))if(!go.has(s)){go.add(s);if(!may(as()))go.delete(s);}
    return go.size?as():undefined;
  }
  /**
   * While something waits near their feet: looked at again whenever they have come nearer to a part of it or away from one, or
   * left the headset. Somebody who stands still with a menu open gets it, too, in the dark.
   */
  private lookDue(){
    clearTimeout(this.lookingDue);
    if(!this.due)return;
    this.lookingDue=setTimeout(()=>{
      const due=this.due,at=this.standing;
      if(!due)return;
      if(!this.ready)return this.lookDue();
      if(this.groundWaits&&!due.told){due.told=true;this.kit.controls.say(this.groundWaits+". It shows once you stand somewhere else, or when you press Show it.");this.kit.controls.add();}
      const shown=new Set(this.displayed.others),to=new Set(due.others),wait=[...due.others.filter(s=>!shown.has(s)),...[...shown].filter(s=>!to.has(s))];
      // Two metres on, also where the same strokes are near: the ground of one isn't changed all over its box.
      const apart=due.steps?.5:2;
      const looked=[this.displayed.revision,!!at&&this.inXR,...at?[Math.round(at.x/apart),Math.round(at.z/apart),...wait.map(s=>+atFeet(s,at))]:[],due.steps?this.held().length:0,!!this.landing].join(" ");
      const now=performance.now(),still=due.still;
      if(!at||!still||Math.hypot(at.x-still.x,at.z-still.z)>0.05)due.still=at&&{x:at.x,z:at.z,at:now};
      const dark=!!at&&this.inXR&&!!still&&due.still===still&&now-still.at>2000&&!!this.kit.editingBlocked?.();
      if(!dark&&looked===due.looked)return this.lookDue();
      due.looked=looked;
      if(dark||due.steps||this.mayCome(false))void this.bring(dark);else this.lookDue();
    },250);
  }
  /** Something others did is part of the world and isn't on screen yet. */
  get holds(){return !!this.due;}
  /** Everything of the others' on screen, also where they stand. False: there is no room for them on it. */
  async allIn(){
    if(this.due)await this.bring(true);
    return !this.due;
  }
  /** What is put in place now is somebody else's: nobody is told off for where they stand. */
  private othersWork=false;
  private ahead?:{next:Studio;was:Recipe;r:Recipe;moves:boolean};
  /**
   * Whether this layout may take the place of the one that is there while they stand where they do: with room for them on its
   * ground, and in a headset without changing the ground under them or within reach of their feet, but for a press of theirs.
   */
  mayStand(next:Studio,pressed=false):boolean{
    const at=this.standing;
    if(!at)return true;
    const was=this.recipe();
    if(this.ahead?.next!==next||this.ahead.was!==was){
      const s=layout(next,this.blockout.halfExtent,this.blockout.maxHeightM>24),r:Recipe={...was,studio:s},format=formatNeeded(s,r.edits,r.terrain,r.boundsMm[3]);
      if(format)r.format=format;else delete r.format;
      const pads=(x:Recipe)=>JSON.stringify(foundations(x)),off=(x:Recipe)=>x.studio?.motion?.ground===false;
      this.ahead={next,was,r,moves:off(was)!==off(r)||changedChannels({...was,studio:adjustedStudio(was)},{...r,studio:adjustedStudio(r)}).length>0||pads(was)!==pads(r)};
    }
    const {r,moves}=this.ahead;
    return !moves||this.maySee(r,was,pressed);
  }
  /** Whether this ground may take the place of the one they see. */
  private maySee(r:Recipe,was:Recipe,pressed:boolean):boolean{
    const at=this.standing;
    if(!at)return true;
    if(!this.roomOn(r,was))return false;
    if(pressed||!this.inXR)return true;
    const top=(x:Recipe,dx:number,dz:number)=>this.footing(x,at.x+dx,at.z+dz,at.y+at.head,at.y+SLAB_STEP);
    return !REACH.some(([dx,dz])=>{const a=top(was,dx,dz),b=top(r,dx,dz);return (a===null)!==(b===null)||Math.abs(a!-b!)>0.005;});
  }
  /**
   * One step of Undo or Redo. What others did after it was made stays: it is told with their work in it first, each time from
   * the step as it was made. Its pieces have their names there, however often others change something in between.
   */
  private async stepWith(edit:{before?:Studio;after?:Studio;theirs?:RecordStep[]},to:"before"|"after",current?:()=>boolean){
    if(edit.theirs){
      const before=this.carries?.carry(edit.before,edit.theirs),after=this.carries?.carry(edit.after,edit.theirs);
      if(!before||!after){
        this.refuse("This step stays as it is, since somebody else changed the world after it.",{tool:"history"});
        return false;
      }
      return this.stepLayout(to==="before"?before:after,current);
    }
    return this.stepLayout(edit[to],current);
  }

  /** Undo and Redo of a layout: a little in each picture while a builder is there, else at once. */
  private async stepLayout(to: Studio|undefined,current?:()=>boolean){
    this.restoredLayout=to;
    this.accepting="own";
    try {
      if(this.landing&&!this.landing.plan&&(to||!this.far||this.landing.keeps)){
        const said=await this.landing.place(to??studio(),false,undefined,true,current&&(()=>current()?undefined:CHANGED));
        if(said!==false)return said===undefined||(this.refuse(said,{tool:"history"}),false);
      }
      return await this.setLayout(to,false,current);
    } finally { this.restoredLayout=this.accepting=undefined; }
  }
  /** Undo and Redo of what isn't a stroke. The drawing stays as it is until the other can be shown, with its far scenery. */
  private async stepDrawing(edit: DrawingEdit, redo: boolean) {
    const side = redo ? "after" : "before";
    const to = "whole" in edit ? edit[side].studio : edit[side];
    const source = this.far && to?.backdrop?.source;
    let current: (() => boolean) | undefined;
    if (source) {
      const from = this.recipe(), key = JSON.stringify(source);
      if (key !== JSON.stringify(from.studio?.backdrop?.source)) {
        const cursor = this.cursor, at = this.requested, landing = this.landing, keeps = landing?.keeps;
        current = () => this.recipe() === from && this.cursor === cursor && this.requested === at &&
          this.changes[redo ? cursor : cursor - 1] === edit && this.landing === landing &&
          landing?.keeps === keeps && !this.team?.active && this.skybox.prepared(key);
        try { await this.skybox.prepare(source); }
        catch (e) { this.refuse((e as Error).message, {tool:"history"}); return false; }
        if (!this.ready || !current()) return false;
      }
    }
    if (!("whole" in edit)) return this.stepWith(edit, side, current);
    if (!redo) edit.later = this.displayed.history.slice(edit.at);
    return this.exchangeBack(edit[side], redo ? edit.later ?? [] : [], edit.others?.[redo ? 1 : 0], current);
  }
  historyHint(redo=false):string {
    const verb=redo?"Redo":"Undo";
    if(!uxFixes.open)return verb;
    if(!redo && this.wrist?.groundUndo?.(false))return "Undo ground layer";
    if(this.covers?.selected)return redo?verb:"Undo grass stroke";
    if(this.bench?.active)return verb+(this.bench.importedHistory?" mesh edit":" model edit");
    if(this.pen.enabled)return verb+" comment stroke";
    if(this.team?.active)return redo?verb:this.team.waits?"Undo waiting change":this.team.canRestore?"Undo delete":"Undo your independent stroke";
    const edit=this.changes[this.cursor-(redo?0:1)];
    if(edit && this.requested===(redo && "whole" in edit?edit.from:edit.at)){
      return verb+" "+("local" in edit?"last change":"resize" in edit?"map resize":"whole" in edit?"landscape change":
        "elevation" in edit?"heightmap change":"mend" in edit?"water repair":layoutName(edit));
    }
    const stroke=this.displayed.history[this.requested-(redo?0:1)];
    return stroke ? verb+" "+(stroke.profile?.form ?? ({add:"raise",dig:"dig",smooth:"smooth",erode:"erosion"})[stroke.op])+" stroke" : verb;
  }
  private async historyStep(redo:boolean,say=(words:string)=>this.kit.controls.say(words)){
    if(!uxFixes.open)return redo?this.stepOn():this.stepBack();
    const label=this.historyHint(redo), cursor=this.cursor, requested=this.requested, n=this.refused.n;
    const draft=this.bench?.active?this.bench.draft:undefined, past=draft?.past.length, marks=this.pen.book?.draft;
    const mesh=this.bench?.active && this.bench.importedHistory;
    const accepted=()=>{
      if(n!==this.refused.n || this.team?.active)return;
      if(mesh && (!this.bench?.active || mesh!==this.bench.importedHistory))return;
      this.editFeedback?.clear();
      say((redo?"Redone:":"Undone:")+label.slice(4));
      this.kit.controls.add();
    };
    if(redo)await this.stepOn(accepted);else await this.stepBack(false,accepted);
    // Mesh and grass own their acceptance, which can arrive after dispatch.
    if(!mesh && (cursor!==this.cursor || requested!==this.requested || draft?.past.length!==past || marks!==this.pen.book?.draft))accepted();
  }
  /** In its turn, and only in the drawing it was pressed in. */
  private inTurn(step:()=>Promise<void>){
    const session=this.gameSession;
    return this.landing ? this.landing.giveWay(async()=>{if(session===this.gameSession)await step();}) : step();
  }
  /** `say`: who hears what it took back, in place of the page. */
  async undo(say?:(words:string)=>void): Promise<void> {
    // A layer preview has its own Undo. Never let that press reach the saved world.
    if (this.wrist?.groundUndo?.(false)) {
      if (this.wrist.groundUndo(true)) (say ?? (words=>this.kit.controls.say(words)))("Undone: ground layer");
      return;
    }
    return this.inTurn(()=>this.historyStep(false,say));
  }
  async redo(): Promise<void> { return this.inTurn(()=>this.historyStep(true)); }
  /** The last step of what was built, also where Undo is for the pen just now. */
  async undoBuilt(): Promise<void> { return this.inTurn(()=>this.stepBack(true)); }
  private async stepBack(built=false,accepted?:()=>void): Promise<void> {
    this.particles?.editor.cancel();
    if (this.landforms?.live || this.landforms?.rocks.drawing) return this.cancel();
    // The last corner of an outline that is still open.
    if(!built && this.blockout.penFace.back()){this.kit.controls.add();return;}
    if(!built && this.covers?.selected){this.covers.undo(accepted);this.kit.controls.add();return;}
    this.ending = null;
    if (this.bench?.active && this.bench.importedHistory) return this.bench.importedHistory.stepHistory(false,accepted);
    if(this.stream && (!this.stream.editing || this.hydrating || this.requested<=this.strokes-this.stream.overlay.length))return;
    if (this.bench?.active) { this.bench.draft.history(false); this.bench.update(); return; }
    if(this.pen.enabled && !built) return this.pen.undo();
    if (this.team?.active) {
      if (this.kept.length) { this.kept.pop(); return; }
      if (this.team.takeBack()) return;
      if (!this.team.removable) return this.refuse("Co-op undo needs an independent stroke of yours.",{tool:"history",operation:"undo"});
      this.team.propose({ remove: this.team.removable });
      return;
    }
    const edit = this.changes[this.cursor - 1];
    if (edit && this.requested === edit.at) {
      if (this.letting) await this.pending;
      if("local" in edit){if(this.ready){this.cursor--;edit.local(false);this.note();}return;}
      if (this.ready && (await ("mend" in edit ? this.mendWater(edit.before) : "elevation" in edit ? this.applyElevation(this.recipe(),edit.before,true) : "resize" in edit ? this.resizeMap(edit.before, true) : this.stepDrawing(edit,false)))) {
        this.cursor--;
        if("visit" in edit)edit.visit?.(false);
      }
      return;
    }
    if (this.building !== null) return;
    if (this.switching || !this.built || this.stroke || !this.requested) return;
    // Drawn, and not there yet: the last one of those goes first, or its group, and the others go on.
    const history = this.pending ? this.drainHistory : this.displayed.history;
    this.requested-=this.landforms?.stride(history,this.requested)??1;
    if (this.aside?.waits) this.clearPreviews();
    await this.schedule(this.displayed.history);
  }

  private async stepOn(accepted?:()=>void): Promise<void> {
    this.particles?.editor.cancel();
    if(this.covers?.selected)return;
    this.ending = null;
    if (this.bench?.active && this.bench.importedHistory) return this.bench.importedHistory.stepHistory(true,accepted);
    if(this.stream && (!this.stream.editing || this.hydrating))return;
    if (this.bench?.active) { this.bench.draft.history(true); this.bench.update(); return; }
    if(this.pen.enabled) return this.pen.undo(true);
    if (this.team?.active) return this.refuse("Redo is unavailable during co-op.",{tool:"history",operation:"redo",reason:"unsupported"});
    const edit = this.changes[this.cursor];
    if (edit && this.requested === ("whole" in edit ? edit.from : edit.at)) {
      if (this.letting) await this.pending;
      if("local" in edit){if(this.ready){this.cursor++;edit.local(true);this.note();}return;}
      if (this.ready && (await ("mend" in edit ? this.mendWater(edit.after) : "elevation" in edit ? this.applyElevation(this.recipe(),edit.after,true) : "resize" in edit ? this.resizeMap(edit.after, true) : this.stepDrawing(edit,true)))) {
        this.cursor++;
        if("visit" in edit)edit.visit?.(true);
      }
      return;
    }
    if (this.building !== null) return;
    if (this.switching || !this.built || this.stroke || this.requested >= this.historyLength) return;
    this.requested+=this.landforms?.stride(this.pending ? this.drainHistory : this.displayed.history,this.requested,true)??1;
    await this.schedule(this.displayed.history);
  }

  /**
   * Only one replacement in flight. Coalesce rapid history presses into the next target. A stroke released
   * while one runs replaces the target history, and the running drain commits it next.
   */
  private schedule(history: Stroke[], commit = false): Promise<void> {
    if (this.pending) {
      if (commit) {
        this.drainHistory = history;
        this.commitQueued = true;
        this.historyLength = history.length;
      }
      return this.pending;
    }
    this.historyLength = history.length;
    this.drainHistory = history;
    this.commitQueued = commit;
    this.pending = this.drainAll();
    this.note();
    return this.pending;
  }
  /** The device is written to, as nothing waits any more. */
  private letting?: Promise<void>;
  /** Until nothing is left: also what is drawn or undone while the device writes that nothing waits any more. */
  private async drainAll(): Promise<void> {
    const rest = () => {
      this.commitQueued = false;
      this.baseCache = undefined;
      this.drainHistory = this.displayed.history;
      this.historyLength = this.drainHistory.length;
      this.requested = this.strokes;
    };
    try {
      do {
        try { await this.drain(); }
        finally { rest(); await (this.letting = this.noneWaits()); this.letting = undefined; }
      } while (this.commitQueued || this.requested !== this.strokes || this.brings);
    } finally {
      rest();
      this.pending = null;
      this.note();
    }
  }

  /** Nobody waits for the end of this change: no further stroke, Undo or Redo stands behind it. */
  private get mayWait() { return !!this.renderer && !this.stream && !this.commitQueued && this.requested === this.strokes; }
  /** Lets one picture be drawn, so that a finished stroke doesn't hold it up with all it changes at once. */
  private async betweenPictures(slicing=false): Promise<void> {
    if (!slicing && !this.mayWait) return;
    await new Promise<void>((go) => {
      // No picture comes while the page is out of sight.
      const late = setTimeout(go, 100);
      this.breathing.push(() => { clearTimeout(late); setTimeout(go); });
    });
  }
  private async drain(): Promise<void> {
    for (;;) {
      if (this.requested === this.strokes && !(this.commitQueued && this.drainHistory[this.requested-1] !== this.line().at(-1))) {
        // Their own first. Then what others did.
        if (!this.brings) break;
        await this.comeIn();
        continue;
      }
      // Read the target afresh each pass: a stroke released meanwhile extends it.
      const history = this.drainHistory, cursor = this.requested, commit = this.commitQueued;
      this.commitQueued = false;
      const r = { ...this.recipe(), edits: woven(history.slice(0, cursor), this.displayed.others) };
      const kind = commit ? "commit" : cursor < this.strokes ? "undo" : "redo";
      // A stroke can branch from a queued undo before that undo displays.
      // Count alone cannot distinguish two different tips of equal length.
      const from = shared(this.recipe().edits, r.edits);
      if (!(await this.replace(r, history, [], kind, true, () => true, false, from))) {
        if (!this.heldBack) return;
        // They stood in its way, or pressed something meanwhile: what is wanted now is read anew.
        this.heldBack = false;
        this.commitQueued ||= commit;
        continue;
      }
      // A committed swap clears every preview. Show the stroke still being
      // drawn again, now on the ground that just landed.
      const st = this.stroke;
      if (!st) continue;
      if (this.previews.size && !this.lost) this.liftPreviewed();
      else this.preview({ ...st.s, pointsMm: st.s.pointsMm.slice() });
    }
    // Let go before they were ever there: Redo has them.
    const { history } = this.displayed;
    if (this.drainHistory !== history && this.line().every((s, i) => s === this.drainHistory[i])) {
      this.displayed = { ...this.displayed, history: this.drainHistory };
      // A queued stroke undone back to this prefix needs no replacement.
      // Retire its preview here unless another line is already in the hand.
      if (this.commitQueued && this.requested < this.drainHistory.length) {
        this.changes.splice(this.cursor);
        if (!this.stroke) {
          this.clearPreviews();
          this.fresh?.clear();
        }
      }
    }
  }

  get canUndo(): boolean {
    if (this.wrist?.groundUndo?.(false)) return true;
    if (this.bench?.active && this.bench.importedHistory) return this.bench.importedHistory.canUndo;
    if(this.covers?.selected)return this.covers.canUndo;
    // What waits until they step aside can be let go, also where nothing else was built yet.
    const waits=!!this.aside?.waits&&this.requested>this.strokes;
    if(this.stream)return this.stream.editing&&(waits||!!this.stream.overlay.length);
    if (this.bench?.active) return !!this.bench.draft.past.length;
    if(this.pen.enabled) return !!this.pen.book?.draft;
    if (this.team?.active) return this.team.waits || this.team.canRestore || !!this.team.removable;
    return waits || this.cursor > 0 || this.strokes > 0;
  }
  get canRedo(): boolean {
    if (this.bench?.active && this.bench.importedHistory) return this.bench.importedHistory.canRedo;
    if(this.covers?.selected)return false;
    if (this.bench?.active) return !!this.bench.draft.future.length;
    if(this.pen.enabled) return !!this.pen.book?.canRedo;
    if (this.team?.active) return false;
    if (this.aside?.waits) return this.requested < this.historyLength;
    return this.cursor < this.changes.length || this.strokes < this.displayed.history.length;
  }
  get strokes(): number {
    return this.recipe().edits.length - (this.displayed.others?.length ?? 0);
  }

  /** Ground, plants and water of a world being opened, sent to the graphics chip a little in each picture. Nothing is shown yet. */
  private async stageOpening(r: Recipe, answers: MeshAnswer[], cover: WorkerCover, valid: () => boolean): Promise<Opened | undefined> {
    const maps = new RegionMaps(cover);
    let meshes: (THREE.Mesh | null)[] | undefined, done = false;
    // No picture was drawn yet: there is nothing to keep smooth, and nothing to send it with.
    const preparing = this.renderer ? this.preparing = new RegionStage(this.kit.scene, this.renderer, !this.built) : undefined;
    try {
      if (preparing) {
        meshes = await preparing.prepare(answers, (a) => this.makeMesh(a), valid, maps);
        if (!meshes) return;
        for (const picture of this.blockout.planting.leaves.waiting) {
          this.renderer!.initTexture(picture);
          await preparing.flush();
          if (!valid()) return;
        }
        await preparing.assemble(unpackPlants(cover), valid);
        if (valid()) maps.vegetation = await preparing.assemble(this.blockout.stagePlants(cover, r.studio ?? studio()), valid);
        if (!valid()) return;
      } else {
        meshes = answers.map((a) => this.makeMesh(a));
        for (const _ of unpackPlants(cover));
      }
      done = true;
      return { meshes, maps, cover };
    } finally {
      if (this.preparing === preparing) this.preparing = undefined;
      if (!done) {
        for (const m of meshes ?? []) m?.geometry.dispose();
        maps.dispose();
      }
    }
  }
  private async replace(r: Recipe, history: Stroke[], keys: string[], kind: Change, save = true, valid = () => true, resizing = false, strokeFrom?: number,crossing?:Crossing,
    others: Stroke[] | null = kind === "load" && !resizing ? null : this.displayed.others ?? null): Promise<boolean> {
    const start = performance.now();
    if (kind !== "commit") this.ending = null;
    let preparedAt = start, meshedAt = start, kept = 0, made: MeshAnswer[] = [], opened: Opened | undefined;
    const previous=this.recipe(),there=this.displayed.others,ending=this.ending;
    const wide=r.boundsMm[3]>=160000;
    const remapping=kind==="load" && resizing && r.boundsMm[3]===previous.boundsMm[3];
    const startAt=kind==="load"&&this.stream?entrance(r.studio?.entities):undefined;
    // Commit surface edits against the displayed patch grid. Moving a
    // miniature brush should not put a whole new LOD ring on the save path.
    // updateAdaptive follows the cursor independently once the edit lands.
    const retainGrid=strokeFrom!==undefined && wide && this.view.active && !this.stream && this.tiles && this.focus &&
      previous.edits.slice(strokeFrom).every(s=>s.profile) && r.edits.slice(strokeFrom).every(s=>s.profile);
    const focus=crossing?crossing.focus:retainGrid?this.focus!:startAt?nextFocus(startAt.x/1000,startAt.z/1000):kind==="load" && !remapping ? nextFocus(this.arriving?.x??(this.published?this.kit.head.x:0),this.arriving?.z??(this.published?this.kit.head.z:0))
      : this.detailFocus(this.localEye,this.focus);
    let prepared: PreparedStroke | undefined, frame = this.displayed.frame;
    // Before any work, and before the grid is read that this work belongs to.
    if (kind !== "load" && !this.roomOn(r, previous)) {
      if (this.othersWork) return false;
      if (strokeFrom === undefined) {
        this.refuse(NO_ROOM + " Step aside and try again.");
        return false;
      }
      await this.stepsAside(r, previous, kind);
      return false;
    }
    if (strokeFrom !== undefined) {
      try {
        // Only local history traversal has the identical, already checked
        // studio and bounds. Layout, co-op and region changes rebuild the frame.
        const boundsMm=landscapeBounds(r.boundsMm,r.edits,!!r.terrain.map);
        const format=formatNeeded(r.studio,r.edits,r.terrain,boundsMm[3]);
        if(boundsMm[1]!==previous.boundsMm[1] || format!==(previous.format??0)){
          // The first landscape stroke (and its Undo) changes the canonical prefix, and the first one of a newer
          // kind the feature level after the edit array.
          r={...r,boundsMm};
          if(!this.fits(r.studio,r,previous))throw Error(HIGH_UP);
          if(format)r.format=format;
          else delete r.format;
          frame=strokeFrame(r).frame;
        }
        frame ??= strokeFrame(previous).frame;
        prepared = await this.jobs.prepare(r, {
          frame, from: strokeFrom, removed: previous.edits.slice(strokeFrom),
          focus: wide ? focus : undefined, prior: this.tiles && new Set(this.tiles.keys()),
        });
        keys = prepared.keys;
        preparedAt = performance.now();
      } catch (err) {
        this.clearPreviews();
        this.refuse("Ground unchanged. " + (err as Error).message, {
          operation: kind==="undo" || kind==="redo" ? kind : "edit", tool: kind==="commit" ? "terrain" : "history",
        });
        return false;
      }
    }
    // Inspector-only changes and characters still hash, save and undo, but leave terrain,
    // sky, lights, planting and existing Director state intact.
    const sceneKey = (s:Studio) => JSON.stringify({...s, game:undefined, dive:undefined, ranger:undefined,rules:undefined,models:undefined,cast:undefined,scenes:undefined,people:undefined});
    const interfaceOnly = kind==="layout" && !keys.length && !!r.studio && !!previous.studio &&
      (r.studio.models!==previous.studio.models || r.studio.game!==undefined || previous.studio.game!==undefined || r.studio.dive!==previous.studio.dive || r.studio.ranger!==previous.studio.ranger || r.studio.rules!==previous.studio.rules || r.studio.cast!==previous.studio.cast || r.studio.scenes!==previous.studio.scenes || r.studio.people!==previous.studio.people) &&
      sceneKey(previous.studio)===sceneKey(r.studio);
    // A raised source can change the reach downstream of the brush. Invalidate
    // the previous and new bed together, including on undo and peer edits.
    const land = adjustedStudio(r);
    const cuts = prepared || interfaceOnly || kind === "load" ? [] :
      changedChannels({...previous, studio:adjustedStudio(previous)}, {...r, studio:land});
    const pads = prepared||kind==="load"||interfaceOnly?[]:[foundations(previous),foundations(r)];
    const changed = pads.flatMap((list,i)=>list.filter((pad,j)=>
      JSON.stringify(pad)!==JSON.stringify(pads[1-i][j])));
    const ground = r.studio?.motion?.ground !== false;
    const groundChanged = ground !== (previous.studio?.motion?.ground !== false);
    const recut = prepared?.recut ?? (groundChanged || cuts.length > 0 || changed.length > 0);
    if (!prepared && recut) keys = [...new Set([...keys, ...bedChunks(r, cuts).map(keyOf), ...foundationChunks(r,changed).map(keyOf)])];
    if(kind==="layout"&&!interfaceOnly){
      const painted=changedSurfaces(previous,r);
      if(painted.size)keys=[...new Set([...keys,...[...painted].filter(k=>this.tiles||this.meshes.has(k))])];
    }
    if (!ground) keys = [];
    else if (groundChanged && !wide) keys = candidateChunks(r).map(keyOf);
    const plan=crossing?crossing.plan:ground&&wide&&!interfaceOnly ? prepared?.plan ?? streamedPlan(r,focus,this.tiles,keys,kind==="load"||groundChanged) : undefined;
    const repaint=!wide&&kind==="layout"&&!recut&&keys.length?(key:string)=>{
      const g=this.meshes.get(key)!.geometry;
      return {positions:g.getAttribute("position").array as Float32Array,normals:g.getAttribute("normal").array as Float32Array};
    }:undefined;
    // Plants and water after the ground, each with a picture of its own (betweenPictures).
    const inTurn=!!prepared && wide && ground;
    // Nobody waits for others' ground: each part of it has a picture of its own.
    const theirs=this.othersWork,breathe=inTurn && theirs ? ()=>this.betweenPictures() : undefined;
    let whole: { r: Recipe; root: string; text: string } | undefined;
    let root: string, text: string, shore: ShoreGround | undefined, heights: Map<number, number> | undefined, touched: ReturnType<Blockout["touchedBy"]>, still: Set<number> | undefined;
    try {
      if (prepared) text = prepared.text;
      else ({ text, frame } = crossing?.encoded??strokeFrame(r));
      if (!prepared && !crossing && new TextEncoder().encode(text).length > MAX_BYTES - 4096) throw Error(TOO_FULL);
      // What the hand has drawn is the finished ground, wherever nothing that came later reaches it.
      if(kind==="commit" && prepared && plan && !this.stream && r.boundsMm[4]===previous.boundsMm[4]){
        const hills=new Set(prepared.hills);
        for(const key of [...hills,...prepared.blocks]){
          const drawn=this.previews.get(key),of=this.made.get(key);
          if(drawn && of && stillRight(of,plan.tiles.get(key)!,r,!hills.has(key)))this.finished.set(key,drawn);
        }
      }
      kept=this.finished.size;
      if(kept)this.stats.kept+=kept;
      const making=plan && kept ? plan.keys.filter(key=>!this.finished.has(key)) : plan?.keys;
      const volumeCommit = kind === "commit" && strokeFrom !== undefined && r.edits.slice(strokeFrom).some(s => !s.profile);
      const mesh = () => {
        const run=(pieces:string[])=>this.jobs.run(r,pieces,false,undefined,repaint,false,plan?.tiles,volumeCommit);
        const first=prepared?.first;
        if(!ending || !retainGrid || !first?.length || !making || making.length<=first.length)return run(making??keys);
        // Both batches start now. Their exact answers are meshed once and committed together.
        const near=new Set(first);
        const early=run(first).then(answers=>{
          if(!this.stroke && this.ending===ending && this.mayShow(ending) && this.recipe()===previous &&
              this.displayed.others===there && !this.commitQueued && this.requested===r.edits.length-(there?.length??0)){
            this.ending=null; // an older brush preview may still be on its way
            this.draw(answers,true,true);
            this.liftOn(first,this.atRest);
            this.strokeClock.channel(r.edits.at(-1)!.id,answers.length);
          }
          return answers;
        });
        return Promise.all([early,run(making.filter(k=>!near.has(k)))]).then(([a,b])=>a.concat(b));
      };
      let batch = crossing ? Promise.resolve(crossing.answers) : interfaceOnly || !ground ? Promise.resolve([]) : mesh();
      if (!this.built && kind === "load") {
        batch = batch.catch(error => {
          if (!this.jobs.retryStartup()) throw error;
          return mesh();
        });
      }
      // The shore reads the same exact ground, off the page. It waits for the ground's own answers, never the other way round.
      const moved=!interfaceOnly && ground && wide && !crossing ? kind==="load"||groundChanged ? undefined : chunkColumns(kind!=="layout"||recut?keys:[],r.boundsMm[3]) : null;
      // Of a stroke's chunks only the columns it reaches: the others keep the ground they have.
      still=moved && prepared && !recut && this.blockout.planted ? stillColumns(this.blockout.planted,r,moved) : undefined;
      const reading=moved===null ? crossing?.shore : this.jobs.shore(r,this.shoreWanted(land,r.boundsMm[3],moved,still),!!still?.size).catch(()=>undefined);
      // The plants near a stroke stand on that ground too: some thousand heights, each through all older strokes.
      // So do the signs held above it and the figure at the map's edge, wherever the stroke was.
      // Where no stroke came or went, the plants keep the heights they have. A river cut anew moves ground further away.
      touched=prepared && !recut ? this.blockout.touchedBy(r) : undefined;
      const places=prepared && wide && ground && !crossing ? [...this.blockout.plantPlaces(keys,r.grid.chunkCells*r.grid.cellMm,touched),...this.standingPlaces(r)] : [];
      const standing=places.length ? this.jobs.heights(r,places).catch(()=>undefined) : undefined;
      // A world opened in pieces, or by a visitor: its plants, roads and water are worked out off the page as well. An editor's
      // own map keeps what the page learns while planting, for quick strokes.
      const covering=kind==="load" && !resizing && !crossing && wide && ground && (this.stream?.spatial || this.published)
        ? regionCover(r,true,reading && Promise.resolve(reading)).catch(()=>undefined) : undefined;
      const painting=kind==="load" ? this.blockout.planting.leaves.prepare(picturesFor(r.studio)) : undefined;
      // The feet, the plants and the water ask for the rivers' beds in the very picture the ground comes in.
      const cutting=prepared && inTurn && !this.stream && newBeds(previous,r,recut) ? bedsAhead(r) : undefined;
      const [answers, hash, read, cover, stood, , beds] = await Promise.all([batch, crossing?.hash ?? prepared?.hash ?? sha256Hex(text), reading, covering, standing, painting, cutting]);
      if (beds) this.readerBeds = beds;
      shore = read;
      heights = stood;
      if (stood) this.tops.set(r, stood);
      meshedAt = performance.now();
      made = answers;
      const stream=crossing?crossing.stream:this.stream;
      root = stream?.index.info.root ?? hash;
      // What is written down has all that counts in it, also what waits near their feet.
      if (this.due && save && kind !== "load") {
        const all = this.wholeOf(r, history.slice(0, r.edits.length - (others?.length ?? 0)), this.builds?.by);
        whole = { ...all, root: await sha256Hex(all.text) };
      }
      if(stream?.editing){
        const overlay=r.edits.filter(e=>e.id>=stream.nextId);
        stream.checkOverlay(overlay);
        if(overlay.length)root=await sha256Hex(canonical([root,overlay]));
      }
      if (kind !== "load" || this.exchanging) await this.darkens(r);
      // Where they stand now, after all that waiting. From here on it is one picture.
      if (kind !== "load" && !this.roomOn(r, previous)) {
        this.dropFinished();
        if (this.othersWork) return false;
        if (strokeFrom !== undefined) this.heldBack = true;
        else this.refuse(NO_ROOM + " Step aside and try again.");
        return false;
      }
      // Others' strokes came in since this was worked out: it has none of them, and would take them away for everybody.
      if (kind !== "load" && this.displayed.others !== there) {
        this.dropFinished();
        if (strokeFrom !== undefined) this.heldBack = true;
        else this.refuse(CHANGED + " Try again.");
        return false;
      }
      // Asked last: nothing is waited for between this and the change on screen, so whoever says yes here may count on it standing.
      if (!valid()) { this.dropFinished(); return false; }
      if (cover) {
        opened = await this.stageOpening(r, answers, cover, valid);
        if (!opened) return false;
      }
      if(repaint){
        for(const {key,weights} of answers){
          const g=this.meshes.get(key)!.geometry;
          const attr=g.getAttribute("landWeights") as THREE.InterleavedBufferAttribute;
          const buffer=attr.data;
          // Preserve the two curvature bytes baked when geometry was built.
          for(let i=0;i<weights!.length;i+=8)for(let j=i;j<i+6;j++)buffer.array[j]=weights![j]!;
          buffer.needsUpdate=true;
          // A new 3D paint stamp may touch a vertex absent from the reduced
          // mesh. Keep that chunk exact until the next geometry rebuild.
          g.setDrawRange(0,g.userData.fullCount ?? g.index!.count);
          g.userData.exactPaint=true;
          this.terrainBatches.dirty=true;
          this.terrainSample.invalidate();
        }
      }else if(!interfaceOnly){
        if(crossing)for(const m of crossing.meshes)if(m)m.castShadow=true;
        this.draw(answers,false,!!crossing,crossing?.meshes ?? opened?.meshes,undefined,kind==="commit"?{edits:r.edits,tiles:plan?.tiles,plants:inTurn}:undefined);
        if(opened)opened.meshes=[];
        if(crossing){
          this.stream?.cancel();
          this.stream=crossing.stream;
          crossing.consumed=true;
          crossing.edge.removeFromParent();
          this.blockout.atmosphere.invalidate();
        }
        if (groundChanged || kind === "load") this.terrainSample.invalidate();
        const keep = resizing && !plan ? new Set(keys) : undefined;
        const obsolete = !ground ? [...this.meshes.keys()] : kind==="load"
          ? [...this.meshes.keys()].filter(k => plan ? !plan.tiles.has(k) : keep ? !keep.has(k) : k.includes("/"))
          : plan?.removed ?? [];
        for(const k of obsolete){
          const mesh=this.meshes.get(k);
          mesh?.removeFromParent();
          if(crossing&&mesh)this.retired.push(mesh.geometry);
          else mesh?.geometry.dispose();
          this.meshes.delete(k);
        }
        this.tiles=plan?.tiles;
        this.focus=wide?focus:undefined;
        this.stats.chunks=this.meshes.size;
        // Only sample installed bounds on commits, never on head movement.
        this.view.relief=0;
        if(r.boundsMm[4]>24000)for(const mesh of this.meshes.values()){
          const top=mesh.geometry.boundingBox?.max.y;
          if(top!==undefined)this.view.relief=Math.max(this.view.relief,top-4);
        }
        if(kind==="load"){
          this.detailError=false;
          this.retryAt=0;
          this.swaps=0;
          this.waitingFocus=undefined;
          this.viewOnMap=false;
          this.inputBox.min.fromArray(r.boundsMm).multiplyScalar(.001);
          this.inputBox.max.fromArray(r.boundsMm,3).multiplyScalar(.001);
          this.blockout.halfExtent=r.boundsMm[3];
          this.view.side=r.boundsMm[3]/500;
          if(!remapping&&this.view.active&&this.camera)this.view.fit(this.camera,this.inXR,this.kit.head);
        }
      }
    } catch (err) {
      for(const m of opened?.meshes??[])m?.geometry.dispose();
      opened?.maps.dispose();
      this.dropFinished();
      this.clearPreviews();
      this.refuse("Ground unchanged. " + String(err),{
        operation:kind==="layout"||kind==="commit"?"edit":kind,
        tool:kind==="undo"||kind==="redo"?"history":"terrain",disposition:"failure"
      });
      return false;
    }
    // The game that is running goes on, and what stands there comes along: also where a river's bed or a building cut the ground.
    if((prepared||recut) && kind!=="load" && keys.length && this.playing && this.playedOn!==undefined){
      const half=r.boundsMm[3],n=2*half/COLUMN;
      this.mechanics.ground([...chunkColumns(keys,half)].map(c=>{const x=c%n*COLUMN-half,z=Math.floor(c/n)*COLUMN-half;return [x,z,x+COLUMN,z+COLUMN];}));
    }
    this.vanSurface(r);
    this.blockout.maxHeightM=r.boundsMm[4]/1000;
    const again=kind!=="load"&&(this.accepting||this.othersWork||this.commanded||this.takesBack)?this.holdChoice(this.accepting==="own"):kind==="load"?this.holdOpen():undefined;
    if(interfaceOnly)this.blockout.state=r.studio!;
    else if (kind === "load" || kind === "layout") {
      if (kind === "load") {
        if (!resizing) this.blockout.atmosphere.resetSkyPreview();
        if (!resizing) { this.landforms?.rocks.reset(); this.worlds++; this.changes.length = 0; this.cursor = 0; this.openedWith = r.edits.length; this.lookedAt = undefined; }
        this.blockout.pick = null;
        this.blockout.pickedRock=undefined;
        this.blockout.chosenWater=undefined;
        this.blockout.oneWater=false;
      }
      this.blockout.apply(r.studio ?? studio());
      if (kind === "load") this.blockout.wind.reset(r.seed);
      this.skybox.apply(r,this.blockout.skyState.atmosphere?this.blockout.water.sky:undefined);
      this.terrainBatches.dirty=true;
      for (const worn of [false, true]) this.blockout.atmosphere.cloudGround(this.blockout.terrainMaterial(worn));
      for (const mesh of this.meshes.values()) mesh.material = this.blockout.terrainMaterial(mesh.userData.worn);
    } else if (kind === "commit") this.changes.splice(this.cursor);
    again?.();
    if(!interfaceOnly || previous.studio?.models!==r.studio?.models)this.objects.apply(r.studio?.models,(x,z,from)=>
      this.groundBelow(r,x,z,from)??this.groundBelow(r,x,z,r.boundsMm[4]/1000,from),r.studio?.effects);
    const ms = performance.now() - start;
    this.generationMs=Math.round(ms);
    if (kind === "load") {
      this.kit.plantBody?.();
      this.settle = null;
      this.walkingTarget = null;
      this.lastFoot = null;
      this.resetMotion();
      this.stats.loadMs = Math.round(ms);
      const h = this.lastHead;
      if(crossing){
        this.kit.shiftDistrict!(crossing.dx,crossing.dz);
        if(h){h.x+=crossing.dx;h.z+=crossing.dz;}
        this.districtExit=undefined;
      }
      const arrival=entrance(r.studio?.entities);
      const x=h?.x??this.kit.head?.x??0,z=h?.z??this.kit.head?.z??0;
      const stay=resizing&&h&&(this.exchanging||r.studio?.blocks.some(b=>b.floors));
      const from=stay?this.groundOffset+SLAB_STEP:arrival.floor!==undefined && Math.hypot(x-arrival.x/1000,z-arrival.z/1000)<3
        ? arrival.floor/1000+.4 : r.boundsMm[4]/1000;
      // Another drawing under somebody on foot moves them like any edit does (`settleOnto`): in a cave they stay in it.
      if(!(stay && this.exchanging && !this.view.active)) this.groundOffset = this.footing(r,x,z,from) ??
        (stay ? this.footing(r,x,z,r.boundsMm[4]/1000) : null) ??
        (!ground && r.studio?.motion?.gravity === 0 ? (arrival.floor ?? 0)/1000 : 0);
      if (!this.view.active) this.group.position.y = -this.groundOffset;
      this.built = true;
      this.historyLength = history.length;
    } else if (kind === "commit") {
      this.stats.strokeMs.push(ms);
      if(this.landforms)for(const s of r.edits.slice(strokeFrom))this.landforms.draw.hide(s.id);
      this.strokeClock.land(r.edits.at(-1)?.id ?? 0, { started: start, prepared: preparedAt, meshed: meshedAt, kept }, performance.now(), made);
      this.landedAt=performance.now();
      // The finished ground of a line: lit once more, unless they are drawing the next one already.
      const last=r.edits.at(-1);
      if(last && !this.stroke){this.lightLine(last);this.fresh?.release(performance.now());}
      prepared?.stamps?.push(performance.timeOrigin + performance.now());
    }
    let saved = false;
    // The new ground is in the scene. The device writes it down now, and pictures are drawn meanwhile: the feet go by it already.
    if(kind!=="load"||this.exchanging){this.standsOn=r;this.settleOnto(r);}
    // Nobody drew this here, so no preview has lifted its plants yet.
    if(theirs&&inTurn)this.liftOn(made.map(a=>a.key));
    if(kind!=="load")this.unkept=true;
    else if(!resizing){this.unwritten=false;this.keptAt=undefined;}
    if(kind!=="load")this.begun??=Date.now();
    else if(!resizing)this.begun=begunBefore(device,this.prefix,root,r);
    if(save && this.stream?.editing && kind!=="load"){
      const stream=this.stream;
      stream.overlay=r.edits.filter(e=>e.id>=stream.nextId);
      try{
        await this.keepIn(stream,this.prefix);
        saved=true;
      }catch{
        this.unwritten=true;
        this.notWritten();
      }
    }
    if (save && !this.stream) {
      try {
        const all=this.taken?this.due!:whole??{r,root,text};
        this.pen.becomes(all.root,()=>all.r);
        // One that is opened again keeps the world it came from. What My Worlds names is still the one before.
        const opens=kind==="load"&&!resizing,beside=opens?undefined:this.tell(all.r,this.builds?.by);
        const written=writeDrawing(device,this.prefix,all.root,all.text,this.begun,opens?drawnFrom(device.getItem(this.prefix+"begun"),root):this.goesOnFrom?.(),beside?.entries);
        if(beside)this.passed.set(previous,written.then(()=>true,()=>false));
        await written;
        beside?.kept();
        saved = true;
      } catch {
        this.unwritten = true;
        this.notWritten();
      }
    }
    if (saved) { this.unwritten = false; this.keptAt = Date.now(); }
    this.performanceSample=undefined;
    this.mapNamed?.();
    if(kind==="load" && !resizing){
      this.editorSample=undefined;
      this.issues.stopSharing?.();
    }
    this.inputBox.min.y=r.boundsMm[1]/1000;
    this.inputBox.max.y=r.boundsMm[4]/1000;
    const from=this.root;
    this.displayed = { recipe: r, frame, work: prepared?.work, history, ...(others?.length ? { others } : {}), root, revision: this.displayed.revision + 1, saved, text };
    if (kind === "load" && !resizing) this.due = this.landed = undefined;
    else if (whole && this.due) this.due = { ...this.due, ...whole, counts: undefined };
    this.taken?.();
    if(kind!=="load"||resizing)this.team?.goesOn(from,this.root!);
    this.standsOn=undefined;
    if(kind==="load")this.playedOn=undefined;
    // An opened world is where it came from. One that was changed on the way in is only here.
    this.unkept = !saved && (kind!=="load" || (save && !this.stream && (r.edits.length>0 || !!r.studio)));
    const edit=kind==="layout"?this.builds:undefined;
    this.localPlan?.shown(r,kind==="load" && !resizing,edit?.by,edit?.touched,kind==="layout"?this.layoutInput:undefined);
    this.seen?.(r.studio, kind==="load" && !resizing,this.restoredLayout);
    if(this.elevation.open)this.elevation.reset();
    if(interfaceOnly){
      if(previous.studio?.models!==r.studio?.models){
        this.objects.bindBodies(this.fx.list,this.fx.fixtures);
        this.fx.rebuildStrokes();
      }
      if(this.showSigns)this.updateSign();
      else this.note();
      return true;
    }
    // The new ground is seen first, with the plants where the hand put them. An Undo showed none of it beforehand, so there they come along.
    if(inTurn && (kind==="commit"||theirs))await this.betweenPictures();
    prepared?.stamps?.push(performance.timeOrigin + performance.now());
    this.volumes.apply(r.studio?.zones);
    if(kind==="load")this.blockout.zoneSelection="";
    this.volumes.select(this.blockout.tool==="zone"?this.blockout.zoneSelection:"");
    this.displays.apply(r.studio?.signs,kind==="load");
    this.displays.play(this.playing);
    this.volumes.play(this.playing);
    await breathe?.();
    this.blockout.resolvedLand(land,recut);
    // Land that arrived meanwhile makes it unsure which columns kept theirs.
    this.blockout.water.coast.stage(shore,this.blockout.planted&&still);
    this.blockout.water.coast.prepare(opened?.cover.shore && {plan:opened.cover.plan,ready:opened.cover.shore});
    prepared?.stamps?.push(performance.timeOrigin + performance.now());
    await breathe?.();
    // Also where the world loads in pieces: an arriving piece makes Blockout forget what it knew of the plants, so the
    // stroke after it plants everything and the ones after that only what stands on moved ground.
    if(inTurn){
      // Undo and Redo have no lifted preview to stand in for the new ground.
      if(kind!=="commit")this.blockout.planting.restore();
      // Asked once more: land that arrived meanwhile makes it unsure again.
      // A second line can queue during a slice. Keep giving it frames too.
      const slicing=kind==="commit" && !!this.renderer && !this.stream;
      let step=this.blockout.refreshStroke(keys,r.grid.chunkCells*r.grid.cellMm,heights,touched&&this.blockout.touchedBy(r),
        slicing || this.mayWait,kind==="commit"?()=>this.blockout.planting.restore():undefined,this.inXR?20:8);
      while(step){
        // The plants under a stroke that is being drawn meanwhile stand on what it shows, in this picture too.
        if(this.stroke && this.previews.size && !this.lost)this.liftPreviewed();
        await this.betweenPictures(slicing);
        step=step() || undefined;
      }
    }else this.blockout.refreshPlants(kind!=="layout"||recut,kind==="layout",kind==="load"?undefined:keys,false,opened?.cover,opened?.maps);
    this.blockout.planted=r;
    opened?.maps.dispose();
    if(kind!=="layout"||recut)this.blockout.terrainRevision++;
    prepared?.stamps?.push(performance.timeOrigin + performance.now());
    // Lamps held above the ground go with it and its plants.
    if(kind==="commit"||kind==="undo"||kind==="redo")this.blockout.followSoil();
    // What is painted on the ground, and its effects, once more in a picture of their own.
    if(inTurn)await this.betweenPictures();
    this.fx.apply(kind==="load",false,touched);
    this.displays.equipment(this.fx);
    await breathe?.();
    this.stickers.apply(this.blockout,kind!=="layout"||recut);
    this.showEntrance();
    if (this.lastHead) this.follow(this.lastHead, 0);
    prepared?.stamps?.push(performance.timeOrigin + performance.now());
    this.settleOnto(r);
    if (!this.showSigns && kind === "layout") {
      this.liftSigns(r);
      this.note();
      return true;
    }
    this.updateSign();
    prepared?.stamps?.push(performance.timeOrigin + performance.now());
    return true;
  }
  updateSign() {
    const { saved, recipe:r } = this.displayed;
    const count=this.stream?this.stream.index.info.count+this.stream.overlay.length:this.world().edits.length;
    const root=this.root;
    if (!root) return;
    const old = this.rootSign;
    this.rootSign = this.kit.sign(
      this.stream?"Streaming landscape":saved ? "This world's hash" : "Unsaved landscape",
      `${root.slice(0, 32)} ${root.slice(32)} (${count} ${count === 1 ? "stroke" : "strokes"})`,
      [HASH_AT[0], 2.4, HASH_AT[1]],
      2.4,
    );
    if (old) {
      old.removeFromParent();
      old.material.map?.dispose();
      old.material.dispose();
      const i = this.signs.findIndex((s) => s.sprite === old);
      if (i >= 0) this.signs.splice(i, 1);
    }
    this.signs.push({ sprite: this.rootSign, x: HASH_AT[0], z: HASH_AT[1], top: 0 });
    this.liftSigns(r);
    this.note();
  }

  /** SHA-256 over every chunk's field digest, by chunk name: the same terrain, to the sample, gives the same. */
  async terrainDigest(): Promise<string> {
    const r = this.recipe();
    const answers = await this.jobs.run(r, candidateChunks(r).map(keyOf), true);
    return sha256Hex(canonical(Object.fromEntries(answers.map((a) => [a.key, a.digest]))));
  }

  note(): void {
    this.landforms?.sync();
    this.kit.note("forge", {
      root: this.root,
      revision: this.displayed.revision,
      ready: this.ready,
      overview: this.view.active,
      scaleGuide: !!this.guide?.visible,
      tilt: this.view.inclination,
      zones:this.blockout.state.zones?.length??0,
      team: this.team?.summary ?? "",
      skyTriangles: this.skybox.triangles,
      skyScale: this.recipe().studio?.backdrop?.scale,
      landing: this.view.landing,
      scale: this.group.scale.x,
      saved: this.displayed.saved,
      strokes: this.strokes,
      redoable: this.displayed.history.length - this.strokes,
      mode: this.mode,
      models:this.blockout.state.models?.reduce((n,a)=>n+a.poses.length,0)??0,
      placing:!!this.placing,
      tool: this.blockout.tool,
      layer:this.blockout.layer,
      water:this.blockout.state.sea,
      marks:this.blockout.state.marks?.length??0,
      exploring: this.exploring,
      panel: this.panel,
      entrance: this.markers?.mesh.visible ? this.arrival?.message : undefined,
      blocks: this.blockout.state.blocks.length,
      lights: this.blockout.lampTotal,
      radiusM: this.radiusM,
      brushCurve:this.curveLabel, brushCore:this.profile.core,
      chunks: this.stats.chunks,
      workers: this.jobs.count,
      // Totals for applied worker results, including previews. Not per-frame render counters.
      meshing: { hillHits: this.stats.hillHits, bytes: this.stats.bytes, triangles: this.stats.triangles },
      stroking: !!this.stroke,
      groundOffset: Math.round(this.groundOffset * 1000) / 1000,
      respawns: this.respawns,
      lastRespawn: this.lastRespawn,
      refused: this.refused,
      settles: this.settles,
      settling: !!this.settle,
      lastSettle: this.lastSettle,
      // Latest 128 samples in ms, lifetime counts. Swap excludes GPU upload and presentation.
      ms: {
        load: this.stats.loadMs,
        initialSwap: this.stats.initialSwapMs,
        chunk: this.stats.chunkMs.summary(),
        field: this.stats.fieldMs.summary(),
        mesh: this.stats.meshMs.summary(),
        stroke: this.stats.strokeMs.summary(),
        preview: this.stats.previewMs.summary(),
        swap: this.stats.swapMs.summary(),
      },
    });
  }

  // ---- The ground under the visitor.

  /** Where feet come to rest: the ground, or a river's stone lying on it that isn't too high to step onto. */
  footing(r: Recipe, x: number, z: number, fromY: number, slabLimit = fromY, lowest?: number): number | null {
    const y = this.groundBelow(r, x, z, fromY, slabLimit, lowest);
    return y === null ? null : Math.max(y, this.blockout.water.crags.floor(x, z, slabLimit));
  }

  /**
   * The top of the ground below `fromY` (m, the recipe's frame) at (x, z), or null if (x, fromY, z) is in rock. `lowest`: nobody
   * needs to know what lies deeper, and that is null, too. A shaft down to the bottom of the map takes no longer than a step then.
   */
  groundBelow(r: Recipe, x: number, z: number, fromY: number, slabLimit = fromY, lowest?: number): number | null {
    const floor=(base:number)=>this.fx.platform(x,z,slabLimit,this.blockout.floor(x,z,slabLimit,base));
    if (r.studio?.motion?.ground === false) {
      const y = floor(-Infinity);
      return y !== null && Number.isFinite(y) ? y : null;
    }
    if (!r.edits.length && !r.terrain.heightMm && !basin(r) && !foundations(r).length) {
      const y = r.terrain.baseMm / 1000;
      return fromY < y ? null : floor(y);
    }
    const xm = Math.round(x * 1000),
      zm = Math.round(z * 1000);
    let y = Math.round(fromY * 1000);
    if (lowest !== undefined) return this.groundWithin(r, xm, zm, y, Math.round(lowest * 1000), floor);
    if(r.boundsMm[4]>24000){
      const top=this.tops.get(r)?.get(xm*1048576+zm) ?? this.reader(r).top(xm,zm);
      if(Number.isFinite(top) && y>=top)return floor(top/1000);
    }
    if (this.sample(r, xm, y, zm) < 0) return null;
    while (y > r.boundsMm[1]) {
      const below = y - 125;
      if (this.sample(r, xm, below, zm) < 0) {
        let lo = below,
          hi = y;
        for (let k = 0; k < 5; k++) {
          const mid = Math.round((lo + hi) / 2);
          if (this.sample(r, xm, mid, zm) < 0) lo = mid;
          else hi = mid;
        }
        return floor(hi/1000);
      }
      y = below;
    }
    return floor(r.boundsMm[1]/1000);
  }

  private groundWithin(r: Recipe, x: number, z: number, y: number, lowest: number, floor: (base: number) => number | null): number | null {
    // All the strokes over one place are worked out once for all its heights.
    const at = this.playing ? (h: number) => this.sample(r, x, h, z) : this.reader(r).column(x, z);
    if (at(y) < 0) return null;
    while (y > lowest) {
      let lo = Math.max(lowest, y - 125), hi = y;
      if (at(lo) < 0) {
        for (let k = 0; k < 5; k++) { const mid = Math.round((lo + hi) / 2); if (at(mid) < 0) lo = mid; else hi = mid; }
        return floor(hi / 1000);
      }
      y = lo;
    }
    const deck = floor(lowest / 1000);
    return deck !== null && deck > lowest / 1000 ? deck : null;
  }

  /** The first place above `fromY` with room to stand (2 m of air): where someone buried comes up. */
  private clearAbove(r: Recipe, x: number, z: number, fromY: number, eyeH: number): number {
    const xm = Math.round(x * 1000),
      zm = Math.round(z * 1000);
    for (let y = Math.round(fromY * 1000); y < r.boundsMm[4]; y += 125) {
      let clear = true;
      for (let h = 0; h <= 2000 && clear; h += 250) if (this.sample(r, xm, y + h, zm) < 0) clear = false;
      if (!clear) continue;
      // Their feet on the ground there, and air round the eye above them.
      const feet = this.footing(r, x, z, y / 1000 + 0.5) ?? y / 1000;
      if (this.eyeClear(r, x, feet + eyeH, z)) return feet;
    }
    return r.boundsMm[4] / 1000;
  }

  /**
   * After an edit (a stroke ended, an undo, a redo): a visitor standing still is settled onto the ground as it is now
   * under their feet, once: up in the same picture, down eased over SETTLE_S. One move for each edit, never the ground
   * followed while they stand.
   */
  private settleOnto(r: Recipe, leaving = false): void {
    if (this.view.active) return;
    const h = this.lastHead;
    const body = this.lively;
    // A swimmer is held by the water, and one in the air by nothing: the ground meets them on their way (`follow`).
    if (!h || this.swimsNow || body?.airborne) return;
    const to = this.footing(r, h.x, h.z, this.groundOffset + h.y, this.groundOffset + SLAB_STEP);
    // On the way down to it already: one descent for one change, however long the device takes to write it down.
    if (to !== null && to < this.groundOffset && [this.settle?.to, this.walkingTarget].some((t) => typeof t === "number" && Math.abs(t - to) < 0.005)) return;
    this.settle = null;
    this.walkingTarget = null;
    this.stood.set(NaN, NaN);
    // On the top of a wall, which is no floor: nothing they changed elsewhere takes them down into it.
    if ((leaving || body) && to !== null && to < this.groundOffset - .02 &&
        (this.ground.holds!(-.05) || !this.roomFor(h.x, to, h.z, this.tall))) {
      if (leaving && !this.customMotion) this.stepDown(r, h);
      return;
    }
    if (to === null && this.built && !this.eyeClear(r, h.x, h.y + this.groundOffset, h.z, body ? EYE_CLOSE : EYE_CLEAR)) {
      this.comeUp(r, h, h.y + this.groundOffset);
      this.group.position.y = -this.groundOffset;
    }
    if (to === null || Math.abs(to - this.groundOffset) < 0.005) return;
    // Up: on top at once. No picture is drawn from inside the ground, whoever raised it.
    if (to > this.groundOffset) {
      this.lastSettle = { ms: 0, frames: 0, m: Math.round((to - this.groundOffset) * 1000) / 1000 };
      this.groundOffset = to;
      this.group.position.y = -to;
    } else if (this.darkFor === r) {
      this.groundOffset = to;
      this.group.position.y = -to;
    } else this.settle = { from: this.groundOffset, to, t: 0, ms: 0, frames: 0 };
    this.settles++;
  }
  readonly dark = new DarkMoment();
  /** This ground came while their picture was dark. */
  private darkFor?: Recipe;
  /**
   * In a headset nobody is thrown up or let down in plain sight: where this ground moves their feet by more than a step in a
   * stair, or buries them, the picture is dark for the moment it changes. A stroke of their own does it only where it buries them.
   */
  private async darkens(r: Recipe): Promise<void> {
    const h = this.standing;
    if (!h || !this.inXR || !this.built) return;
    const to = this.footing(r, h.x, h.z, h.y + h.head, h.y + SLAB_STEP), buried = to === null && !this.eyeClear(r, h.x, h.y + h.head, h.z);
    if (!buried && !((this.othersWork || this.exchanging) && to !== null && Math.abs(to - h.y) > 0.1)) return;
    await new Promise<void>((go) => {
      // Taken off meanwhile, no picture comes, and it needn't be dark.
      const late = setTimeout(() => { this.dark.drop(); go(); }, 1500);
      void this.dark.begin(this.kit.scene).then(() => { clearTimeout(late); this.darkFor = r; go(); });
    });
  }

  /** The top of the ground under the visitor's feet now (m, the recipe's frame), or null in rock: for a trial. */
  groundHere(): number | null {
    const h = this.lastHead;
    return h ? this.footing(this.seenGround, h.x, h.z, this.groundOffset + h.y, this.groundOffset + SLAB_STEP) : null;
  }

  /** The ground in the scene, from the moment it is drawn until it is written down and `recipe()`. */
  private standsOn?: Recipe;
  /** The ground that feet and steps go by: the one that is seen. */
  private get seenGround() { return this.standsOn ?? this.recipe(); }

  /**
   * Whether they have room where this ground would lift them: no floor, roof or wall in the way from where their feet are to
   * where their head would be. Ground that stays or goes down always may. A house that is changed itself isn't asked here.
   */
  private roomOn(r: Recipe, before: Recipe): boolean {
    const h = this.lastHead, from = this.groundOffset;
    // Nothing at all above them, as mostly: then the ground isn't asked.
    if (!h || !this.built || this.view.active || this.blockout.bodyClear(h.x, from, h.z, r.boundsMm[4] / 1000)) return true;
    const to = this.footing(r, h.x, h.z, from + h.y, from + SLAB_STEP) ?? (this.eyeClear(r, h.x, from + h.y, h.z) ? null : this.clearAbove(r, h.x, h.z, from + h.y, h.y));
    if (to === null || to - from < 0.005 || this.blockout.bodyClear(h.x, from, h.z, to - from + h.y)) return true;
    // Something is in their way already, and it isn't the ground's doing.
    return !this.blockout.bodyClear(h.x, from, h.z, h.y) || JSON.stringify(r.studio?.blocks ?? []) !== JSON.stringify(before.studio?.blocks ?? []);
  }
  /** `replace` let go of a stroke, an Undo or a Redo that is to be tried again: they stood in its way. */
  private heldBack = false;
  /** What waits until they step aside: whether it does just now, what was said of it and when, and the drawing with it that the device has. */
  private aside?: { waits: boolean; said: string; at: number; of?: Recipe; root?: string; for?: string;
    /** Whose place on this device it is kept in: who was here when it began to wait. Signing in changes nothing there. */
    prefix: string; from?: Parameters<typeof writeDrawing>[5];
    /** Neighbouring ground came in under it. */
    moved?: boolean };
  /** Until there is room for them, or they want something else. Meanwhile the device has the drawing with it, so that a closed tab brings it back. */
  private async stepsAside(r: Recipe, previous: Recipe, kind: Change): Promise<void> {
    const wanted = this.requested, history = this.drainHistory, aside = this.aside ??= { waits: true, said: "", at: 0, prefix: this.prefix };
    aside.waits = true;
    this.note();
    this.kit.controls.add();
    try {
      do {
        const n = wanted - this.strokes, now = performance.now(), more = n > 0 && !!aside.said, line = more ? (n === 1 ? "1 change waits" : n + " changes wait") + " until you step aside. Undo lets " + (n === 1 ? "it" : "the last one") + " go."
          : NO_ROOM + (kind === "commit" ? " Step aside and your stroke lands. Undo lets it go." : " Step aside and it goes on.");
        // At once, again when that has gone by, and now and then for as long as it lasts.
        if (!aside.said || now - aside.at > (aside.said.startsWith(NO_ROOM) ? 4000 : 20_000) || (more && !aside.said.startsWith(NO_ROOM) && aside.said !== line)) aside.said = line, aside.at = now, this.kit.controls.say(line);
        await this.keepAlso(r, aside);
        await new Promise((go) => setTimeout(go, 100));
        // A stroke behind it is being worked out on this ground: nothing moves until it is done.
      } while (this.switching || (this.recipe() === previous && this.requested === wanted && this.drainHistory === history && !this.roomOn(r, previous)));
      this.heldBack = this.recipe() === previous || !!aside.moved;
      aside.moved = false;
    } finally { aside.waits = false; }
  }
  /** Strokes in a shared world, in their place on this device. Where another tab has built there since, it is told, and these stand beside it. */
  private async keepIn(stream: BlossomTiles, prefix: string, strokes?: Stroke[]) {
    const { first, apart } = await keepStrokes(stream, prefix, strokes);
    if (apart !== undefined) this.builtApart?.(stream, apart);
    else if (first) this.builtIn?.();
  }
  /** Written down as the open drawing before it lands. A save of what is there writes its own over it: then once more. */
  private async keepAlso(r: Recipe, aside: NonNullable<Forge["aside"]>) {
    try {
      if (this.stream) {
        if (!this.stream.editing) return;
        const strokes = r.edits.filter((s) => s.id >= this.stream!.nextId), overlay = JSON.stringify(strokes);
        if (aside.root !== overlay) await this.keepIn(this.stream, aside.prefix, strokes), aside.root = overlay;
        return;
      }
      const { prefix } = aside, from = this.prefix === prefix ? this.goesOnFrom?.() : aside.from, goes = (from?.world ?? "") + (from?.root ?? "");
      if (aside.of === r && aside.for === goes && device.getItem(prefix + "last") === aside.root) return;
      // As it will be once it is there: a stroke can widen the world, or need a newer form.
      const text = this.due ? this.wholeOf(r, this.drainHistory.slice(0, r.edits.length - (this.displayed.others?.length ?? 0))).text : recipeText(grounded(r, r.edits)), root = await sha256Hex(text);
      await writeDrawing(device, prefix, root, text, this.begun, from);
      Object.assign(aside, { of: r, root, for: goes, from });
    } catch {
      if (!this.unwritten) this.notWritten();
      this.unwritten = true;
    }
  }
  /** Nothing waits any more. Where the last of it was let go, the device has the drawing as it is again. */
  private async noneWaits() {
    const aside = this.aside, stream = this.stream;
    this.aside = undefined;
    if (!aside?.root) return;
    try {
      if (stream) {
        if (stream.editing && JSON.stringify(stream.overlay) !== aside.root) await this.keepIn(stream, aside.prefix);
      } else if (this.root && this.root !== aside.root && device.getItem(aside.prefix + "last") === aside.root)
        await writeDrawing(device, aside.prefix, this.root, recipeText(this.world()), this.begun, this.prefix === aside.prefix ? this.goesOnFrom?.() : aside.from);
    } catch { this.notWritten(); }
  }

  /** Out of rock at their eye, onto the first place above with room to stand. */
  private comeUp(r: Recipe, head: THREE.Vector3, headY: number) {
    this.lastRespawn = {
      headMm: [Math.round(head.x * 1000), Math.round(headY * 1000), Math.round(head.z * 1000)],
      f: this.sample(r, Math.round(head.x * 1000), Math.round(headY * 1000), Math.round(head.z * 1000)),
      offset: this.groundOffset,
      stroking: this.stroke ? { ...this.stroke.s, pointsMm: this.stroke.s.pointsMm.slice() } : null,
    };
    const tall = this.lively?.tall ?? head.y;
    this.kit.plantBody?.();
    this.resetMotion();
    this.groundOffset = this.clearAbove(r, head.x, head.z, headY, tall);
    this.walkingTarget = null;
    this.respawns++;
    this.settle = null;
    this.kit.sound("land");
    this.note();
  }

  /**
   * Each frame: where the visitor's head is (world space). Walking, the terrain is eased so their feet are on its top;
   * standing (sculpting), it is kept as it is while a stroke is made, and settled onto once the edit is done
   * (`settleOnto`). In rock, they come up out of it at once.
   */
  standingTest?: () => void;
  follow(head: THREE.Vector3, dt: number): void {
    if (this.standingTest) { this.standingTest(); return; }
    this.blockout.rescale();
    this.fresh?.update(performance.now(),this.previews,this.meshes);
    if (this.view.active) {
      if (this.guide?.visible && this.camera) this.guide.orient(!this.inXR && this.view.inclination < .5, this.camera.quaternion);
      return;
    }
    if (!this.lastHead) this.lastHead = head.clone();
    else this.lastHead.copy(head);
    if (!this.built) return;
    const r = this.seenGround, body = this.lively;
    // A headset put on, or a maker's own way of moving begun, in the middle of a jump: down onto the ground.
    if (this.wasBrisk && !body) this.settleOnto(r, true);
    this.wasBrisk = !!body;
    const headY = head.y + this.groundOffset;
    if (this.previewField && !this.eyeClear(this.previewField, head.x, headY, head.z)) this.clearPreviews();
    // Rock at the eye, or nearer it than EYE_CLEAR (a stroke over them, a dig leaving a wall at their face): up out of it.
    // In the livelier way the eye goes down past a bulge as they crouch beside a cliff: only rock right at it counts.
    if (!this.eyeClear(r, head.x, headY, head.z, body ? EYE_CLOSE : EYE_CLEAR)) {
      if (body && this.backOut(r, head, headY, body.tall)) return;
      this.comeUp(r, head, headY);
    } else if ((this.swims(r, head) || this.customMotion) && this.playing) {
      const m = motionOf(r.studio), swim = this.swimming!, tall = body?.tall ?? head.y;
      let floor = this.swimFloor(r, head.x, head.z);
      if (swim.on) {
        // A lean over the shore lifts nobody out of the water.
        if (this.inXR && !swim.carried && floor !== null && floor > this.groundOffset) floor = this.groundOffset;
        if (swim.leaves(floor)) {
          // Higher than a step, as at a jetty: up along it first, still in the water.
          if (floor !== null && floor > this.groundOffset + (body ? SLAB_STEP : STEP_UP)) {
            this.groundOffset = Math.min(floor, this.groundOffset + 4 * dt);
            this.group.position.y = -this.groundOffset;
            this.placeSigns();
            return;
          }
          // Onto the shore as onto any other step.
          swim.stop();
          this.settle = null;
          this.walkingTarget = floor;
          // The water has gone from under them: they fall (`ground`).
          if (body) {
            if (!(floor! > this.groundOffset - .5)) this.walkingTarget = null;
            this.stood.set(NaN, NaN);
          }
          (this.lastFoot ??= new THREE.Vector2()).set(head.x, head.z);
          this.group.position.y = -this.groundOffset;
          this.placeSigns();
          return;
        }
        swim.edge = !!body && this.rising && this.openEdge(r, head.x, head.z, floor);
      }
      const water = !m.swim || !m.ground ? -Infinity : this.inXR && swim.on ? swim.level : this.blockout.water.surfaceLevel(head.x*1000, head.z*1000)/1000;
      const blocked = this.switching || (this.inXR ? this.kit.editingBlocked?.() : this.kit.editorCovered?.());
      const left = this.inXR ? this.pressing(this.hands.find(h => h?.handedness === "left")) : undefined;
      const primary = !this.usingPrimary && this.pressing(this.hands[this.rightHand])?.[4]?.pressed;
      const up = !blocked && (this.inXR ? !!left?.[4]?.pressed || !!primary : this.rising || this.tap || this.touchStroke > 0);
      const down = !blocked && (this.inXR ? !!left?.[1]?.pressed : this.diving || !!this.kit.crouchDives?.() || this.touchStroke < 0);
      this.touchStroke = Math.sign(this.touchStroke) * Math.max(0,Math.abs(this.touchStroke)-dt);
      this.tap = false;
      // No invisible floor in space. The limits of the editable volume bound free flight.
      const lower = floor ?? (m.gravity ? this.groundOffset : r.boundsMm[1]/1000);
      // Out of a crouch their legs go down, and the view stays where it is.
      const legs = body ? Math.max(0, tall - this.swamTall) : 0;
      this.swamTall = tall;
      const y = this.vertical.step(m,this.fellIn?0:dt,Math.max(Math.min(lower,this.groundOffset),this.groundOffset-legs),lower,water,up,down);
      this.fellIn = false;
      const air = body && !this.eyeClear(r,head.x,this.groundOffset+tall,head.z) ? EYE_CLOSE : EYE_CLEAR;
      if (y <= r.boundsMm[4]/1000 - 2 && this.eyeClear(r,head.x,y+tall,head.z,air) &&
          this.blockout.bodyClear(head.x,y,head.z,tall,head) && this.fx.clear(head.x,y,head.z,tall) &&
          this.volumes.clear(head.x,y,head.z,tall) && this.displays.clear(head.x,y,head.z,tall)) {
        this.groundOffset = y;
      } else this.vertical.stop();
      this.walkingTarget = this.settle = null;
    } else if (body?.airborne) {
      // The kit has them until they land (`ground`).
      (this.lastFoot ??= new THREE.Vector2()).set(head.x, head.z);
      this.walkingTarget = this.settle = null;
    } else {
      const foot = (this.lastFoot ??= new THREE.Vector2(head.x, head.z));
      const distance = hypot3(head.x - foot.x, head.z - foot.y, 0);
      const moved = dt > 0 && (this.playing ? distance >= FOOT_SPACING : distance > WALKING * dt);
      const stair=this.blockout.stairHeight({x:foot.x,z:foot.y},this.groundOffset,head.x,head.z);
      if (moved || !this.playing || this.stroke) foot.set(head.x, head.z);
      const deck=this.playing?this.fx.platform(head.x,head.z,this.groundOffset+.24,null):null;
      if(deck!==null&&Math.abs(deck-this.groundOffset)<.24){
        // Don't ease onto the same blocked deck through the walking path below.
        if(this.roomFor(head.x,deck,head.z,this.tall,head))this.groundOffset=deck;
        this.walkingTarget=null;this.settle=null;
      }else if (moved && !this.stroke) {
        this.settle = null;
        const target=stair??(body?this.walkingTarget:null)??this.groundOffset;
        this.walkingTarget = this.footing(r, head.x, head.z, target+head.y, target + SLAB_STEP);
        // On the top of a wall, which is no floor: they stay up on it. Off an edge the kit lets them fall (`ground`).
        if (body && this.walkingTarget !== null && this.walkingTarget < target - .02 &&
            (this.walkingTarget < target - .5 || !this.roomFor(head.x, this.walkingTarget, head.z, this.tall))) this.walkingTarget = target;
      }
      // Keep easing to the last step after releasing movement. Never sample a new
      // destination while stationary or leave the visitor floating at an edge.
      if (this.walkingTarget !== null && !this.stroke) {
        const delta = this.walkingTarget - this.groundOffset;
        if (Math.abs(delta) < 0.001) {
          this.groundOffset = this.walkingTarget;
          this.walkingTarget = null;
        } else if(stair!==undefined&&distance>.35)this.groundOffset=this.walkingTarget;
        else this.groundOffset += delta * (body ? 1 - Math.exp(-BRISK_EASE * dt) : Math.min(1, dt * (stair===undefined?6:14)));
      } else if (this.settle) {
        const st = this.settle;
        st.t = Math.min(1, st.t + dt / Math.min(DOWN_MOST_S, SETTLE_S + DOWN_S * Math.max(0, st.from - st.to)));
        st.ms += dt * 1000;
        st.frames++;
        const e = st.t * st.t * (3 - 2 * st.t);
        this.groundOffset = st.from + (st.to - st.from) * e;
        if (st.t >= 1) {
          this.settle = null;
          this.lastSettle = { ms: Math.round(st.ms), frames: st.frames, m: Math.round((st.to - st.from) * 1000) / 1000 };
          this.note();
        }
      }
    }
    if (body) this.noteFree(head, body);
    this.group.position.y = -this.groundOffset;
    if(this.playing&&!this.switching)this.volumes.step(head.x,this.feet,head.z);
    this.placeSigns();
  }

  /**
   * May they step to (x, z)? Inside the patch, clear of rock up to STEP_UP above their feet, and with air round the eye
   * once they stand there.
   */
  canStand(x: number, z: number): boolean {
    if (this.standingTest) return false;
    // Only gate artificial steps. Head tracking, Travel and Retry remain live during the first build.
    if (!this.built || this.opening || this.view.active || (this.stream && !this.stream.covered(x,z))) return false;
    const r = this.seenGround, b = r.boundsMm;
    if (x * 1000 < b[0] + 500 || x * 1000 > b[3] - 500 || z * 1000 < b[2] + 500 || z * 1000 > b[5] - 500) {
      const e=this.districtExit;
      if(!e||!this.playing||x*e[0]+z*e[1]<319.5||x*e[0]+z*e[1]>320.5||Math.abs(e[0]?z:x)>319.5)return false;
    }
    const swims = this.swimsNow, body = this.lively;
    if (body && !swims) return this.canStandBrisk(r, x, z);
    const target=this.blockout.stairHeight(this.lastHead,this.groundOffset,x,z)??this.groundOffset;
    const floor = this.footing(r, x, z, target + (this.swimming?.reach(target, STEP_UP) ?? STEP_UP), target + (this.swimming?.reach(target, SLAB_STEP) ?? SLAB_STEP));
    const tall = this.tall, air = body && !this.eyeClear(r, this.kit.head.x, this.groundOffset + body.tall, this.kit.head.z) ? EYE_CLOSE : EYE_CLEAR;
    const floating = r.studio?.motion?.ground === false && !r.studio.motion.gravity;
    const ground = floor === null ? (floating ? this.groundOffset : null) :
      this.playing && this.customMotion ? Math.max(this.groundOffset, floor) : floor;
    return (
      ground !== null && this.clearOfTrees(x, ground, z, tall, this.lastHead) && this.fx.clear(x,ground,z,tall) && this.volumes.clear(x,ground,z,tall) && this.displays.clear(x,ground,z,tall) && this.blockout.bodyClear(x, ground, z, tall, this.lastHead) && this.eyeClear(r, x, ground + tall, z, air)
    );
  }

  /** The same in the livelier way of moving: from where the feet are, in the air too, for as tall as they stand now. */
  private canStandBrisk(r: Recipe, x: number, z: number): boolean {
    if (performance.now() < this.backUntil) return false;
    const air = this.lively!.airborne, at = air ? this.feet : this.walkingTarget ?? this.groundOffset, tall = this.tall;
    const from = air ? at : this.blockout.stairHeight(this.lastHead, at, x, z) ?? at;
    // Under a roof of rock lower than a step they can climb, the ground is looked for from lower down.
    const floor = (air ? null : this.footing(r, x, z, from + STEP_UP, from + SLAB_STEP)) ?? this.footing(r, x, z, from + AIR_SLOPE, from + (air ? AIR_STEP : AIR_SLOPE));
    if (floor === null) return false;
    // Crouched down beside a bulge the eye may be nearer to it than a step would take them: away from there is always open.
    const h = this.kit.head, near = this.eyeClear(r, h.x, this.feet + tall, h.z) ? EYE_CLEAR : EYE_CLOSE;
    const free = (y: number) => this.roomFor(x, y, z, tall, this.lastHead, near);
    // In the air, stepping off an edge, or along the top of a wall, their feet stay as high as they are.
    if (air || floor < from - .5) return free(Math.max(floor, from)) && this.fallClear(r, x, z, floor + tall, from + tall, near);
    // The view eases to the new height: the eye needs air on the way there as well.
    const eased = (y: number) => this.fallClear(r, x, z, Math.min(y, this.groundOffset) + tall, Math.max(y, this.groundOffset) + tall, near);
    return free(floor) && eased(floor) || floor < from - .02 && free(from) && eased(from);
  }

  /** No rock at the eye all the way down there: a cliff that comes out below would have them inside it as they fall. */
  private fallClear(r: Recipe, x: number, z: number, low: number, high: number, air: number) {
    for (let y = high; y > low; y -= FALL_LOOK) if (!this.eyeClear(r, x, y, z, air)) return false;
    return this.eyeClear(r, x, low, z, air);
  }

  private clearOfTrees(x: number, y: number, z: number, height: number, from?: THREE.Vector3 | null) {
    if (this.woods) for (const trees of this.woods) if (!trees.clear(x, y, z, height, from)) return false;
    return this.blockout.planting.clear(x, y, z, height, from);
  }

  /** Air at (x, y, z) (the recipe's frame, m) and EYE_CLEAR from it each way along each axis. */
  eyeClear(r: Recipe, x: number, y: number, z: number, c = EYE_CLEAR): boolean {
    for (const [dx, dy, dz] of [
      [0, 0, 0],
      [c, 0, 0],
      [-c, 0, 0],
      [0, c, 0],
      [0, -c, 0],
      [0, 0, c],
      [0, 0, -c],
    ] as const)
      if (this.sample(r, Math.round((x + dx) * 1000), Math.round((y + dy) * 1000), Math.round((z + dz) * 1000)) < 0) return false;
    return true;
  }

  /** Whether the visitor's eye has air round it now: for a trial. */
  eyeClearNow(): boolean | null {
    const h = this.lastHead;
    return h ? this.eyeClear(this.seenGround, h.x, h.y + this.groundOffset, h.z) : null;
  }

  /** A sign of the world's, held SIGN_LIFT above the ground at (x, z) however it is sculpted. */
  holdSign(sprite: THREE.Object3D, x: number, z: number): void {
    this.signs.push({ sprite, x, z, top: 0 });
    this.liftSigns(this.recipe());
  }

  /** The ground's top under each sign, found again after an edit (from the top of the patch down). */
  private liftSigns(r: Recipe): void {
    for (const s of this.signs) s.top = this.groundBelow(r, s.x, s.z, r.boundsMm[4] / 1000) ?? 0;
    this.placeSigns();
  }

  /** Where the 1.8 m figure's shelf takes its height from (m). */
  private guideAt(r: Recipe): [x: number, z: number] { return [r.boundsMm[0] / 1000 + 0.25, 0]; }

  /** Where the signs and the figure ask for the ground after every stroke, x and z in turn (mm). */
  private standingPlaces(r: Recipe): number[] {
    return [...this.signs.map((s) => [s.x, s.z]), this.guideAt(r)].flat().map((v) => Math.round(v * 1000));
  }

  /** Each held sign: whether its middle is in air, and how far above the ground under it it hangs (m): for a trial. */
  signTops(): { x: number; z: number; air: boolean; lift: number; top: number; ground: [number, number, number] }[] {
    const r = this.recipe();
    return this.signs.map((s) => {
      const y = s.sprite.position.y + this.groundOffset;
      return {
        x: s.x,
        z: s.z,
        air: this.sample(r, Math.round(s.x * 1000), Math.round(y * 1000), Math.round(s.z * 1000)) >= 0,
        lift: Math.round((y - s.top) * 1000) / 1000,
        top: s.top,
        ground: [s.x, s.top - this.groundOffset, s.z],
      };
    });
  }

  private placeSigns(): void {
    const show = this.showScale && this.view.active && !this.playing;
    if (show) {
      if (!this.guide) {
        this.guide = scaleGuide();
        this.group.add(this.guide);
      }
      // Stand on a little shelf at the left edge, clear of editable ground.
      const r = this.recipe();
      const x = r.boundsMm[0]/1000;
      const y = this.groundBelow(r,...this.guideAt(r),r.boundsMm[4]/1000) ?? r.terrain.baseMm/1000;
      this.guide.position.set(x-2.25, y, 0);
    }
    if(this.guide) this.guide.visible = show;
    for (const s of this.signs) {
      s.sprite.visible = this.showSigns && !this.view.active;
      s.sprite.position.y = s.top - this.groundOffset + SIGN_LIFT;
    }
  }

  // ---- Input.

  /**
   * Where a ray (world space) meets the ground as the recipe has it, in the recipe's frame (m), or null: stepped
   * through the field itself (AIM_STEP_M, then halved down to a few millimetres), never through what is drawn. So a
   * stroke aims at the ground as it was before the stroke began: aimed at its own preview, an add climbed its own
   * mound towards the eye, point after point, until it buried the visitor (the Forge's trial, 2026-12-11).
   */
  hit(origin: THREE.Vector3, dir: THREE.Vector3): THREE.Vector3 | null {
    this.pointed.origin.copy(origin);
    this.pointed.direction.copy(dir);
    if(this.elevation.active){
      const p=this.elevation.hit(origin,dir);
      if(p!==undefined)return p;
    }
    const r = this.recipe();
    const o = this.group.worldToLocal(origin.clone());
    const d = dir.clone().applyQuaternion(this.group.quaternion.clone().invert()).normalize();
    if(this.treePen?.enabled()&&!this.view.landing)return this.treePen.project(o,d);
    if (this.blockout.tool === "select" && this.camera && !this.blockout.drawing) {
      this.blockout.screenUp.set(0,1,0).applyQuaternion(this.camera.quaternion).applyQuaternion(this.group.quaternion.clone().invert());
    }
    if(this.pen.enabled) {
      const projected=this.pen.project(o,d);
      if(projected!==undefined)return projected;
    }
    const box = this.inputBox;
    if (!box.containsPoint(o)) {
      const start = new THREE.Ray(o, d).intersectBox(box, new THREE.Vector3());
      if (!start || start.distanceTo(o) * this.group.scale.x > AIM_FAR_M) return null;
      o.copy(start);
    }
    const far=this.view.active ? box.min.distanceTo(box.max) : AIM_FAR_M;
    const aim = (p: THREE.Vector3 | null) => {
      if(this.landforms?.rocks.active)return this.landforms.rocks.aim(o,d,p);
      if(this.cast?.active)return this.cast.aim(o,d,this.blockout.aim(o,d,p,true));
      if(this.placing)return this.blockout.aim(o,d,p,true);
      if (this.pen.enabled || this.blockout.tool === "sign") {
        return this.displays.aim(o, d, this.blockout.aim(o, d, p, false));
      }
      if(!this.view.landing && this.blockout.tool==="effect" && !this.fx.testing && this.fx.current.kind==="Paint")
        return this.fx.paintHit.aim(this.fx.list,this.fx.fixtures,o,d,this.blockout.aim(o,d,p,false),this.objects);
      const at = this.blockout.tool || this.view.landing
        ? this.blockout.aim(o, d, p, this.view.landing || this.blockout.tool === "spawn" || this.blockout.tool === "zone", far)
        : p;
      if(this.blockout.tool==="select"&&!this.view.landing&&this.building===null)this.cast?.seek(o,d,at);
      return at;
    };
    const volume=this.blockout.floorVolume;
    if(volume&&new THREE.Ray(o,d).intersectsBox(volume))return aim(null);
    if (this.building !== null && !this.cast?.active && !this.landforms?.rocks.drawing && !this.fx.stroke && this.blockout.tool !== "spawn" && this.blockout.tool !== "light" && this.blockout.tool!=="plant" && this.blockout.tool!=="land") return aim(null);
    // A grid at zero is still available to start the first floor in empty space.
    const empty = r.studio?.motion?.ground === false;
    if (empty && this.view.landing && r.studio?.motion?.gravity) return aim(null);
    if (empty || (!r.edits.length && !r.terrain.heightMm && !basin(r) && !foundations(r).length)) {
      const t = ((empty ? 0 : r.terrain.baseMm / 1000) - o.y) / d.y;
      if (t > 0 && t <= far) {
        const p = o.clone().addScaledVector(d, t);
        if (box.containsPoint(p)) return aim(p);
      }
      return aim(null);
    }
    return aim(this.groundAlong(r, o, d, far, box));
  }
  /** Where a ray in the map's own metres first enters the ground. */
  private groundAlong(r: Recipe, o: THREE.Vector3, d: THREE.Vector3, far: number, box: THREE.Box3): THREE.Vector3 | null {
    const at = (t: number) => o.clone().addScaledVector(d, t);
    const sample = this.reader(r);
    const solid = (t: number) => {
      return sample(Math.round((o.x + d.x * t) * 1000), Math.round((o.y + d.y * t) * 1000), Math.round((o.z + d.z * t) * 1000)) < 0;
    };
    if (solid(0)) return null;
    for (let t = AIM_STEP_M; t <= far; t += AIM_STEP_M) {
      const x = o.x + d.x * t,
        y = o.y + d.y * t,
        z = o.z + d.z * t;
      if (x < box.min.x || x > box.max.x || y < box.min.y || y > box.max.y || z < box.min.z || z > box.max.z) break;
      if (this.view.active && far>100) {
        const air=airDistance(r,x,y,z,d);
        if(air>AIM_STEP_M){
          t+=(Math.floor(air/AIM_STEP_M)-1)*AIM_STEP_M;
          continue;
        }
      }
      if (!solid(t)) continue;
      let lo = t - AIM_STEP_M,
        hi = t;
      for (let k = 0; k < 6; k++) {
        const mid = (lo + hi) / 2;
        if (solid(mid)) hi = mid;
        else lo = mid;
      }
      return at(hi);
    }
    return null;
  }
  /** What the eye meets on a ray through the room: ground, building, path or rock, whichever tool is out. In the map's own metres. */
  private sight(origin: THREE.Vector3, dir: THREE.Vector3, water = true): THREE.Vector3 | null {
    const r = this.recipe(), o = this.group.worldToLocal(origin.clone()), d = dir.clone().applyQuaternion(this.group.quaternion.clone().invert()).normalize();
    const ray = new THREE.Ray(o.clone(), d), box = this.inputBox;
    let ground: THREE.Vector3 | null = null;
    const start = box.containsPoint(o) ? o : ray.intersectBox(box, new THREE.Vector3());
    if (start && r.studio?.motion?.ground !== false) {
      const far = box.min.distanceTo(box.max);
      if (!r.edits.length && !r.terrain.heightMm && !basin(r) && !foundations(r).length) {
        const t = (r.terrain.baseMm / 1000 - start.y) / d.y, p = start.clone().addScaledVector(d, t);
        if (t > 0 && box.containsPoint(p)) ground = p;
      } else ground = this.groundAlong(r, start, d, far, box);
    }
    const hit = this.blockout.standing(ray, ground);
    return hit && water ? this.surface(ray, hit) : hit;
  }
  /**
   * What is seen under water ends at the water for one who looks from above, so that the view comes as near to a lake as to the ground
   * and no nearer. Under water one gets by choosing something there (the chosen thing takes the surface away), or by looking up from
   * below it: a view that is under the surface already isn't held by it.
   */
  private surface(ray: THREE.Ray, hit: THREE.Vector3) {
    const plan = this.blockout.plan, p = new THREE.Vector3(), chosen = this.handles.source?.center;
    if (!plan) return hit;
    const under = (p: THREE.Vector3) => p.y * 1000 < waterHeight(plan, Math.round(p.x * 1000), Math.round(p.z * 1000));
    if (!under(hit) || under(ray.origin) || (chosen && under(chosen))) return hit;
    let dry = 0, wet = ray.origin.distanceTo(hit);
    for (let k = 0; k < 24; k++) { const mid = (dry + wet) / 2; if (under(ray.at(mid, p))) wet = mid; else dry = mid; }
    return ray.at(dry, p);
  }
  /** Whether an eye at this place, in the map's own metres, would be in the ground, a wall or a rock, or within `room` metres of one. */
  private buried(p: THREE.Vector3, room = .03) {
    const r = this.recipe();
    if (r.studio?.motion?.ground !== false && this.inputBox.containsPoint(p)) {
      const low = p.y - room;
      if (!r.edits.length && !r.terrain.heightMm && !basin(r) && !foundations(r).length ? low < r.terrain.baseMm / 1000
        : this.reader(r)(Math.round(p.x * 1000), Math.round(low * 1000), Math.round(p.z * 1000)) < 0) return true;
    }
    return this.blockout.holds(p, room);
  }
  /**
   * Turns or moves the view by as much of a step as is free: the camera never goes into the ground, a wall or a rock. Going away
   * (`away`) passes through walls, or one couldn't get out of a room again, but never ends in one: it goes on until it is through.
   * Answers whether the view has moved.
   */
  private stepView(step: (part: number) => void, away = false) {
    const camera = this.camera!, eye = camera.getWorldPosition(new THREE.Vector3()), from = this.group.worldToLocal(eye.clone()), back = this.view.keep();
    // On a small map nothing is near enough to run into, and its hills are smaller than a step.
    const near = Math.min(CLOSEST, this.nearest) * this.group.scale.x;
    if (away) {
      const inside = this.buried(from, 0), soil = (p: THREE.Vector3) => (this.blockout.soil?.(Math.round(p.x * 1000), Math.round(p.z * 1000)) ?? -Infinity) / 1000;
      // Over a slope one can have stood lower than 15 cm above it. Then so much is enough on the way back, or it would end further off.
      const free = THREE.MathUtils.clamp(from.y - soil(from), .03, CLOSEST);
      for (const part of [1, 1.15, 1.3, 1.5, 1.75, 2, 2.5, 3, 4, 6, .5, .25, .1]) {
        back();
        step(part);
        const to = this.group.worldToLocal(eye.clone()), long = to.distanceTo(from);
        const top = soil(to) + free, low = top - to.y;
        // Hills behind one lift the camera over themselves.
        if (low > 0 && low < long * 2 && from.y > top - free - long) {
          this.group.position.add(new THREE.Vector3(0, -low, 0).multiplyScalar(this.group.scale.x).applyQuaternion(this.group.quaternion));
          this.group.updateMatrixWorld();
          to.y = top;
        }
        if (inside || !this.buried(to)) return true;
      }
      back();
      return false;
    }
    for (const part of [1, .5, .25, .1]) {
      step(part);
      const to = this.group.worldToLocal(eye.clone()), way = to.clone().sub(from), long = way.length();
      if (long < 1e-5) return true;
      const pose = this.view.keep();
      back();
      const met = this.sight(eye, way.clone().transformDirection(this.group.matrixWorld));
      if (!met || met.distanceTo(from) * this.group.scale.x > long * this.group.scale.x + near * .6) { pose(); return true; }
    }
    back();
    return false;
  }
  /** One step of the wheel or of a pinch, as far as it is free. Answers by how much it changed how deep `at` lies in the picture. */
  private zoomView(eye: THREE.Vector3, at: THREE.Vector3, ratio: number) {
    const was = this.view.grain, far = eye.distanceTo(at);
    let now = far;
    if (!this.stepView(part => { now = this.view.approach(eye, at, ratio ** part); }, ratio < 1)) return 1;
    this.zoomed(was);
    this.keepNear();
    return now / far;
  }
  /** How far what was last taken with the pointer is from the camera, in the map's own metres. */
  private nearest = Infinity;
  /** The near plane of the kit's camera, which gives way while something is looked at from close by. */
  private nearPlane?: number;
  private keepNear() {
    const c = this.camera as THREE.PerspectiveCamera | undefined;
    if (!c) return;
    // A headset takes its own from this camera, so it always gets the kit's.
    const usual = this.nearPlane ??= c.near, want = !this.inXR && this.view.active && this.view.grain > 1.5 ? Math.min(usual, Math.max(.02, .3 / this.view.grain)) : usual;
    if (Math.abs(c.near - want) < 1e-4) return;
    c.near = want;
    c.updateProjectionMatrix();
  }
  private looked?:{at:THREE.Vector3;grain:number};
  /** "Fit" and F: what is chosen, from a good distance. Pressed again, or with nothing chosen, the whole map. */
  get canLookAtChosen() {
    const s = this.handles.source;
    return this.view.active && !this.inXR && !!s && !(this.looked && this.looked.grain === this.view.grain && this.looked.at.equals(s.center));
  }
  lookAtChosen() {
    if (!this.view.active || !this.camera || this.inXR) return false;
    this.syncHandles();
    const s = this.handles.source, was = this.view.grain;
    if (!s || (this.looked && this.looked.grain === was && this.looked.at.equals(s.center))) { this.looked = undefined; return false; }
    if (!this.frameClear(s.center.clone().setY(s.center.y + (s.rise ?? 0)), s.extent, s.yaw)) { this.looked = undefined; return false; }
    this.looked = { at: s.center.clone(), grain: this.view.grain };
    this.zoomed(was);
    this.keepNear();
    this.note();
    return true;
  }

  /**
   * Looks at a thing, given by its box, from where it can be seen: as the map is tipped now, else from higher up, else from nearer by. The
   * eye never ends in the ground or a wall. Where nothing gives a free sight of it, at least the eye is free.
   */
  private frameClear(at: THREE.Vector3, extent: THREE.Vector3, yaw: number) {
    const size = extent.length(), up = new THREE.Vector3(0, 1, 0), camera = this.camera!, eye = camera.getWorldPosition(new THREE.Vector3()), back = this.view.keep(), own = this.view.frames;
    let hidden: (() => void) | undefined;
    for (const part of [1, .6, .35]) for (const pitch of [own, 1.2, .8, .5, .25, 0]) {
      if (pitch !== own && pitch >= Math.min(own, 1.3)) continue;
      back();
      this.view.frame(camera, at, Math.max(.3, size), pitch, part);
      const from = this.group.worldToLocal(eye.clone()), way = at.clone().sub(from);
      if (this.buried(from, .1)) continue;
      const met = this.sight(eye, way.clone().transformDirection(this.group.matrixWorld), false);
      // How far its own surface lies before its middle on this line. What is met sooner stands in front of it.
      const line = way.clone().normalize().applyAxisAngle(up, -yaw), deep = Math.min(...(["x", "y", "z"] as const).map(k => extent[k] / 2 / Math.max(1e-6, Math.abs(line[k]))));
      if (!met || met.distanceTo(from) > way.length() - deep - .1) return true;
      hidden ??= this.view.keep();
    }
    back();
    hidden?.();
    return !!hidden;
  }
  /** How many strokes this world was opened with: what came after was made in this visit. */
  private openedWith = 0;
  /** What they last came down to look at. */
  private lookedAt?: string;
  /** When they last came down to explore. */
  arrivedAt = -Infinity;
  /** Whether anything was built in this visit. */
  get worked() { return this.changes.length > 0 || this.strokes > this.openedWith; }
  /** How tall they stood as they went up to the map: crouched in a passage, they fit there again. */
  private leftTall = Infinity;
  /** Where Explore puts them down (arriving.ts), or nothing where there is no ground at all. */
  private arriveBy(h: THREE.Vector3, explore: boolean, floor = false) {
    const r = this.seenGround, high = r.boundsMm[4] / 1000, head = Math.min(this.lastHead?.y ?? 1.6, this.leftTall);
    const last = explore ? lastBuilt(r, this.changes.slice(0, this.cursor), this.openedWith) : undefined;
    const built = last && last.mark !== this.lookedAt ? last : undefined;
    const look = (x: number, z: number) => {
      if (this.stream && !this.stream.covered(x, z)) return { y: 0, good: 0 as const };
      // Where they stood before, also under a roof or in a cave; else from above.
      const same = !built && x === h.x && z === h.z ? this.footing(r, x, z, this.groundOffset + 0.4) : null;
      const clear = (y: number) => y > r.boundsMm[1] / 1000 && this.clearOfTrees(x, y, z, head) && this.fx.clear(x, y, z, head) && this.volumes.clear(x, y, z, head) &&
        this.displays.clear(x, y, z, head) && this.blockout.bodyClear(x, y, z, head) && this.eyeClear(r, x, y + head, z);
      if (same !== null && Math.abs(same - this.groundOffset) < 0.05 && clear(same)) return { y: same, good: 2 as const };
      if (floor) {
        const y = this.footing(r, x, z, this.groundOffset + 0.4);
        if (y !== null && Math.abs(y - this.groundOffset) < 0.25 && clear(y) && withinWalkArea(x * 1000, z * 1000, r.boundsMm[3])) return { y, good: 2 as const };
      }
      const y = this.footing(r, x, z, high);
      if (y === null || !clear(y)) return { y: 0, good: 0 as const };
      const level = ([[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]] as const).every(([dx, dz]) => {
        const beside = this.footing(r, x + dx, z + dz, y + 0.5);
        return beside !== null && Math.abs(beside - y) <= 0.45;
      });
      const soil = this.blockout.soil?.(x * 1000, z * 1000) ?? NaN, water = waterHeight(this.blockout.plan, x * 1000, z * 1000);
      // Not on a roof, not in the water, and with nothing between them and what they came to see.
      const open = !(Math.abs(soil / 1000 - y) > 0.6) && water / 1000 < y + 0.3;
      const sees = !built || [0.25, 0.5, 0.75].every((part) => {
        const far = Math.hypot(x - built.x, z - built.z), way = part * Math.max(0, 1 - built.reach / far);
        const u = x + (built.x - x) * way, v = z + (built.z - z) * way;
        return this.sample(r, Math.round(u * 1000), Math.round((y + head) * 1000), Math.round(v * 1000)) >= 0 && this.blockout.clear(u, y + head - 0.1, v, 0);
      });
      return { y, good: !floor && level && open && sees && withinWalkArea(x * 1000, z * 1000, r.boundsMm[3]) ? 2 as const : 1 as const };
    };
    const at = standAt(h, built, r.boundsMm[3] / 1000 - 0.6, look, this.inXR && !floor ? LOOK_MS.headset : LOOK_MS.page);
    if (at && last) this.lookedAt = last.mark;
    return at && { ...at, moved: at.x !== h.x || at.z !== h.z, yaw: built && facing(at, built) };
  }

  toggleView(fit = false, point?: THREE.Vector3, explore = false, afterChange?: () => void,
    building?:{table?:import("./overview.js").TableBounds;yaw?:number;back?:"same"|"near"}) {
    if(this.stream&&!this.stream.editing)return this.editStream?.();
    this.afterStudio=undefined;
    this.closeStudio();
    if (!this.camera || !this.ready) return this.refuse("Wait for the ground to finish.");
    const enter = fit || (!this.view.active && building?.yaw===undefined);
    if (!enter && this.team?.active) return this.refuse("End co-op to walk the landscape.");
    const h = point ?? this.lastHead;
    let level = this.groundOffset;
    const by = enter || !h || point ? undefined : building?.back==="same" ? { x: h.x, y: this.groundOffset, z: h.z, moved: false, yaw: undefined }
      : this.arriveBy(h, explore, !!building?.back);
    if (by) level = by.y;
    else if (!enter && h) {
      const r = this.recipe(),
        from = point ? point.y + 0.4 : r.boundsMm[4] / 1000;
      const floating = r.studio?.motion?.ground === false && !r.studio.motion.gravity;
      const y = this.footing(r, h.x, h.z, from) ?? (floating ? point?.y ?? 0 : null);
      if (
        y === null ||
        y <= r.boundsMm[1] / 1000 ||
        (point && !withinWalkArea(h.x*1000,h.z*1000,r.boundsMm[3])) ||
        !this.fx.clear(h.x,y,h.z,this.lastHead?.y??1.6) ||
        !this.volumes.clear(h.x,y,h.z,this.lastHead?.y??1.6) ||
        !this.displays.clear(h.x,y,h.z,this.lastHead?.y??1.6) ||
        !this.blockout.bodyClear(h.x, y, h.z, this.lastHead?.y ?? 1.6) ||
        !this.eyeClear(r, h.x, y + (this.lastHead?.y ?? 1.6), h.z) ||
        (point && !floating &&
          [
            [0.3, 0],
            [-0.3, 0],
            [0, 0.3],
            [0, -0.3],
          ].some(([x, z]) => {
            const nearby = this.footing(r, h.x + x, h.z + z, y + 0.5);
            return nearby === null || Math.abs(nearby - y) > 0.45;
          }))
      )
        return this.refuse(point ? "Choose open, level ground inside the walking area." : "There is no ground to stand on here.");
      level = y;
    }
    this.turning = "place";
    if (!this.view.active) this.leftTall = this.lively?.tall ?? Infinity;
    this.note();
    this.settle = null;
    this.walkingTarget = null;
    // Reframe without dropping an already chosen brush. Walk here deliberately releases it.
    const mode = this.mode, tool = this.blockout.tool, comments = this.pen.enabled;
    this.cancel();
    if (enter) this.exploring = false;
    const change = () => {
      this.kit.plantBody?.();
      this.resetMotion();
      const sizes=this.brushSizes(), was=this.view.active ? this.view.grain : undefined;
      if (enter) {
        if(building?.table)this.view.frameBuilding(this.camera!,building.table,this.inXR,typeof innerWidth==="number"&&innerWidth<=940,this.kit.head);
        else this.view.fit(this.camera!, !!this.renderer?.xr.isPresenting, this.kit.head);
        this.keepNear();
        if(was)this.zoomed(was);
        else if(sizes)this.useSizes(this.inHand.up(this.view.grain,sizes,this.firstBrushes(),this.brushFits));
        if (this.renderer?.xr.isPresenting) this.kit.controls.say("Grip to move the table · Spread grips to zoom · Walk to edit on foot");
      } else {
        this.blockout.cutaway(false);
        this.view.exit(level);
        this.keepNear();
        if(was && sizes)this.useSizes(this.inHand.down(was,sizes,usualBrushes));
        this.lastFoot = null;
        this.groundOffset = level;
      }
      this.switching = false;
      this.setMode(mode, tool, comments);
      this.placeSigns();
      this.note();
      this.kit.controls.add();
      afterChange?.();
    };
    if (this.kit.editView) this.kit.editView(change, point ? [point.x, point.z] : by && (by.moved || by.yaw !== undefined || building?.back) ? [by.x, by.z] : undefined, building?.yaw??by?.yaw);
    else change();
  }
  private markers?: ArrivalMarkers;
  private previewAt=0;
  arrival?: ArrivalCheck;
  checkEntrance(spawn=entrance(this.blockout.state.entities), h=1.8){
    const b=this.blockout, r=this.recipe();
    return checkArrival(spawn,{
      height:(x,z,floor)=>{
        if (r.studio?.motion?.ground === false) {
          const deck = this.groundBelow(r,x/1000,z/1000,floor === undefined ? r.boundsMm[4]/1000 : (floor+25)/1000);
          return deck !== null ? Math.round(1000 * deck) : !r.studio.motion.gravity ? floor ?? 0 : NaN;
        }
        const ground=b.soil!(x,z);
        if(floor===undefined)return ground;
        const low=r.boundsMm[1]/1000,y=b.floor(x/1000,z/1000,(floor+25)/1000,low);
        return y!==null && y>low ? Math.round(y*1000) : ground;
      },
      water:(x,z)=>waterHeight(b.plan,x,z),
      clear:(x,y,z)=>{
        if (!this.clearOfTrees(x / 1000, y / 1000, z / 1000, h)) return false;
        if(!this.fx.clear(x/1000,y/1000,z/1000,h)||!this.volumes.clear(x/1000,y/1000,z/1000,h)||!this.displays.clear(x/1000,y/1000,z/1000,h)||!b.bodyClear(x/1000,y/1000,z/1000,h)||!this.eyeClear(r,x/1000,y/1000+h,z/1000))return false;
        const feet=this.groundBelow(r,x/1000,z/1000,y/1000+STEP_UP,y/1000+SLAB_STEP);
        if(feet===null ? r.studio?.motion?.ground !== false || r.studio.motion.gravity !== 0 : Math.abs(feet-y/1000)>.15)return false;
        for(let dy=200;dy<2000;dy+=200)if(this.sample(r,x,y+dy,z)<0)return false;
        return true;
      },
    },r.boundsMm[3],r.boundsMm[1],r.boundsMm[4]);
  }
  editFeedback?: ReturnType<typeof editFeedback>;
  browsingEntities = false;
  previewEntrance(on:boolean) {
    if(this.browsingEntities===on)return;
    this.browsingEntities=on;
    this.showEntrance();
    this.note();
  }
  private showEntrance(draft?:Spawn){
    if(this.blockout.tool!=="spawn" && !this.browsingEntities){
      if(this.markers)this.markers.mesh.visible=false;
      this.arrival=undefined;
      return;
    }
    const now=performance.now();
    if(draft && this.previewAt && now-this.previewAt<65)return;
    this.previewAt=draft?now:0;
    const spawn=draft??entrance(this.blockout.state.entities);
    this.arrival=this.checkEntrance(spawn);
    (this.markers??=new ArrivalMarkers(this.group)).show(spawn,this.arrival,
      uxFixes.open && draft ? entrance(this.blockout.state.entities) : undefined);
  }
  testEntrance(){
    if(!this.ready||this.team?.active)return this.refuse("Finish editing and end co-op to test arrival.");
    const spawn=entrance(this.blockout.state.entities), check=this.checkEntrance(spawn,Math.max(this.lastHead?.y??1.6,1.8));
    if(!check.ok)return this.refuse(check.message);
    this.land(spawn, check);
  }

  inspectEntrance() {
    if (!this.recipe().studio?.entities?.length || this.checkEntrance().ok) return;
    this.panel = "entities";
    this.setMode("off", "spawn");
    this.kit.controls.say("Check the main entrance. " + this.arrival?.message);
  }

  arriving?: Arrival;
  /** Sets them down at the first of these places that passes the check every arrival passes. Nothing: none does. */
  arriveAt(places: Iterable<Spawn>): Spawn | undefined {
    const height = Math.max(this.lastHead?.y ?? 1.6, 1.8), { soil, terrain } = this.blockout;
    if (!this.ready || this.team?.active) return;
    // By the exact ground: far from where they stand now the drawn one is coarse.
    this.blockout.soil = terrain ?? soil;
    try {
      for (const spawn of places) {
        const check = this.checkEntrance(spawn, height);
        if (check.ok) { this.land(spawn, check); return spawn; }
      }
    } finally { this.blockout.soil = soil; }
    return;
  }
  /** A test's own steps leave Undo and Redo, if the world is again as it was: call it before the test, and what it gives back after. */
  undoMark(leaving = false) {
    const { root, cursor, strokes } = this, changes = [...this.changes];
    // Loading another preview resets the terrain redo tail and the point at
    // which this visit started. Keep those alongside the layout steps.
    const visit=leaving || typeof __forgePreview!=="undefined"&&__forgePreview ?
      {later:this.displayed.history.slice(strokes),openedWith:this.openedWith,others:this.due?.others??this.displayed.others??[]}:undefined;
    return () => {
      if (this.root !== root || this.strokes !== strokes + (this.displayed.others ? 0 : visit?.others.length ?? 0)) return;
      if(visit){
        const {line,others}=this.apart(this.recipe().edits,visit.others);
        if(others.length)this.displayed.others=others;
        this.requested=line.length;
        this.displayed.history=line.concat(visit.later);
        this.historyLength=this.displayed.history.length;
        this.openedWith=visit.openedWith;
      }
      this.changes.splice(0, Infinity, ...changes);
      this.cursor = cursor;
      this.kit.controls.add();
    };
  }
  arrivePublished(alreadyPlaced = false) {
    if (!alreadyPlaced && this.arriving?.land()) return;
    const spawn = entrance(this.blockout.state.entities);
    const height = Math.max(this.lastHead?.y ?? 1.6, 1.8);
    const saved = this.checkEntrance(spawn, height);
    if (saved.ok) {
      if (!alreadyPlaced) this.land(spawn, saved);
      return;
    }
    // Never change a signed recipe to repair a bad placement. Try the
    // original formation first, then a bounded set of nearby clear places.
    for (const [x, z] of [[0, 4000], [0, 0], [-6000, 4000], [6000, 4000], [0, -6000]]) {
      const candidate = { ...defaultEntrance, x, z };
      const check = this.checkEntrance(candidate, height);
      if (!check.count) continue;
      const clear = check.spots.filter(p => !p.issue);
      const safe = { ...check, spots: clear };
      this.kit.note("forge-arrival-fallback", { reason: saved.message, x: clear[0].x, z: clear[0].z });
      this.land(candidate, safe, alreadyPlaced);
      return;
    }
    this.kit.note("forge-arrival-fallback", { reason: saved.message, unavailable: true });
    this.kit.controls.say("No clear landing nearby. Choose another world from the menu.");
  }

  private land(spawn: Spawn, check: ArrivalCheck, recover = false) {
    const {x,y,z}=check.spots[0];
    this.setMode("off");
    this.turning="place";
    const enter=()=>{
      this.kit.plantBody?.();
      this.view.exit(y/1000);
      this.resetMotion();
      this.groundOffset=y/1000;
      this.settle=null;
      this.lastFoot=null;
      this.walkingTarget=null;
      this.blockout.cutaway(false);
      this.returnAbove=!this.published;
      this.exploring=!this.published;
      this.jobs.forget();
      this.switching=false;
      this.setMode("off");
      this.placeSigns();
      this.note();
      this.kit.controls.add();
    };
    const [first, ...places] = check.spots.map(p => ({
      position: [p.x / 1000, 0, p.z / 1000] as [number, number, number], yaw: spawn.yaw,
    }));
    if (this.kit.editView) this.kit.editView(enter, [x/1000, z/1000], spawn.yaw, recover ? { ...first, places } : undefined);
    else enter();
  }
  frameFloor(level:number){
    const b=this.blockout.selectedBlock;
    if(b&&this.camera)this.view.frameFloor(this.camera,b,level,this.inXR,innerWidth<=940,this.kit.head);
  }
  tiltView(){
    if(!this.view.active||!this.camera||this.renderer?.xr.isPresenting)return;
    // Round what is in the middle of the picture: from close by, a point further on would lie in the ground.
    const eye=this.camera.getWorldPosition(new THREE.Vector3()),ahead=this.camera.getWorldDirection(new THREE.Vector3()),hit=this.sight(eye,ahead);
    const at=hit?this.group.localToWorld(hit):ahead.multiplyScalar(2).add(eye),tip=this.view.inclination>.5?-1.4:.9;
    this.nearest=at.distanceTo(eye)/this.group.scale.x;
    this.stepView(part=>this.view.orbit(at,0,tip*part));
    this.kit.controls.add();
    this.note();
  }
  walkHere() {
    this.afterStudio=undefined;
    this.closeStudio();
    if (this.team?.active) return this.refuse("End co-op to walk the landscape.");
    if (!this.view.active || !this.ready) return;
    const on = !this.view.landing;
    this.setMode("off");
    this.view.landing = on;
    if (on) this.kit.controls.say("Point at open ground and tap or press the trigger.");
    this.note();
  }

  penColour() {
    (this.brush.material as THREE.MeshBasicMaterial).color.setHex(this.pen.color);
  }

  setMode(mode: Mode, tool: Tool | null = null, comments = false, oneRock = false, characters = false) {
    if(!characters)this.cast?.close();
    this.far?.close();
    this.blockout.penFace.cancel();
    this.blockout.fitOpening=this.blockout.shapeAct=undefined;
    if(this.covers)this.covers.selected=undefined;
    this.blockout.clearRoad();
    this.elevation.close();
    this.library?.reset();
    this.store?.reset();
    this.modelInHand?.drop();
    this.placing=undefined;
    this.closeStudio(false);
    this.cancel();
    this.landforms?.rocks.close();
    if(this.stream && (tool||comments||(!this.stream.editing&&mode!=="off")))return this.editStream?.();
    if (mode !== "off" || tool || comments || oneRock) this.exploring = false;
    if (!comments) {
      this.pen.close();
      if (this.panel === "comments") this.panel = "terrain";
    }
    else if (!this.pen.enabled) this.pen.open();
    this.blockout.alignment.reset();
    this.lastCoating=this.captureCoating();
    if(tool!=="plant"){this.blockout.pickPlant=false;this.blockout.specimen=undefined;}
    if(tool!=="land" || this.blockout.layer!=="river")this.blockout.pickedRock=undefined;
    if(tool!=="select")this.blockout.copy=undefined;
    this.browsingEntities=false;
    this.blockout.tool = tool;
    this.volumes.showSounds(tool==="zone");
    this.volumes.select(tool==="zone"?this.blockout.zoneSelection:"");
    this.displays.play(this.playing);
    this.volumes.play(this.playing);
    if (!tool || tool==="spawn") this.blockout.pick = null;
    this.showEntrance();
    this.blockout.highlight();
    this.view.landing = false;

    if (this.mode !== "off") {
      this.releaseSculptBrush?.();
      this.radii[this.mode] = this.radiusM;
      this.lastBrush=this.captureBrush();
    }
    if (mode !== "off") {
      const table = this.radii[mode]===undefined && this.view.active && !this.sizeHeld ? this.firstBrushes() : undefined;
      // Nobody has chosen a height before the first brush of all.
      if(table && !Object.keys(this.radii).length)this.profile.height=Math.max(this.profile.height,table.height!);
      this.radiusM = this.radii[mode] ?? (table ?? usualBrushes)[mode]!;
    }
    this.mode = mode;
    // While sculpting, the terrain means "fire": a headset's trigger on it is the Forge's, not a step to where it points.
    this.means?.done();
    this.means =
      !this.editing && !this.view.active && !oneRock
        ? null
        : this.kit.controls.means([
            {
              meaning: "fire",
              says: characters ? "Characters" : oneRock ? "One rock" : this.pen.enabled ? "Comment" : tool ? tool[0].toUpperCase() + tool.slice(1) : mode === "off" ? "Explore" : mode === "add" ? "Add ground" : mode === "erode" ? "Erode" : mode==="smooth" ? "Smooth" : this.volume ? "Dig" : "Lower ground",
              things: [this.inputSurface],
            },
          ]);
    (this.brush.material as THREE.MeshBasicMaterial).color.set(brushColor(mode));
    if(this.pen.enabled) this.penColour();
    if (mode === "off") this.brush.visible = false;
    this.note();
  }

  resize(by: number): void {
    const b=this.blockout;
    if(b.tool==="effect"&&this.fx.current.kind==="Paint"){
     const w=Math.max(100,Math.min(32000,this.fx.current.w+Math.round(by*2000)));
     if(this.fx.selected<0){this.fx.draft.w=w;this.kit.controls.add();}
     else if(this.ready){const effects=structuredClone(this.fx.list);effects[this.fx.selected].w=w;void this.change({...b.state,effects}).catch(e=>this.refuse(e.message));}
     if(this.brush.visible)this.brush.scale.setScalar(w/2000);
     return;
    }
    if(by && b.tool==="land" && b.layer==="river" && b.riverMode==="rock")return;
    const r=b.tool==="land"?b.radius/1000:b.tool==="plant"?b.plantRadius/1000:this.radiusM;
    if(Math.abs(by)===.25) by*=Math.max(1,Math.floor(r/4));
    if(b.tool==="land"){
      if(b.roadActive)b.roadRadius=Math.max(250,Math.min(12000,b.roadRadius+by*1000));
      else if(b.layer==="forest")b.forestRadius=Math.max(2000,Math.min(LIMITS.radiusMm,b.forestRadius+by*2000));
      else if(b.layer==="river" && b.riverMode==="layer") b.ribbonRadius=Math.max(250,Math.min(LIMITS.radiusMm,b.ribbonRadius+by*1000));
      else b.landRadius=Math.max(250,Math.min(LIMITS.radiusMm,b.landRadius+by*1000));
    }else if(b.tool==="plant")b.plantRadius=Math.max(250,Math.min(LIMITS.radiusMm,b.plantRadius+by*1000));
    else this.radiusM = Math.max(BRUSH_MIN_M, Math.min(LIMITS.radiusMm/1000, Math.round((this.radiusM + by) * 4) / 4));
    // Reuse the last terrain contact while a stationary pointer operates the inspector.
    if (this.resizable() && !this.busyDrawing) {
      const at=this.brush.visible ? this.brush.position : this.previewPoint();
      this.showBrush(at);
    }
    this.note();
    this.kit.controls.add();
  }

  private previewPoint() {
    const point = new THREE.Vector3();
    if (!this.view.active) {
      // On foot the map centre may be out of sight. Aim ahead of the user
      // without moving their camera or casting a ray through the wrist UI.
      if (!this.camera || !this.kit.head) return null;
      viewCentre(this.camera,undefined,point);
      point.y = 0;
      point.normalize().multiplyScalar(3).add(this.kit.head);
    }
    const ground=this.blockout.soil?.(Math.round(point.x*1000),Math.round(point.z*1000));
    if (ground === undefined || !Number.isFinite(ground)) return null;
    point.y = ground/1000;
    return point;
  }

  private framedXR?: boolean;
  tableReady(xr: boolean) {
    return this.group.visible && this.view.active && this.framedXR === xr;
  }

  /** The clocks of a picture's graphics time. With trees in the water they start before the mirror is drawn; asked again by the main picture, they go on. */
  private clockStarts(renderer:THREE.WebGLRenderer,camera:THREE.Camera){
    if(this.frameProbe && renderer.xr.enabled && camera===renderer.xr.getCamera() && !this.kit.editingBlocked?.(true) && !this.kit.crossingActive?.())
      this.frameProbe.begin(renderer.getContext(),performance.now());
    // A local test samples the picture's GPU time, four queries a second at most.
    if(this.sceneFrame ? (renderer.xr.isPresenting ? renderer.xr.enabled && camera===renderer.xr.getCamera() : !renderer.getRenderTarget()) :
      this.benchmarkFrame && renderer.xr.enabled && camera===renderer.xr.getCamera())
      this.testClock.gpu.begin(renderer.getContext(),performance.now());
  }
  /** What a speed test counts for one picture: the main one, and the one in the water that was drawn for it. */
  private drawnIn(renderer:THREE.WebGLRenderer){
    const {calls,triangles}=renderer.info.render,plane=this.surroundings?.plane;
    this.testClock.saw(!!plane?.count);
    return {calls:calls+(plane?.calls??0),triangles:triangles+(plane?.triangles??0)};
  }

  /** The renderer and camera, as the frame is drawn (the kit hands them to the scene). */
  watch(blank: boolean): void {
    // Even on a very slow build, never reveal a partially loaded 1:1 landscape.
    if (blank) this.group.visible = false;
    // Known before the first picture too: behind the stars of an arrival nothing of the world is drawn yet.
    this.renderer ??= this.kit.drawnWith?.renderer ?? null;
    this.renderer?.domElement?.addEventListener("webglcontextrestored", () => this.terrainBatches.contextRestored());
    this.camera ??= this.kit.drawnWith?.camera ?? null;
    let lastXR = false;
    const after = this.kit.scene.onAfterRender;
    this.kit.scene.onAfterRender = (...args) => {
      this.stereoDraw?.end();
      this.roomView.end();
      const xr=args[0].xr;
      if(typeof __forgePreview!=="undefined"&&__forgePreview)this.previewPass?.after(this);
      if(xr.isPresenting && xr.enabled && args[2]===xr.getCamera() && this.playing && this.group.visible) {
        const now=performance.now(), session=xr.getSession();
        const standing=this.ready && !this.settling;
        if(!questBudget)this.frameBudget.frame(now,session?.frameRate,standing);
        else {
          const playing=standing && !this.transitioning && !this.view.active && !this.busyDrawing &&
            !this.frameProbe && !this.benchmarkFrame && !this.sceneFrame && !this.standingTest &&
            !document.hidden && session?.visibilityState==="visible" &&
            !this.kit.crossingActive?.() && !this.kit.editingBlocked?.(true);
          this.frameBudget.frame(now,session?.frameRate,playing,now-this.testClock.started(now),session);
        }
      }
      if(this.sceneFrame && (xr.isPresenting ? xr.enabled && args[2]===xr.getCamera() : !args[0].getRenderTarget())) {
        const {calls,triangles}=this.drawnIn(args[0]), now=performance.now();
        this.testClock.gpu.end();
        this.sceneFrame(this.testClock.started(now),calls,triangles,this.testClock.work(now));
      }
      if(this.benchmarkFrame && args[0].xr.enabled && args[2]===args[0].xr.getCamera()) {
        const {calls,triangles}=this.drawnIn(args[0]), now=performance.now();
        this.testClock.gpu.end();
        this.benchmarkFrame(this.testClock.started(now),calls,triangles,this.testClock.work(now));
      }
      if(this.frameProbe && args[0].xr.enabled && args[2]===args[0].xr.getCamera())
        this.frameProbe.end(performance.now(),this.performancePlace);
      if (args[0].xr.isPresenting ? args[0].xr.enabled && args[2]===args[0].xr.getCamera() : !args[0].getRenderTarget())
        {this.strokeClock.frame(performance.now());this.lookAhead(performance.now());}
      this.elevation.after();
      this.previewMode.end(this.kit.scene, this.blockout.water);
      this.blockout.coatings.shade.probes.end();
      this.terrainBatches.end();
      this.floorCover.restore();
      this.visibility.end(this.group);
      after.apply(this.kit.scene, args);
      if(args[0].xr.isPresenting || !args[0].getRenderTarget()){
        this.preparing?.frame();
        this.landingStage?.frame();
        this.breathing.shift()?.();
      }
      if(this.pen.enabled) this.pen.capture(args[0]);
    };
    this.kit.scene.onBeforeRender = (renderer, _scene, camera) => {
      this.stereoDraw?.end();
      this.roomView.end();
      this.clockStarts(renderer,camera);
      // Ahead of the choice of what is in view: a shadow's cause can stand behind the viewer.
      if(this.ready && this.group.visible && (renderer.xr.isPresenting ? camera===renderer.xr.getCamera() : !renderer.getRenderTarget()))
        this.blockout.coatings.shade.rooms.sharpen(renderer,this.kit.scene,this.blockout,this.fx,this.localEye,this.group);
      const preview = this.previewMode.mode !== "game" && this.group.visible && !this.playing &&
        !this.bench?.active && (renderer.xr.isPresenting || !renderer.getRenderTarget());
      this.torch.undo(renderer);
      this.blockout.atmosphere.before(renderer,this.view.active || preview);
      this.torch.before(renderer,camera,this.kit.lamps,torchAir(this.blockout),this.ready && this.group.visible && !preview && !this.view.active,
        renderer.xr.isPresenting ? camera===renderer.xr.getCamera() : !renderer.getRenderTarget(),this.torchEnds,this.torchStands,isPhoto(camera));
      if (this.group.visible) {
        const sky=this.blockout.atmosphere;
        const frustum=this.visibility.begin(this.group, camera, this.tiles && !preview ? sky.terrainDepth() : Infinity);
        if(this.blockout.floorVolume)this.floorCover.hide(this.blockout.floorVolume,this.meshes.values());
        this.terrainBatches.begin(this.group,this.tiles && sky.terrainShadowsCached() ? frustum : undefined,
          this.playing && !this.view.active && renderer.xr.isPresenting && camera===renderer.xr.getCamera() ? renderer.xr.getCamera() : undefined);
      }
      if (preview) this.previewMode.begin(this.kit.scene, this.group, this.blockout.water, this.previewExclusions());
      if(this.elevation.active)this.elevation.before();
      this.renderer = renderer;
      // Never steer the editor from a reflection probe or thumbnail pass.
      if(renderer.xr.isPresenting ? camera!==renderer.xr.getCamera() : !!renderer.getRenderTarget())return;
      this.camera = camera;
      if (renderer.xr.isPresenting) keepsRig(camera);
      if (this.away) camera.getWorldPosition(this.shroud.position);
      const rooms = this.blockout.coatings.shade.rooms;
      // Models and people find where they are in the world by this, whether or not a room is lit.
      rooms.uniforms.fgRoomInverse.value.copy(this.group.matrixWorld).invert();
      if (rooms.running) {
        if (preview || (this.bench?.active && !rooms.testing)) rooms.uniforms.fgRoomIndirect.value = rooms.uniforms.fgRoomOn.value = false;
        // While somebody edits, new walls wait for a free moment. A lamp in the hand doesn't: the walls would no longer know it, and be lit right through.
        else if ((this.ready && !this.refining && !this.busyDrawing && !this.fx.stroke || rooms.stands(this.blockout)) && this.group.visible)
          rooms.render(this.blockout, this.fx, this.viewOnMap ? this.editorEye.target : this.localEye, this.group);
      }
      if(rooms.place.ready)(this.heldLight??=new HeldLight()).follow(rooms.place,this.blockout.roomFill,this.localEye,camera.getWorldDirection(this.heldLooks),this.group);
      else this.heldLight?.rest();
      if(typeof __forgePreview!=="undefined"&&__forgePreview)this.previewPass?.before(this);
      updateProbes(this.previewMode,this.blockout,this.group,camera,this.playing,!!this.bench?.active,this.focus,this.swaps,renderer,this.fx);
      this.blockout.coatings.shade.programs.follow({renderer,scene:this.kit.scene,camera},!this.blockout.coatings.fine?.preparing);
      // Last of all, when captures and batches have had the whole world.
      if(this.ready && this.group.visible && !preview && !this.view.active && !this.viewOnMap)this.roomView.begin(renderer,this.kit.scene,this.group,camera,this.blockout,
        this.busyDrawing||this.settling||this.previews.size||this.fx.stroke?undefined:this.recipe());
      if(this.stereoDraw){
        if(renderer.xr.isPresenting&&renderer.xr.enabled&&this.playing&&this.ready&&this.group.visible&&
           !preview&&!this.view.active&&!this.viewOnMap&&!this.busyDrawing&&!this.transitioning&&!this.kit.scene.overrideMaterial)
          this.stereoDraw.begin(this.group,camera,renderer.shadowMap.enabled&&
            (renderer.shadowMap.autoUpdate||renderer.shadowMap.needsUpdate));
        else this.stereoDraw.clear();
      }
      // Frame the model only once the visitor's camera is in place. A deferred VR grant
      // may come after the desktop frame. Refit on that transition, never on head motion.
      const xr = this.inXR;
      if ((!blank && lastXR === xr) || this.published || !this.ready) return;
      const refit = this.view.active && lastXR !== xr;
      lastXR = xr;
      if (!blank && !refit) return;
      blank = false;
      if (this.playing) return;
      this.view.fit(camera, xr, this.kit.head);
      this.framedXR = xr;
      this.group.visible = true;
      this.setMode(this.mode, this.blockout.tool, this.pen.enabled);
      this.placeSigns();
      this.note();
      this.kit.controls.add();
    };
  }

  /** A desk: while sculpting, a drag on the terrain is the Forge's, and nothing of the kit's (no turn, no step). */
  listenDesk(): void {
    // Escape is consumed by the browser under pointer lock. Change ownership
    // before the kit's lock listener decides whether to open the system menu.
    let locked=false;
    document.addEventListener("pointerlockchange",()=>{
      const was=locked;
      locked=document.pointerLockElement===this.renderer?.domElement;
      if(was&&!locked&&this.exploring&&!this.kit.editorCovered?.()&&!this.kit.closeDialogue?.())this.explore(false);
    },true);
    addEventListener("keydown",e=>{
      if(this.inXR||e.defaultPrevented||this.kit.editorCovered?.()||e.isComposing||
         e.ctrlKey||e.metaKey||e.altKey||forField(e))return;
      if(document.querySelector('[aria-label="Forge worlds"]:not([hidden])'))return;
      if(e.code!=="F2"&&!(e.code==="Escape"&&this.exploring))return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if(e.code==="Escape"&&this.kit.closeDialogue?.())return;
      if(!e.repeat)this.explore(!this.exploring);
    },true);
    const handles=this.handles;
    addEventListener("keydown",e=>{
      if(e.code==="Escape"&&handles.dragging){
        e.preventDefault();e.stopImmediatePropagation();handles.cancel();
        return;
      }
      if(e.code==="Escape"&&!e.defaultPrevented&&!this.kit.editorCovered?.()&&this.steers?.kept&&!forField(e)){
        e.preventDefault();e.stopImmediatePropagation();this.steers.keep(undefined);
      }
    },true);
    // All screen pointers share the "mouse" hand. Only the finger that started a stroke owns it.
    let owner:number|undefined;
    const abandon=(id:number)=>{
      if(tap?.id===id)tap=undefined;
      if(owner!==id)return;
      owner=undefined;
      if(this.hand==="mouse")this.cancel();
    };
    // After a release this comes too, and finds nothing left to end. Without one, nothing goes on by itself.
    addEventListener("lostpointercapture",e=>{
      abandon(e.pointerId);
      handles.end(e.pointerId,true);
      this.steers?.up(e.pointerId);
      editorPointers.delete(e.pointerId);
      if(!fingers.delete(e.pointerId))return;
      if(fingers.size)take();
      else{
        panning=orbiting=false;
        if(this.view.active)this.note();
      }
    },true);
    const pointer = new THREE.Vector2();
    const aim = (e: Pick<MouseEvent,"clientX"|"clientY">): THREE.Vector3 | null => {
      const canvas = this.renderer?.domElement;
      if (!canvas || !this.camera) return null;
      const box = canvas.getBoundingClientRect();
      pointer.set(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1);
      this.ray.setFromCamera(pointer, this.camera);
      return this.hit(this.ray.ray.origin.clone(), this.ray.ray.direction.clone());
    };
    const fingers = new Map<number, THREE.Vector2>();
    // A tap may be the start of a pinch. Wait for release before an instantaneous action.
    let tap: { id: number; x: number; y: number; landing: boolean; placing: Forge["placing"] } | undefined;
    const cast = (p: Pick<PointerEvent,"clientX"|"clientY">) => {
      const box=this.renderer!.domElement.getBoundingClientRect();
      pointer.set(2*(p.clientX-box.left)/box.width-1,1-2*(p.clientY-box.top)/box.height);
      this.ray.setFromCamera(pointer,this.camera!);
      return this.ray.ray;
    };
    const plane = (p: THREE.Vector2, deep = 2) => {
      const box = this.renderer!.domElement.getBoundingClientRect();
      pointer.set((2 * (p.x - box.left)) / box.width - 1, 1 - (2 * (p.y - box.top)) / box.height);
      this.ray.setFromCamera(pointer, this.camera!);
      const { origin, direction } = this.ray.ray;
      const front = this.camera!.getWorldDirection(new THREE.Vector3());
      return origin.clone().addScaledVector(direction, deep / front.dot(direction));
    };
    /** How deep in the picture what the hand took lies: it stays under the hand. */
    let deep = 2;
    const middleOf = (a: THREE.Vector2, b?: THREE.Vector2) => b ? a.clone().lerp(b, 0.5) : a;
    const take = () => {
      const [a, b] = [...fingers.values()];
      if (!a) return;
      const p = middleOf(a, b), at = anchor({ clientX: p.x, clientY: p.y });
      deep = Math.min(40, Math.max(.01, at.sub(this.camera!.getWorldPosition(new THREE.Vector3())).dot(this.camera!.getWorldDirection(new THREE.Vector3()))));
    };
    const gesture = () => {
      const [a, b] = [...fingers.values()];
      return {
        center: plane(middleOf(a, b), deep),
        span: b ? Math.max(12, a.distanceTo(b)) : 1,
        angle: b ? Math.atan2(b.y - a.y, b.x - a.x) : 0,
      };
    };
    let panning = false, orbiting=false, spacePan=false;
    addEventListener("keyup", e => { if (e.code === "Space") spacePan = false; }, true);
    addEventListener("blur", () => { spacePan = false; });
    const pivot=new THREE.Vector3();
    const anchor=(e:Pick<MouseEvent,"clientX"|"clientY">)=>{
      const {origin,direction}=cast(e),at=this.sight(origin,direction);
      this.nearest=at?at.distanceTo(this.group.worldToLocal(origin.clone())):Infinity;
      return at?this.group.localToWorld(at):plane(new THREE.Vector2(e.clientX,e.clientY));
    };
    const eye=new THREE.Vector3();
    addEventListener("contextmenu",e=>{if(mine(e)&&this.view.active)e.preventDefault();},true);
    addEventListener("dblclick",e=>{
      // The first of the two presses chose the model. A double press on one of its arrows isn't one on the model.
      if(mine(e)&&e.button===0&&!this.bench?.active&&this.blockout.selectedCopy&&!this.handles.hovering&&aim(e)&&this.blockout.overModel&&editChosen(this)){
        e.stopPropagation();e.preventDefault();return;
      }
      if(!mine(e)||this.bench?.active||!this.view.active||this.editing||this.view.landing||e.button!==0)return;
      e.stopPropagation(); e.preventDefault();
      // Two short drags in a row aren't a wish to walk.
      if(this.steers?.kept)return;
      // Nor with a drawing tool in hand. There the second press closes an outline.
      if(roundShapes.open&&(this.blockout.penFace.kept||this.blockout.penFace.selected)){
        if(this.blockout.penFace.unclosed>2)this.closeOutline();
        return;
      }
      const at=aim(e);
      if(at)this.toggleView(false,at);
    },true);
    const editorPointers = new Set<number>();
    const mine = (e: Event) =>
      !this.shut && !this.kit.editorCovered?.() && (this.editing || this.view.active) && !this.renderer?.xr.isPresenting && e.target === this.renderer?.domElement;
    // The click that gives the view the mouse uses what was under the dot as it was pressed, as every click after it does.
    const middle = new THREE.Vector2();
    let first: { target?: THREE.Object3D; at: number } | undefined;
    document.addEventListener("pointerlockchange", () => {
      const took = first;
      first = undefined;
      if (took && document.pointerLockElement === this.renderer?.domElement && performance.now() - took.at < 1000 && !this.inXR && !this.switching)
        this.displays.click(took.target);
    });
    tapStays(window, () => this.renderer?.domElement);
    addEventListener(
      "pointerdown",
      (e) => {
        // Also where the other finger is on a button.
        tap = undefined;
        // A character's replies are up: the click is theirs, and what stands behind them is left alone.
        if(this.playing && this.camera && !this.inXR && !this.switching && !repliesUp() && !this.kit.editorCovered?.() &&
            e.button===0 && e.target===this.renderer?.domElement && this.displays.signals.holdMask){
          const canvas=this.renderer!.domElement;
          const rect=canvas.getBoundingClientRect();
          const point=new THREE.Vector2();
          if(document.pointerLockElement!==canvas)point.set((e.clientX-rect.left)*2/rect.width-1,1-(e.clientY-rect.top)*2/rect.height);
          this.ray.setFromCamera(point,this.camera);
          if(this.displays.pointerHold(this.ray,e.pointerId)){
            this.pressMeant=true;
            this.holdPointers.add(e.pointerId);
            canvas.setPointerCapture(e.pointerId);
            e.preventDefault(); e.stopPropagation();
            return;
          }
        }
        if (this.playing && this.camera && !this.inXR && !this.switching && !repliesUp() && e.button === 0 && e.pointerType === "mouse" && e.target === this.renderer?.domElement) {
          this.ray.setFromCamera(middle, this.camera);
          const target = this.kit.editorCovered?.() ? undefined : this.displays.clicked(this.ray);
          this.pressMeant = !!target;
          if (document.pointerLockElement === this.renderer!.domElement) this.displays.click(target);
          else first = { target, at: performance.now() };
        }
        if (!mine(e))return;
        const orbit=this.view.active&&(e.button===2||e.button===0&&e.shiftKey&&!this.blockout.penFace.shifts);
        const pan=this.view.active&&(e.button===1 || spacePan && e.button===0);
        if (e.button !== 0&&!orbit&&!pan) return;
        e.preventDefault();
        e.stopPropagation();
        editorPointers.add(e.pointerId);
        this.renderer!.domElement.setPointerCapture(e.pointerId);
        if(handles.dragging){handles.cancel();return;}
        this.blockout.copying=freeShapes.open&&this.blockout.building&&(e.ctrlKey||e.metaKey);
        if(!pan&&!orbit&&!fingers.size&&this.steers?.down(e)){this.brush.visible=false;return;}
        // Shift is also fine movement. Orbit only when the primary press misses the handles.
        if(!pan&&e.button===0&&!fingers.size&&this.camera&&handles.visible){
          this.syncHandles();
          if(this.turnOrMove(cast(e),e.pointerId,true)){
            this.view.stopArrival();
            this.brush.visible=false;
            return;
          }
        }
        if (this.bench?.active && this.camera) {
          plane(new THREE.Vector2(e.clientX, e.clientY));
          this.bench.down(e,this.ray,pan);
          return;
        }
        if (this.view.active && this.camera) {
          fingers.set(e.pointerId, new THREE.Vector2(e.clientX, e.clientY));
          if (orbit||pan||fingers.size > 1 || (!this.editing && !this.view.landing)) {
            orbiting=orbit&&fingers.size===1;
            if(orbiting)pivot.copy(anchor(e));
            else take();
            this.cancel();
            panning = true;
            this.brush.visible = false;
            return;
          }
          if (this.view.landing && e.pointerType!=="touch") {
            const hit = aim(e);
            if (hit) this.toggleView(false, hit);
            else this.refuse("Choose a spot on the model.");
            return;
          }
        }
        if (this.hand==="mouse" && owner!==undefined && owner!==e.pointerId) return;
        if (e.pointerType==="touch" && (this.view.landing || this.placing ||
            this.blockout.tool==="select" && !this.blockout.penFace.mode && this.blockout.fitOpening?.preview)) {
          if (e.isPrimary) tap = { id:e.pointerId, x:e.clientX, y:e.clientY, landing:this.view.landing, placing:this.placing };
          return;
        }
        this.blockout.penFace.even=e.shiftKey;
        this.blockout.penFace.touch=e.pointerType==="touch";
        const at = aim(e);
        // A brush is chosen: a press on the view is a stroke, or is told why it isn't (never a walk, never nothing).
        e.stopPropagation();
        if (this.takeEffect(at)) return;
        if (!at) return this.refuse(this.noSpot);
        owner=e.pointerId;
        this.begin(at, "mouse");
      },
      { capture: true },
    );
    addEventListener(
      "pointermove",
      (e) => {
        if (tap?.id===e.pointerId && Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>10) tap = undefined;
        if (!mine(e)) return;
        if(handles.dragging){
          if(handles.owns(e.pointerId)&&this.camera){
            e.stopPropagation();
            handles.move(cast(e),e.pointerId,e.shiftKey);
          }
          return;
        }
        if(!fingers.size&&this.hand!=="mouse"&&this.steers?.over(e)){e.stopPropagation();this.brush.visible=false;return;}
        if(handles.visible&&!e.buttons&&this.camera&&!fingers.size){
          if(this.turnOrMove(cast(e),e.pointerId)){this.brush.visible=false;return;}
        }
        if (this.bench?.active) {
          if(this.bench.brushPointer===e.pointerId && this.camera){
            plane(new THREE.Vector2(e.clientX,e.clientY));
            return this.bench.dragPaint?.(this.ray,e.shiftKey);
          }
          if(this.bench.transform.mouse===e.pointerId && this.camera){
            plane(new THREE.Vector2(e.clientX,e.clientY));
            return this.bench.movePart(e.pointerId,this.ray.ray,e.shiftKey);
          }
          if (this.bench.edit.active(e.pointerId) && this.camera) {
            plane(new THREE.Vector2(e.clientX,e.clientY));
            this.bench.edit.move(e.pointerId,this.ray.ray,e.shiftKey);
          }
          return this.bench.move(e);
        }
        const p = fingers.get(e.pointerId);
        if (p && this.view.active && this.camera) {
          e.stopPropagation();
          if(orbiting){
            const turn=(e.clientX-p.x)*.007,tip=(p.y-e.clientY)*.006;
            this.stepView(part=>this.view.orbit(pivot,turn*part,tip*part));
            p.set(e.clientX,e.clientY);
            return;
          }
          const prev = gesture();
          p.set(e.clientX, e.clientY);
          if (panning) {
            const next = gesture(), ratio = next.span / prev.span;
            this.stepView(part=>this.view.drag(prev.center, prev.center.clone().lerp(next.center,part), (next.angle - prev.angle)*part));
            if (ratio !== 1) deep *= this.zoomView(this.camera.getWorldPosition(eye), next.center, ratio);
            return;
          }
        }
        if (this.hand==="mouse" && owner!==e.pointerId) return;
        this.blockout.penFace.even=e.shiftKey;
        const at = aim(e);
        this.showBrush(at);
        if (this.hand !== "mouse") return;
        e.stopPropagation();
        if (at) this.extend(at);
        else if (this.pen.enabled) this.pen.end();
      },
      { capture: true },
    );
    const release = (e: PointerEvent) => {
      if(handles.owns(e.pointerId)){
        this.syncHandles();
        handles.end(e.pointerId,e.type==="pointercancel"||!!this.kit.editorCovered?.());
      }
      this.steers?.up(e.pointerId);
      this.bench?.release(e.pointerId,e.type==="pointercancel");
      // Touchscreens also capture ordinary taps implicitly. Only consume editor gestures.
      if (editorPointers.delete(e.pointerId)) e.stopPropagation();
      if (fingers.delete(e.pointerId)) e.stopPropagation();
      if (!fingers.size) {
        panning = orbiting = false;
        if (this.view.active) this.note();
      }
    };
    addEventListener(
      "pointerup",
      (e) => {
        release(e);
        if (tap?.id===e.pointerId) {
          const t=tap;
          tap=undefined;
          if (!mine(e) || Math.hypot(e.clientX-t.x,e.clientY-t.y)>10 || t.landing!==this.view.landing ||
              t.placing!==this.placing || !(t.landing || t.placing || this.blockout.fitOpening?.preview)) return;
          const at = aim({clientX:t.x,clientY:t.y});
          if (!at) return this.refuse(t.landing || t.placing ? "Choose a spot on the model." : "Point at a wall of a room.");
          if (t.landing) {this.toggleView(false,at);return;}
          owner=e.pointerId;
          this.begin(at, "mouse");
        }
        if(owner!==e.pointerId)return;
        owner=undefined;
        if (this.hand !== "mouse") return;
        e.stopPropagation();
        const over=(this.blockout.penFace.drawing||this.cast?.dragging) && document.elementFromPoint(e.clientX,e.clientY);
        if (this.kit.editorCovered?.() || (over && over!==this.renderer?.domElement)) this.cancel();
        else {
          if(this.blockout.penFace.drawing||this.cast?.dragging){const at=aim(e);if(at)this.extend(at);}
          void this.end();
        }
      },
      { capture: true },
    );
    addEventListener(
      "pointercancel",
      (e) => {
        release(e);
        abandon(e.pointerId);
      },
      { capture: true },
    );
    const interrupt = () => {
      if(this.bench?.brushPointer!==undefined)this.bench.release(this.bench.brushPointer,true);
      this.bench?.edit.end(undefined,true);
      this.bench?.finishTransform(true);
      editorPointers.clear();
      owner=undefined;
      this.steers?.up();
      fingers.clear();
      tap = undefined;
      panning = orbiting = false;
      this.cancel();
    };
    addEventListener("blur",interrupt);
    document.addEventListener("visibilitychange",()=>{if(document.hidden && editorPointers.size)interrupt();});
    const scroll=new ScrollKind();
    /** What two fingers do now, and whether they began over the map. */
    let sliding:Steer|undefined,ours=false;
    addEventListener(
      "wheel",
      (e) => {
        const touchpad=scroll.told(e)==="touchpad",above=(this.view.active||!!this.bench?.active)&&!this.inXR;
        if(scroll.fresh)ours=mine(e);
        if(e.ctrlKey||scroll.fresh)sliding=undefined;
        if(handles.dragging){e.preventDefault();return;}
        // Beside the map a spread that misses it by a little would enlarge the whole page. A wheel with Ctrl held still does.
        if(above&&!mine(e)&&spreads(e)){e.preventDefault();return;}
        // Two fingers on a touchpad turn the view, and with Space held they move it. With Shift, and for a peak, they stay a wheel.
        // They belong to where they began: over a panel they go on turning, and a list that runs out under them turns nothing.
        if(touchpad&&fingersTurn()&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey&&above&&
            !(this.landforms?.peak&&this.hand==="mouse")&&!this.switching&&!this.kit.editorCovered?.()&&(ours||mine(e))){
          e.preventDefault();
          e.stopPropagation();
          // Nothing turns under a stroke.
          if(!ours||this.hand==="mouse"||this.building!==null||fingers.size)return;
          const kind=spacePan?"move":"turn";
          if(sliding!==kind){sliding=kind;this.steering.begin();}
          this.steering.by(kind,-e.deltaX,-e.deltaY);
          return;
        }
        // Two fingers spread on a touchpad come as a wheel with Ctrl: a hundredth of its way is a hundredth larger. Over the map that
        // is never the page's zoom. A real wheel turned with Ctrl held counts as without it. On foot, and with a wheel over menus, it stays the browser's.
        const pinch = e.ctrlKey && (this.view.active || !!this.bench?.active), turn = pinch ? THREE.MathUtils.clamp(e.deltaY, -15, 15) / .15 : e.deltaY;
        if (!mine(e) || (e.ctrlKey && !pinch) || e.metaKey || e.altKey || !e.deltaY ||
            (!this.view.active && this.mode === "off" && this.blockout.tool!=="land" && this.blockout.tool!=="plant")) return;
        e.preventDefault();
        e.stopPropagation();
        if (this.landforms?.peak && this.hand==="mouse") {
          if (!pinch) this.landforms.peak.turn(e.deltaY<0 ? 1 : -1);
          return;
        }
        if (e.shiftKey && this.resizable()) return this.resize(e.deltaY < 0 ? 0.25 : -0.25);
        if (this.bench?.active) return this.bench.wheel(turn);
        if (this.building !== null) return;
        if (this.view.active && this.camera) {
          const at = anchor(e);
          this.zoomView(this.camera.getWorldPosition(eye), at, Math.exp(-turn * 0.0015));
          if (this.brush.visible) this.showBrush(aim(e));
          this.note();
          return;
        }
        this.resize(e.deltaY < 0 ? 0.25 : -0.25);
      },
      { capture: true, passive: false },
    );
    addEventListener("keydown", (e) => {
      const target = e.composedPath()[0];
      if (this.kit.editorCovered?.() || e.defaultPrevented || forField(e)) return;
      if(e.code==="KeyR" && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && this.turnable?.turn(e.shiftKey?-1:1)){
        this.turnable?.turn(0);
        e.preventDefault();
        return;
      }
      if (e.code === "Space" && this.view.active && !this.inXR && !this.playing && !this.switching &&
          !e.ctrlKey && !e.metaKey && !e.altKey && !e.isComposing &&
          !(target instanceof HTMLElement && target.closest("button,[role=button]"))) {
        if (!e.repeat) spacePan = true;
        e.preventDefault();
        return;
      }
      // Quiet HUD worlds own their keys. Delegate to the one kit jump, including its landing and sounds.
      if (e.code === "Space" && !this.heldAway(e) && (this.playing && !this.editing || this.lively) && !this.view.active &&
          !this.switching && !this.hand && !(target instanceof HTMLElement && target.closest("button,[role=button]"))) {
        e.preventDefault();
        if (!e.repeat) this.kit.controls.run("jump");
        return;
      }
      if(this.view.active&&!this.editing&&!e.repeat&&e.code==="KeyT"&&this.camera&&!e.metaKey&&!e.ctrlKey){
        this.tiltView();return;
      }
      if(e.code==="KeyF"&&this.view.active&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!this.inXR&&!this.playing){
        e.preventDefault();
        this.kit.controls.run("forge-fit");
        return;
      }
      if (e.code === "KeyG" && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !this.exploring && this.ready) {
        e.preventDefault();
        this.blockout.free = !this.blockout.free;
        this.kit.controls.add();
        this.kit.controls.say(this.blockout.free ? "Free placement" : "Snap to grid");
        return;
      }
      // Backspace too: a Mac's own key for this. Never while a stroke is being drawn, and never twice for one press.
      if ((e.code === "Delete" || e.code === "Backspace") && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !this.inXR && (chosen(this) || onlyFace(this))) {
        e.preventDefault();
        this.kit.controls.run("forge-delete");
        return;
      }
      if (e.code === "Enter" && !e.repeat && this.blockout.penFace.unclosed > 2) {
        e.preventDefault();
        this.closeOutline();
        return;
      }
      if (e.code === "Escape" && !e.repeat && (this.editing || this.view.landing)) {
        e.preventDefault();
        if (this.putAway()) return;
        if (drawsPieces(this)) { this.cancel(); buildMode(this).select("Object"); }
        else this.setMode("off");
        this.kit.controls.add();
        return;
      }
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.code === "KeyZ" && !e.shiftKey) void this.undo();
      else if (e.code === "KeyY" || (e.code === "KeyZ" && e.shiftKey)) void this.redo();
      else if (e.code === "KeyD" && !e.shiftKey && freeShapes.open && this.blockout.building && this.blockout.selectedBlock) { if (!e.repeat) void copyChosen(this); }
      else return;
      e.preventDefault();
    });
  }

  private offered=new Set<string>();
  /** Somebody drew an arch in steps or by hand: said once for each. */
  private offerArch(){
    const {meant}=this.blockout.penFace,key=meant&&JSON.stringify(meant);
    if(!key||this.offered.has(key))return false;
    this.offered.add(key);
    // On the page it stands right over its button, and goes with it. In a headset the next line takes its place.
    if(!this.inXR&&this.blockout.building)buildMode(this).show("Draw & pull",true);
    else this.kit.controls.say("That looks like an arch. Press “Make it a real arch” for a smooth one.");
    return true;
  }
  /** In, Through and Out stand on a page that a phone and a headset don't show by themselves. */
  private askDepth(){
    if(buildEnabled&&roundShapes.open&&this.blockout.building&&this.blockout.penFace.drawn)buildMode(this).show("Draw & pull",true);
  }
  private closeOutline(){
    try{this.blockout.penFace.close();this.offerArch();this.askDepth();}catch(e){this.refuse((e as Error).message);}
    this.kit.controls.add();
  }
  private readonly brushUp=new THREE.Vector3(0,1,0);
  private readonly contactNormal=new THREE.Vector3();
  private paintNormal(x:number,y:number,z:number){
    const s=this.reader(this.recipe());
    const n=this.contactNormal.set(s(x+100,y,z)-s(x-100,y,z),s(x,y+100,z)-s(x,y-100,z),s(x,y,z+100)-s(x,y,z-100));
    return n.lengthSq()?n.normalize():n.copy(this.brushUp);
  }
  private showBrush(at: THREE.Vector3 | null): void {
    if(this.cast?.active){this.brush.visible=false;this.cast.hover(at);return;}
    if(this.landforms?.rocks.active){this.brush.visible=false;this.landforms.rocks.hover(at);return;}
    this.brush.visible = !!at && (this.editing || this.view.landing) && (this.inXR||!this.blockout.drawing||this.blockout.tool==="land"||this.blockout.plantBrush);
    if (at) {
      this.brush.position.copy(at);
      this.brush.quaternion.identity();
      const look=this.brush.material as THREE.MeshBasicMaterial;
      look.opacity=BRUSH_OPACITY;
      if(this.treePen?.enabled()){this.brush.scale.setScalar(Math.min(.12,.008/this.group.scale.x));return;}
      if(this.elevation.paintingRegion){this.brush.scale.setScalar(this.elevation.radius);return;}
      if(this.blockout.tool==="effect"&&this.fx.current.kind==="Paint"){this.brush.scale.setScalar(this.fx.current.w/2000);return;}
      if(this.placing){
        this.brush.scale.setScalar(Math.max(.12,.008/this.group.scale.x));
        this.modelInHand?.aim(this.brush);
        return;
      }
      if(this.pen.enabled){
        this.brush.scale.setScalar(Math.min(.3,.025 / this.group.scale.x));
        this.penColour();
        return;
      }
      const b=this.blockout;
      if(b.plantBrush&&!this.view.landing){
        this.brush.scale.setScalar(b.plantRadius/1000);
        (this.brush.material as THREE.MeshBasicMaterial).color.set(b.seed==="erase"?0xff9371:0x92ef7b);
        return;
      }
      if(b.tool==="land"&&!this.view.landing){
        this.brush.scale.setScalar(b.layer==="river" && b.riverMode==="rock" ? .12 : b.radius/1000);
        (this.brush.material as THREE.MeshBasicMaterial).color.set(["pond","river","drain"].includes(b.layer)?0x53cfff:0x92ef7b);
        return;
      }
      if(b.tool==="water")(this.brush.material as THREE.MeshBasicMaterial).color.set(0x53cfff);
      if(this.mode!=="off"){
        const here=this.brushPull(at), st=this.stroke, pull=st?.pull??here;
        // Paler where it is weaker, and nearly gone where the stroke waits.
        look.opacity=BRUSH_OPACITY*(st&&!reaches(st.pull,here) ? .2 : .4+.6*pull);
        this.brush.scale.setScalar(pulledRadius(this.radiusM,pull,this.narrows));
        return;
      }
      this.brush.scale.setScalar(this.view.landing ? 0.3 : Math.min(0.3, 0.048 / this.group.scale.x));
    }
  }

  disconnectHand(i: number): void {
    this.bench?.finishTransform(true);
    if(this.bench?.brushPointer===-1-i)this.bench.release(-1-i,true);
    this.handles.end(-1-i,true);
    this.bench?.edit.end(-1-i,true);
    if (this.hand === i) this.cancel();
    this.view.reset();
    this.late.drop(i);
    this.triggerWas[i] = false;
    this.upper[i] = false;
  }

  private readonly aimOrigin = new THREE.Vector3();
  private readonly aimRotation = new THREE.Quaternion();
  private readonly aimDirection = new THREE.Vector3();
  private readonly grips = [new THREE.Vector3(), new THREE.Vector3()];
  private readonly thumb = new THREE.Vector3();
  private grabbing = false;
  private readonly precisionGrip=new GripGuard();
  private grip(x: THREE.WebXRManager, i: number) {
    const src = this.hands[i];
    if (!src) return null;
    const p = this.grips[i];
    if (src.hand) {
      if (handsOff(x.getSession())) return null;
      const hand = x.getHand(i);
      const index = hand.joints["index-finger-tip"],
        thumb = hand.joints["thumb-tip"];
      if (!hand.visible || !index?.visible || !thumb?.visible) return null;
      index.getWorldPosition(p);
      thumb.getWorldPosition(this.thumb);
      return p.distanceToSquared(this.thumb) < 0.0009 ? p.lerp(this.thumb, 0.5) : null;
    }
    const buttons=this.pressing(src), squeezed=!!buttons?.[1]?.pressed;
    if(precision.enabled && buttons && this.precisionGrip.blocks(i,squeezed,!!buttons[0]?.pressed || this.handles.owns(-1-i) || this.bench?.edit.active(-1-i)===true || this.hand===i))return null;
    if (!squeezed) return null;
    const grip = x.getControllerGrip(i);
    const source = grip.visible ? grip : x.getController(i);
    return source.visible ? source.getWorldPosition(p) : null;
  }
  /** Each frame in a headset: a hand whose trigger is held, pointing at the terrain, sculpts along where it points. */
  private readonly repeatSize = [0, 0];
  private resizable() {
    const tool = this.blockout.tool;
    return !this.playing && !this.bench?.active && (this.mode !== "off" || tool === "land" || (tool==="effect"&&this.fx.current.kind==="Paint") || this.blockout.plantBrush);
  }

  /** What each controller button does now, and the names beside the hands. */
  readonly handButtons: HandButtons;
  private buttonsNow() {
    const palette = !!this.kit.editorPaletteOpen?.() && !this.wrist.focused, offer = this.displays.offer();
    return this.handButtons.table({
      blocked: this.switching || !!this.kit.crossingActive?.() || !!this.kit.editingBlocked?.(palette),
      playing: this.playing, table: this.view.active, studio: !!this.bench?.active, comment: this.pen.enabled, send: this.pen.enabled && this.pen.sendable, tool: toolWord(this),
      brush: this.ready && this.resizable(), undo: this.handUndoes, leftHeld: this.heldPress("left"), rightHeld: this.heldPress("right"), vertical: this.playing && this.customMotion,
      use: offer ? shortWord(offer.word) : "", useOn: offer?.on ?? "", keepsA: this.displays.inputs.vr === "A",
    });
  }
  /** B and Y take the last step back while somebody builds, with or without a tool in hand, as Undo on the arm does. */
  private get handUndoes() {
    if (this.landforms?.live) return true;
    if (!(this.ready || this.waitsAside) || !this.canUndo) return false;
    // A part or a corner that is being dragged comes to its end first.
    const bench = this.bench?.active ? this.bench : undefined;
    return !bench?.saving && !bench?.edit.dragging && !bench?.transform.active && (this.editing || !this.wrist.focused);
  }
  private heldPress(side: "left" | "right") {
    const i = this.hands.findIndex((h) => h?.handedness === side && !h.hand);
    return (i >= 0 && this.kit.secondPress?.(i)) || "";
  }
  /** The last step taken back from a hand. What stands out of their sight is named: nothing else would show that it went. */
  private async undoByHand() {
    const before = this.recipe(), { cursor } = this, edit = this.changes[cursor - 1], say = (words: string) => this.kit.controls.say(words);
    // One line for one press: the thing's own name where it is known, and none where they see it go. What answers later speaks for itself.
    let words = "", over = false;
    await this.undo((w) => { if (over) say(w); else words = w; });
    over = true;
    const what = (this.cursor < cursor && edit && "gone" in edit ? edit.gone : undefined) ?? undone(before, this.recipe());
    if (!what) { if (words) say(words); }
    else if (this.inXR && !this.sees(what.at)) say("Undone: " + what.name);
  }
  /** Whether this place of the drawing (mm) is in front of their eyes: anywhere on the map, and within 40 m on foot. */
  private sees(at?: Undone["at"]) {
    const camera = this.renderer?.xr.getCamera();
    if (!at || !camera) return false;
    const to = this.group.localToWorld(new THREE.Vector3(at[0], at[1] ?? this.blockout.soil?.(at[0], at[2]) ?? 0, at[2]).divideScalar(1000)).sub(camera.getWorldPosition(new THREE.Vector3())), far = to.length();
    return (this.view.active || far < 40) && to.dot(camera.getWorldDirection(new THREE.Vector3())) > far * 0.75;
  }
  private readonly handNow = { left: { grip: null, buttons: undefined, onMenu: false } as HandNow, right: { grip: null, buttons: undefined, onMenu: false } as HandNow };
  /** The names beside the hands, each frame and after its presses: for a builder and for a visitor. */
  buttonNames(dt: number): void {
    const x = this.renderer?.xr;
    if (!x?.isPresenting) return this.handButtons.hide();
    this.buttonsNow();
    for (const side of ["left", "right"] as const) {
      const now = this.handNow[side], i = this.hands.findIndex((h) => h?.handedness === side && !h.hand), grip = i < 0 ? undefined : x.getControllerGrip(i);
      now.grip = grip?.visible ? grip : null;
      now.buttons = i < 0 ? undefined : this.pressing(this.hands[i]);
      now.onMenu = !!now.grip && !!this.kit.editorPaletteOpen?.() && !!this.kit.editorRayBlocked?.(i);
    }
    this.handButtons.frame(dt, this.handNow, this.kit.comfort, !this.playing && this.view.active, this.playing && !this.customMotion, x.getCamera());
  }

  beginNumber(id:string,slot:number){
    const world=worldTransform(id);
    if(!world&&!id.startsWith("fg-studio-"))return;
    const current=world?keepWorldTarget(this):undefined;
    const controls=this.kit.controls;
    const find=()=>controls.view().sections.find(s=>s.id==="forge")?.items.find(i=>i.id===id)?.slider;
    const slider=find();
    const src=this.hands[slot];
    return wristNumber(slider,()=>{
      // The menu can block table sampling for the entire number drag.
      const buttons=this.pressing(src);
      return !!buttons && this.precisionGrip.blocks(slot,!!buttons[1]?.pressed,true);
    },
      ()=>!!src && this.hands[slot]===src && (!current||current()) && slider===find(),
      raw=>controls.run(id,raw));
  }
  private offeredPalette = false;
  headsetFrame(dt = 1/72): void {
    if(this.handles.dragging&&this.handles.xrOwner!==this.inXR)this.handles.cancel();
    this.syncHandles();
    const x = this.renderer?.xr;
    if (!x?.isPresenting) {
      this.offeredPalette = false;
      this.late.drop();
      if (typeof this.hand === "number") this.cancel();
      if (this.grabbing) {
        this.view.reset();
        this.grabbing = false;
      }
      return;
    }
    if (this.nearPlane !== undefined) this.keepNear();
    // Once per session, after arrival. Done must keep it closed until the next manual open.
    if (!this.offeredPalette && this.ready && !this.playing && !this.kit.crossingActive?.() && !this.kit.editingBlocked?.(true)) {
      this.offeredPalette = true;
      if (!this.kit.editorPaletteOpen?.()) this.kit.controls.signal("show:forge");
    }
    const palette = !!this.kit.editorPaletteOpen?.() && !this.wrist.focused;
    const blocked = this.playing || this.shut || this.kit.crossingActive?.() || this.kit.editingBlocked?.(palette);
    if (blocked) this.view.reset();
    // Sample even during a handle drag, including its release frame.
    if(precision.enabled && this.handles.dragging){
      for(let i=0;i<2;i++)if(this.handles.owns(-1-i))this.grip(x,i);
    }
    const movingPart=!this.handles.dragging && this.bench?.active && this.bench.grab(this.grip(x,0),this.grip(x,1),
      !!this.pressing(this.hands[0])?.[0]?.pressed||!!this.pressing(this.hands[1])?.[0]?.pressed,!!blocked);
    const scaleWas = this.view.grain;
    const grabbing = !this.handles.dragging && !blocked && !this.bench?.active && this.view.active && this.view.grab(this.grip(x, 0), this.grip(x, 1));
    if (grabbing) this.zoomed(scaleWas);
    if (this.grabbing && !grabbing) this.note();
    this.grabbing = grabbing;
    if (blocked || grabbing || movingPart) {
      this.bench?.edit.end(undefined,true);
      this.cancel();
      this.late.drop();
      this.brush.visible = false;
      for (let i = 0; i < 2; i++) {
        this.triggerWas[i] = !!this.pressing(this.hands[i])?.[0]?.pressed;
        this.repeatSize[i] = this.pressing(this.hands[i])?.[4]?.pressed ? Infinity : 0;
        this.upper[i] = !!this.pressing(this.hands[i])?.[5]?.pressed;
      }
      return;
    }
    if (this.view.active) this.view.settle(this.kit.head, dt, this.kit.controls.theme.motion);
    let overPalette = false;
    const o = this.aimOrigin,
      q = this.aimRotation;
    let aimed: THREE.Vector3 | null = null;
    const first = this.hands[1]?.handedness === "right" ? 1 : 0, lines = this.buttonsNow();
    for (let slot = 0; slot < 2; slot++) {
      const i = slot === 0 ? first : 1 - first;
      const src = this.hands[i], down = this.pressing(src);
      this.turnHeld(palette,src);
      const held = !!down?.[0]?.pressed;
      // Writing a comment, A or X is held to say it.
      const lower = !!down?.[4]?.pressed, talk = lower && this.repeatSize[i] === 0 && lines[src?.handedness as "left" | "right"]?.lower?.does === "speak";
      if (!lower && this.pen.speaking?.hand === i) this.pen.letGo();
      // A grows, X shrinks. Latch during play, grabs and menus until release.
      if (!src || !down?.[4]?.pressed) this.repeatSize[i] = 0;
      else if (!this.ready || !this.resizable()) this.repeatSize[i] = Infinity;
      else if (performance.now() >= this.repeatSize[i]) {
        const does = lines[src.handedness as "left" | "right"]?.lower?.does;
        if (does === "grow" || does === "shrink") this.resize(does === "grow" ? 0.25 : -0.25);
        this.repeatSize[i] = performance.now() + (this.repeatSize[i] ? 125 : 350);
      }
      // B finishes a comment, Y still undoes a stroke. Both undo with other brushes.
      const up = !!down?.[5]?.pressed;
      const press = up && !this.upper[i] ? lines[src?.handedness as "left" | "right"]?.upper?.does : undefined;
      if (press === "finish") {
        this.upper[i] = true;
        this.triggerWas[i] = held;
        if (this.pen.finish()) this.kit.controls.signal("show:forge");
        return;
      }
      if (press === "undo") void this.undoByHand();
      this.upper[i] = up;
      const c = x.getController(i);
      if (c.visible && (palette || (held && !this.triggerWas[i]) || this.late.waits(i)) && this.kit.editorRayBlocked?.(i)) {
        // End at the last valid point. Never join two strokes across the UI,
        // or start a new one by dragging off a slider with the trigger down.
        this.handles.end(-1-i,true);
        if (this.hand === i) {
          if (this.blockout.penFace.drawing) {if(!held)this.cancel();}
          else void this.end();
        }
        if(this.bench?.brushPointer===-1-i)this.bench.release(-1-i);
        this.bench?.edit.end(-1-i,true);
        this.late.drop(i);
        this.triggerWas[i] = held;
        overPalette = true;
        continue;
      }
      if (this.hand === i && !c.visible) this.cancel();
      if (!c.visible || this.hand !== undefined || !this.drawsOnMap) this.late.drop(i);
      c.getWorldPosition(o);
      c.getWorldQuaternion(q);
      const pointer=-1-i;
      if(this.handles.dragging){
        if(this.handles.owns(pointer)){
          if(!src||!down||!c.visible)this.handles.cancel();
          else if(!held)this.handles.end(pointer);
          else{
            this.ray.set(o,this.aimDirection.set(0,0,-1).applyQuaternion(q));
            if(this.handles.turning)this.handles.turnBy(q,pointer,!!down[1]?.pressed);
            else this.handles.move(this.ray.ray,pointer,!!down[1]?.pressed);
          }
        }
        this.triggerWas[i]=held;
        continue;
      }
      if(src&&c.visible&&this.hand===undefined&&this.handles.visible&&(!this.triggerWas[i]||!held)&&(held||slot===0)){
        this.ray.set(o,this.aimDirection.set(0,0,-1).applyQuaternion(q));
        if(this.turnOrMove(this.ray.ray,pointer,held)){
          this.triggerWas[i]=held;
          this.late.drop(i);
          this.brush.visible=false;
          continue;
        }
      }
      if (this.bench?.active) {
        const id = -1-i;
        if (this.bench.brushPointer===id) {
          if(!held || !c.visible)this.bench.release(id,!c.visible);
          else {
            this.ray.set(o,this.aimDirection.set(0,0,-1).applyQuaternion(q));
            this.bench.dragPaint?.(this.ray,!!down?.[1]?.pressed);
          }
        } else if (!held || !c.visible) this.bench.edit.end(id,!c.visible);
        else if (!this.triggerWas[i] || this.bench.edit.active(id)) {
          this.ray.set(o,this.aimDirection.set(0,0,-1).applyQuaternion(q));
          if(!this.triggerWas[i])this.bench.pick(this.ray,id,!!down?.[4]?.pressed);
          else this.bench.edit.move(id,this.ray.ray,!!down?.[1]?.pressed);
        }
        this.triggerWas[i] = held;
        continue;
      }
      if (held && (this.hand === i || this.hand === undefined)) this.blockout.penFace.even = !!down?.[1]?.pressed;
      if (held && this.hand === i && this.landforms?.peak) o.y = this.landforms.hand(o.y);
      const wantsAim: boolean = this.hand === i || (this.hand === undefined && (held || talk || (!aimed && !overPalette && (this.editing || this.view.landing))));
      const at: THREE.Vector3 | null =
        !src || !c.visible || !wantsAim || (!this.editing && !this.view.landing)
          ? null
          : this.pen.enabled && this.pen.mode==="tip"
          ? this.group.worldToLocal(new THREE.Vector3(0,0,-.15).applyQuaternion(q).add(o))
          : this.hit(o, this.aimDirection.set(0, 0, -1).applyQuaternion(q));
      if (at && (this.hand === i || held || !aimed)) aimed = at;
      const pressed = held && !this.triggerWas[i];
      this.triggerWas[i] = held;
      if (talk && this.camera && this.pen.speak(at, i, this.camera)) {
        this.kit.controls.signal("show:forge");
        return;
      }
      if (this.hand === i) {
        if (!held && (this.blockout.penFace.drawing||this.cast?.dragging) && this.kit.editorRayBlocked?.(i)) this.cancel();
        else if (!held) {
          if (at && (this.blockout.penFace.drawing||this.cast?.dragging)) this.extend(at);
          void this.end();
        }
        else if (at) this.extend(at);
        else if (this.pen.enabled) this.pen.end();
      } else if (pressed && this.view.landing) {
        if (at) this.toggleView(false, at);
        else this.refuse("Choose a spot on the model.");
        return;
      } else if (pressed && this.editing) {
        this.view.stopArrival();
        const {hover,pick}=this.blockout;
        if (at&&this.handles.byHand&&hover&&!hover.light&&hover.index===pick?.index&&!this.blockout.shapeAct&&this.handles.take(q,pointer)) continue;
        if (this.takeEffect(at)) continue;
        if (!at && this.drawsOnMap && this.hand === undefined) this.late.miss(i, performance.now());
        else if (!at) this.refuse(this.noSpot);
        else this.begin(at, i);
      } else {
        const came = this.late.look(i, held, !!at, performance.now());
        if (came === "begin") this.begin(at!, i);
        else if (came) this.refuse(this.noSpot);
      }
      if (held && this.hand === i && this.landforms?.peak && !this.landforms.handStarted) this.landforms.hand(o.y);
    }
    if (aimed || !palette || !overPalette || !this.resizable()) this.showBrush(aimed);
  }
}
