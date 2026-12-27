// The baked lamp shadows on the page: what is asked of the worker, the texture, and the shader's one read.
// The bake itself is room-mask-bake.ts. A trial, open only in the guard room's tour stop (room-light.ts).
import * as T from "three";
import type { Blockout } from "./blockout.js";
import type { MaskJob, MaskReply, MaskRoom } from "./room-mask-bake.js";
import { roomSlots, roomStride, type RoomLamp, type RoomXYZ } from "./room-depth.js";

/** 4 cm: as close to exact shadows as the live lamp faces are (docs/forge-room-shadow-test.md). */
export const maskPitch = .04;
const maskRooms = 3, maskBodies = 4;
/** Past a wall's inner face, for niches and the thickness of a doorway. */
const margin = .35;
/** Further from the room one arrives in than this, shadows stay live. */
const reach = 12;

/** In a lamp slot's place: shadows stay live, or the lamp never gets here. Otherwise the channel, 0 to 7. */
export const maskLive = -1, maskDark = -2;

export const roomMaskPars = `
uniform mediump sampler3D fgMaskMap;
uniform bool fgMaskOn;
uniform vec3 fgMaskSize;
uniform vec4 fgMaskMin[${maskRooms}],fgMaskCells[${maskRooms}];
uniform ivec4 fgMaskSlots[${maskRooms}];
uniform int fgMaskBodies[${maskRooms}];
uniform vec4 fgMaskBody[${maskRooms * maskBodies}],fgMaskHalf[${maskRooms * maskBodies}];
vec4 fgMaskSeen=vec4(0.),fgMaskMore=vec4(0.);
vec3 fgMaskAt=vec3(-1.);
ivec4 fgMaskCode=ivec4(${maskLive});
#if NUM_POINT_LIGHTS > 0
uniform int fgMaskLane[NUM_POINT_LIGHTS];
#endif
int fgMaskRoom=0;
// Once for all lamps. One whole cell out along the face, so that no corner of the blend lies behind it.
void fgMaskRead(vec3 p,vec3 n){
  if(!fgMaskOn)return;
  for(int i=0;i<${maskRooms};i++){
    vec3 q=(p-fgMaskMin[i].xyz)/${maskPitch};
    if(any(lessThan(q,vec3(0.)))||any(greaterThan(q,fgMaskCells[i].xyz)))continue;
    vec3 a=abs(n);
    q=clamp(q+n/max(a.x,max(a.y,a.z)),vec3(.5),fgMaskCells[i].xyz-.5);
    q.z+=fgMaskCells[i].w;
    fgMaskSeen=textureLod(fgMaskMap,q/fgMaskSize,0.);
    fgMaskAt=q+vec3(0.,0.,fgMaskCells[i].z);
    fgMaskCode=fgMaskSlots[i];
    fgMaskRoom=i;
    return;
  }
}
float fgMaskChannel(int code){
  if(code<4)return fgMaskSeen[code];
  if(fgMaskAt.x>=0.){fgMaskMore=textureLod(fgMaskMap,fgMaskAt/fgMaskSize,0.);fgMaskAt.x=-1.;}
  return fgMaskMore[code-4];
}
// What moves is not in the picture: the line from the bulb to this point against each moving box. Separating axes, so
// the edge has a true distance and softens with the box's distance from the point.
float fgMaskMoving(vec3 bulb,vec3 p){
  float light=1.;
  for(int i=0;i<fgMaskBodies[fgMaskRoom];i++){
    int at=fgMaskRoom*${maskBodies}+i;
    vec4 box=fgMaskBody[at],extent=fgMaskHalf[at];
    vec3 h=extent.xyz,o=bulb-box.xyz,d=p-bulb;
    mat2 turn=mat2(box.w,extent.w,-extent.w,box.w);
    o.xz=turn*o.xz;d.xz=turn*d.xz;
    vec3 a=abs(d),endGap=abs(o+.5*d)-.5*a-h;
    float end=max(endGap.x,max(endGap.y,endGap.z));
    if(end>=-.001)continue;
    vec3 gap=abs(cross(o,d))-h.yzx*a.zxy-h.zxy*a.yzx;
    vec3 scale=a.yzx*a.yzx+a.zxy*a.zxy;
    gap=mix(vec3(-1.),gap*inversesqrt(max(scale,vec3(1e-8))),greaterThan(scale,vec3(1e-8)));
    float dist=max(gap.x,max(gap.y,gap.z));
    float r=min(.05,.012+.03*length(max(abs(o+d)-h,vec3(0.))));
    light*=max(smoothstep(-r,r,dist),smoothstep(-.018,-.001,end));
  }
  return light;
}
`;

