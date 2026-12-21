// Brush and stroke input: aim, begin, move, cancel and finishDrag turn a pointer ray or a drag into a draft and, on
// release, into a new Studio. Moved out of blockout.ts so the areas stop all editing one file; Blockout keeps
// delegating members, the brush settings and the display objects this drives.
import * as THREE from "three";
import { closePond } from "./voxel/pond.js";
import { drawZone, type Zone } from "./zones.js";
import { entrance, type Spawn } from "./entities.js";
import { surfaces3D, highland } from "./geology.js";
import { waterHeight } from "./landscape.js";
import { pathControls } from "./path-drawing.js";
import { distance, fitTrail, isStrip, knots, knotHeights, pathDoor, MAX_SAMPLES, reshape, simplify, trace, validateSketch, worldPoint, type Point } from "./voxel/sketch.js";
import { angleFrame, connected, freeWall, shifted, toPlan, translate, type Frame } from "./voxel/frame.js";
import { resize, sockets } from "./voxel/joints.js";
import { architecture, type Part } from "./voxel/architecture.js";
import { pull } from "./handles.js";
import { approach, type Face, footprint, layout, type Mark, type Block } from "./voxel/studio.js";
import { original } from "./catalog.js";
import { plant, type PlantGrid } from "./plant-stroke.js";
import type { Blockout } from "./blockout.js";

const up = new THREE.Vector3(0, 1, 0);

