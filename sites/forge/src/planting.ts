import { flora, isGrown, isLow, tallness } from "./flora.js";
import { glow, grow, recipes, type RecipeName } from "./plant-recipe.js";
import { clumps, growClump, type ClumpName } from "./clump-recipe.js";
import { growLow, lowRecipes, type LowName } from "./low-recipe.js";
import { Grass, grassBlades, grassDetail, grassRange } from "./grass.js";
import { leafLighting } from "./leaf-light.js";
import { viewCentre } from "./editor-eye.js";
import { ViewInstances } from "./visibility.js";
import { detailAt, type Detail } from "./detail.js";
import {oak} from "./oak.js";
import type {Growth} from "./growth.js";
import {prepareRoots,rootStride,type PreparedRoots} from "./prepared-roots.js";
import { woodAt, woodSteps, WoodShade, woodPars, woodVertex } from "./wood-shade.js";
import {windGLSL,type Wind} from "./wind.js";
import * as T from "three";
import { LeafPictures } from "./leaf-pictures.js";
import {evergreen,roughBark} from "./evergreen.js";
import {canopy} from "./canopy.js";
import {cardGeometry} from "./plant-card-draw.js";
import {TreeBatches} from "./tree-batches.js";
import {lookOf,pickOf,type Look,type OldPlant} from "./old-plants.js";
import {plantStart} from "./tree-start.js";
import {roomDisplay} from "./studio-limits.js";
import {isSlot} from "./tree-slots.js";
import {PlantCards} from "./plant-cards.js";
import type { Plant } from "./voxel/studio.js";
import type { Ground } from "./voxel/sketch.js";
import type { Paint } from "./catalog.js";

export type Seed = Plant["kind"] | "erase";
type V = [number, number, number];

/** The height, spread, lean and leaf colour an artist chose, on a grown plant. */
function shaped(g:T.BufferGeometry,form?:Growth) {
  if(!form)return g;
  const p=g.getAttribute("position"),c=g.getAttribute("color"),n=g.getAttribute("normal"),color=new T.Color(),hsl={h:0,s:0,l:0};
  const high=(form.height??100)/100,wide=(form.spread??100)/100,lean=(form.lean??0)/100,v=new T.Vector3();
  for(let i=0;i<p.count;i++){
    const y=p.getY(i)*high;
    p.setXYZ(i,p.getX(i)*wide+Math.max(0,y)*lean,y,p.getZ(i)*wide);
    v.set(n.getX(i)/wide,(n.getY(i)-(y>0?n.getX(i)/wide*lean*high:0))/high,n.getZ(i)/wide).normalize();
    n.setXYZ(i,v.x,v.y,v.z);
    if(form.hue&&c.getY(i)>=c.getX(i)){
      color.fromBufferAttribute(c,i).getHSL(hsl);
      color.setHSL(hsl.h+form.hue/360,hsl.s,hsl.l);
      c.setXYZ(i,color.r,color.g,color.b);
    }
  }
  return g;
}