/** Whether a moving box can stand between the bulb and any point of the room: both flattened to the floor, and by height. */
export function maskBetween(lamp: ArrayLike<number>, room: MaskRoom, pitch: number, body: ArrayLike<number>, at = 0) {
  const top = room.min[1] + room.cells[1] * pitch, y = body[at + 1]!, h = body[at + 4]!;
  if (y - h > Math.max(lamp[1]!, top) || y + h < Math.min(lamp[1]!, room.min[1])) return false;
  const [x0, , z0] = room.min, x1 = x0 + room.cells[0] * pitch, z1 = z0 + room.cells[2] * pitch;
  const a: [number, number][] = [[lamp[0]!, lamp[2]!], [x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  const c = body[at + 6]!, s = body[at + 7]!, w = body[at + 3]!, d = body[at + 5]!;
  const b = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]): [number, number] => [body[at]! + c * i! * w + s * j! * d, body[at + 2]! - s * i! * w + c * j! * d]);
  const span = (n: [number, number], points: readonly [number, number][]) => {
    const along = points.map(p => p[0] * n[0] + p[1] * n[1]);
    return [Math.min(...along), Math.max(...along)] as const;
  };
  const axes: [number, number][] = [[c, -s], [s, c]];
  for (let i = 0; i < a.length; i++) for (let j = 0; j < i; j++) axes.push([a[i]![1] - a[j]![1], a[j]![0] - a[i]![0]]);
  return axes.every(n => {
    const [p, q] = span(n, a), [r, t] = span(n, b);
    return q >= r && t >= p;
  });
}

/** The room somebody stands in, those that touch it, and those that touch these: nearest first, at most three. */
export function maskRoomsAt(b: Pick<Blockout, "state">, x: number, y: number, z: number, pitch = maskPitch): MaskRoom[] {
  const rows = b.state.blocks.filter(r => r.type === "room" && !r.sketch && !(r.frame && r.frame.angle));
  const box = (r: (typeof rows)[number]) => [r.x, r.y, r.z, r.x + r.w, r.y + r.h, r.z + r.d].map(v => v / 1000);
  const first = rows.findIndex(r => { const q = box(r); return x >= q[0]! && x <= q[3]! && y >= q[1]! - .1 && y <= q[4]! && z >= q[2]! && z <= q[5]!; });
  if (first < 0) return [];
  const found = [first];
  for (let k = 0; k < found.length && found.length < maskRooms; k++) {
    const p = box(rows[found[k]!]!);
    rows.forEach((r, i) => {
      const q = box(r);
      if (found.length < maskRooms && !found.includes(i) && [0, 1, 2].every(a => p[a]! <= q[a + 3]! + .05 && q[a]! <= p[a + 3]! + .05) &&
        // Side by side, not one on top of the other.
        Math.min(p[4]!, q[4]!) - Math.max(p[1]!, q[1]!) > 1) found.push(i);
    });
  }
  return found.map(i => {
    const q = box(rows[i]!), eye = [x, y, z];
    const lo = [0, 1, 2].map(a => a === 1 ? q[1]! - .1 : Math.max(q[a]! - margin, eye[a]! - reach)) as RoomXYZ;
    const hi = [0, 1, 2].map(a => a === 1 ? q[4]! + .1 : Math.min(q[a + 3]! + margin, eye[a]! + reach));
    return { min: lo, cells: [0, 1, 2].map(a => Math.max(2, Math.ceil((hi[a]! - lo[a]!) / pitch - 1e-6))) as MaskRoom["cells"], rim: Math.round(margin / pitch) };
  });
}

