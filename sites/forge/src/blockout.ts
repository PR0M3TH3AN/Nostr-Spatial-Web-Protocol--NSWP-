import {skyFor,skyStart,type SkyStart} from "./open-sky.js";
import type { PlacedModels } from "./studio-instances.js";
import { canonical } from "./voxel/canonical.js";
import { highlightPair } from "./build-openings.js";
import { clearVans } from "./van-placement.js";
import { posesOf } from "./van-choice.js";
import { uxFixes } from "./ux-fixes.js";
import { waiting } from "./first-shaders.js";
import { landscapeWriter } from "./landscape-writer.js";
import {isSlot} from "./tree-slots.js";
import {specimenKey} from "./voxel/studio.js";
import {buildingProgram,flightBit} from "./building-program.js";
import {NearShapes,edgeRadius} from "./near-shapes.js";
import {levels,envelope,stairPlan,deck,cellar,bedroom} from "./voxel/storeys.js";
import {lampCount} from "./voxel/placed.js";
import {PlacedLayer} from "./placed-layer.js";
import {cutBoxes} from "./voxel/face-cuts.js";
import {faceCuts, freeShapes, roundShapes} from "./new-kinds.js";
import {FacePen} from "./face-pen.js";
import { touched, type Target } from "./room-material.js";
import { sameAgain } from "./held-choice.js";
import type { ChosenWater } from "./water-choice.js";
import { ceiling, flora, isLow, maxScale, realScale, species } from "./flora.js";
import { off as distanceSquared } from "./sown.js";
import { rootStride } from "./prepared-roots.js";
import {padsFor,padWeight} from "./voxel/foundations.js";
import { nearCrowns, StrokeProbes, type Touched } from "./stroke-probes.js";
import type { Recipe } from "./voxel/recipe.js";
import { touchedGround } from "./voxel/touched.js";
import { drawnPond, untangle } from "./voxel/pond.js";
import { fillPond, pondLevel } from "./pond-water.js";
import type { RegionMaps } from "./region-stage.js";
import {plantFilter,rootReach,type RegionCover} from "./region-cover.js";
import {openSea} from "./water-geometry.js";
import { registerWireTiers } from "./editor-preview.js";
import {largeLimits,regionIndex} from "./regional-budget.js";
import { LightGuides } from "./light-guides.js";
import { lightGain } from "./light-lod.js";
import {ViewSample} from "./detail.js";
import { drawZone, type Zone, type Cue } from "./zones.js";
import { entrance, type Spawn } from "./entities.js";
import { surfaces3D,highland } from "./geology.js";
import {waterTurns, Landscape, N, small, waterHeight, type Tried } from "./landscape.js";
import type { MapBox } from "./terrain-footprint.js";
import { paintedLevel } from "./water-level.js";
import { waterJoins } from "./new-kinds.js";
import { pourInto, settleWater } from "./water-lay.js";
import { waysKey } from "./own-bodies.js";
import {Wind} from "./wind.js";
import {Atmosphere} from "./atmosphere.js";
import {castsWhole} from "./shadow-edge.js";
import {Weather} from "./weather.js";
import {Water} from "./water.js";
import type { Land } from "./coast.js";
import {CoatingShader,ownPattern} from "./coating-shader.js";
import { without } from "./light-programs.js";
import { ceilingPanel, hasCeiling, RoomSkins, skinColors, skinPars, SkinRows, SkinTable, skinVertex, slotGLSL } from "./skin-draw.js";
import { hasOwnSkins, settle, skinOf } from "./voxel/skins.js";
import { baseColor } from "./appearance-tools.js";
import { weathered,weatherTile } from "./weathering.js";
import type { Pigments } from "./weathering.js";
export { groundMaterial } from "./weathering.js";
import {plantHeight,design,specimenLimit} from "./growth.js";
import {roadAt,roadSide} from "./roads.js";
import {GroundRegions} from "./region-paint.js";
import type {Road} from "./road-data.js";
import { Planting, type Seed } from "./planting.js";
import { surfaceTile, surfaceKind } from "./finishes.js";
import { pathControls } from "./path-drawing.js";
import { Alignment } from "./alignment.js";
import { corners } from "./voxel/face-edit.js";
import { chosenCut, entrance as entranceSize, front, hosts, type Host } from "./voxel/openings.js";
import { nearest } from "./voxel/sketch.js";
import { distance, type Ground, isStrip, knots, knotHeights, pathDoor, MAX_SAMPLES, reshape, simplify, trace, validateSketch, worldPoint, type Point } from "./voxel/sketch.js";
import { boxOfPath, endNear, isPath, layPath, likePath, noRoom, PathPen, pathLine, piecesOf, put, refit, relay, type Rules } from "./voxel/long-path.js";
import { SketchLayer } from "./sketch-layer.js";
import { tracedBoxes } from "./voxel/traced-boxes.js";
import { BEFORE_GROUND } from "./before-ground.js";
import { angleFrame, connected, freeWall, radians, shifted, toPlan, translate, type Frame } from "./voxel/frame.js";
import { Roofs } from "./roofs.js";
import { resize, sockets } from "./voxel/joints.js";
import { architecture, chipsOf, curved, forShade, isBox, MAX_PARTS, type BoxPart, type Part, type ShapePart } from "./voxel/architecture.js";
import { chips, inWay, scaled, struck, touches, underfoot, type Shape, type Spot } from "./voxel/shapes.js";
import { shownParts } from "./voxel/backed-trim.js";
import { Handles, pull } from "./handles.js";
import type { TransformTool } from "./transform-handles.js";
import { copyPiece, cutShape, drawnShape, layOn, middleOf, placeOf, standing } from "./voxel/shape-edit.js";
import { readShape, type ShapeKind, type ShapeSide } from "./voxel/free-shapes.js";
import {sampleMaps,applyNormal} from "./packed-maps.js";
import * as THREE from "three";
import { approach, type Face, footprint, layout, studio, MAX_BLOCKS, MOST_THICK, THICKEST, MAX_LIGHTS, MAX_GRASS, MAX_TREES, type Plant, type Mark, type Layer, type Block, type Brush, type Finish, type Studio } from "./voxel/studio.js";

import { gridColors as colors, construction, original, type Paint, type Profile } from "./catalog.js";
import { isReal } from "./environment.js";

export type Tool = Brush | "shape" | "zone" | "effect" | "decal" | "sign" | "spawn" | "land" | "plant" | "path" | "light" | "select" | "water";
// Use the same circular footprint to find support and clearance. Otherwise the leading
// edge hits a threshold before the centre reaches it, and the trailing edge catches on exit.
const FOOT = 0.23;
function overlaps(b: THREE.Box3, x: number, z: number) {
  const dx = Math.max(0, b.min.x - x, x - b.max.x);
  const dz = Math.max(0, b.min.z - z, z - b.max.z);
  return dx * dx + dz * dz < FOOT * FOOT;
}

const up = new THREE.Vector3(0, 1, 0);
const noSkins = [0, 0, 0, 0, 0, 0];
export function roofPart(b:Block,p:Part){
  if(!isBox(p))return !!b.roof&&p.on==="ceiling"&&!p.accent;
  if(!b.roof)return false;
  const top=b.y+b.h;
  if(b.floors?.above)return p.level===1&&p.y===top+deck+bedroom;
  return p.y===top||p.y>top&&!!b.cuts?.some(c=>c.on==="ceiling");
}
function shapeMatrix(m:THREE.Matrix4,stringer?:Part["stringer"]){
  if(stringer){
    const i=stringer.across?8:0;
    m.elements[i+1]=stringer.slope*m.elements[i];
  }
  return m;
}
const boxOf = (p: Pick<BoxPart,"x"|"y"|"z"|"w"|"h"|"d">) =>
  new THREE.Box3(
    new THREE.Vector3(p.x, p.y, p.z).multiplyScalar(0.001),
    new THREE.Vector3(p.x + p.w, p.y + p.h, p.z + p.d).multiplyScalar(0.001),
  );

/** Recipe-space grid. Box faces and the terrain share a metre. Fade subpixel lines by footprint in each eye. */
function gridMaterial(instanced: boolean, guides: { value: number }, plain: { value: number | THREE.Vector2 }, traced=false,coat?:CoatingShader,shade?:CoatingShader["shade"],skins?:SkinTable) {
  const building=instanced || traced;
  const mat = new THREE.MeshLambertMaterial({ color: instanced ? 0xffffff : colors.gray });
  const preview = building ? coat?.fine : undefined;
  preview?.register(mat,traced);
  mat.onBeforeCompile = function(shader) {
    const fine = preview?.active(this) ? preview : undefined;
    preview?.lighting(shader,!!fine);
    if (fine) {
      shader.fragmentShader = fine.pars + shader.fragmentShader;
      if (skins?.on) {
        shader.vertexShader = "varying float fineScale;\n" + shader.vertexShader;
        shader.fragmentShader = "#define FG_FINE_SKIN\nvarying float fineScale;\n" + shader.fragmentShader;
      }
    }
    const mask = coat?.walls.mask(skins, shader.defines ?? this.defines);
    coat?.bind(shader,weatherTile(),traced ? "traced" : "building",traced&&skins?.laid,false,mask);
    shade?.probes.bindGrid(shader);
    shader.uniforms.showGuides = guides;
    shader.uniforms.plainLook = plain;
    if(building) shader.uniforms.forgeTile={value:surfaceTile()};
    // Handed over with either program: three.js keeps the uniforms of the last one it built.
    if(skins) Object.assign(shader.uniforms,skins.uniforms);
    shader.vertexShader =
      (building ? "attribute float finishKind; varying float surfaceKind;\n" : "") + (instanced ? "attribute vec2 planCenter;\n" : "") + (traced && skins?.laid ? "attribute vec4 lay;\n" : "") + (skins?.on ? skinPars(instanced) : "") + (skins?.own ? "varying vec4 ownLook;\n" : "") +
      "varying vec3 coord;\nvarying vec3 axis;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\naxis=abs(normal);\n" + (instanced ? `
          surfaceKind=finishKind;
          // Measure in the brush plane so an oblique wall still has metre marks.
          coord.xz=planCenter+position.xz*vec2(length(instanceMatrix[0].xz),length(instanceMatrix[2].xz));
          coord.y=instanceMatrix[3].y+position.y*instanceMatrix[1].y;
        ` : traced ? (skins?.laid ? `
          // Where a corner lies in the pattern: in the room's plan, or along a curve. The fourth number says which way it faces.
          coord=lay.xyz;surfaceKind=finishKind;
          if(lay.w>.5)axis=vec3(lay.w>1.5&&lay.w<2.5,lay.w>2.5,lay.w<1.5);
        ` : "coord=position;surfaceKind=finishKind;") : "coord=position;") + (skins?.on ? skinVertex(instanced,skins.own) + (fine?.vertex ?? "") : ""),
      );
    shader.fragmentShader =
      (building ? "uniform sampler2D forgeTile; varying float surfaceKind;\n" : "") +
      `
      ${without("noLines","const float showGuides=0.;","uniform float showGuides;")}      uniform ${building ? "vec2" : "float"} plainLook;
      varying vec3 coord;
      varying vec3 axis;
      float ruled(vec2 uv,float width){
        vec2 footprint=max(fwidth(uv),vec2(.00001));
        vec2 d=abs(fract(uv+.5)-.5);
        vec2 edge=1.-smoothstep(vec2(0.),footprint*width,d);
        edge*=1.-smoothstep(vec2(.12),vec2(.55),footprint);
        return max(edge.x,edge.y);
      }
    ` +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `
      #include <color_fragment>
      vec2 plane=axis.y>=max(axis.x,axis.z)?coord.xz:(axis.x>axis.z?coord.zy:coord.xy);
      ${building ? "float styleId=mod(surfaceKind,8.); " + (fine?.base ?? "") + "if(styleId<0.5){" : ""}
      // A material of its own shows no planning lines. Neither does a wall in one of the ground's.
      float lines=showGuides*${building ? "(surfaceKind<7.5?plainLook.x:surfaceKind<15.5?plainLook.y:0.)" : "plainLook"};
      float minor=ruled(plane*4.,.82);
      float major=ruled(plane,1.3);
      float section=ruled(plane*.25,1.65);
      diffuseColor.rgb*=1.-lines*(.16*minor+.32*major);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.84,.89,.97),section*.55*lines);
      ${building ? `} else if(styleId>6.5){
        // A door leaf has its own finish. Vertical boards on a timber room.
        if(surfaceKind>14.5)diffuseColor.rgb*=${fine ? "mix(texture2D(forgeTile,plane.yx*.65).r*1.12,fineBody*.96,fineClose)" : "texture2D(forgeTile,plane.yx*.65).r*1.12"};
      }else if(styleId>2.5){
        vec4 texel=texture2D(forgeTile,plane*.5);
        float shade=styleId<3.5?texel.r:styleId<4.5?texel.g:styleId<5.5?texel.b:texel.a;
        diffuseColor.rgb*=${fine ? "mix(shade*1.16,fineBody,styleId<5.5 ? fineClose : 0.)" : "shade*1.16"};
      }else if(styleId>1.5){totalEmissiveRadiance+=diffuseColor.rgb*0.85;}` : ""}
    `,
      );
    if(coat) shader.fragmentShader=shader.fragmentShader
      .replace("#include <alphamap_fragment>",`
        ${skins?.on?slotGLSL:"int coatSlot=surfaceKind>=8.?8:7;"}
        float coatWeight=${building?"styleId>6.5?0.:1.":"1."};
        float coatShade=1.;
        float stackWeight=1.;
        vec2 coatUV=plane;
        float forgeHeight=0.;
        ${coat.wallLayers(!!fine, mask)}
        ${building?"if(styleId>6.5)coatSlot=-2;":""}
        ${fine?.coordinates ?? ""}${sampleMaps}${fine?.sample ?? ""}
        #include <alphamap_fragment>`)
      .replace("#include <normal_fragment_maps>",`
        #include <normal_fragment_maps>
        ${coat.wallNormal(!!fine,!!preview?.coats.key(this))}
        ${applyNormal}}`);
    if(building)coat?.rows(shader,traced ? "traced" : "building",skins?.on ? slotGLSL : "int coatSlot=surfaceKind>=8.?8:7;");
    if(skins?.own)ownPattern(shader);
    preview?.coats.bind(this,shader);
    if(fine?.close.on)fine.close.lean(shader);
  };
  coat?.shade.programs.own(mat,"rooms","probes","noMirrors","noMaps","noLines","cheapClose","cut");
  shade?.programs.own(mat,"probes");
  skins?.users.push(mat);
  if (skins) coat?.walls.register(mat, skins);
  mat.customProgramCacheKey = function() {
    return (instanced ? "building-grid" : traced ? "trace-grid" : "terrain-grid")
      + (skins?.own ? "-own" : skins?.on ? "-skins" : "") + (traced && skins?.laid ? "-laid" : "")
      + (preview?.active(this) ? preview.close.on ? "-fine-close" : "-fine" : "") + (preview?.coats.key(this) ?? "");
  };
  return mat;
}

