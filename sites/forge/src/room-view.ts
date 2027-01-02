// From inside a closed room, the land, the woods, the sea and the sky are seen only through its openings. What no door, window, passage
// or cut can show from where the visitor stands isn't sent to the graphics chip. Where that isn't certain, it is drawn as ever.
import { roomBeams } from "./beam.js";
import { quality } from "./quality-trials.js";
import { TerrainCover } from "./terrain-cover.js";
import { OutsideView } from "./outside-view.js";
import { OutsideWater } from "./outside-water.js";
import { WaterCells } from "./water-cells.js";
import type { Recipe } from "./voxel/recipe.js";
import { RoomWalls } from "./room-walls.js";
import { mirrorLimit } from "./mirror-exits.js";
import { waterWindows } from "./water-windows.js";
import type { Bank } from "./mirror-capture.js";
import { pageAddress } from "./address.js";
import * as T from "three";
import { viewCentre } from "./editor-eye.js";
import { envelope } from "./voxel/storeys.js";
import { TerrainMesh, ViewInstances, worldBounds } from "./visibility.js";
import type { Blockout } from "./blockout.js";

type Axis = "x" | "y" | "z";
const axes = ["x", "y", "z"] as const;
type Walls = Blockout["roomGeometry"];
/** A hole in one side of a room, as a rectangle. */
export type Hole = { axis: Axis; far: boolean; min: T.Vector3; max: T.Vector3; /** The room behind it: undefined until asked for, null for the open. */ throat?: Hole; next?: Cell | null };
/** A room as a box, a little way into its walls, and every hole in the box. Whoever looks out of it looks through one of them. */
export type Cell = { box: T.Box3; /** Top of its floor. */ floor: number; holes: Hole[]; deck?: { at: number; gaps: Hole[] }; block: number; outer?: Cell };
/** What can be seen through one opening: inside all of the planes and, where another closed room lies behind it, touching that room. */
type Region = { planes: T.Vector4[]; room?: Cell };

/** Metres behind the inner face where a side is looked at: the first that is closed, for niches and grooves aren't holes. */
const depths = [.02, .05, .1, .15, .2, .25];
/** Room around an opening, so that both eyes and a step to the side see nothing arrive late. */
const spare = .1, turn = .15;
/** Rooms in a row that are looked through. What lies behind more of them is drawn. */
const deep = 3;
const identity=new T.Matrix4();
/** Milliseconds a picture may spend on finding out what stands in a room. The rest is drawn, and its turn comes with the next. */
const budget = .5;

type Rect = readonly [number, number, number, number];
/** The parts of a rectangle that none of the others covers, each in one piece with what it touches. */
export function uncovered([u0, v0, u1, v1]: Rect, by: readonly Rect[]): Rect[] {
  const some = by.filter((r) => r[0] < u1 && r[2] > u0 && r[1] < v1 && r[3] > v0);
  // To the millimetre, as rooms are built: two parts side by side leave no slit.
  const mm = (n: number, a: number, b: number) => Math.round(Math.min(b, Math.max(a, n)) * 1000);
  const ups = some.map((r) => [mm(r[0], u0, u1), mm(r[1], v0, v1), mm(r[2], u0, u1), mm(r[3], v0, v1)] as const);
  const cuts = (a: number, b: number, k: 0 | 1) => [...new Set([mm(a, a, b), mm(b, a, b), ...ups.flatMap((r) => [r[k], r[k + 2]!])])].sort((x, y) => x - y);
  const U = cuts(u0, u1, 0), V = cuts(v0, v1, 1), us = U.map((n) => n / 1000), vs = V.map((n) => n / 1000), nu = us.length - 1, nv = vs.length - 1, open = new Uint8Array(nu * nv).fill(1);
  const iu = new Map(U.map((n, i) => [n, i])), iv = new Map(V.map((n, i) => [n, i]));
  for (const r of ups) for (let j = iv.get(r[1])!, end = iv.get(r[3])!, from = iu.get(r[0])!, to = iu.get(r[2])!; j < end; j++) open.fill(0, j * nu + from, j * nu + to);
  const out: Rect[] = [];
  for (let k = 0; k < open.length; k++) if (open[k]) {
    const one = [Infinity, Infinity, -Infinity, -Infinity] as [number, number, number, number], todo = [k];
    open[k] = 0;
    while (todo.length) {
      const c = todo.pop()!, i = c % nu, j = (c - i) / nu;
      one[0] = Math.min(one[0], us[i]!); one[1] = Math.min(one[1], vs[j]!); one[2] = Math.max(one[2], us[i + 1]!); one[3] = Math.max(one[3], vs[j + 1]!);
      for (const [x, y] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]] as const) if (x >= 0 && y >= 0 && x < nu && y < nv && open[y * nu + x]) { open[y * nu + x] = 0; todo.push(y * nu + x); }
    }
    out.push(one);
  }
  return out;
}