export class RoomMask {
  readonly uniforms = {
    fgMaskMap: { value: null as T.Data3DTexture | null },
    fgMaskOn: { value: false },
    fgMaskSize: { value: new T.Vector3(1, 1, 1) },
    fgMaskMin: { value: Array.from({ length: maskRooms }, () => new T.Vector4()) },
    fgMaskCells: { value: Array.from({ length: maskRooms }, () => new T.Vector4(-1, -1, -1, 0)) },
    fgMaskSlots: { value: new Int32Array(maskRooms * roomSlots).fill(maskLive) },
    fgMaskBodies: { value: new Int32Array(maskRooms) },
    /** For each of three's point lights, in its order, the lamp slot it is. -1: the shader finds that out by its place, for every pixel. */
    fgMaskLane: { value: new Int32Array(8).fill(-1) },
    fgMaskBody: { value: Array.from({ length: maskRooms * maskBodies }, () => new T.Vector4()) },
    fgMaskHalf: { value: Array.from({ length: maskRooms * maskBodies }, () => new T.Vector4()) },
  };
  /** A trial's switch: tell the shader which light is which lamp instead of letting it look. */
  lanes = false;
  private points: T.PointLight[] = [];
  private pointsOf?: readonly T.PointLight[];
  /** Asked for. What is drawn may still be live: see `ready` and `why`. */
  wanted = false;
  failed = false;
  /** Why shadows are live although baked ones are asked for, for the screen and the trial. */
  why = "";
  baked?: { rooms: MaskRoom[]; pages: MaskReply["pages"]; ms: number; rays: number; bytes: number };
  private worker?: Worker;
  private job?: MaskJob;
  private live?: MaskJob;
  private revision = -1;
  private sequence = 0;
  constructor(private start: () => Worker) {}
  get ready() { return !!this.live && this.uniforms.fgMaskOn.value; }

  release() {
    this.worker?.terminate();
    this.worker = this.job = this.live = this.baked = undefined;
    this.uniforms.fgMaskOn.value = false;
    this.uniforms.fgMaskMap.value?.dispose();
    this.uniforms.fgMaskMap.value = null;
  }

  /**
   * Once a frame, with what the live path already collected. `boxes`: the building at rest. `still`: furniture at rest.
   * `moving`: everything else, as rows of eight. A change to what was baked puts shadows back to live at once and bakes again.
   */
  update(b: Blockout, eye: T.Vector3, boxes: Float32Array | undefined, structureCount: number, still: readonly number[], moving: readonly number[]) {
    const u = this.uniforms;
    if (!this.wanted || this.failed || !boxes) { u.fgMaskOn.value = false; this.why = this.failed ? "the bake failed" : ""; return; }
    if (this.revision !== b.structureRevision || !this.job || this.changed(b, still)) {
      this.revision = b.structureRevision;
      this.worker?.terminate();
      this.worker = this.job = this.live = undefined;
      const rooms = maskRoomsAt(b, eye.x, eye.y, eye.z);
      if (rooms.length) {
        this.job = { mask: ++this.sequence, pitch: maskPitch, rooms, boxes: boxes.slice(), structureCount, still: Float32Array.from(still),
          lamps: b.roomFixtures.map((l, i): RoomLamp => [...b.roomPoints[i]!.position.toArray(), l.range / 1000]), powers: b.roomFixtures.map(l => l.power) };
        // A worker of its own: the live one must go on answering while this one works for some seconds.
        try {
          const worker = this.worker = this.start(), job = this.job;
          worker.onerror = worker.onmessageerror = () => { if (worker === this.worker) { this.release(); this.failed = true; } };
          worker.onmessage = ({ data }: MessageEvent<MaskReply>) => {
            if (worker === this.worker && data.mask === job.mask) this.install(job, data);
            worker.terminate();
          };
          worker.postMessage(job, [job.boxes.buffer]);
        } catch { this.release(); this.failed = true; }
      }
    }
    this.why = this.live ? "" : this.job ? "baking" : "not in a room";
    if (!this.live) { u.fgMaskOn.value = false; return; }
    u.fgMaskOn.value = this.between(moving);
  }

