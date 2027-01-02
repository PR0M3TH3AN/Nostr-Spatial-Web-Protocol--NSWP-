import { bindStudioFade, FarStudio } from "./far-studio.js";
declare const __forgeFar: boolean;
import { Contacts, feet } from "./studio-contact.js";
import { buildingLayer } from "./studio-finishes.js";
import { closeUp, furniture } from "./studio-limits.js";
import * as T from "three";
import { ViewInstances, worldBounds } from "./visibility.js";
import {questBudget} from "./quest-budget.js";
import { Parts, PlacedFinishes, prepareGlaze } from "./studio-mesh.js";
import { Motion } from "./timeline.js";
import type { Site } from "./fx-data.js";
import type { Asset, Pose } from "./studio-assets.js";
import { quality } from "./quality-trials.js";
import { roundError,modelRange } from "./model-detail.js";
import { detailAt, ViewSample, type Detail } from "./detail.js";
import { lampBoxesOf, shadeOf, worthShade, type LampBox } from "./shadow-edge.js";
import { BEFORE_WALLS } from "./before-ground.js";

const turnScale = new T.Vector3();
/** Metres from the eye to the nearest side of a piece, up to which its kind is drawn before the walls. */
const nearby = 5;
export type PickedCopy = { hash: string; copy: number; at: T.Vector3 };
type Copy = {
  slot: number;
  turn?: number;
  picture?: number;
  motion?: Motion;
  pose?: Pose;
  matrix: T.Matrix4;
  center: T.Vector3;
  radius: number;
  detail: Detail;
  body?: { mesh: T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>; local: T.Matrix4; previous: T.Matrix4 };
  hidden?: boolean;
  tint?: number;
};

// RoomView may reject the whole glass batch. Never sort or exchange its
// individual slots to build a visible prefix: translucent layers blend in order.
class OrderedInstances extends ViewInstances {
  override select() { return this.count; }
}

// A single bunk or cupboard has a lot of empty space in its sphere. Cache
// the box with that sphere when its pose changes. The group itself can turn
// every frame on a Studio table, so apply its transform at the time of use.
const worldBox = new T.Box3();
class SolidInstances extends ViewInstances {
  override computeBoundingSphere() {
    super.computeBoundingSphere();
    if (this.count === 1) this.computeBoundingBox();
    else this.boundingBox = null;
  }
  override intersectsFrustum(view: T.Frustum | T.FrustumArray) {
    if (!super.intersectsFrustum(view)) return false;
    // Include a small margin for float transforms. In stereo either eye keeps it.
    return this.count !== 1 || !this.boundingBox ||
      view.intersectsBox(worldBounds(worldBox, this.boundingBox, this.matrixWorld).expandByScalar(.01));
  }
}