/** Whether a frame stands square to the axes, so that its boxes stay boxes. */
const square = (m: T.Matrix4) => [0, 1, 2, 4, 5, 6, 8, 9, 10].every((i) => { const n = Math.abs(m.elements[i]!); return n < 1e-6 || Math.abs(n - 1) < 1e-6; });

/** The rooms of a world and their holes, each worked out when somebody first stands in it. Made anew with every change of the walls. */
export class Rooms {
  private readonly cells = new Map<number, Cell>();
  private sliders?: Walls["parts"];
  get leaves() { return this.sliders ??= this.walls.parts.filter(p => p.sliding); }
  /** How many rooms may still be worked out for this picture. Behind an opening whose room has to wait, all of the world is drawn. */
  may = Infinity;
  constructor(readonly walls: Walls, private readonly blocks: Blockout["state"]["blocks"]) {}
  /** The air of a room between its walls, in its own frame. Only a room with a roof and straight walls has one. */
  private air(i: number) {
    const b = this.blocks[i];
    if (!b || b.type !== "room" || b.sketch) return;
    const { x, y, z, w, h, d, thickness: t } = envelope(b);
    return new T.Box3(new T.Vector3(x + t, y, z + t).divideScalar(1000), new T.Vector3(x + w - t, y + h, z + d - t).divideScalar(1000));
  }
  /** Every part that stays where it is and hides what is behind it, in the frame of a room, as far as it stands square to it. */
  private solids(frame: number, near: T.Box3) {
    const { parts, plans } = this.walls, into = plans[frame]!.inverse, m = new T.Matrix4(), out: T.Box3[] = [];
    const reach = near.clone().applyMatrix4(plans[frame]!.matrix).expandByScalar(.01);
    for (const plan of plans) {
      if (!plan.bounds.intersectsBox(reach) || !square(m.multiplyMatrices(into, plan.matrix))) continue;
      for (let i = plan.start; i < plan.end; i++) {
        const p = parts[i]!;
        // A door counts as open, trim may be left out of the picture, and a flight of stairs isn't the box around it.
        // What stands around an arch (`plan.shapes`) isn't asked: its whole box counts as open, so nothing is missing.
        if (!p.sliding && !p.detail && !p.optional && !p.ramp && !p.stringer) out.push(p.box.clone().applyMatrix4(m));
      }
    }
    return out;
  }
  private cell(frame: number, block: number, air: T.Box3, from?: Hole): Cell {
    const box = air.clone(), solids = this.solids(frame, air.clone().expandByScalar(.4)), sides: { axis: Axis; far: boolean; at: number }[] = [];
    const cover = (axis: Axis, at: number, b: T.Box3) => {
      const [u, v] = axes.filter((a) => a !== axis) as [Axis, Axis];
      return uncovered([b.min[u], b.min[v], b.max[u], b.max[v]], solids.filter((s) => s.min[axis] < at - .001 && s.max[axis] > at + .001).map((s) => [s.min[u], s.min[v], s.max[u], s.max[v]]));
    };
    for (const axis of axes) for (const far of [false, true]) {
      if (from && axis === from.axis && far !== from.far) { box[far ? "max" : "min"][axis] = (from.far ? from.max : from.min)[axis]; continue; }
      const face = air[far ? "max" : "min"][axis];
      let at = face, least = Infinity;
      for (const n of depths) {
        const here = face + (far ? n : -n), left = cover(axis, here, air).reduce((sum, r) => sum + (r[2] - r[0]) * (r[3] - r[1]), 0);
        if (left < least - 1e-6) { least = left; at = here; }
        if (!left) break;
      }
      sides.push({ axis, far, at });
      box[far ? "max" : "min"][axis] = at;
    }
    const openings = ({ axis, far, at }: typeof sides[number], bounds=box) => {
      const [u, v] = axes.filter((a) => a !== axis) as [Axis, Axis];
      return cover(axis, at, bounds).map((r): Hole => {
        const min = new T.Vector3(), max = new T.Vector3();
        min[axis] = max[axis] = at; min[u] = r[0]; min[v] = r[1]; max[u] = r[2]; max[v] = r[3];
        return { axis, far, min, max };
      });
    };
    const holes = sides.flatMap(s=>openings(s));
    // A floor cut can lead to a narrower shaft before the next room.
    // Require continuous solid sides down to the second cross section.
    // A gap between storeys beyond that collar is not an open skylight.
    for(const h of holes)if(h.axis==="y"&&!h.far){
      const shaft=new T.Box3(h.min.clone(),h.max.clone());
      // Test just inside the underside of the thinnest adjoining slab.
      let bottom=-Infinity;
      for(const s of solids)if(s.min.y<h.min.y-.02&&s.max.y>=h.min.y&&
          s.max.x>=h.min.x&&s.min.x<=h.max.x&&s.max.z>=h.min.z&&s.min.z<=h.max.z)
        bottom=Math.max(bottom,s.min.y);
      if(!Number.isFinite(bottom))continue;
      shaft.min.y=bottom+.006;
      shaft.min.x-=.012;shaft.min.z-=.012;
      shaft.max.x+=.012;shaft.max.z+=.012;
      if((["x","z"] as const).every(a=>!cover(a,shaft.min[a],shaft).length&&!cover(a,shaft.max[a],shaft).length)){
        const min=shaft.min,max=shaft.max;
        max.y=min.y;
        h.throat={axis:"y",far:false,min,max};
      }
    }
    // A cellar shares the room's envelope. Look through the actual stair cut
    // in the intervening slab, including any space beside a connecting door.
    const host = this.blocks[block]!;
    if (host.floors?.below) {
      const at = new T.Vector3(0, host.y / 1000 - .05, 0)
        .applyMatrix4(this.walls.plans[block]!.matrix).applyMatrix4(this.walls.plans[frame]!.inverse).y;
      return { box, floor: air.min.y, holes, block, deck: { at, gaps: openings({ axis: "y", far: false, at }) } };
    }
    // An oblique view can reach the inside of a deep window but no farther.
    // Check a second closed surface, including all six faces and their corners.
    // Don't assume the jambs are continuous between the two cross sections.
    let outer:Cell|undefined;
    if(frame===block&&host.roof&&!host.floors&&host.thickness>=100&&holes.length){
      const d=Math.min(.25,host.thickness/1000-.035);
      const shell=air.clone().expandByVector(new T.Vector3(d,.02,d)).union(box);
      const exits=sides.flatMap(({axis,far})=>openings({axis,far,at:(far?shell.max:shell.min)[axis]},shell));
      shell.expandByScalar(.005);
      outer={box:shell,floor:shell.min.y-.01,holes:exits,block};
    }
    return { box, floor: air.min.y, holes, block, outer };
  }
  /** The room whose air this point is in, by at least the width of a hand. The point is in the frame of the walls. */
  at(eye: T.Vector3, last = -1): Cell | undefined {
    const { plans } = this.walls, p = new T.Vector3();
    const inside = (i: number) => {
      if (!plans[i]?.bounds.containsPoint(eye)) return false;
      const air = this.air(i);
      return !!air && air.expandByScalar(-spare).containsPoint(p.copy(eye).applyMatrix4(plans[i]!.inverse));
    };
    const i = inside(last) ? last : plans.findIndex((_, i) => inside(i));
    if (i < 0) return;
    return this.room(i);
  }
  room(i:number) {
    const known = this.cells.get(i);
    if (known || this.may < 1) return known;
    const air = this.air(i);
    if (!air) return;
    this.may--;
    const cell = this.cell(i, i, air);
    this.cells.set(i, cell);
    return cell;
  }
  /** The closed room that a hole opens into, in the frame of the first one, or null for the open. */
  behind(frame: number, hole: Hole): Cell | null {
    if (hole.next !== undefined) return hole.next;
    const { plans } = this.walls, into = plans[frame]!.inverse, m = new T.Matrix4(), at = hole.min[hole.axis], [u, v] = axes.filter((a) => a !== hole.axis) as [Axis, Axis];
    for (let i = 0; i < plans.length; i++) {
      const air = i === frame ? undefined : this.air(i);
      if (!air || !square(m.multiplyMatrices(into, plans[i]!.matrix))) continue;
      air.applyMatrix4(m);
      const gap = hole.far ? air.min[hole.axis] - at : at - air.max[hole.axis];
      if (gap < 0 || gap > 1) continue;
      // Whoever comes through the hole is then in that room, wherever they came through it. The floor's own edge may lie a little lower.
      if (hole.min[u] < air.min[u] - .021 || hole.max[u] > air.max[u] + .021 || hole.min[v] < air.min[v] - .021 || hole.max[v] > air.max[v] + .021) continue;
      if (this.may < 1) return null;
      this.may--;
      return (hole.next = this.cell(frame, i, air, hole));
    }
    return (hole.next = null);
  }
}

