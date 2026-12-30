/**
 * What a builder's change needs before it may stand, worked out off the page (release-worker.ts, landing.ts): the editor's
 * own checks, the world's text and hash, the plants, the shadows in corners, which ground is cut anew, and the boxes the
 * change is made of. The page only puts the answer in place.
 */
import { Contacts } from "./contact.js";
import { checked, MAX_BYTES } from "./library.js";
import { packPlants, prepareCover, type WorkerCover } from "./region-cover.js";
import { bodyBounds } from "./studio-assets.js";
import { DRY, Landscape, waterTools } from "./landscape.js";
import type { Shape } from "./voxel/shapes.js";
import { architecture, chipsOf, curved, forShade, hulls, isBox, validateClearance, type BoxPart } from "./voxel/architecture.js";
import { sha256Hex } from "./voxel/canonical.js";
import { adjustedStudio, fieldReader, foundationChunks, keyOf, strokeBox } from "./voxel/field.js";
import { foundations } from "./voxel/foundations.js";
import { radians, toPlan, type Frame } from "./voxel/frame.js";
import { sockets } from "./voxel/joints.js";
import { exactWords } from "./voxel/openings.js";
import { normalize, strokeFrame, type Recipe } from "./voxel/recipe.js";
import { streamedPlan, type Focus } from "./voxel/residency.js";
import { COLUMN, SAMPLES } from "./voxel/shore-ground.js";
import { layout, studio, type Studio } from "./voxel/studio.js";
import { rootStride, type PreparedRoots } from "./prepared-roots.js";
import { isLow, tallness } from "./flora.js";
import { Matrix4, Quaternion, Vector3 } from "three";

/** Where somebody stands, in the world's metres: their feet and their height. */
export type Body = { x: number; y: number; z: number };
export type LandAsk = {
  /** The world as it stands, in its canonical words. Left out: the one sent before. */
  text?: string;
  /** The lists that change, whole. `gone`: those the world has no more. */
  change: Partial<Studio>; gone: string[];
  /** Only say whether it may stand. */
  only?: true;
  /** Opt in on a disposable page only. */
  rehearsal?: boolean;
  localPlan?: boolean;
  body?: Body; focus?: Focus; tiles?: string[];
};
/** One box in the world's metres: middle, size, turn in radians, and what it is. */
export const ROW = 8, SOLID = 0, FLOOR = 1, GONE = 2;
export type Landed = {
  why?: string; closed?: boolean;
  text: string; hash: string; frame: ReturnType<typeof strokeFrame>["frame"]; format?: number;
  change: Partial<Studio>; gone: string[];
  rows: Float32Array;
  keys: string[]; plan?: ReturnType<typeof streamedPlan>;
  /** The water, or how deep it is somewhere, comes out different, or it can't be shown that it doesn't. */
  wet: boolean;
  /** Something here was traced by hand or isn't made of boxes: such geometry is made at once, on the page. */
  traced: boolean;
  /** A staged visit-only layout. Low plants have no trunk colliders. */
  scene?: boolean;
  lowOnly?: boolean;
  firstGrass?: PreparedRoots;
  /** Building pieces or passages change. */
  built: boolean;
  cover?: WorkerCover; contacts?: ReturnType<Contacts["snapshot"]>;
  ms: number;
};

const FOOT = 0.23, CELL = 0.3125, SIDE = 256;
type Box = { part: BoxPart; frame?: Frame; one?: Shape };
export const boxesOf = (s: Studio, as = hulls): Box[] => { const ports = sockets(s.blocks, s.joints); return s.blocks.flatMap((b, i) => architecture(b, ports[i]).filter((p) => !p.detail).flatMap((p) => as(p).map((part) => ({ part, frame: b.frame, ...(isBox(p) ? {} : { one: p.shape }) })))); };

/**
 * Whether somebody who walks can still get 40 m away from here, or round to where nothing is in the way. Walls count, doors
 * and passages are gaps in them. It doesn't see the ground's shape, water, plants, things, traced buildings or stairs.
 */