// Original templates remain unchanged for worlds saved before styled oaks.
/** How far a tree keeps its full shape, in metres for a tree of the first oak's size, and how many full trees there are at most: in number, and in triangles together. */
export const treeNear = 18, treeCount = 40, treeBudget = 50000;
const groundBudget=18000,fadeLimit=4;
/** How many trees a stroke lets come and go softly at a time. More change at once: a stroke turns a few, clearing a wood isn't a stroke's. */
export const passLimit=12;
/** How long a tree takes to come or go, in seconds: the same as one that changes its detail. */
const passes=.32;
/** The time of one that waits for the hand: it stays as it was seen until then. */
const waits=1e9;
// Continuous, stereo-shared importance avoids a hard cone at the edge of the view.
const viewRank=(along:number,range:number)=>1-.34*along/Math.max(.01,range);
/** An oak's broad leaves cover each other many times over, and its picture is good from here on. So it is whole only this near. */
export const oakNear = 12;
export function template(kind: Plant["kind"],form?:Growth,detail:Detail=2):T.BufferGeometry {
  if(isSlot(kind))throw Error("Plant designs require their own mesh or picture.");
  if(kind==="oak"&&form?.style)return oak(form,detail);
  if(kind==="pine")return detail ? shaped(evergreen(form),form) : canopy("pine",form);
  if(isGrown(kind)){
    const seed=form?.seed??359,leafy=(form?.density??4)/4;
    return shaped(isLow(kind) ? growLow(lowRecipes[kind as LowName],seed,detail,leafy) :
      kind in clumps ? growClump(clumps[kind as ClumpName],seed,detail,leafy) : grow(recipes[kind as RecipeName],seed,detail,leafy),form);
  }
  const points: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const vert = ([x, y, z]: V, c: T.Color) => {
    points.push(x, y, z);
    colors.push(c.r, c.g, c.b);
    return points.length / 3 - 1;
  };
  let state = form?.seed??359;
  const branches=form?.density??4;
  const twist=(form?.twist??0)*Math.PI/180;
  const random = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  const ring = (axis: V[], widths: number[], n: number, hex: number, rough: number) => {
    // Sample the same rings. Advance the random stream for every skipped
    // point too, so later branches and hand-shaped roots never move.
    const full = n;
    n = detail === 2 ? full : Math.max(3, Math.round(full * (detail ? .72 : .46)));
    const base = points.length / 3;
    for (let k = 0; k < axis.length; k++) {
      const [x, y, z] = axis[k];
      for (let source = 0, j = 0; source < full; source++) {
        if (source !== Math.floor(j * full / n)) {
          random(); random(); random();
          continue;
        }
        const a = (source * 2 * Math.PI) / full + 0.19 * k,
          r = widths[k] * (1 + rough * (random() - 0.5));
        const shade = (0.5 + (0.63 * k) / (axis.length - 1)) * (0.94 + 0.12 * random());
        const i = vert(
          [x + Math.cos(a) * r, y + rough * r * (random() - 0.5), z + Math.sin(a) * r],
          new T.Color(hex).multiplyScalar(shade),
        );
        if (k) {
          const l = base + n * k + ((j + 1) % n);
          if (widths[k - 1]) indices.push(i - n, i, l - n);
          if (widths[k]) indices.push(i, l, l - n);
        }
        j++;
      }
    }
  };
  if(kind==="fern"){
    for(let i=0;i<branches*2+1;i++){
      const a=i*(2.4+twist*.3),l=.29+random()*.30,h=.21+random()*.22;
      const leaf=(t:number,w:number):V=>[Math.cos(a)*l*t-Math.sin(a)*w,h*(2.6*t-1.8*t*t)-.04,Math.sin(a)*l*t+Math.cos(a)*w];
      const steps=detail===2?6:detail?3:2;
      for(let j=0;j<steps;j++){
        const t=j/steps, w=.105*(1-t*.7), color=new T.Color(0x28532c).lerp(new T.Color(0xa8cb5b),t);
        const base=vert(leaf(t,0),color);
        vert(leaf(t+.66/steps,w),color);vert(leaf(t+.66/steps,-w),color);
        vert(leaf(t+1/steps+1/30,0),color);
        indices.push(base,base+1,base+3,base,base+3,base+2);
      }
    }
  } else if (kind === "grass") {
    for (let i = 0; i < branches*(detail===2?6:detail?4:2); i++) {
      const a = random() * Math.PI * 2,
        x = (random() - 0.5) * 1.1,
        z = (random() - 0.5) * 1.1;
      const width=detail===2?.044:detail?.056:.084;
      const dx = width * Math.cos(a),
        dz = width * Math.sin(a),
        h = 0.16 + random() * 0.24;
      const shade = new T.Color(0x567134),
        tip = new T.Color(i % 5 ? 0xc1ce68 : 0xf5da89);
      const start = vert([x - dx, -0.07, z - dz], shade);
      vert([x + dx, -0.07, z + dz], shade);
      vert([x + dz * (.132/width), h, z - dx * (.132/width)], tip);
      indices.push(start, start + 1, start + 2);
    }
  } else {
    ring(
      [
        [0, -0.3, 0],
        [0, 0.48, 0],
        [0.07, 1.7, 0.02],
        [0, 2.9, 0],
      ],
      [0.26, 0.15, 0.12, 0.05],
      6,
      0x996347,
      0.15,
    );
    for (let j = 0; j <= branches; j++) {
        const a = j * 6.28/branches + 0.2 + twist*j*.23,
          x = j === branches ? 0 : Math.cos(a) * 0.89,
          z = j === branches ? 0 : Math.sin(a) * 0.89,
          y = j === branches ? 3.74 : 2.6 + random() * 0.56;
        if (j < branches)
          ring(
            [
              [0, 1.24, 0],
              [x * 0.9, y, z * 0.9],
            ],
            [0.093, 0.04],
            4,
            0x936040,
            0.15,
          );
        ring(
          [
            [x, y - 0.83, z],
            [x, y - 0.36, z],
            [x, y + 0.28, z],
            [x, y + 0.75, z],
            [x + 0.08, y + 1, z],
          ],
          [0, 0.85, 1.08, 0.72, 0],
          7,
          [0x8ea949, 0x699648, 0x779649, 0x98b953, 0xb1c959][j===branches?4:j%4],
          0.38,
        );
      }
  }
  // A low, tapered fan of buttress roots. Only one root needs individual
  // art direction, the others keep the seeded shape.
  if(form?.roots && !isLow(kind)){
    for(let j=1;j<=5;j++){
      const custom=j===(form.root??1);
      const a=j*1.257+random()*.32,b=a+(custom?(form.bend??0)*Math.PI/180:0);
      const length=(.75+.48*random())*form.roots/100*(custom?(form.reach??100)/100:1);
      ring([[0,.54,0],[.4*length*Math.cos(a),.12,.4*length*Math.sin(a)],[length*Math.cos(b),-.14,length*Math.sin(b)]],
        [.135,.13,0],5,0x835436,.2);
    }
  }
  if(form){
    const color=new T.Color(),hsl={h:0,s:0,l:0};
    for(let i=0;i<points.length;i+=3){
      const height=points[i+1]*(form.height??100)/100;
      const spread=(form.spread??100)/100;
      points[i]=points[i]*spread+Math.max(0,height)*(form.lean??0)/100;
      points[i+1]=height;
      points[i+2]*=spread;
      if(form.hue&&colors[i+1]>=colors[i]){
        color.fromArray(colors,i).getHSL(hsl);
        color.setHSL(hsl.h+form.hue/360,hsl.s,hsl.l).toArray(colors,i);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  // Flex per template vertex. Roots stay fixed and the upper crown bends
  // more than the trunk. A short frond responds faster than a trunk.
  const low=isLow(kind);
  const flex=new Float32Array(points.length/3*2);
  for(let i=0;i<flex.length/2;i++){
    const t=Math.max(0,Math.min(1,points[i*3+1]/(low?.38:4.8)));
    flex[i*2]=t*t*(low?.19:.52);
    flex[i*2+1]=low?-1:0;
  }
  g.setAttribute("forgeFlex",new T.BufferAttribute(flex,2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
type Drawn = PreparedRoots["designs"][number] & {plant?:OldPlant};
interface Instance {
  kind: Plant["kind"];
  key: string;
  form?: Growth;
  matrix: T.Matrix4;
  tint: T.Color;
  size: number;
  grassTone: number;
  distance: number;
  near?:boolean;
  detail: Detail;
  trunk: number;
  /** What is planted, where a design of the library is drawn in its place (old-plants.ts), the number of its place, and how much smaller that design is made. */
  saved: {kind:Plant["kind"];key:string;form?:Growth}; pick: number; by: number;
  plant?: OldPlant;
  /** How high its trunk stands in the way. */
  tall: number;
  /** How much sky is open at its foot, and how tall the wood around it stands. */
  open: number; wood: number;
  top: number;
  hidden?:boolean;
  previous?: Detail;
  since: number;
  /** It came with a stroke, and isn't all there yet. */
  fresh?:boolean;
}
const blank=(saved:Instance["saved"]):Instance=>({
  kind:saved.kind,key:saved.key,saved,pick:0,by:1,tall:0,matrix:new T.Matrix4(),tint:new T.Color(),size:1,grassTone:1,
  trunk:0,top:0,open:1,wood:0,since:0,distance:0,detail:0,
});
function* standing(trunks:Iterable<Instance>){
  for(const p of trunks){const m=p.matrix.elements;yield {x:m[12],y:m[13],z:m[14],height:p.top-m[13]};}
}
export class Planting {
  readonly batches = new Map<string, T.InstancedMesh>();
  private material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, flatShading: true });
  private instances: Instance[] = [];
  private readonly closeTrees: Instance[] = [];
  private readonly closeCover: Instance[] = [];
  private population = new Map<string,number>();
  private dense=false;
  private miniature=false;
  private coverFade={value:0};
  readonly grass: Grass;
  private grassWidth = 64;
  private readonly grassKeys = new Set<string>();
  private grassTrial?: {bare:boolean; sample?:Instance[]};
  get hasGrass() { return this.grassKeys.size>0; }
  // The optional Fern Falls sample lives outside the editor's roots, pools
  // and collision index. Both halves keep the same tree and lighting settings.
  measureGrass(sample?:{roots:PreparedRoots;paint:Paint}) {
    if(this.grassTrial)return;
    const before=this.grass.on, extra:Instance[]=[];
    if(!this.hasGrass){
      if(!sample?.roots.rows.length)return;
      const {rows,designs}=sample.roots;
      if(designs.length!==1 || designs[0].kind!=="grass")return;
      for(let i=0;i<rows.length;i+=rootStride){
        const p=blank(designs[0]);
        this.place(p,rows,i,designs,sample.paint);
        extra.push(p);
      }
    }
    const trial={bare:false,sample:extra.length?extra:undefined};
    this.grassTrial=trial;
    this.grass.on=true;
    this.refreshGrass();
    this.resetGrass();
    return {
      off:()=>{
        if(this.grassTrial!==trial)return;
        trial.bare=true;
        this.refreshGrass();
        this.resetGrass();
      },
      release:()=>{
        if(this.grassTrial!==trial)return;
        this.grassTrial=undefined;
        if(!before)this.grassCover=false;
        else {this.refreshGrass();this.resetGrass();}
      },
    };
  }
  get grassCover() { return this.grass.on; }
  set grassCover(on: boolean) {
    if (this.grass.on === on) return;
    this.grass.on = on;
    if (!on && !this.coverFade.value) for (const p of this.instances) if (p.kind === "grass") p.hidden = false;
    this.refreshGrass();
    this.resetGrass();
  }
  private resetGrass() {
    this.restore();
    for (const [key, mesh] of this.batches) if (mesh.name === "forge-grass") {
      this.group.remove(mesh);
      this.batches.delete(key);
      mesh.geometry.dispose();
      mesh.dispose();
    }
    this.redraw(this.grassTrial?.sample ? [this.grassTrial.sample[0].key] : this.grassKeys);
  }
  private refreshGrass() {
    this.grass.refresh(this.grassTrial?.bare ? [] : this.grassTrial?.sample ?? (this.hasGrass ? this.instances : []), this.grassWidth);
  }
  readonly generated=new TreeBatches(this.material);
  readonly cards=new PlantCards(this.material);
  readonly leaves=new LeafPictures();
  private coverCells=new Map<number,{x:number;z:number;active:boolean;plants:Instance[]}>();
  private activeCover:Instance[]=[];
  // All dense cover has handed off by 22 m. Keep the outer cell margin
  // for the legacy low plants with 23/24 m hysteresis.
  private *indexCover(instances:Instance[],cells:typeof this.coverCells){
    let n=0;
    for(const p of instances){
      if(++n%256===0)yield;
      if(p.trunk)continue;
      const m=p.matrix.elements,x=Math.floor(m[12]/16),z=Math.floor(m[14]/16);
      const id=x+z*1024;
      let cell=cells.get(id);
      if(!cell){
        cell={x:x*16+8,z:z*16+8,active:true,plants:[]};
        cells.set(id,cell);
      }
      cell.plants.push(p);
    }
  }
  private localCover(){
    if(!this.coverFade.value)return this.instances;
    this.activeCover.length=0;
    if(!this.dense)for(const p of this.trunks)this.activeCover.push(p);
    for(const cell of this.coverCells.values()){
      const active=Math.abs(this.head.x-cell.x)<=32 && Math.abs(this.head.z-cell.z)<=32;
      if(active){
        for(const p of cell.plants)this.activeCover.push(p);
      }else if(cell.active){
        for(const p of cell.plants)if(!p.hidden){
          p.hidden=true;
          this.changedKeys.add(p.key);
        }
      }
      cell.active=active;
    }
    return this.activeCover;
  }
  private forward=new T.Vector3();
  private facing=new T.Vector3();
  private inverse=new T.Matrix4();
  private pool: Instance[] = [];
  private changedKeys = new Set<string>();
  private activeKeys = new Set<string>();
  private wood?: T.MeshLambertMaterial;
  private spruce?:T.MeshLambertMaterial;
  private natural?: T.MeshLambertMaterial;
  private head = new T.Vector3(0, 1.6, 0);
  private last = new T.Vector3(Infinity, 0, 0);

  // Only trunks block artificial movement. Never move the camera to
  // compensate for physical head motion, foliage, or a change of detail.
  private trunks: Instance[] = [];
  private trunkCells=new Map<number,Instance[]>();
  private *indexTrunks(trunks:Instance[],cells:typeof this.trunkCells){
    let n=0;
    for(const p of trunks){
      if(++n%128===0)yield;
      const m=p.matrix.elements,r=p.trunk+.23;
      for(let j=Math.floor((m[14]-r)/4);j<=Math.floor((m[14]+r)/4);j++)
        for(let i=Math.floor((m[12]-r)/4);i<=Math.floor((m[12]+r)/4);i++){
          const key=i+j*1024;
          const list=cells.get(key);
          if(list)list.push(p);
          else cells.set(key,[p]);
        }
    }
  }
  clear(x:number,feet:number,z:number,height:number,from?:{x:number;z:number}|null) {
    const nearby=this.dense?this.trunkCells.get(Math.floor(x/4)+1024*Math.floor(z/4)):this.trunks;
    if(!nearby)return true;
    for (const p of nearby) {
      const m=p.matrix.elements;
      if (feet >= p.top || feet+height <= m[13]) continue;
      const dx=x-m[12], dz=z-m[14], d=dx*dx+dz*dz;
      if (d >= (p.trunk+.23)**2) continue;
      // A tree painted over a player must allow them to step out.
      if (from && (from.x-m[12])*dx+(from.z-m[14])*dz >= 0 &&
          (from.x-m[12])**2+(from.z-m[14])**2 < d) continue;
      return false;
    }
    return true;
  }
  private fadeClock = {value:1};
  private fading = new Set<Instance>();
  private change(p:Instance,next:Detail,blend:boolean) {
    if(p.detail===next)return;
    // Limit overlap to four extra trees. Snap on teleports, table changes,
    // bulk rebuilds and explicit quality switches.
    if (blend && p.trunk && !p.fresh && (this.fading.size<fadeLimit || this.fading.has(p))) {
      const now=this.fadeClock.value;
      p.since=p.previous===next ? now-Math.max(0,.32-(now-p.since)) : now;
      p.previous=p.detail;
      this.fading.add(p);
    } else {
      this.fading.delete(p);
      p.previous=undefined;
    }
    p.detail=next;
    this.changedKeys.add(p.key);
  }
  private viewed = false;
  private extended = true;
  get middleLOD(){return this.extended;}
  set middleLOD(value:boolean){
    if(value===this.extended)return;
    this.extended=value;
    if(this.lifted.size)this.last.x=Infinity;
    else if(this.selectDetail())this.draw(true);
  }
  /**
   * The oldest kinds as designs of the library, and the meadow in blades (old-plants.ts). Not in a page without the build's ready-grown
   * shapes, and not in the rooms of the tour, which stay as they were made. `renewed` is for measuring one beside the other in one page.
   */
  private modern = !!plantStart && !roomDisplay;
  get renewed() { return this.modern; }
  set renewed(value: boolean) {
    if (this.modern === value) return;
    this.modern = value;
    this.redress();
  }
  private season?: number;
  /** Puts on a plant what is drawn for it now: the design in its place, or what is planted itself. True where that changed. */
  private dress(p: Instance) {
    const saved = p.saved;
    let look: Look | undefined = this.modern && !this.simple ? lookOf(saved.kind, saved.key, saved.form, p.pick, this.season) : undefined;
    if (look && this.generated.lost.has(look.key)) look = undefined;
    const {key} = look ?? saved, by = look?.size ?? 1, changed = p.key !== key;
    p.kind = look?.kind ?? saved.kind; p.key = key; p.form = look ? look.form : saved.form; p.plant = look?.plant;
    if (by !== p.by) {
      const m = p.matrix.elements, k = by / p.by;
      for (const i of [0, 2, 5, 8, 10]) m[i] *= k;
      p.size *= k; p.by = by;
    }
    return changed;
  }
  /** All of them, after a change of that choice. */
  private redress() {
    this.restore();
    let changed = false;
    for (const p of this.instances) if (this.dress(p)) { changed = true; p.previous = undefined; p.detail = 0; p.hidden = false; }
    this.meadow();
    if (!changed) return;
    this.fading.clear();
    this.going = []; this.coming = [];
    for (const p of this.trunks) p.fresh = false;
    this.count(this.drawn(this.instances));
    if (this.grass.on) this.refreshGrass();
    this.last.x = Infinity;
    this.selectDetail();
    this.draw();
  }
  /** The meadow in blades goes with the new plants. The grass test and its switch may still turn it (grassCover). */
  private meadow() { if (plantStart && !this.grassTrial) this.grassCover = this.modern && !this.simple; }
  /** Every design among these, once, with how many have it. */
  private drawn(plants: Iterable<Instance>) {
    const designs = new Map<string, Drawn>();
    for (const {key, kind, form, plant} of plants) { const d = designs.get(key); if (d) d.count++; else designs.set(key, {key, kind, form, plant, count: 1}); }
    return [...designs.values()];
  }
  private simple = false;
  get lowPoly() { return this.simple; }
  set lowPoly(value: boolean) {
    if (this.simple === value) return;
    this.simple = value;
    if (this.modern) this.redress();
    if (this.lifted.size) this.last.x = Infinity;
    else if (this.selectDetail()) this.draw(true);
  }
  /** How many times closer the visitor looks (nswp-sdk, brisk.ts): what is in the narrow view counts as that much nearer. */
  closer = 1;
  private lookedCloser = 1;
  viewer(x: number, z: number, overview: boolean, y = 1.6, local?: T.Vector3,dt=0,camera?:T.Camera|null) {
    this.fadeClock.value+=dt;
    if (!this.instances.length && !this.grassTrial?.sample && !this.going.length && !this.shading) return;
    // Both eyes use the same local head position. This also accounts for the
    // model's orientation and scale when grabbing the table or zooming in.
    if (local) this.head.copy(local);
    else this.group.worldToLocal(this.head.set(x, y, z));
    if (this.lifted.size) return;
    this.pass();
    if (this.shading) this.shade(1.5);
    if (this.grass.on) {
      const xr = !!(camera as T.ArrayCamera | undefined)?.isArrayCamera;
      const ready = this.grass.advance();
      if (camera && xr !== this.grass.xr) {
        this.grass.xr = xr;
        this.resetGrass();
      } else if (ready) {
        // Only the per-patch slope changed. Leave tree choices and dissolves alone.
        this.changedKeys.clear();
        for (const key of this.grassKeys) this.changedKeys.add(key);
        if(this.grassTrial?.sample)this.changedKeys.add(this.grassTrial.sample[0].key);
        this.draw(true);
      }
    }
    const grown=this.generated.arrived.size>0;
    if (this.generated.lost.size && this.modern && this.instances.some((p) => this.generated.lost.has(p.key))) this.redress();
    const arrived=grown || this.cards.arrived.size>0;
    // Reassign the expensive tiers after turning in place. Use a shared
    // head direction for stereo, with ample peripheral overlap.
    if(camera && (this.trunks.length>24 || this.generated.active)){
      viewCentre(camera,undefined,this.forward);
      this.forward.transformDirection(this.inverse.copy(this.group.matrixWorld).invert());
    }else this.forward.set(0,0,0);
    const turned=this.forward.distanceToSquared(this.facing)>(this.closer>1?.003:.025) || this.closer!==this.lookedCloser;
    this.lookedCloser=this.closer;
    const movement=this.head.distanceToSquared(this.last);
    if(!turned && this.viewed && movement<.04 && !this.fading.size && !arrived)return;
    const moved=grown || turned || !this.viewed || movement>=.04;
    const changed=this.selectDetail(!overview && dt>0 && movement<25 && this.viewed, moved);
    for(const key of this.cards.arrived)this.changedKeys.add(key);
    this.cards.arrived.clear();
    for(const key of this.generated.arrived)this.changedKeys.add(key);
    this.generated.arrived.clear();
    if(changed || arrived)this.draw(true);
    this.viewed=true;
  }
  private selectDetail(blend=false,moved=true) {
    this.changedKeys.clear();
    for(const p of this.fading){
      if(blend && this.fadeClock.value-p.since<.32) continue;
      this.fading.delete(p);
      p.previous=undefined;
      this.changedKeys.add(p.key);
    }
    if(!moved)return this.changedKeys.size>0;
    this.last.copy(this.head);
    this.facing.copy(this.forward);
    // A distant tree cannot win a detail slot. Keep it in the canopy
    // and collision grid, without sorting the full forest after a turn.
    this.closeTrees.length=0;
    this.closeCover.length=0;
    const waiting=this.generated.beginView();
    // Switch the canopy as a whole when even the nearest tree is tiny.
    // Hysteresis prevents rebuilding while hovering over the boundary.
    let miniature=this.dense;
    const radius=this.miniature?140:180;
    for (const p of this.trunks) {
      const tall=tallness(p.kind);
      const m=p.matrix.elements;
      // A wide, low crown must not move its LOD centre high into the sky.
      // Actual trunk height and spread affect the ranking independently.
      const custom=isSlot(p.kind);
      const half=custom?2.5*tall*m[5]*(p.form?.height??100)/100:2.5*tall*p.size;
      const dx=m[12]-this.head.x,dy=m[13]+half-this.head.y,dz=m[14]-this.head.z;
      const range=Math.sqrt(dx*dx+dy*dy+dz*dz);
      const along=dx*this.forward.x+dy*this.forward.y+dz*this.forward.z;
      const seen=this.closer>1 && along>range*.93 ? 1/this.closer : 1;
      if(range*seen<radius*tall*p.size)miniature=false;
      // Let a crown straddling the camera plane keep its detail.
      const away=along < -2.5*tall*p.size;
      p.distance=(away?1000:0)+range*seen/(tall*p.size)*(p.detail===2?.86:1);
      const near=p.distance<(p.kind==="oak"||p.plant?oakNear:treeNear);
      // There are whole woods of the designs that stand in for the oldest kinds: they are pictures from sooner on.
      const mid=custom && this.extended && p.distance<treeNear*(p.plant?(p.detail===1?1.5:1.3):p.detail===1?2.45:2.15);
      const close=!this.simple && (near || mid);
      p.near=near;
      // Keep the same radius and peripheral overlap. In a dense mixed
      // grove favour the centre of view when the detail slots run out.
      if(custom && (waiting || close))p.distance*=viewRank(along,range);
      if(waiting && custom)this.generated.consider(p.key,p.distance);
      if(close)this.closeTrees.push(p);
      else this.change(p,0,blend);
    }
    if(miniature!==this.miniature){
      this.miniature=miniature;
      for(const p of this.trunks)this.changedKeys.add(p.key);
    }
    let spent=0,full=0;
    if(this.closeTrees.length){
      this.closeTrees.sort((a,b)=>a.distance-b.distance);
      // Prefer whole trees, then the same design with fewer supporting
      // branches and sprays. Never exceed the shared geometry allowance.
      for(const p of this.closeTrees){
        const level=this.plantLevel(p,full<treeCount?treeBudget-spent:0);
        if(level){full++;spent+=this.weight(p,level);}
        this.change(p,level,blend);
      }
    }
    // A few extra detailed Tree Gen trees can cost almost another
    // forest. Retain dissolves only while the outgoing meshes fit.
    if(this.generated.active)for(const p of this.fading)if(p.previous){
      const cost=this.weight(p,p.previous);
      if(spent+cost<=treeBudget)spent+=cost;
      else{
        p.previous=undefined;
        this.fading.delete(p);
        this.changedKeys.add(p.key);
      }
    }
    const grass = this.grass.on && grassRange(this.grass.xr);
    const cover=this.localCover(), sample=this.grassTrial?.sample;
    const extra=this.grassTrial?.bare ? 0 : sample?.length ?? 0;
    for (let i=0;i<cover.length+extra;i++) {
      const p=i<cover.length?cover[i]:sample![i-cover.length];
      if (p.trunk || (this.grassTrial?.bare && p.kind==="grass")) continue;
      const m = p.matrix.elements;
      const dx = m[12] - this.head.x, dz = m[14] - this.head.z;
      const dy = m[13] + .18 * p.size - this.head.y;
      if (grass && p.kind === "grass") {
        const d2 = dx*dx + dz*dz + (m[13]-this.head.y)**2;
        const hidden = d2 > (grass.end + (p.hidden ? 0 : .6)) ** 2;
        if (!!p.hidden !== hidden) { p.hidden = hidden; this.changedKeys.add(p.key); }
        if (!hidden) this.change(p, grassDetail(d2,p.detail,grass),false);
        continue;
      }
      // The first low plants are half a metre tall at scale 100. A taller kind keeps its detail for longer.
      const reach = isGrown(p.kind) || isSlot(p.kind) ? flora[p.kind].height * 1.8 : 1;
      const squared=dx*dx+dy*dy+dz*dz;
      if(this.coverFade.value){
        const hidden=squared>(p.hidden?23:24)**2;
        if(!!p.hidden!==hidden){p.hidden=hidden;this.changedKeys.add(p.key);}
        if(hidden)continue;
      }
      const custom=isSlot(p.kind);
      const next = custom || this.viewed || this.coverFade.value ? detailAt(squared, p.detail,
        5 * reach * p.size, 13 * reach * p.size) : 2;
      if(custom){
        const along=dx*this.forward.x+dy*this.forward.y+dz*this.forward.z;
        const away=along < -reach*p.size,range=Math.sqrt(squared);
        p.distance=(away?1000:0)+range/p.size*(p.detail===2?.86:1)*viewRank(along,range);
        if(waiting)this.generated.consider(p.key,p.distance);
        p.near=next===2;
        if(!this.simple && !away && (p.near || (this.extended && next===1)))this.closeCover.push(p);
        else this.change(p,0,false);
      }else this.change(p,next,blend);
    }
    // Spend the separate ground-cover allowance on projected size, never
    // recipe order. Only sort the short list of nearby, facing plants.
    this.closeCover.sort((a,b)=>a.distance-b.distance);
    let remaining=groundBudget;
    for(const p of this.closeCover){
      const level=this.plantLevel(p,remaining);
      if(level)remaining-=this.weight(p,level);
      this.change(p,level,false);
    }
    if(waiting)this.generated.dispatch();
    return this.changedKeys.size > 0;
  }
  trees=0;
  brush=0;
  // Measured only at sound update frequency, from visible instances.
  proximity(x:number,z:number){
    this.trees=this.brush=0;
    for(const mesh of this.batches.values()){
      const tree=!mesh.userData.low;
      const a=mesh.instanceMatrix.array;
      for(let i=0;i<mesh.count;i++){
        if(a[i*16+13]<-999)continue;
        const dx=a[i*16+12]-x,dz=a[i*16+14]-z;
        const d2=dx*dx+dz*dz;
        if(tree)this.trees=Math.max(this.trees,1-d2/100);
        this.brush=Math.max(this.brush,1-d2/(tree?49:12));
      }
    }
  }
  // The visible plants stay in their existing batches during a stroke.
  // Only changed columns need a new height. The accepted recipe is untouched.
  // Index only manually posed roots when a layout changes, never during a stroke.
  private offsets?:Map<number,number>;
  setOffsets(plants?:readonly Plant[]){
    this.offsets=undefined;
    if(plants)for(const p of plants)if(p.lift)(this.offsets??=new Map()).set(p.x*1048576+p.z,p.lift/1000);
  }
  private readonly lifted = new Map<T.InstancedMesh,Map<number,number>>();
  /**
   * How far each stands from the ground as it is drawn, in metres. It stands on the exact ground, and the ground is drawn in triangles: a
   * few millimetres, on a steep slope some centimetres. Kept while it is lifted, so that it doesn't jump as the hand lets go.
   */
  private readonly sits = new Map<number,number>();
  /** `rest` is asked once for each plant, not at every move of the hand. */
  private sit(key:number,y:number,x:number,z:number,rest:(x:number,z:number)=>number){
    let by=this.sits.get(key);
    if(by===undefined){
      by=y-rest(x,z)/1000;
      // One that never stood on this ground goes to it.
      this.sits.set(key,by=Math.abs(by-(this.offsets?.get(key)??0))<.25?by:this.offsets?.get(key)??0);
    }
    return by;
  }
  /** `rest`: the drawn ground without the line in the hand. */
  preview(columns: Set<number>, support: (x:number,z:number)=>number,half=32000,rest?:(x:number,z:number)=>number) {
    for(const mesh of this.batches.values()){
      const data=mesh.instanceMatrix.array;
      let changed=false;
      for(let i=0;i<mesh.count;i++){
        const at=16*i, x=Math.round(data[at+12]*1000), z=Math.round(data[at+14]*1000);
        if(!columns.has(Math.min(half/8000-1,Math.floor(x/8000))*128+Math.min(half/8000-1,Math.floor(z/8000))))continue;
        const y=support(x,z);
        // Unsupported roots are clipped by the vertex shader until soil returns.
        const key=x*1048576+z,stood=this.lifted.get(mesh)?.get(at)??data[at+13];
        const next=Number.isFinite(y)?y/1000+(rest?this.sit(key,stood,x,z,rest):this.offsets?.get(key)??0):-1000;
        if(Math.abs(next-data[at+13])<.0001)continue;
        let saved=this.lifted.get(mesh);
        if(!saved)this.lifted.set(mesh,saved=new Map());
        if(!saved.has(at))saved.set(at,data[at+13]);
        data[at+13]=next;
        changed=true;
      }
      if(changed){
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.frustumCulled=false;
        mesh.instanceMatrix.needsUpdate=true;
      }
    }
  }
  // The spatial index is horizontal. Keep its existing references,
  // per-instance detail and fade state while moving roots and colliders.
  lift(heights:ReadonlyMap<number,number>,widthM=0){
    this.changedKeys.clear();
    if(this.raise(heights,this.changedKeys)&&widthM)this.shading=this.darken(widthM);
    // A worker may have completed a design during the stroke.
    // Recount detail slots before the first upload at their actual cost.
    if (this.grass.on) for (const key of this.grassKeys) {
      if (this.changedKeys.has(key)) { this.refreshGrass(); break; }
    }
    if(this.changedKeys.size && this.generated.arrived.size)this.redraw([...this.changedKeys]);
    else if(this.changedKeys.size)this.draw(true);
  }
  /** Puts them on their new ground, and says whether a tree was among them. */
  private raise(heights:ReadonlyMap<number,number>,keys:Set<string>){
    let tree=false;
    for(const p of this.going.length?[...this.instances,...this.going]:this.instances){
      const m=p.matrix.elements;
      const key=Math.round(m[12]*1000)*1048576+Math.round(m[14]*1000), y=heights.get(key);
      if(y===undefined)continue;
      m[13]=y/1000+(this.offsets?.get(key)??0);
      p.top=m[13]+p.tall;
      tree||=p.trunk>0;
      keys.add(p.key);
    }
    return tree;
  }
  /** The shade of the woods is being worked out, a little in each picture. Until then the one before is drawn. */
  private shading?:Generator<void,void>;
  /** How dark it is in the woods, with the trees as they stand now: the same map as after a whole planting (prepared-roots.ts). */
  private *darken(widthM:number):Generator<void,void>{
    const map=yield* woodSteps(standing(this.trunks),widthM), here={open:1,height:0},keys=new Set<string>();
    yield* this.shadeInWoods.renew(map);
    for(const [i,p] of this.instances.entries()){
      if(i && i%1024===0)yield;
      woodAt(map,p.matrix.elements[12],p.matrix.elements[14],here);
      if(p.open===here.open&&p.wood===here.height)continue;
      p.open=here.open;p.wood=here.height;
      keys.add(p.key);
    }
    if(keys.size)this.redraw(keys);
  }
  /** Goes on with that shade for `ms`, or to its end. */
  shade(ms=Infinity){
    const until=performance.now()+ms;
    while(this.shading){
      if(this.shading.next().done)this.shading=undefined;
      if(performance.now()>=until)return;
    }
  }
  /**
   * Takes out the plants that are gone, puts in those that came and moves the others onto their new ground. `old` and `now`: all that
   * stood and stand, in order. The rest keep their place in memory, their detail and their row. False, and nothing done, where only a whole planting will do.
   */
  swap(old:readonly Plant[],now:readonly Plant[],gone:ReadonlySet<Plant>,came:ReadonlySet<Plant>,heights:ReadonlyMap<number,number>,ground:Ground,paint:Paint,
    clear:(x:number,y:number,z:number,head:number)=>boolean,maxHeightM:number,widthM:number){
    if(this.instances.length!==old.length||now.length!==old.length-gone.size+came.size)return false;
    const {rows,designs}=prepareRoots(now.filter(p=>came.has(p)),ground,clear,paint,maxHeightM);
    if(rows.length!==came.size*rootStride)return false;
    const next:Instance[]=[],keys=new Set<string>(),out:Instance[]=[],here={open:1,height:0};
    let i=0,row=0;
    // Those that stay keep their order, so the next one that isn't gone is the next one that stays.
    const leave=()=>{for(;i<old.length&&gone.has(old[i]);i++)out.push(this.instances[i]);};
    for(const p of now){
      if(!came.has(p)){leave();next.push(this.instances[i++]);continue;}
      const instance=blank(designs[rows[row]]);
      this.place(instance,rows,row,designs,paint);
      // The shade of the wood it came into, until that wood's own is worked out with it.
      if(widthM){woodAt(this.shadeInWoods.map,p.x/1000,p.z/1000,here);instance.open=here.open;instance.wood=here.height;}
      next.push(instance);keys.add(instance.key);
      row+=rootStride;
    }
    leave();
    const trunks=next.filter(p=>p.trunk),dense=trunks.length>160,cover=next.length-trunks.length>512;
    if(dense!==this.dense||cover!==!!this.coverFade.value)return false;
    this.restore();
    for(const p of out){keys.add(p.key);this.fading.delete(p);p.previous=undefined;}
    this.instances=next;this.pool=next.slice();this.trunks=trunks;
    this.trunkCells=new Map();this.coverCells=new Map();
    if(dense)for(const _ of this.indexTrunks(trunks,this.trunkCells));
    if(cover)for(const _ of this.indexCover(next,this.coverCells));
    this.count(this.drawn(next));
    this.part(out,next,keys,heights);
    this.raise(heights,keys);
    if(widthM&&[...out,...next].some(p=>p.trunk))this.shading=this.darken(widthM);
    if (this.grass.on) this.refreshGrass();
    this.redraw(keys);
    return true;
  }
  /** Trees that went with a stroke, still drawn for a moment: nothing else knows them. And those that came, until they are all there. */
  private going:Instance[]=[];
  private coming:Instance[]=[];
  /** A tree has gone from the picture: its shadow has to go too. */
  gone?:()=>void;
  /**
   * Which of the trees that a stroke turned come and go softly. They wait until no line is in the hand (`pass`), so that one
   * the next stroke turns back was never seen to change.
   */
  private part(out:readonly Instance[],next:readonly Instance[],keys:Set<string>,heights:ReadonlyMap<number,number>){
    const now=this.fadeClock.value,place=(p:Instance)=>Math.round(p.matrix.elements[12]*1000)*1048576+Math.round(p.matrix.elements[14]*1000);
    // One that turns round on its way goes on from where it was.
    const back=(p:Instance)=>p.since===waits?now-passes:now-Math.max(0,passes-(now-p.since));
    const left=new Set(out),old=this.going,was=new Map(old.map(p=>[place(p),p]));
    this.coming=this.coming.filter(p=>!left.has(p));
    this.going=old.filter(p=>this.population.has(p.key));
    for(const p of old)keys.add(p.key);
    for(const p of next)if(p.fresh===undefined&&p.trunk){
      const g=was.get(place(p));
      p.fresh=false;
      if(g?.key===p.key){
        this.going=this.going.filter(q=>q!==g);
        p.detail=g.detail;p.since=back(g);p.fresh=now-p.since<passes;
      }else if(this.going.length+this.coming.length<passLimit){p.since=waits;p.fresh=true;}
      if(p.fresh)this.coming.push(p);
    }
    for(const p of out){
      const y=heights.get(place(p)),seen=!p.fresh||p.since!==waits;
      if(!p.trunk||!seen||!this.population.has(p.key)||y!==undefined&&!Number.isFinite(y)||this.going.length+this.coming.length>=passLimit)continue;
      p.since=p.fresh?back(p):waits;p.fresh=false;
      this.going.push(p);
    }
  }
  /** Lets those that waited begin, and ends what has come or gone. */
  private pass(){
    if(!this.coming.length&&!this.going.length)return;
    const at=this.fadeClock.value,done=(p:Instance)=>at-p.since>=passes,left=this.going.some(done);
    this.changedKeys.clear();
    for(const p of [...this.coming,...this.going]){
      if(p.since===waits)p.since=at;
      else if(!done(p))continue;
      else p.fresh=false;
      this.changedKeys.add(p.key);
    }
    if(!this.changedKeys.size)return;
    this.coming=this.coming.filter(p=>p.fresh);
    if(left)this.going=this.going.filter(p=>!done(p));
    this.draw(true);
    if(left)this.gone?.();
  }
  /** Chooses the detail anew and writes the batches of these plants again, with every design a worker has finished meanwhile. */
  private redraw(keys:Iterable<string>){
    this.selectDetail();
    for(const key of keys)this.changedKeys.add(key);
    for(const key of this.generated.arrived)this.changedKeys.add(key);
    this.generated.arrived.clear();
    this.draw(true);
  }
  private count(designs:readonly Drawn[]){
    this.population.clear();
    this.activeKeys.clear();
    this.grassKeys.clear();
    for(const {key,count,kind} of designs){
      if (kind === "grass") this.grassKeys.add(key);
      this.activeKeys.add(key);
      this.population.set(key,count);
    }
    this.generated.plan(designs);
    this.cards.plan(designs.filter(d=>!isSlot(d.kind)));
    for(const key of this.weights.keys())if(!this.activeKeys.has(key))this.weights.delete(key);
  }
  restore(){
    for(const [mesh,saved] of this.lifted){
      for(const [at,y] of saved)mesh.instanceMatrix.array[at+13]=y;
      mesh.instanceMatrix.needsUpdate=true;
      mesh.frustumCulled=true;
    }
    this.lifted.clear();
    this.sits.clear();
  }
  constructor(private group: T.Group,wind:Wind, initialEye?:T.Vector3, private readonly shadeInWoods=new WoodShade()) {
    if(initialEye) {this.head.copy(initialEye); this.viewed=true;}
    const prepare = (shader:T.WebGLProgramParametersWithUniforms, blades=false) => {
      shader.uniforms.forgeEye={value:this.head};
      shader.uniforms.forgeCoverFade=this.coverFade;
      shader.uniforms.forgeFadeClock=this.fadeClock;
      shader.uniforms.forgeWind=wind.vector;
      shader.uniforms.woodPower=this.shadeInWoods.uniforms.woodPower;
      shader.uniforms.forgeWindClock=wind.clock;
      shader.vertexShader=windGLSL+"uniform vec3 forgeEye; uniform float forgeCoverFade; attribute vec2 forgeFlex; attribute vec3 forgeFade; uniform float forgeFadeClock; varying float vForgeFade,vForgeOpen;\n"+woodVertex+shader.vertexShader.replace(
        "#include <begin_vertex>",`#include <begin_vertex>
        if(instanceMatrix[3].y < -999.){gl_Position=vec4(2.,2.,2.,1.);return;}
        vForgeFade=forgeFade.x==0.?0.:sign(forgeFade.x)*clamp(1.-(forgeFadeClock-abs(forgeFade.x))/.32,.00001,1.);
        // How open the sky is here: less at the foot of a plant in a wood, all of it at the top of the crowns.
        vForgeOpen=forgeOpen(forgeFade.y,forgeFade.z,transformed.y*length(instanceMatrix[1].xyz));
        if(forgeCoverFade>0. && forgeFlex.y<0.)
          vForgeFade=max(vForgeFade,smoothstep(16.,22.,distance(instanceMatrix[3].xyz,forgeEye)));
        float radius=length(instanceMatrix[0].xyz);
        if(forgeWind.z>0. && forgeFlex.x>0.){
          vec2 root=instanceMatrix[3].xz;
          float power=forgeWindAt(root);
          float phase=forgeWindClock*mix(2.2,5.8,step(.99,abs(forgeFlex.y)))+dot(root,vec2(.67,.31))+position.y*.41;
          vec2 across=vec2(-forgeWind.y,forgeWind.x);
          vec2 bend=forgeFlex.x*power*(forgeWind.xy*(.71+.29*sin(phase))+across*(.16*sin(phase*1.41)));
          if(forgeFlex.y>0. && forgeFlex.y<.99) bend+=across*.028*power*sin(phase*3.6);
          // Undo the instance yaw so that every plant leans downwind.
          transformed.xz+=vec2(dot(instanceMatrix[0].xz,bend),dot(instanceMatrix[2].xz,bend))/radius;
        }
        `);
      // Complementary coverage, opaque depth writes and no sorted alpha pass.
      shader.fragmentShader=woodPars+shader.fragmentShader.replace("#include <lights_fragment_begin>",leafLighting);
      if (blades) return;
      shader.fragmentShader="varying float vForgeFade;\n"+shader.fragmentShader.replace(
        "#include <clipping_planes_fragment>",`#include <clipping_planes_fragment>
        if(vForgeFade!=0.){
          float threshold=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
          if(vForgeFade>0. ? threshold<vForgeFade : threshold>=-vForgeFade) discard;
        }`);
    };
    this.material.onBeforeCompile=shader=>prepare(shader);
    this.grass = new Grass(shader=>prepare(shader,true));
    if (plantStart) this.grass.on = this.modern;
  }
  apply(
    plants: Plant[] | undefined,
    ground: Ground | undefined,
    paint: Paint,
    clear: (x: number, y: number, z: number, head: number) => boolean,
    checked?:Uint8Array,
    prepared?:PreparedRoots,
    maxHeightM=24,
    widthM=0,
  ) {
    const work=this.stagePlants(prepared??prepareRoots(plants??[],ground,checked??clear,paint,maxHeightM,widthM),paint,false,widthM || 64);
    let step=work.next();
    while(!step.done)step=work.next();
    step.value();
    return this.instances.length===(plants?.length??0);
  }
  /** Writes one row of prepared roots into its instance. */
  private place(instance:Instance,rows:Float64Array,i:number,designs:PreparedRoots["designs"],paint:Paint){
    const [r,g,b]=paint.grass,c=rows[i+5],s=rows[i+6];
    instance.matrix.set(c,0,s,rows[i+1],0,rows[i+4],0,rows[i+2],-s,0,c,rows[i+3],0,0,0,1);
    instance.tint.setRGB(.48+r*.00155,.53+g*.001,.55+b*.002).multiplyScalar(rows[i+7]);
    instance.grassTone = rows[i+7];
    instance.saved=designs[rows[i]];
    instance.pick=pickOf(rows[i+7]);
    instance.by=1;
    instance.size=rows[i+8];
    instance.previous=undefined;
    instance.fresh=undefined;
    instance.hidden=false;
    instance.trunk=rows[i+9];
    instance.top=rows[i+10];
    // To the last digit what prepareRoots reckons: a stroke's plants are compared with a whole planting.
    instance.tall=2.35*tallness(instance.saved.kind)*rows[i+4]*(instance.saved.form?.height??100)/100;
    instance.open=rows[i+11];
    instance.wood=rows[i+12];
    this.dress(instance);
  }
  // Streaming prepares transforms and collision cells in a separate pool.
  // A cancelled job never changes the live slots. Reuse at most one spare
  // pool and choose visual tiers only at commit using the latest eye.
  private spare:Instance[]=[];
  *stagePlants(roots:PreparedRoots,paint:Paint,staged=true,width=64){
    const {rows,designs}=roots;
    const pool=staged?this.spare:this.pool;
    const instances:Instance[]=[],trunks:Instance[]=[];
    this.season=paint.season;
    const coverCells:typeof this.coverCells=new Map(),trunkCells:typeof this.trunkCells=new Map();
    for(let i=0;i<rows.length;i+=rootStride){
      const slot=instances.length;
      if(slot && slot%192===0)yield;
      const instance=(pool[slot]??=blank(designs[rows[i]])), previous=this.pool[slot];
      const key=previous?.key,detail=previous?.detail??0;
      this.place(instance,rows,i,designs,paint);
      instance.detail=key===instance.key?detail:0;
      if(instance.trunk)trunks.push(instance);
      instances.push(instance);
    }
    const dense=trunks.length>160,cover=instances.length-trunks.length>512;
    if(dense)yield* this.indexTrunks(trunks,trunkCells);
    if(cover)yield* this.indexCover(instances,coverCells);
    return ()=>{
      this.restore();
      this.shading=undefined;
      this.shadeInWoods.set(roots.wood);
      this.fading.clear();
      this.going=[];this.coming=[];
      for(const p of trunks)p.fresh=false;
      if(staged){this.spare=this.pool;this.pool=pool;}
      this.instances=instances;
      this.grassWidth = width;
      this.grass.paint(paint);
      this.trunks=trunks;
      this.coverCells=coverCells;
      this.trunkCells=trunkCells;
      this.dense=dense;
      this.coverFade.value=Number(cover);
      this.count(this.drawn(instances));
      if (this.grass.on) this.refreshGrass();
      this.selectDetail();
      this.draw();
    };
  }
  private pineMaterial(){
    if(!this.spruce){
      this.spruce=this.material.clone();
      this.spruce.onBeforeCompile=(shader,renderer)=>{this.material.onBeforeCompile(shader,renderer);glow(shader);roughBark(shader);};
      this.spruce.customProgramCacheKey=()=>"forge-evergreen";
      this.spruce.flatShading=false;
      this.spruce.alphaTest=.4;
      this.spruce.map=this.leaves.take("needles");
    }
    return this.spruce;
  }
  private frond?: T.MeshLambertMaterial;
  private frondMaterial(){
    if(!this.frond){
      this.frond=this.material.clone();
      this.frond.onBeforeCompile=(shader,renderer)=>{this.material.onBeforeCompile(shader,renderer);glow(shader);};
      this.frond.flatShading=false;
      this.frond.alphaTest=.4;
      this.frond.map=this.leaves.take("fronds");
    }
    return this.frond;
  }
  private oakMaterial(textured: boolean) {
    if (textured && this.natural) return this.natural;
    if (!textured && this.wood) return this.wood;
    const material = this.material.clone();
    material.onBeforeCompile = this.material.onBeforeCompile;
    material.flatShading = false;
    if (textured) {
      material.map = this.leaves.take("oak");
      material.alphaTest = 0.44;
      this.natural = material;
    } else this.wood = material;
    return material;
  }
  private readonly weights=new Map<string,number>();
  private plantLevel(p:Instance,remaining:number):Detail {
    if(remaining<=0 || (isSlot(p.kind) && !this.generated.ready.has(p.key)))return 0;
    if(p.near && this.weight(p)<=remaining)return 2;
    if(!this.extended || !isSlot(p.kind))return 0;
    const design=this.generated.ready.get(p.key);
    if(!design)return 0;
    if(design.middle)return this.weight(p,1)<=remaining?1:0;
    const cost=this.weight(p);
    return cost<=remaining && cost<=(p.trunk?1750:480)?2:0;
  }
  private weight(p:Instance,level:Detail=2){
    if(isSlot(p.kind)){
      const design=this.generated.ready.get(p.key);
      return ((level===1?design?.middle:design?.solid)?.index!.count??300)/3;
    }
    let n=this.weights.get(p.key);
    if(n===undefined){
      const g=template(p.kind,p.form,2);
      n=g.index!.count/3;
      g.dispose();
      this.weights.set(p.key,n);
    }
    return n;
  }
  private draw(partial = false) {
    // Crossing a grass threshold must not re-upload the entire forest.
    for (const mesh of this.batches.values()) {
      if (!partial || this.changedKeys.has(mesh.userData.formKey)) mesh.count = 0;
    }
    if(this.coverFade.value){
      if(this.dense)this.drawRows(this.trunks,partial);
      this.drawRows(this.activeCover,partial);
    }else this.drawRows(this.instances,partial);
    if(this.grassTrial?.sample && !this.grassTrial.bare)this.drawRows(this.grassTrial.sample,partial);
    for(const p of this.going)if(!partial || this.changedKeys.has(p.key))this.submit(p,p.detail,-p.since);
    this.flush(partial);
  }
  private drawRows(rows:Instance[],partial:boolean){
    for(const p of rows){
      if (p.hidden || partial && !this.changedKeys.has(p.key)) continue;
      this.submit(p,p.detail,p.previous===undefined && !p.fresh?0:p.since);
      if(p.previous!==undefined)this.submit(p,p.previous,-p.since);
    }
  }
  private submit(p:Instance,detail:Detail,fade:number){
    if(p.kind==="grass" && this.grassTrial?.bare)return;
    const blades = p.kind === "grass" && this.grass.on;
    const style = p.form?.style;
    const distant=this.dense && detail===0 && p.trunk>0 && !p.form?.fixed;
    // The outermost tier is a picture of the same design.
    const custom=isSlot(p.kind), made=custom?this.generated.ready.get(p.key):undefined;
    // Never substitute a generic plant, including after a worker error.
    const preview=custom && !made ? this.generated.previews.get(p.key) : undefined;
    if(custom && !made && (!preview || fade<0))return;
    if(preview){detail=0;fade=0;}
    const far=custom?(detail===0?made?.far??preview:undefined):detail===0 && p.trunk>0 ? this.cards.get({key:p.key,kind:p.kind,form:p.form}) : undefined;
    const mid=detail===1 && made?.middle;
    const key = made ? (far?made.pictureKey:mid?made.midKey:made.shapeKey) : far ? p.key+"@card" : distant ? p.key+"@canopy@0" : style || detail !== 2 ? p.key + "@" + detail : p.key;
    let mesh = this.batches.get(key);
    let needed=this.grassTrial?.sample && p.kind==="grass" ? this.grassTrial.sample.length : this.population.get(p.key)! + (p.trunk?this.going.length:0);
    // Whole meshes only need room for their detail slots and overlap.
    // A district can have thousands of trees sharing one card.
    if(made && !far)needed=Math.min(needed,p.trunk?treeCount+fadeLimit+passLimit:Math.floor(groundBudget/this.weight(p,detail)));
    // Allocate for the population of this design, not the world ceiling.
    // Grow geometrically so a painted stroke rarely reallocates a batch.
    if(mesh && (mesh.instanceMatrix.count<needed || (distant && !far && !isGrown(p.kind) && mesh.userData.miniature!==this.miniature) || (far && mesh.material!==far.material))){
      this.group.remove(mesh);
      mesh.dispose();
      mesh.geometry.dispose();
      mesh=undefined;
    }
    if (!mesh) {
      const grass = isLow(p.kind);
      const grown=isGrown(p.kind);
      const material = blades ? this.grass.material(this.material) :
        far ? far.material : made ? made.material : grown ? this.frondMaterial() : p.kind==="pine" && detail>0 ? this.pineMaterial() : style && style > 1 ? this.oakMaterial(style === 3 && detail > 0) : this.material;
      // Only one near batch owns this design. Keep worker arrays in place
      // across buffer growth instead of cloning the mesh at each resize.
      const solid=blades ? grassBlades(p.form,detail,this.grass.xr) :
        made && !far ? mid || made.solid : custom ? (grass ? undefined : canopy("oak",p.form,true).scale(10/6,10/6,10/6)) : !grown && (distant || far) ? canopy(p.kind==="oak"?"oak":"pine",p.form,this.miniature) : template(p.kind,p.form,detail);
      const geometry=far ? cardGeometry(far.card,solid) : solid!;
      if(far && grass)geometry.getAttribute("forgeFlex").setY(0,-1).setY(1,-1).setY(2,-1).setY(3,-1);
      const capacity=Math.max(8,2**Math.ceil(Math.log2(needed)));
      const batch = mesh = new ViewInstances(geometry, material, capacity, distant || !!far);
      // A whole tree's leaves cover what is behind them. At most a few dozen trees are whole at a time.
      batch.nearFirst = p.trunk>0 && detail===2 && !far;
      mesh.geometry.setAttribute("forgeFade",new T.InstancedBufferAttribute(new Float32Array(3*mesh.instanceMatrix.count),3));
      mesh.castShadow = !grass;
      if(far && !grass){
        // The sun still sees the solid shape. A card turned to the visitor would throw a shadow that turns with them.
        const solidCount=geometry.index!.count-6;
        mesh.onBeforeShadow=()=>geometry.setDrawRange(6,solidCount);
        mesh.onAfterShadow=()=>geometry.setDrawRange(0,6);
      }
      // Older designs can also be waiting on their own picture worker.
      // Retain their inexpensive shadow and instance bounds, but keep
      // that shadow hull out of every colour pass, including wireframe.
      if(!far && detail===0 && p.trunk>0){
        geometry.setDrawRange(0,0);
        mesh.onBeforeShadow=()=>geometry.setDrawRange(0,geometry.index!.count);
        mesh.onAfterShadow=()=>geometry.setDrawRange(0,0);
      }
      mesh.receiveShadow = true;
      mesh.name = "forge-" + p.kind;
      mesh.userData.treeLoading = !!preview;
      mesh.userData.formKey = p.key;
      mesh.userData.low = grass;
      mesh.userData.miniature = distant && this.miniature;
      mesh.userData.detail = detail;
      mesh.count = 0;
      this.group.add(mesh);
      this.batches.set(key, mesh);
    }
    mesh.geometry.getAttribute("forgeFade").setXYZ(mesh.count,fade,p.open,p.wood);
    mesh.setMatrixAt(mesh.count, p.matrix);
    mesh.setColorAt(mesh.count++, blades ? this.grass.parameters(p,p.grassTone) : p.tint);
  }
  private flush(partial:boolean) {
    for (const [key, mesh] of this.batches) {
      if (partial && !this.changedKeys.has(mesh.userData.formKey)) continue;
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) {
        if ((!this.activeKeys.has(mesh.userData.formKey) && (key.includes("{") || isSlot(mesh.userData.formKey))) ||
            (this.generated.ready.has(mesh.userData.formKey) && !key.endsWith("@picture") && !key.endsWith("@shape") && !key.endsWith("@middle")) || (key.includes("@canopy") && !this.dense)) {
          this.batches.delete(key);
          this.group.remove(mesh);
          mesh.dispose();
          mesh.geometry.dispose();
        }
        continue;
      }
      for (const attr of [mesh.instanceMatrix, mesh.instanceColor!,mesh.geometry.getAttribute("forgeFade") as T.InstancedBufferAttribute]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, mesh.count * attr.itemSize);
        attr.needsUpdate = true;
      }
      mesh.computeBoundingSphere();
    }
  }
}