/** The four sides of what is seen through a rectangle, and the rectangle's own plane. */
function through(eye: T.Vector3, h: Hole, pad=spare): T.Vector4[] {
  const a = h.axis, at = h.min[a], s = h.far ? 1 : -1, reach = Math.max(.02, s * (at - eye[a])), out: T.Vector4[] = [], plane = (n: Record<Axis, number>, c: number) => out.push(new T.Vector4(n.x, n.y, n.z, c));
  for (const u of axes) if (u !== a) for (const [edge, side] of [[h.max[u] + pad, 1], [h.min[u] - pad, -1]] as const) {
    const n = { x: 0, y: 0, z: 0 };
    n[a] = side * s * (edge - eye[u]); n[u] = -side * reach;
    plane(n, -n[a] * eye[a] - n[u] * eye[u]);
  }
  const n = { x: 0, y: 0, z: 0 };
  n[a] = s;
  plane(n, -s * at + .01);
  return out;
}
const beyond = ({ min, max }: T.Box3, planes: readonly T.Vector4[]) => {
  for (const p of planes) if (p.x * (p.x > 0 ? max.x : min.x) + p.y * (p.y > 0 ? max.y : min.y) + p.z * (p.z > 0 ? max.z : min.z) + p.w < 0) return true;
  return false;
};

