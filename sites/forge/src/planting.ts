import {streamBudget} from "./stream-budget.js";
import {quality} from "./quality-trials.js";
import { renderDefaults } from "./render-defaults.js";
import { OpaqueCrowns } from "./opaque-crowns.js";
import { canOrderFoliage, plantOrder } from "./plant-order.js";
import { flora, isGrown, isLow, tallness } from "./flora.js";
import { glow, grow, recipes, type RecipeName } from "./plant-recipe.js";
import { clumps, growClump, type ClumpName } from "./clump-recipe.js";
import { growLow, lowRecipes, type LowName } from "./low-recipe.js";
import { Grass, grassBlades, grassDetail, grassRange } from "./grass.js";
import { bladeLighting, leafLighting } from "./leaf-light.js";
import { viewCentre } from "./editor-eye.js";
import { perPlant, ViewInstances } from "./visibility.js";
import type { Detail } from "./detail.js";
import { reach, seenFrom, Allowance, blendFragment, blendFragmentPars, blendUniforms, blendVertexPars, border, Edge, edges, loneShadow, rankOf, share, type Border } from "./level-blend.js";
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
import {leavesShadow,plantDepth,plantSway} from "./flashlight-casters.js";
import {fitOutline} from "./outline.js";
import {TreeBatches} from "./tree-batches.js";
import {lookOf,pickOf,type Look,type OldPlant} from "./old-plants.js";
import {plantStart} from "./tree-start.js";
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
export const treeNear = reach[Edge.Tree], treeCount = 40, treeBudget = [50000,40000,32000][quality.plantBudget];
/** How far one with a middle shape keeps that. Then the same two for a maker's own ground plants, in their own sizes, and for the low plants of ours. */
const treeMiddle=reach[Edge.TreeFar],coverNear=reach[Edge.Cover],coverMiddle=reach[Edge.CoverFar];
const groundBudget=[18000,14000,11000][quality.plantBudget];
/** Of the triangles for whole plants, the part that their middle shapes always leave them. */
const wholePart=.7;
/** How far, in its own sizes, a tree of a dense wood keeps its full shape while its picture is on its way. */
const holdNear=60;
/** How many trees a stroke lets come and go softly at a time. More change at once: a stroke turns a few, clearing a wood isn't a stroke's. */
export const passLimit=12;
/** How long a tree takes to come or go, in seconds: the same as one that changes its detail. */
const passes=.32;
/** The time of one that waits for the hand: it stays as it was seen until then. */
const waits=1e9;
/** An oak's broad leaves cover each other many times over, and its picture is good from here on. So it is whole only this near. */
export const oakNear = 13.3;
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
const nearer=(a:Instance,b:Instance)=>a.turn-b.turn;
interface Instance {
  kind: Plant["kind"];
  key: string;
  form?: Growth;
  matrix: T.Matrix4;
  tint: T.Color;
  size: number;
  grassTone: number;
  /** The level that is drawn, and the coarser one it blends into: `share` in level-blend.ts says how much of each. */
  detail: Detail;
  lower?: Detail;
  edge: Edge;
  /** Its size for the choice of its level, its height, and how far and how important it is now. */
  span: number; tall: number;
  range: number; rank: number;
  /** What it is drawn as (`steps`), and the triangles of its whole shape and of the one that follows. */
  steps: 0|1|2|3; whole: number; middle: number;
  trunk: number;
  /** What is planted, where a design of the library is drawn in its place (old-plants.ts), the number of its place, and how much smaller that design is made. */
  saved: {kind:Plant["kind"];key:string;form?:Growth}; pick: number; by: number;
  plant?: OldPlant;
  /** How high its trunk stands in the way. */
  stem: number;
  /** How much sky is open at its foot, and how tall the wood around it stands. */
  open: number; wood: number;
  top: number;
  hidden?:boolean;
  /** What it is to be drawn as, before all of them together are held against the triangles there are. */
  next:Detail; nextLower?:Detail; nextEdge:Edge; turn:number;
  /** Its picture isn't there yet: it keeps its full shape. */
  waits:boolean;
  /** When it began to come or go with a stroke. */
  since: number;
  /** It came with a stroke, and isn't all there yet. */
  fresh?:boolean;
}
const blank=(saved:Instance["saved"]):Instance=>({
  kind:saved.kind,key:saved.key,saved,pick:0,by:1,stem:0,matrix:new T.Matrix4(),tint:new T.Color(),size:1,grassTone:1,
  trunk:0,top:0,open:1,wood:0,since:0,detail:0,edge:Edge.None,span:1,tall:0,range:0,rank:0,steps:0,whole:0,middle:0,next:0,nextEdge:Edge.None,turn:0,waits:false,
});
function* standing(trunks:Iterable<Instance>){
  for(const p of trunks){const m=p.matrix.elements;yield {x:m[12],y:m[13],z:m[14],height:p.top-m[13]};}
}
export class Planting {
  readonly batches = new Map<string, T.InstancedMesh>();
  private material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, flatShading: true });
  private ranged=quality.uploads>0 || renderDefaults.instanceRanges;
  get instanceRanges(){return this.ranged;}
  set instanceRanges(on:boolean){
    if(this.ranged===on)return;
    this.ranged=on;
    for(const mesh of this.batches.values())if(mesh instanceof ViewInstances)mesh.instanceRanges=on;
  }
  readonly crowns: OpaqueCrowns;
  get opaqueCrowns() { return this.crowns.enabled; }
  set opaqueCrowns(on:boolean) {
    if(on===this.crowns.enabled)return;
    this.crowns.enabled=on;
    for(const mesh of this.batches.values())this.crowns.select(mesh);
  }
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
  private readonly borders:Border[]=Array.from({length:edges},()=>border(1));
  /** Draws these levels of it from now on. How much of each follows the distance, in the graphics program. */
  private change(p:Instance,detail:Detail,lower?:Detail,edge=Edge.None) {
    if(p.detail===detail && p.lower===lower && p.edge===edge)return;
    p.detail=detail;
    p.lower=lower;
    p.edge=edge;
    this.changedKeys.add(p.key);
  }
  /** What it is to be drawn as. `hold` may still say otherwise. */
  private plan(p:Instance,detail:Detail,lower?:Detail,edge=Edge.None) {
    p.next=detail;
    p.nextLower=lower;
    p.nextEdge=edge;
    return true;
  }
  /**
   * The levels on both sides of a border. Both are kept ready a little before and after the stretch in which they blend, for the way the
   * head goes until the next look (`metres`), and longer than that once they are there: nobody sees it, and nothing is written twice.
   * Beyond the border it answers false and leaves the choice to the next one.
   */
  private stand(p:Instance,edge:Edge,finer:Detail,coarser:Detail,metres=.05) {
    const b=this.borders[edge],kept=p.edge===edge?1.6:1,slack=kept*(.015*p.range+metres/p.span),wide=kept*(.015*Math.abs(p.rank)+metres/p.span);
    if(share(b,p.range-slack,p.rank-wide)<=0)return false;
    return share(b,p.range+slack,p.rank+wide)>=1?this.plan(p,finer):this.plan(p,finer,coarser,edge);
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
  private modern = !!plantStart;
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
    for (const p of this.instances) if (this.dress(p)) { changed = true; p.detail = 0; p.lower = undefined; p.edge = Edge.None; p.hidden = false; }
    this.meadow();
    if (!changed) return;
    this.late.clear();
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
    if(this.shading){
      if(!streamBudget.active)this.shade(1.5);
      else if(streamBudget.admit("plants",0,this)){
        const at=performance.now();
        this.shade(streamBudget.remainingMs);
        streamBudget.charge("plants",0,at);
      }
    }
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
    if (this.generated.lost.size && this.modern && this.instances.some((p) => this.generated.lost.has(p.key))) this.redress();
    const arrived=this.generated.arrived.size>0 || this.cards.arrived.size>0;
    // Reassign the expensive tiers after turning in place. Use a shared
    // head direction for stereo, with ample peripheral overlap.
    if(camera && (this.closer>1 || this.trunks.length>24 || this.generated.active)){
      viewCentre(camera,undefined,this.forward);
      this.forward.transformDirection(this.inverse.copy(this.group.matrixWorld).invert());
    }else this.forward.set(0,0,0);
    if(camera)viewCentre(camera,seenFrom);
    const zoom=this.closer!==this.lookedCloser;
    this.lookedCloser=this.closer;
    const all=zoom || this.closer>1 && this.forward.distanceToSquared(this.facing)>.0004 || arrived || !this.viewed || this.head.distanceToSquared(this.last)>=.04;
    // Whoever is near gives way or comes at every few steps of the head, all others only when it has gone a little.
    const some=all || this.gliding || this.head.distanceToSquared(this.looked)>=.0004 || this.forward.distanceToSquared(this.facing)>.0004;
    const over=this.late.size>0 && this.settled();
    if(!some && !over)return;
    // A step onto the table or to another place shows everything as it is there at once.
    const steady=!overview && dt>0 && this.viewed && this.head.distanceToSquared(this.looked)<1;
    // The first look is as good as any other. Before it nobody knows where the visitor is.
    this.viewed=true;
    if(steady)for(const key of this.cards.arrived)this.late.set(key,this.fadeClock.value);
    const changed=this.selectDetail(all || over,steady?1-Math.exp(-dt/.12):1);
    for(const key of this.ended)this.changedKeys.add(key);
    this.ended.clear();
    for(const key of this.cards.arrived)this.changedKeys.add(key);
    this.cards.arrived.clear();
    for(const key of this.generated.arrived)this.changedKeys.add(key);
    this.generated.arrived.clear();
    if(changed || this.changedKeys.size)this.draw(true);
  }
  /** Designs whose picture came while someone looked, and when. It takes the place of the full shape by the clock, and only then follows the distance. */
  private readonly late=new Map<string,number>();
  private readonly ended=new Set<string>();
  private settled(){
    for(const [key,at] of this.late)if(this.fadeClock.value-at>=passes){this.late.delete(key);this.ended.add(key);}
    return this.ended.size>0;
  }
  private readonly looked = new T.Vector3(Infinity, 0, 0);
  private measure(p:Instance){
    const m=p.matrix.elements,dx=m[12]-this.head.x,low=m[13]-this.head.y,dz=m[14]-this.head.z,f=this.forward;
    // To its stem, not to its middle: whoever stands beside a tall tree is near it.
    const dy=Math.max(low,0)+Math.min(low+p.tall,0);
    p.range=Math.sqrt(dx*dx+dy*dy+dz*dz)/p.span;
    p.rank=rankOf(p.range,(dx*f.x+dy*f.y+dz*f.z)/p.span);
  }
  /**
   * Takes it into the list of the near ones, if it has more than a picture and is near enough. It is drawn whole and as its picture (1),
   * whole for longer (2), or with a middle shape between (3).
   */
  private near(p:Instance,custom:boolean,list:Instance[],near:number,far:number,outer:Edge){
    p.steps=0;p.waits=false;
    let held=false;
    if(!this.simple){
      // The rest of a dense wood isn't asked one by one.
      if(!custom && (!this.dense || p.range<=holdNear)){
        p.steps=1;
        // Until its picture is there, a tree keeps its full shape, nearest first. While the picture comes, both are there.
        p.waits=!this.cards.has(p.key);
        held=p.waits || p.detail===2 && this.late.has(p.key);
      }else if(custom){
        const design=this.generated.ready.get(p.key);
        if(design)p.steps=!this.extended?1:design.middle?3:design.solid.index!.count/3<=(p.trunk?1750:480)?2:1;
      }
    }
    // As far as one may come until the next look at all of them, and no farther than the triangles can last.
    if(!p.steps || !held && p.range>Math.min((p.steps>1?far:near)*1.1+.5/p.span,this.within[outer])){this.change(p,0);return;}
    p.whole=this.weight(p);
    p.middle=p.steps===3?this.weight(p,1):p.whole;
    list.push(p);
  }
  private readonly within=new Float64Array(edges).fill(Infinity);
  private readonly whole=new Allowance(1.3*treeNear);
  private readonly middle=new Allowance(1.3*treeMiddle);
  /**
   * Shares the triangles among the near ones and moves the borders so that they last. Both levels of a blend are counted. So where many
   * stand close together, the borders come nearer and every blend gets shorter by as much, and none is cut off.
   */
  private divide(list:Instance[],room:number,count:number,near:number,far:number,inner:Edge,outer:Edge,ranks:T.Vector4){
    if(!list.length){this.ends[inner]=this.ends[outer]=0;this.within[outer]=Infinity;return;}
    const {whole,middle}=this,first=near/treeNear,second=far/treeMiddle;
    let layered=false;
    if(this.extended)for(const [key,{middle,solid}] of this.generated.ready)
      layered||=key.startsWith("tree")===(inner===Edge.Tree) && (!!middle || solid.index!.count<=5250);
    const part=layered?wholePart*room:room,least=room/count;
    whole.clear();middle.clear();
    for(const p of list){
      this.measure(p);
      // One that stays whole for longer takes its triangles from the middle shapes' share.
      if(p.steps!==2)whole.add(p.rank/first,Math.max(p.whole,least)*this.comes(p,near));
    }
    // At the stem a cluster can fill the first rank all at once. Keep those trees
    // eligible and let hold choose which fit, instead of turning all of them into cards.
    const closest=inner===Edge.Tree?1:0;
    const last=Math.max(closest,whole.spend(part)*first);
    for(const p of list){
      if(p.steps<2)continue;
      const need=p.steps===2?1:Math.min(1,Math.max(0,(Math.max(p.range/near,p.rank/last)-.5)/.28));
      if(need)middle.add(p.rank/second,Math.max(p.middle,least)*need*this.comes(p,far));
    }
    const end=this.glide(outer,Math.max(closest,middle.spend(room-whole.used)*second)),to=this.glide(inner,layered?Math.min(last,.9*end):last);
    const a=border(near,to,this.borders[inner]),b=border(far,end,this.borders[outer]);
    // Three levels never meet: the outer blend begins where the inner one is over.
    b.z=Math.min(.95*end,Math.max(b.z,to));
    ranks.set(a.z,a.w,b.z,b.w);
    for(const p of list){
      // Where the outer blend has begun, the inner one is over, however long its levels would be kept ready.
      const inside=p.steps===3 && share(b,p.range,p.rank)>=1 && this.stand(p,inner,2,1);
      if(!inside && !(p.steps===1 ? this.stand(p,inner,2,0) : this.stand(p,outer,p.steps===3?1:2,0)))this.plan(p,0);
      // Dense cover has faded out by 22 m. What is drawn of it farther off nobody sees.
      if(this.coverFade.value && !p.trunk && p.range*p.span>22.1)this.plan(p,0);
      if(p.waits)this.plan(p,2);
      else if(p.detail===2 && !p.next && this.late.has(p.key))this.plan(p,2,0,inner);
    }
    this.hold(list,room,part,least,near);
    for(const p of list)this.change(p,p.next,p.nextLower,p.nextEdge);
    // Those farther off than this can't share in the triangles, however one turns. If they last longer all at once, everyone is asked again.
    const most=Math.max(to,end);
    if(most*1.6+.5>this.within[outer]){this.within[outer]=Infinity;this.last.x=Infinity;}
    else this.within[outer]=most*2+2;
  }
  /** What stands a little beyond a border counts already, more the nearer it comes. */
  private comes(p:Instance,to:number){
    return Math.min(1,Math.max(0,Math.min(1+(1-p.range/to)/.1,
      // Dense cover is gone by 22 m, and not even looked at beyond.
      p.trunk || !this.coverFade.value ? 1 : 23-p.range*p.span)));
  }
  /** The triangles of a level it is to be drawn in. A picture has none to speak of. */
  private takes(p:Instance,level:Detail|undefined,least:number){return level ? Math.max(level===2?p.whole:p.middle,least) : 0;}
  /**
   * What is really drawn, both levels of every blend and the trees that a stroke took away, never takes more triangles than there are. The borders
   * see to that nearly always. Where many stand in one place, or come into view all at once, this does: first what is only kept
   * ready goes, then the farthest give up their blend, and then their finer level. Of two alike, the one that has it keeps it.
   */
  private hold(list:Instance[],room:number,part:number,least:number,near:number){
    let all=0;
    // A cheap middle shape still occupies a detail slot, even as a stroke removes it.
    if(list===this.closeTrees)for(const p of this.going){
      if(p.detail)room-=Math.max(least,this.weight(p,p.detail));
      if(p.lower)room-=Math.max(least,this.weight(p,p.lower));
    }
    for(const p of list)all+=this.takes(p,p.next,least)+this.takes(p,p.nextLower,least);
    if(all<=room)return;
    this.held++;
    all=0;
    for(const p of list){
      if(p.nextLower!==undefined && !this.late.has(p.key)){
        const left=share(this.borders[p.nextEdge],p.range,p.rank);
        if(left>=1)this.plan(p,p.next);
        else if(left<=0)this.plan(p,p.nextLower);
      }
      all+=this.takes(p,p.next,least)+this.takes(p,p.nextLower,least);
      p.turn=p.rank*(1-.04*p.detail)+(p.waits && p.range>near ? 1e6 : 0);
    }
    if(all<=room)return;
    list.sort(nearer);
    for(const p of list){
      if(p.next===2){
        const alone=this.takes(p,2,least),both=alone+this.takes(p,p.nextLower,least);
        if(both<=room && (p.steps===2 || alone<=part)){room-=both;if(p.steps!==2)part-=alone;continue;}
        this.plan(p,p.steps===3?1:0);
      }
      const takes=this.takes(p,p.next,least);
      if(takes<=room)room-=takes;
      else this.plan(p,0);
    }
  }
  /** How often that was needed. */
  held=0;
  /** Where the triangles last to now. It comes nearer at once when one more tree comes into view, goes out again within a few frames when one leaves it, and comes to rest there. */
  private readonly ends=new Float64Array(edges);
  private follow=1;
  private gliding=false;
  get changing() {
    return this.gliding || !!this.late.size || this.generated.taking || this.cards.taking ||
      !!this.generated.arrived.size || !!this.cards.arrived.size || this.grass.pending;
  }
  private glide(edge:Edge,to:number){
    const at=this.ends[edge],next=at+(to-at)*this.follow;
    // Fewer triangles for each hold at once, more come softly.
    if(to<=at || !at || to-next<.002*to)return this.ends[edge]=to;
    this.gliding=true;
    return this.ends[edge]=next;
  }
  /** Chooses the levels anew for all, or only for the near ones that share the triangles. */
  private selectDetail(all=true,follow=1) {
    this.changedKeys.clear();
    this.follow=follow;
    if(follow===1)this.within.fill(Infinity);
    this.gliding=false;
    this.looked.copy(this.head);
    this.facing.copy(this.forward);
    if(all){
      this.last.copy(this.head);
      this.scan();
    }
    this.divide(this.closeTrees,treeBudget,treeCount,treeNear,treeMiddle,Edge.Tree,Edge.TreeFar,this.treeRanks);
    this.divide(this.closeCover,groundBudget,groundBudget,coverNear,coverMiddle,Edge.Cover,Edge.CoverFar,this.coverRanks);
    return this.changedKeys.size>0;
  }
  private scan(){
    // A distant tree cannot win a detail slot. Keep it in the canopy
    // and collision grid, without looking at the full forest after a turn.
    this.closeTrees.length=0;
    this.closeCover.length=0;
    const waiting=this.generated.beginView();
    // Switch the canopy as a whole when even the nearest tree is tiny.
    // Hysteresis prevents rebuilding while hovering over the boundary.
    let miniature=this.dense;
    const radius=this.miniature?140:180;
    for (const p of this.trunks) {
      const previous=p.span;
      const tall=tallness(p.kind),custom=isSlot(p.kind);
      // There are whole woods of the designs that stand in for the oldest kinds: both their borders are as near as an oak's.
      p.span=tall*p.size*(p.kind==="oak"||p.plant?oakNear/treeNear:1);
      p.tall=custom?5*tall*p.matrix.elements[5]*(p.form?.height??100)/100:5*tall*p.size;
      const m=p.matrix.elements, span=p.span;
      if(this.closer>1){
        const x=m[12]-this.head.x,y=m[13]+p.tall/2-this.head.y,z=m[14]-this.head.z;
        const along=x*this.forward.x+y*this.forward.y+z*this.forward.z;
        if(along>.93*Math.hypot(x,y,z))p.span*=this.closer;
      }
      if(previous!==p.span && p.edge)this.changedKeys.add(p.key);
      this.measure(p);
      if(p.range*span<radius*tall*p.size)miniature=false;
      if(waiting && custom)this.generated.consider(p.key,p.rank);
      this.near(p,custom,this.closeTrees,treeNear,treeMiddle,Edge.TreeFar);
    }
    if(miniature!==this.miniature){
      this.miniature=miniature;
      for(const p of this.trunks)this.changedKeys.add(p.key);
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
        if (!hidden) this.change(p, grassDetail(d2,p.detail,grass));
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
      p.span=reach*p.size;
      p.tall=.36*p.size;
      if(isSlot(p.kind)){
        this.measure(p);
        if(waiting)this.generated.consider(p.key,p.rank);
        this.near(p,true,this.closeCover,coverNear,coverMiddle,Edge.CoverFar);
      }else if(!this.viewed && !this.coverFade.value)this.change(p,2);
      else{
        p.range=p.rank=Math.sqrt(squared)/p.span;
        if(!this.stand(p,Edge.Low,2,1,.25) && !this.stand(p,Edge.LowFar,1,0,.25))this.plan(p,0);
        this.change(p,p.next,p.nextLower,p.nextEdge);
      }
    }
    if(waiting)this.generated.dispatch();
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
    const moved=new Set<string>();
    if(this.raise(heights,moved)&&widthM)this.shading=this.darken(widthM);
    if(!moved.size)return;
    if (this.grass.on) for (const key of this.grassKeys) {
      if (moved.has(key)) { this.refreshGrass(); break; }
    }
    // Who stands still is nearer to them now or farther away, and a worker may have completed a design during the stroke.
    this.redraw(moved);
  }
  /** Puts them on their new ground, and says whether a tree was among them. */
  private raise(heights:ReadonlyMap<number,number>,keys:Set<string>,instances=this.instances){
    let tree=false;
    for(const p of this.going.length?[...instances,...this.going]:instances){
      const m=p.matrix.elements;
      const key=Math.round(m[12]*1000)*1048576+Math.round(m[14]*1000), y=heights.get(key);
      if(y===undefined)continue;
      m[13]=y/1000+(this.offsets?.get(key)??0);
      p.top=m[13]+p.stem;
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
    const work=this.swapSteps(old,now,gone,came,heights,ground,paint,clear,maxHeightM,widthM);
    let step=work.next();
    while(!step.done)step=work.next();
    return step.value;
  }
  /** Prepare private indices while the old list is still drawn. Publish them together. */
  *swapSteps(old:readonly Plant[],now:readonly Plant[],gone:ReadonlySet<Plant>,came:ReadonlySet<Plant>,heights:ReadonlyMap<number,number>,ground:Ground,paint:Paint,
    clear:(x:number,y:number,z:number,head:number)=>boolean,maxHeightM:number,widthM:number,beforeInstall?:()=>void):Generator<void,boolean>{
    if(this.instances.length!==old.length||now.length!==old.length-gone.size+came.size)return false;
    const {rows,designs}=prepareRoots(now.filter(p=>came.has(p)),ground,clear,paint,maxHeightM);
    if(rows.length!==came.size*rootStride)return false;
    yield;
    const next:Instance[]=[],keys=new Set<string>(),out:Instance[]=[],here={open:1,height:0};
    let i=0,row=0;
    // Those that stay keep their order, so the next one that isn't gone is the next one that stays.
    const leave=()=>{for(;i<old.length&&gone.has(old[i]);i++)out.push(this.instances[i]);};
    for(const p of now){
      if(next.length%512===0)yield;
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
    for(const p of out)keys.add(p.key);
    const trunkCells:typeof this.trunkCells=new Map(),coverCells:typeof this.coverCells=new Map();
    if(dense)yield* this.indexTrunks(trunks,trunkCells);
    if(cover)yield* this.indexCover(next,coverCells);
    const kinds=new Map<string,Drawn>();
    // Only y moves during a preview. Collect the rows that will need to move
    // now, so the live swap need not scan every blade and trunk again.
    const moving:Instance[]=[],arrivals:Instance[]=[];
    let scanned=0;
    for(const p of next){
      const {key,kind,form,plant,matrix}=p;
      const m=matrix.elements;
      if(heights.has(Math.round(m[12]*1000)*1048576+Math.round(m[14]*1000)))moving.push(p);
      if(p.fresh===undefined && p.trunk)arrivals.push(p);
      if(++scanned%1024===0)yield;
      const d=kinds.get(key);
      if(d)d.count++;else kinds.set(key,{key,kind,form,plant,count:1});
    }
    const pool=next.slice();
    yield;
    beforeInstall?.();
    this.restore();
    this.instances=next;this.pool=pool;this.trunks=trunks;
    this.trunkCells=trunkCells;this.coverCells=coverCells;
    this.count([...kinds.values()]);
    this.part(out,arrivals,keys,heights);
    this.raise(heights,keys,moving);
    if(widthM&&(trunks.length||out.some(p=>p.trunk)))this.shading=this.darken(widthM);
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
        p.detail=g.detail;p.lower=g.lower;p.edge=g.edge;p.since=back(g);p.fresh=now-p.since<passes;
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
    // Nobody went anywhere. So borders that move out do it softly, from the next picture on.
    this.selectDetail(true,0);
    for(const key of keys)this.changedKeys.add(key);
    for(const key of this.generated.arrived)this.changedKeys.add(key);
    this.generated.arrived.clear();
    this.draw(true);
  }
  private count(designs:readonly Drawn[]){
    this.population.clear();
    this.rooms.clear();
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
  /** The ranks of the inner and the outer border, as the graphics program reads them. */
  private readonly treeRanks=new T.Vector4(1,2,1,2);
  private readonly coverRanks=new T.Vector4(1,2,1,2);
  private readonly eyes=[{value:this.head},{value:this.forward},{value:this.treeRanks},{value:this.coverRanks}] as const;
  constructor(private group: T.Group,private readonly wind:Wind, initialEye?:T.Vector3, private readonly shadeInWoods=new WoodShade()) {
    if(initialEye) {this.head.copy(initialEye); this.viewed=true;}
    border(coverNear,Infinity,this.borders[Edge.Low]);
    border(coverMiddle,Infinity,this.borders[Edge.LowFar]);
    const prepare = (shader:T.WebGLProgramParametersWithUniforms, blades=false, solid=false) => {
      blendUniforms(shader.uniforms,...this.eyes);
      shader.uniforms.forgeCoverFade=this.coverFade;
      shader.uniforms.forgeFadeClock=this.fadeClock;
      shader.uniforms.forgeWind=wind.vector;
      shader.uniforms.woodPower=this.shadeInWoods.uniforms.woodPower;
      shader.uniforms.forgeWindClock=wind.clock;
      shader.vertexShader=windGLSL+blendVertexPars+"uniform float forgeCoverFade; attribute vec2 forgeFlex; attribute vec3 forgeFade; uniform float forgeFadeClock; varying float vForgeOpen;\n"+woodVertex+shader.vertexShader.replace(
        "#include <begin_vertex>",`#include <begin_vertex>
        if(instanceMatrix[3].y < -999.){gl_Position=vec4(2.,2.,2.,1.);return;}
        // One that comes or goes with a stroke, by the clock.
        float left=forgeFade.x==0.?0.:clamp(1.-(forgeFadeClock-abs(forgeFade.x))/.32,0.,1.);
        // Or one whose picture has come: the same clock, for that alone.
        bool late=fract(abs(forgeLevel.x))>.1;
        vec2 part=late?vec2(0.,1.):forgeFade.x<0.?vec2(0.,left):vec2(left,1.);
        // How open the sky is here: less at the foot of a plant in a wood, all of it at the top of the crowns.
        vForgeOpen=forgeOpen(forgeFade.y,forgeFade.z,transformed.y*length(instanceMatrix[1].xyz));
        if(forgeCoverFade>0. && forgeFlex.y<0.)
          part.x=max(part.x,smoothstep(16.,22.,distance(instanceMatrix[3].xyz,forgeEye)));
        if(!forgePart(part,instanceMatrix[3].xyz,late?left:0.)){gl_Position=vec4(2.,2.,2.,1.);return;}${plantSway}        vForgeDot=forgeDot((instanceMatrix*vec4(transformed,1.)).xyz,instanceMatrix[3].xyz);
        `);
      // Complementary coverage, opaque depth writes and no sorted alpha pass.
      shader.fragmentShader=woodPars+shader.fragmentShader.replace("#include <lights_fragment_begin>",blades?bladeLighting:leafLighting);
      if (blades || solid) return;
      shader.fragmentShader=blendFragmentPars+shader.fragmentShader.replace("#include <clipping_planes_fragment>","#include <clipping_planes_fragment>\n"+blendFragment);
    };
    this.material.onBeforeCompile=shader=>prepare(shader);
    this.crowns = new OpaqueCrowns(this.material,shader=>prepare(shader,false,true));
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
    instance.fresh=undefined;
    instance.hidden=false;
    instance.trunk=rows[i+9];
    instance.top=rows[i+10];
    // To the last digit what prepareRoots reckons: a stroke's plants are compared with a whole planting.
    instance.stem=2.35*tallness(instance.saved.kind)*rows[i+4]*(instance.saved.form?.height??100)/100;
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
      const key=previous?.key,detail=previous?.detail??0,lower=previous?.lower,edge=previous?.edge??Edge.None;
      this.place(instance,rows,i,designs,paint);
      const same=key===instance.key;
      instance.detail=same?detail:0;
      instance.lower=same?lower:undefined;
      instance.edge=same?edge:Edge.None;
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
    for(const n of this.rooms.values())n.fill(0);
    for(const p of this.closeTrees)this.countNear(p);
    for(const p of this.closeCover)this.countNear(p);
    if(this.coverFade.value){
      if(this.dense)this.drawRows(this.trunks,partial);
      this.drawRows(this.activeCover,partial);
    }else this.drawRows(this.instances,partial);
    if(this.grassTrial?.sample && !this.grassTrial.bare)this.drawRows(this.grassTrial.sample,partial);
    for(const p of this.going)if(!partial || this.changedKeys.has(p.key))this.both(p,-p.since);
    this.flush(partial);
  }
  private drawRows(rows:Instance[],partial:boolean){
    for(const p of rows){
      if (p.hidden || partial && !this.changedKeys.has(p.key)) continue;
      this.both(p,p.fresh?p.since:0);
    }
  }
  /** How many of each design are drawn whole and as their middle shape: far fewer than stand, where a wood has thousands. */
  private readonly rooms=new Map<string,[number,number,number]>();
  private countNear(p:Instance){
    if(!p.detail)return;
    let n=this.rooms.get(p.key);
    if(!n)this.rooms.set(p.key,n=[0,0,0]);
    n[p.detail]++;
    if(p.lower)n[p.lower]++;
  }
  private both(p:Instance,fade:number){
    // While the coarser one is only on its way (a picture that is still being taken), the finer one stays whole.
    const taken=p.trunk>0 && !isSlot(p.kind), pair=p.lower!==undefined && (p.lower>0 || !taken || !!this.cards.get(p));
    // Its picture has just come, and takes the place of the full shape by the clock.
    const late=!fade && this.late.size && taken && this.cards.has(p.key) ? this.late.get(p.key) : undefined;
    if(late!==undefined){
      if(pair){this.submit(p,p.detail,late,p.edge+.25);this.submit(p,0,late,-p.edge-.25);}
      else this.submit(p,p.detail,p.detail?0:late,p.detail?0:.25);
      return;
    }
    this.submit(p,p.detail,fade,pair?p.edge:0);
    if(pair)this.submit(p,p.lower!,fade,-p.edge);
  }
  private submit(p:Instance,detail:Detail,fade:number,edge=0){
    if(p.kind==="grass" && this.grassTrial?.bare)return;
    const blades = p.kind === "grass" && this.grass.on;
    const style = p.form?.style;
    const distant=this.dense && detail===0 && p.trunk>0 && !p.form?.fixed;
    // The outermost tier is a picture of the same design.
    const custom=isSlot(p.kind), made=custom?this.generated.ready.get(p.key):undefined;
    // Never substitute a generic plant, including after a worker error.
    const preview=custom && !made ? this.generated.previews.get(p.key) : undefined;
    if(custom && !made && (!preview || fade<0))return;
    if(preview){detail=0;fade=0;edge=0;}
    const far=custom?(detail===0?made?.far??preview:undefined):detail===0 && p.trunk>0 ? this.cards.get(p) : undefined;
    const mid=detail===1 && made?.middle;
    const key = made ? (far?made.pictureKey:mid?made.midKey:made.shapeKey) : far ? p.key+"@card" : distant ? p.key+"@canopy@0" : style || detail !== 2 ? p.key + "@" + detail : p.key;
    let mesh = this.batches.get(key);
    let needed=this.grassTrial?.sample && p.kind==="grass" ? this.grassTrial.sample.length : this.population.get(p.key)! + (p.trunk?this.going.length:0);
    // Whole meshes only need room for their detail slots and overlap.
    // A district can have thousands of trees sharing one card.
    if(made && !far)needed=Math.min(needed,(this.rooms.get(p.key)?.[detail]??0)+(p.trunk?this.going.length:0));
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
      // The simpler shapes of a low plant are as tall and as wide as its full one. A tree's are pictures of the full one.
      if(grass && !custom && !blades && detail<2){
        const full=template(p.kind,p.form,2);
        fitOutline(solid!.getAttribute("position").array,full.getAttribute("position").array);
        full.dispose();
      }
      const geometry=far ? cardGeometry(far.card,solid) : solid!;
      if(far && grass)geometry.getAttribute("forgeFlex").setY(0,-1).setY(1,-1).setY(2,-1).setY(3,-1);
      const capacity=Math.max(8,2**Math.ceil(Math.log2(needed)));
      const batch = mesh = new ViewInstances(geometry, material, capacity, distant || !!far);
      if(made && !far && p.trunk>0)batch.boundTree(this.wind.vector.value);
      // A whole tree's leaves cover what is behind them. At most a few dozen trees are whole at a time.
      batch.instanceRanges=this.ranged;
      batch.nearFirst = p.trunk>0 && detail===2 && !far;
      mesh.geometry.setAttribute("forgeFade",new T.InstancedBufferAttribute(new Float32Array(3*mesh.instanceMatrix.count),3));
      mesh.geometry.setAttribute("forgeLevel",new T.InstancedBufferAttribute(new Float32Array(3*mesh.instanceMatrix.count),3));
      mesh.castShadow = !grass;
      // In a flashlight's light its real shape throws one: leaves, twigs and ferns too, and a far tree's picture. Grass alone doesn't.
      const inLamp = p.kind==="grass" || p.kind==="longgrass" || (!far && detail===0 && p.trunk>0) ? null : plantDepth(material,this.wind,far?.material.stance);
      leavesShadow(mesh,inLamp);
      if(detail<2 && p.trunk>0)mesh.customDepthMaterial=loneShadow(material);
      if(far && !grass){
        // The sun still sees the solid shape. A card turned to the visitor would throw a shadow that turns with them.
        const solidCount=geometry.index!.count-6;
        mesh.onBeforeShadow=(...a:unknown[])=>{if(a[5]!==inLamp)geometry.setDrawRange(6,solidCount);};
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
    mesh.geometry.getAttribute("forgeLevel").setXYZ(mesh.count,edge,p.span,p.tall);
    mesh.setMatrixAt(mesh.count, p.matrix);
    mesh.setColorAt(mesh.count++, blades ? this.grass.parameters(p,p.grassTone) : p.tint);
  }
  private send(attr:T.InstancedBufferAttribute,count:number){
    attr.clearUpdateRanges();
    attr.addUpdateRange(0,count*attr.itemSize);
    attr.needsUpdate=true;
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
      if(this.opaqueCrowns)this.crowns.select(mesh);
      if(plantOrder && mesh instanceof ViewInstances && mesh.userData.detail!==2)mesh.nearFirst=canOrderFoliage(mesh);
      this.send(mesh.instanceMatrix,mesh.count);
      this.send(mesh.instanceColor!,mesh.count);
      for(const name of perPlant)this.send(mesh.geometry.getAttribute(name) as T.InstancedBufferAttribute,mesh.count);
      mesh.computeBoundingSphere();
    }
  }
}