// Index one spacing class for the duration of a stroke. A gap-sized
// cell and its eight neighbours cover every possible spacing conflict.
// Preserve insertion order in the actual draft for undo and co-op.
class PlantGrid {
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

const spot = (v: THREE.Vector3): Spot => [v.x, v.y, v.z];
/** How far before a wall a lamp stands that is pressed onto it, m. From 5 cm on the blocks go, at 10 none are left. */
const offWall = .1;
type StrokeStep = () => StrokeStep | void;

/** A lamp put more than this many metres away in one go glides there, in so many ms. A shorter step is taken at once.
 * However slow the pictures come, each one takes it only so many ms further: it takes longer then, and never jumps. */
const lampStep=.1, lampGlide=950, glideStep=20;
export class Blockout {
  halfExtent=32000;
  maxHeightM=24;
  get coatings(){return this.cladding;}
  get roomLamps(): readonly THREE.PointLight[] { return this.lights; }
  get roomOwners():Readonly<Int16Array> { return this.ownersLight; }
  get roomSun() { return this.sun; }
  /** Every lamp of the world and where it hangs, by the numbers that `roomOwners` holds. */
  get roomFixtures():Studio["lights"] { return this.renderLamps; }
  get roomPoints():readonly {position:THREE.Vector3; visible:boolean}[] { return this.bulbs; }
  get roomFill(){ return this.fill; }
  /** Whether the walls hide what is behind them. A finish of the visitor's own can have a picture with holes. */
  get solidRoomWalls(){
    if(this.coatings.maps.cut)return false;
    const m=this.boxes, surface=m.material;
    const edge=this.near.mesh, finish=edge.material;
    if(edge.count && (!(finish instanceof THREE.MeshLambertMaterial) || !edge.visible || !edge.layers.isEnabled(0) || !finish.visible || !finish.depthWrite || finish.wireframe || finish.transparent))return false;
    return m.visible && m.layers.isEnabled(0) && surface.visible && surface.depthWrite && !surface.wireframe &&
      !surface.transparent && !this.slice && !this.masked.length && !this.roofs.cutaway;
  }
  get roomGeometry(){ return {parts:this.colliders,plans:this.ranges}; }
  get roomBatches(){
    return this.near.mesh.geometry.hasAttribute("edgeRadius") ? {boxes:this.boxes,near:this.near,cap:this.roofs.cap} : undefined;
  }
  primeRoomDepth(){this.near.primeRoomDepth();}
  /** A traced wall is about to show: what is made only once, its shadow and the reflections, waits for it. */
  settling=false;
  private settle(){
    const now=waiting(this.sketches.mesh);
    if(this.settling&&!now)this.atmosphere.invalidate();
    this.settling=now;
  }
  captureObjects(){return [this.boxes,this.near.mesh,...this.roofs.meshes,this.sketches.mesh].filter(m=>m.visible);}
  /** Whether whoever builds wants the measured lines. */
  readonly guides = { value:1 };
  /** Whether they are drawn now: an aid for building, not part of a world (`measure`). */
  private readonly lines = { value:1 };
  /** The measured lines belong to this world's look, so visitors see them too. */
  measured = false;
  measure(building:boolean) {
    this.lines.value = this.guides.value && (building || this.measured) ? 1 : 0;
    const {finishes}=this.state.paint ?? original,plain=(slot:Finish)=>+(!!this.measured || !isReal(finishes?.[slot]));
    this.plain.value.set(plain("gray"),plain("orange"));
    this.cladding.shade.programs.touch();
    this.plainGround.value=this.state.surface==="orange" ? this.plain.value.y : this.plain.value.x;
  }
  /** Which of the two shared materials, gray and orange, still has its plain planning look, and whether the ground's has. */
  private readonly plain = { value:new THREE.Vector2(1,1) };
  private readonly plainGround = { value:1 };
  private cladding=new CoatingShader(()=>!!this.lines.value);
  /** Materials of single walls, floors and ceilings. */
  readonly skins=new SkinTable();
  get materialAtlas(){return this.cladding.atlas;}
  readonly sketches = new SketchLayer(false,gridMaterial(false,this.lines,this.plain,true,this.cladding,undefined,this.skins));
  private readonly preview = new SketchLayer(true);
  /** The pieces of a path being drawn that stay as they are. Only the last one follows the hand, in `preview`. */
  private readonly laid = new SketchLayer(true);
  readonly alignment=new Alignment();
  tracing=false;
  pathWidth=1600;
  steadyPath=true;
  follow=true;
  terrain?: Ground;
  soil?: Ground;
  bed?:(x:number,z:number,ceiling:number)=>number;
  readonly planting:Planting;
  seed:Seed="oak";
  layer:Layer="pond";
  /** In percent of a real plant. */
  plantScale=100;
  plantRadius=250;
  plantDensity=150;
  plantPictureRevision=0;
  copyPlant?:import("./growth.js").Growth;
  forestFringe=25;
  forestSow?: import("./sown.js").Sow;
  forestMix?: import("./voxel/studio.js").ForestMix;
  get plantBrush(){return this.tool==="plant"&&!this.pickPlant&&!this.selectedPlant;}
  private lastDab?: [number, number];
  landRadius=2000;
  // A kit can supply brush settings without changing the world's palette.
  softness?:number;
  forestRadius=6000;
  waterDepth=350;
  /** A pond is drawn by its outline, or painted with the brush. */
  enclosePond=true;
  /** What the last stroke did that one wouldn't expect, to be said once it is in place. */
  aside?:string;
  riverMode:"channel"|"layer"|"rock"="channel";
  ribbonRadius=500;
  fallsStyle:"silk"|"torrent"|"braid"="braid";
  formation:import("./voxel/studio.js").Formation={stone:"granite",rise:110,density:50,seed:1};
  fallsStone?:import("./voxel/studio.js").StoneType;
  fallsRocks=65;
  fallsRate=100;
  fallsSeed=1;
  pickedRock?:{mark:number;id:number;x:number;z:number;scale:number};
  private rockDrag?:{x:number,z:number};
  get lastRiver(){
    const rows=this.state.marks??[];
    for(let i=rows.length-1;i>=0;i--)
      if(rows[i].kind==="river" && !!rows[i].falls?.layer===(this.riverMode==="layer"))return i;
    return -1;
  }
  sampleRiver(){
    const mark=this.state.marks?.[this.lastRiver];
    if(!mark?.falls || this.riverMode==="rock")return;
    const f=mark.falls;
    this.fallsStone=f.stone;
    this.fallsStyle=f.style??"braid";
    this.fallsRate=f.rate??100;
    this.fallsRocks=f.rocks??0;
    this.fallsSeed=f.seed??1;
    if(f.layer)this.ribbonRadius=mark.radius;
  }
  private flowOptions(){
    return {...(this.riverMode==="layer"?{layer:true as const}:{}),style:this.fallsStyle,
      ...(landscapeWriter.open && this.fallsStone?{stone:this.fallsStone}:{}),rocks:this.fallsRocks,seed:this.fallsSeed,rate:this.fallsRate};
  }
  removeLayer(){
    const index=this.lastRiver;
    if(this.riverMode!=="layer"||index<0)return this.state;
    const s=structuredClone(this.state);
    s.marks!.splice(index,1);
    return layout(s,this.halfExtent,this.maxHeightM>24);
  }
  updateRiver(){
    const s=structuredClone(this.state), mark=s.marks?.[this.lastRiver];
    if(!mark)return this.state;
    if(this.riverMode==="layer")mark.radius=this.ribbonRadius;
    if(landscapeWriter.open && mark.falls)delete mark.falls.stone;
    mark.falls={...mark.falls,...this.flowOptions()};
    this.pickedRock=undefined;
    return layout(s,this.halfExtent,this.maxHeightM>24);
  }
  editRock(action:"remove"|"reset"|number|{x:number,z:number}){
    const rock=this.pickedRock;
    if(!rock)return this.state;
    const s=structuredClone(this.state), f=s.marks?.[rock.mark]?.falls;
    if(!f)return this.state;
    const prior=f.edits?.find(e=>e.id===rock.id);
    const edits=f.edits?.filter(e=>e.id!==rock.id)??[];
    if(action==="remove")edits.push({id:rock.id,hide:true});
    else if(action!=="reset"){
      const change=typeof action==="number"?{scale:action}:action;
      edits.push({...prior,id:rock.id,...change});
      this.pickedRock={...rock,...change};
    }
    if(typeof action==="string")this.pickedRock=undefined;
    f.edits=edits;
    return layout(s,this.halfExtent,this.maxHeightM>24);
  }
  private outlineRock(){
    const selected=this.pickedRock;
    if(!this.rockMode||!selected)return;
    const piece=this.water.crags.find(selected.mark,selected.id);
    if(!piece){
      this.pickedRock=undefined;
      this.outline.visible=false;
      return;
    }
    this.pickedRock={...piece.stone};
    this.outline.visible=true;
    this.outline.rotation.y=0;
    piece.box.getSize(this.outline.scale);
    piece.box.getCenter(this.outline.position);
  }
  /** The water whose own settings the Water page shows, and whether it shows them or the whole world's. */
  private pickedWater?:ChosenWater;
  /** None while that water is gone, so the page shows the whole world's settings. Undo brings both back. */
  get chosenWater(){return this.pickedWater && this.water.there(this.pickedWater) ? this.pickedWater : undefined;}
  set chosenWater(w:ChosenWater|undefined){this.pickedWater=w;}
  oneWater=false;
  /** The chosen water while its own settings are shown. */
  get ownWater(){return this.oneWater ? this.chosenWater : undefined;}
  get isWet(){return !!this.plan?.wet;}
  /** On a miss with Select, check the water surface before the riverbed.
   * A shallow viewing angle can put the terrain hit on the opposite bank. */
  pointsAtWater(at:THREE.Vector3) {
    const {origin,direction}=this.ray;
    const point=this.water.hit(origin,direction,origin.distanceTo(at));
    if(point)return this.water.which(point.x*1000,point.y*1000,point.z*1000);
    // The final fraction of the ray may be shorter than a water sample.
    // Only a submerged bed counts here, without the Water tool's tolerance.
    return this.water.which(at.x*1000,at.y*1000,at.z*1000,true);
  }
  chooseWater(at:THREE.Vector3){
    const found=this.water.which(at.x*1000,at.y*1000,at.z*1000);
    if(found){this.chosenWater=found;this.oneWater=true;}
    return found;
  }
  get rockMode(){return this.tool==="land"&&this.layer==="river"&&this.riverMode==="rock";}
  road:Road={surface:"asphalt",line:"Dashed",walk:0};
  /** The ground layer set the region brush paints, 1–3, or 0 to restore the world's own rules. */
  regionSet=1;
  /** How much of the region brush's radius fades out, in percent. */
  regionSoftness=50;
  pickingRoad = false;
  private pickedRoad?: Mark;
  get selectedRoad() {
    return this.pickedRoad && this.state.marks?.includes(this.pickedRoad) ? this.pickedRoad : undefined;
  }
  pickRoad(at: THREE.Vector3) {
    this.pickingRoad = false;
    const mark = this.pickedRoad = roadAt(this.state.marks ?? [],at.x*1000,at.z*1000);
    if (!mark?.road) return false;
    this.road = {...mark.road};
    this.roadRadius = mark.radius;
    return true;
  }
  resumeRoad(index:number) {
    const road=this.state.marks?.[index];
    if(road?.kind!=="road")return;
    this.pickedRoad=road;
    this.roadRadius=road.radius;
  }
  clearRoad() {
    this.pickingRoad = false;
    this.pickedRoad = undefined;
  }
  roadRadius=2500;
  get roadActive(){return this.layer==="road"||this.layer==="unroad";}
  get radius(){return this.layer==="river"&&this.riverMode==="layer"?this.ribbonRadius:this.roadActive?this.roadRadius:this.layer==="forest"?this.forestRadius:this.landRadius;}
  readonly wind = new Wind();
  readonly atmosphere:Atmosphere;
  readonly water:Water;
  readonly weather:Weather;
  plan?:Landscape;
  private roadTexture?:THREE.DataTexture;
  private mask?:THREE.DataTexture;
  get landscapeMask(){return this.mask;}
  private setRoads(data?:Uint8Array,maps?:RegionMaps){
    if(!data){
      this.roadTexture?.dispose();
      this.roadTexture=undefined;
    }else{
      const width=this.plan?.roads.atlasWidth??roadSide;
      if(this.roadTexture?.image.data!==data){
        this.roadTexture?.dispose();
        this.roadTexture=maps?.roads??new THREE.DataTexture(data,width,data.length/(4*width));
        if(maps)maps.roads=undefined;
        else this.roadTexture.needsUpdate=true;
      }else this.roadTexture.needsUpdate=true;
    }
    this.natural.roads?.(this.roadTexture??null,this.plan?.roads.footprint);
    this.wornGrid.roads(this.roadTexture??null);
  }
  facingAt?:(x:number,y:number,z:number)=>number;
  private draftMark?:Mark;
  private traceLand(at:THREE.Vector3){
    const m=this.draftMark!,pts=m.points;
    const x=Math.round(at.x*1000)||0,z=Math.round(at.z*1000)||0;
    const prev=pts.at(-1);
    if(Math.abs(x)>this.halfExtent||Math.abs(z)>this.halfExtent)return;
    const tall=(m.facing||m.kind==="outcrop"||m.kind==="pond"||m.kind==="river") && this.maxHeightM>24;
    const y=Math.max(tall?-128000:-8000,Math.min(tall?384000:24000,Math.round(at.y*1000)))||0;
    if(prev && Math.hypot(prev[0]-x,prev[1]-z,m.facing||m.falls?.layer?prev[2]-y:0)<Math.max(Math.min(400,m.radius*.38),m.radius>8000?m.radius*.24:0))return;
    if(pts.length>=96&&(this.roadActive||m.enclosed)){
      // Preserve both ends while making room for another stretch of road.
      const keep=(_:unknown,i:number)=>i%2===0||i===pts.length-1;
      this.samples=this.samples.filter(keep);
      this.heights=this.heights.filter(keep);
      const reduced=pts.filter(keep);
      pts.splice(0,pts.length,...reduced);
    }
    if(pts.length>=96 && (m.kind==="forest"||m.kind==="clear"||m.kind==="grow"||m.kind==="shrink")){
      // Forest brushes follow segments. Only discard points exactly on
      // the line between their neighbors. Keep corners and turnarounds.
      for(let i=pts.length-2;i>0;i-=2){
        const [u,v]=pts[i];
        if(distanceSquared({points:[pts[i-1],pts[i+1]]},u,v)!==0)continue;
        pts.splice(i,1);this.samples.splice(i,1);this.heights.splice(i,1);
      }
    }
    if(pts.length>=96){this.traceError="Use a shorter stroke.";return;}
    let h=m.kind==="outcrop"?y:0;
    if(m.facing){h=y;m.facing.push(this.facingAt!(x,y,z));}
    if(m.kind==="pond"||m.kind==="river"){
      // A ribbon sits over the visible water or stone. It never excavates.
      // Over a lake, a river or the sea the pointer meets the bed. Water painted there joins the
      // surface that is already in place, instead of running on at the height of the bed.
      const there=waterHeight(this.plan,x,z);
      const level=m.falls?.layer ? Math.max(y,there)+35 : paintedLevel(y,there,this.state.sea,m.depth??350);
      h=tall?level:Math.min(24000,Math.max(-8000,level));
      if(prev)h=m.kind==="pond"?prev[2]:Math.min(h,prev[2]);
    }
    pts.push([x,z,h]);
    this.samples.push([x,z]);
    // An outline lies on the ground while it is drawn. Its water gets one level at the end.
    this.heights.push(!m.enclosed&&(m.kind==="pond"||m.kind==="river")?h:Math.round(at.y*1000));
    this.drawLine(this.samples,.035,!!m.enclosed && pts.length>=3,true,this.heights);
    if(m.enclosed)this.showPond();
  }
  private heights:number[]=[];
  /** Lightly fills what will be water if one lets go now. */
  private showPond(){
    const rim=untangle(this.samples.map(([x,z],i)=>[x,z,this.heights[i]])),p=this.pondPoints,index=this.pondFill.geometry.index!;
    this.pondFill.visible=rim.length>=3;
    if(!this.pondFill.visible)return;
    let n=0;
    rim.forEach(([x,z,y],i)=>p.setXYZ(i,x/1000,y/1000+.03,z/1000));
    for(const face of THREE.ShapeUtils.triangulateShape(rim.map(([x,z])=>new THREE.Vector2(x,z)),[]))for(const i of face)index.setX(n++,i);
    p.needsUpdate=index.needsUpdate=true;
    this.pondFill.geometry.setDrawRange(0,n);
  }
  private waterKey="";
  private detailsKey="";
  private detailsDirty=false;
  private marksKey="";
  private surfacePaint=false;
  private plantingDirty=true;
  private groundRegions=new GroundRegions();
  private regionTexture?:THREE.DataTexture;
  /** Where each painted ground layer set holds, for tools and tests. */
  get regions(){return this.groundRegions;}
  private setRegions(){
    const r=this.groundRegions;
    this.regionTexture?.dispose();
    this.regionTexture=r.data?new THREE.DataTexture(r.data,r.side,r.side):undefined;
    if(this.regionTexture)this.regionTexture.needsUpdate=true;
    const width=2*r.half/1000;
    this.natural.regions?.(this.regionTexture??null,width,r.footprint);
    this.wornGrid.regions(this.regionTexture??null,width);
  }
  private applyLand(s:Studio){
    if(this.groundRegions.half!==this.halfExtent)this.groundRegions=new GroundRegions(this.halfExtent);
    if(this.groundRegions.update(s.marks))this.setRegions();
    this.surfacePaint=!!s.marks?.some(m=>m.facing);
    // A dragged boulder or a decorative stream doesn't change planting,
    // the coastal distance field or the mesh for the underlying lake.
    const detailsKey=JSON.stringify(s.marks?.map(m=>m.kind==="river"||m.kind==="outcrop"?m:null)??[]);
    this.detailsDirty ||= this.detailsKey!==detailsKey;
    this.detailsKey=detailsKey;
    const marks=s.marks?.filter(m=>m.kind!=="outcrop" && !m.facing && !m.falls?.layer && m.kind!=="region").map(m=>m.falls?
      {...m,falls:{rate:m.falls.rate,style:m.falls.style}}:m);
    const key=JSON.stringify([this.halfExtent,s.ocean,s.sea,marks?.length?marks:null,s.plants,s.paint?.waterFX?.scatter,s.paint?.waterFX?.debris,s.paint?.water,...waysKey(s)]);
    if(this.marksKey===key)return;
    this.marksKey=key;
    this.atmosphere.invalidate();
    this.plantingDirty=true;
    const enabled=s.sea!==undefined||marks?.length||s.plants?.some(p=>!small(p));
    if(enabled&&this.plan?.half!==this.halfExtent){
      this.setRoads();
      this.roadVersion=-1;
      this.plan=new Landscape(this.halfExtent/125);
      this.waterDirty=true;
    }
    if(!enabled){
      if(this.roadTexture)this.setRoads();
      this.plan=undefined;
      this.bindLandscape();
    }
    const waterKey=JSON.stringify([s.ocean,s.sea,marks?.filter(m=>["pond","river","drain"].includes(m.kind)),s.paint?.water,...waysKey(s)]);
    this.waterDirty ||= this.waterKey!==waterKey;
    this.waterKey=waterKey;
  }
  /** The sea's level in metres, where there is one. */
  get seaM(){ const mm=this.plan?.wet ? this.plan.sea??openSea(this.plan,true) : undefined; return mm===undefined ? undefined : mm/1000; }
  /** Whether there is a sea here, with or without rivers and lakes beside it. */
  isSea(){ return !!this.plan?.wet && (this.plan.sea!==undefined || openSea(this.plan,true)!==undefined); }
  private bindLandscape(maps?:RegionMaps){
    const data=this.plan?.atlas,N=this.plan?.atlasWidth??256;
    if(this.mask?.image.data!==data){
      this.mask?.dispose();
      waterTurns.value=Number(this.plan?.tall ?? false);
      this.mask=maps?.mask??(data?new THREE.DataTexture(data,N,data.length/(4*N)):undefined);
      if(maps?.mask)maps.mask=undefined;
      else if(this.mask)this.mask.needsUpdate=true;
      if(this.mask)this.mask.magFilter=this.mask.minFilter=THREE.LinearFilter;
      this.wornGrid.layers(this.mask??null);
    }else if(this.mask)this.mask.needsUpdate=true;
    this.natural.layers?.(this.mask??null,this.plan?.maxWaterCode);
  }
  private waterDirty=false;
  /** While a landing refreshes: it changed no water, nor how deep it is anywhere. */
  waterStays=false;
  /** Reads a large map's exact ground for the shore, where the worker has not. */
  shore?:Land;
  private shoreSolid=true;
  private land?: Studio;
  get waterMarks(){return this.state.motion?.ground===false?[]:(this.land??this.state).marks??[];}
  resolvedLand(land:Studio|undefined, recut:boolean) {
    this.land=land;
    this.waterDirty ||= recut;
  }
  zoneKind:Zone["kind"]="boundary";
  zoneChannel=1;
  zoneLevel="woodland";
  zoneCue:Cue="notice";
  zoneSelection="";
  draftZone?:Zone;
  onZonePreview?:(p?:Zone)=>void;
  draftSpawn?: Spawn;
  onSpawnPreview?: (spawn?:Spawn)=>void;
  private draftPlants?:Plant[];
  private plantGrid?:PlantGrid;
  singlePlant=false;
  pickPlant=false;
  specimen?:number;
  get selectedPlant(){
    if (this.specimen === undefined) return;
    return this.state.plants?.find(p=>p.form&&specimenKey(p)===this.specimen);
  }
  private plantChanged=false;
  private visiblePlants:Plant[]=[];
  private roadVersion=-1;
  private plantHeights=new StrokeProbes();
  private decisionHeight=0;
  private completeProbes=false;
  private supportsAllRoots=false;
  private decisions:Tried[]=[];
  /**
   * The places in `decisions` where the new ground answers differently: none, and all plants only move with it. Undefined where
   * that alone doesn't say what stands, and everything has to be planted again.
   */
  private *turned(changed:ReadonlyMap<number,number>, water?:ReadonlySet<number>):Generator<void,number[]|undefined>{
    // A foundation can change density before a candidate reaches the
    // filter. Repeat scatter whenever its altitude gate could have changed.
    if(!this.plan || !this.supportsAllRoots)return;
    let checked=0;
    for(const pad of padsFor(this.state.blocks))for(const key of changed.keys()){
      if(++checked%256===0)yield;
      const x=Math.round(key/1048576);
      if(padWeight(pad,x,key-x*1048576))return;
    }
    const allow=plantFilter(this.plan,this.state,this.rootGround,(x,y,z,h)=>this.clear(x,y,z,h),this.maxHeightM),turned:number[]=[];
    for(let i=0;i<this.decisions.length;i++){
      if(i%256===0)yield;
      const {p,accepted}=this.decisions[i];
      const key=p.x*1048576+p.z;
      // A recut only affects waterHeight on replaced channel pages.
      // Keep the global recheck if the world's ceiling changed too.
      if((!this.waterDirty || (water && this.decisionHeight===this.maxHeightM && !water.has(this.plan.waterPage(p.x,p.z)))) && !changed.has(key)){
        if(small(p))continue;
        const reach=rootReach(p);
        if(!changed.has(key+reach)&&!changed.has(key-reach)&&
           !changed.has(key+reach*1048576)&&!changed.has(key-reach*1048576))continue;
      }
      // Re-evaluating a previously rejected root may read new probes.
      // The filter caches those too before the next edit.
      if(accepted!==allow(p)){turned.push(i);continue;}
      if(!accepted)continue;
      if(changed.has(key)&&!this.clear(p.x/1000,changed.get(key)!/1000,p.z/1000,small(p)?.25:2))return;
    }
    return turned;
  }
  /** The ground at a root, remembered for the next stroke. */
  private readonly rootGround:Ground=(x,z)=>{
    const key=x*1048576+z,y=this.plantHeights.get(key);
    if(y!==undefined)return y;
    const value=this.terrain!(x,z);
    if(this.plantHeights.size<probeLimit)this.plantHeights.set(key,value);
    else this.completeProbes=false;
    return value;
  };
  private get handPlaced(){return this.state.motion?.ground===false?[]:this.draftPlants??this.state.plants??[];}
  private prepareSwap(turned:number[]){
    const plan=this.plan!,clear=(x:number,y:number,z:number,h:number)=>this.clear(x,y,z,h);
    return plan.replant(this.land??this.state,this.handPlaced,this.decisions,turned,plantFilter(plan,this.state,this.rootGround,clear,this.maxHeightM),this.rootGround);
  }
  private *swapPlants(turned:number[],changed:ReadonlyMap<number,number>,install:()=>void,water?:ReadonlySet<number>){
    const next=yield* this.prepareSwap(turned);
    if(!next)return false;
    yield;
    const plan=this.plan!,clear=(x:number,y:number,z:number,h:number)=>this.clear(x,y,z,h);
    const old=this.visiblePlants,now=next.tried.filter(e=>e.accepted).map(e=>e.p),{gone,came}=next;
    if(!(yield* this.planting.swapSteps(old,now,gone,came,changed,this.rootGround,this.state.paint??original,clear,this.maxHeightM,2*this.halfExtent/1000,install)))return false;
    this.decisions=next.tried;
    this.visiblePlants=now;
    yield;
    const crown=(p:Plant):[number,number,number]=>[p.x/1000,p.z/1000,plantHeight(p,this.state.paint?.garden)*.55],trees=now.filter(p=>!small(p));
    const changedTrees=[...gone,...came].filter(p=>!small(p));
    this.cladding.shade.recanopy(changedTrees.map(crown),nearCrowns(trees,changedTrees).map(crown));
    yield;
    if(plan.mulch([...gone,...came],trees,water)&&!this.waterDirty)this.bindLandscape();
    return true;
  }
  /** The next stroke plants everything afresh. */
  forgetPlants(){this.completeProbes=false;this.plantingDirty=true;}
  private get knowsPlants(){return this.completeProbes && !!this.terrain && !this.plantingDirty && !this.detailsDirty && this.halfExtent>32000;}
  /**
   * The places near these chunks whose height the plants know, x and z in turn (mm): what a stroke there has to read again.
   * `touched`: where the ground can have changed at all (voxel/touched.ts). The others keep the height they have.
   */
  plantPlaces(keys:string[],span:number,touched?:Touched):number[]{
    const places:number[]=[];
    if(this.knowsPlants && this.state.motion?.ground!==false)for(const key of this.plantHeights.near(keys,span,touched)){
      const x=Math.round(key/1048576);
      places.push(x,key-x*1048576);
    }
    return places;
  }
  /**
   * The world whose ground the plants stand on. Whoever has just refreshed them says so. Everything that refreshes them
   * forgets it first, so that a landing or arriving land never leaves an older one standing here.
   */
  planted?:Recipe;
  /** Where the ground can differ from the one the plants stand on. Undefined where nobody knows, and then all are read again. */
  touchedBy(r:Recipe):Touched|undefined{return this.planted&&touchedGround(this.planted,r);}
  private strokeRevision=0;
  private waitingStroke=false;
  /** Work between checkpoints belongs to just one planting. A worker landing,
   * repaint or newer stroke may replace it even during the last water step. */
  refreshStroke(keys:string[],span:number,read?:ReadonlyMap<number,number>,touched?:Touched,later=false,beforeInstall?:()=>void,budget=8):StrokeStep|undefined{
    const revision=++this.strokeRevision;
    // Some probes may already belong to the abandoned stroke. Do a full read.
    if(this.waitingStroke)this.forgetPlants();
    this.waitingStroke=false;
    let restore=beforeInstall;
    const install=()=>{restore?.();restore=undefined;};
    const work=this.strokeSteps(keys,span,read,touched,install,!!beforeInstall);
    const sliced=later && !!beforeInstall;
    const advance=():StrokeStep|undefined=>{
      const until=sliced?performance.now()+budget*.75:0;
      for(;;){
        const step=work.next();
        if(step.done)return;
        if(!later || (!step.value && (!sliced || performance.now()<until)))continue;
        this.planted=undefined;
        this.waitingStroke=true;
        const asked=this.decisions,plan=this.plan,land=this.land;
        return ()=>{
          if(revision!==this.strokeRevision)return;
          this.waitingStroke=false;
          if(this.decisions!==asked || this.plan!==plan || this.land!==land || !this.knowsPlants){
            install();
            return void this.refreshPlants(true,false,keys);
          }
          return advance();
        };
      }
    };
    return advance();
  }
  /** True requests a picture even on a fast machine. Other yields just check the deadline. */
  private *strokeSteps(keys:string[],span:number,read:ReadonlyMap<number,number>|undefined,touched:Touched|undefined,install:()=>void,preview:boolean):Generator<void|true,void>{
    const known=this.knowsPlants;
    const pack=known && this.waterDirty && this.plan ? yield* this.plan.channelSteps(this.land??this.state) : undefined;
    if(!known || (this.waterDirty && !pack)){
      install();
      return void this.refreshPlants(true,false,keys);
    }
    yield;
    const changed=yield* refreshGroundProbes(this.plantHeights,keys,span,this.terrain!,read,touched);
    const turned=!this.waterDirty && !changed.size ? [] : yield* this.turned(changed,pack?.dirty);
    yield;
    const swapped=!!turned?.length && (yield* this.swapPlants(turned,changed,install,pack?.dirty));
    install();
    const keep=swapped || turned?.length===0;
    if(keep && !swapped){
      pack?.();
      if(changed.size)this.planting.lift(changed,2*this.halfExtent/1000);
    }
    let surface:THREE.BufferGeometry|undefined;
    if(keep && this.waterDirty){
      yield true;
      if(preview && this.plan)surface=yield* this.water.strokeSurface(this.plan);
    }
    this.refreshPlants(true,false,keys,false,undefined,undefined,keep?"retain":"resettle",surface);
  }
  resettlePlants(bounds: readonly number[][]) {
    const touches=(x:number,z:number,r=2000)=>bounds.some(([a,b,c,d])=>x>=a-r&&x<=c+r&&z>=b-r&&z<=d+r);
    if(!this.state.plants?.some(p=>touches(p.x,p.z)) &&
       !this.state.marks?.some(m=>m.kind==="forest"))return;
    this.invalidateGround(bounds);
    this.refreshPlants(false,false,[],true);
  }
  invalidateGround(bounds: readonly number[][]) {
    if(!bounds.length)return;
    this.completeProbes=false;
    // Exact terrain probes are cached by position. Keep probes in unaffected
    // cells, including the roots of trees just outside the changed footprint.
    for(const key of this.plantHeights.keys()){
      const x=Math.round(key/1048576);
      const z=key-x*1048576;
      if(bounds.some(([a,b,c,d])=>x>=a-2000&&x<=c+2000&&z>=b-2000&&z<=d+2000))this.plantHeights.delete(key);
    }
  }
  *stagePlants(prepared:RegionCover,s:Studio){
    if(!prepared.roots)return;
    const heights=new StrokeProbes();
    for(let i=0;i<prepared.plants.length;i++){
      if(i && i%256===0)yield;
      const p=prepared.plants[i];
      heights.set(p.x*1048576+p.z,prepared.heights[i]);
    }
    // What the worker learned while planting, for the next stroke: without it that one would plant the whole map again.
    const probes=prepared.probes,decisions:typeof this.decisions=[];
    if(probes?.whole){
      const {at,top,tried:{rows,specimens},decided}=probes;
      for(let i=0;i<at.length;i++){if(i && i%512===0)yield;heights.set(at[i],top[i]);}
      for(let i=0;i<decided.length;i++){
        if(i && i%512===0)yield;
        const scale=rows[4*i+3],p={x:rows[4*i],z:rows[4*i+1],kind:species[rows[4*i+2]]};
        decisions.push({p:specimens.get(i)??(scale<0?p:{...p,scale}),accepted:!!decided[i]});
      }
    }
    const install=yield* this.planting.stagePlants(prepared.roots,s.paint??original,true,this.halfExtent/500);
    return ()=>{
      this.plantHeights=heights;this.decisionHeight=this.maxHeightM;install();
      this.completeProbes=!!probes?.whole && this.halfExtent>32000 && decisions.length<probeLimit;
      this.decisions=this.completeProbes?decisions:[];
      this.supportsAllRoots=this.completeProbes && prepared.roots!.rows.length/rootStride===prepared.plants.length;
    };
  }
  refreshPlants(terrainChanged=false,layoutOnly=false,keys?:string[],resettle=false,prepared?:RegionCover,maps?:RegionMaps,stroke?:"resettle"|"retain",surface?:THREE.BufferGeometry){
    this.planted=undefined;
    const detailsOnly=layoutOnly && !this.plantingDirty && !terrainChanged && !this.waterDirty;
    if(detailsOnly && !this.detailsDirty)return;
    this.plantingDirty=false;
    if(terrainChanged&&!stroke)this.plantHeights.clear();
    if(!detailsOnly && stroke!=="retain")this.completeProbes=!prepared && this.halfExtent>32000 && !!this.terrain;
    const sample:Ground=(x,z)=>{
      const key=x*1048576+z;
      let value=this.plantHeights.get(key);
      if(value===undefined){
        // Swapping a distant mesh must never move a trunk or its collider.
        value=(this.halfExtent>32000 ? this.terrain ?? this.soil : this.soil ?? this.terrain)?.(x,z)??0;
        // A tree checks its centre and four roots. Keep two passes of
        // probes so a large brush can move without evicting the entire map.
        if(this.plantHeights.size>=probeLimit){this.completeProbes=false;this.plantHeights.clear();}
        this.plantHeights.set(key,value);
      }
      return value;
    };
    const refreshDetails=()=>{
      const bed=this.bed??((x:number,z:number)=>sample(x,z));
      if(this.waterDirty || !stroke || !this.water.crags.unchanged(bed))
        this.water.crags.rebuild(this.waterMarks,this.plan,bed,maps?.crags);
      this.water.ribbons.rebuild(this.waterMarks,this.plan,this.bed,this.water.crags);
      this.outlineRock();
      this.detailsDirty=false;
    };
    if(detailsOnly)return refreshDetails();
    const finishLandscape=()=>{
      if(stroke!=="retain" || this.waterDirty)this.bindLandscape(maps);
      if(this.waterDirty){
        this.water.rebuild(this.plan,this.state.paint?.water??"Lagoon",surface??maps?.water,this.state.ocean?this.state.sea:undefined);
        if(maps)maps.water=undefined;
      }
      if(this.waterDirty || terrainChanged || this.detailsDirty)refreshDetails();
      if(!resettle && this.bed){
        const changed=terrainChanged?keys:[], solid=this.state.motion?.ground!==false;
        if(this.waterStays && !this.waterDirty && changed && solid===this.shoreSolid && this.water.coast.goOn(this.plan,changed)){/* Nothing to work out. */}
        else if(this.halfExtent>32000)this.water.coast.update(this.plan,this.bed,this.water.shoreFX,solid===this.shoreSolid?changed:undefined,this.shore,this.waterDirty);
        else this.water.coast.update(this.plan,this.bed,this.water.shoreFX,this.waterDirty?undefined:changed);
        this.shoreSolid=solid;
        this.water.settle();
      }
      this.waterDirty=false;
    };
    if(stroke==="retain")return finishLandscape();
    const manual=this.handPlaced;
    if(prepared){
      this.plan=prepared.plan;
      this.water.usePlan(this.plan);
      this.roadVersion=-1;
      if(!maps?.vegetation){
        this.plantHeights.clear();
        prepared.plants.forEach((p,i)=>this.plantHeights.set(p.x*1048576+p.z,prepared.heights[i]));
      }
    }
    this.decisions=[];
    this.decisionHeight=this.maxHeightM;
    this.supportsAllRoots=false;
    const filter=plantFilter(this.plan!,this.state,sample,(x,y,z,h)=>this.clear(x,y,z,h),this.maxHeightM);
    const allow=(p:Plant,at?:number)=>{
      const accepted=filter(p);
      if(this.decisions.length>=probeLimit)this.completeProbes=false;
      if(this.completeProbes)this.decisions.push({p,accepted,at});
      return accepted;
    };
    const land=this.land??this.state;
    const plants=prepared ? prepared.plants : !this.plan ? manual : resettle || stroke==="resettle"
      ? this.plan.resettle(land,manual,this.visiblePlants,allow,sample)
      : this.plan.compile(land,manual,allow,sample);
    if(!this.completeProbes)this.decisions=[];
    this.visiblePlants=plants;
    const shade=this.cladding.shade;
    const tall=this.state.blocks.some(b=>b.roof&&(b.y< -8000||b.y+b.h>24000));
    shade.clear(this.halfExtent/500,prepared?.canopy,tall);
    this.state.blocks.forEach((b,i)=>{
      const range=this.ranges[i];
      if(b.type!=="room"||!b.roof||!range)return;
      if(!b.sketch)shade.cover(range.bounds,range.inverse,envelope(b));
      else {
        const bounds=new THREE.Box3(new THREE.Vector3(b.x/1000,0,b.z/1000),
          new THREE.Vector3((b.x+b.w)/1000,0,(b.z+b.d)/1000)).applyMatrix4(range.matrix);
        shade.cover(bounds,range.matrix.clone().invert(),b,knots(b));
      }
    });
    if(!prepared?.canopy)for(const p of plants)if(!small(p))shade.canopy(p.x/1000,p.z/1000,plantHeight(p,this.state.paint?.garden)*.55);
    shade.finish();
    if(this.plan&&(this.roadVersion!==this.plan.roads.version||!this.roadTexture&&this.plan.roads.data)){
      this.roadVersion=this.plan.roads.version;
      this.setRoads(this.plan.roads.data,maps);
    }
    finishLandscape();
    if(maps?.vegetation)maps.vegetation();
    else this.supportsAllRoots=this.planting.apply(plants,sample,this.state.paint??original,(x,y,z,h)=>this.clear(x,y,z,h),prepared?.clear,prepared?.roots,this.maxHeightM,2*this.halfExtent/1000);
  }
  private plant(at:THREE.Vector3){
    const list=this.draftPlants!, kind=this.seed;
    const x=Math.round(at.x*1000),z=Math.round(at.z*1000);
    if(Math.abs(x)>this.halfExtent || Math.abs(z)>this.halfExtent){this.lastDab=undefined;return;}
    if(this.pickPlant){
      if(this.plantChanged||this.traceError)return;
      let match:Plant|undefined,score=Infinity;
      for(const p of this.visiblePlants){
        const d=Math.hypot(x-p.x,z-p.z);
        if(d<=Math.max(350,(small(p)?6:17)*(p.scale??100))&&d<score){score=d;match=p;}
      }
      if(!match){this.traceError="Tap a plant at its base.";return;}
      if(!match.form&&list.filter(p=>p.form).length>=specimenLimit){this.traceError="Eight plants have individual shapes. Choose one and use the group shape to free space.";return;}
      const i=list.findIndex(p=>p.x===match!.x&&p.z===match!.z);
      this.specimen=specimenKey(match);
      list[i<0?list.length:i]={...match,...(i<0?{detached:true as const}:{}),form:{...design(match,this.state.paint?.garden)}};
      this.seed=match.kind;
      this.plantChanged=true;
      return;
    }
    if(this.selectedPlant || this.singlePlant&&this.plantChanged)return;
    if(this.singlePlant && list.filter(p=>p.form).length>=specimenLimit){
      this.traceError="Eight plants have individual shapes. Choose one and use the group shape to free space.";
      return;
    }
    const r=this.singlePlant?0:this.plantRadius;
    if (this.lastDab && (x-this.lastDab[0])**2+(z-this.lastDab[1])**2 < Math.min(r*.3,350)**2) return;
    const prior=this.lastDab;
    this.lastDab=[x,z];
    if(kind==="erase"){
      const path:Pick<Mark,"points">={points:[[x,z,0]]};
      if(prior)path.points.push([prior[0],prior[1],0]);
      const kept=list.filter(p=>distanceSquared(path,p.x,p.z)>r*r);
      if(kept.length===list.length)return;
      this.draftPlants=kept;
    } else {
      const grass=isLow(kind);
      const scale=realScale(kind,this.plantScale), gap=10*flora[kind].spacing*scale*(250-this.plantDensity)/100, regional=grass?MAX_GRASS:MAX_TREES;
      const limit=this.halfExtent===320000?(grass?largeLimits.grass:largeLimits.trees):regional;
      if (this.plantGrid?.plants !== list || this.plantGrid.gap !== gap || this.plantGrid.grass !== grass)
        this.plantGrid = new PlantGrid(list,gap,grass);
      const grid = this.plantGrid;
      let left=limit-grid.count;
      if(!left){if(!this.plantChanged)this.traceError="Planting limit reached. Clear a patch first.";return;}
      const before=list.length;
      let full=false;
      const h=plantHeight({kind,x,z,scale},this.state.paint?.garden);
      // One centre placement for a small dab. Spread a finite number of
      // candidates over even a world-sized disk. Upload instances once per dab.
      const reach=Math.min(r,Math.ceil(this.halfExtent*2*Math.SQRT2));
      const count=reach<gap?1:1+Math.min(limit*2,Math.floor(2.6*(reach/gap)**2));
      const turn=(x*13+z*7)*.001;
      for(let i=0;i<count&&left;i++){
        const a=turn+i*2.39996323,d=i?reach*Math.sqrt(i/(count-1)):0;
        const u=x+Math.round(Math.cos(a)*d),v=z+Math.round(Math.sin(a)*d);
        if(Math.abs(u)>this.halfExtent||Math.abs(v)>this.halfExtent||this.plan?.roads.has(u,v))continue;
        if(grid.counts[regionIndex(u,v)]>=regional){full=true;continue;}
        if(grid.occupied(u,v))continue;
        const ground=i?(this.soil??this.terrain)?.(u,v)??at.y*1000:at.y*1000;
        if(!Number.isFinite(ground)||ground<waterHeight(this.plan,u,v)-30||
          ground/1000+h>ceiling(scale,this.maxHeightM)||!this.clear(u/1000,ground/1000,v/1000,h))continue;
        const plant = {kind,x:u,z:v,...(scale!==100?{scale}:{})};
        if(this.singlePlant){
          this.specimen=u*1048576+v;
          Object.assign(plant,{form:{...(this.copyPlant??this.state.paint?.garden?.[kind]),...(kind==="oak"||isSlot(kind)?{fixed:1}:{})}});
        }
        grid.add(plant);
        list.push(plant);
        left--;
      }
      if(before===list.length){
        if(!this.plantChanged)this.traceError=full?"This region is full. Paint farther away.":"Choose open ground away from roads and other plants.";
        return;
      }
    }
    this.plantChanged=true;
    this.traceError="";
    this.refreshPlants();
  }
  get sketching() { return this.tool==="path" || (this.tracing && (this.tool==="wall" || this.tool==="room" || this.tool==="floor")); }
  free = false;
  get interval() { return this.free ? 1 : this.snap; }
  private workPlane?: Frame;
  private sharedEdge?: 0 | 2;
  private anchorGuide=false;
  private readonly localAim = new THREE.Ray();
  private readonly previewFrame = new THREE.Matrix4();
  private transform(frame?: Frame, m = new THREE.Matrix4()) {
    if (!frame) return m.identity();
    const x = frame.x/1000, z = frame.z/1000;
    m.makeRotationY(-radians(frame));
    const e = m.elements;
    return m.setPosition(x-x*e[0]-z*e[8], 0, z-x*e[2]-z*e[10]);
  }
  profile?: Profile;
  readonly roofs = new Roofs();
  // Many thousands of root clearance queries share the same static
  // architecture. Large buildings fall back to the exact linear scan.
  private nearbyBlocks?:Map<number,typeof this.ranges>;
  private indexBlocks(){
    if(this.ranges.length<12)return;
    const cells=new Map<number,typeof this.ranges>();
    let remaining=8192;
    for(const group of this.ranges){
      const {min,max}=group.bounds;
      for(let x=Math.floor((min.x-FOOT)/16);x<=Math.floor((max.x+FOOT)/16);x++)
        for(let z=Math.floor((min.z-FOOT)/16);z<=Math.floor((max.z+FOOT)/16);z++){
          if(--remaining<0)return;
          const id=x*1024+z,bucket=cells.get(id);
          if(bucket)bucket.push(group);
          else cells.set(id,[group]);
        }
    }
    return cells;
  }
  private ranges: { start: number; end: number; bounds: THREE.Box3; matrix: THREE.Matrix4; inverse: THREE.Matrix4;
    /** What stands in the room and isn't a box, in metres of its plan. */
    shapes?: { shape: Shape; floor: boolean; ceiling: boolean }[] }[] = [];
  private invalid = "";
  readonly handles = new Handles();
  /** The tool of the small toolbar beside the axes: its beads alone stand on a chosen piece. Undefined: all of them. */
  grips?: TransformTool;
  readonly penFace=new FacePen();
  private shapeHit?:{room:number;index:number};
  private shapeBoxes:{box:THREE.Box3;index:number}[][]=[];
  readonly screenUp = new THREE.Vector3(0,0,-1);
  private lastDelta = 0;
  private lastKnot?:Point;
  private moving: number[] = [];
  state = studio();
  skyMode:SkyStart=skyStart;
  private lit?:{from:Studio;view:Studio};
  // The editor copies state for every edit, even a change to one chair.
  // Only drawing and the sky panel may see this separate, resolved view.
  get skyState(){
    if(this.lit?.from!==this.state)this.lit={from:this.state,view:skyFor(this.state,this.skyMode)};
    return this.lit.view;
  }
  setSkyMode(mode:SkyStart){
    if(mode===this.skyMode)return;
    const before=this.skyState;
    this.skyMode=mode;
    this.lit=undefined;
    if(before!==this.skyState)this.drawSky();
  }
  private drawSky(){
    const sky=this.skyState;
    this.atmosphere.apply(sky,this.water.sky,this.water.sunlight);
    this.scene.background=sky.atmosphere?this.water.sky:new THREE.Color(sky.sky);
  }
  tool: Tool | null = null;
  snap: number = construction[0].settings.snap;
  height: number = construction[0].settings.height;
  /** Which shape the Shapes tool makes, and how high the next one is. */
  shapeKind: ShapeKind = "block";
  shapeHeight = 2000;
  /** Which of its sides takes the next material. Undefined: all of them. */
  shapeSide?: ShapeSide;
  /** What the next press does with the chosen shape: it lies down on what is pressed, or a line across it cuts it. */
  shapeAct?: "lay" | "cut";
  private acting?: { act: "lay" | "cut"; from: Block; own: boolean; at: THREE.Vector3; normal: THREE.Vector3; plane: THREE.Plane };
  get shapeHint() {
    if (this.shapeAct === "lay") return "Press the ground, a wall or another piece and its foot goes there";
    if (this.shapeAct === "cut") return "Drag across the shape. The side with the center stays";
    if (!freeShapes.open || !this.building || this.drawing) return;
    if (this.tool === "shape") {
      const kind = this.shapeKind === "arch" ? "an arch" : "a " + this.shapeKind;
      return "Drag to draw " + kind + (this.selectedBlock?.shape ? " · Select to pull a dot" : " from corner to corner");
    }
    if (this.tool === "select" && this.selectedBlock?.shape)
      return this.grips === "rotate" ? "Drag a red or blue ring to lean" : "Pull a dot to resize · Rotate to lean";
  }
  /** Ctrl is held: what is dragged stays, and a second one goes along. */
  copying = false;
  /** The last copy, and how far from its original it stands. */
  copied?: { at: string; by: { x?: number; y?: number; z?: number } };
  private usualThickness: number = construction[0].settings.thickness;
  private thick: Partial<Record<Tool, number>> = {};
  /** In Build each tool remembers its own. */
  get thickness(): number {
    return this.building && this.tool ? Math.min(this.thickest, this.thick[this.tool] ?? this.usualThickness) : this.usualThickness;
  }
  set thickness(n: number) {
    if (this.building && this.tool) this.thick[this.tool] = n;
    else this.usualThickness = n;
  }
  /** What the walls of a room and a curve are saved with ends at half a metre. A straight wall and a floor are as thick as their box. */
  get thickest() { return this.building && !this.tracing && (this.tool === "wall" || this.tool === "floor") ? THICKEST : MOST_THICK; }
  finish: Finish = construction[0].settings.finish;
  light = { color: 0xffdda0, power: 55, range: 8000 };
  lightHeight = 2000;
  building=false;
  pick: { light: boolean; index: number } | null = null;
  private startedOnSoil=false;
  private start: number[] | null = null;
  private pending: Block | null = null;
  private target = new THREE.Vector3();
  private readonly ground = gridMaterial(false,this.lines,this.plainGround,false,undefined,this.cladding.shade);
  private readonly wornGrid = weathered(gridMaterial(false,this.lines,this.plainGround), true,this.cladding);
  private readonly boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(), gridMaterial(true,this.lines,this.plain,false,this.cladding,undefined,this.skins), MAX_BLOCKS * MAX_PARTS);
  private readonly near=new NearShapes(this.boxes, this.cladding.fine ?
    gridMaterial(true,this.lines,this.plain,false,this.cladding,undefined,this.skins) : undefined);
  private readonly planCenter = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BLOCKS * MAX_PARTS * 2),2);
  private readonly finishKind = new THREE.InstancedBufferAttribute(new Uint8Array(MAX_BLOCKS * MAX_PARTS),1);
  private readonly lightGuides = new LightGuides();
  private readonly outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry()),
    new THREE.LineBasicMaterial({ color: 0xffbb58, depthTest: false, transparent: true }),
  );
  door: Face | "Auto" = "Auto";
  private inferred?: Face;
  // Reuse one instanced preview for a room and up to four neighbours. Only update matrices on a snap change.
  private readonly ghost = new THREE.InstancedMesh(this.boxes.geometry,
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.48, depthWrite: false }), MAX_PARTS * 5);
  private readonly threshold = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(
    [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z])=>new THREE.Vector3(x/2,0,z/2))),
    new THREE.LineBasicMaterial({ color: 0x91ffcf, depthTest:false, transparent:true }));
  private readonly previewMatrix = new THREE.Matrix4();
  private readonly opening = new THREE.LineSegments(
    this.outline.geometry, new THREE.LineBasicMaterial({ color: 0x91ffcf, depthTest: false, transparent: true }),
  );
  /** One wall that was chosen by pointing at it, filled in: from above, a line alone is lost beside the room's own. */
  private readonly pane = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ color: 0x91ffcf, depthTest: false, depthWrite: false, transparent: true, opacity: 0.4 }));
  private readonly fill = new THREE.HemisphereLight(0xf3f7ff, 0x636979);
  private readonly sun = new THREE.DirectionalLight(0xfff2db);
  // The editor can always pick every bulb. Only four slots enter the
  // lighting shader, even with several neighbouring pages resident.
  private readonly details=new PlacedLayer(this.cladding.shade);
  private renderLamps:Studio["lights"]=[];
  private readonly bulbs:{position:THREE.Vector3; visible:boolean}[]=[];
  private readonly lights: THREE.PointLight[] = [];
  private readonly ownersLight=new Int16Array(MAX_LIGHTS).fill(-1);
  private readonly lightScores=new Float32Array(largeLimits.lights);
  private readonly nearest:number[]=[];
  private readonly lightEye=new THREE.Vector3();
  private colliders: {radius:number;stringer?:Part["stringer"];level?:number; sliding?:boolean; box: THREE.Box3; index: number; floor: boolean; ramp?:Part["ramp"]; upper?:boolean; ceiling?: boolean; detail?: boolean; optional?: boolean }[] = [];
  private readonly ray = new THREE.Ray();
  private readonly tmp = new THREE.Vector3();
  private readonly at = new THREE.Vector3();
  hover: typeof this.pick = null;
  /** The placed models, for a press with Select. */
  models?: Pick<PlacedModels, "pick" | "frame">;
  private hoverCopy?: { hash: string; copy: number };
  /** The placed model that is chosen: its version and which copy of it. */
  copy?: { hash: string; copy: number };
  /** Whether a press here would choose a placed model. */
  get overModel() { return !!this.hoverCopy; }
  /** The pose of the chosen model, while Select is in hand. */
  get selectedCopy() {
    const c = this.tool === "select" ? this.copy : undefined;
    return c && posesOf(this.state, c.hash)?.[c.copy];
  }
  /** After an edit the same copy stays chosen, though another one went out of the list or came back into it. */
  private keepCopy(before: Studio, now: Studio) {
    const c = this.copy;
    if (!c) return;
    const was = posesOf(before, c.hash) ?? [], poses = posesOf(now, c.hash) ?? [];
    if (was === poses) return;
    const same = canonical(was[c.copy] ?? null), alike = (p?: object) => canonical(p ?? null) === same;
    const at = alike(poses[c.copy]) ? c.copy : poses.findIndex(alike);
    this.copy = at >= 0 ? { ...c, copy: at } : poses.length === was.length ? { ...c } : undefined;
  }
  private lastScale = 0;
  constructor(
    private scene: THREE.Scene,
    private model: THREE.Group,
    private natural: THREE.Material & { pigments?:Pigments;coating?:CoatingShader;roads?:(t:THREE.DataTexture|null,box?:MapBox)=>void;regions?:(t:THREE.DataTexture|null,width?:number,box?:MapBox)=>void;layers?:(t:THREE.DataTexture|null,high?:number)=>void;land?:(p:Paint)=>void;paint?: (p: Paint,heading?:number,horizon?:THREE.Color) => void },
  ) {
    if(natural.coating){natural.coating.atlas=this.cladding.atlas;natural.coating.shade=this.cladding.shade;}
    // The ground was made before this building's shade was: from now on it changes with the walls.
    if(natural.coating)this.cladding.shade.programs.own(natural,"probes");
    // The ground is drawn a hair further off than it is, so what is laid level with it wins instead of showing through in
    // stripes. The step is the smallest the depth picture can tell, and more on a slant: without that a low eye still sees
    // stripes, and at 1/8 a floor 10 mm under the ground shows through from 56 m.
    for(const m of [natural,this.ground,this.wornGrid]){
      m.polygonOffset=true;
      m.polygonOffsetFactor=1/16;
      m.polygonOffsetUnits=1;
    }
    this.cladding.shade.lamps=()=>this.renderLamps.length;
    this.water=new Water(model,this.wind);
    this.weather=new Weather(scene);
    this.planting=new Planting(model,this.wind,undefined,this.cladding.shade.wood);
    this.planting.grass.ground(natural, this.wornGrid, this.ground);
    this.planting.gone=()=>this.atmosphere.invalidate();
    this.opening.visible = this.outline.visible = false;
    this.opening.renderOrder = 6;
    this.threshold.visible = this.ghost.visible = this.pane.visible = false;
    this.threshold.renderOrder = this.pane.renderOrder = 5;
    this.ghost.frustumCulled = false;
    if(this.cladding.fine)for(const material of this.skins.users)buildingProgram(material);
    this.ghost.renderOrder = 4;
    this.guideLine.setAttribute("position",this.guidePoints);
    this.stroke.visible=false;
    this.stroke.frustumCulled=false;
    this.stroke.renderOrder=7;
    this.pondFill.name="forge-pond-draft";
    this.pondFill.visible=false;
    this.pondFill.frustumCulled=false;
    this.pondFill.renderOrder=6;
    model.add(this.details.mesh,this.penFace.mesh,this.sketches.mesh,this.preview.mesh,this.laid.mesh,this.pondFill,this.stroke,this.alignment.mesh);
    model.add(...this.roofs.meshes, this.handles.mesh, this.opening, this.threshold, this.pane, this.ghost);
    this.outline.renderOrder = 5;
    this.boxes.geometry.setAttribute("planCenter",this.planCenter);
    this.boxes.geometry.setAttribute("finishKind",this.finishKind);
    registerWireTiers(this.boxes, paint=>{
      for (let i=0;i<this.boxes.count;i++) paint(i,5);
      for (const g of this.trim) for (let i=g.start;i<g.end;i++) paint(this.slots[i],g.visible ? 0 : 2);
      for (const cell of this.shells.values()) for (const room of cell.rooms) {
        if (cell.far) paint(this.slots[room.lead],4);
      }
    });
    this.boxes.count = 0;
    this.near.mesh.renderOrder=BEFORE_GROUND;
    model.add(this.boxes,this.near.mesh, this.lightGuides.group, this.outline, this.fill, this.sun, this.sun.target);
    for(const m of [this.boxes,...this.roofs.meshes,this.sketches.mesh]){
      castsWhole(m); m.receiveShadow=true;
      m.renderOrder=BEFORE_GROUND;
    }
    // Its direction is where it stands in the page's world, and the model it hangs in moves: down by the ground's height on foot, onto the
    // table small and turned. So it stays right over the middle of that world, or it would shine from below on a hill.
    this.fill.matrixWorldAutoUpdate=false;
    this.fill.matrixWorld.makeTranslation(0,1,0);
    this.roofs.cap.material.onBeforeCompile = shader => this.cladding.shade.ceiling(shader);
    this.cladding.shade.programs.own(this.roofs.cap.material,"rooms","probes");
    this.atmosphere=new Atmosphere(scene,model,this.sun,this.fill,this.water.ambient);
    this.atmosphere.wood=this.cladding.shade.wood;
    this.water.reflectSky(this.atmosphere.reflection);
    this.apply(studio());
  }

  terrainMaterial(worn: boolean) {
    return this.state.surface === "natural" ? this.natural : worn || this.plan || this.surfacePaint ? this.wornGrid : this.ground;
  }
  /** What the ground is painted from, and its one plain colour where it isn't natural ground. */
  get pigments(){return this.natural.pigments??this.wornGrid.pigments;}
  get plainColor(){return this.state.surface==="natural"?undefined:this.ground.color;}
  get drawing() {
    return !!this.start || this.penFace.drawing;
  }
  get dimensions() {
    if(this.penFace.editing||this.penFace.selected)return this.penFace.size;
    const p = this.pending;
    if (this.traceError) return this.traceError;
    if (uxFixes.open && p?.type === "room" && this.tool === "room" && !p.sketch && (p.w < 3000 || p.d < 3000))
      return (p.w/1000)+" × "+(p.d/1000)+" m · Drag to at least 3 × 3 m";
    if(this.draftZone)return [this.draftZone.w,this.draftZone.d,this.draftZone.h].map(n=>n/1000).join(" × ")+" m";
    if (this.draftSpawn) return "Main entrance";
    if(this.draftMark&&this.roadActive)return "Road · "+this.radius/500+" m wide";
    if(this.draftMark)return this.layer+" · "+this.radius/1000+" m radius";
    if(this.draftPlants)return this.seed+" · "+this.draftPlants.length+" planted";
    if (this.tool==="path" && this.pathPen.blocks.length) {
      const long=this.pathPen.long;
      return this.pathWidth/1000+" m path · "+(long<10000 ? Math.round(long/100)/10 : Math.round(long/1000))+" m long";
    }
    if (p?.sketch && this.sketching) {
      const count=p.sketch.points.length;
      return (isStrip(p) ? p.sketch.width ? p.sketch.width/1000+" m path" : "Curve" : "Closed plan") + " · " + count+" points";
    }
    if (this.handles.active === "move" && p && this.selectedBlock) {
      return "Move " + (p.x-this.selectedBlock.x)/1000 + " × " + (p.z-this.selectedBlock.z)/1000 + " m";
    }
    if (this.handles.active === "turn" && p) return (p.frame?.angle ?? 0)/100 + "°";
    return this.invalid || (p ? [p.w, p.d, p.h].map((n) => n / 1000).join(" × ") + " m" +
      (this.inferred ? " · Door meets floor" : "") : "");
  }
  get selectedLight() {
    return this.pick?.light ? this.state.lights[this.pick.index] : undefined;
  }
  get selectedBlock() {
    return this.pick && !this.pick.light ? this.state.blocks[this.pick.index] : undefined;
  }

  /** Everything the chosen piece stands for: all of a long path, else only itself. */
  get chosenPieces():number[] {
    const b=this.selectedBlock;
    return b ? piecesOf(this.state.blocks,this.pick!.index) : [];
  }
  /** What a path has to keep to in this world. */
  get pathRules():Omit<Rules,"like"> {
    return {half:this.halfExtent,tall:this.maxHeightM>24,ground:this.follow ? this.terrain : undefined,
      room:(this.halfExtent===320000 ? largeLimits.blocks : MAX_BLOCKS)-this.state.blocks.length};
  }

  // The plant brush, natural ground and light controls never change the
  // building buffers. Compare the resolved data once per accepted edit.
  structureRevision = 0;
  terrainRevision = 0;
  private structureKey="";
  private wheelKey="";
  palette(s:Studio){
    const paint=s.paint??original;
    return {...paint,gray:paint.finishes?.gray?.color??paint.gray,orange:paint.finishes?.orange?.color??paint.orange};
  }
  private keyOf(s:Studio,palette:Paint){return JSON.stringify([s.blocks,s.joints,palette.gray,palette.orange,...skinColors(s)]);}
  *stageStructures(s:Studio){
    // Traced sketches own live geometry and stay on the synchronous path.
    if(s.blocks.some(b=>b.sketch||curved(b)))return;
    const palette=this.palette(s);
    const key=this.keyOf(s,palette);
    if(key===this.structureKey)return;
    const install=yield* this.buildStructures(s,palette,true);
    return {key,install};
  }
  /** Show the ground with these material layers until the next edit. Only the terrain editor's numbers go to the graphics chip. */
  showLand(p: Paint){
    this.natural.land?.(p);
    this.wornGrid.land(p);
  }
  apply(s: Studio, region=false, prepared?:RegionCover, structures?:RegionMaps["structures"]) {
    if(this.state.paint?.season!==s.paint?.season||JSON.stringify(this.state.paint?.garden)!==JSON.stringify(s.paint?.garden))this.plantingDirty=true;
    if(JSON.stringify(this.state.paint?.grass)!==JSON.stringify(s.paint?.grass))this.plantingDirty=true;
    if(this.state.plants!==s.plants&&JSON.stringify(this.state.plants)!==JSON.stringify(s.plants)){
      this.planting.setOffsets(s.plants);
      this.atmosphere.invalidate();
    }
    this.land = undefined;
    const slice=this.slice;
    if(slice)this.showLevel();
    this.near.restore();
    this.detailSample.invalidate();
    this.keepCopy(this.state, s);
    this.state = s;
    this.flights=[];
    for(const b of s.blocks)for(const dir of ["above","below"] as const)
      if(b.floors?.[dir])this.flights.push({b,flight:stairPlan(b,dir)});
    if(!region){
      this.wind.setBase(s.atmosphere?.space ? undefined : s.wind);
      this.water.configure(s.paint??original,s.wind?.heading,s.waters);
    }
    this.applyLand(s.motion?.ground===false?{...s,plants:undefined,marks:undefined,sea:undefined}:s);
    if (!this.selectedBlock && !this.selectedLight) this.pick = null;
    const paint=s.paint??original;
    const palette=this.palette(s);
    // A spatial swap keeps the same sky, material library and textures.
    if(!region){
      this.drawSky();
      this.cladding.shade.set(palette.effects?.shade);
      this.cladding.maps.set(palette.effects?.pack);
      this.cladding.shade.programs.touch();
      this.cladding.apply(palette,this.water.sky);
      this.planting.grass.paint(palette);
      this.natural.paint?.(palette,s.wind?.heading,this.water.sky);
      this.wornGrid.paint(palette,s.wind?.heading,this.water.sky,true);
      if (s.surface !== "natural") {
        this.ground.color.setHex(palette[s.surface]);
        this.wornGrid.color.copy(this.ground.color);
      }
    }
    const key=this.keyOf(s,palette);
    const changed=this.structureKey!==key;
    if(changed) {
      this.plantingDirty=true;
      this.atmosphere.invalidate();
      if(structures?.key===key)structures.install();
      else {
        const step=this.buildStructures(s,palette,false).next();
        if(!step.done)throw Error("Unexpected pause building structures.");
        step.value();
      }
      this.details.update(s);
      this.structureRevision++;
      this.structureKey=key;
    }
    const wheels = s.effects?.filter(p => p.kind === "Valve" && !p.track) ?? [];
    const wheelKey = JSON.stringify(wheels.map(p => [p.x, p.y, p.z, p.w, p.h, p.d, p.yaw]));
    if (changed || this.wheelKey !== wheelKey) {
      const contacts = this.cladding.shade.contacts;
      contacts.clear();
      this.fixedShapes(contacts.add,forShade,true);
      if(prepared?.contacts)contacts.install(prepared.contacts);
      else contacts.bake(wheels);
      // Now it is known whether anything stands here: the first programs are the right ones.
      this.cladding.shade.programs.touch();
      this.wheelKey = wheelKey;
    }
    this.updateLights(s,changed,region);
    this.lastScale = 0;
    this.rescale();
    if(slice&&this.selectedBlock&&this.pick?.index===slice.index)this.showLevel(slice.level);
    this.highlight();
  }
  // Collision and editing use stable recipe indices. The renderer keeps
  // visible boxes in a dense prefix of the same single instanced draw.
  declare previewSimple?:boolean;
  declare private priorSimple?:boolean;
  private readonly detailSample = new ViewSample();
  private readonly edgeEye=new THREE.Vector3(Infinity,0,0);
  private slots = new Uint16Array(0);
  private owners = new Uint16Array(0);
  // Share the existing instanced draw. A distant enclosed room keeps its
  // original roof and a single shell, while physics keeps every opening.
  private shells=new Map<number,{bounds:THREE.Box3;far:boolean; rooms:{index:number;lead:number;proxy:THREE.Matrix4;original:THREE.Matrix4;skins?:{far:number[];near:number[]}}[]}>();
  get distantRooms(){let n=0;for(const c of this.shells.values())if(c.far)n+=c.rooms.length;return n;}
  private trim: {start:number; end:number; bounds:THREE.Box3; visible:boolean}[] = [];
  // Everything that moves with a box from slot to slot.
  private lanes:THREE.BufferAttribute[]=[];
  private skinUp?:THREE.InstancedBufferAttribute;
  private skinDown?:THREE.InstancedBufferAttribute;
  private setSkin(slot:number,six:number[]){
    this.skinUp!.setXYZ(slot,six[0]!,six[1]!,six[2]!);
    this.skinDown!.setXYZ(slot,six[3]!,six[4]!,six[5]!);
  }
  /** Ceilings with a material of their own, by part. They go with the roofs. */
  private panels:{part:number;index:number;matrix:THREE.Matrix4}[]=[];
  private readonly nothing=new THREE.Matrix4().makeScale(0,0,0);
  private hangPanels(){
    if(!this.panels.length)return;
    for(const p of this.panels){
      const slot=this.slots[p.part];
      this.boxes.setMatrixAt(slot,this.roofs.cutaway||this.masked.includes(p.index)?this.nothing:p.matrix);
      this.boxes.instanceMatrix.addUpdateRange(slot*16,16);
    }
    this.boxes.instanceMatrix.needsUpdate=true;
  }
  private swapSlots(a:number,b:number) {
    if (a===b) return;
    const left=this.owners[a], right=this.owners[b];
    this.slots[left]=b;
    this.slots[right]=a;
    this.owners[a]=right;
    this.owners[b]=left;
    for (const attr of this.lanes) {
      const data=attr.array, width=attr.itemSize;
      for(let i=0;i<width;i++){
        const temp=data[a*width+i];
        data[a*width+i]=data[b*width+i];
        data[b*width+i]=temp;
      }
    }
  }
  private lastOverview=false;
  private lastEditing=false;
  private lastSelected=-1;
  private readonly gains = new Float32Array(MAX_LIGHTS).fill(1);
  private doors:{index:number;start:number;end:number;distance:number;axis:"x"|"z";closed:THREE.Box3;offset:number}[]=[];
  private slideDoors(eye:THREE.Vector3,dt:number){
    for(const door of this.doors){
      const {index,start,end,axis,distance,closed,offset}=door;
      if(this.masked.includes(index))continue;
      const group=this.ranges[index],local=this.tmp.copy(eye).applyMatrix4(group.inverse);
      const near=closed.distanceToPoint(local)<(offset?2.7:2.3);
      const travel=Math.min(.1,dt)*Math.abs(distance)/.8;
      const delta=THREE.MathUtils.clamp((near?distance:0)-offset,-travel,travel);
      if(!delta)continue;
      this.detailSample.invalidate();
      door.offset+=delta;
      for(let i=start;i<end;i++){
        const box=this.colliders[i].box;
        box.min[axis]+=delta;box.max[axis]+=delta;
        this.maskPart(i,false,group.matrix);
      }
      this.boxes.instanceMatrix.needsUpdate=true;
    }
  }
  viewer(eye:THREE.Vector3, overview = false, editor = overview,dt=1/60) {
    this.settle();
    this.frameCopy();
    if(this.slice&&(!overview||this.pick?.index!==this.slice.index||this.pick.light))this.showLevel();
    if(this.doors.length&&!overview)this.slideDoors(eye,dt);
    this.lightGuides.group.visible=editor;
    // Unlike trim, lights need continuous attenuation even within one LOD
    // cell. Keep shader light counts stable and bulb handles selectable.
    this.lightEye.copy(eye);
    // Over after three pictures, with lamps or without.
    const arrived=this.arriving>0;
    if(arrived)this.arriving--;
    if(this.lights.length){
      if(arrived)this.ownersLight.fill(-1);
      this.assignLights(eye,overview,arrived);
    }
    // At tabletop scale even an entire house may span only a few pixels.
    // Restore the selected cell immediately, even with a stationary eye.
    const editing=(overview && this.model.scale.x>=.01) || this.roofs.cutaway || this.masked.length>0;
    const selected=overview && this.pick && !this.pick.light ? this.pick.index : -1;
    // Limit the bevel change between samples to a fraction of a millimetre.
    const refine=!overview&&(this.near.mesh.count||this.details.rounded)&&this.edgeEye.distanceToSquared(eye)>.0016;
    if(typeof __forgePreview!=="undefined"&&__forgePreview&&this.priorSimple!==this.previewSimple){
      this.detailSample.invalidate();
      this.priorSimple=this.previewSimple;
    }
    const resample=this.detailSample.moved(eye)||this.lastOverview!==overview||
        this.lastEditing!==editing||this.lastSelected!==selected;
    if (!resample&&!refine)return;
    this.edgeEye.copy(eye);
    this.near.restore();
    this.lastOverview=overview;
    this.lastEditing=editing;
    this.lastSelected=selected;
    this.details.viewer(eye,this.detailMask(),typeof __forgePreview!=="undefined"&&__forgePreview ? !overview&&!this.previewSimple : !overview);
    if(resample){
      this.sketches.viewer(eye);
      this.water.crags.viewer(eye);
    }
    let first=Infinity;
    if(resample)for(const group of this.trim){
      // Distance from the nearest wall, including long, rotated rooms.
      const visible=group.bounds.distanceToPoint(eye)<(group.visible?48:41);
      if (visible===group.visible) continue;
      group.visible=visible;
      for(let i=group.start;i<group.end;i++){
        if (!this.colliders[i].optional) continue;
        const slot=this.slots[i], other=visible?this.boxes.count++:--this.boxes.count;
        this.swapSlots(slot,other);
        first=Math.min(first,slot,other);
      }
    }
    if(resample)for(const cell of this.shells.values()){
      const far=!editing && cell.bounds.distanceToPoint(eye)>(cell.far?68:80) &&
        (selected<0 || !cell.rooms.some(room=>room.index===selected));
      if(far===cell.far)continue;
      cell.far=far;
      for(const room of cell.rooms){
        const {start,end}=this.ranges[room.index];
        for(let i=start;i<end;i++){
          if(i===room.lead || this.colliders[i].optional)continue;
          const slot=this.slots[i],other=far?--this.boxes.count:this.boxes.count++;
          this.swapSlots(slot,other);
          first=Math.min(first,slot,other);
        }
        const slot=this.slots[room.lead];
        const matrix=far?room.proxy:room.original;
        if(!this.masked.includes(room.index))this.boxes.setMatrixAt(slot,this.hiddenFloor(room.lead)?this.nothing:matrix);
        this.tmp.setFromMatrixPosition(matrix).applyMatrix4(this.ranges[room.index].inverse);
        this.planCenter.setXY(slot,this.tmp.x,this.tmp.z);
        if(room.skins)this.setSkin(slot,far?room.skins.far:room.skins.near);
        first=Math.min(first,slot);
      }
    }
    const end=this.boxes.count;
    if(!overview&&!editing&&!this.groundCutaway&&!(typeof __forgePreview!=="undefined"&&__forgePreview&&this.previewSimple))
      first=Math.min(first,this.near.update(eye,this.ranges,this.colliders,this.slots,this.lanes,(a,b)=>this.swapSlots(a,b)));
    if (first<end) {
      for (const attr of this.lanes) {
        // Keep outstanding drag/mask ranges until the renderer consumes them.
        attr.addUpdateRange(first*attr.itemSize,(end-first)*attr.itemSize);
        attr.needsUpdate=true;
      }
    }
  }
  private *buildStructures(s:Studio,palette:Paint,staged:boolean) {
    // Prepare instances and collision together. No staged buffer is bound
    // to the scene. Reuse the active GPU buffers only at the atomic swap.
    const capacity=staged?Math.min(MAX_BLOCKS*MAX_PARTS,
      s.blocks.reduce((n,b)=>n+(b.type==="room"?MAX_PARTS*levels(b):1),0)):0;
    const boxes=staged?new THREE.InstancedMesh(this.boxes.geometry,this.boxes.material,capacity):this.boxes;
    const planCenter=staged?new THREE.InstancedBufferAttribute(new Float32Array(capacity*2),2):this.planCenter;
    const finishKind=staged?new THREE.InstancedBufferAttribute(new Uint8Array(capacity),1):this.finishKind;
    const colliders:typeof this.colliders=[],ranges:typeof this.ranges=[],trim:typeof this.trim=[];
    const shells:typeof this.shells=new Map(),doors:typeof this.doors=[];
    const rows=s.blocks.some(hasOwnSkins)?new SkinRows(s.paint):undefined,faces:number[]=[],panels:typeof this.panels=[];
    const six=[0,0,0,0,0,0];
    if(!staged){this.sketches.reset();this.sketches.rows=rows;this.sketches.laid=s.blocks.some(curved);}
    const ports = sockets(s.blocks, s.joints);
    const matrix = new THREE.Matrix4(), color = new THREE.Color();
    const made:(Part[]|undefined)[]=[], pieces=(j:number)=>made[j]??=architecture(s.blocks[j],ports[j]);
    let i = 0;
    for(const [index,b] of s.blocks.entries()){
      const bounds = new THREE.Box3(), plan = this.transform(b.frame);
      const start = i;
      const outer=envelope(b);
      const primary = b.tint ?? palette[b.finish];
      const accent = palette[b.finish === "gray" ? "orange" : "gray"];
      if (b.sketch) {
        this.sketches.add(b,index,primary,accent);
        // Leave a slot so ordinary instanced brush ranges still match recipe indices.
        ranges.push({start,end:i,bounds,matrix:plan,inverse:plan});
        continue;
      }
      let hasTrim=false;
      const shapes:ShapePart[]=[];
      // What both kinds of part have in common: the color, and which finish the pixel program shows.
      const dye=(piece:Part,sole:boolean)=>{
        const slab=!!piece.slide && isBox(piece) && piece.h>=2100, box=isBox(piece);
        const kind=piece.slide?(slab&&b.profile==="timber"?15:7):surfaceKind(b,piece.detail,piece.glow)+(!!piece.accent!==(b.finish==="orange")?8:0);
        color.setHex(piece.accent ? accent : primary);
        if(piece.nosing)color.setHex(b.profile==="timber"?0xd2a370:0xd4a850);
        else if(piece.banister)color.setHex(b.profile==="timber"?0x885d3c:0xd09849);
        else if((piece.ramp||piece.stringer)&&b.floors)color.setHex(b.profile==="timber"?0xb89570:0x96998e);
        else if(piece.slide)color.setHex(b.profile==="timber"
          ? slab?0x915b37:piece.accent?0xcfaa68:0x3c3834
          : slab?0x536262:piece.accent?0xd8ac59:0x303b40);
        else if(piece.fitting)color.multiplyScalar(piece.accent?.91:1.3);
        else if (b.profile && piece.accent && !piece.glow && !(b.cuts && piece.support && (!box || piece.y>=b.y))) color.multiplyScalar(b.profile === "timber" ? 0.42 : 0.73);
        if (b.profile && sole) color.multiplyScalar(0.72);
        return kind;
      };
      const dressed=rows&&hasOwnSkins(b)?new RoomSkins(outer,rows):undefined;
      for (const piece of shownParts(s.blocks, index, pieces, MAX_PARTS)) {
        if(!isBox(piece)){shapes.push(piece);bounds.union(boxOf(piece.shape.box));continue;}
        const box = boxOf(piece);
        const sculpted = b.cuts?.some(c=>c.on==="ceiling");
        const ceiling = roofPart(b,piece);
        bounds.union(box);
        const slab=!!piece.slide && piece.h>=2100;
        if(piece.slide){
          if(slab)doors.push({index,start:i,end:i+1,axis:piece.w>piece.d?"x":"z",distance:piece.slide/1000,closed:box.clone(),offset:0});
          else doors[doors.length-1].end=i+1;
        }
        const optional=piece.detail && !piece.glow && !slab;
        hasTrim ||= !!optional;
        colliders.push({ box, index,radius:edgeRadius(b,piece),stringer:piece.stringer,level:piece.level??0, sliding:slab, floor: !!piece.support, ramp:piece.ramp, upper:piece.upper, detail: piece.detail&&!slab, ceiling, optional });
        const hung=ceiling?(sculpted?piece:hasCeiling(b)?ceilingPanel(outer):undefined):undefined;
        if(hung){
          const box=boxOf(hung);
          matrix.makeScale(hung.w/1000,hung.h/1000,hung.d/1000).setPosition(box.getCenter(this.tmp));
          panels.push({part:i,index,matrix:matrix.clone().premultiply(plan)});
        }
        else if (ceiling || (piece.upper && this.groundCutaway)) matrix.makeScale(0,0,0);
        else matrix.makeScale(piece.w / 1000, piece.h / 1000, piece.d / 1000).setPosition(box.getCenter(this.tmp));
        boxes.setMatrixAt(i, shapeMatrix(matrix,piece.stringer).premultiply(plan));
        const placed=hung??piece;
        planCenter.setXY(i,(placed.x+placed.w/2)/1000,(placed.z+placed.d/2)/1000);
        const flight=b.floors && (piece.ramp||piece.stringer||piece.nosing||piece.landing&&piece.level!==-1);
        if(rows){
          const sides=dressed?.box(piece,six)??noSkins;
          if(dressed&&piece.landing)sides[1]=dressed.face("floor")||(b.look?sides[1]:0);
          if(dressed&&(piece.landing||flight))sides[4]=dressed.face("ceiling")||(b.look?sides[4]:0);
          faces.push(...sides);
        }
        const kind=dye(piece,!!piece.support && piece.y + piece.h === b.y);
        finishKind.setX(i,flight&&this.cladding.fine?kind|flightBit:kind);
        boxes.setColorAt(i++,color);
      }
      ranges.push({ start, end:i, bounds:bounds.clone().applyMatrix4(plan),
        matrix:plan, inverse:plan.clone().invert(),
        ...(shapes.length?{shapes:shapes.filter(p=>!p.detail).map(p=>({shape:scaled(p.shape,.001),floor:!!p.support,ceiling:roofPart(b,p)}))}:{}) });
      if(shapes.length)this.sketches.addShapes(b,index,shapes.map(part=>{
        const kind=dye(part,part.on==="floor"&&!part.accent);
        return {part,kind,color:color.getHex(),roof:roofPart(b,part)};
      }),dressed);
      if (hasTrim) trim.push({start,end:i,bounds:ranges[index].bounds,visible:true});
      if(b.type==="room" && b.roof && i-start>=5 && !shapes.length){
        let lead=start;
        while(lead<i && (colliders[lead].floor || colliders[lead].detail || colliders[lead].ceiling))lead++;
        if(lead<i){
          const original=new THREE.Matrix4();
          boxes.getMatrixAt(lead,original);
          const base=Math.max(b.base??0,b.thickness);
          const proxy=new THREE.Matrix4().makeScale(b.w*.001,(outer.h+base)*.001,b.d*.001)
            .setPosition((b.x+b.w/2)*.001,(outer.y+(outer.h-base)/2)*.001,(b.z+b.d/2)*.001).premultiply(plan);
          const bounds=ranges[index].bounds,center=bounds.getCenter(this.tmp);
          const id=Math.floor(center.x/16)+1024*Math.floor(center.z/16);
          if(!shells.has(id))shells.set(id,{bounds:new THREE.Box3(),far:false,rooms:[]});
          const cell=shells.get(id)!;
          cell.bounds.union(bounds);
          cell.rooms.push({index,lead,original,proxy,...(rows?{skins:{near:faces.slice(lead*6,lead*6+6),far:dressed?dressed.shell([]):noSkins}}:{})});
        }
      }
      if(staged)yield;
    }
    return ()=>{
      this.detailSample.invalidate();
      this.trim=trim;
      this.shells=shells;
      this.colliders=colliders;
      this.ranges=ranges;
      this.doors=doors;
      this.shapeBoxes=faceCuts.open?s.blocks.map(b=>b.cuts?.flatMap((c,index)=>cutBoxes(b,c).map(p=>({index,box:boxOf(p)})))??[]):[];
      this.nearbyBlocks=this.indexBlocks();
      this.panels=panels;
      if(staged){
        this.sketches.reset();
        this.boxes.instanceMatrix.array.set(boxes.instanceMatrix.array.subarray(0,i*16));
        if(boxes.instanceColor){
          if(!this.boxes.instanceColor)this.boxes.setColorAt(0,color);
          this.boxes.instanceColor!.array.set(boxes.instanceColor.array.subarray(0,i*3));
        }
        this.planCenter.array.set(planCenter.array.subarray(0,i*2));
        this.finishKind.array.set(finishKind.array.subarray(0,i));
      }
      this.alignment.rebuild(s.blocks);
      this.roofs.reset();
      s.blocks.forEach((b,index)=>{
        if(!b.sketch && b.roof)this.roofs.add(envelope(b),index,palette[b.finish==="gray"?"orange":"gray"],ranges[index].matrix);
      });
      this.roofs.finish();
      this.sketches.finish();
      this.skins.install(rows,s.blocks.some(curved));
      if(rows&&!this.skinUp){
        // Only a world with such a wall keeps these: 16 bytes a box. Four numbers where three are read keep them aligned.
        const lane=()=>new THREE.InstancedBufferAttribute(new Uint16Array(MAX_BLOCKS*MAX_PARTS*4),4);
        this.boxes.geometry.setAttribute("skinUp",this.skinUp=lane());
        this.boxes.geometry.setAttribute("skinDown",this.skinDown=lane());
      }
      if(rows)for(let j=0;j<i;j++){for(let k=0;k<6;k++)six[k]=faces[j*6+k];this.setSkin(j,six);}
      if (this.slots.length<i) {
        this.slots=new Uint16Array(i);
        this.owners=new Uint16Array(i);
      }
      for(let j=0;j<i;j++)this.slots[j]=this.owners[j]=j;
      this.boxes.count = i;
      const own=rows?[this.skinUp!,this.skinDown!]:[];
      if(this.boxes.instanceColor)this.lanes=[this.boxes.instanceMatrix,this.boxes.instanceColor,this.finishKind,this.planCenter,...own];
      this.hangPanels();
      for (const attr of [this.finishKind, this.planCenter, ...own]) {
        attr.clearUpdateRanges();
        if (i) attr.addUpdateRange(0,i * attr.itemSize);
        attr.needsUpdate = true;
      }
    };
  }
  followSoil(){
    if(this.state.lights.some(l=>l.aboveSoil!==undefined))this.updateLights(this.state,false,true);
  }
  private arriving=0;
  /** Somebody lands somewhere else: the lamps there are lit at once, not faded in one by one. */
  arrive(){this.arriving=3;}
  /** Lamps on their way to where they were put, by an undo or a jump of the hand: their light goes there, and its shadow keeps up with it. */
  private readonly glides=new Map<number,{from:THREE.Vector3;gone:number;seen:number}>();
  private readonly hung=new THREE.Vector3();
  private readonly glide=new THREE.Vector3();
  private glided(index:number,to:THREE.Vector3){
    const g=this.glides.get(index);
    if(!g)return to;
    const now=performance.now();
    g.gone+=Math.min(glideStep,now-g.seen);g.seen=now;
    const t=g.gone/lampGlide;
    if(t>=1){this.glides.delete(index);return to;}
    return this.glide.lerpVectors(g.from,to,THREE.MathUtils.smoothstep(t,0,1));
  }
  private assignLights(eye?:THREE.Vector3,overview=false,initial=false){
    const wanted=this.nearest, scores=this.lightScores, scale=this.model.scale.x;
    const count=this.lights.length;
    const multiple=this.bulbs.length>count;
    wanted.length=0;
    if(multiple){
      for(let i=0;i<this.bulbs.length;i++){
        const b=this.bulbs[i], l=this.renderLamps[i];
        if(!b.visible || !l.power)continue;
        const d=eye?eye.distanceToSquared(b.position):0;
        // The place decides, not the way there: the same spot has the same lamps. Only a lamp as near as another, to a
        // few centimeters, stays the one it was, or a head that sways between the two would swap them all the time.
        scores[i]=(overview && i===this.pick?.index && this.pick.light)?-1:
          d/(l.range*l.range)*(this.ownersLight.includes(i)?.94:1);
        let j=wanted.length;
        while(j && scores[wanted[j-1]]>scores[i])j--;
        if(j<count){
          for(let k=Math.min(count-1,wanted.length);k>j;k--)wanted[k]=wanted[k-1];
          wanted[j]=i;
        }
      }
    }
    for(let i=0;i<count;i++){
      const light=this.lights[i];
      let owner=this.ownersLight[i];
      if(!multiple)owner=i<this.bulbs.length?i:-1;
      else if(!wanted.includes(owner)){
        if(owner>=0 && !overview && !initial && this.gains[i]>.1){
          this.gains[i]-=.1;
          light.intensity=this.gains[i]*this.renderLamps[owner].power*scale*scale;
          continue;
        }
        owner=-1;
        for(const next of wanted)if(!this.ownersLight.includes(next)){owner=next;break;}
        this.gains[i]=0;
      }
      this.ownersLight[i]=owner;
      if(owner<0){light.intensity=0;continue;}
      const b=this.bulbs[owner], l=this.renderLamps[owner];
      light.visible=this.halfExtent===320000 || b.visible;
      light.position.copy(this.glided(owner,b.position));
      light.color.setHex(l.color);
      light.distance=l.range*.001*scale;
      const gain=!b.visible?0:!eye||overview?1:lightGain(eye.distanceTo(b.position),l.range*.001);
      this.gains[i]=multiple && eye && !overview && !initial ? Math.min(this.gains[i]+.1,gain) : gain;
      light.intensity=this.gains[i]*l.power*scale*scale;
    }
  }
  /** Every lamp that is there, whether one of the few that light the walls just now or not. */
  *lampsHere(){for(let i=0;i<this.bulbs.length;i++){const lamp=this.renderLamps[i],{position,visible}=this.bulbs[i];if(visible&&lamp?.power)yield {lamp,position};}}
  /** How many lamps the shaders count for this layout, beyond those they count now. */
  moreLights(s:Studio){return Math.max(0,this.lightCount(s,true)-this.lights.length);}
  // A new count changes the lighting shaders. On large maps keep the
  // four slots once a bulb arrives, even through an unlit page.
  get lampTotal(){return this.renderLamps.length;}
  /** All its lamps are in a finished picture (place-light.ts), so none is left for the shaders to work out. Set before the place is built. */
  placeLit=false;
  /** A finished-only world needs its point lights back when its sky moves. */
  resumeLamps(){
    if(!this.placeLit)return;
    this.placeLit=false;
    this.updateLights(this.state,true);
  }
  private lightCount(s:Studio,region:boolean){
    if(this.placeLit)return 0;
    const count=lampCount(s);
    return this.halfExtent===320000 && (count || region && this.lights.length) ? MAX_LIGHTS : Math.min(count,MAX_LIGHTS);
  }
  private updateLights(s:Studio,changed:boolean,region=false) {
    const count=this.lightCount(s,region);
    while(this.lights.length>count)this.lights.pop()!.removeFromParent();
    while(this.lights.length<count){
      const light = new THREE.PointLight();
      this.lights.push(light);
      this.model.add(light);
    }
    const before=this.renderLamps.length;
    this.renderLamps=[...s.lights,...this.details.lamps];
    // As for the first wall: with a lamp the first programs are the right ones too.
    if(before!==this.renderLamps.length)this.cladding.shade.programs.touch();
    // The same lamps in the same building: somebody moves or turns one.
    const edited=!changed && !region && before===this.renderLamps.length;
    this.bulbs.length=this.renderLamps.length;
    this.renderLamps.forEach((l, index) => {
      const light = this.bulbs[index]??={position:new THREE.Vector3(),visible:false};
      const was=this.hung.copy(light.position), hanging=edited && light.visible;
      const h=l.aboveSoil===undefined?l.y:(this.soil?.(l.x,l.z)??NaN)+l.aboveSoil;
      light.visible=Number.isFinite(h);
      light.position.set(l.x, light.visible?h:0, l.z).multiplyScalar(0.001);
      if(!hanging || !light.visible)this.glides.delete(index);
      else if(!was.equals(light.position)){
        // From where its light is now, so a second push on the way doesn't throw it back.
        const from=this.glided(index,was).clone();
        if(from.distanceTo(light.position)>lampStep)this.glides.set(index,{from,gone:0,seen:performance.now()});
        else this.glides.delete(index);
      }
    });
    for(const index of this.glides.keys())if(index>=this.bulbs.length)this.glides.delete(index);
    this.lightGuides.update(s.lights,this.bulbs.slice(0,s.lights.length));
    this.selectLightGuide();
    // Each keeps the slot it has. Handed out anew, two lamps that were as near as each other changed places when one was
    // moved, and both were dark until their shadows had been drawn again.
    if(!edited)this.ownersLight.fill(-1);
    this.assignLights(region||count<this.renderLamps.length?this.lightEye:undefined,this.lastOverview,true);
    if(changed){
      const m=this.boxes;
      m.instanceMatrix.clearUpdateRanges();
      if (m.count) m.instanceMatrix.addUpdateRange(0, m.count * 16);
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) {
        m.instanceColor.clearUpdateRanges();
        if (m.count) m.instanceColor.addUpdateRange(0, m.count * 3);
        m.instanceColor.needsUpdate = true;
      }
      m.computeBoundingSphere();
      m.visible = m.count > 0;
    }
  }
  rescale() {
    const scale = this.model.scale.x;
    if (scale === this.lastScale) return;
    this.lastScale = scale;
    if (!this.drawing) this.handleSetup();
    for (let i = 0; i < this.lights.length; i++) {
      const l = this.renderLamps[this.ownersLight[i]];
      if(!l)continue;
      this.lights[i].intensity = this.gains[i] * l.power * scale * scale;
      this.lights[i].distance = l.range * 0.001 * scale;
    }
  }
  private handleSetup() {
    const linked = this.state.joints?.some(pair => pair.includes(this.pick?.index ?? -1));
    this.handles.show(this.tool === "select" ? this.selectedBlock : undefined, this.model.scale.x, !linked, this.grips, this.selectedBlock && isPath(this.selectedBlock) ? this.chosenPieces.map(index=>({index,block:this.state.blocks[index]})) : undefined, this.building);
  }
  private flights:{b:Block;flight:ReturnType<typeof stairPlan>}[]=[];
  // A headset checks the whole line of a step before moving the head.
  // Only follow the pitch when both feet positions belong to the same flight.
  stairHeight(from:{x:number;z:number}|null,feet:number,x:number,z:number){
    if(!from||!this.flights.length)return;
    for(const {b,flight:f} of this.flights){
      const {base,rise,hole,across,pitch,run}=f;
      if(feet*1000<base-500||feet*1000>base+rise+500)continue;
      const at=(x:number,z:number)=>{
        const q=toPlan(b.frame,x*1000,z*1000,true);
        const u=across?q.z-hole.z:q.x-hole.x,v=across?q.x-hole.x:q.z-hole.z;
        if(u< -1000||u>run+1000||v<0||v>f.width)return;
        if(Math.min(v,f.width-v)<FOOT*1000)return;
        return (base+rise*Math.max(0,Math.min(1,(u+FOOT*1000+pitch)/(run+pitch))))/1000;
      };
      const start=at(from.x,from.z);
      if(start!==undefined&&Math.abs(feet-start)<.5){
        const end=at(x,z);
        if(end!==undefined)return end;
      }
    }
  }
  // Support and clearance use the same FOOT-expanded cells and exact tests.
  private blocksAt(x: number, z: number) {
    return this.nearbyBlocks ? this.nearbyBlocks.get(Math.floor(x/16)*1024+Math.floor(z/16)) : this.ranges;
  }
  floor(x: number, z: number, from: number, base: number | null) {
    if (base === null) return null;
    const groups = this.blocksAt(x, z);
    if (groups) for (const group of groups) {
      if (!overlaps(group.bounds,x,z)) continue;
      const local = this.tmp.set(x,0,z).applyMatrix4(group.inverse);
      for (let i=group.start; i<group.end; i++) {
        const { box: b, floor, ramp } = this.colliders[i];
        if (!floor || b.max.y > from || b.max.y + (ramp?.rise ?? 0) <= base) continue;
        if (ramp) {
          // Interpolate up to the next tread using the same leading edge as
          // clearance. Props, picks and shadows retain the individual steps.
          const {axis,positive,rise}=ramp;
          const along=positive ? local[axis]-b.min[axis] : b.max[axis]-local[axis];
          const cross=axis==="x"?"z":"x";
          const dx=Math.max(0,b.min[cross]-local[cross],local[cross]-b.max[cross]);
          if(dx>=FOOT)continue;
          const reach=Math.sqrt(FOOT*FOOT-dx*dx), length=b.max[axis]-b.min[axis];
          const t=(along+reach)/length;
          if(along-reach>=length || t<(ramp.lead?-1:0))continue;
          const dy=t<0?t*ramp.lead!:Math.min(t,1)*rise;
          base=Math.max(base,Math.min(from,b.max.y+dy));
        } else if(overlaps(b,local.x,local.z))base=b.max.y;
      }
      for(const s of group.shapes??[])if(s.floor)base=underfoot(s.shape,local.x,local.z,from,base,FOOT);
    }
    return this.sketches.floor(x,z,from,base,FOOT);
  }
  // A wall brush stays on its starting plane. Only a front-facing vertical
  // side can support it. Door gaps, reveals and back faces stop the stroke.
  effectWall(ray:THREE.Ray, limit:number) {
    for(const group of this.ranges){
      if(!ray.intersectsBox(group.bounds))continue;
      const local=this.localAim.copy(ray).applyMatrix4(group.inverse);
      for(let i=group.start;i<group.end;i++){
        const {box,detail}=this.colliders[i];
        if(detail||!local.intersectBox(box,this.tmp))continue;
        for(const axis of ["x","z"] as const){
          const d=local.direction[axis];
          if(Math.abs(d)<0.9999||Math.abs(this.tmp[axis]-box[d<0?"max":"min"][axis])>1e-5)continue;
          const distance=this.tmp.distanceTo(local.origin);
          if(distance<limit)limit=distance;
        }
      }
      for(const s of group.shapes??[]){
        const hit=struck(s.shape,spot(local.origin),spot(local.direction));
        if(hit&&hit.t<limit&&-hit.normal.reduce((n,v,k)=>n+v*local.direction.getComponent(k),0)>.9999)limit=hit.t;
      }
    }
    return limit;
  }
  effectDeck(x:number,z:number,top:number,base:number,local:THREE.Vector3) {
    for(const group of this.ranges){
      const bounds=group.bounds;
      if(x<bounds.min.x||x>bounds.max.x||z<bounds.min.z||z>bounds.max.z)continue;
      local.set(x,0,z).applyMatrix4(group.inverse);
      for(let i=group.start;i<group.end;i++){
        const {box,detail}=this.colliders[i];
        if(detail||local.x<box.min.x||local.x>box.max.x||local.z<box.min.z||local.z>box.max.z)continue;
        if(box.min.y<top&&box.max.y>top)return Infinity;
        if(box.max.y<=top)base=Math.max(base,box.max.y);
      }
      for(const {shape} of group.shapes??[]){
        if(inWay(shape,local.x,local.z,top-1e-6,top+1e-6,1e-6))return Infinity;
        base=underfoot(shape,local.x,local.z,top,base,1e-6);
      }
    }
    return base;
  }
  /** The standing building as boxes. What isn't one comes as small boxes that follow it, unless whoever asks takes `sketches.facets` for it.
   * `traced`: what somebody drew by hand comes too. Who doesn't say so takes it from `sketches`. */
  fixedShapes(add:(center:THREE.Vector3,size:THREE.Vector3,rotation:THREE.Quaternion,tint:number,one?:object)=>void,small=60,traced=false){
    const palette=this.palette(this.state);
    for(const group of this.ranges){
      const q=new THREE.Quaternion().setFromRotationMatrix(group.matrix);
      for(let i=group.start;i<group.end;i++){
        const {box,detail}=this.colliders[i];
        if(!detail&&!this.colliders[i].sliding){
          const {index,floor,ceiling}=this.colliders[i],host=this.state.blocks[index];
          const skin=host.skins && (floor||ceiling) ? skinOf(host,ceiling?"ceiling":"floor") : undefined;
          const color=skin ? skin.tint??baseColor(palette,skin.finish) : host.tint??palette[host.finish];
          add(box.getCenter(new THREE.Vector3()).applyMatrix4(group.matrix),box.getSize(new THREE.Vector3()),q,color);
        }
      }
      if(small&&group.shapes){
        const host=this.state.blocks[this.ranges.indexOf(group)];
        for(const {shape} of group.shapes)for(const c of chips(shape,small/1000))
          add(new THREE.Vector3(c.x+c.w/2,c.y+c.h/2,c.z+c.d/2).applyMatrix4(group.matrix),new THREE.Vector3(c.w,c.h,c.d),q,host.tint??palette[host.finish],shape);
      }
      const host=traced ? this.state.blocks[this.ranges.indexOf(group)] : undefined;
      if(host?.sketch)for(const t of tracedBoxes(host,small)){
        const side=t.role==="roof" ? "ceiling" : t.role==="foundation" ? "floor" : undefined,skin=host.skins && side ? skinOf(host,side) : undefined;
        const turn=new THREE.Quaternion().setFromAxisAngle(up,Math.atan2(-t.along[1],t.along[0]));
        add(new THREE.Vector3(t.x,(t.low+t.high)/2,t.z).multiplyScalar(.001).applyMatrix4(group.matrix),new THREE.Vector3(t.w,t.high-t.low,t.d).multiplyScalar(.001),q.clone().multiply(turn),
          skin ? skin.tint??baseColor(palette,skin.finish) : host.tint??palette[host.finish],t.one);
      }
    }
  }
  // Test the segment to the face of the switch, without the walking capsule's margin.
  /** Whether a place lies among what is built: within the bounds of a room, a house, a wall. */
  amongBlocks(at: THREE.Vector3) {
    return this.ranges.some(group => group.bounds.containsPoint(at));
  }
  obstructed(origin: THREE.Vector3, target: THREE.Vector3) {
    const limit = origin.distanceTo(target)-.04;
    this.ray.origin.copy(origin);
    this.ray.direction.subVectors(target,origin).normalize();
    for(const group of this.ranges){
      if(!this.ray.intersectsBox(group.bounds))continue;
      const local=this.localAim.copy(this.ray).applyMatrix4(group.inverse);
      for(let i=group.start;i<group.end;i++){
        const {detail,box}=this.colliders[i];
        if(!detail&&local.intersectBox(box,this.tmp)&&this.tmp.applyMatrix4(group.matrix).distanceTo(origin)<limit)return true;
      }
      if(group.shapes?.some(s=>(struck(s.shape,spot(local.origin),spot(local.direction))?.t??Infinity)<limit))return true;
    }
    return false;
  }
  clear(x: number, y: number, z: number, head: number) {
    const groups = this.blocksAt(x, z);
    if(groups)for (const group of groups) {
      if (!overlaps(group.bounds,x,z)) continue;
      const local = this.tmp.set(x,0,z).applyMatrix4(group.inverse);
      for (let i=group.start; i<group.end; i++) {
        const { box: b, detail } = this.colliders[i];
        if (!detail && b.min.y < y + head + 0.12 && b.max.y > y + 0.025 && overlaps(b,local.x,local.z)) return false;
      }
      if (group.shapes?.some(s => inWay(s.shape,local.x,local.z,y+0.025,y+head+0.12,FOOT))) return false;
    }
    return this.sketches.clear(x,y+0.025,z,y+head+0.12,FOOT);
  }
  // For somebody walking: the walls, and the stones along rivers and falls. Plants ask only for
  // the walls, so nothing that grows today moves.
  bodyClear(x:number,y:number,z:number,head:number,from?:{x:number;z:number}|null) {
    return clearVans(this.state.vans,x,y,z,head,from)&&this.clear(x,y,z,head)&&this.water.crags.clear(x,y,z,head,from);
  }
  get hasRoof() { return !!this.roofs.cap.count || this.sketches.hasRoof; }
  // Inspection only. Keep the colliders, support and authored room intact.
  private slice?:{index:number;level:number;volume:THREE.Box3};
  get floorVolume(){return this.slice?.volume;}
  get floorName(){
    if(this.slice)return ["Cellar","Ground floor","Upstairs"][this.slice.level+1];
  }
  showLevel(level?:number):void{
    const index=level===undefined?this.slice?.index:this.pick?.index;
    if(index===undefined)return;
    const b=this.state.blocks[index];
    if(level!==undefined&&(!b?.floors||level===1&&!b.floors.above||level===-1&&!b.floors.below))return;
    const group=this.ranges[index];
    if(level===undefined)this.slice=undefined;
    else{
      const volume=group.bounds.clone();
      volume.min.y=(b.y+(level===1?b.h+deck:level===-1?-cellar:0))/1000;
      volume.max.y=this.maxHeightM;
      this.slice={index,level,volume};
    }
    this.cutaway(level!==undefined);
    for(let i=group.start;i<group.end;i++){
      const part=this.colliders[i];
      if(!part.ceiling)this.maskPart(i,false,group.matrix);
    }
    this.boxes.instanceMatrix.needsUpdate=true;
    this.sketches.mask(...this.detailMask());
    this.details.viewer(undefined,this.detailMask(),!this.lastOverview);
    this.highlight();
  }
  private detailMask(){
    return this.slice?.level?[...this.masked,this.slice.index]:this.masked;
  }
  private hiddenFloor(i:number){
    const p=this.colliders[i];
    return !!this.slice&&this.slice.index===p.index&&this.slice.level!==p.level;
  }
  groundCutaway=false;
  isolateGround(hide:boolean) {
    if (hide===this.groundCutaway) return;
    if (hide) this.cutaway(true);
    this.groundCutaway=hide;
    for(const [index,group] of this.ranges.entries()){
      if(!this.state.blocks[index]?.loft || this.masked.includes(index))continue;
      for(let i=group.start;i<group.end;i++){
        if(!this.colliders[i].upper)continue;
        this.maskPart(i,hide,group.matrix);
      }
    }
    this.boxes.instanceMatrix.needsUpdate=true;
  }
  cutaway(hide: boolean):void {
    this.near.restore();
    this.detailSample.invalidate();
    if(!hide&&this.slice)return this.showLevel();
    if(!hide) this.isolateGround(false);
    this.roofs.cutaway = hide;
    this.sketches.cutaway(hide);
    this.preview.cutaway(hide);
    for (const mesh of this.roofs.meshes) mesh.visible = !hide && mesh.count > 0;
    this.hangPanels();
  }
  // Intersect only the small analytic brush boxes. During a drag use the plane through its first point.
  private readonly contact=new THREE.Vector3();
  readonly faceNormal=new THREE.Vector3();
  readonly aimDir=new THREE.Vector3();
  private readonly aimFrom=new THREE.Vector3();
  get surfaceSlot(){return this.hover ? this.state.blocks[this.hover.index]?.finish ?? "gray" : "ground";}
  get onSoil(){return !this.hover;}
  aim(o: THREE.Vector3, d: THREE.Vector3, terrain: THREE.Vector3 | null, landing: boolean, selectReach=1000) {
    if(!landing && this.tool==="land" && this.layer==="river" && this.riverMode!=="channel"){
      if(this.rockMode && this.start && Math.abs(d.y)>.001){
        // Hold the grab height so the first movement doesn't jump through the rock.
        const t=(this.start[1]-o.y)/d.y;
        if(t>0)return this.at.copy(d).multiplyScalar(t).add(o);
      }
      const hit=this.water.crags.hit(this.ray.set(o,d));
      if(hit && (!terrain||hit.distanceToSquared(o)<terrain.distanceToSquared(o)))return hit;
    }
    if(this.tool==="water" && !landing){
      const hit=this.water.hit(o,d,terrain ? terrain.distanceTo(o) : 1000);
      return hit ? this.at.set(hit.x,hit.y,hit.z) : terrain;
    }
    if((this.tool==="plant"||this.tool==="land") && !landing)return terrain;
    this.ray.set(o, d);
    this.aimDir.copy(d);
    this.aimFrom.copy(o);
    this.faceNormal.set(0,1,0);
    this.hover = null;
    this.hoverCopy = undefined;
    this.shapeHit=undefined;
    this.penFace.over=undefined;
    this.penFace.eye.copy(this.ray.origin);
    if(!landing && this.penFace.selected && this.tool==="select"){
      const dot=this.penFace.reach(this.ray,this.at);
      this.penFace.light();
      if(dot){this.hover={index:this.penFace.selected.room,light:false};return dot;}
    }
    if(!landing && this.penFace.editing){
      const hit=this.penFace.project(this.ray,this.at);
      if(hit!==undefined)return hit;
    }
    if (this.acting) return this.acting.act === "lay" ? this.at.copy(this.acting.at) : this.ray.intersectPlane(this.acting.plane, this.at);
    if (this.handles.active !== undefined) return this.handles.project(this.ray, this.at);
    if (this.tool === "select" && !this.shapeAct && !landing && !this.penFace.editing && !this.fitOpening && !this.penFace.selected && this.handles.mesh.visible) {
      const handle = this.handles.hit(this.ray, this.at);
      if (handle) return handle;
    }
    if (this.start && this.tool !== "light" && this.tool !== "spawn" && Math.abs(d.y) > 0.0001) {
      const t = (this.start[1] - o.y) / d.y;
      if (t >= 0) {
        this.ray.at(t,this.at);
        if (this.sketching && (Math.abs(this.at.x)>this.halfExtent/1000 || Math.abs(this.at.z)>this.halfExtent/1000)) return null;
        return this.at;
      }
    }
    let best = terrain ? o.distanceToSquared(terrain) : Infinity;
    let hit = terrain;
    for (const group of this.ranges) {
      if (!this.ray.intersectsBox(group.bounds)) continue;
      const local = this.localAim.copy(this.ray).applyMatrix4(group.inverse);
      for (let i=group.start; i<group.end; i++) {
        const { box, index, floor, ceiling, detail } = this.colliders[i];
        if (detail || this.hiddenFloor(i) || (this.groundCutaway && this.colliders[i].upper) || (ceiling && this.roofs.cutaway) || !local.intersectBox(box, this.tmp)) continue;
        if((this.tool==="sign"||this.tool==="effect"||this.tool==="decal"||this.tool==="light"||this.shapeAct) && this.contact.copy(this.tmp).applyMatrix4(group.matrix).distanceToSquared(o)<=best){
          const n=this.faceNormal.set(0,0,0);
          let edge=Infinity;
          for(const axis of ["x","y","z"] as const)for(const side of ["min","max"] as const){
            const gap=Math.abs(this.tmp[axis]-box[side][axis]);
            if(gap<edge){edge=gap;n.set(0,0,0);n[axis]=side==="min"?-1:1;}
          }
          n.transformDirection(group.matrix);
        }
        this.tmp.applyMatrix4(group.matrix);
        const dist = o.distanceToSquared(this.tmp);
        if (dist > best) continue;
        best = dist;
        this.hover = { index, light: false };
        hit = landing && !floor ? null : this.at.copy(this.tmp);
      }
    }
    const sketch=this.sketches.aim(this.ray,best,this.at,this.tool==="sign"||this.tool==="effect"||this.tool==="decal"||this.tool==="light"||this.shapeAct?this.faceNormal:undefined);
    if (sketch) {
      best=o.distanceToSquared(this.at);
      this.hover={index:sketch.index,light:false};
      hit=landing && !sketch.support ? null : this.at;
    }
    if (!this.start && !landing && this.tool && this.tool!=="sign" && this.tool!=="effect" && this.tool!=="decal" && this.tool!=="select" && this.tool!=="light" && this.tool!=="water") {
      const guide=hit && this.alignment.find(hit.x*1000,hit.z*1000,hit.y*1000,this.model.scale.x);
      this.alignment.show(guide ?? undefined,(hit?.y ?? 0)+0.03,this.model.scale.x);
    }
    if (this.tool === "select" && !landing) {
      if((!this.penFace.mode||this.penFace.selected)&&!this.fitOpening&&faceCuts.open){
        for(const [room,boxes] of this.shapeBoxes.entries()){
          const group=this.ranges[room];
          if(!boxes.length||!this.ray.intersectsBox(group.bounds))continue;
          const ray=this.localAim.copy(this.ray).applyMatrix4(group.inverse);
          for(const {index,box} of boxes){
            if(!ray.intersectBox(box,this.tmp))continue;
            const dist=this.tmp.applyMatrix4(group.matrix).distanceToSquared(o);
            if(dist>best+1e-6)continue;
            best=dist;
            this.shapeHit={room,index};
            this.hover={index:room,light:false};
            hit=this.at.copy(this.tmp);
          }
        }
      }
      // Drawing on a face and fitting a door or window go before a model that stands there.
      const model = this.penFace.mode || this.fitOpening || this.shapeAct ? undefined : this.models?.pick(this.ray, Math.sqrt(best));
      if (model) {
        best = o.distanceToSquared(model.at);
        this.hoverCopy = { hash: model.hash, copy: model.copy };
        this.hover = null;
        this.shapeHit = undefined;
        hit = this.at.copy(model.at);
      }else if(this.fitOpening?.project?.(this.ray,best,this.at)){
        hit=this.at;this.hover=this.pick;
      }
      // The editor icons have a fixed screen size even at tabletop scale.
      const radius=Math.max(hit ? .115 : .3,Math.min(4,.012/this.model.scale.x));
      if(!this.fitOpening?.preview)for (let i = 0; i < this.state.lights.length; i++) {
        if(!this.bulbs[i].visible)continue;
        const p = this.bulbs[i].position;
        const dist = o.distanceToSquared(p);
        if (dist < best && this.ray.distanceSqToPoint(p) < radius*radius) {
          best = dist;
          this.hover = { index: i, light: true };
          this.hoverCopy = undefined;
          hit = this.at.copy(p);
        }
      }
      // A shallow ray can leave the map before reaching the riverbed.
      // Only try water after every ordinary Select target has missed.
      if(uxFixes.open && !hit && d.y<0 && !this.penFace.mode && !this.fitOpening){
        const water=this.water.hit(o,d,Math.min(1000,selectReach));
        if(water)return this.at.set(water.x,water.y,water.z);
      }
    }
    if(!landing && this.fitOpening?.preview){
      const room=hit?this.roomToFit():undefined;
      this.pane.visible=this.threshold.visible=false;
      this.fitOpening.preview(room===undefined?undefined:this.wallAt(room,hit!),this.at,this.opening,room);
    }
    return hit;
  }
  /** Whether a place, in the map's own metres, is inside a wall, a floor or a rock, or within `room` metres of one. For the view, as `standing`. */
  holds(p:THREE.Vector3,room:number){
    const at=new THREE.Vector3();
    for(const group of this.ranges){
      if(group.bounds.distanceToPoint(p)>room)continue;
      at.copy(p).applyMatrix4(group.inverse);
      for(let i=group.start;i<group.end;i++){
        const {box,detail,ceiling,upper}=this.colliders[i];
        if(!detail && !this.hiddenFloor(i) && !(this.groundCutaway&&upper) && !(ceiling&&this.roofs.cutaway) && box.distanceToPoint(at)<=room)return true;
      }
      if(group.shapes?.some(s=>!(s.ceiling&&this.roofs.cutaway)&&touches(s.shape,spot(at),room)))return true;
    }
    return this.water.crags.holds(p,room);
  }
  /** The nearest building, path or rock on this ray, up to `ground`: for the view, which no tool has a say in. */
  standing(ray:THREE.Ray,ground:THREE.Vector3|null){
    const o=ray.origin,at=new THREE.Vector3();
    let hit=ground,best=ground ? o.distanceToSquared(ground) : Infinity;
    const take=(p:THREE.Vector3)=>{const d=o.distanceToSquared(p);if(d<best){best=d;hit=p.clone();}};
    for(const group of this.ranges){
      if(!ray.intersectsBox(group.bounds))continue;
      const local=ray.clone().applyMatrix4(group.inverse);
      for(let i=group.start;i<group.end;i++){
        const {box,detail,ceiling,upper}=this.colliders[i];
        if(!detail && !this.hiddenFloor(i) && !(this.groundCutaway&&upper) && !(ceiling&&this.roofs.cutaway) && !box.containsPoint(local.origin) && local.intersectBox(box,at))take(at.applyMatrix4(group.matrix));
      }
    }
    if(this.sketches.aim(ray,best,at))take(at);
    const rock=this.water.crags.hit(ray);
    if(rock)take(rock);
    return hit;
  }
  /** Whether this ray, in the map's own metres, meets a dot of the chosen room. */
  onDot(ray: THREE.Ray) {
    return this.tool === "select" && this.handles.mesh.visible && this.handles.meets(ray);
  }
  clearRoomFocus(){
    this.penFace.cancel();
    this.fitOpening=undefined;
    this.wallTarget=undefined;
    this.highlight();
  }
  private fitting?:import("./build-openings.js").OpeningTool;
  get fitOpening(){return this.fitting;}
  set fitOpening(value:import("./build-openings.js").OpeningTool|undefined){
    if(this.fitting?.preview)this.opening.visible=false;
    this.fitting=value;
  }
  /** The room a frame in hand would go to: the chosen one, or in Build whichever one points at. */
  private roomToFit(){
    const {hover,pick}=this;
    if(pick && hover && !hover.light && (hover.index===pick.index || this.fitOpening?.preview && this.state.blocks[hover.index].type==="room"))return hover.index;
  }
  begin(at: THREE.Vector3) {
    if(this.tool==="select" && this.penFace.take(at))return true;
    // With a drawing tool in hand another shape is chosen as without it, and the tool stays.
    const beside=this.penFace.selected&&this.shapeHit&&!this.hover?.light?this.penFace.kept:undefined;
    if(this.tool==="select" && this.penFace.mode && !beside){
      if(!this.pick||!this.selectedBlock)return false;
      const i=this.pick.index;
      const target=this.hover?.index===i&&!this.hover.light?touched(this.selectedBlock,at,this.wallAt(i,at)):undefined;
      return this.penFace.begin(this.state,i,target?.side==="out"||typeof target?.on==="number"?undefined:target?.on,at,this.interval,this.screenUp,this.aimDir);
    }
    if(this.tool==="select" && this.shapeAct && this.selectedBlock?.shape){
      const own=!!this.hover && !this.hover.light && this.hover.index===this.pick!.index,normal=this.faceNormal.clone();
      // On open ground the slope under the hand, from one pace to each side.
      if(!this.hover && this.soil){
        const h=(x:number,z:number)=>this.soil!(at.x+x,at.z+z) ?? at.y,slope=[h(-.5,0)-h(.5,0),h(0,-.5)-h(0,.5)];
        if(slope.every(Number.isFinite))normal.set(slope[0]!,1,slope[1]!).normalize();
      }
      this.acting={act:this.shapeAct,from:this.selectedBlock,own,at:at.clone(),normal,plane:new THREE.Plane().setFromNormalAndCoplanarPoint(normal,at)};
      this.start=at.toArray();
      this.act(at);
      return true;
    }
    if(this.tool==="select" && this.fitOpening){
      const fit=this.fitOpening,room=this.roomToFit();if(!fit.preview)this.fitOpening=undefined;
      fit(room===undefined?undefined:this.wallAt(room,at),at,room);
      return false;
    }
    if(this.rockMode){
      const hit=this.water.crags.pick(at);
      // Painted outcrops share the river mesh, but edits address river recipes only.
      const rock=this.pickedRock=hit && this.waterMarks[hit.mark]?.falls ? hit : undefined;
      this.pick=null;
      this.highlight();
      if(!rock)return false;
      this.start=at.toArray();
      this.rockDrag={x:rock.x,z:rock.z};
      return true;
    }
    if (this.tool === "select") {
      if(this.shapeHit&&!this.hover?.light){
        this.copy=undefined;
        const {room,index}=this.shapeHit;
        this.pick={index:room,light:false};
        this.wallTarget=this.contactFace=undefined;
        this.penFace.select(this.state.blocks[room],room,index,at,beside);
        this.highlight();
        return true;
      }
      this.penFace.cancel();
      const selected = this.selectedBlock;
      const hit = this.hover;
      this.chooseFace();
      this.went = undefined;
      this.contactFace = hit && !hit.light ? {
        pick: hit, target: touched(this.state.blocks[hit.index], at, this.wallAt(hit.index, at)),
      } : undefined;
      // A first tap selects. Drag the selected surface itself to reposition.
      if (selected && (this.handles.begin(this.ray, at, this.screenUp) ||
          (this.hover && !this.hover.light && this.pick?.index === this.hover.index && this.handles.slide(this.ray, at)))) {
        if (this.contactFace && this.pick && hit?.index === this.pick.index) this.contactFace.pick = this.pick;
        // A dot of a long path belongs to one of its pieces, and that one is chosen from now on.
        const bead = typeof this.handles.active === "number" ? this.handles.beads[this.handles.active] : undefined;
        if (bead && this.pick && bead.index !== this.pick.index) this.pick = { index: bead.index, light: false };
        const body = this.handles.active === "move", wall = body ? this.hover ? this.wallAt(this.hover.index, at) : undefined : this.wallOfDot();
        if (body) this.moving = [...connected(this.state,this.pick!.index)];
        if (body || wall !== undefined) {
          this.tapped = { wall, was: this.wallTarget };
          this.wallTarget = undefined;
        }
        this.start = at.toArray();
        this.lastDelta = 0;
        this.pending = this.selectedBlock;
        return true;
      }
      this.copy = this.hoverCopy;
      const again = !!this.hover && !this.hover.light && !this.pick?.light && this.pick?.index === this.hover.index;
      this.pick = this.hover;
      // Pointed at, the whole piece is chosen. A room that is chosen already gives the wall one points at, and that wall gives the room again.
      const was = this.wallTarget;
      this.wallTarget = undefined;
      if (again||this.building&&this.handles.focus==="Face"&&this.selectedBlock?.type==="room") this.chooseWall(this.wallAt(this.hover!.index, at), was);
      this.highlight();
      return false;
    }
    this.pressed = this.hover && !this.hover.light ? { index: this.hover.index, at: at.clone(), from: this.aimFrom.clone() } : undefined;
    this.pick = null;
    this.workPlane = undefined;
    this.sharedEdge = undefined;
    this.anchorGuide=false;
    this.startedOnSoil=this.onSoil;
    this.start = at.toArray();
    this.alignment.reset();
    this.stroke.visible=false;
    if(this.tool==="spawn"||this.tool==="zone"){
      this.move(at);
      return true;
    }
    if(this.tool==="land"){
      this.samples=[];this.heights=[];
      this.draftMark={kind:this.layer,...(this.layer==="road"?{road:{...this.road}}:{}),radius:this.radius,points:[],...(["pond","river"].includes(this.layer)?{natural:true as const,depth:this.waterDepth}:{}),...(this.layer==="forest"?{fringe:this.forestFringe,scale:this.plantScale,...(this.forestSow?{sow:structuredClone(this.forestSow)}:{real:true as const,...(this.forestMix?{mix:[...this.forestMix]}:{})})}:{}),...(this.layer==="region"?{set:this.regionSet,softness:this.regionSoftness}:{})};
      if(this.layer==="pond"&&this.enclosePond)this.draftMark.enclosed=true;
      if(this.layer==="outcrop")this.draftMark.formation={...this.formation};
      if(this.layer==="river")this.draftMark.falls=this.flowOptions();
      if(this.facingAt && surfaces3D.some(k=>k===this.layer)){
        this.draftMark.facing=[];
        this.draftMark.softness=this.softness??(this.state.paint?.geology??highland).softness;
      }
      this.traceLand(at);return true;
    }
    if(this.tool==="plant"){
      this.lastDab=undefined;
      this.draftPlants=[...this.state.plants??[]];
      this.plantChanged=false;
      this.plant(at);
      return true;
    }
    if (this.sketching) {
      this.samples=[];
      this.forgetPath();
      const hovered=this.hover && !this.hover.light && this.state.blocks[this.hover.index];
      if (hovered && this.tool==="wall" && hovered.type==="wall" && this.alignment.mode==="Magnet") {
        this.start[1]=hovered.y/1000;
      }
      if (hovered && this.tool==="path" && hovered.sketch?.width) this.start[1]=(hovered.y+160)/1000;
      if (this.tool==="path") {
        const from=endNear(this.state.blocks,[at.x*1000,at.z*1000],at.y*1000,this.endReach,b=>b.sketch!.width===this.pathWidth);
        if (from) { this.pathPen.reset(from); this.start[1]=(from.block.y+160)/1000; }
      }
      this.outline.visible=false;
      this.sample(at);
      return true;
    }
    if (this.tool!=="light" && this.alignment.mode==="Magnet") {
      const guide=this.alignment.find(at.x*1000,at.z*1000,at.y*1000,this.model.scale.x);
      if (guide) {
        this.start=[guide.x/1000,guide.height/1000,guide.z/1000];
        this.anchorGuide=true;
      }
    }
    if (this.tool === "room" && this.hover && !this.hover.light) {
      const room = this.state.blocks[this.hover.index];
      if (room.type === "room" && !room.sketch) {
        // Starting on the edge of a neighbour should extend its storey.
        const {x,z} = toPlan(room.frame,at.x*1000,at.z*1000,true);
        this.workPlane = room.frame;
        this.anchorGuide=false;
        this.start = [x/1000,at.y,z/1000];
        const nearest = [room.x,room.x+room.w,room.z,room.z+room.d];
        const distances = nearest.map((v,i) => Math.abs((i < 2 ? x : z)-v));
        const min = Math.min(...distances);
        if (min <= room.thickness + 1) {
          const i = distances.indexOf(min);
          this.sharedEdge = i < 2 ? 0 : 2;
          this.start[this.sharedEdge] = nearest[i]/1000;
          this.start[1] = (room.y - 50) / 1000;
        }
      }
    }
    this.move(at);
    return true;
  }
  private samples: Point[] = [];
  private traceError = "";
  private readonly guideLine = new THREE.BufferGeometry();
  private guidePoints = new THREE.BufferAttribute(new Float32Array((MAX_SAMPLES+2)*3),3);
  private readonly stroke = new THREE.Line(this.guideLine,new THREE.LineBasicMaterial({
    color:0xffdb93,transparent:true,depthTest:false,depthWrite:false,
  }));
  private readonly pondPoints = new THREE.BufferAttribute(new Float32Array(256*3),3);
  private readonly pondFill = new THREE.Mesh(new THREE.BufferGeometry().setAttribute("position",this.pondPoints).setIndex(new THREE.BufferAttribute(new Uint16Array(256*3),1)),
    new THREE.MeshBasicMaterial({color:0x53cfff,transparent:true,opacity:.28,side:THREE.DoubleSide,depthTest:false,depthWrite:false}));
  private drawLine(points: Point[],y: number,close: boolean,valid: boolean,heights?: number[]) {
    if(this.guidePoints.count<points.length+1){
      this.guideLine.dispose();
      this.guidePoints=new THREE.BufferAttribute(new Float32Array((points.length*2)*3),3);
      this.guideLine.setAttribute("position",this.guidePoints);
    }
    const p=this.guidePoints;
    for (let i=0;i<points.length+Number(close);i++) {
      const q=points[i%points.length];
      p.setXYZ(i,q[0]/1000,y+(heights?.[i%points.length] ?? 0)/1000,q[1]/1000);
    }
    p.needsUpdate=true;
    p.clearUpdateRanges();
    p.addUpdateRange(0,(points.length+Number(close))*3);
    this.guideLine.setDrawRange(0,points.length+Number(close));
    this.stroke.material.color.setHex(valid ? 0xffdb93 : 0xff6859);
    this.stroke.visible=true;
  }
  private showSketch(...all: Block[]) {
    const b=all[0];
    this.preview.reset();
    for(const p of all)this.addTo(this.preview,p);
    this.preview.finish();
    this.outline.visible=false;
    this.showOpening();
    if (b.sketch?.entrance!==undefined) {
      const pts=knots(b), i=b.sketch.entrance;
      const [x,z]=worldPoint(b,pts[i]), [u,v]=worldPoint(b,pts[(i+1)%pts.length]);
      this.threshold.visible=true;
      this.threshold.position.set((x+u)/2000,b.y/1000+0.01,(z+v)/2000);
      this.threshold.scale.set(entranceSize(b).width/1000,0.02,1.2);
      this.threshold.rotation.y=-Math.atan2(v-z,u-x);
    }
  }
  private addTo(layer:SketchLayer,b:Block){
    const color=b.tint ?? this.state.paint?.finishes?.[b.finish]?.color ?? (this.state.paint ?? original)[b.finish];
    if(b.shape)layer.addShapes(b,0,(architecture(b) as ShapePart[]).map(part=>({part,kind:0,color,roof:false})));
    else layer.add(b,0,color);
  }
  /** The middle line of a whole path, on its surface. */
  private drawPath(blocks:Block[],valid=true){
    const {points,heights}=pathLine(blocks,blocks.map((_,i)=>i),knotHeights);
    this.drawLine(points,(blocks[0].y+blocks[0].h)/1000,false,valid,heights);
  }
  private readonly pathPen=new PathPen();
  private laidPieces=0;
  /** The line as the path takes it now, for the moment the hand lets go. */
  private pathHand?:Point[];
  private forgetPath(){
    this.pathPen.reset();
    this.laid.reset();
    this.laidPieces=0;
    this.pathHand=undefined;
  }
  /** What becomes of the pieces of a path while one of its dots or all of it is pulled: by the piece's number, what stands there then. */
  private pathEdit?:Map<number,Block[]>;
  /** A pull on a path: the piece that was pressed as it becomes, the others along with it. */
  private pullPath(selected:Block,at:THREE.Vector3):Block|undefined{
    const {active}=this.handles,index=this.pick!.index,line=this.chosenPieces;
    const all=(edit:(b:Block)=>Block)=>{this.pathEdit=new Map(line.map(i=>[i,[edit(this.state.blocks[i])]]));return this.pathEdit.get(index)![0];};
    if(typeof active==="number"){
      const [x,z]=this.align(at,undefined,index);
      if(this.lastKnot && x===this.lastKnot[0] && z===this.lastKnot[1])return;
      this.lastKnot=[x,z];
      const p=toPlan(selected.frame,x,z,true),pts=knots(selected);
      pts[this.handles.beads[active].knot]=[Math.round(p.x),Math.round(p.z)];
      const laid=relay(this.state.blocks,index,selected,pts,this.pathRules);
      if(laid.why || !laid.blocks.length)throw Error(laid.why??noRoom);
      this.pathEdit=new Map([[index,laid.blocks]]);
      return laid.blocks[0];
    }
    if(active==="move"){
      const dx=at.x-this.start![0],dz=at.z-this.start![2],step=this.interval;
      if(this.pending===selected && Math.hypot(dx,dz)*this.model.scale.x<0.004)return;
      return all(b=>shifted(b,Math.round(dx*1000/step)*step,Math.round(dz*1000/step)*step));
    }
    const delta=this.handles.delta(at,this.interval);
    if(this.lastDelta===delta)return;
    this.lastDelta=delta;
    if(active==="turn"){
      const frame=angleFrame({...selected,...boxOfPath(this.state.blocks,line)},(selected.frame?.angle??0)+delta);
      return all(b=>({...b,frame}));
    }
    const {y}=pull(selected,"up",delta,this.halfExtent,this.maxHeightM>24);
    return all(b=>({...b,y}));
  }
  /** What the drawing is like. One that goes on from a path's end is that path, so it looks like it. */
  private penRules(y=this.start![1]):Rules{
    const {from}=this.pathPen;
    return {...this.pathRules,like:from?.block ?? likePath(this.pathWidth,Math.round(y*1000),this.finish)};
  }
  /** How high the ground or the path is where the hand is now, in mm. */
  private pathTop=0;
  /** How near to a path's end counts as meant: most of its width, and never less than a hand can aim at on a small map. */
  private get endReach(){return Math.max(this.pathWidth*.75,12/this.model.scale.x);}
  private samplePath(pts:Point[],y:number){
    const pen=this.pathPen;
    pen.turns(pts[pts.length-1],this.pathWidth);
    const at=pen.lay(this.pathHand=pts,this.penRules(y));
    if(at){
      // What lies before the joint is done. The hand's own points go on from there.
      const line=this.samples;
      let n=0;
      line.forEach((q,i)=>{if(distance(q,at)<distance(line[n],at))n=i;});
      this.samples=[at,...line.slice(n+1)];
    }
    if(pen.done.length!==this.laidPieces){
      for(const b of pen.done.slice(this.laidPieces))this.addTo(this.laid,b);
      this.laidPieces=pen.done.length;
      this.laid.finish();
    }
    this.pending=pen.blocks.at(-1)??null;
    if(pen.tail.length){this.showSketch(...pen.tail);this.drawPath(pen.blocks,!pen.why);}
    else this.drawLine(pts,y+0.08,false,true);
  }
  private align(at: THREE.Vector3, start?: Point, skip=-1, step=this.interval) {
    const x=at.x*1000, z=at.z*1000;
    const guide=this.alignment, scale=this.model.scale.x;
    const match=guide.find(x,z,at.y*1000,scale,skip,start);
    guide.show(match,at.y+0.03,scale,start);
    if (match && guide.mode==="Magnet") return [match.x,match.z] as Point;
    return [Math.round(x/step)*step,Math.round(z/step)*step] as Point;
  }
  private sample(at: THREE.Vector3) {
    const points=this.samples, first=points[0], tool=this.tool!;
    if (tool==="zone" || tool==="effect" || tool==="decal" || tool==="sign" || tool==="spawn" || tool==="select" || tool==="shape" || tool==="light" || tool==="plant" || tool==="land" || tool==="water") return;
    const closed=tool==="room" || tool==="floor";
    const y=this.start![1], scale=this.model.scale.x;
    const tol=Math.min(240,Math.max(45,3/scale));
    // Quantise only the finished corners and endpoints. Rounding every raw
    // sample turns a diagonal into a staircase and can fold a wide path.
    let p=this.align(at,first,-1,1);
    this.pathTop=at.y*1000;
    if (points.length && distance(points[points.length-1],p)<tol*0.6) return;
    if (points.length===MAX_SAMPLES) {
      this.samples=points.filter((_,i)=>i%2===0);
    }
    const line=this.samples;
    if (closed && line.length>=3 && this.alignment.mode!=="Off" && distance(first,p)<Math.max(100,this.alignment.radius(scale)*1.4)) {
      p=first;
      this.alignment.show({x:p[0],z:p[1],height:y*1000,name:"Close"},y+0.03,scale);
    }
    line.push(p);
    this.traceError="";
    this.pending=null;
    this.preview.reset();
    this.showOpening();
    const controls=tool==="path" && this.steadyPath ? pathControls(line,this.pathWidth,scale,Infinity)
      : simplify(line,closed,Math.max(tol,tool==="path" ? this.pathWidth*.1 : 0),tool==="path" ? Infinity : undefined);
    const pts: Point[]=[];
    for (const point of controls) {
      let q=point;
      if (!this.free && (closed || point===line[0] && !this.pathPen.done.length || point===p)) {
        const m=this.alignment.mode==="Magnet" && this.alignment.find(...point,y*1000,scale,-1,first);
        if (!m) q=[Math.round(point[0]/this.snap)*this.snap,Math.round(point[1]/this.snap)*this.snap];
      }
      // A coarse grid can pull the endpoint over the preceding bend.
      // Retain the snapped end and drop only the tiny, overlapping hook.
      if (tool==="path" && this.steadyPath && point===p) {
        while(pts.length>1 && distance(pts[pts.length-1],q)<this.pathWidth*.5)pts.pop();
      }
      if (!pts.length || distance(pts[pts.length-1],q)>=100) pts.push(q);
    }
    if (closed && pts.length>1 && distance(pts[0],pts[pts.length-1])<100) pts.pop();
    if (tool==="path") {
      if (pts.length>=2) this.samplePath(pts,y);
      else this.drawLine(pts,y+0.08,false,true);
      return;
    }
    if (pts.length>=(closed?3:2)) {
      const b=trace(tool,pts,Math.round(y*1000),this.height,this.thickness,this.finish,this.pathWidth);
      try {
        if (b.type==="room" && (b.w<3000 || b.d<3000)) throw Error("Draw a room at least 3 m across.");
        if (b.type==="room" && this.profile) Object.assign(b,{profile:this.profile,roof:true,windows:true,trim:true});
        if (b.type==="room") b.sketch!.entrance=pathDoor(b,this.state.blocks) ?? b.sketch!.entrance;
        validateSketch(b,this.halfExtent,this.maxHeightM>24);
        this.pending=b;
        this.showSketch(b);
      } catch (e) { this.traceError=(e as Error).message; }
    }
    this.drawLine(pts,y+0.08,closed && pts.length>=3,!this.traceError);
  }
  /** The piece a drawing tool was pressed on, as long as the hand hasn't gone on from there. */
  pressed?: { index: number; at: THREE.Vector3; from: THREE.Vector3 };
  move(at: THREE.Vector3) {
    // A hand is never quite still. Far off or along the ray a tremble is metres, so what counts is also how far it looks from there.
    const p=this.pressed;
    if(p && p.at.distanceTo(at)>Math.max(.15,.012/this.model.scale.x) && at.distanceTo(p.from)>.05 &&
      p.at.clone().sub(p.from).angleTo(at.clone().sub(p.from))>.012)this.pressed=undefined;
    if(this.penFace.drawing)return this.penFace.move(at);
    if(this.acting)return this.act(at);
    if (!this.start || !this.tool || this.tool==="sign" || this.tool==="effect"||this.tool==="decal") return;
    if(this.tool==="zone"){
      this.draftZone=drawZone(this.zoneKind,this.start,at.toArray(),this.interval,this.zoneChannel,this.zoneLevel,this.zoneCue,
        this.draftZone?.id??crypto.randomUUID().replaceAll("-","").slice(0,12));
      this.onZonePreview?.(this.draftZone);
      return;
    }
    if(this.tool==="spawn"){
      const snap=(v:number)=>Math.round(v*1000/this.interval)*this.interval||0;
      const x=snap(at.x), z=snap(at.z);
      const floor=this.hover && !this.hover.light ? Math.round(at.y*1000) : undefined;
      if(this.draftSpawn?.x===x && this.draftSpawn.z===z && this.draftSpawn.floor===floor)return;
      const {kind,id,yaw}=entrance(this.state.entities);
      this.draftSpawn={kind,id,yaw,x,z,...(floor===undefined?{}:{floor})};
      this.onSpawnPreview?.(this.draftSpawn);
      return;
    }
    if(this.rockDrag && this.pickedRock){
      const clamp=(x:number)=>Math.max(-this.halfExtent,Math.min(this.halfExtent,Math.round(x)));
      const prev=this.rockDrag;
      const x=clamp(this.pickedRock.x+(at.x-this.start[0])*1000), z=clamp(this.pickedRock.z+(at.z-this.start[2])*1000);
      this.rockDrag={x,z};
      this.outline.position.x+=(x-prev.x)/1000;
      this.outline.position.z+=(z-prev.z)/1000;
      const floor=this.bed?.(x,z,Infinity);
      if(floor!==undefined&&Number.isFinite(floor))this.outline.position.y=floor*.001+this.outline.scale.y*.1;
      return;
    }
    if(this.tool==="land")return this.traceLand(at);
    if(this.tool==="water")return;
    if(this.tool==="plant")return this.plant(at);
    if (this.tool==="path" || this.sketching) { this.sample(at); return; }
    if (this.tool === "light") {
      this.target.copy(at).addScaledVector(up, this.lightHeight * 0.001);
      // Pressed on a wall it stands before it. In the wall's own face it lights the wall in blocks: the stones and grooves
      // drawn there lie a little behind that face, which then shades them, one step of its shadow map and not the next.
      if (this.hover && Math.abs(this.faceNormal.y) < .5) this.target.addScaledVector(this.faceNormal, offWall);
      this.outline.visible=false;
      this.lightGuides.select(this.target,this.light,true);
      return;
    } else {
      let b: Block;
      const old = this.pending;
      if (this.tool === "select") {
        if (this.handles.active===undefined || !this.selectedBlock) return;
        if (isPath(this.selectedBlock)) {
          if (this.handles.active!=="move" && !this.traceError && this.handles.stationary(at,this.model.scale.x) && this.pending===this.selectedBlock) return;
          try {
            const next=this.pullPath(this.selectedBlock,at);
            if (!next) return;
            this.pending=next;
            this.traceError="";
            const pieces=[...this.pathEdit!.values()].flat();
            for (const p of pieces) validateSketch(p,this.halfExtent,this.maxHeightM>24);
            this.sketches.mask(...this.pathEdit!.keys());
            this.showSketch(...pieces);
            this.drawPath(pieces);
          } catch(e) {
            this.traceError=(e as Error).message;
            this.preview.reset();
            this.sketches.mask();
          }
          return;
        }
        if (typeof this.handles.active==="number") {
          const selected=this.selectedBlock;
          if (!this.traceError && this.handles.stationary(at,this.model.scale.x) && old===selected) return;
          if (this.handles.clipping || this.handles.active<0) {
            try {
              b=this.handles.reshapeFace(selected,this.handles.active,at,this.interval);
              // Snapped controller motion often repeats the same outline.
              // Avoid rebuilding its walls, windows and roof every frame.
              if (!this.traceError && b.sketch && old?.sketch && b.x===old.x && b.z===old.z &&
                  b.sketch.points.length===old.sketch.points.length &&
                  b.sketch.points.every(([x,z],i)=>x===old.sketch!.points[i][0] && z===old.sketch!.points[i][1])) return;
              this.traceError="";
            } catch(e) {
              this.traceError=(e as Error).message;
              this.stroke.visible=false;
              this.preview.reset();
              this.maskSelection(false);
              this.sketches.mask();
              return;
            }
            if (b===selected) {
              this.pending=selected;
              this.preview.reset();
              this.maskSelection(false);
              this.sketches.mask();
              this.stroke.visible=false;
              return;
            }
          } else {
            const [x,z]=this.align(at,undefined,this.pick!.index);
            if (this.lastKnot && x===this.lastKnot[0] && z===this.lastKnot[1]) return;
            this.lastKnot=[x,z];
            const p=toPlan(selected.frame,x,z,true), line=knots(selected);
            line[this.handles.active]=[Math.round(p.x),Math.round(p.z)];
            b=settle(selected,reshape(selected,line));
          }
        } else if (this.handles.active === "move") {
          const dx = at.x - this.start[0], dz = at.z - this.start[2];
          // Ignore a small amount of controller jitter on taps at tabletop scale.
          if (old === this.selectedBlock && Math.hypot(dx,dz)*this.model.scale.x < 0.004) return;
          const step = this.interval;
          b = shifted(this.selectedBlock, Math.round(dx*1000/step)*step, Math.round(dz*1000/step)*step);
        } else {
          const delta = this.handles.delta(at, this.interval);
          if (this.lastDelta === delta) return;
          this.lastDelta = delta;
          if (this.handles.active === "turn") {
            b = { ...this.selectedBlock, frame: angleFrame(this.selectedBlock,(this.selectedBlock.frame?.angle ?? 0) + delta) };
          } else b = pull(this.selectedBlock, this.handles.active, delta,this.halfExtent,this.maxHeightM>24);
        }
      } else if (this.free && this.tool === "wall") {
        const [x,z]=this.align(at,[this.start[0]*1000,this.start[2]*1000]);
        b = freeWall(this.start,[x/1000,at.y,z/1000],this.height,this.thickness,this.finish);
      } else {
        const start=toPlan(this.workPlane,this.start[0]*1000,this.start[2]*1000);
        const guide=this.alignment.find(at.x*1000,at.z*1000,this.start[1]*1000,this.model.scale.x,-1,[start.x,start.z]);
        this.alignment.show(guide,at.y+0.03,this.model.scale.x,[start.x,start.z]);
        const lock=guide && this.alignment.mode==="Magnet";
        const end=toPlan(this.workPlane,lock ? guide.x : at.x*1000,lock ? guide.z : at.z*1000,true);
        b = footprint(this.tool,this.start,[end.x/1000,at.y,end.z/1000],this.interval,this.tool==="shape"?this.shapeHeight:this.height,this.thickness,this.finish,this.sharedEdge,this.anchorGuide,!!lock);
        if (this.tool==="shape" && b.w>=100 && b.d>=100) b = drawnShape(b,this.shapeKind,this.start,[end.x/1000,at.y,end.z/1000]);
        if (this.workPlane) b.frame = this.workPlane;
      }
      this.pending = b;
      if (b.shape) {
        // The thing itself follows the hand, not small boxes.
        this.traceError="";
        this.preview.reset();
        const chosen=this.selectedBlock?.shape && this.pick!.index;
        try {
          readShape(b,b.shape);
          if (chosen!==undefined && !(this.copying && this.handles.active==="move")) this.sketches.mask(chosen);
          this.showSketch(b);
          this.outline.material.color.setHex(0xffbb58);
        } catch (e) {
          this.traceError=(e as Error).message;
          this.outline.material.color.setHex(0xff6a56);
        }
        this.orientOutline(b);
        this.outline.scale.set(b.w,b.h,b.d).multiplyScalar(.001);
        this.outline.visible=true;
        return;
      }
      if (b.sketch) {
        this.traceError="";
        this.preview.reset();
        try {
          validateSketch(b,this.halfExtent,this.maxHeightM>24);
          if (this.selectedBlock?.sketch) this.sketches.mask(this.pick!.index);
          else this.maskSelection(true,[this.pick!.index]);
          this.showSketch(b);
        } catch (e) {
          this.traceError=(e as Error).message;
          this.maskSelection(false);
          this.sketches.mask();
        }
        this.drawLine(knots(b).map(p=>worldPoint(b,p)),(b.y+b.h)/1000,!isStrip(b),!this.traceError,b.sketch.grades?knotHeights(b):undefined);
        return;
      }
      if (this.tool !== "select" && b.type === "room") {
        if (this.profile) Object.assign(b, { profile: this.profile, roof: true, windows: true, trim: true });
        this.inferred = this.door === "Auto" ? approach(b, this.state.blocks) : undefined;
        b.door = this.door === "Auto" ? this.inferred ?? "+Z" : this.door;
      }
      if (!old || old.x !== b.x || old.y !== b.y || old.z !== b.z || old.w !== b.w || old.d !== b.d ||
          old.frame?.angle !== b.frame?.angle || old.h !== b.h || old.door !== b.door || old.thickness !== b.thickness || old.finish !== b.finish) {
        this.showOpening(b);
        this.ghost.visible = b.w >= 100 && b.d >= 100 && (b.type !== "room" || this.opening.visible);
        if (this.ghost.visible) {
          this.invalid = "";
          let parts: Part[];
          try {
            if (this.moving.length > 1) {
              // For a whole building preview only its envelopes, bounded by
              // MAX_BLOCKS even when every room has dozens of trim pieces.
              const dx = b.x-this.selectedBlock!.x, dz = b.z-this.selectedBlock!.z;
              parts = this.moving.map(i => ({...shifted(this.state.blocks[i],dx,dz)}));
              this.maskSelection(true, this.moving);
            } else if (this.handles.active && this.pick) {
              const draft = { ...this.state, blocks: this.state.blocks.slice() };
              const changed = resize(draft, this.pick.index, b);
              const ports = sockets(draft.blocks, draft.joints);
              parts = changed.flatMap(i => architecture(draft.blocks[i], ports[i]));
              this.maskSelection(true, changed);
            } else parts = architecture(b);
          } catch (e) {
            this.invalid = (e as Error).message;
            this.ghost.visible = false;
            this.maskSelection(false);
            this.outline.material.color.setHex(0xff6a56);
            return;
          }
          this.outline.material.color.setHex(0xffbb58);
          this.ghost.material.color.setHex(b.tint ?? this.state.paint?.finishes?.[b.finish]?.color ?? (this.state.paint ?? original)[b.finish]);
          this.transform(b.frame,this.previewFrame);
          if(this.groundCutaway)parts=parts.filter(p=>!p.upper);
          // What isn't a box is followed by small ones while it is dragged.
          const boxes=parts.flatMap(p=>chipsOf(p)).slice(0,this.ghost.instanceMatrix.count);
          this.ghost.count = boxes.length;
          for (const [i, p] of boxes.entries()) {
            this.previewMatrix.makeScale(p.w / 1000, p.h / 1000, p.d / 1000)
              .setPosition((p.x + p.w / 2) / 1000, (p.y + p.h / 2) / 1000, (p.z + p.d / 2) / 1000);
            this.ghost.setMatrixAt(i, shapeMatrix(this.previewMatrix,p.stringer).premultiply(this.previewFrame));
          }
          this.ghost.instanceMatrix.clearUpdateRanges();
          this.ghost.instanceMatrix.addUpdateRange(0, boxes.length * 16);
          this.ghost.instanceMatrix.needsUpdate = true;
        }
      }
      this.orientOutline(b);
      this.outline.scale.set(Math.max(0.02, b.w * 0.001), b.h * 0.001, Math.max(0.02, b.d * 0.001));
    }
    this.outline.visible = true;
  }
  /** The chosen shape as it lies on what was pressed, or with the line drawn so far cut through it. */
  private act(to: THREE.Vector3) {
    const { act, from, own, at, normal } = this.acting!, index = this.pick!.index;
    this.pending = null;
    this.traceError = "";
    if (act === "lay") {
      if (own) this.traceError = "Press what it should lie on, not the shape itself.";
      else this.pending = layOn(from, at.clone().multiplyScalar(1000), normal);
    } else if (!own) this.traceError = "Start the cut on the chosen shape.";
    else {
      // The grid lies in the face that is cut, from the middle of the piece.
      const middle = middleOf(from), right = Math.abs(normal.y) > .99 ? new THREE.Vector3(1, 0, 0).applyQuaternion(standing(from)).projectOnPlane(normal).normalize() : new THREE.Vector3(0, 1, 0).cross(normal).normalize();
      const over = normal.clone().cross(right), step = this.interval, deep = at.clone().multiplyScalar(1000).sub(middle).dot(normal);
      const near = (p: THREE.Vector3) => { const v = p.clone().multiplyScalar(1000).sub(middle); return middle.clone().addScaledVector(normal, deep).addScaledVector(right, Math.round(v.dot(right) / step) * step).addScaledVector(over, Math.round(v.dot(over) / step) * step); };
      const a = near(at), z = near(to), line = z.clone().sub(a);
      if (line.length() < 100) this.traceError = "Drag a longer line across the shape.";
      else {
        const way = line.normalize().cross(normal);
        // What the middle of the piece belongs to stays.
        if (middle.clone().sub(a).dot(way) > 0) way.negate();
        this.pending = cutShape(from, a, way);
        this.drawLine([[a.x, a.z], [z.x, z.z]], 0, false, true, [a.y, z.y]);
      }
    }
    if (this.pending) try { readShape(this.pending, this.pending.shape); } catch (e) { this.traceError = (e as Error).message; }
    this.preview.reset();
    this.sketches.mask(...(this.pending && !this.traceError ? [index] : []));
    if (this.pending && !this.traceError) this.showSketch(this.pending);
  }
  /** The chosen shape as it would stand, while a ring is dragged. */
  draftShape(b?: Block) {
    this.preview.reset();
    this.sketches.mask(...(b && this.pick ? [this.pick.index] : []));
    if (b) this.showSketch(b);
    else this.highlight();
  }
  private framed = false;
  /** The frame round the chosen model, where it is now. */
  private frameCopy() {
    const c = this.selectedCopy && this.copy, box = c && this.models?.frame(c.hash, c.copy);
    if (!box) {
      if (this.framed) { this.framed = false; this.highlight(); }
      return;
    }
    this.framed = true;
    this.outline.position.copy(box.center);
    this.outline.rotation.y = box.yaw;
    this.outline.scale.copy(box.size).clampScalar(0.02, Infinity);
    this.outline.visible = true;
  }
  private orientOutline(b: Block) {
    boxOf(b).getCenter(this.outline.position).applyMatrix4(this.transform(b.frame,this.previewFrame));
    if (b.shape) this.outline.quaternion.copy(standing(b));
    else this.outline.rotation.set(0,-radians(b.frame),0);
  }
  private showOpening(b?: Block) {
    this.pane.visible = false;
    this.threshold.visible = this.opening.visible = !!b && b.type === "room" && b.w >= 3000 && b.d >= 3000;
    if (!this.opening.visible || !b) return;
    this.opening.material.color.setHex(0x91ffcf);
    const side = b.door ?? "+Z";
    const across = side === "+X" || side === "-X";
    const sign = side === "+X" || side === "+Z" ? 1 : -1;
    const door = entranceSize(b);
    this.opening.position.set(
      b.x + b.w / 2 + (across ? sign * (b.w - b.thickness) / 2 : 0),
      b.y + door.height / 2,
      b.z + b.d / 2 + (across ? 0 : sign * (b.d - b.thickness) / 2),
    ).multiplyScalar(0.001);
    this.opening.position.applyMatrix4(this.transform(b.frame,this.previewFrame));
    this.opening.rotation.y = this.threshold.rotation.y = -radians(b.frame);
    this.threshold.position.copy(this.opening.position);
    this.threshold.position.y = (b.y + 10) / 1000;
    this.threshold.scale.set(across ? 1.2 : door.width / 1000, 0.02, across ? door.width / 1000 : 1.2);
    this.opening.scale.set(across ? b.thickness : door.width, door.height, across ? door.width : b.thickness).multiplyScalar(0.001);
  }
  // Keep collision at the committed revision. Hide only the old instance
  // transforms while the ghost is shown, restoring them even on cancellation.
  private maskPart(i:number,hide:boolean,plan:THREE.Matrix4){
    const box=this.colliders[i].box,size=box.getSize(this.tmp);
    const matrix=hide||this.hiddenFloor(i) ? this.previewMatrix.makeScale(0,0,0) :
      this.previewMatrix.makeScale(size.x,size.y,size.z).setPosition(box.getCenter(this.tmp));
    const slot=this.slots[i];
    this.boxes.setMatrixAt(slot,shapeMatrix(matrix,this.colliders[i].stringer).premultiply(plan));
    this.boxes.instanceMatrix.addUpdateRange(slot*16,16);
  }
  private masked: number[] = [];
  private maskSelection(hide: boolean, changed: number[] = []) {
    if (hide === !!this.masked.length) return;
    const owners = hide ? changed : this.masked;
    this.near.restore();
    this.masked = hide ? owners : [];
    this.detailSample.invalidate();
    this.details.viewer(undefined,this.detailMask(),!this.lastOverview);
    this.sketches.mask(...this.detailMask());
    this.roofs.mask(owners, hide);
    for (const index of owners) {
      const { start, end, matrix: plan } = this.ranges[index];
      for (let i = start; i < end; i++) {
        const { upper, ceiling } = this.colliders[i];
        if (ceiling || (upper && this.groundCutaway)) continue;
        this.maskPart(i,hide,plan);
      }
    }
    this.hangPanels();
    this.boxes.instanceMatrix.needsUpdate = true;
  }
  overlays() {
    return [this.penFace.mesh,this.lightGuides.group,this.pondFill,this.stroke,this.alignment.mesh,this.preview.mesh,this.laid.mesh, this.handles.mesh, this.ghost, this.opening, this.threshold, this.pane, this.outline];
  }
  cancel() {
    this.penFace.cancel();
    this.fitOpening=undefined;
    this.acting=undefined;
    this.draftMark=undefined;
    this.rockDrag=undefined;
    if(this.draftZone){this.draftZone=undefined;this.onZonePreview?.();}
    if(this.draftSpawn){
      this.draftSpawn=undefined;
      this.onSpawnPreview?.();
    }
    if(this.draftPlants){
      this.draftPlants=undefined;
      this.plantGrid=undefined;
      if(this.plantChanged)this.refreshPlants();
    }
    this.maskSelection(false);
    this.sketches.mask();
    this.preview.reset();
    this.forgetPath();
    this.pathEdit=undefined;
    this.alignment.reset();
    this.stroke.visible=this.pondFill.visible=false;
    this.samples=[];
    this.traceError="";
    this.invalid = "";
    this.outline.material.color.setHex(0xffbb58);
    this.handles.active = undefined;
    this.tapped = undefined;
    this.lastKnot=undefined;
    this.moving = [];
    this.ghost.visible = false;
    this.inferred = undefined;
    this.start = null;
    this.pending = null;
    this.highlight();
  }
  private selectLightGuide(){
    const bulb=this.pick?.light && this.bulbs[this.pick.index];
    this.lightGuides.select(bulb && bulb.visible ? bulb.position : undefined,this.selectedLight);
  }
  private contactFace?: { pick: NonNullable<Blockout["pick"]>; target?: Target };
  get materialTarget() { return this.contactFace?.pick === this.pick ? this.contactFace?.target : undefined; }
  // A menu choice supersedes the ray only until the next pick or wall.
  private faceChoice?:{pick:Blockout["pick"];wall:Blockout["wallTarget"];target:Target};
  get chosenFace(){
    const c=this.faceChoice;
    return c && c.pick===this.pick && c.wall===this.wallTarget ? c.target : undefined;
  }
  chooseFace(target?:Target){
    this.faceChoice=target?{pick:this.pick,wall:this.wallTarget,target}:undefined;
  }
  restoreFace(hit?:Target,choice?:Target){
    this.contactFace=this.pick&&hit?{pick:this.pick,target:hit}:undefined;
    this.chooseFace(choice);
  }
  /**
   * An Undo took away the opening or shape that was chosen in this piece. Its panel and the tool in hand stay, but until something
   * is pressed again Delete has nothing to take: never the wall or the room around it.
   */
  private went?:{pick:Blockout["pick"];wall:Blockout["wallTarget"]};
  get nothingLeft(){return !!this.went&&!!this.pick&&this.went.pick===this.pick&&this.went.wall===this.wallTarget;}
  /** Taken as something is pointed at. What it gives back says whether that same thing is pointed at now, unchanged. */
  holdAim(){
    const {hover,hoverCopy:copy,shapeHit:shape,state:was}=this,poses=(s:Studio,hash:string)=>s.models?.find(a=>a.hash===hash)?.poses;
    return ()=>{
      const {hover:on,hoverCopy:onCopy,shapeHit:onShape,state:now}=this;
      if(!hover!==!on||!copy!==!onCopy||!shape!==!onShape)return false;
      if(hover&&on&&(hover.light!==on.light||(hover.light?sameAgain(was.lights,now.lights,hover.index):sameAgain(was.blocks,now.blocks,hover.index))!==on.index))return false;
      if(copy&&onCopy&&(copy.hash!==onCopy.hash||sameAgain(poses(was,copy.hash),poses(now,copy.hash),copy.copy)!==onCopy.copy))return false;
      return !shape||!onShape||sameAgain(was.blocks,now.blocks,shape.room)===onShape.room&&shape.index===onShape.index;
    };
  }
  /**
   * Taken before somebody else's edit stands, or a step of Undo or Redo. What it gives back finds what is chosen again
   * afterwards, or chooses nothing.
   */
  holdChoice(own=false){
    const {pick,wallTarget:wall,contactFace:face,chosenFace,nothingLeft,pickedRock:rock,copy,state:was}=this,shape=this.penFace.selected;
    return ()=>{
      const now=this.state;
      // Also for their own Undo and Redo: a change to nothing but models never passes keepCopy.
      if(copy){
        const poses=(s:Studio)=>posesOf(s,copy.hash);
        const at=sameAgain(poses(was),poses(now),copy.copy,own);
        this.copy=at<0?undefined:{...copy,copy:at};
        this.highlight();
      }
      if(rock){
        const mark=sameAgain(was.marks,now.marks,rock.mark,own);
        this.pickedRock=mark<0?undefined:{...rock,mark};
      }
      if(!pick)return;
      const index=pick.light?sameAgain(was.lights,now.lights,pick.index,own):sameAgain(was.blocks,now.blocks,pick.index,own);
      const before=pick.light?undefined:was.blocks[pick.index],after=pick.light?undefined:now.blocks[index];
      let cut=wall?.cut,drawn:number|undefined,gone=nothingLeft;
      // One's own step may have changed what is in its walls: the chosen opening or shape is followed there.
      if(before&&after){
        if(wall&&wall.index===pick.index&&wall.cut>=0){
          const on=(b:Block)=>b.openings?.filter(o=>o.wall===wall.wall)??[],from=on(before);
          cut=sameAgain(from,on(after),from[wall.cut]?wall.cut:from.length?0:-1,own);
          // Without an opening it was the wall itself that was chosen.
          if(cut<0&&from.length)gone=true;
        }
        if(wall&&wall.index===pick.index&&!hosts(after).includes(wall.wall))gone=true;
        if(shape){
          drawn=sameAgain(before.cuts,after.cuts,shape.index,own);
          if(drawn<0)gone=true;
        }
      }
      const same=index===pick.index&&this.pick===pick,shown=drawn===undefined||drawn<0||this.penFace.selected?.cut===after!.cuts![drawn];
      if(same&&cut===wall?.cut&&shown&&gone===nothingLeft)return;
      if(!same)this.pick=index<0?null:{...pick,index};
      this.wallTarget=this.pick&&wall?.index===pick.index?{...wall,index,cut:cut!}:undefined;
      this.contactFace=this.pick&&face?.pick===pick?{pick:this.pick,target:face.target}:undefined;
      this.chooseFace(this.pick?chosenFace:undefined);
      if(!this.pick)this.fitOpening=undefined;
      if(this.pick&&drawn!==undefined&&drawn>=0&&(!same||!shown))this.penFace.select(after!,index,drawn);
      this.went=gone?{pick:this.pick,wall:this.wallTarget}:undefined;
      this.highlight();
    };
  }
  /** One wall of the chosen room and which of its openings, -1 for the wall itself. */
  wallTarget?:{index:number;wall:Host;cut:number};
  /** A press on a room that is chosen already. It moves the room, or chooses one wall of it where nothing moved. */
  private tapped?:{wall?:Host;was?:{index:number;wall:Host;cut:number}};
  private chooseWall(wall:Host|undefined,was:typeof this.wallTarget){
    if(wall===undefined||!this.pick||was?.index===this.pick.index&&was.wall===wall)return;
    this.wallTarget={index:this.pick.index,wall,cut:-1};
  }
  /** The wall whose resize dot is held. Seen from above, the dot stands in the middle of the wall, where one presses. */
  private wallOfDot():Host|undefined{
    const b=this.selectedBlock,side=this.handles.active;
    if(b?.type!=="room"||this.handles.clipping)return;
    const all=hosts(b),wall=typeof side==="number"?side<0?all[-side-1]:undefined:all.find(w=>w===side);
    return wall===undefined||b.gone?.includes(wall)?undefined:wall;
  }
  /** The wall of a room at this place, in metres. None on its floor or roof, or where the wall is gone. */
  private wallAt(index:number,at:THREE.Vector3):Host|undefined{
    const b=this.state.blocks[index],y=at.y*1000;
    if(b?.type!=="room"||y<b.y+100||y>b.y+b.h+5)return;
    const p=toPlan(b.frame,at.x*1000,at.z*1000,true),rim=corners(b),all=hosts(b);
    let best=b.thickness/2+60,found:Host|undefined;
    rim.forEach((a,i)=>{
      const n=nearest(a,rim[(i+1)%rim.length],[p.x,p.z]),d=Math.hypot(n[0]-p.x,n[1]-p.z);
      if(d<best&&!b.gone?.includes(all[i])){best=d;found=all[i];}
    });
    return found;
  }
  /** The door of the chosen room is what a press takes now: nothing is being drawn, and no other wall was chosen. */
  get doorChosen(){
    const t=this.wallTarget,b=this.selectedBlock;
    return b?.type==="room"&&this.tool==="select"&&!this.penFace.mode&&!this.penFace.selected&&!this.fitOpening&&(!t||t.index!==this.pick?.index||
      t.wall===front(b)&&!chosenCut(b.openings?.filter(o=>o.wall===t.wall),t.cut));
  }
  /** One wall was chosen by pointing at it, or the room again: what a press on Delete would take now. */
  get chosenWords(){
    const t=this.wallTarget,b=this.selectedBlock;
    if(!b)return "Selection cleared";
    if(this.nothingLeft)return "Nothing chosen to delete";
    return t&&t.index===this.pick?.index&&t.cut<0?"One wall chosen · Delete takes only this wall":b.type;
  }
  private highlightWall(b:Block) {
    const target=this.wallTarget;
    if(!target || this.tool!=="select" || target.index!==this.pick?.index || b.type!=="room" || this.nothingLeft)return;
    const i=hosts(b).indexOf(target.wall);
    if(i<0)return;
    const pts=corners(b),a=pts[i],c=pts[(i+1)%pts.length],dx=c[0]-a[0],dz=c[1]-a[1];
    const length=Math.hypot(dx,dz);
    const cut=chosenCut(b.openings?.filter(o=>o.wall===target.wall),target.cut);
    const along=(cut?.offset??0)*(!b.sketch&&i>=2?-1:1)/length;
    const height=cut?.height??b.loft?.rise??b.h;
    this.threshold.visible=false;
    this.opening.visible=true;
    // Red, like Delete, where the wall was taken out.
    const gone=!!b.gone?.includes(target.wall),color=gone?0xff9d8f:0x91ffcf;
    this.opening.material.color.setHex(color);
    this.pane.visible=!cut;
    this.pane.material.color.setHex(color);
    this.pane.material.opacity=gone?.15:.4;
    this.opening.rotation.y=-radians(b.frame)-Math.atan2(dz,dx);
    this.opening.position.set(a[0]+dx*(.5+along),b.y+(cut?.sill??0)+height/2,a[1]+dz*(.5+along))
      .multiplyScalar(.001).applyMatrix4(this.transform(b.frame,this.previewFrame));
    this.opening.scale.set(cut?.width??length,height,b.thickness+20).multiplyScalar(.001);
    if(this.building&&cut)highlightPair(this.state,target.index,cut,this.opening);
    this.pane.position.copy(this.opening.position);
    this.pane.rotation.copy(this.opening.rotation);
    this.pane.scale.copy(this.opening.scale);
  }
  highlight() {
    this.selectLightGuide();
    const b = this.selectedBlock;
    this.penFace.sync(b,this.pick?.index);
    this.handleSetup();
    this.stroke.visible=false;
    if(this.slice||this.penFace.selected){
      this.handles.mesh.visible=this.outline.visible=this.opening.visible=this.pane.visible=this.threshold.visible=false;
      return;
    }
    if (b?.sketch) {
      this.showOpening();
      this.highlightWall(b);
      this.outline.visible=false;
      if (this.tool==="select" && isPath(b)) this.drawPath(this.chosenPieces.map(i=>this.state.blocks[i]));
      else if (this.tool==="select") this.drawLine(knots(b).map(p=>worldPoint(b,p)),(b.y+b.h)/1000,!isStrip(b),true,knotHeights(b));
      return;
    }
    this.showOpening(b);
    if(b)this.highlightWall(b);
    this.outline.visible = !!b;
    this.outlineRock();
    if (b) {
      this.orientOutline(b);
      this.outline.scale.set(b.w, b.h, b.d).multiplyScalar(0.001);
    }
  }
  /** Puts a drawn path into the world: all of it, or as much as the world takes, with a line that says why. */
  private keepPath(s:Studio,path:Block[],why:string){
    const n=s.blocks.length;
    for(let k=path.length;;k--){
      s.blocks.length=n;
      s.blocks.push(...path.slice(0,k));
      try{
        const next=layout(s,this.halfExtent,this.maxHeightM>24);
        this.pick={light:false,index:next.blocks.length-1};
        this.aside=why||undefined;
        return next;
      }catch(e){
        if(k<=1)throw e;
        why="The path ends here: "+(e as Error).message;
      }
    }
  }
  finishDrag(after = 0, gradeSoil = false) {
    if(this.penFace.drawing){
      const {selected,kept}=this.penFace;
      const s=this.penFace.release(this.state);
      if(s===this.state)return s;
      try{return layout(s,this.halfExtent,this.maxHeightM>24);}
      catch(e){
        this.penFace.cancel();
        if(selected)this.penFace.select(this.state.blocks[selected.room],selected.room,selected.index,undefined,roundShapes.open?kept:undefined);
        else if(roundShapes.open&&kept)this.penFace.arm(kept);
        this.highlight();
        throw e;
      }
    }
    if(this.rockDrag){
      const move=this.rockDrag, rock=this.pickedRock;
      this.cancel();
      return !rock||Math.hypot(move.x-rock.x,move.z-rock.z)<45?this.state:this.editRock(move);
    }
    const s = structuredClone(this.state);
    const b = this.pending;
    if (this.acting) {
      const error = this.traceError, index = this.pick!.index;
      this.cancel();
      if (error || !b) throw Error(error || "Choose a shape first.");
      this.shapeAct = undefined;
      s.blocks[index] = b;
      return layout(s,this.halfExtent,this.maxHeightM>24);
    }
    const pulled = this.handles.active;
    const tapped = this.tapped;
    const spawn=this.draftSpawn,zone=this.draftZone;
    const pen=this.pathPen,hand=this.pathHand,edit=this.pathEdit;
    // The hand let go where the path had not followed it yet.
    if(this.tool==="path" && hand){
      const rules=this.penRules(),{like}=rules,own=(b:Block)=>JSON.stringify([b.finish,b.cladding,b.tint,b.look]),place=hand[hand.length-1];
      const to=endNear(this.state.blocks,place,this.pathTop,this.endReach,b=>b.sketch!.width===like.sketch!.width && b.h===like.h && own(b)===own(like) && (b.y===like.y || !!rules.ground && !pen.from));
      if(!to || !pen.meet(to,hand,rules))pen.lay(hand,rules,true);
    }
    const path=this.tool==="path"?pen.finished:[],ends=[pen.from,pen.to],why=pen.why;
    const error=this.traceError, plants=this.draftPlants, mark=this.draftMark, heights=this.heights;
    this.aside=undefined;
    this.cancel();
    if (error) throw Error(error);
    if(zone){
      s.zones=[...(s.zones??[]),zone];
      const next=layout(s,this.halfExtent,this.maxHeightM>24);
      this.zoneSelection=zone.id;
      return next;
    }
    if(spawn){
      const prior=this.state.entities?.[0];
      if(prior && prior.x===spawn.x && prior.z===spawn.z && prior.floor===spawn.floor)return this.state;
      s.entities=[spawn];
      return layout(s,this.halfExtent,this.maxHeightM>24);
    }
    if(mark){
      if(mark.kind==="grow"||mark.kind==="shrink"||mark.kind==="clear"){
        s.plants=s.plants?.filter(p=>{
          if(p.form)return true;
          if(distanceSquared(mark,p.x,p.z)>mark.radius**2)return true;
          if(mark.kind==="clear")return false;
          p.scale=Math.min(maxScale,Math.max(20,Math.round((p.scale??100)*(mark.kind==="grow"?1.25:.8))));
          return true;
        });
      }
      if(mark.falls?.layer && mark.points.length<2)throw Error("Drag downhill to add a stream.");
      const ground=(x:number,z:number)=>this.soil?.(x,z)??NaN,water=(x:number,z:number)=>waterHeight(this.plan,x,z);
      if(mark.enclosed){
        const {line,radius,points}=drawnPond(mark.points.map(([x,z],i)=>[x,z,heights[i]]),mark.radius),level=pondLevel(line,radius,ground,water);
        mark.radius=radius;
        mark.points=points.map(([x,z])=>[x,z,level]);
      }
      if(mark.kind==="pond" || mark.kind==="river"){
        settleWater(mark,{ground,water,sea:s.sea,half:this.halfExtent,low:this.maxHeightM>24?-128000:-8000,high:this.maxHeightM*1000});
        mark.after=after;
      }
      if(mark.kind==="pond" && s.marks)s.marks=pourInto(s.marks,mark);
      if(waterJoins.open && mark.kind==="river" && !mark.falls?.layer) mark.joins??=true;
      (s.marks??=[]).push(mark);
      if(mark.kind==="pond")this.aside=fillPond(s,mark,ground,water);
      return layout(s,this.halfExtent,this.maxHeightM>24);
    }
    if(plants){
      if(!this.plantChanged)return this.state;
      if(this.pickPlant)this.pickPlant=false;
      this.singlePlant=false;this.copyPlant=undefined;
      s.plants=plants;
      return layout(s,this.halfExtent,this.maxHeightM>24);
    }
    if (path.length) {
      for(const end of ends)if(end)s.blocks[end.index]=end.block;
      return this.keepPath(s,path,why);
    }
    if (this.tool==="path" && why) throw Error(why);
    if (!b && this.tool==="path") throw Error(this.free ? "Drag at least 10 cm to draw a path." : "Drag past the next grid point or turn off Snap.");
    if (!b && this.sketching) throw Error("Trace a longer shape.");
    if (pulled !== undefined && b && this.pick) {
      const p = this.selectedBlock!;
      if ((p.sketch===b.sketch || JSON.stringify(p.sketch)===JSON.stringify(b.sketch)) && p.frame?.angle === b.frame?.angle && p.x === b.x && p.y === b.y && p.z === b.z && p.w === b.w && p.h === b.h && p.d === b.d) { if (tapped && (pulled === "move" || tapped.wall !== undefined)) { this.chooseWall(tapped.wall, tapped.was); this.highlight(); } return this.state; }
      if (edit) {
        // What is added goes to the end of the list, so no number changes.
        for (const [i, laid] of edit) put(s, i, laid);
        const line = piecesOf(s.blocks, this.pick.index);
        if (typeof pulled === "number" && line.length > 1) refit(s, line, this.follow ? this.terrain : undefined);
      } else if (pulled === "move" && this.copying) {
        const by = { x: b.x-p.x, z: b.z-p.z }, to = copyPiece(s, this.pick.index, by), next = layout(s,this.halfExtent,this.maxHeightM>24);
        this.pick = { light: false, index: to };
        this.copied = { at: placeOf(to, next.blocks[to]!), by };
        return next;
      } else if (pulled === "move") translate(s, this.pick.index, b.x-p.x, b.z-p.z);
      else resize(s, this.pick.index, b);
      return layout(s,this.halfExtent,this.maxHeightM>24);
    }
    if (b) {
      if (b.w < 100 || b.d < 100) throw Error("Drag out a larger footprint.");
      if(gradeSoil && this.startedOnSoil && b.type==="room") b.blend=1500;
      s.blocks.push(b);
    } else if (this.tool === "light") {
      const [x, y, z] = this.target.toArray().map((v) => Math.round(v * 1000));
      const soil=this.soil?.(x,z);
      if(!this.hover && soil!==undefined && !Number.isFinite(soil))throw Error("Place the light over solid ground.");
      s.lights.push({ x, y, z, ...this.light, ...(!this.hover && soil!==undefined && Number.isFinite(soil)?{aboveSoil:y-soil}:{}) });
    } else throw Error("Choose a brush.");
    const next = layout(s,this.halfExtent,this.maxHeightM>24);
    this.pick = { light: !b, index: (b ? next.blocks : next.lights).length - 1 };
    return next;
  }
}

// Two passes of every height the plants of a full 640 m map look at. Past this a stroke has to plant the whole map again:
// Lantern Tarn alone looks at 71,498.
export const probeLimit=2*(5*largeLimits.trees+largeLimits.grass);

function* refreshGroundProbes(heights:StrokeProbes,keys:string[],span:number,sample:Ground,read?:ReadonlyMap<number,number>,touched?:Touched){
  const changed=new Map<number,number>();
  let n=0;
  for(const key of heights.near(keys,span,touched)){
    if(++n%256===0)yield;
    const x=Math.round(key/1048576),z=key-x*1048576,height=heights.get(key);
    const next=read?.get(key)??sample(x,z)??0;
    if(!Object.is(next,height)){changed.set(key,next);heights.set(key,next);}
  }
  return changed;
}