/** All that the openings of a room show from one place, in the direction one looks. */
export function regions(rooms: Rooms, cell: Cell, eye: T.Vector3, looksAt: (hole: T.Box3) => boolean, eyes?:readonly T.Vector3[], lead=turn) {
  const out: Region[] = [], frame = cell.block, box = new T.Box3();
  const walk = (from: Cell, planes: T.Vector4[], passed: number[], shaft?:Hole) => {
    for (const h of from.holes) {
      box.set(h.min, h.max);
      if(shaft&&eyes&&eyes.length&&h.axis!=="y"&&
          (h.max[h.axis]<shaft.min[h.axis]||h.min[h.axis]>shaft.max[h.axis])&&
          eyes.every(e=>e.y>shaft.min.y+.5&&beyond(box,through(e,shaft,.01))))continue;
      if (beyond(box.expandByScalar(spare), planes)) continue;
      if (!looksAt(box.expandByScalar(lead * box.distanceToPoint(eye)))) continue;
      const next = rooms.behind(frame, h), all = [...planes, ...through(eye, h)];
      if (!next || passed.includes(next.block) || passed.length >= deep) { out.push({ planes: all }); continue; }
      out.push({ planes: all, room: next });
      walk(next, all, [...passed, next.block],h.throat);
    }
  };
  walk(cell, [], [cell.block]);
  return out;
}

/** What is known of a thing until its shape or its place changes: its bounds in the frame of the room, and which rooms it stands in. */
type Known = { cell: Cell; geometry: T.BufferGeometry; shape: number; count: number; at: T.Matrix4; box: T.Box3; on: Map<Cell, boolean> };
/** Goes up with every change of the corners or of the copies. */
const shape = (o: T.Mesh) => o instanceof ViewInstances ? o.instanceMatrix.version : (o.geometry.getAttribute("position") as T.BufferAttribute).version + (o.geometry.index?.version ?? 0);

/** What surrounds the visitor on all sides, however large it is drawn. */
const sky = /^forge-(daylight|skybox)$/, sea = /^forge-(water|ocean|sea)$/;

/** Ours alone: `outside=all` in the address draws everything again. Where something is missing from a picture, one look with it tells whether this is why. */
export const drawsAll = (search = pageAddress()?.search ?? "") => new URLSearchParams(search).get("outside") === "all";

export class RoomView {
  /** Off: everything is sent as before. */
  enabled = !drawsAll();
  /** How many things the last picture left out, and in which room the visitor stands. */
  readonly stats = { left: 0, room: -1, openings: 0 };
  wallsOnce=true;
  outerTerrain=true;
  fromOutside=true;
  get preparing(){
    return this.wallsOnce&&this.surface.preparing ||
      this.fromOutside&&!this.enclosing&&(this.outside?.preparing||this.wallsOnce&&this.outsideWater.preparing);
  }
  private readonly outsideWater=new OutsideWater();
  private readonly surface=new WaterCells();
  private readonly batches=new RoomWalls();
  private rooms?: Rooms;
  private outside?: OutsideView;
  private readonly terrain=new TerrainCover();
  private mirrorView?:OutsideView;
  private readonly mirrorLand=new TerrainCover();
  private readonly hidden: T.Object3D[] = [];
  /** What the chip has had once. The first time something is sent as ever, so that a glance at the window doesn't bring all of it at once. */
  private readonly sent = new WeakMap<T.BufferGeometry, T.Material | T.Material[]>();
  private readonly known = new WeakMap<T.Mesh, Known>();
  private until = 0;
  private readonly eye = new T.Vector3();
  private readonly into = new T.Matrix4();
  private readonly from = new T.Matrix4();
  private readonly corner = new T.Vector3();
  private readonly m = new T.Matrix4();
  private readonly box = new T.Box3();
  private readonly view = new T.Frustum();
  private readonly views = new T.FrustumArray();
  private readonly each:T.Frustum[]=[];
  private passes?: T.WebGLRenderer["shadowMap"];

