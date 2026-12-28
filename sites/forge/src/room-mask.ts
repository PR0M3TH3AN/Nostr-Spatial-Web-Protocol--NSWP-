// The baked lamp shadows on the page: what is asked of the worker, the texture, and the shader's one read.
// The bake itself is room-mask-bake.ts. A trial, open only in the guard room's tour stop (room-light.ts).
import * as T from "three";
import type { Blockout } from "./blockout.js";
import type { MaskJob, MaskReply, MaskRoom } from "./room-mask-bake.js";
import { shareModels, sharePitch, shareRows, tubeOf, type ShareModel, type ShareShapes } from "./room-share-bake.js";
import { roomNearPars } from "./room-near.js";
import { litLow, litSpan, type LitJob, type LitReply } from "./room-lit-bake.js";
import { roomSlots, roomStride, type RoomJob, type RoomLamp, type RoomXYZ } from "./room-depth.js";

/** 4 cm: as close to exact shadows as the live lamp faces are (docs/forge-room-shadow-test.md). */
export const maskPitch = .04;
const maskRooms = 3, maskBodies = 4;
/** Past a wall's inner face, for niches and the thickness of a doorway. */
const margin = .35;
/** Further from the room one arrives in than this, shadows stay live. */
const reach = 12;

/** In a lamp slot's place: shadows stay live, or the lamp never gets here. Otherwise the channel, 0 to 7. */
export const maskLive = -1, maskDark = -2;

/** Found once for each corner: the sheet of the plane that a wall's face lies in, or the piece of furniture that is drawn. */
export const roomShareVertex = `
uniform mediump sampler3D fgMaskMap;
uniform vec3 fgMaskSize;
uniform bool fgShareOn;
uniform int fgShareZ;
uniform vec3 fgShareMin;
uniform vec4 fgShareOf[${shareModels}],fgShareAt[${shareModels}];
flat varying int fgShareK;
flat varying vec4 fgShareA,fgShareB;
ivec4 fgShareCell(int i){
  ivec2 s=ivec2(fgMaskSize.xy);
  return ivec4(round(texelFetch(fgMaskMap,ivec3(i%s.x,i/s.x,fgShareZ),0)*255.));
}
void fgSharePlane(vec3 p,vec3 n){
  fgShareK=-1;fgShareA=fgShareB=vec4(0.);
  if(!fgShareOn)return;
  vec3 a=abs(n);
  int k=a.x>=max(a.y,a.z)?0:a.y>=a.z?1:2;
  int row=int(round((p[k]-fgShareMin[k])*100.));
  if(a[k]<.7 || row<0 || row>=${shareRows})return;
  int id=fgShareCell((2*k+(n[k]>0.?0:1))*${shareRows}+row).r;
  if(id==0)return;
  id=${6 * shareRows}+4*(id-1);
  ivec4 at=fgShareCell(id),of=fgShareCell(id+1),from=fgShareCell(id+2),size=fgShareCell(id+3);
  fgShareK=k;
  fgShareA=vec4(ivec4(fgShareZ+256*of.x+of.y,of.z,256*at.x+at.y,256*at.z+at.w));
  fgShareB=vec4(ivec4(256*from.x+from.y-32768,256*from.z+from.w-32768,256*size.x+size.y,256*size.z+size.w));
}
void fgSharePiece(vec3 origin,vec3 p,vec3 n){
  fgShareK=-1;fgShareA=fgShareB=vec4(0.);
  if(!fgShareOn)return;
  for(int i=0;i<${shareModels};i++)if(fgShareOf[i].w>0. && distance(origin,fgShareOf[i].xyz)<.002){
    fgShareK=fgShareOf[i].w>1.5?4:3;
    fgShareA=fgShareAt[i];
  }
}
`;

