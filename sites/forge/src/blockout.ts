import {padsFor,padWeight} from "./voxel/foundations.js";
import {parseKey} from "./voxel/field.js";
import type { RegionMaps } from "./region-stage.js";
import {plantFilter,rootReach,type RegionCover} from "./region-cover.js";
import { registerWireTiers } from "./editor-preview.js";
import {largeLimits} from "./regional-budget.js";
import { LightGuides } from "./light-guides.js";
import { lightGain } from "./light-lod.js";
import {ViewSample} from "./detail.js";
import { type Zone, type Cue } from "./zones.js";
import { type Spawn } from "./entities.js";
import { Landscape, N, small } from "./landscape.js";
import {Wind} from "./wind.js";
import {Atmosphere} from "./atmosphere.js";
import {Weather} from "./weather.js";
import {Water} from "./water.js";
import {CoatingShader,layerGLSL,normalGLSL} from "./coating-shader.js";
import { weathered,weatherTile } from "./weathering.js";
export { groundMaterial } from "./weathering.js";
import {plantHeight} from "./growth.js";
import {roadAt,roadSide} from "./roads.js";
import {GroundRegions} from "./region-paint.js";
import type {Road} from "./road-data.js";
import { Planting, type Seed } from "./planting.js";
import { surfaceTile, surfaceKind } from "./finishes.js";
import { Alignment } from "./alignment.js";
import { corners } from "./voxel/face-edit.js";
import { hosts, type Host } from "./voxel/openings.js";
import { type Ground, isStrip, knots, knotHeights, MAX_SAMPLES, worldPoint, type Point } from "./voxel/sketch.js";
import { SketchLayer } from "./sketch-layer.js";
import { radians, type Frame } from "./voxel/frame.js";
import { Roofs } from "./roofs.js";
import { sockets } from "./voxel/joints.js";
import { architecture, MAX_PARTS, type Part } from "./voxel/architecture.js";
import { Handles } from "./handles.js";
import { StrokeInput } from "./stroke-input.js";
import {sampleMaps,applyNormal} from "./packed-maps.js";
import * as THREE from "three";
import { type Face, layout, studio, MAX_BLOCKS, MAX_LIGHTS, MAX_GRASS, MAX_TREES, type Plant, type Mark, type Layer, type Block, type Brush, type Finish, type Studio } from "./voxel/studio.js";

import { gridColors as colors, construction, original, type Paint, type Profile } from "./catalog.js";

export type Tool = Brush | "zone" | "effect" | "decal" | "sign" | "spawn" | "land" | "plant" | "path" | "light" | "select";
// Use the same circular footprint to find support and clearance. Otherwise the leading
// edge hits a threshold before the centre reaches it, and the trailing edge catches on exit.
const FOOT = 0.23;
function overlaps(b: THREE.Box3, x: number, z: number) {
  const dx = Math.max(0, b.min.x - x, x - b.max.x);
  const dz = Math.max(0, b.min.z - z, z - b.max.z);
  return dx * dx + dz * dz < FOOT * FOOT;
}

const boxOf = (p: Part) =>
  new THREE.Box3(
    new THREE.Vector3(p.x, p.y, p.z).multiplyScalar(0.001),
    new THREE.Vector3(p.x + p.w, p.y + p.h, p.z + p.d).multiplyScalar(0.001),
  );

/** Recipe-space grid. Box faces and the terrain share a metre. Fade subpixel lines by footprint in each eye. */
function gridMaterial(instanced: boolean, guides: { value: number }, traced=false,coat?:CoatingShader,shade?:CoatingShader["shade"]) {
  const building=instanced || traced;
  const mat = new THREE.MeshLambertMaterial({ color: instanced ? 0xffffff : colors.gray });
  mat.onBeforeCompile = (shader) => {
    coat?.bind(shader,weatherTile());
    shade?.probes.bindGrid(shader);
    shader.uniforms.showGuides = guides;
    if(building) shader.uniforms.forgeTile={value:surfaceTile()};
    shader.vertexShader =
      (building ? "attribute float finishKind; varying float surfaceKind;\n" : "") + (instanced ? "attribute vec2 planCenter;\n" : "") +
      "varying vec3 coord;\nvarying vec3 axis;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\naxis=abs(normal);\n" + (instanced ? `
          surfaceKind=finishKind;
          // Measure in the brush plane so an oblique wall still has metre marks.
          coord.xz=planCenter+position.xz*vec2(length(instanceMatrix[0].xz),length(instanceMatrix[2].xz));
          coord.y=instanceMatrix[3].y+position.y*instanceMatrix[1].y;
        ` : traced ? "coord=position;surfaceKind=finishKind;" : "coord=position;"),
      );
    shader.fragmentShader =
      (building ? "uniform sampler2D forgeTile; varying float surfaceKind;\n" : "") +
      `
      uniform float showGuides;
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
      ${building ? "float styleId=mod(surfaceKind,8.); if(styleId<0.5){" : ""}
      float minor=ruled(plane*4.,.82);
      float major=ruled(plane,1.3);
      float section=ruled(plane*.25,1.65);
      diffuseColor.rgb*=1.-showGuides*(.16*minor+.32*major);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.84,.89,.97),section*.55*showGuides);
      ${building ? `} else if(styleId>2.5){
        vec4 texel=texture2D(forgeTile,plane*.5);
        float shade=styleId<3.5?texel.r:styleId<4.5?texel.g:styleId<5.5?texel.b:texel.a;
        diffuseColor.rgb*=shade*1.16;
      }else if(styleId>1.5){totalEmissiveRadiance+=diffuseColor.rgb*0.85;}` : ""}
    `,
      );
    if(coat) shader.fragmentShader=shader.fragmentShader
      .replace("#include <alphamap_fragment>",`
        int coatSlot=surfaceKind>=8.?8:7;
        float coatWeight=1.;
        float coatShade=1.;
        float stackWeight=1.;
        vec2 coatUV=plane;
        float forgeHeight=0.;
        ${layerGLSL}
        ${sampleMaps}
        #include <alphamap_fragment>`)
      .replace("#include <normal_fragment_maps>",`
        #include <normal_fragment_maps>
        if(coatOn||fgPack.x>=0.){${normalGLSL}
        ${applyNormal}}`);
  };
  mat.customProgramCacheKey = () => (instanced ? "building-grid" : traced ? "trace-grid" : "terrain-grid");
  return mat;
}