export class StrokeInput {
  constructor(readonly blockout: Blockout) {}
  lastDab?: [number, number];
  private rockDrag?:{x:number,z:number};
  private draftMark?:Mark;
  private traceLand(at:THREE.Vector3){
    const m=this.draftMark!,pts=m.points;
    const x=Math.round(at.x*1000)||0,z=Math.round(at.z*1000)||0;
    const prev=pts.at(-1);
    if(Math.abs(x)>this.blockout.halfExtent||Math.abs(z)>this.blockout.halfExtent)return;
    const tall=m.facing && this.blockout.maxHeightM>24;
    const y=Math.max(tall?-128000:-8000,Math.min(tall?384000:24000,Math.round(at.y*1000)))||0;
    if(prev && Math.hypot(prev[0]-x,prev[1]-z,m.facing||m.falls?.layer?prev[2]-y:0)<Math.max(Math.min(400,m.radius*.38),m.radius>8000?m.radius*.24:0))return;
    if(pts.length>=96&&(this.blockout.roadActive||m.enclosed)){
      // Preserve both ends while making room for another stretch of road.
      const keep=(_:unknown,i:number)=>i%2===0||i===pts.length-1;
      this.samples=this.samples.filter(keep);
      this.heights=this.heights.filter(keep);
      const reduced=pts.filter(keep);
      pts.splice(0,pts.length,...reduced);
    }
    if(pts.length>=96){this.traceError="Use a shorter stroke.";return;}
    let h=0;
    if(m.facing){h=y;m.facing.push(this.blockout.facingAt!(x,y,z));}
    if(m.kind==="pond"||m.kind==="river"){
      // A ribbon sits over the visible water or stone. It never excavates.
      const level=m.falls?.layer ? Math.max(y,waterHeight(this.blockout.plan,x,z))+35 : y-65;
      h=Math.min(24000,Math.max(-8000,level));
      if(prev)h=m.kind==="pond"?prev[2]:Math.min(h,prev[2]);
    }
    pts.push([x,z,h]);
    this.samples.push([x,z]);
    this.heights.push(m.kind==="pond"||m.kind==="river"?h:Math.round(at.y*1000));
    this.drawLine(this.samples,.035,!!m.enclosed && pts.length>=3,true,this.heights);
  }
  private heights:number[]=[];
  draftZone?:Zone;
  draftSpawn?: Spawn;
  plantGrid?:PlantGrid;
  plantChanged=false;
  private workPlane?: Frame;
  private sharedEdge?: 0 | 2;
  private anchorGuide=false;
  private invalid = "";
  readonly screenUp = new THREE.Vector3(0,0,-1);
  private lastDelta = 0;
  private lastKnot?:Point;
  private moving: number[] = [];
  private startedOnSoil=false;
  private start: number[] | null = null;
  private pending: Block | null = null;
  private target = new THREE.Vector3();
  private inferred?: Face;
  private readonly at = new THREE.Vector3();
  private hover: Blockout["pick"] = null;
  get drawing() {
    return !!this.start;
  }
  get dimensions() {
    const p = this.pending;
    if (this.traceError) return this.traceError;
    if(this.draftZone)return [this.draftZone.w,this.draftZone.d,this.draftZone.h].map(n=>n/1000).join(" × ")+" m";
    if (this.draftSpawn) return "Main entrance";
    if(this.draftMark&&this.blockout.roadActive)return "Road · "+this.blockout.radius/500+" m wide";
    if(this.draftMark)return this.blockout.layer+" · "+this.blockout.radius/1000+" m radius";
    if(this.blockout.draftPlants)return this.blockout.seed+" · "+this.blockout.draftPlants.length+" planted";
    if (p?.sketch && this.blockout.sketching) {
      const count=p.sketch.points.length;
      return (isStrip(p) ? p.sketch.width ? p.sketch.width/1000+" m path" : "Curve" : "Closed plan") + " · " + count+" points";
    }
    if (this.blockout.handles.active === "move" && p && this.blockout.selectedBlock) {
      return "Move " + (p.x-this.blockout.selectedBlock.x)/1000 + " × " + (p.z-this.blockout.selectedBlock.z)/1000 + " m";
    }
    if (this.blockout.handles.active === "turn" && p) return (p.frame?.angle ?? 0)/100 + "°";
    return this.invalid || (p ? [p.w, p.d, p.h].map((n) => n / 1000).join(" × ") + " m" +
      (this.inferred ? " · Door meets floor" : "") : "");
  }
  // Intersect only the small analytic brush boxes. During a drag use the plane through its first point.
  private readonly contact=new THREE.Vector3();
  readonly faceNormal=new THREE.Vector3();
  readonly aimDir=new THREE.Vector3();
  get surfaceSlot(){return this.hover ? this.blockout.state.blocks[this.hover.index]?.finish ?? "gray" : "ground";}
  get onSoil(){return !this.hover;}
  aim(o: THREE.Vector3, d: THREE.Vector3, terrain: THREE.Vector3 | null, landing: boolean) {
    if(!landing && this.blockout.tool==="land" && this.blockout.layer==="river" && this.blockout.riverMode!=="channel"){
      if(this.blockout.rockMode && this.start && Math.abs(d.y)>.001){
        // Hold the grab height so the first movement doesn't jump through the rock.
        const t=(this.start[1]-o.y)/d.y;
        if(t>0)return this.at.copy(d).multiplyScalar(t).add(o);
      }
      const hit=this.blockout.water.crags.hit(this.blockout.ray.set(o,d));
      if(hit && (!terrain||hit.distanceToSquared(o)<terrain.distanceToSquared(o)))return hit;
    }
    if((this.blockout.tool==="plant"||this.blockout.tool==="land") && !landing)return terrain;
    this.blockout.ray.set(o, d);
    this.aimDir.copy(d);
    this.faceNormal.set(0,1,0);
    this.hover = null;
    if (this.blockout.handles.active !== undefined) return this.blockout.handles.project(this.blockout.ray, this.at);
    if (this.blockout.tool === "select" && !landing && this.blockout.handles.mesh.visible) {
      const handle = this.blockout.handles.hit(this.blockout.ray, this.at);
      if (handle) return handle;
    }
    if (this.start && this.blockout.tool !== "light" && this.blockout.tool !== "spawn" && Math.abs(d.y) > 0.0001) {
      const t = (this.start[1] - o.y) / d.y;
      if (t >= 0) {
        this.blockout.ray.at(t,this.at);
        if (this.blockout.sketching && (Math.abs(this.at.x)>this.blockout.halfExtent/1000 || Math.abs(this.at.z)>this.blockout.halfExtent/1000)) return null;
        return this.at;
      }
    }
    let best = terrain ? o.distanceToSquared(terrain) : Infinity;
    let hit = terrain;
    for (const group of this.blockout.ranges) {
      if (!this.blockout.ray.intersectsBox(group.bounds)) continue;
      const local = this.blockout.localAim.copy(this.blockout.ray).applyMatrix4(group.inverse);
      for (let i=group.start; i<group.end; i++) {
        const { box, index, floor, ceiling, detail } = this.blockout.colliders[i];
        if (detail || (this.blockout.groundCutaway && this.blockout.colliders[i].upper) || (ceiling && this.blockout.roofs.cutaway) || !local.intersectBox(box, this.blockout.tmp)) continue;
        if((this.blockout.tool==="sign"||this.blockout.tool==="effect"||this.blockout.tool==="decal") && this.contact.copy(this.blockout.tmp).applyMatrix4(group.matrix).distanceToSquared(o)<=best){
          const n=this.faceNormal.set(0,0,0);
          let edge=Infinity;
          for(const axis of ["x","y","z"] as const)for(const side of ["min","max"] as const){
            const gap=Math.abs(this.blockout.tmp[axis]-box[side][axis]);
            if(gap<edge){edge=gap;n.set(0,0,0);n[axis]=side==="min"?-1:1;}
          }
          n.transformDirection(group.matrix);
        }
        this.blockout.tmp.applyMatrix4(group.matrix);
        const dist = o.distanceToSquared(this.blockout.tmp);
        if (dist > best) continue;
        best = dist;
        this.hover = { index, light: false };
        hit = landing && !floor ? null : this.at.copy(this.blockout.tmp);
      }
    }
    const sketch=this.blockout.sketches.aim(this.blockout.ray,best,this.at,this.blockout.tool==="sign"||this.blockout.tool==="effect"||this.blockout.tool==="decal"?this.faceNormal:undefined);
    if (sketch) {
      best=o.distanceToSquared(this.at);
      this.hover={index:sketch.index,light:false};
      hit=landing && !sketch.support ? null : this.at;
    }
    if (!this.start && !landing && this.blockout.tool && this.blockout.tool!=="sign" && this.blockout.tool!=="effect" && this.blockout.tool!=="decal" && this.blockout.tool!=="select" && this.blockout.tool!=="light") {
      const guide=hit && this.blockout.alignment.find(hit.x*1000,hit.z*1000,hit.y*1000,this.blockout.model.scale.x);
      this.blockout.alignment.show(guide ?? undefined,(hit?.y ?? 0)+0.03,this.blockout.model.scale.x);
    }
    if (this.blockout.tool === "select" && !landing) {
      // The editor icons have a fixed screen size even at tabletop scale.
      const radius=Math.max(.3,Math.min(4,.012/this.blockout.model.scale.x));
      for (let i = 0; i < this.blockout.bulbs.length; i++) {
        if(!this.blockout.bulbs[i].visible)continue;
        const p = this.blockout.bulbs[i].position;
        const dist = o.distanceToSquared(p);
        if (dist < best && this.blockout.ray.distanceSqToPoint(p) < radius*radius) {
          best = dist;
          this.hover = { index: i, light: true };
          hit = this.at.copy(p);
        }
      }
    }
    return hit;
  }
  begin(at: THREE.Vector3) {
    if(this.blockout.rockMode){
      const rock=this.blockout.pickedRock=this.blockout.water.crags.pick(at);
      this.blockout.pick=null;
      this.blockout.highlight();
      if(!rock)return false;
      this.start=at.toArray();
      this.rockDrag={x:rock.x,z:rock.z};
      return true;
    }
    if (this.blockout.tool === "select") {
      const selected = this.blockout.selectedBlock;
      // A first tap selects. Drag the selected surface itself to reposition.
      if (selected && (this.blockout.handles.begin(this.blockout.ray, at, this.screenUp) ||
          (this.hover && !this.hover.light && this.blockout.pick?.index === this.hover.index && this.blockout.handles.slide(this.blockout.ray, at)))) {
        if (this.blockout.handles.active === "move") this.moving = [...connected(this.blockout.state,this.blockout.pick!.index)];
        this.start = at.toArray();
        this.lastDelta = 0;
        this.pending = this.blockout.selectedBlock;
        return true;
      }
      this.blockout.pick = this.hover;
      this.blockout.highlight();
      return false;
    }
    this.blockout.pick = null;
    this.workPlane = undefined;
    this.sharedEdge = undefined;
    this.anchorGuide=false;
    this.startedOnSoil=this.onSoil;
    this.start = at.toArray();
    this.blockout.alignment.reset();
    this.blockout.stroke.visible=false;
    if(this.blockout.tool==="spawn"||this.blockout.tool==="zone"){
      this.move(at);
      return true;
    }
    if(this.blockout.tool==="land"){
      this.samples=[];this.heights=[];
      this.draftMark={kind:this.blockout.layer,...(this.blockout.layer==="road"?{road:{...this.blockout.road}}:{}),radius:this.blockout.radius,points:[],...(["pond","river"].includes(this.blockout.layer)?{natural:true as const,depth:this.blockout.waterDepth}:{}),...(this.blockout.layer==="forest"?{fringe:this.blockout.forestFringe,scale:this.blockout.plantScale,...(this.blockout.forestMix?{mix:[...this.blockout.forestMix]}:{})}:{}),...(this.blockout.layer==="region"?{set:this.blockout.regionSet,softness:this.blockout.regionSoftness}:{})};
      if(this.blockout.layer==="pond"&&this.blockout.enclosePond)this.draftMark.enclosed=true;
      if(this.blockout.layer==="river")this.draftMark.falls=this.blockout.flowOptions();
      if(this.blockout.facingAt && surfaces3D.some(k=>k===this.blockout.layer)){
        this.draftMark.facing=[];
        this.draftMark.softness=this.blockout.softness??(this.blockout.state.paint?.geology??highland).softness;
      }
      this.traceLand(at);return true;
    }
    if(this.blockout.tool==="plant"){
      this.lastDab=undefined;
      this.blockout.draftPlants=[...this.blockout.state.plants??[]];
      this.plantChanged=false;
      plant(this,at);
      return true;
    }
    if (this.blockout.sketching) {
      this.samples=[];
      const hovered=this.hover && !this.hover.light && this.blockout.state.blocks[this.hover.index];
      if (hovered && this.blockout.tool==="wall" && hovered.type==="wall" && this.blockout.alignment.mode==="Magnet") {
        this.start[1]=hovered.y/1000;
      }
      if (hovered && this.blockout.tool==="path" && hovered.sketch?.width) this.start[1]=(hovered.y+160)/1000;
      this.blockout.outline.visible=false;
      this.sample(at);
      return true;
    }
    if (this.blockout.tool!=="light" && this.blockout.alignment.mode==="Magnet") {
      const guide=this.blockout.alignment.find(at.x*1000,at.z*1000,at.y*1000,this.blockout.model.scale.x);
      if (guide) {
        this.start=[guide.x/1000,guide.height/1000,guide.z/1000];
        this.anchorGuide=true;
      }
    }
    if (this.blockout.tool === "room" && this.hover && !this.hover.light) {
      const room = this.blockout.state.blocks[this.hover.index];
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
  traceError = "";
  drawLine(points: Point[],y: number,close: boolean,valid: boolean,heights?: number[]) {
    const p=this.blockout.guidePoints;
    for (let i=0;i<points.length+Number(close);i++) {
      const q=points[i%points.length];
      p.setXYZ(i,q[0]/1000,y+(heights?.[i%points.length] ?? 0)/1000,q[1]/1000);
    }
    p.needsUpdate=true;
    p.clearUpdateRanges();
    p.addUpdateRange(0,(points.length+Number(close))*3);
    this.blockout.guideLine.setDrawRange(0,points.length+Number(close));
    this.blockout.stroke.material.color.setHex(valid ? 0xffdb93 : 0xff6859);
    this.blockout.stroke.visible=true;
  }
  private align(at: THREE.Vector3, start?: Point, skip=-1, step=this.blockout.interval) {
    const x=at.x*1000, z=at.z*1000;
    const guide=this.blockout.alignment, scale=this.blockout.model.scale.x;
    const match=guide.find(x,z,at.y*1000,scale,skip,start);
    guide.show(match,at.y+0.03,scale,start);
    if (match && guide.mode==="Magnet") return [match.x,match.z] as Point;
    return [Math.round(x/step)*step,Math.round(z/step)*step] as Point;
  }
  private sample(at: THREE.Vector3) {
    const points=this.samples, first=points[0], tool=this.blockout.tool!;
    if (tool==="zone" || tool==="effect" || tool==="decal" || tool==="sign" || tool==="spawn" || tool==="select" || tool==="light" || tool==="plant" || tool==="land") return;
    const closed=tool==="room" || tool==="floor";
    const y=this.start![1], scale=this.blockout.model.scale.x;
    const tol=Math.min(240,Math.max(45,3/scale));
    // Quantise only the finished corners and endpoints. Rounding every raw
    // sample turns a diagonal into a staircase and can fold a wide path.
    let p=this.align(at,first,-1,1);
    if (points.length && distance(points[points.length-1],p)<tol*0.6) return;
    if (points.length===MAX_SAMPLES) {
      this.samples=points.filter((_,i)=>i%2===0);
    }
    const line=this.samples;
    if (closed && line.length>=3 && this.blockout.alignment.mode!=="Off" && distance(first,p)<Math.max(100,this.blockout.alignment.radius(scale)*1.4)) {
      p=first;
      this.blockout.alignment.show({x:p[0],z:p[1],height:y*1000,name:"Close"},y+0.03,scale);
    }
    line.push(p);
    this.traceError="";
    this.pending=null;
    this.blockout.preview.reset();
    this.blockout.showOpening();
    const controls=tool==="path" && this.blockout.steadyPath ? pathControls(line,this.blockout.pathWidth,scale)
      : simplify(line,closed,Math.max(tol,tool==="path" ? this.blockout.pathWidth*.1 : 0));
    const pts: Point[]=[];
    for (const point of controls) {
      let q=point;
      if (!this.blockout.free && (closed || point===line[0] || point===p)) {
        const m=this.blockout.alignment.mode==="Magnet" && this.blockout.alignment.find(...point,y*1000,scale,-1,first);
        if (!m) q=[Math.round(point[0]/this.blockout.snap)*this.blockout.snap,Math.round(point[1]/this.blockout.snap)*this.blockout.snap];
      }
      // A coarse grid can pull the endpoint over the preceding bend.
      // Retain the snapped end and drop only the tiny, overlapping hook.
      if (tool==="path" && this.blockout.steadyPath && point===p) {
        while(pts.length>1 && distance(pts[pts.length-1],q)<this.blockout.pathWidth*.5)pts.pop();
      }
      if (!pts.length || distance(pts[pts.length-1],q)>=100) pts.push(q);
    }
    if (closed && pts.length>1 && distance(pts[0],pts[pts.length-1])<100) pts.pop();
    if (pts.length>=(closed?3:2)) {
      const b=trace(tool,pts,Math.round(y*1000),this.blockout.height,this.blockout.thickness,this.blockout.finish,this.blockout.pathWidth);
      try {
        if (b.type==="room" && (b.w<3000 || b.d<3000)) throw Error("Draw a room at least 3 m across.");
        if (b.type==="room" && this.blockout.profile) Object.assign(b,{profile:this.blockout.profile,roof:true,windows:true,trim:true});
        if (b.type==="room") b.sketch!.entrance=pathDoor(b,this.blockout.state.blocks) ?? b.sketch!.entrance;
        if (tool==="path" && this.blockout.follow && this.blockout.terrain) {
          fitTrail(b,this.blockout.terrain);
          if(b.sketch!.grades?.some(v=>!Number.isFinite(v)))
            throw Error("No ground under the path. Move inland or turn off Follow terrain.");
        }
        validateSketch(b,this.blockout.halfExtent,this.blockout.maxHeightM>24);
        this.pending=b;
        this.blockout.showSketch(b);
      } catch (e) { this.traceError=(e as Error).message; }
    }
    this.drawLine(pts,y+0.08,closed && pts.length>=3,!this.traceError,this.pending?.sketch?.grades ? knotHeights(this.pending) : undefined);
  }
  move(at: THREE.Vector3) {
    if (!this.start || !this.blockout.tool || this.blockout.tool==="sign" || this.blockout.tool==="effect"||this.blockout.tool==="decal") return;
    if(this.blockout.tool==="zone"){
      this.draftZone=drawZone(this.blockout.zoneKind,this.start,at.toArray(),this.blockout.interval,this.blockout.zoneChannel,this.blockout.zoneLevel,this.blockout.zoneCue,
        this.draftZone?.id??crypto.randomUUID().replaceAll("-","").slice(0,12));
      this.blockout.onZonePreview?.(this.draftZone);
      return;
    }
    if(this.blockout.tool==="spawn"){
      const snap=(v:number)=>Math.round(v*1000/this.blockout.interval)*this.blockout.interval||0;
      const x=snap(at.x), z=snap(at.z);
      const floor=this.hover && !this.hover.light ? Math.round(at.y*1000) : undefined;
      if(this.draftSpawn?.x===x && this.draftSpawn.z===z && this.draftSpawn.floor===floor)return;
      const {kind,id,yaw}=entrance(this.blockout.state.entities);
      this.draftSpawn={kind,id,yaw,x,z,...(floor===undefined?{}:{floor})};
      this.blockout.onSpawnPreview?.(this.draftSpawn);
      return;
    }
    if(this.rockDrag && this.blockout.pickedRock){
      const clamp=(x:number)=>Math.max(-this.blockout.halfExtent,Math.min(this.blockout.halfExtent,Math.round(x)));
      const prev=this.rockDrag;
      const x=clamp(this.blockout.pickedRock.x+(at.x-this.start[0])*1000), z=clamp(this.blockout.pickedRock.z+(at.z-this.start[2])*1000);
      this.rockDrag={x,z};
      this.blockout.outline.position.x+=(x-prev.x)/1000;
      this.blockout.outline.position.z+=(z-prev.z)/1000;
      const floor=this.blockout.bed?.(x,z,Infinity);
      if(floor!==undefined&&Number.isFinite(floor))this.blockout.outline.position.y=floor*.001+this.blockout.outline.scale.y*.1;
      return;
    }
    if(this.blockout.tool==="land")return this.traceLand(at);
    if(this.blockout.tool==="plant")return plant(this,at);
    if (this.blockout.tool==="path" || this.blockout.sketching) { this.sample(at); return; }
    if (this.blockout.tool === "light") {
      this.target.copy(at).addScaledVector(up, this.blockout.lightHeight * 0.001);
      this.blockout.outline.visible=false;
      this.blockout.lightGuides.select(this.target,this.blockout.light,true);
      return;
    } else {
      let b: Block;
      const old = this.pending;
      if (this.blockout.tool === "select") {
        if (this.blockout.handles.active===undefined || !this.blockout.selectedBlock) return;
        if (typeof this.blockout.handles.active==="number") {
          const selected=this.blockout.selectedBlock;
          if (!this.traceError && this.blockout.handles.stationary(at,this.blockout.model.scale.x) && old===selected) return;
          if (this.blockout.handles.clipping || this.blockout.handles.active<0) {
            try {
              b=this.blockout.handles.reshapeFace(selected,this.blockout.handles.active,at,this.blockout.interval);
              // Snapped controller motion often repeats the same outline.
              // Avoid rebuilding its walls, windows and roof every frame.
              if (!this.traceError && b.sketch && old?.sketch && b.x===old.x && b.z===old.z &&
                  b.sketch.points.length===old.sketch.points.length &&
                  b.sketch.points.every(([x,z],i)=>x===old.sketch!.points[i][0] && z===old.sketch!.points[i][1])) return;
              this.traceError="";
            } catch(e) {
              this.traceError=(e as Error).message;
              this.blockout.stroke.visible=false;
              this.blockout.preview.reset();
              this.blockout.maskSelection(false);
              this.blockout.sketches.mask();
              return;
            }
            if (b===selected) {
              this.pending=selected;
              this.blockout.preview.reset();
              this.blockout.maskSelection(false);
              this.blockout.sketches.mask();
              this.blockout.stroke.visible=false;
              return;
            }
          } else {
            const [x,z]=this.align(at,undefined,this.blockout.pick!.index);
            if (this.lastKnot && x===this.lastKnot[0] && z===this.lastKnot[1]) return;
            this.lastKnot=[x,z];
            const p=toPlan(selected.frame,x,z,true), line=knots(selected);
            line[this.blockout.handles.active]=[Math.round(p.x),Math.round(p.z)];
            b=reshape(selected,line);
            if (this.blockout.follow && this.blockout.terrain) fitTrail(b,this.blockout.terrain);
          }
        } else if (this.blockout.handles.active === "move") {
          const dx = at.x - this.start[0], dz = at.z - this.start[2];
          // Ignore a small amount of controller jitter on taps at tabletop scale.
          if (old === this.blockout.selectedBlock && Math.hypot(dx,dz)*this.blockout.model.scale.x < 0.004) return;
          const step = this.blockout.interval;
          b = shifted(this.blockout.selectedBlock, Math.round(dx*1000/step)*step, Math.round(dz*1000/step)*step);
        } else {
          const delta = this.blockout.handles.delta(at, this.blockout.interval);
          if (this.lastDelta === delta) return;
          this.lastDelta = delta;
          if (this.blockout.handles.active === "turn") {
            b = { ...this.blockout.selectedBlock, frame: angleFrame(this.blockout.selectedBlock,(this.blockout.selectedBlock.frame?.angle ?? 0) + delta) };
          } else b = pull(this.blockout.selectedBlock, this.blockout.handles.active, delta,this.blockout.halfExtent,this.blockout.maxHeightM>24);
        }
      } else if (this.blockout.free && this.blockout.tool === "wall") {
        const [x,z]=this.align(at,[this.start[0]*1000,this.start[2]*1000]);
        b = freeWall(this.start,[x/1000,at.y,z/1000],this.blockout.height,this.blockout.thickness,this.blockout.finish);
      } else {
        const start=toPlan(this.workPlane,this.start[0]*1000,this.start[2]*1000);
        const guide=this.blockout.alignment.find(at.x*1000,at.z*1000,this.start[1]*1000,this.blockout.model.scale.x,-1,[start.x,start.z]);
        this.blockout.alignment.show(guide,at.y+0.03,this.blockout.model.scale.x,[start.x,start.z]);
        const lock=guide && this.blockout.alignment.mode==="Magnet";
        const end=toPlan(this.workPlane,lock ? guide.x : at.x*1000,lock ? guide.z : at.z*1000,true);
        b = footprint(this.blockout.tool,this.start,[end.x/1000,at.y,end.z/1000],this.blockout.interval,this.blockout.height,this.blockout.thickness,this.blockout.finish,this.sharedEdge,this.anchorGuide,!!lock);
        if (this.workPlane) b.frame = this.workPlane;
      }
      this.pending = b;
      if (b.sketch) {
        this.traceError="";
        this.blockout.preview.reset();
        try {
          validateSketch(b,this.blockout.halfExtent,this.blockout.maxHeightM>24);
          if (this.blockout.selectedBlock?.sketch) this.blockout.sketches.mask(this.blockout.pick!.index);
          else this.blockout.maskSelection(true,[this.blockout.pick!.index]);
          this.blockout.showSketch(b);
        } catch (e) {
          this.traceError=(e as Error).message;
          this.blockout.maskSelection(false);
          this.blockout.sketches.mask();
        }
        this.drawLine(knots(b).map(p=>worldPoint(b,p)),(b.y+b.h)/1000,!isStrip(b),!this.traceError,b.sketch.grades?knotHeights(b):undefined);
        return;
      }
      if (this.blockout.tool !== "select" && b.type === "room") {
        if (this.blockout.profile) Object.assign(b, { profile: this.blockout.profile, roof: true, windows: true, trim: true });
        this.inferred = this.blockout.door === "Auto" ? approach(b, this.blockout.state.blocks) : undefined;
        b.door = this.blockout.door === "Auto" ? this.inferred ?? "+Z" : this.blockout.door;
      }
      if (!old || old.x !== b.x || old.y !== b.y || old.z !== b.z || old.w !== b.w || old.d !== b.d ||
          old.frame?.angle !== b.frame?.angle || old.h !== b.h || old.door !== b.door || old.thickness !== b.thickness || old.finish !== b.finish) {
        this.blockout.showOpening(b);
        this.blockout.ghost.visible = b.w >= 100 && b.d >= 100 && (b.type !== "room" || this.blockout.opening.visible);
        if (this.blockout.ghost.visible) {
          this.invalid = "";
          let parts: Part[];
          try {
            if (this.moving.length > 1) {
              // For a whole building preview only its envelopes, bounded by
              // MAX_BLOCKS even when every room has dozens of trim pieces.
              const dx = b.x-this.blockout.selectedBlock!.x, dz = b.z-this.blockout.selectedBlock!.z;
              parts = this.moving.map(i => shifted(this.blockout.state.blocks[i],dx,dz));
              this.blockout.maskSelection(true, this.moving);
            } else if (this.blockout.handles.active && this.blockout.pick) {
              const draft = { ...this.blockout.state, blocks: this.blockout.state.blocks.slice() };
              const changed = resize(draft, this.blockout.pick.index, b);
              const ports = sockets(draft.blocks, draft.joints);
              parts = changed.flatMap(i => architecture(draft.blocks[i], ports[i]));
              this.blockout.maskSelection(true, changed);
            } else parts = architecture(b);
          } catch (e) {
            this.invalid = (e as Error).message;
            this.blockout.ghost.visible = false;
            this.blockout.maskSelection(false);
            this.blockout.outline.material.color.setHex(0xff6a56);
            return;
          }
          this.blockout.outline.material.color.setHex(0xffbb58);
          this.blockout.ghost.material.color.setHex(b.tint ?? this.blockout.state.paint?.finishes?.[b.finish]?.color ?? (this.blockout.state.paint ?? original)[b.finish]);
          this.blockout.transform(b.frame,this.blockout.previewFrame);
          if(this.blockout.groundCutaway)parts=parts.filter(p=>!p.upper);
          this.blockout.ghost.count = parts.length;
          for (const [i, p] of parts.entries()) {
            this.blockout.previewMatrix.makeScale(p.w / 1000, p.h / 1000, p.d / 1000)
              .setPosition((p.x + p.w / 2) / 1000, (p.y + p.h / 2) / 1000, (p.z + p.d / 2) / 1000);
            this.blockout.ghost.setMatrixAt(i, this.blockout.previewMatrix.premultiply(this.blockout.previewFrame));
          }
          this.blockout.ghost.instanceMatrix.clearUpdateRanges();
          this.blockout.ghost.instanceMatrix.addUpdateRange(0, parts.length * 16);
          this.blockout.ghost.instanceMatrix.needsUpdate = true;
        }
      }
      this.blockout.orientOutline(b);
      this.blockout.outline.scale.set(Math.max(0.02, b.w * 0.001), b.h * 0.001, Math.max(0.02, b.d * 0.001));
    }
    this.blockout.outline.visible = true;
  }
  cancel() {
    this.draftMark=undefined;
    this.rockDrag=undefined;
    if(this.draftZone){this.draftZone=undefined;this.blockout.onZonePreview?.();}
    if(this.draftSpawn){
      this.draftSpawn=undefined;
      this.blockout.onSpawnPreview?.();
    }
    if(this.blockout.draftPlants){
      this.blockout.draftPlants=undefined;
      this.plantGrid=undefined;
      if(this.plantChanged)this.blockout.refreshPlants();
    }
    this.blockout.maskSelection(false);
    this.blockout.sketches.mask();
    this.blockout.preview.reset();
    this.blockout.alignment.reset();
    this.blockout.stroke.visible=false;
    this.samples=[];
    this.traceError="";
    this.invalid = "";
    this.blockout.outline.material.color.setHex(0xffbb58);
    this.blockout.handles.active = undefined;
    this.lastKnot=undefined;
    this.moving = [];
    this.blockout.ghost.visible = false;
    this.inferred = undefined;
    this.start = null;
    this.pending = null;
    this.blockout.highlight();
  }
  finishDrag(after = 0, gradeSoil = false) {
    if(this.rockDrag){
      const move=this.rockDrag, rock=this.blockout.pickedRock;
      this.cancel();
      return !rock||Math.hypot(move.x-rock.x,move.z-rock.z)<45?this.blockout.state:this.blockout.editRock(move);
    }
    const s = structuredClone(this.blockout.state);
    const b = this.pending;
    const pulled = this.blockout.handles.active;
    const spawn=this.draftSpawn,zone=this.draftZone;
    const error=this.traceError, plants=this.blockout.draftPlants, mark=this.draftMark;
    this.cancel();
    if (error) throw Error(error);
    if(zone){
      s.zones=[...(s.zones??[]),zone];
      const next=layout(s,this.blockout.halfExtent,this.blockout.maxHeightM>24);
      this.blockout.zoneSelection=zone.id;
      return next;
    }
    if(spawn){
      const prior=this.blockout.state.entities?.[0];
      if(prior && prior.x===spawn.x && prior.z===spawn.z && prior.floor===spawn.floor)return this.blockout.state;
      s.entities=[spawn];
      return layout(s,this.blockout.halfExtent,this.blockout.maxHeightM>24);
    }
    if(mark){
      if(mark.kind==="grow"||mark.kind==="shrink"||mark.kind==="clear"){
        s.plants=s.plants?.filter(p=>{
          if(p.form)return true;
          if(!mark.points.some(([x,z])=>(p.x-x)**2+(p.z-z)**2<=mark.radius**2))return true;
          if(mark.kind==="clear")return false;
          p.scale=Math.min(250,Math.max(20,Math.round((p.scale??100)*(mark.kind==="grow"?1.25:.8))));
          return true;
        });
      }
      if(mark.falls?.layer && mark.points.length<2)throw Error("Drag downhill to add a stream.");
      if(mark.enclosed)mark.points=closePond(mark.points);
      if(mark.kind==="pond" || mark.kind==="river") mark.after=after;
      (s.marks??=[]).push(mark);
      return layout(s,this.blockout.halfExtent,this.blockout.maxHeightM>24);
    }
    if(plants){
      if(!this.plantChanged)return this.blockout.state;
      if(this.blockout.pickPlant)this.blockout.pickPlant=false;
      s.plants=plants;
      return layout(s,this.blockout.halfExtent,this.blockout.maxHeightM>24);
    }
    if (!b && this.blockout.tool==="path") throw Error(this.blockout.free ? "Drag at least 10 cm to draw a path." : "Drag past the next grid point or turn off Snap.");
    if (!b && this.blockout.sketching) throw Error("Trace a longer shape.");
    if (pulled !== undefined && b && this.blockout.pick) {
      const p = this.blockout.selectedBlock!;
      if ((p.sketch===b.sketch || JSON.stringify(p.sketch)===JSON.stringify(b.sketch)) && p.frame?.angle === b.frame?.angle && p.x === b.x && p.y === b.y && p.z === b.z && p.w === b.w && p.h === b.h && p.d === b.d) return this.blockout.state;
      if (pulled === "move") translate(s, this.blockout.pick.index, b.x-p.x, b.z-p.z);
      else resize(s, this.blockout.pick.index, b);
      return layout(s,this.blockout.halfExtent,this.blockout.maxHeightM>24);
    }
    if (b) {
      if (b.w < 100 || b.d < 100) throw Error("Drag out a larger footprint.");
      if(gradeSoil && this.startedOnSoil && b.type==="room") b.blend=1500;
      s.blocks.push(b);
    } else if (this.blockout.tool === "light") {
      const [x, y, z] = this.target.toArray().map((v) => Math.round(v * 1000));
      const soil=this.blockout.soil?.(x,z);
      if(!this.hover && soil!==undefined && !Number.isFinite(soil))throw Error("Place the light over solid ground.");
      s.lights.push({ x, y, z, ...this.blockout.light, ...(!this.hover && soil!==undefined && Number.isFinite(soil)?{aboveSoil:y-soil}:{}) });
    } else throw Error("Choose a brush.");
    const next = layout(s,this.blockout.halfExtent,this.blockout.maxHeightM>24);
    this.blockout.pick = { light: !b, index: (b ? next.blocks : next.lights).length - 1 };
    return next;
  }
}