export function wayOut(s: Studio, at: Body): boolean {
  const shut = new Uint8Array(SIDE * SIDE), low = (at.y + 0.5) * 1000, high = (at.y + 1.7) * 1000, half = (SIDE * CELL) / 2, r = FOOT * 1000;
  for (const { part: p, frame } of boxesOf(s)) {
    if (p.y >= high || p.y + p.h <= low) continue;
    const corners = [[p.x, p.z], [p.x + p.w, p.z], [p.x, p.z + p.d], [p.x + p.w, p.z + p.d]].map(([x, z]) => toPlan(frame, x!, z!));
    const cell = (v: number, from: number) => Math.max(0, Math.min(SIDE - 1, Math.floor((v / 1000 - from + half) / CELL)));
    const xs = corners.map((c) => c.x), zs = corners.map((c) => c.z);
    if (Math.min(...xs) / 1000 > at.x + half || Math.max(...xs) / 1000 < at.x - half || Math.min(...zs) / 1000 > at.z + half || Math.max(...zs) / 1000 < at.z - half) continue;
    for (let j = cell(Math.min(...zs) - r, at.z); j <= cell(Math.max(...zs) + r, at.z); j++)
      for (let i = cell(Math.min(...xs) - r, at.x); i <= cell(Math.max(...xs) + r, at.x); i++) {
        const q = toPlan(frame, (at.x - half + (i + 0.5) * CELL) * 1000, (at.z - half + (j + 0.5) * CELL) * 1000, true);
        if (Math.max(0, p.x - q.x, q.x - p.x - p.w) ** 2 + Math.max(0, p.z - q.z, q.z - p.z - p.d) ** 2 < r * r) shut[i + SIDE * j] = 1;
      }
  }
  // From the free cells within half a metre: a body beside a wall stands in a cell that counts as shut.
  const queue: number[] = [], mid = SIDE / 2;
  for (let j = mid - 2; j < mid + 2; j++) for (let i = mid - 2; i < mid + 2; i++) if (!shut[i + SIDE * j]) { shut[i + SIDE * j] = 1; queue.push(i + SIDE * j); }
  while (queue.length) {
    const c = queue.pop()!, i = c % SIDE;
    if (!i || i === SIDE - 1 || c < SIDE || c >= SIDE * (SIDE - 1)) return true;
    for (const n of [c - 1, c + 1, c - SIDE, c + SIDE]) if (!shut[n]) { shut[n] = 1; queue.push(n); }
  }
  return false;
}

/** The boxes of what is new or changed, building pieces first, and the floors that go. */
function rowsOf(before: Studio, after: Studio): Float32Array {
  const out: number[] = [], centre = (b: Box, kind: number) => {
    const p = b.part, c = toPlan(b.frame, p.x + p.w / 2, p.z + p.d / 2);
    out.push(c.x / 1000, (p.y + p.h / 2) / 1000, c.z / 1000, p.w / 1000, p.h / 1000, p.d / 1000, -radians(b.frame), kind);
  };
  const left = (a: readonly unknown[] = [], b: readonly unknown[] = []) => { const n = new Map<string, number>(); for (const v of b) { const k = JSON.stringify(v); n.set(k, (n.get(k) ?? 0) + 1); } return a.map((v) => { const k = JSON.stringify(v), c = n.get(k) ?? 0; if (c) n.set(k, c - 1); return !c; }); };
  const pick = (s: Studio, fresh: boolean[]) => { const ports = sockets(s.blocks, s.joints); return s.blocks.flatMap((b, i) => (fresh[i] ? architecture(b, ports[i]).filter((p) => !p.detail).flatMap(hulls).map((part) => ({ part, frame: b.frame })) : [])); };
  for (const b of pick(after, left(after.blocks, before.blocks))) centre(b, b.part.support ? FLOOR : SOLID);
  const small = (x: number, y: number, z: number, w: number, h: number, d: number, yaw: number) => out.push(x / 1000, y / 1000, z / 1000, w / 1000, h / 1000, d / 1000, (yaw * Math.PI) / 180, SOLID);
  const poses = (s: Studio) => (s.models ?? []).flatMap((a) => a.poses.map((p) => ({ hash: a.hash, ...p }))), things = poses(after), fresh = left(things, poses(before));
  things.forEach((p, i) => {
    if (!fresh[i]) return;
    let b = { x: 0, y: 250, z: 0, w: 500, h: 500, d: 500 };
    try { b = bodyBounds(after.models!.find((a) => a.hash === p.hash)!.model, p.scale); } catch { /* larger than a loose thing may be: its middle is enough */ }
    small(p.x, p.y + (p.liftMm ?? 0) + b.y, p.z, b.w, b.h, b.d, p.yaw);
  });
  const signs = left(after.signs, before.signs);
  after.signs?.forEach((s, i) => { if (signs[i] && !s.soil) small(s.x, s.y, s.z, s.width, s.width / 2, 60, s.yaw); });
  for (const b of pick(before, left(before.blocks, after.blocks))) if (b.part.support) centre(b, GONE);
  return Float32Array.from(out);
}
/** Trunks stand on the ground, which only the page's own plan of it knows here: their boxes come once it is read. */
function trunks(before: Studio, after: Studio, top: (x: number, z: number) => number): number[] {
  const had = new Set(before.plants?.map((p) => p.x + "," + p.z + p.kind)), out: number[] = [];
  for (const p of after.plants ?? []) {
    if (had.has(p.x + "," + p.z + p.kind) || out.length >= 64 * ROW) continue;
    const h = Math.max(0.3, tallness(p.kind) * 2.35 * ((p.scale ?? 100) / 100)), y = top(p.x, p.z) / 1000;
    if (Number.isFinite(y)) out.push(p.x / 1000, y + h / 2, p.z / 1000, 0.3, h, 0.3, 0, SOLID);
  }
  return out;
}