// One batch per finish, immutable recipe and active tier. Bake curves on
// placement, never in the headset's movement loop. Materials are shared.
class Batch {
  feet: T.Matrix4[] = [];
  readonly parts: Parts;
  /** The ends of a long bulb in it, if it is a lamp with one. */
  tube?: [T.Vector3, T.Vector3];
  private levels: T.InstancedMesh[][] = [[], [], []];
  /** All of it as one, for the sun's map alone. */
  private shade?: T.InstancedMesh;
  private bounds = new T.Sphere();
  readonly half=new T.Vector3();
  boxes:LampBox[]=[];
  private miniature = false;
  private bevels = false;
  private middleError=Infinity;
  private farError=Infinity;
  interactive=false;
  copies: Copy[] = [];
  constructor(private parent: T.Group, pool?:PlacedFinishes) { this.parts=new Parts(closeUp() || furniture,pool); }
  *build(asset: Asset) {
    if (asset.model.parts.some(p => p.finish === "Enamel")) yield* prepareGlaze(asset.model.glaze);
    for (const name of new Set(asset.model.parts.map(p => p.finish))) {
      const layer = buildingLayer(name);
      if (layer) yield* prepareGlaze(layer);
    }
    this.parts.draw(asset.model);
    this.feet = feet(this.parts);
    const tube = asset.model.parts.find(p => p.name === "Tube"), glass = tube && this.parts.meshes.find(m => m.userData.part === tube.id);
    if (glass) {
      const long = new T.Box3().setFromObject(glass);
      if (long.max.x - long.min.x > 4 * (long.max.z - long.min.z)) this.tube = [new T.Vector3(long.min.x, long.min.y, 0), new T.Vector3(long.max.x, long.min.y, 0)];
    }
    yield;
    const box = new T.Box3().setFromObject(this.parts.group);
    box.getBoundingSphere(this.bounds);
    box.getSize(this.half).multiplyScalar(.5);
    this.boxes = lampBoxesOf(this.parts.meshes);
    if(quality.models && !tube && !this.parts.meshes.some(m=>m.material.transparent)){
      this.middleError=roundError(asset.model.parts,false);
      this.farError=roundError(asset.model.parts,true);
    }
    this.bevels = this.parts.meshes.some(m => m.userData.chamfer);
    const curved = this.bevels || this.parts.meshes.some(m => m.userData.subdivided) || asset.model.parts.some((p) => p.shape !== "Box" && p.shape !== "Plane");
    for (const detail of (curved ? [2, 1, 0] : [2]) as Detail[]) {
      const merged = yield* this.parts.compactSteps(detail);
      for (const child of merged.children) {
        const m = child as T.Mesh;
        // Preserve authored blend order on translucent finishes.
        const Draw = !Array.isArray(m.material) && !m.material.transparent ? SolidInstances : OrderedInstances;
        const draw = new Draw(m.geometry, m.material, 64);
        draw.name = "forge-object-" + asset.hash;
        if (curved) draw.userData.detail = detail;
        draw.visible = false;
        this.levels[detail].push(draw);
      }
    }
    // The middle tier's round legs are round enough for a shadow.
    this.shade = shadeOf(this.levels[1].length ? this.levels[1] : this.levels[2], 64);
    if (this.shade) this.shade.name = "forge-shade-" + asset.hash;
    if (this.levels[2].length > 1 && !this.parts.meshes.some(m => m.material.transparent)) {
      const { geometry, material } = this.parts.miniature();
      const draw = new ViewInstances(geometry, material, 64);
      draw.name = "forge-object-" + asset.hash;
      draw.userData.detail = 0;
      draw.visible = false;
      this.levels.push([draw]);
    }
  }
  receive(bind:(material:T.Material)=>void) {
    for(const level of this.levels)for(const mesh of level){
      if(Array.isArray(mesh.material))mesh.material.forEach(bind);
      else bind(mesh.material);
    }
  }
  facets(add: (a: T.Vector3, b: T.Vector3, c: T.Vector3) => void, physics = false, area?:T.Box3) {
    const a = new T.Vector3(),
      b = new T.Vector3(),
      c = new T.Vector3();
    for (const copy of this.copies)
      if (!copy.body && !copy.motion && (!physics || copy.pose?.solid === 1) && (!area || area.distanceToPoint(copy.center)<=copy.radius+.001))
        for (const mesh of this.levels[2]) {
          const g = mesh.geometry,
            pos = g.attributes.position,
            ix = g.index;
          const vertex = (v: T.Vector3, i: number) =>
            v.fromBufferAttribute(pos, ix ? ix.getX(i) : i).applyMatrix4(copy.matrix);
          for (let i = 0; i < (ix?.count ?? pos.count); i += 3) add(vertex(a, i), vertex(b, i + 1), vertex(c, i + 2));
        }
  }
  get fullGeometry() {
    return this.levels[2];
  }
  add(matrix: T.Matrix4, scale: number, slot: number, pose?: Pose) {
    const center = this.bounds.center.clone().applyMatrix4(matrix);
    const motion = pose?.track
      ? new Motion(
          { kind: "Valve", w: 0, h: 0, d: 0, yaw: pose.yaw, track: pose.track, channel: pose.channel ?? 0 },
          new T.Vector3().setFromMatrixPosition(matrix),
        )
      : undefined;
    this.miniature = false;
    this.copies.push({ slot, matrix, center, motion, pose, radius: this.bounds.radius * scale, detail: 2 });
    return motion;
  }
  animate(
    dt: number,
    playing: boolean,
    signal: (c: number) => boolean,
    selected?: Pose,
    preview?: number,
    send?: (channel: number, on: boolean) => void,
  ) {
    let changed = false;
    for (const copy of this.copies) {
      const m = copy.motion;
      if (!m) continue;
      if (!playing) m.time = 0;
      m.update(
        playing ? dt : 0,
        !m.site.channel || signal(m.site.channel),
        playing ? undefined : selected === copy.pose ? (preview ?? 0) * 0.01 : 0,
        send,
      );
      const p = m.target,
        v = copy.matrix.elements;
      if (v[12] === p.x && v[13] === p.y && v[14] === p.z && copy.turn === m.turn) continue;
      if (copy.turn !== m.turn) {
        copy.turn = m.turn;
        copy.matrix.makeRotationY(m.yaw).scale(turnScale.setScalar(copy.pose!.scale / 100));
      }
      copy.matrix.setPosition(p);
      copy.center.copy(this.bounds.center).applyMatrix4(copy.matrix);
      changed = true;
    }
    if (changed) this.draw();
    return changed;
  }
  syncBodies() {
    let dirty = false;
    for (const copy of this.copies) {
      if (!copy.body) continue;
      const { mesh, local, previous } = copy.body;
      const tint = mesh.material.color.r;
      mesh.updateMatrix();
      if (copy.hidden === !mesh.visible && previous.equals(mesh.matrix) && copy.tint === tint) continue;
      previous.copy(mesh.matrix);
      copy.hidden = !mesh.visible;
      copy.tint = tint;
      copy.matrix.multiplyMatrices(mesh.matrix, local);
      copy.center.copy(this.bounds.center).applyMatrix4(copy.matrix);
      dirty = true;
    }
    if (dirty) this.draw();
    return dirty;
  }
  /** Solid pieces near the eye first, then the walls they hide. Only the turn changes, never what is drawn. */
  private order(eye: T.Vector3) {
    const near = [false, false, false, false];
    for (const c of this.copies)
      if (!c.hidden && c.center.distanceToSquared(eye) < (nearby + c.radius) ** 2) near[this.miniature ? 3 : c.detail] = true;
    this.levels.forEach((level, i) => {
      for (const draw of level) {
        if ([draw.material].flat().some(m => m.transparent)) continue;
        // Any other turn is the drawing order test's (ground-order.ts).
        if (near[i]) draw.renderOrder = BEFORE_WALLS;
        else if (draw.renderOrder === BEFORE_WALLS) draw.renderOrder = 0;
      }
    });
  }
  private fading = false;
  pictures(on:boolean) {
    if (typeof __forgeFar !== "undefined" && __forgeFar && on && !this.fading) {
      bindStudioFade(this.levels);
      this.fading = true;
    }
    if (!on && this.fading) {
      for (const copy of this.copies) copy.picture = 0;
      this.draw();
    }
  }
  viewer(eye: T.Vector3, far?: FarStudio, hash="") {
    this.detailFor(eye, far, hash);
    this.order(eye);
  }
  private detailFor(eye: T.Vector3, far?: FarStudio, hash="") {
    const curved = !!this.levels[0].length;
    if (!curved && !this.levels[3] && !far) return;
    // Only switch when every copy qualifies. Mixing the two would add
    // another draw. Keep moving and physical copies in the regular tiers.
    let miniature = !!this.levels[3] && this.copies.length > 0;
    const threshold = this.miniature ? 255 : 310;
    let changed = false;
    for (const p of this.copies) {
      const distance = p.center.distanceToSquared(eye);
      if (far) {
        const picture=p.hidden ? 0 : far.place(hash,p,eye);
        if (picture!==(p.picture??0)) { p.picture=picture; changed=true; }
      }
      if (p.motion || p.body || distance < (threshold * p.radius) ** 2) miniature = false;
      if (!curved) continue;
      let near = this.bevels ? Math.min(3.6 * p.radius / this.bounds.radius, p.radius * 12) : p.radius * 12;
      let middle=p.radius*32;
      if(quality.models && !this.interactive && !p.motion && !p.body && p.pose && !p.pose.solid){
        const scale=p.pose.scale*.01;
        near=Math.min(near,modelRange(p.radius,this.middleError*scale,false,quality.models));
        middle=modelRange(p.radius,this.farError*scale,true,quality.models);
      }
      const next = detailAt(distance, p.detail, near, middle);
      if (next !== p.detail) {
        p.detail = next;
        changed = true;
      }
    }
    if (miniature !== this.miniature) {
      this.miniature = miniature;
      changed = true;
    }
    if (changed) this.draw();
  }
  draw() {
    for (const level of this.levels) {
      for (const draw of level) draw.count = 0;
    }
    for (const copy of this.copies) {
      if (copy.hidden || copy.picture===1) continue;
      for (const draw of this.levels[this.miniature ? 3 : copy.detail]) {
        const i = draw.count++;
        draw.setMatrixAt(i, copy.matrix);
        if (this.fading)
          draw.geometry.attributes.forgeFade.setX(i,copy.picture??0);
        if (copy.body || draw.instanceColor) draw.setColorAt(i, tint.setScalar(copy.tint ?? 1));
      }
    }
    for (const level of this.levels) {
      for (const draw of level) {
        if(draw instanceof SolidInstances)draw.staticStudio=!this.fading&&this.copies.length===1&&
          !this.copies[0].body&&!this.copies[0].motion&&!this.copies[0].pose?.track;
        draw.visible = !!draw.count;
        if (!draw.visible) {
          draw.removeFromParent();
          continue;
        }
        if (!draw.parent) this.parent.add(draw);
        if (draw.instanceColor) draw.instanceColor.needsUpdate = true;
        if (this.fading)
          draw.geometry.attributes.forgeFade.needsUpdate=true;
        draw.instanceMatrix.clearUpdateRanges();
        draw.instanceMatrix.addUpdateRange(0, draw.count * 16);
        draw.instanceMatrix.needsUpdate = true;
        draw.computeBoundingSphere();
      }
    }
  }
  /** Which copies the sun's map gets, seen from the middle of what it covers. Answers whether there are any, or were. */
  cast(from: T.Vector3) {
    const { shade } = this;
    if (!shade) return false;
    const had = shade.count;
    shade.count = 0;
    for (const copy of this.copies) if (!copy.hidden && worthShade(copy.radius, copy.center.distanceTo(from))) shade.setMatrixAt(shade.count++, copy.matrix);
    if (!shade.count) shade.removeFromParent();
    else {
      if (!shade.parent) this.parent.add(shade);
      shade.instanceMatrix.needsUpdate = true;
      shade.computeBoundingSphere();
    }
    return !!(had || shade.count);
  }
  dispose() {
    this.shade?.removeFromParent();
    this.shade?.geometry.dispose();
    this.shade?.dispose();
    for (const level of this.levels) {
      for (const mesh of level) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mesh.dispose();
      }
    }
    const material = this.levels[3]?.[0].material;
    if (material && !Array.isArray(material)) material.dispose();
    this.parts.dispose();
  }
}
// Only immutable geometry can be prepared ahead of the terrain commit.
// Ownership transfers once, at apply. Discarded revisions never enter the scene.
export class PreparedModels {
  private pending = new Map<string,Batch>();
  constructor(private parent:T.Group, private missing:Asset[], private pool?:PlacedFinishes) {}
  *build() {
    for (const asset of this.missing) {
      const batch = new Batch(this.parent,this.pool);
      this.pending.set(asset.hash,batch);
      yield* batch.build(asset);
      yield;
    }
  }
  take(hash:string) {
    const batch = this.pending.get(hash);
    this.pending.delete(hash);
    return batch;
  }
  dispose() {
    for (const batch of this.pending.values()) batch.dispose();
    this.pending.clear();
  }
}
export class PlacedModels {
  /** The fitted boxes in roomCasters("moving") only change with a
   * placement, body or track. Camera detail changes never move them. */
  roomCasterRevision=0;
  declare previewDressing?:(assets:Asset[])=>Asset[];
  private contacts = new Contacts();
  receive?: (material:T.Material)=>void;
  // One stable proxy per placement across all three mesh tiers. Keep
  // the copy's rotation for upright objects and enclose a tumbling body.
  // `still`: where in `out` a copy starts that has no track and no body.
  // `apart`: by its larger parts instead, for the lamps' live shadows. A finished light file knows each copy by its one box.
  // "moving": the finished light already includes the furniture at rest.
  roomCasters(out:number[],still?:number[]|"moving",apart=false){
    const all=new T.Matrix4(),mid=new T.Vector3();
    for(const batch of this.groups.values()){
      const h=batch.half;
      for(const copy of batch.copies){
        if(copy.hidden || (still==="moving" && !copy.motion && !copy.body))continue;
        if(apart && batch.boxes.length){
          for(const part of batch.boxes){
            const e=all.multiplyMatrices(copy.matrix,part.matrix).elements,p=part.half;
            mid.copy(part.at).applyMatrix4(all);
            const wide=Math.hypot(e[0],e[1],e[2]),tall=Math.hypot(e[4],e[5],e[6]),deep=Math.hypot(e[8],e[9],e[10]);
            if(wide<.0001)continue;
            if(Math.abs(e[1])+Math.abs(e[9])+Math.abs(e[4])+Math.abs(e[6])<.0001)
              out.push(mid.x,mid.y,mid.z,Math.max(.005,p.x*wide),Math.max(.005,p.y*tall),Math.max(.005,p.z*deep),e[0]/wide,-e[2]/wide);
            else{
              const reach=(i:number)=>Math.abs(e[i])*p.x+Math.abs(e[i+4])*p.y+Math.abs(e[i+8])*p.z;
              out.push(mid.x,mid.y,mid.z,reach(0),reach(1),reach(2),1,0);
            }
          }
          continue;
        }
        const m=copy.matrix.elements,c=copy.center,at=out.length;
        if(Math.abs(m[1])+Math.abs(m[9])<.0001){
          const scale=Math.hypot(m[0],m[2]);
          if(scale<.0001)continue;
          out.push(c.x,c.y,c.z,Math.max(.01,h.x*scale),Math.max(.01,h.y*scale),Math.max(.01,h.z*scale),m[0]/scale,-m[2]/scale);
        }else{
          const radius=(i:number)=>Math.abs(m[i])*h.x+Math.abs(m[i+4])*h.y+Math.abs(m[i+8])*h.z;
          out.push(c.x,c.y,c.z,radius(0),radius(1),radius(2),1,0);
        }
        if(still && still!=="moving" && !copy.motion && !copy.body)still.push(at);
      }
    }
  }
  /** Each piece that has a track or a body, where it is now. */
  roomMovers(add: (key: object, matrix: T.Matrix4, centre: T.Vector3, radius: number) => void) {
    for (const batch of this.groups.values()) for (const copy of batch.copies)
      if ((copy.motion || copy.body) && !copy.hidden) add(copy, copy.matrix, copy.center, copy.radius);
  }
  /** The same furniture at rest as in `roomCasters`' `still`, by its triangles, each piece with the place that the shader knows it by. */
  roomShapes() {
    const out: number[] = [], starts: number[] = [], origins: [number, number, number][] = [], tubes: number[][] = [], v = new T.Vector3();
    for (const batch of this.groups.values()) for (const copy of batch.copies) {
      if (copy.hidden || copy.motion || copy.body) continue;
      starts.push(out.length / 9);
      if (batch.tube) tubes.push(batch.tube.flatMap(end => v.copy(end).applyMatrix4(copy.matrix).toArray()));
      origins.push([copy.matrix.elements[12]!, copy.matrix.elements[13]!, copy.matrix.elements[14]!]);
      for (const mesh of batch.fullGeometry) {
        if (Array.isArray(mesh.material) ? mesh.material.every(m => m.transparent) : mesh.material.transparent) continue;
        const at = mesh.geometry.attributes.position!, ix = mesh.geometry.index;
        for (let i = 0; i < (ix?.count ?? at.count); i++) {
          v.fromBufferAttribute(at, ix ? ix.getX(i) : i).applyMatrix4(copy.matrix);
          out.push(v.x, v.y, v.z);
        }
      }
    }
    return { triangles: Float32Array.from(out), starts, origins, tubes };
  }
  private groups = new Map<string, Batch>();
  facets(add: (a: T.Vector3, b: T.Vector3, c: T.Vector3) => void, physics = false, area?:T.Box3) {
    for (const batch of this.groups.values()) batch.facets(add, physics, area);
  }
  // Slots are indices in the immutable version's authored pose list.
  // A missing ground hit or a change of LOD must not renumber copies.
  placement(hash:string,slot:number){
    return this.groups.get(hash)?.copies.find(c=>c.slot===slot)?.matrix;
  }
  /** The nearest copy a ray in the group's own meters meets, by the boxes of its parts and 2 cm round them, so a thin leg takes a press too. */
  pick(ray: T.Ray, far = Infinity): PickedCopy | undefined {
    const box = new T.Box3(), local = new T.Ray(), inverse = new T.Matrix4(), met = new T.Vector3();
    let found: PickedCopy | undefined;
    for (const [hash, batch] of this.groups) for (const c of batch.copies) {
      if (c.hidden || ray.distanceSqToPoint(c.center) > (c.radius + 0.02) ** 2) continue;
      for (const part of batch.parts.meshes) {
        inverse.multiplyMatrices(c.matrix, part.matrix);
        const stretch = new T.Vector3().setFromMatrixScale(inverse), g = part.geometry;
        if (!g.boundingBox) g.computeBoundingBox();
        box.copy(g.boundingBox!);
        const room = new T.Vector3(0.02, 0.02, 0.02).divide(stretch);
        box.min.sub(room);
        box.max.add(room);
        inverse.invert();
        if (!local.copy(ray).applyMatrix4(inverse).intersectBox(box, met)) continue;
        const away = met.applyMatrix4(inverse.invert()).distanceTo(ray.origin);
        if (away < far) { far = away; found = { hash, copy: c.slot, at: met.clone() }; }
      }
    }
    return found;
  }
  /** The box round one copy where it stands: its middle, its size and its turn. */
  frame(hash: string, slot: number) {
    const batch = this.groups.get(hash), copy = batch?.copies.find((c) => c.slot === slot);
    if (!batch || !copy) return;
    return { center: copy.center, size: batch.half.clone().multiplyScalar(2 * new T.Vector3().setFromMatrixScale(copy.matrix).x), yaw: Math.atan2(copy.matrix.elements[8], copy.matrix.elements[0]) };
  }
  paintTarget(face: { hash: string; copy: number; part: number }) {
    const batch = this.groups.get(face.hash);
    const copy = batch?.copies.find(c => c.slot === face.copy);
    const part = batch?.parts.meshes.find(m => m.userData.part === face.part);
    return copy && part ? { matrix: copy.matrix, part, get visible() { return !copy.hidden; } } : undefined;
  }
  paintCandidates(ray: T.Ray, visit: (hash: string, slot: number, matrix: T.Matrix4, part: T.Mesh) => void) {
    for (const [hash, batch] of this.groups)
      for (const c of batch.copies) {
        if (ray.distanceSqToPoint(c.center) > c.radius * c.radius) continue;
        for (const mesh of batch.parts.meshes) visit(hash, c.slot, c.matrix, mesh);
      }
  }
  private dynamic = new Set<Batch>();
  bindBodies(nodes: Site[], fixtures: Map<number,T.Object3D>) {
    this.roomCasterRevision++;
    this.dynamic.clear();
    for (const [id, mesh] of fixtures) {
      const s = nodes[id], ref = s.studioBody;
      if (!ref) continue;
      const batch = this.groups.get(ref.hash);
      const copy = batch?.copies.find(c => c.slot === ref.copy);
      if (!copy || !batch || !copy.pose) continue;
      // Carry the same uniform model scale and off-centre pivot through any rigid rotation.
      mesh.position.y = copy.matrix.elements[13] +
        (s.y - copy.pose.y - (copy.pose.liftMm ?? 0)) / 1000;
      mesh.userData.restY = mesh.position.y;
      mesh.updateMatrix();
      const local = mesh.matrix.clone().invert().multiply(copy.matrix);
      copy.body = { mesh: mesh as T.Mesh<T.BufferGeometry,T.MeshLambertMaterial>, local, previous: new T.Matrix4() };
      this.dynamic.add(batch);
    }
    this.syncBodies();
    this.contacts.refresh();
  }
  syncBodies() {
    for (const batch of this.dynamic) if (batch.syncBodies()) { this.roomCasterRevision++; this.stirred.add(batch); }
  }
  private readonly shadeFrom = new T.Vector3(Infinity, 0, 0);
  private stirred = new Set<Batch>();
  /** Before each picture, once the sun's map is where it belongs. `stirs`: something moved, and whether the map is to be drawn again for it now. */
  shades(from: Readonly<T.Vector3>, stirs: () => boolean) {
    if (!this.shadeFrom.equals(from)) {
      // Later the map itself is drawn again because it moved.
      const first = this.shadeFrom.x === Infinity;
      this.shadeFrom.copy(from);
      for (const batch of this.groups.values()) first ? this.stirred.add(batch) : batch.cast(this.shadeFrom);
      if (!first) this.stirred.clear();
    }
    if (this.stirred.size || this.gone) {
      let any = this.gone;
      for (const batch of this.stirred) if (batch.cast(this.shadeFrom)) any = true;
      if (any && !stirs()) return;
    }
    this.stirred.clear();
    this.gone = false;
  }
  private sample = new ViewSample();
  private moving = new Set<Batch>();
  // Preserve authored order across clients even if batches were built in a
  // different order. Missing support still reserves the track's slot.
  readonly tracks: (Motion | undefined)[] = [];
  restore(times: number[]) {
    if (times.length !== this.tracks.length) return;
    this.tracks.forEach((m, i) => {
      const t = m?.site.track;
      if (m && t && times[i] <= t.delay + t.duration) m.time = times[i];
    });
    this.animate(0, true, () => false);
  }
  /** Before merging by finish, while each part still has its own axes. */
  fixedParts(install: (matrix: T.Matrix4, part: T.Mesh) => void) {
    for (const batch of this.groups.values())
      for (const copy of batch.copies)
        if (!copy.body && !copy.motion && copy.pose?.solid === 1)
          for (const part of batch.parts.meshes) install(copy.matrix, part);
  }
  movingSurfaces(install: (motion: Motion, scale: number, meshes: T.InstancedMesh[]) => void) {
    for (const batch of this.moving)
      for (const copy of batch.copies)
        if (copy.motion && copy.pose?.solid) install(copy.motion, copy.pose.scale * 0.01, batch.fullGeometry);
  }
  animate(
    dt: number,
    playing: boolean,
    signal: (c: number) => boolean,
    selected?: Pose,
    preview?: number,
    send?: (channel: number, on: boolean) => void,
  ) {
    for (const batch of this.moving) if (batch.animate(dt, playing, signal, selected, preview, send)) { this.roomCasterRevision++; this.stirred.add(batch); }
  }
  pictures?: FarStudio;
  private assets:Asset[] = [];
  private optedIn = false;
  get picturesOn() { return this.optedIn; }
  // A display choice for this visit. Loading or streaming a recipe never makes it.
  setPictures(on:boolean) {
    if (typeof __forgeFar === "undefined" || !__forgeFar || this.optedIn===on) return;
    this.optedIn=on;
    for (const batch of this.groups.values()) batch.pictures(on);
    this.syncPictures();
    this.contacts.fade(0);
    this.sample.invalidate();
  }
  private syncPictures() {
    if (typeof __forgeFar === "undefined" || !__forgeFar) return;
    if (this.optedIn && this.assets.length) (this.pictures ??= new FarStudio(this.parent)).sync(this.assets);
    else { this.pictures?.dispose(); this.pictures=undefined; }
  }
  private readonly pool?:PlacedFinishes;
  constructor(private parent: T.Group, shared=questBudget) {
    // The optional billboard pass installs a per-batch fade shader.
    if(shared && (typeof __forgeFar==="undefined" || !__forgeFar))this.pool=new PlacedFinishes();
  }
  /** A kind was taken away: its shadow is to go with it. */
  private gone = false;
  viewer(eye: T.Vector3) {
    if (!this.groups.size || (!this.pictures && !this.sample.moved(eye))) return;
    this.pictures?.begin(eye);
    for (const [hash,batch] of this.groups) batch.viewer(eye,this.pictures,hash);
    if (this.pictures) {
      this.pictures.surface.finish();
      this.contacts.fade(this.pictures.least);
    }
  }
  private readonly dropped = new Set<string>();
  /** Takes one kind out of the scene now, and its shadow with it, for good: also where a placing that is under way still has it on its list. */
  drop(hash: string) {
    this.dropped.add(hash);
    const batch = this.groups.get(hash);
    if (!batch) return;
    batch.dispose();
    for (const list of [this.stirred, this.moving, this.dynamic]) (list as Set<unknown>).delete(batch);
    this.groups.delete(hash);
    this.roomCasterRevision++;
    this.gone = true;
  }
  prepare(assets: Asset[] = []) {
    if(this.previewDressing)assets=this.previewDressing(assets);
    const missing = assets.filter(a=>!this.groups.has(a.hash));
    return missing.length ? new PreparedModels(this.parent,missing,this.pool) : undefined;
  }
  apply(assets: Asset[] = [], ground: (x: number, z: number, from: number) => number | null, effects?: Site[], region = false, prepared?: PreparedModels) {
    for (const _ of this.placing(assets, ground, effects, region, prepared)) { /* all at once */ }
  }
  /** The same, one model after the other: each is whole when it pauses. */
  *placing(assets: Asset[] = [], ground: (x: number, z: number, from: number) => number | null, effects?: Site[], region = false, prepared?: PreparedModels) {
    if(this.previewDressing)assets=this.previewDressing(assets);
    // During a page swap, simulation batches are pinned by the scene.
    // Keep the original motions, collision references and live body matrices.
    if (!region) {
      this.dynamic.clear();
      this.moving.clear();
      this.tracks.length = 0;
    }
    this.sample.invalidate();
    if (typeof __forgeFar !== "undefined" && __forgeFar) {
      this.assets=assets;
      this.syncPictures();
    }
    for (const [hash, batch] of this.groups)
      if (!assets.some((a) => a.hash === hash)) {
        batch.dispose();
        this.stirred.delete(batch);
        this.groups.delete(hash);
        this.roomCasterRevision++;
        this.gone = true;
      }
    for (const a of assets) {
      if (this.dropped.has(a.hash)) continue;
      let batch = this.groups.get(a.hash);
      if (region && batch && (this.moving.has(batch) || this.dynamic.has(batch) ||
          a.poses.some(p => p.track) || effects?.some(e => e.studioFace?.hash === a.hash || e.studioBody?.hash === a.hash))) continue;
      if (!batch) {
        batch = prepared?.take(a.hash);
        if (!batch) {
          batch = new Batch(this.parent,this.pool);
          for (const _ of batch.build(a)) { /* synchronous editor */ }
        }
        if(this.receive)batch.receive(this.receive);
        if(this.optedIn)batch.pictures(true);
        this.groups.set(a.hash, batch);
      }
      if(quality.models)batch.interactive=!!effects?.some(e=>e.studioFace?.hash===a.hash || e.studioBody?.hash===a.hash);
      batch.copies.length = 0;
      for (const [slot,p] of a.poses.entries()) {
        const x = p.x / 1000,
          z = p.z / 1000;
        let y = ground(x, z, p.y / 1000 + 0.08);
        // A loose object over a void still has a physics slot. Fall from the authored height.
        if (y === null && effects?.some(e => e.studioBody?.hash === a.hash && e.studioBody.copy === slot)) y = p.y / 1000;
        if (y === null) {
          if (p.track) this.tracks.push(undefined);
          continue;
        }
        const m = new T.Matrix4().makeRotationY((p.yaw * Math.PI) / 180);
        m.scale(scale.setScalar(p.scale / 100)).setPosition(x, y + (p.liftMm ?? 0) / 1000, z);
        if (p.track) this.moving.add(batch);
        const motion = batch.add(m, p.scale / 100, slot, p);
        if (motion) this.tracks.push(motion);
      }
      batch.draw();
      this.roomCasterRevision++;
      this.stirred.add(batch);
      yield;
    }
    this.updateContacts(ground, effects);
    if (this.pictures) this.contacts.fade(0);
  }
  private updateContacts(ground: (x: number, z: number, from: number) => number | null, effects?: Site[]) {
    if (!this.groups.size && !this.contacts.active) return;
    const resting = Array.from(this.groups.values()).flatMap(batch => batch.copies
      .filter(c => !c.motion && !c.body && !effects?.some(e =>
        e.studioBody?.copy === c.slot && this.groups.get(e.studioBody.hash) === batch))
      .map(copy => ({ copy, feet: batch.feet, parts: batch.parts })));
    this.contacts.update(this.parent, resting, ground);
  }
}
const scale = new T.Vector3();
const tint = new T.Color();