  /** Whether a lamp or a piece of furniture isn't where it was baked. No strings and nothing kept: this runs every frame. */
  private changed(b: Blockout, still: readonly number[]) {
    const job = this.job!, points = b.roomPoints, fixtures = b.roomFixtures;
    if (job.lamps.length !== fixtures.length || job.still.length !== still.length) return true;
    for (let i = 0; i < fixtures.length; i++) {
      const l = job.lamps[i]!, p = points[i]!.position;
      if (Math.abs(l[0] - p.x) + Math.abs(l[1] - p.y) + Math.abs(l[2] - p.z) > .001 || l[3] !== fixtures[i]!.range / 1000) return true;
    }
    for (let i = 0; i < still.length; i++) if (Math.abs(job.still[i]! - still[i]!) > .002) return true;
    return false;
  }

  private install(job: MaskJob, reply: MaskReply) {
    const u = this.uniforms, [w, h, d] = reply.size;
    u.fgMaskMap.value?.dispose();
    const map = u.fgMaskMap.value = new T.Data3DTexture(reply.data as Uint8Array<ArrayBuffer>, w, h, d);
    map.minFilter = map.magFilter = T.LinearFilter;
    map.needsUpdate = true;
    u.fgMaskSize.value.set(w, h, d);
    for (let i = 0; i < maskRooms; i++) {
      const room = job.rooms[i];
      // A room that isn't there holds no point.
      if (!room) { u.fgMaskCells.value[i]!.set(-1, -1, -1, 0); continue; }
      u.fgMaskMin.value[i]!.set(...room.min, 0);
      u.fgMaskCells.value[i]!.set(...room.cells, reply.pages[i]!.z);
    }
    this.live = job;
    this.worker = undefined;
    this.baked = { rooms: job.rooms, pages: reply.pages, ms: reply.ms, rays: reply.rays, bytes: reply.data.length };
  }

  /** The moving boxes that can shade each room. False with more than the shader tests: then all shadows are live. */
  private between(moving: readonly number[]) {
    const u = this.uniforms, { rooms, lamps } = this.live!;
    for (let i = 0; i < rooms.length; i++) {
      let n = 0;
      const near = this.baked!.pages[i]!.lamps;
      for (let at = 0; at < moving.length; at += roomStride) {
        if (!near.some(l => maskBetween(lamps[l]!, rooms[i]!, maskPitch, moving, at))) continue;
        if (n === maskBodies) { this.why = "too many moving things"; return false; }
        u.fgMaskBody.value[i * maskBodies + n]!.set(moving[at]!, moving[at + 1]!, moving[at + 2]!, moving[at + 6]!);
        u.fgMaskHalf.value[i * maskBodies + n++]!.set(moving[at + 3]!, moving[at + 4]!, moving[at + 5]!, moving[at + 7]!);
      }
      u.fgMaskBodies.value[i] = n;
    }
    return true;
  }

  /** three hands its visible point lights to the shader in the order in which it meets them. None of ours casts a shadow of its own. */
  order(root: T.Object3D, slots: readonly T.PointLight[]) {
    const to = this.uniforms.fgMaskLane.value.fill(-1);
    if (!this.lanes) return;
    if (this.pointsOf !== slots || slots.some(l => !this.points.includes(l))) {
      this.pointsOf = slots;
      this.points = [];
      root.traverse(o => { if ((o as T.PointLight).isPointLight) this.points.push(o as T.PointLight); });
    }
    let i = 0;
    for (const light of this.points) if (light.visible && i < to.length) to[i++] = slots.indexOf(light);
  }

  /** Which channel each lamp slot reads in each room. A lamp that isn't where it was baked stays live. */
  slots(owners: ArrayLike<number>, bulbs: readonly RoomLamp[]) {
    if (!this.live) return;
    const { lamps } = this.live;
    this.live.rooms.forEach((_, i) => {
      const page = this.baked!.pages[i]!;
      for (let slot = 0; slot < roomSlots; slot++) {
        const owner = owners[slot] ?? -1, lamp = lamps[owner], now = bulbs[slot];
        const same = !!lamp && !!now && [0, 1, 2, 3].every(k => Math.abs(lamp[k]! - now[k]!) < .002);
        const channel = page.lamps.indexOf(owner);
        this.uniforms.fgMaskSlots.value[i * roomSlots + slot] = !same || page.over.includes(owner) ? maskLive : channel < 0 ? maskDark : channel;
      }
    });
  }
}