/** Ground this far above a water says nothing to its shore: coast.ts tells depths from -2 m. The drawn ground, which a small map goes by, may lie a little lower. */
const CLEAR = 2000, DRAWN = 500;
/** So far round a cut the shore is compared: what lies on it, and the slope between two points, look past their own place (mm). */
const ROUND = 4000;
let levels: Landscape | undefined;
/**
 * Whether these cuts change any water. It stays the same, figure for figure, when the water's own marks and the sea do, and
 * when every point of the shore's map in and round the cuts is out of its reach, with the ground as it was and as it will be.
 */
export function wets(was: Recipe, r: Recipe, cuts: readonly { box: number[] }[]): boolean {
  if (!cuts.length) return false;
  const [a, b] = [was, r].map((v) => { const s = adjustedStudio(v); return { s, words: JSON.stringify([s?.sea, s?.marks?.filter((m) => waterTools.some((k) => k === m.kind))]) }; }) as [{ s?: Studio; words: string }, { s?: Studio; words: string }];
  if (a.words !== b.words) return true;
  const half = r.boundsMm[3], large = half > 32000, step = large ? COLUMN / SAMPLES : 500, side = (2 * half) / step, clear = CLEAR + (large ? 0 : DRAWN);
  if (levels?.half !== half) levels = new Landscape(half / 125);
  levels.refreshChannels(b.s!);
  if (!levels.wet) return false;
  const tops = [fieldReader(was).top, fieldReader(r).top], free = r.edits.filter((e) => !e.profile).map(strokeBox), cell = (v: number) => Math.min(side - 1, Math.max(0, Math.floor((v + half) / step)));
  for (const { box } of cuts) {
    const [x0, , z0, x1, , z1] = box as [number, number, number, number, number, number], w = x0 - ROUND, n = z0 - ROUND, e = x1 + ROUND, s = z1 + ROUND;
    // Somebody dug there freely: water may lie under a roof of rock, which only the drawn ground knows.
    const dug = free.some((f) => f[0]! <= e + COLUMN && f[3]! >= w - COLUMN && f[2]! <= s + COLUMN && f[5]! >= n - COLUMN);
    for (let j = cell(n); j <= cell(s); j++) for (let i = cell(w); i <= cell(e); i++) {
      const x = (i + 0.5) * step - half, z = (j + 0.5) * step - half, level = levels.level(x, z);
      if (level !== DRY && (dug || !tops.every((top) => top(x, z) >= level + clear))) return true;
    }
  }
  return false;
}

// Cold low plants can make several new detail meshes at once. Keep the most
// common species for the first picture, then install the full worker result.
// Bounded to one small batch. Never do a second pass over a forest or a whole map.
function firstGrass(roots?:PreparedRoots):PreparedRoots|undefined{
  if(!roots||roots.rows.length>=192*rootStride||roots.designs.length<2||roots.designs.length>4)return;
  const {rows,designs}=roots;
  const primary=designs.reduce((a,b)=>b.count>a.count?b:a),key=designs.indexOf(primary);
  const subset=new Float64Array(rows.length);
  let n=0;
  for(let i=0;i<rows.length;i+=rootStride)if(rows[i]===key){
    subset.set(rows.subarray(i,i+rootStride),n);
    subset[n]=0;
    n+=rootStride;
  }
  if(!n||n===rows.length)return;
  return {rows:subset.slice(0,n),designs:[primary]};
}

let base: Recipe | undefined, next: Recipe | undefined;
/** The way out again, from where they stand now, in the world of the last answer. */
export const wayAgain = (at: Body) => !next?.studio || wayOut(next.studio, at) || !wayOut(base!.studio ?? studio(), at);