  /** Once per picture for the eyes, when all else is settled. `scene`: where the sky hangs; `model`: the world. */
  begin(renderer: T.WebGLRenderer, scene: T.Object3D, model: T.Object3D, camera: T.Camera, b: Pick<Blockout, "roomGeometry" | "state" | "solidRoomWalls" | "groundCutaway"> & Partial<Pick<Blockout,"roomBatches"|"water">>, drawing?:Recipe) {
    this.end();
    this.stats.left = this.stats.openings = 0;
    this.stats.room = -1;
    this.enclosing = undefined;
    if (!this.enabled || b.groundCutaway) return;
    const source=b.water?.stillSheet?.geometry;
    if(this.wallsOnce && drawing && b.water?.stillSheet){
      this.restoreBeforeShadows(renderer);
      this.surface.begin(b.water.stillSheet,drawing,b.water.stillLift,model,camera,renderer);
    }
    if(!b.solidRoomWalls)return;
    const walls = b.roomGeometry;
    if (this.rooms?.walls.parts !== walls.parts || this.rooms.walls.plans !== walls.plans) {
      this.rooms = new Rooms(walls, b.state.blocks);
      this.outside = new OutsideView(this.rooms);
      this.mirrorView = new OutsideView(this.rooms);
    }
    // One a picture, so that a step through a door doesn't stutter.
    this.rooms.may = 1;
    viewCentre(camera, this.eye);
    const cell = this.rooms.at(this.eye.applyMatrix4(this.into.copy(model.matrixWorld).invert()), this.last);
    this.last = cell?.block ?? -1;
    this.enclosing = cell;
    if(!cell){
      if(this.fromOutside&&this.outside){
        const eyes=camera instanceof T.ArrayCamera?camera.cameras:[camera];
        if(this.outside.begin(eyes,this.into)){
          this.restoreBeforeShadows(renderer);
          this.outside.pixels(renderer,eyes);
          const opaque=drawing&&eyes.every(e=>e.layers.isEnabled(0))&&
            !renderer.clippingPlanes?.length&&!renderer.localClippingEnabled&&!(scene as T.Scene).overrideMaterial;
          const beams=quality.dust && roomBeams.get(model);
          if(beams&&eyes.every(e=>e.layers.isEnabled(0))&&!renderer.clippingPlanes?.length&&
              !renderer.localClippingEnabled&&!(scene as T.Scene).overrideMaterial){
            for(const beam of beams)if(beam.group.visible&&this.outside.omitVolume(beam.bounds)){
              this.hidden.push(beam.group);beam.group.visible=false;
            }
          }
          let land:boolean|undefined;
          for(const o of model.children)if(o.visible){
            if(o instanceof TerrainMesh){
              if(opaque&&this.outside.omitLand(o)){o.visible=false;this.hidden.push(o);continue;}
              land??=this.terrain.begin(drawing,this.eye);
              if(!land||!this.terrain.omit(o))continue;
            }else if(!(o instanceof ViewInstances)||!o.name.startsWith("forge-object-")||!this.outside.omit(o))continue;
            o.visible=false;this.hidden.push(o);
          }
        }
      }
      if(this.wallsOnce&&this.fromOutside&&drawing&&source&&!this.surface.preparing&&b.water?.stillSheet){
        const eyes=camera instanceof T.ArrayCamera?camera.cameras:[camera];
        const view=camera instanceof T.ArrayCamera?this.views.setFromArrayCamera(camera):
          this.view.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera.coordinateSystem,camera.reversedDepth);
        const sheet=b.water.stillSheet;
        this.outsideWater.prepare(drawing,sheet,b.water.stillLevel,b.water.mirrorRise-.056,walls,source);
        if(this.outsideWater.hidden(model,eyes,view)){
          this.hidden.push(sheet);sheet.visible=false;
        }
      }else if(this.fromOutside)this.outsideWater.prepare(undefined,undefined,undefined,0);
      this.stats.left=this.hidden.length;
      return;
    }
    this.restoreBeforeShadows(renderer);
    const plan = walls.plans[cell.block]!, view = (camera as T.ArrayCamera).isArrayCamera ? this.views.setFromArrayCamera(camera as T.ArrayCamera)
      : this.view.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    this.eye.applyMatrix4(plan.inverse);
    this.from.multiplyMatrices(model.matrixWorld, plan.matrix);
    const shaftEyes=this.fromOutside&&cell.holes.some(h=>h.throat)?
      (camera instanceof T.ArrayCamera?camera.cameras:[camera]).map(e=>new T.Vector3().setFromMatrixPosition(e.matrixWorld).applyMatrix4(this.into).applyMatrix4(plan.inverse)):undefined;
    // The current eye frusta already include stereo separation. Keep the
    // 10 cm opening margin and a small lead for turns at distant windows.
    const seen = regions(this.rooms, cell, this.eye, (h) => view.intersectsBox(this.box.copy(h).applyMatrix4(this.from)),shaftEyes,this.fromOutside ? .03 : turn), open = seen.some((r) => !r.room);
    const limit=this.outerTerrain&&open&&cell.outer&&camera instanceof T.ArrayCamera&&
      !renderer.clippingPlanes?.length&&!renderer.localClippingEnabled&&!(scene as T.Scene).overrideMaterial&&
      this.insideShell(cell.outer,camera,view)?cell.outer:undefined;
    this.stats.room = cell.block;
    this.stats.openings = seen.length;
    this.until = performance.now() + budget;
    const leave = (o: T.Mesh) => {
      if (this.sent.get(o.geometry) !== o.material) { if (!o.frustumCulled || o.intersectsFrustum(view)) this.sent.set(o.geometry, o.material); return; }
      o.visible = false;
      this.hidden.push(o);
    };
    for (const home of [scene, model]) for (const o of home.children as T.Mesh[]) {
      if (!o.visible || !o.isMesh || o.children.length) continue;
      if (sky.test(o.name)) { if (!open) leave(o); }
      // All else has its place in the world. Whatever hangs beside it is drawn.
      else if (home !== model) continue;
      else if (o instanceof TerrainMesh) {
        if (!((o.userData.members as T.Mesh[] | undefined) ?? [o]).some((m)=>this.shows(m,cell,seen)&&
            (!limit||this.touches(m,this.look(m,cell),limit))))leave(o);
      }
      else if (o instanceof ViewInstances) { if (o.frustumCulled && !this.shows(o, cell, seen)) leave(o); }
      else if (!open && sea.test(o.name) && !this.reaches(o, cell)) leave(o);
    }
    // Test the hull inside the room, including dust drift, against the
    // actual apertures. Both eyes and their near planes must be safely
    // inside. Never clip the pool of light cast on the walls.
    const beams=quality.dust && roomBeams.get(model);
    if(beams && !renderer.clippingPlanes?.length && !renderer.localClippingEnabled && !(scene as T.Scene).overrideMaterial){
      const eyes=camera instanceof T.ArrayCamera?camera.cameras:[camera];
      const safe=this.box.copy(cell.box).expandByScalar(-spare),at=this.corner;
      const into=this.m.copy(this.from).invert();
      if(eyes.length && eyes.every(e=>e instanceof T.PerspectiveCamera && e.layers.isEnabled(0) &&
          e.near*into.getMaxScaleOnAxis()<=spare &&
          safe.containsPoint(at.setFromMatrixPosition(e.matrixWorld).applyMatrix4(into)) &&
          at.distanceTo(this.eye)<spare)){
        for(const beam of beams){
          if(!beam.group.visible)continue;
          const bounds=this.box.copy(beam.bounds).expandByScalar(.12).applyMatrix4(plan.inverse);
          if(cell.box.intersectsBox(bounds)||seen.some(r=>!beyond(bounds,r.planes)))continue;
          beam.group.visible=false;this.hidden.push(beam.group);
        }
      }
    }
    if(this.wallsOnce){
      const eyes=camera instanceof T.ArrayCamera?camera.cameras:[camera];
      const batch=b.roomBatches;
      // Both eyes must be safely inside the same envelope, and close
      // enough for the shared opening margin used by regions().
      this.into.copy(this.from).invert();
      const safe=this.box.copy(cell.box).expandByScalar(-spare);
      const at=new T.Vector3();
      if(batch && eyes.every(e=>e instanceof T.PerspectiveCamera &&
          e.near*this.into.getMaxScaleOnAxis()<=spare &&
          safe.containsPoint(at.setFromMatrixPosition(e.matrixWorld).applyMatrix4(this.into)) &&
          at.distanceTo(this.eye)<spare)){
        const shows=(bounds:T.Box3)=>seen.some(r=>(!r.room||r.room.box.intersectsBox(bounds))&&!beyond(bounds,r.planes));
        const take=(mesh:T.InstancedMesh)=>this.batches.take(mesh,plan.inverse,cell.box,shows);
        batch.near.beforeCaps(take(batch.cap),take(batch.boxes),take(batch.near.mesh));
      }
      const water=b.water;
      if(water?.stillLevel!==undefined&&!water.submerged){
        const sheet=model.children.find(o=>o.visible&&o.name==="forge-water");
        if(sheet instanceof T.Mesh && sheet.matrix.equals(identity)){
          if(!sheet.geometry.boundingBox)sheet.geometry.computeBoundingBox();
          const bounds=sheet.geometry.boundingBox;
          if(bounds&&!bounds.isEmpty()){
            this.rooms.may=1;
            const window=waterWindows(this.rooms,cell,model,eyes,bounds,water.mirrorRise);
            if(window&&!window.pieces.some(p=>p.length))leave(sheet);
          }
        }
      }
    }
    this.stats.left = this.hidden.length;
  }
  // Reflected cameras already live in model coordinates. Only a wall
  // entirely above the clip plane can occlude a reflected object.
  mirrorObjects(eyes:T.Camera[],b:Blockout,level:number,drawing?:Recipe){
    const rooms=this.rooms,view=this.mirrorView;
    if(!this.enabled||!this.fromOutside||!rooms||!view||b.groundCutaway||!b.solidRoomWalls)return;
    const walls=b.roomGeometry;
    if(rooms.walls.parts!==walls.parts||rooms.walls.plans!==walls.plans)return;
    rooms.may=1;
    if(!view.begin(eyes,identity,level))return;
    this.eye.setFromMatrixPosition(eyes[0]!.matrixWorld);
    if(eyes.length>1)this.eye.lerp(this.box.min.setFromMatrixPosition(eyes[1]!.matrixWorld),.5);
    let land:boolean|undefined;
    return (m:T.Mesh,terrain:boolean)=>{
      if(!terrain)return m instanceof ViewInstances&&view.omit(m);
      land??=this.mirrorLand.begin(drawing,this.eye,level);
      return land&&this.mirrorLand.omit(m);
    };
  }
  private last = -1;
  private enclosing?: Cell;
  // The flooded fragment shader only keeps rays crossing the still water
  // inside bankRoom. From there a ray reaching outside must exit through
  // one of this room's actual openings above the clip, in that same eye.
  floodedLand(eyes:T.Camera[],b:Blockout,level:number,views?:readonly T.Frustum[]){
    const cell=this.enclosing, rooms=this.rooms;
    if(!this.enabled||!cell||!rooms||!b.solidRoomWalls||b.groundCutaway||!eyes.length)return;
    const walls=b.roomGeometry;
    if(rooms.walls.parts!==walls.parts||rooms.walls.plans!==walls.plans||
       !walls.plans[cell.block]!.matrix.equals(identity))return;
    const {waterRoom,waterRoof}=b.water.lamps.uniforms;
    const {x,y,z,w}=waterRoom.value,t=waterRoof.value.z;
    const min=new T.Vector3(x+t,level,y+t),max=new T.Vector3(z-t,level,w-t);
    const bank=new T.Box3(min,max),bounds=cell.box.clone().expandByScalar(.02);
    if(bank.isEmpty()||!cell.box.clone().expandByScalar(-.005).containsBox(bank))return;
    const holes=cell.holes.filter(h=>h.max.y>=level-.02);
    const gates:{water:T.Vector4[];exits:{visible:boolean;planes:T.Vector4[]}[]}[]=[];
    const opening=new T.Box3();
    for(const [i,camera] of eyes.entries()){
      const eye=new T.Vector3().setFromMatrixPosition(camera.matrixWorld);
      const p=camera.projectionMatrix.elements;
      // Even the nearest wall must be beyond the mirror's near clip.
      const diagonal=Math.hypot(1,(1+Math.abs(p[8]))/p[0],(1+Math.abs(p[9]))/p[5]);
      if(p[11]!==-1||level-eye.y<.05+diagonal*Math.abs(p[14]/(p[10]-1))||
         eye.x<min.x+.02||eye.x>max.x-.02||eye.z<min.z+.02||eye.z>max.z-.02)return;
      // A tile can span both the doorway behind us and the view ahead.
      // Test the passage itself against this eye's padded reflection.
      const exits=holes.map(h=>({planes:through(eye,h),
        visible:!views?.[i]||views[i].intersectsBox(opening.set(h.min,h.max).expandByScalar(spare))}));
      gates.push({water:through(eye,{axis:"y",far:true,min,max},.02),exits});
    }
    const keep=(box:T.Box3,allDirections=false)=>bounds.intersectsBox(box) ||
      gates.some(g=>!beyond(box,g.water)&&g.exits.some(exit=>(allDirections||exit.visible)&&!beyond(box,exit.planes)));
    return Object.assign(keep,{limit:views?mirrorLimit(rooms,cell,holes,eyes,level):undefined});
  }
  /** The mirror runs before begin(). Reuse only the shape, never last
   * frame's pose, door positions or visibility. Unknown means draw in full. */
  mirrorWindows(model: T.Group, eyes: T.Camera[], b: Blockout, bank: Bank, drawing?:Recipe) {
    const cell = this.enclosing, rooms = this.rooms;
    if (!this.enabled || !rooms || b.groundCutaway || !b.solidRoomWalls) return;
    const walls = b.roomGeometry;
    if (rooms.walls.parts !== walls.parts || rooms.walls.plans !== walls.plans) return;
    if(!cell){
      if(!this.fromOutside||!this.wallsOnce||!this.outsideWater.current(drawing,b.water,walls))return;
      // Each eye's view once, not once more for every patch that is asked about.
      const views=eyes.map((e,i)=>(this.each[i]??=new T.Frustum()).setFromProjectionMatrix(this.m.multiplyMatrices(e.projectionMatrix,e.matrixWorldInverse),e.coordinateSystem,e.reversedDepth));
      if(this.outsideWater.hidden(model,eyes,{intersectsBox:box=>views.some(v=>v.intersectsBox(box))},bank))return {pieces:eyes.map(()=>[]),rise:b.water.mirrorRise};
      return;
    }
    rooms.may = 1;
    return waterWindows(rooms, cell, model, eyes, bank, b.water.mirrorRise);
  }
  end() {
    this.surface.end();
    this.batches.restore();
    for (const o of this.hidden) o.visible = true;
    this.hidden.length = 0;
  }
  /** three has its list of what to draw before it turns to the shadows: from there on everything is back, for them and whatever else asks. */
  private restoreBeforeShadows(renderer: T.WebGLRenderer) {
    const { shadowMap } = renderer;
    if (this.passes === shadowMap) return;
    this.passes = shadowMap;
    const render = shadowMap.render;
    shadowMap.render = (...args) => { this.end(); render.apply(shadowMap, args); };
  }
  // If any near corner is outside, the eye could be clipping through the wall.
  // Keep the ordinary view in that case, and if either eye can see any exit.
  private insideShell(shell:Cell,camera:T.ArrayCamera,view:T.Frustum|T.FrustumArray){
    for(const h of shell.holes)if(view.intersectsBox(this.box.set(h.min,h.max).expandByScalar(.03).applyMatrix4(this.from)))return false;
    const inverse=this.m.copy(this.from).invert(), p=this.corner;
    // Undo the five millimetres kept for terrain, then stay another ten inside.
    this.box.copy(shell.box).expandByScalar(-.015);
    for(const e of camera.cameras){
      if(!(e instanceof T.PerspectiveCamera)||!e.layers.isEnabled(0)||e.reversedDepth||e.coordinateSystem!==T.WebGLCoordinateSystem)return false;
      if(!this.box.containsPoint(p.setFromMatrixPosition(e.matrixWorld).applyMatrix4(inverse)))return false;
      for(let x=-1;x<=1;x+=2)for(let y=-1;y<=1;y+=2)
        if(!this.box.containsPoint(p.set(x,y,-1).unproject(e).applyMatrix4(inverse)))return false;
    }
    return camera.cameras.length>0;
  }
  private look(o: T.Mesh, cell: Cell): Known {
    const old = this.known.get(o), count = o instanceof ViewInstances ? o.count : 0;
    if (old && old.cell === cell && old.geometry === o.geometry && old.shape === shape(o) && old.count === count && old.at.equals(o.matrix)) return old;
    // Room and thing both stand in the world, which may itself shift under the visitor. That changes nothing between them.
    const m = this.m.multiplyMatrices(this.rooms!.walls.plans[cell.block]!.inverse, o.matrix), g = o.geometry, box = new T.Box3();
    if (o instanceof ViewInstances) { if (!o.boundingSphere) o.computeBoundingSphere(); o.boundingSphere!.getBoundingBox(box).applyMatrix4(m); }
    else { if (!g.boundingBox) g.computeBoundingBox(); worldBounds(box, g.boundingBox!, m); }
    const now = { cell, geometry: g, shape: shape(o), count, at: o.matrix.clone(), box, on: new Map<Cell, boolean>() };
    this.known.set(o, now);
    return now;
  }
  /** Water that may stand in the room itself, waves and all. */
  private reaches(o: T.Mesh, cell: Cell) {
    this.box.copy(this.look(o, cell).box);
    this.box.min.y -= 3; this.box.max.y += 3;
    return this.box.intersectsBox(cell.box);
  }
  private shows(o: T.Mesh, cell: Cell, seen: readonly Region[]) {
    const known = this.look(o, cell), { box } = known;
    if (this.touches(o, known, cell)) return true;
    for (const r of seen) {
      // Only the portion in that room could show through its entrance.
      // A tall chunk beside a shaft may meet every plane with different
      // corners, none of which are below the slab.
      const part=this.fromOutside&&r.room&&!(o instanceof ViewInstances)?this.box.copy(box).intersect(r.room.box):box;
      if(!part.isEmpty()&&!beyond(part,r.planes)&&(!r.room||this.touches(o,known,r.room)))return true;
    }
    return false;
  }
  /** Whether any of it stands in a room, and not only around it or below its floor. */
  private touches(o: T.Mesh, { box, on: rooms, cell }: Known, room: Cell): boolean {
    if (!box.intersectsBox(room.box)) return false;
    const known = rooms.get(room);
    if (known !== undefined) return known;
    if (performance.now() > this.until) return true;
    const { min, max } = room.box, floor = room.floor + .002, m = this.m.multiplyMatrices(this.rooms!.walls.plans[cell.block]!.inverse, o.matrix), e = m.elements;
    let on = false;
    if (o instanceof ViewInstances) on = o.some((s) => room.box.intersectsSphere(s.applyMatrix4(m)));
    else {
      const at = o.geometry.getAttribute("position"), index = o.geometry.index, p = at.array, n = index?.count ?? at.count, low = [0, 0, 0], high = [0, 0, 0];
      for (let i = 0; i < n && !on; i += 3) {
        for (let k = 0; k < 3; k++) {
          const v = 3 * (index ? index.array[i + k]! : i + k), x = p[v]!, y = p[v + 1]!, z = p[v + 2]!;
          for (let a = 0; a < 3; a++) { const c = e[a]! * x + e[4 + a]! * y + e[8 + a]! * z + e[12 + a]!; if (!k || c < low[a]!) low[a] = c; if (!k || c > high[a]!) high[a] = c; }
        }
        on = high[1]! > floor && low[1]! < max.y && high[0]! > min.x && low[0]! < max.x && high[2]! > min.z && low[2]! < max.z;
      }
    }
    rooms.set(room, on);
    return on;
  }
}