export const roomMaskPars = `
flat varying int fgShareK;
flat varying vec4 fgShareA,fgShareB;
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
${roomNearPars}
uniform bool fgLitOn;
uniform vec2 fgLitZ;
uniform vec4 fgLitLamp;
// From how bright on strong light is bent instead of cut off. 1: not at all.
uniform float fgSoft;
// How bright the blinking lamp is now, its slot, and its part in the room's bounced light. Then its colour and range.
uniform vec3 fgBlink;
uniform vec4 fgBlinkLamp;
bool fgLit=false;
vec3 fgLitDirect=vec3(0.);
vec4 fgLitBack=vec4(0.);
// What stands still has the lamps' shares on its own surface.
bool fgShareRead(vec3 p,vec3 n){
  vec3 q;
  if(fgShareK<3){
    vec2 t=(fgShareK==0?p.yz:fgShareK==1?p.zx:p.xy)*${(1 / sharePitch).toFixed(1)}-fgShareB.xy;
    if(any(lessThan(t,vec2(.5)))||any(greaterThan(t,fgShareB.zw-.5)))return false;
    if(fgShareA.y==0.)q=vec3(fgShareA.zw+t,fgShareA.x+.5);
    else{
      vec2 inner=fgMaskSize.xy-2.,k=floor(t/inner);
      q=vec3(t-k*inner+1.,fgShareA.x+k.x+k.y*fgShareA.y+.5);
    }
  }else{
    vec3 a=abs(n),c=(p-fgShareA.xyz)*${(1 / sharePitch).toFixed(1)}+n/max(a.x,max(a.y,a.z));
    q=fgShareK==4?c.yxz:c.yzx;
    q.z+=fgShareA.w;
  }
  fgMaskCode=fgMaskSlots[0];
  // On a wall the light of all lamps is there already. Their shares only count where one of them is drawn sharp.
  fgLit=fgLitOn && fgShareK<3;
  if(!fgLit || fgNearW>0. || fgMaskBodies[0]>0 || fgBlink.x!=1.)fgMaskSeen=textureLod(fgMaskMap,q/fgMaskSize,0.);
  if(fgLit){
    vec4 all=textureLod(fgMaskMap,(q+vec3(0.,0.,fgLitZ.x))/fgMaskSize,0.);
    fgLitDirect=(exp2(${litSpan.toFixed(1)}*all.rgb)-1.)*${litLow.toFixed(8)};
    fgLitBack=textureLod(fgMaskMap,(q+vec3(0.,0.,fgLitZ.y))/fgMaskSize,0.);
    fgLitBack.rgb*=fgLitBack.rgb*(1.+(fgBlink.x-1.)*all.a);
  }
  return true;
}
// Once for all lamps. One whole cell out along the face, so that no corner of the blend lies behind it.
void fgMaskRead(vec3 p,vec3 n){
  if(!fgMaskOn)return;
  fgNearWeigh(p);
  if(fgShareK>=0 && fgShareRead(p,n))return;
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

type Bake = {
  revision: number; worker?: Worker; job?: MaskJob; live?: MaskJob;
  /** The light on the walls: the lamps it is of, the job that is out, what came back and how much of that is on the graphics chip. */
  light?: { key: string; asked: string; reply?: LitReply; sent: number; colours: ([number, number, number, number] | undefined)[]; ms: number; blink: number };
  map?: T.Data3DTexture;
  baked?: { rooms: MaskRoom[]; pages: MaskReply["pages"]; ms: number; rays: number; bytes: number;
    shares?: { z: number; slices: number; sheetSlices: number; bytes: number; models: ShareModel[]; planes: number; texels: number; rays: number } };
};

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
    fgShareOn: { value: false },
    fgShareZ: { value: 0 },
    fgSoft: { value: 1 },
    fgBlink: { value: new T.Vector3(1, -1, 0) },
    fgBlinkLamp: { value: new T.Vector4(0, 0, 0, 1) },
    fgLitOn: { value: false },
    fgLitZ: { value: new T.Vector2() },
    /** The lamp of the sharp shadow as the light was baked with it: colour times power, and its range. */
    fgLitLamp: { value: new T.Vector4(0, 0, 0, 1) },
    fgShareMin: { value: new T.Vector3() },
    fgShareOf: { value: Array.from({ length: shareModels }, () => new T.Vector4()) },
    fgShareAt: { value: Array.from({ length: shareModels }, () => new T.Vector4()) },
  };
  /** A trial's switch: tell the shader which light is which lamp instead of letting it look. */
  lanes = false;
  private points: T.PointLight[] = [];
  private pointsOf?: readonly T.PointLight[];
  /** Asked for. What is drawn may still be live: see `ready` and `why`. */
  wanted = false;
  /** Asked for from the real shapes of the furniture, and on the first room's own surfaces. Otherwise from boxes, as the live shadows are. */
  shaped = false;
  failed = false;
  /** Why shadows are live although baked ones are asked for, for the screen and the trial. */
  why = "";
  // Both kinds are kept, so that a trial can go back and forth between them without another bake.
  private kinds: [Bake, Bake] = [{ revision: -1 }, { revision: -1 }];
  private shown?: Bake;
  private sequence = 0;
  constructor(private start: () => Worker) {}
  private get now() { return this.kinds[this.shaped ? 1 : 0]; }
  get baked() { return this.now.baked; }
  get ready() { return !!this.now.live && this.shown === this.now && this.uniforms.fgMaskOn.value; }

  release() {
    for (const kind of this.kinds) this.drop(kind);
    this.uniforms.fgMaskOn.value = this.uniforms.fgShareOn.value = false;
    this.uniforms.fgMaskMap.value = null;
    this.shown = undefined;
  }
  private drop(kind: Bake) {
    kind.worker?.terminate();
    kind.map?.dispose();
    kind.worker = kind.job = kind.live = kind.baked = kind.map = kind.light = undefined;
    kind.revision = -1;
  }

  /**
   * Once a frame, with what the live path already collected. `boxes`: the building at rest. `still`: furniture at rest.
   * `moving`: everything else, as rows of eight. A change to what was baked puts shadows back to live at once and bakes again.
   */
  update(b: Blockout, eye: T.Vector3, boxes: Float32Array | undefined, structureCount: number, still: readonly number[], moving: readonly number[], shapes?: () => ShareShapes) {
    const u = this.uniforms, kind = this.now;
    if (!this.wanted || this.failed || !boxes) { u.fgMaskOn.value = u.fgShareOn.value = u.fgLitOn.value = false; this.why = this.failed ? "the bake failed" : ""; return; }
    if (kind.revision !== b.structureRevision || !kind.job || this.changed(kind.job, b, still)) {
      this.drop(kind);
      kind.revision = b.structureRevision;
      const rooms = maskRoomsAt(b, eye.x, eye.y, eye.z);
      if (rooms.length) {
        const job: MaskJob = kind.job = { mask: ++this.sequence, pitch: maskPitch, rooms, boxes: boxes.slice(), structureCount, still: Float32Array.from(still),
          lamps: b.roomFixtures.map((l, i): RoomLamp => [...b.roomPoints[i]!.position.toArray(), l.range / 1000]), powers: b.roomFixtures.map(l => l.power),
          shapes: this.shaped ? shapes?.() : undefined };
        // A worker of its own: the live one must go on answering while this one works for some seconds.
        try {
          const worker = kind.worker = this.start();
          worker.onerror = worker.onmessageerror = () => { if (worker === kind.worker) { this.release(); this.failed = true; } };
          worker.onmessage = ({ data }: MessageEvent<MaskReply | LitReply>) => {
            if (worker !== kind.worker) worker.terminate();
            else if ("lit" in data) this.lit(kind, data);
            else if (data.mask === job.mask) this.install(kind, job, data);
          };
          worker.postMessage(job, [job.boxes.buffer]);
        } catch { this.release(); this.failed = true; }
      }
    }
    this.why = kind.live ? "" : kind.job ? "baking" : "not in a room";
    if (!kind.live) { u.fgMaskOn.value = u.fgShareOn.value = u.fgLitOn.value = false; return; }
    if (this.shown !== kind) this.show(kind);
    u.fgMaskOn.value = this.between(moving);
    u.fgShareOn.value = u.fgMaskOn.value && !!kind.baked!.shares;
  }

  /** Whether a lamp or a piece of furniture isn't where it was baked. No strings and nothing kept: this runs every frame. */
  private changed(job: MaskJob, b: Blockout, still: readonly number[]) {
    const points = b.roomPoints, fixtures = b.roomFixtures;
    if (job.lamps.length !== fixtures.length || job.still.length !== still.length) return true;
    for (let i = 0; i < fixtures.length; i++) {
      const l = job.lamps[i]!, p = points[i]!.position;
      if (Math.abs(l[0] - p.x) + Math.abs(l[1] - p.y) + Math.abs(l[2] - p.z) > .001 || l[3] !== fixtures[i]!.range / 1000) return true;
    }
    for (let i = 0; i < still.length; i++) if (Math.abs(job.still[i]! - still[i]!) > .002) return true;
    return false;
  }

  private install(kind: Bake, job: MaskJob, reply: MaskReply) {
    const [w, h, d] = reply.size, shares = reply.shares;
    let data = reply.data;
    // The surfaces go behind the cells of air: one texture, one read.
    if (shares) { data = new Uint8Array(reply.data.length + shares.data.length + 8 * w * h * shares.sheetSlices); data.set(reply.data); data.set(shares.data, reply.data.length); }
    // Two more pictures of the walls follow when the light on them is worked out.
    const map = kind.map = new T.Data3DTexture(data as Uint8Array<ArrayBuffer>, w, h, d + (shares ? shares.slices + 2 * shares.sheetSlices : 0));
    map.minFilter = map.magFilter = T.LinearFilter;
    map.needsUpdate = true;
    kind.live = job;
    // This one can still be asked for the light on what it baked.
    if (!shares) { kind.worker?.terminate(); kind.worker = undefined; }
    kind.baked = { rooms: job.rooms, pages: reply.pages, ms: reply.ms, rays: reply.rays, bytes: data.length,
      shares: shares && { z: d, slices: shares.slices, sheetSlices: shares.sheetSlices, bytes: shares.data.length, models: shares.models, planes: shares.planes, texels: shares.texels, rays: shares.rays } };
    this.shown = undefined;
  }

  private show(kind: Bake) {
    const u = this.uniforms, map = u.fgMaskMap.value = kind.map!, { rooms, pages, shares } = kind.baked!;
    this.shown = kind;
    u.fgMaskSize.value.set(map.image.width, map.image.height, map.image.depth);
    for (let i = 0; i < maskRooms; i++) {
      const room = rooms[i];
      // A room that isn't there holds no point.
      if (!room) { u.fgMaskCells.value[i]!.set(-1, -1, -1, 0); continue; }
      u.fgMaskMin.value[i]!.set(...room.min, 0);
      u.fgMaskCells.value[i]!.set(...room.cells, pages[i]!.z);
    }
    u.fgShareOn.value = !!shares;
    u.fgLitOn.value = false;
    if (!shares) return;
    u.fgLitZ.value.set(shares.slices - 1, shares.slices + shares.sheetSlices - 1);
    u.fgShareZ.value = shares.z;
    u.fgShareMin.value.set(...rooms[0]!.min);
    for (let i = 0; i < shareModels; i++) {
      const m = shares.models[i];
      u.fgShareOf.value[i]!.set(...(m?.origin ?? [0, 0, 0]), !m ? 0 : m.turned ? 2 : 1);
      if (m) u.fgShareAt.value[i]!.set(...m.min, shares.z + m.z);
    }
  }

  /** Bake the light too, and draw the walls with it. A trial can turn it off. */
  lighting = true;
  get lighted() { return this.uniforms.fgLitOn.value; }
  private sequenceLit = 0;
  /**
   * The light on the walls, whenever a lamp of the room has changed: off at once, so that every lamp is worked out for each
   * pixel again, and on when the new one is in place. `field`: the bounced light, once it has settled for these lamps, and
   * a number that tells it from others. One changed by itself, as by a door, takes the old one's place while that is shown.
   */
  relight(b: Blockout, renderer: T.WebGLRenderer, field: { id: number; flux: Uint8Array; origin: T.Vector3; colors?: Uint32Array; request: RoomJob } | undefined, chosen: number, glass: boolean) {
    const u = this.uniforms, kind = this.now, { live, baked, worker, map } = kind, shares = baked?.shares;
    if (!this.lighting || !this.ready || !shares || !worker || glass) { u.fgLitOn.value = false; return; }
    const lamps = baked!.pages[0]!.lamps;
    let key = "";
    for (const l of lamps) { const f = b.roomFixtures[l]!; key += b.roomPoints[l]!.visible ? `${f.power},${f.color};` : ";"; }
    const light = kind.light ??= { key: "", asked: "", sent: 0, colours: [], ms: 0, blink: 0 };
    if (light.key !== key) u.fgLitOn.value = false;
    if (light.reply && !light.asked.startsWith(key + "|")) light.reply = undefined;
    const ask = field && `${key}|${field.id}`;
    if (light.key !== key || light.reply || (ask && light.asked !== ask)) {
      if (field && ask && !light.reply && light.asked !== ask) {
        light.asked = ask;
        if (light.key !== key) light.key = "";
        const colour = new T.Color();
        light.colours = lamps.map(l => {
          const f = b.roomFixtures[l]!;
          return b.roomPoints[l]!.visible ? [...colour.setHex(f.color).multiplyScalar(f.power).toArray() as [number, number, number], f.range / 1000] : undefined;
        });
        // The lamp that reaches most of the room is the one that can blink: its part of the bounced light by itself.
        const at = this.blinks, only = lamps[at]!, c0 = light.colours[at], { request } = field;
        const own = live!.lamps[only], from = !own ? -1 : request.lamps.findIndex(l => l[3] && Math.hypot(l[0] - own[0], l[1] - own[1], l[2] - own[2]) < .01);
        const blink: LitJob["blink"] = c0 && request.bounce && from >= 0 ? { colors: field.colors, job: { ...request, boxes: undefined, colors: undefined, gates: request.gates.slice(),
          lamps: request.lamps.map((l, i) => i === from ? [l[0], l[1], l[2], 0] : l) } } : undefined;
        const job: LitJob = { blink, lit: ++this.sequenceLit, flux: field.flux.slice(), origin: field.origin.toArray(),
          lamps: lamps.map((l, i) => { const c = light.colours[i]; return c && { at: live!.lamps[l]!.slice(0, 3) as RoomXYZ, range: c[3], rgb: [c[0], c[1], c[2]], half: tubeOf(live!.lamps[l]!, live!.shapes?.tubes) }; }) };
        worker.postMessage(job, [job.flux.buffer]);
      }
      const reply = light.reply;
      if (!reply && light.key !== key) return;
      if (reply) {
      // A few slices a frame.
      const { width, height } = map!.image, n = Math.min(8, reply.slices - light.sent), one = 4 * width * height;
      const part = new T.Data3DTexture(reply.data.subarray(one * light.sent, one * (light.sent + n)) as Uint8Array<ArrayBuffer>, width, height, n);
      renderer.copyTextureToTexture(part, map!, null, new T.Vector3(0, 0, shares.z + shares.slices + light.sent));
      light.sent += n;
      if (light.sent >= reply.slices) { light.key = key; light.ms = reply.ms; light.blink = reply.blink; light.reply = undefined; }
      if (light.key !== key) return;
      }
    }
    const c = light.colours[lamps.indexOf(chosen)];
    u.fgLitLamp.value.set(...(c ?? [0, 0, 0, 1]));
    u.fgLitOn.value = true;
  }
  /** The lamp that can blink, by its number, or -1. */
  get blinker() { return this.lighted ? this.now.baked!.pages[0]!.lamps[this.blinks] ?? -1 : -1; }
  /** The lamp that reaches most of the room, but not a long bulb: its light isn't had from one point. */
  private get blinks() { return this.now.baked!.pages[0]!.lamps.findIndex(l => !this.tube(l)); }
  /** Whether a lamp shines from a whole bulb's length. Its shadows are soft along it, so it is rarely the sharp one. */
  tube(lamp: number) { const { live } = this.now; return !!live?.shapes && !!tubeOf(live.lamps[lamp]!, live.shapes.tubes); }
  /** Its brightness for this frame. Nothing is baked again: its direct light is taken by its own share, and its part of the bounced light is kept beside the lamps' colour. */
  blink(b: Blockout, bright: number) {
    const u = this.uniforms, lamp = this.blinker, slot = lamp < 0 ? -1 : Array.prototype.indexOf.call(b.roomOwners, lamp), c = lamp < 0 ? undefined : this.now.light?.colours[this.blinks];
    if (slot < 0 || !c) { u.fgBlink.value.set(1, -1, 0); return -1; }
    u.fgBlink.value.set(bright, slot, this.now.light!.blink);
    u.fgBlinkLamp.value.set(...c);
    return slot;
  }
  private lit(kind: Bake, reply: LitReply) {
    if (kind.light && reply.lit === this.sequenceLit) { kind.light.reply = reply; kind.light.sent = 0; }
  }

  /** How much of a lamp gets to a place, by the cells of air. For the page's own use: which lamp matters most here. */
  seenAt(lamp: number, x: number, y: number, z: number) {
    const kind = this.now, map = kind.map, baked = kind.baked;
    if (!map || !baked) return 0;
    for (let i = 0; i < baked.rooms.length; i++) {
      const { min, cells } = baked.rooms[i]!, page = baked.pages[i]!, [a, b, c] = [x, y, z].map((v, k) => Math.floor((v - min[k]!) / maskPitch));
      if (a! < 0 || b! < 0 || c! < 0 || a! >= cells[0] || b! >= cells[1] || c! >= cells[2]) continue;
      const channel = page.lamps.indexOf(lamp);
      if (channel < 0) return 0;
      const { width, height } = map.image;
      return (map.image.data as Uint8Array)[4 * (a! + width * (b! + height * (c! + page.z + cells[2] * (channel >> 2)))) + (channel & 3)]! / 255;
    }
    return 0;
  }

  /** The moving boxes that can shade each room. False with more than the shader tests: then all shadows are live. */
  private between(moving: readonly number[]) {
    const u = this.uniforms, kind = this.now, { rooms, lamps } = kind.live!;
    for (let i = 0; i < rooms.length; i++) {
      let n = 0;
      const near = kind.baked!.pages[i]!.lamps;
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
    const { live, baked } = this.now;
    if (!live) return;
    const { lamps } = live;
    live.rooms.forEach((_, i) => {
      const page = baked!.pages[i]!;
      for (let slot = 0; slot < roomSlots; slot++) {
        const owner = owners[slot] ?? -1, lamp = lamps[owner], now = bulbs[slot];
        const same = !!lamp && !!now && [0, 1, 2, 3].every(k => Math.abs(lamp[k]! - now[k]!) < .002);
        const channel = page.lamps.indexOf(owner);
        this.uniforms.fgMaskSlots.value[i * roomSlots + slot] = !same || page.over.includes(owner) ? maskLive : channel < 0 ? maskDark : channel;
      }
    });
  }
}