export class Blockout {
  halfExtent=32000;
  maxHeightM=24;
  get coatings(){return this.cladding;}
  captureObjects(){return [this.boxes,...this.roofs.meshes,this.sketches.mesh].filter(m=>m.visible);}
  readonly guides = { value:1 };
  private cladding=new CoatingShader();
  get materialAtlas(){return this.cladding.atlas;}
  readonly sketches = new SketchLayer(false,gridMaterial(false,this.guides,true,this.cladding));
  /** @internal */ readonly preview = new SketchLayer(true);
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
  plantScale=100;
  plantRadius=250;
  forestFringe=25;
  forestMix?: import("./voxel/studio.js").ForestMix;
  get plantBrush(){return this.tool==="plant"&&!this.pickPlant&&!this.selectedPlant;}
  landRadius=2000;
  // A kit can supply brush settings without changing the world's palette.
  softness?:number;
  forestRadius=6000;
  waterDepth=350;
  enclosePond=false;
  riverMode:"channel"|"layer"|"rock"="channel";
  ribbonRadius=500;
  fallsStyle:"silk"|"torrent"|"braid"="braid";
  fallsRocks=65;
  fallsRate=100;
  fallsSeed=1;
  pickedRock?:{mark:number;id:number;x:number;z:number;scale:number};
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
    this.fallsStyle=f.style??"braid";
    this.fallsRate=f.rate??100;
    this.fallsRocks=f.rocks??0;
    this.fallsSeed=f.seed??1;
    if(f.layer)this.ribbonRadius=mark.radius;
  }
  /** @internal */ flowOptions(){
    return {...(this.riverMode==="layer"?{layer:true as const}:{}),style:this.fallsStyle,
      rocks:this.fallsRocks,seed:this.fallsSeed,rate:this.fallsRate};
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
  /** @internal */ get rockMode(){return this.tool==="land"&&this.layer==="river"&&this.riverMode==="rock";}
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
    this.natural.roads?.(this.roadTexture??null);
    this.wornGrid.roads(this.roadTexture??null);
  }
  facingAt?:(x:number,y:number,z:number)=>number;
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
    this.natural.regions?.(this.regionTexture??null,width);
    this.wornGrid.regions(this.regionTexture??null,width);
  }
  private applyLand(s:Studio){
    if(this.groundRegions.half!==this.halfExtent)this.groundRegions=new GroundRegions(this.halfExtent);
    if(this.groundRegions.update(s.marks))this.setRegions();
    this.surfacePaint=!!s.marks?.some(m=>m.facing);
    // A dragged boulder or a decorative stream doesn't change planting,
    // the coastal distance field or the mesh for the underlying lake.
    const detailsKey=JSON.stringify(s.marks?.map(m=>m.kind==="river"?m:null)??[]);
    this.detailsDirty ||= this.detailsKey!==detailsKey;
    this.detailsKey=detailsKey;
    const marks=s.marks?.filter(m=>!m.facing && !m.falls?.layer && m.kind!=="region").map(m=>m.falls?
      {...m,falls:{rate:m.falls.rate,style:m.falls.style}}:m);
    const key=JSON.stringify([this.halfExtent,s.ocean,s.sea,marks?.length?marks:null,s.plants,s.paint?.waterFX?.scatter,s.paint?.waterFX?.debris,s.paint?.water,!!s.paint?.waterFX?.still?.height]);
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
    const waterKey=JSON.stringify([s.ocean,s.sea,marks?.filter(m=>["pond","river","drain"].includes(m.kind)),s.paint?.water,!!s.paint?.waterFX?.still?.height]);
    this.waterDirty ||= this.waterKey!==waterKey;
    this.waterKey=waterKey;
  }
  private bindLandscape(maps?:RegionMaps){
    const data=this.plan?.atlas,N=this.plan?.atlasWidth??256;
    if(this.mask?.image.data!==data){
      this.mask?.dispose();
      this.mask=maps?.mask??(data?new THREE.DataTexture(data,N,data.length/(4*N)):undefined);
      if(maps?.mask)maps.mask=undefined;
      else if(this.mask)this.mask.needsUpdate=true;
      if(this.mask)this.mask.magFilter=this.mask.minFilter=THREE.LinearFilter;
      this.natural.layers?.(this.mask??null);
      this.wornGrid.layers(this.mask??null);
    }else if(this.mask)this.mask.needsUpdate=true;
  }
  private waterDirty=false;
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
  onZonePreview?:(p?:Zone)=>void;
  onSpawnPreview?: (spawn?:Spawn)=>void;
  /** @internal */ draftPlants?:Plant[];
  pickPlant=false;
  specimen?:number;
  get selectedPlant(){
    if (this.specimen === undefined) return;
    return this.state.plants?.find(p=>p.form&&p.x*1048576+p.z===this.specimen);
  }
  /** @internal */ visiblePlants:Plant[]=[];
  private roadVersion=-1;
  private plantHeights=new Map<number,number>();
  private completeProbes=false;
  private supportsAllRoots=false;
  private decisions:{p:Plant;accepted:boolean}[]=[];
  private canLift(changed:Map<number,number>){
    // A foundation can change density before a candidate reaches the
    // filter. Repeat scatter whenever its altitude gate could have changed.
    if(!this.plan || !this.supportsAllRoots)return false;
    for(const pad of padsFor(this.state.blocks))for(const key of changed.keys()){
      const x=Math.round(key/1048576);
      if(padWeight(pad,x,key-x*1048576))return false;
    }
    const allow=plantFilter(this.plan,this.state,(x,z)=>{
      const key=x*1048576+z;
      const y=this.plantHeights.get(key);
      if(y!==undefined)return y;
      const value=this.terrain!(x,z);
      if(this.plantHeights.size<probeLimit)this.plantHeights.set(key,value);
      else this.completeProbes=false;
      return value;
    },(x,y,z,h)=>this.clear(x,y,z,h),this.maxHeightM);
    for(const {p,accepted} of this.decisions){
      const key=p.x*1048576+p.z;
      if(!this.waterDirty && !changed.has(key)){
        if(small(p))continue;
        const reach=rootReach(p);
        if(!changed.has(key+reach)&&!changed.has(key-reach)&&
           !changed.has(key+reach*1048576)&&!changed.has(key-reach*1048576))continue;
      }
      // Re-evaluating a previously rejected root may read new probes.
      // The filter caches those too before the next edit.
      if(accepted!==allow(p))return false;
      if(!accepted)continue;
      if(changed.has(key)&&!this.clear(p.x/1000,changed.get(key)!/1000,p.z/1000,small(p)?.25:2))return false;
    }
    return true;
  }
  refreshStroke(keys:string[],span:number){
    if(!this.completeProbes || !this.terrain || this.plantingDirty || this.detailsDirty ||
       this.halfExtent<=32000)return this.refreshPlants(true,false,keys);
    const pack=this.waterDirty?this.plan?.refreshChannels(this.land??this.state):undefined;
    if(this.waterDirty && !pack)return this.refreshPlants(true,false,keys);
    // A surface edit cannot change a placement decision unless one of
    // its inputs changed. Include rejected candidates, pad and root probes.
    const changed=refreshGroundProbes(this.plantHeights,keys,span,this.terrain);
    const keep=(!this.waterDirty && !changed.size) || this.canLift(changed);
    if(keep)pack?.();
    if(keep && changed.size)this.planting.lift(changed);
    this.refreshPlants(true,false,keys,false,undefined,undefined,keep?"retain":"resettle");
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
    const heights=new Map<number,number>();
    for(let i=0;i<prepared.plants.length;i++){
      if(i && i%256===0)yield;
      const p=prepared.plants[i];
      heights.set(p.x*1048576+p.z,prepared.heights[i]);
    }
    const install=yield* this.planting.stagePlants(prepared.roots,s.paint??original);
    return ()=>{this.completeProbes=false;this.plantHeights=heights;install();};
  }
  refreshPlants(terrainChanged=false,layoutOnly=false,keys?:string[],resettle=false,prepared?:RegionCover,maps?:RegionMaps,stroke?:"resettle"|"retain"){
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
        this.water.rebuild(this.plan,this.state.paint?.water??"Lagoon",maps?.water,this.state.ocean?this.state.sea:undefined);
        if(maps)maps.water=undefined;
      }
      if(this.waterDirty || terrainChanged || this.detailsDirty)refreshDetails();
      if(!resettle && this.bed)this.water.coast.update(this.plan,this.bed,this.state.paint?.waterFX,this.waterDirty?undefined:terrainChanged?keys:[]);
      this.waterDirty=false;
    };
    if(stroke==="retain")return finishLandscape();
    const manual=this.state.motion?.ground===false?[]:this.draftPlants??this.state.plants??[];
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
    this.supportsAllRoots=false;
    const filter=plantFilter(this.plan!,this.state,sample,(x,y,z,h)=>this.clear(x,y,z,h),this.maxHeightM);
    const allow=(p:Plant)=>{
      const accepted=filter(p);
      if(this.decisions.length>=probeLimit)this.completeProbes=false;
      if(this.completeProbes)this.decisions.push({p,accepted});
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
      if(!b.sketch)shade.cover(range.bounds,range.inverse,b);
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
    else this.supportsAllRoots=this.planting.apply(plants,sample,this.state.paint??original,(x,y,z,h)=>this.clear(x,y,z,h),prepared?.clear,prepared?.roots,this.maxHeightM);
  }
  get sketching() { return this.tool==="path" || (this.tracing && (this.tool==="wall" || this.tool==="room" || this.tool==="floor")); }
  free = false;
  get interval() { return this.free ? 1 : this.snap; }
  /** @internal */ readonly localAim = new THREE.Ray();
  /** @internal */ readonly previewFrame = new THREE.Matrix4();
  /** @internal */ transform(frame?: Frame, m = new THREE.Matrix4()) {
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
  /** @internal */ ranges: { start: number; end: number; bounds: THREE.Box3; matrix: THREE.Matrix4; inverse: THREE.Matrix4 }[] = [];
  readonly handles = new Handles();
  get screenUp(){return this.input.screenUp;}
  state = studio();
  tool: Tool | null = null;
  snap: number = construction[0].settings.snap;
  height: number = construction[0].settings.height;
  thickness: number = construction[0].settings.thickness;
  finish: Finish = construction[0].settings.finish;
  light = { color: 0xffdda0, power: 55, range: 8000 };
  lightHeight = 2000;
  pick: { light: boolean; index: number } | null = null;
  private readonly ground = gridMaterial(false,this.guides,false,undefined,this.cladding.shade);
  private readonly wornGrid = weathered(gridMaterial(false,this.guides), true,this.cladding);
  private readonly boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(), gridMaterial(true,this.guides,false,this.cladding), MAX_BLOCKS * MAX_PARTS);
  private readonly planCenter = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BLOCKS * MAX_PARTS * 2),2);
  private readonly finishKind = new THREE.InstancedBufferAttribute(new Uint8Array(MAX_BLOCKS * MAX_PARTS),1);
  /** @internal */ readonly lightGuides = new LightGuides();
  /** @internal */ readonly outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry()),
    new THREE.LineBasicMaterial({ color: 0xffbb58, depthTest: false, transparent: true }),
  );
  door: Face | "Auto" = "Auto";
  // Reuse one instanced preview for a room and up to four neighbours. Only update matrices on a snap change.
  /** @internal */ readonly ghost = new THREE.InstancedMesh(this.boxes.geometry,
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.48, depthWrite: false }), MAX_PARTS * 5);
  private readonly threshold = new THREE.Mesh(this.boxes.geometry,
    new THREE.MeshBasicMaterial({ color: 0x91ffcf, depthTest: false, transparent: true, opacity: 0.86 }));
  /** @internal */ readonly previewMatrix = new THREE.Matrix4();
  /** @internal */ readonly opening = new THREE.LineSegments(
    this.outline.geometry, new THREE.LineBasicMaterial({ color: 0x91ffcf, depthTest: false, transparent: true }),
  );
  private readonly fill = new THREE.HemisphereLight(0xf3f7ff, 0x636979);
  private readonly sun = new THREE.DirectionalLight(0xfff2db);
  // The editor can always pick every bulb. Only four slots enter the
  // lighting shader, even with several neighbouring pages resident.
  /** @internal */ readonly bulbs:{position:THREE.Vector3; visible:boolean}[]=[];
  private readonly lights: THREE.PointLight[] = [];
  private readonly ownersLight=new Int16Array(MAX_LIGHTS).fill(-1);
  private readonly lightScores=new Float32Array(largeLimits.lights);
  private readonly nearest:number[]=[];
  private readonly lightEye=new THREE.Vector3();
  /** @internal */ colliders: { box: THREE.Box3; index: number; floor: boolean; ramp?:Part["ramp"]; upper?:boolean; ceiling?: boolean; detail?: boolean; optional?: boolean }[] = [];
  /** @internal */ readonly ray = new THREE.Ray();
  /** @internal */ readonly tmp = new THREE.Vector3();
  private lastScale = 0;
  readonly input: StrokeInput;
  constructor(
    private scene: THREE.Scene,
    /** @internal */ public model: THREE.Group,
    private natural: THREE.Material & { coating?:CoatingShader;roads?:(t:THREE.DataTexture|null)=>void;regions?:(t:THREE.DataTexture|null,width?:number)=>void;layers?:(t:THREE.DataTexture|null)=>void;paint?: (p: Paint,heading?:number,horizon?:THREE.Color) => void },
  ) {
    this.input=new StrokeInput(this);
    if(natural.coating){natural.coating.atlas=this.cladding.atlas;natural.coating.shade=this.cladding.shade;}
    this.water=new Water(model,this.wind);
    this.weather=new Weather(scene);
    this.planting=new Planting(model,this.wind);
    this.opening.visible = this.outline.visible = false;
    this.opening.renderOrder = 6;
    this.threshold.visible = this.ghost.visible = false;
    this.threshold.renderOrder = 5;
    this.ghost.frustumCulled = false;
    this.ghost.renderOrder = 4;
    this.guideLine.setAttribute("position",this.guidePoints);
    this.stroke.visible=false;
    this.stroke.frustumCulled=false;
    this.stroke.renderOrder=7;
    model.add(this.sketches.mesh,this.preview.mesh,this.stroke,this.alignment.mesh);
    model.add(...this.roofs.meshes, this.handles.mesh, this.opening, this.threshold, this.ghost);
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
    model.add(this.boxes, this.lightGuides.group, this.outline, this.fill, this.sun, this.sun.target);
    for(const m of [this.boxes,...this.roofs.meshes,this.sketches.mesh])m.castShadow=m.receiveShadow=true;
    this.atmosphere=new Atmosphere(scene,model,this.sun,this.fill,this.water.ambient);
    this.water.reflectSky(this.atmosphere.reflection);
    this.apply(studio());
  }

  terrainMaterial(worn: boolean) {
    return this.state.surface === "natural" ? this.natural : worn || this.plan || this.surfacePaint ? this.wornGrid : this.ground;
  }
  get drawing(){return this.input.drawing;}
  get dimensions(){return this.input.dimensions;}
  get selectedLight() {
    return this.pick?.light ? this.state.lights[this.pick.index] : undefined;
  }
  get selectedBlock() {
    return this.pick && !this.pick.light ? this.state.blocks[this.pick.index] : undefined;
  }

  // The plant brush, natural ground and light controls never change the
  // building buffers. Compare the resolved data once per accepted edit.
  structureRevision = 0;
  terrainRevision = 0;
  private structureKey="";
  private wheelKey="";
  private palette(s:Studio){
    const paint=s.paint??original;
    return {...paint,gray:paint.finishes?.gray?.color??paint.gray,orange:paint.finishes?.orange?.color??paint.orange};
  }
  *stageStructures(s:Studio){
    // Traced sketches own live geometry and stay on the synchronous path.
    if(s.blocks.some(b=>b.sketch))return;
    const palette=this.palette(s);
    const key=JSON.stringify([s.blocks,s.joints,palette.gray,palette.orange]);
    if(key===this.structureKey)return;
    const install=yield* this.buildStructures(s,palette,true);
    return {key,install};
  }
  apply(s: Studio, region=false, prepared?:RegionCover, structures?:RegionMaps["structures"]) {
    if(JSON.stringify(this.state.paint?.garden)!==JSON.stringify(s.paint?.garden))this.plantingDirty=true;
    if(JSON.stringify(this.state.paint?.grass)!==JSON.stringify(s.paint?.grass))this.plantingDirty=true;
    if(this.state.plants!==s.plants&&JSON.stringify(this.state.plants)!==JSON.stringify(s.plants))this.atmosphere.invalidate();
    this.land = undefined;
    this.state = s;
    if(!region){
      this.wind.setBase(s.atmosphere?.space ? undefined : s.wind);
      this.water.configure(s.paint??original,s.wind?.heading);
    }
    this.applyLand(s.motion?.ground===false?{...s,plants:undefined,marks:undefined,sea:undefined}:s);
    if (!this.selectedBlock && !this.selectedLight) this.pick = null;
    const paint=s.paint??original;
    const palette=this.palette(s);
    // A spatial swap keeps the same sky, material library and textures.
    if(!region){
      this.atmosphere.apply(s,this.water.sky,this.water.sunlight);
      this.cladding.shade.set(palette.effects?.shade);
      this.cladding.maps.set(palette.effects?.pack);
      this.cladding.apply(palette,this.water.sky);
      this.natural.paint?.(palette,s.wind?.heading,this.water.sky);
      this.wornGrid.paint(palette,s.wind?.heading,this.water.sky,true);
      if (s.surface !== "natural") {
        this.ground.color.setHex(palette[s.surface]);
        this.wornGrid.color.copy(this.ground.color);
      }
      this.scene.background = s.atmosphere ? this.water.sky : new THREE.Color(s.sky);
    }
    const key=JSON.stringify([s.blocks,s.joints,palette.gray,palette.orange]);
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
      this.structureRevision++;
      this.structureKey=key;
    }
    const wheels = s.effects?.filter(p => p.kind === "Valve" && !p.track) ?? [];
    const wheelKey = JSON.stringify(wheels.map(p => [p.x, p.y, p.z, p.w, p.h, p.d, p.yaw]));
    if (changed || this.wheelKey !== wheelKey) {
      const contacts = this.cladding.shade.contacts;
      contacts.clear();
      this.fixedShapes(contacts.add);
      if(prepared?.contacts)contacts.install(prepared.contacts);
      else contacts.bake(wheels);
      this.wheelKey = wheelKey;
    }
    this.updateLights(s,changed,region);
    this.lastScale = 0;
    this.rescale();
    this.highlight();
  }
  // Collision and editing use stable recipe indices. The renderer keeps
  // visible boxes in a dense prefix of the same single instanced draw.
  private readonly detailSample = new ViewSample();
  private slots = new Uint16Array(0);
  private owners = new Uint16Array(0);
  // Share the existing instanced draw. A distant enclosed room keeps its
  // original roof and a single shell, while physics keeps every opening.
  private shells=new Map<number,{bounds:THREE.Box3;far:boolean; rooms:{index:number;lead:number;proxy:THREE.Matrix4;original:THREE.Matrix4}[]}>();
  get distantRooms(){let n=0;for(const c of this.shells.values())if(c.far)n+=c.rooms.length;return n;}
  private trim: {start:number; end:number; bounds:THREE.Box3; visible:boolean}[] = [];
  private swapSlots(a:number,b:number) {
    if (a===b) return;
    const left=this.owners[a], right=this.owners[b];
    this.slots[left]=b;
    this.slots[right]=a;
    this.owners[a]=right;
    this.owners[b]=left;
    for (const attr of [this.boxes.instanceMatrix,this.boxes.instanceColor!,this.finishKind,this.planCenter]) {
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
  viewer(eye:THREE.Vector3, overview = false, editor = overview) {
    this.lightGuides.group.visible=editor;
    // Unlike trim, lights need continuous attenuation even within one LOD
    // cell. Keep shader light counts stable and bulb handles selectable.
    this.lightEye.copy(eye);
    if(this.lights.length)this.assignLights(eye,overview);
    // At tabletop scale even an entire house may span only a few pixels.
    // Restore the selected cell immediately, even with a stationary eye.
    const editing=(overview && this.model.scale.x>=.01) || this.roofs.cutaway || this.masked.length>0;
    const selected=overview && this.pick && !this.pick.light ? this.pick.index : -1;
    if (!this.detailSample.moved(eye) && this.lastOverview===overview &&
        this.lastEditing===editing && this.lastSelected===selected) return;
    this.lastOverview=overview;
    this.lastEditing=editing;
    this.lastSelected=selected;
    this.sketches.viewer(eye);
    this.water.crags.viewer(eye);
    let first=Infinity;
    for(const group of this.trim){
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
    for(const cell of this.shells.values()){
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
        if(!this.masked.includes(room.index))this.boxes.setMatrixAt(slot,matrix);
        this.tmp.setFromMatrixPosition(matrix).applyMatrix4(this.ranges[room.index].inverse);
        this.planCenter.setXY(slot,this.tmp.x,this.tmp.z);
        first=Math.min(first,slot);
      }
    }
    if (first<this.boxes.count) {
      for (const attr of [this.boxes.instanceMatrix,this.boxes.instanceColor!,this.finishKind,this.planCenter]) {
        // Keep outstanding drag/mask ranges until the renderer consumes them.
        attr.addUpdateRange(first*attr.itemSize,(this.boxes.count-first)*attr.itemSize);
        attr.needsUpdate=true;
      }
    }
  }
  private *buildStructures(s:Studio,palette:Paint,staged:boolean) {
    // Prepare instances and collision together. No staged buffer is bound
    // to the scene. Reuse the active GPU buffers only at the atomic swap.
    const capacity=staged?Math.min(MAX_BLOCKS*MAX_PARTS,
      s.blocks.reduce((n,b)=>n+(b.type==="room"?MAX_PARTS:1),0)):0;
    const boxes=staged?new THREE.InstancedMesh(this.boxes.geometry,this.boxes.material,capacity):this.boxes;
    const planCenter=staged?new THREE.InstancedBufferAttribute(new Float32Array(capacity*2),2):this.planCenter;
    const finishKind=staged?new THREE.InstancedBufferAttribute(new Uint8Array(capacity),1):this.finishKind;
    const colliders:typeof this.colliders=[],ranges:typeof this.ranges=[],trim:typeof this.trim=[];
    const shells:typeof this.shells=new Map();
    if(!staged)this.sketches.reset();
    const ports = sockets(s.blocks, s.joints);
    const matrix = new THREE.Matrix4(), color = new THREE.Color();
    let i = 0;
    for(const [index,b] of s.blocks.entries()){
      const bounds = new THREE.Box3(), plan = this.transform(b.frame);
      const start = i;
      const primary = b.tint ?? palette[b.finish];
      const accent = palette[b.finish === "gray" ? "orange" : "gray"];
      if (b.sketch) {
        this.sketches.add(b,index,primary,accent);
        // Leave a slot so ordinary instanced brush ranges still match recipe indices.
        ranges.push({start,end:i,bounds,matrix:plan,inverse:plan});
        continue;
      }
      let hasTrim=false;
      for (const piece of architecture(b, ports[index])) {
        const box = boxOf(piece);
        const ceiling = !!b.roof && piece.y === b.y + b.h;
        bounds.union(box);
        const optional=piece.detail && !piece.glow;
        hasTrim ||= !!optional;
        colliders.push({ box, index, floor: !!piece.support, ramp:piece.ramp, upper:piece.upper, detail: piece.detail, ceiling, optional });
        if (ceiling || (piece.upper && this.groundCutaway)) matrix.makeScale(0,0,0);
        else matrix.makeScale(piece.w / 1000, piece.h / 1000, piece.d / 1000).setPosition(box.getCenter(this.tmp));
        boxes.setMatrixAt(i, matrix.premultiply(plan));
        planCenter.setXY(i,(piece.x+piece.w/2)/1000,(piece.z+piece.d/2)/1000);
        finishKind.setX(i,surfaceKind(b,piece.detail,piece.glow)+(!!piece.accent!==(b.finish==="orange")?8:0));
        color.setHex(piece.accent ? accent : primary);
        if (b.profile && piece.accent && !piece.glow) color.multiplyScalar(b.profile === "timber" ? 0.42 : 0.73);
        if (b.profile && piece.support && piece.y + piece.h === b.y) color.multiplyScalar(0.72);
        boxes.setColorAt(i++,color);
      }
      ranges.push({ start, end:i, bounds:bounds.clone().applyMatrix4(plan),
        matrix:plan, inverse:plan.clone().invert() });
      if (hasTrim) trim.push({start,end:i,bounds:ranges[index].bounds,visible:true});
      if(b.type==="room" && b.roof && i-start>=5){
        let lead=start;
        while(lead<i && (colliders[lead].floor || colliders[lead].detail || colliders[lead].ceiling))lead++;
        if(lead<i){
          const original=new THREE.Matrix4();
          boxes.getMatrixAt(lead,original);
          const base=Math.max(b.base??0,b.thickness);
          const proxy=new THREE.Matrix4().makeScale(b.w*.001,(b.h+base)*.001,b.d*.001)
            .setPosition((b.x+b.w/2)*.001,(b.y+(b.h-base)/2)*.001,(b.z+b.d/2)*.001).premultiply(plan);
          const bounds=ranges[index].bounds,center=bounds.getCenter(this.tmp);
          const id=Math.floor(center.x/16)+1024*Math.floor(center.z/16);
          if(!shells.has(id))shells.set(id,{bounds:new THREE.Box3(),far:false,rooms:[]});
          const cell=shells.get(id)!;
          cell.bounds.union(bounds);
          cell.rooms.push({index,lead,original,proxy});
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
      this.nearbyBlocks=this.indexBlocks();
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
        if(!b.sketch && b.roof)this.roofs.add(b,index,palette[b.finish==="gray"?"orange":"gray"],ranges[index].matrix);
      });
      this.roofs.finish();
      this.sketches.finish();
      if (this.slots.length<i) {
        this.slots=new Uint16Array(i);
        this.owners=new Uint16Array(i);
      }
      for(let j=0;j<i;j++)this.slots[j]=this.owners[j]=j;
      this.boxes.count = i;
      for (const attr of [this.finishKind, this.planCenter]) {
        attr.clearUpdateRanges();
        if (i) attr.addUpdateRange(0,i * attr.itemSize);
        attr.needsUpdate = true;
      }
    };
  }
  followSoil(){
    if(this.state.lights.some(l=>l.aboveSoil!==undefined))this.updateLights(this.state,false,true);
  }
  private assignLights(eye?:THREE.Vector3,overview=false,initial=false){
    const wanted=this.nearest, scores=this.lightScores, scale=this.model.scale.x;
    const count=this.lights.length;
    const multiple=this.bulbs.length>count;
    wanted.length=0;
    if(multiple){
      for(let i=0;i<this.bulbs.length;i++){
        const b=this.bulbs[i], l=this.state.lights[i];
        if(!b.visible || !l.power)continue;
        const d=eye?eye.distanceToSquared(b.position):0;
        // Use a little hysteresis so approaching the midpoint of two
        // lamp groups does not continually reassign the last slot.
        scores[i]=(overview && i===this.pick?.index && this.pick.light)?-1:
          d/(l.range*l.range)*(this.ownersLight.includes(i)?.82:1);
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
        if(owner>=0 && !overview && this.gains[i]>.1){
          this.gains[i]-=.1;
          light.intensity=this.gains[i]*this.state.lights[owner].power*scale*scale;
          continue;
        }
        owner=-1;
        for(const next of wanted)if(!this.ownersLight.includes(next)){owner=next;break;}
        this.gains[i]=0;
      }
      this.ownersLight[i]=owner;
      if(owner<0){light.intensity=0;continue;}
      const b=this.bulbs[owner], l=this.state.lights[owner];
      light.visible=this.halfExtent===320000 || b.visible;
      light.position.copy(b.position);
      light.color.setHex(l.color);
      light.distance=l.range*.001*scale;
      const gain=!b.visible?0:!eye||overview?1:lightGain(eye.distanceTo(b.position),l.range*.001);
      this.gains[i]=multiple && eye && !overview && !initial ? Math.min(this.gains[i]+.1,gain) : gain;
      light.intensity=this.gains[i]*l.power*scale*scale;
    }
  }
  private updateLights(s:Studio,changed:boolean,region=false) {
    // A new count changes the lighting shaders. On large maps keep the
    // four slots once a bulb arrives, even through an unlit page.
    const count=this.halfExtent===320000 && (s.lights.length || region && this.lights.length)
      ? MAX_LIGHTS : Math.min(s.lights.length,MAX_LIGHTS);
    while(this.lights.length>count)this.lights.pop()!.removeFromParent();
    while(this.lights.length<count){
      const light = new THREE.PointLight();
      this.lights.push(light);
      this.model.add(light);
    }
    this.bulbs.length=s.lights.length;
    s.lights.forEach((l, index) => {
      const light = this.bulbs[index]??={position:new THREE.Vector3(),visible:false};
      const h=l.aboveSoil===undefined?l.y:(this.soil?.(l.x,l.z)??NaN)+l.aboveSoil;
      light.visible=Number.isFinite(h);
      light.position.set(l.x, light.visible?h:0, l.z).multiplyScalar(0.001);
    });
    this.lightGuides.update(s.lights,this.bulbs);
    this.selectLightGuide();
    this.ownersLight.fill(-1);
    this.assignLights(region||count<s.lights.length?this.lightEye:undefined,this.lastOverview,true);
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
      const l = this.state.lights[this.ownersLight[i]];
      if(!l)continue;
      this.lights[i].intensity = this.gains[i] * l.power * scale * scale;
      this.lights[i].distance = l.range * 0.001 * scale;
    }
  }
  private handleSetup() {
    const linked = this.state.joints?.some(pair => pair.includes(this.pick?.index ?? -1));
    this.handles.show(this.tool === "select" ? this.selectedBlock : undefined, this.model.scale.x, !linked);
  }
  floor(x: number, z: number, from: number, base: number | null) {
    if (base === null) return null;
    for (const group of this.ranges) {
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
    }
    return base;
  }
  fixedShapes(add:(center:THREE.Vector3,size:THREE.Vector3,rotation:THREE.Quaternion,tint:number)=>void){
    const palette=this.palette(this.state);
    for(const group of this.ranges){
      const q=new THREE.Quaternion().setFromRotationMatrix(group.matrix);
      for(let i=group.start;i<group.end;i++){
        const {box,detail}=this.colliders[i];
        if(!detail){
          const host=this.state.blocks[this.colliders[i].index];
          add(box.getCenter(new THREE.Vector3()).applyMatrix4(group.matrix),box.getSize(new THREE.Vector3()),q,host.tint??palette[host.finish]);
        }
      }
    }
  }
  // Test the segment to the face of the switch, without the walking capsule's margin.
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
    }
    return false;
  }
  clear(x: number, y: number, z: number, head: number) {
    const groups=this.nearbyBlocks?this.nearbyBlocks.get(Math.floor(x/16)*1024+Math.floor(z/16)):this.ranges;
    if(groups)for (const group of groups) {
      if (!overlaps(group.bounds,x,z)) continue;
      const local = this.tmp.set(x,0,z).applyMatrix4(group.inverse);
      for (let i=group.start; i<group.end; i++) {
        const { box: b, detail } = this.colliders[i];
        if (!detail && b.min.y < y + head + 0.12 && b.max.y > y + 0.025 && overlaps(b,local.x,local.z)) return false;
      }
    }
    return this.sketches.clear(x,y+0.025,z,y+head+0.12,FOOT);
  }
  get hasRoof() { return !!this.roofs.cap.count || this.sketches.hasRoof; }
  // Inspection only. Keep the colliders, support and authored room intact.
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
  cutaway(hide: boolean) {
    if(!hide) this.isolateGround(false);
    this.roofs.cutaway = hide;
    this.sketches.cutaway(hide);
    this.preview.cutaway(hide);
    for (const mesh of this.roofs.meshes) mesh.visible = !hide && mesh.count > 0;
  }
  get faceNormal(){return this.input.faceNormal;}
  get aimDir(){return this.input.aimDir;}
  get surfaceSlot(){return this.input.surfaceSlot;}
  get onSoil(){return this.input.onSoil;}
  aim(o: THREE.Vector3, d: THREE.Vector3, terrain: THREE.Vector3 | null, landing: boolean) { return this.input.aim(o,d,terrain,landing); }
  begin(at: THREE.Vector3) { return this.input.begin(at); }
  /** @internal */ readonly guideLine = new THREE.BufferGeometry();
  /** @internal */ readonly guidePoints = new THREE.BufferAttribute(new Float32Array((MAX_SAMPLES+2)*3),3);
  /** @internal */ readonly stroke = new THREE.Line(this.guideLine,new THREE.LineBasicMaterial({
    color:0xffdb93,transparent:true,depthTest:false,depthWrite:false,
  }));
  private drawLine(points: Point[],y: number,close: boolean,valid: boolean,heights?: number[]) { this.input.drawLine(points,y,close,valid,heights); }
  /** @internal */ showSketch(b: Block) {
    this.preview.reset();
    this.preview.add(b,0,b.tint ?? this.state.paint?.finishes?.[b.finish]?.color ?? (this.state.paint ?? original)[b.finish]);
    this.preview.finish();
    this.outline.visible=false;
    this.showOpening();
    if (b.sketch?.entrance!==undefined) {
      const pts=knots(b), i=b.sketch.entrance;
      const [x,z]=worldPoint(b,pts[i]), [u,v]=worldPoint(b,pts[(i+1)%pts.length]);
      this.threshold.visible=true;
      this.threshold.position.set((x+u)/2000,b.y/1000+0.01,(z+v)/2000);
      this.threshold.scale.set(1.5,0.02,1.2);
      this.threshold.rotation.y=-Math.atan2(v-z,u-x);
    }
  }
  move(at: THREE.Vector3) { return this.input.move(at); }
  /** @internal */ orientOutline(b: Block) {
    boxOf(b).getCenter(this.outline.position).applyMatrix4(this.transform(b.frame,this.previewFrame));
    this.outline.rotation.y = -radians(b.frame);
  }
  /** @internal */ showOpening(b?: Block) {
    this.threshold.visible = this.opening.visible = !!b && b.type === "room" && b.w >= 3000 && b.d >= 3000;
    if (!this.opening.visible || !b) return;
    const side = b.door ?? "+Z";
    const across = side === "+X" || side === "-X";
    const sign = side === "+X" || side === "+Z" ? 1 : -1;
    this.opening.position.set(
      b.x + b.w / 2 + (across ? sign * (b.w - b.thickness) / 2 : 0),
      b.y + 1100,
      b.z + b.d / 2 + (across ? 0 : sign * (b.d - b.thickness) / 2),
    ).multiplyScalar(0.001);
    this.opening.position.applyMatrix4(this.transform(b.frame,this.previewFrame));
    this.opening.rotation.y = this.threshold.rotation.y = -radians(b.frame);
    this.threshold.position.copy(this.opening.position);
    this.threshold.position.y = (b.y + 10) / 1000;
    this.threshold.scale.set(across ? 1.2 : 1.5, 0.02, across ? 1.5 : 1.2);
    this.opening.scale.set(across ? b.thickness : 1500, 2200, across ? 1500 : b.thickness).multiplyScalar(0.001);
  }
  // Keep collision at the committed revision. Hide only the old instance
  // transforms while the ghost is shown, restoring them even on cancellation.
  private maskPart(i:number,hide:boolean,plan:THREE.Matrix4){
    const box=this.colliders[i].box,size=box.getSize(this.tmp);
    const matrix=hide ? this.previewMatrix.makeScale(0,0,0) :
      this.previewMatrix.makeScale(size.x,size.y,size.z).setPosition(box.getCenter(this.tmp));
    const slot=this.slots[i];
    this.boxes.setMatrixAt(slot,matrix.premultiply(plan));
    this.boxes.instanceMatrix.addUpdateRange(slot*16,16);
  }
  private masked: number[] = [];
  /** @internal */ maskSelection(hide: boolean, changed: number[] = []) {
    if (hide === !!this.masked.length) return;
    const owners = hide ? changed : this.masked;
    this.masked = hide ? owners : [];
    this.detailSample.invalidate();
    this.roofs.mask(owners, hide);
    for (const index of owners) {
      const { start, end, matrix: plan } = this.ranges[index];
      for (let i = start; i < end; i++) {
        const { upper, ceiling } = this.colliders[i];
        if (ceiling || (upper && this.groundCutaway)) continue;
        this.maskPart(i,hide,plan);
      }
    }
    this.boxes.instanceMatrix.needsUpdate = true;
  }
  overlays() {
    return [this.lightGuides.group,this.stroke,this.alignment.mesh,this.preview.mesh, this.handles.mesh, this.ghost, this.opening, this.threshold, this.outline];
  }
  cancel() { this.input.cancel(); }
  private selectLightGuide(){
    const bulb=this.pick?.light && this.bulbs[this.pick.index];
    this.lightGuides.select(bulb && bulb.visible ? bulb.position : undefined,this.selectedLight);
  }
  wallTarget?:{index:number;wall:Host;cut:number};
  private highlightWall(b:Block) {
    const target=this.wallTarget;
    if(!target || this.tool!=="select" || target.index!==this.pick?.index || b.type!=="room")return;
    const i=hosts(b).indexOf(target.wall);
    if(i<0)return;
    const pts=corners(b),a=pts[i],c=pts[(i+1)%pts.length],dx=c[0]-a[0],dz=c[1]-a[1];
    const length=Math.hypot(dx,dz);
    const cuts=b.openings?.filter(o=>o.wall===target.wall);
    const cut=cuts?.[target.cut]??cuts?.[0];
    const along=(cut?.offset??0)*(!b.sketch&&i>=2?-1:1)/length;
    const height=cut?.height??b.loft?.rise??b.h;
    this.threshold.visible=false;
    this.opening.visible=true;
    this.opening.rotation.y=-radians(b.frame)-Math.atan2(dz,dx);
    this.opening.position.set(a[0]+dx*(.5+along),b.y+(cut?.sill??0)+height/2,a[1]+dz*(.5+along))
      .multiplyScalar(.001).applyMatrix4(this.transform(b.frame,this.previewFrame));
    this.opening.scale.set(cut?.width??length,height,b.thickness+20).multiplyScalar(.001);
  }
  highlight() {
    this.selectLightGuide();
    const b = this.selectedBlock;
    this.handleSetup();
    this.stroke.visible=false;
    if (b?.sketch) {
      this.showOpening();
      this.highlightWall(b);
      this.outline.visible=false;
      if (this.tool==="select") this.drawLine(knots(b).map(p=>worldPoint(b,p)),(b.y+b.h)/1000,!isStrip(b),true,knotHeights(b));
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
  finishDrag(after = 0, gradeSoil = false) { return this.input.finishDrag(after, gradeSoil); }
}

const probeLimit=2*(5*MAX_TREES+MAX_GRASS);

// Dirty voxel keys use signed chunk coordinates. Check neighbouring
// columns too for boundary interpolation and probes at the outer edge.
function refreshGroundProbes(heights:Map<number,number>,keys:string[],span:number,sample:Ground){
  const columns=new Set<number>();
  for(const key of keys){
    const {cx,cz}=parseKey(key);
    for(let i=cx-1;i<=cx+1;i++)for(let j=cz-1;j<=cz+1;j++)columns.add(i*1048576+j);
  }
  const changed=new Map<number,number>();
  for(const [key,height] of heights){
    const x=Math.round(key/1048576),z=key-x*1048576;
    if(!columns.has(Math.floor(x/span)*1048576+Math.floor(z/span)))continue;
    const next=sample(x,z)??0;
    if(!Object.is(next,height)){changed.set(key,next);heights.set(key,next);}
  }
  return changed;
}