export async function land(ask: LandAsk): Promise<Landed | { why: string } | { ok: true }> {
  const start = performance.now();
  // The saved words have their keys in another order than the editor's lists: read as the editor reads them, only what changed differs.
  if (ask.text) base = normalize(JSON.parse(ask.text));
  if (!base) return { why: "The world to change is missing." };
  const was = base.studio ?? studio();
  let r: Recipe, text: string, frame: Landed["frame"];
  try {
    const s = { ...was, ...ask.change } as Studio & Record<string, unknown>;
    for (const k of ask.gone) delete s[k];
    r = checked({ ...base, studio: layout(s, base.boundsMm[3], base.boundsMm[4] > 24000) });
    validateClearance(r.studio!, was);
    ({ text, frame } = strokeFrame(r));
    if (new TextEncoder().encode(text).length > MAX_BYTES - 4096) throw Error("The world is full: it has to stay below 1 MiB.");
  } catch (e) { return { why: exactWords(e) }; }
  if (ask.only) return { ok: true };
  next = r;
  const s = r.studio!, half = r.boundsMm[3], wide = half >= 160000, old = was as unknown as Record<string, unknown>, now = s as unknown as Record<string, unknown>;
  const different = (k: string) => JSON.stringify(old[k]) !== JSON.stringify(now[k]);
  const change = Object.fromEntries(Object.keys(now).filter(different).map((k) => [k, now[k]])) as Partial<Studio>, gone = Object.keys(old).filter((k) => now[k] === undefined && old[k] !== undefined);
  const pads = [foundations(base), foundations(r)], words = pads.map((l) => new Set(l.map((p) => JSON.stringify(p))));
  const moved = pads.flatMap((l, i) => l.filter((p) => !words[1 - i]!.has(JSON.stringify(p)))), solid = s.motion?.ground !== false;
  const dirty = solid ? [...new Set(foundationChunks(r, moved).map(keyOf))] : [];
  const plan = wide && solid && ask.focus ? streamedPlan(r, ask.focus, new Set(ask.tiles), dirty, false) : undefined, keys = plan?.keys ?? dirty;
  const wet = solid && wets(base, r, moved);
  const built = !!(change.blocks || change.joints), traced = s.blocks.some((b) => b.sketch || curved(b));
  const grows = !!(s.plants?.length || s.marks?.some((m) => m.kind === "forest"));
  let cover: WorkerCover | undefined, contacts: Landed["contacts"];
  const scene = !!(ask.rehearsal || ask.localPlan) && !wet && !traced && solid &&
    [...Object.keys(change), ...gone].some(k => ["effects","marks","paint","lights","atmosphere","sky","climate","ranger","rules","dive","light","sun","fill","azimuth","sounds"].includes(k)) &&
    s.sea===undefined && !s.waters?.length && was.sea===undefined && !was.waters?.length &&
    [was,s].every(layout => !layout.marks?.some(m => waterTools.some(k => k === m.kind)));
  const lowOnly = scene && [was,s].every(layout =>
    !layout.marks?.some(m => m.kind==="forest") && !layout.plants?.some(p => !isLow(p.kind)));
  if ((built || change.plants || dirty.length || scene) && (grows || scene) && solid && !traced) {
    cover = prepareCover(r, true);
    delete (cover as Partial<WorkerCover>).bed;
    if (!wet) delete cover.water;
    if (cover.plants.length >= 512) { cover.packedPlants = packPlants(cover.plants); cover.plants = []; }
    contacts = cover.contacts;
  }
  if (built && !contacts && s.blocks.length) {
    const c = new Contacts(), turn = new Matrix4();
    for (const { part: p, frame: f, one } of boxesOf(s, (p) => chipsOf(p, forShade))) {
      const at = toPlan(f, p.x + p.w / 2, p.z + p.d / 2);
      c.add(new Vector3(at.x, p.y + p.h / 2, at.z).multiplyScalar(0.001), new Vector3(p.w, p.h, p.d).multiplyScalar(0.001), new Quaternion().setFromRotationMatrix(turn.makeRotationY(-radians(f))), undefined, one);
    }
    c.bake(s.effects);
    contacts = c.snapshot();
  }
  const rows = change.plants ? Float32Array.from([...rowsOf(was, s), ...trunks(was, s, fieldReader(r).top)]) : rowsOf(was, s);
  return { text, frame, hash: await sha256Hex(text), ...(r.format ? { format: r.format } : {}), change, gone, rows, keys, plan, wet, traced, built, cover, contacts, ...(scene ? {scene,lowOnly,...(lowOnly?{firstGrass:firstGrass(cover?.roots)}:{})} : {}),
    closed: !!ask.body && built && !wayAgain(ask.body), ms: performance.now() - start };
}
/** What goes to the page without a copy. */
export function handed(answer: object): Transferable[] {
  const a = answer as Partial<Landed>;
  const c = a.cover, out = new Set<Transferable>(c?.plan.transferCover() ?? []), add = (v?: ArrayBufferView) => { if (v) out.add(v.buffer as ArrayBuffer); };
  for (const v of [a.rows, a.contacts?.data, c?.heights, c?.clear, c?.canopy, c?.roots?.rows, c?.roots?.wood?.data, c?.packedPlants?.rows, c?.water?.index, c?.probes?.at, c?.probes?.top, c?.probes?.decided, ...(c?.water?.attributes.map((x) => x.data) ?? [])]) add(v as ArrayBufferView | undefined);
  return [...out];
}
