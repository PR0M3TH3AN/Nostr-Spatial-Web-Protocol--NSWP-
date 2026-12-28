// The saved form of a full mesh, and the way to and from the mesh engine's own.
// A saved mesh holds the points themselves, packed, in tenths of a millimetre.
// Everything is a whole number or a string, so the same mesh is the same text.
// No three.js and no DOM: scripts, workers and agents read and write it as well.
import { edge, empty, ends, type Mesh, type Modifier, type Selection, type V } from "./mesh/core.js";
import { checkedModifier, evaluate } from "./mesh/modifiers.js";
import { placesOf, setPlaces } from "./mesh/places.js";
import { surface } from "./mesh/surface.js";

/** Most of each in one model. A mesh alone may use all of it. */
export const meshLimits = { points: 20000, triangles: 20000, corners: 64, sets: 32, colors: 256, side: 3200 } as const;

export type SavedMesh = {
  /** Whole mm of the box round the part's middle, as drawn when the part's own sides are the same three numbers. */
  size: [number, number, number];
  /** Three 16-bit numbers for each point: tenths of a mm from the part's middle. */
  points: string;
  /** For each face its number of corners, then the points, each as the step from the one before. */
  faces: string;
  /** Finishes beside the part's own: names, or "#" and the id of one of the model's materials. */
  slots?: string[];
  /** Runs of faces: the finish (0 is the part's own, 1 the first of `slots`) and how many faces. */
  use?: string;
  /** Colours laid over the finish, and the runs of faces that wear them. */
  colors?: number[];
  paint?: string;
  /** Shade of single points: the step to the point, then red, green and blue in hundredths. */
  tint?: string;
  /** Sharp edges: the two points and how sharp, 1–100. 100 is a hard edge; an edge that isn't here is smooth. */
  edges?: string;
  /** Places on the picture: a bit for each corner that repeats its point's last one, then the new ones, in 1/4096. */
  places?: string;
  /** Steps still open: mirror across an axis (0, 1, 2), smooth 1–3 times. */
  modifiers?: Modifier[];
  /** Named selections. */
  sets?: { name: string; kind: Selection["kind"]; ids: string }[];
};
const keys = ["size", "points", "faces", "slots", "use", "colors", "paint", "tint", "edges", "places", "modifiers", "sets"];
export const setName = /^[A-Za-z0-9 _.-]{1,40}$/;

const bad = (): never => { throw Error("This mesh is damaged or was made another way."); };
const digits = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const worth = new Int16Array(128).fill(-1);
[...digits].forEach((c, i) => { worth[c.charCodeAt(0)] = i; });
function text(bytes: ArrayLike<number>) {
  const out: string[] = [];
  for (let i = 0; i < bytes.length; i += 3) {
    const left = bytes.length - i, n = bytes[i]! * 65536 + (bytes[i + 1] ?? 0) * 256 + (bytes[i + 2] ?? 0);
    out.push(digits[n >> 18]! + digits[(n >> 12) & 63] + (left > 1 ? digits[(n >> 6) & 63] : "") + (left > 2 ? digits[n & 63] : ""));
  }
  return out.join("");
}
class Reader {
  readonly bytes: Uint8Array;
  at = 0;
  constructor(s: unknown) {
    if (typeof s !== "string" || !s || s.length % 4 === 1) bad();
    const t = s as string;
    this.bytes = new Uint8Array(Math.floor(t.length * 3 / 4));
    let n = 0, bits = 0, k = 0;
    for (let i = 0; i < t.length; i++) {
      const v = worth[t.charCodeAt(i)] ?? -1;
      if (v < 0) bad();
      n = (n << 6 | v) & 0xffff;
      if ((bits += 6) >= 8) this.bytes[k++] = n >> (bits -= 8) & 255;
    }
    // One text for one list of bytes.
    if (n & ((1 << bits) - 1)) bad();
  }
  get done() { return this.at === this.bytes.length; }
  byte() { return this.at < this.bytes.length ? this.bytes[this.at++]! : bad(); }
  short() { const n = this.byte() + this.byte() * 256; return n > 32767 ? n - 65536 : n; }
  count(): number {
    let n = 0, k = 1;
    for (let i = 0; i < 4; i++, k *= 128) {
      const b = this.byte();
      n += (b & 127) * k;
      if (b < 128) return i && !b ? bad() : n;
    }
    return bad();
  }
  step() { const n = this.count(); return n % 2 ? -(n + 1) / 2 : n / 2; }
}
class Writer {
  readonly bytes: number[] = [];
  short(n: number) { if (n < -32768 || n > 32767) throw Error("Keep a mesh within 3.2 metres of its middle."); this.bytes.push(n & 255, n >> 8 & 255); }
  count(n: number) { for (; n > 127; n = Math.floor(n / 128)) this.bytes.push(n % 128 + 128); this.bytes.push(n); }
  step(n: number) { this.count(n < 0 ? -2 * n - 1 : 2 * n); }
  get text() { return text(this.bytes); }
}
const runs = (list: number[]) => {
  const w = new Writer();
  for (let i = 0; i < list.length;) {
    let n = 1;
    while (list[i + n] === list[i]) n++;
    w.count(list[i]!); w.count(n);
    i += n;
  }
  return w.text;
};
function readRuns(s: string, count: number, most: number) {
  const r = new Reader(s), out: number[] = [];
  while (!r.done) {
    const value = r.count(), n = r.count();
    if (value > most || !n || value === out.at(-1) || out.length + n > count) bad();
    for (let i = 0; i < n; i++) out.push(value);
  }
  return out.length === count && out.some(Boolean) ? out : bad();
}

/** `own`: what the engine calls the part's own finish. */
export function openMesh(s: SavedMesh, own: string): Mesh {
  if (!s || typeof s !== "object" || Array.isArray(s) || Object.keys(s).some(k => !keys.includes(k))) bad();
  if (!Array.isArray(s.size) || s.size.length !== 3 || s.size.some(n => !Number.isInteger(n) || n < 1 || n > 2 * meshLimits.side)) bad();
  const m = empty(), p = new Reader(s.points), f = new Reader(s.faces);
  if (p.bytes.length % 6 || p.bytes.length / 6 > meshLimits.points) throw Error("Use up to " + meshLimits.points.toLocaleString("en-US") + " points.");
  while (!p.done) {
    const v = [p.short(), p.short(), p.short()];
    if (v.some((n, i) => Math.abs(n) > s.size[i]! * 5)) bad();
    m.points.push(v.map(n => n / 10) as V);
  }
  const used = new Uint8Array(m.points.length);
  let last = 0, triangles = 0;
  while (!f.done) {
    const n = f.count(), v: number[] = [];
    if (n < 3 || n > meshLimits.corners) bad();
    if ((triangles += n - 2) > meshLimits.triangles) throw Error("Use up to " + meshLimits.triangles.toLocaleString("en-US") + " triangles.");
    for (let i = 0; i < n; i++) {
      last += f.step();
      if (!m.points[last] || v.includes(last)) bad();
      used[last] = 1;
      v.push(last);
    }
    m.faces.push({ v, color: 0xffffff, material: own });
  }
  if (!m.faces.length || used.includes(0)) bad();
  if ((s.slots === undefined) !== (s.use === undefined) || (s.colors === undefined) !== (s.paint === undefined)) bad();
  if (s.slots) {
    if (!Array.isArray(s.slots) || !s.slots.length || s.slots.length > 16 || new Set(s.slots).size !== s.slots.length || s.slots.includes(own)) bad();
    const use = readRuns(s.use!, m.faces.length, s.slots.length);
    if (s.slots.some((_, i) => !use.includes(i + 1))) bad();
    m.faces.forEach((face, i) => { if (use[i]) face!.material = s.slots![use[i]! - 1]!; });
  }
  if (s.colors) {
    if (!Array.isArray(s.colors) || !s.colors.length || s.colors.length > meshLimits.colors || new Set(s.colors).size !== s.colors.length ||
        s.colors.some(n => !Number.isInteger(n) || n < 0 || n >= 0xffffff)) bad();
    const paint = readRuns(s.paint!, m.faces.length, s.colors.length);
    if (s.colors.some((_, i) => !paint.includes(i + 1))) bad();
    m.faces.forEach((face, i) => { if (paint[i]) face!.color = s.colors![paint[i]! - 1]!; });
  }
  if (s.tint !== undefined) {
    const r = new Reader(s.tint);
    for (let i = -1; !r.done;) {
      i += r.count() + 1;
      if (i >= m.points.length) bad();
      m.tint.set(i, [r.byte() / 100, r.byte() / 100, r.byte() / 100]);
    }
  }
  if (s.edges !== undefined) {
    const sides = new Set<number>();
    for (const face of m.faces) face!.v.forEach((a, i, v) => sides.add(edge(a, v[(i + 1) % v.length]!)));
    const r = new Reader(s.edges);
    for (let a = 0, before = -1; !r.done;) {
      a += r.count();
      const e = a * 65536 + a + 1 + r.count(), weight = r.byte();
      if (e <= before || !sides.has(e) || !weight || weight > 100) bad();
      m.creases.set(before = e, weight / 100);
    }
  }
  if (s.places !== undefined) {
    const r = new Reader(s.places), corners = m.faces.reduce((n, face) => n + face!.v.length, 0);
    const same = Array.from({ length: Math.ceil(corners / 8) }, () => r.byte());
    const known = new Map<number, [number, number]>();
    let k = 0;
    for (const face of m.faces) setPlaces(face!.v, face!.v.flatMap(i => {
      const again = same[k >> 3]! >> (k++ & 7) & 1;
      const at = again ? known.get(i) ?? bad() : [r.short(), r.short()] as [number, number];
      const old = known.get(i);
      if (!again && old && old[0] === at[0] && old[1] === at[1]) bad();
      known.set(i, at);
      return at.map(n => n / 4096);
    }));
    if (!r.done || corners % 8 && same.at(-1)! >> corners % 8) bad();
  }
  if (s.modifiers !== undefined) {
    if (!Array.isArray(s.modifiers) || !s.modifiers.length || s.modifiers.length > 4) bad();
    m.modifiers = s.modifiers.map(checkedModifier);
  }
  if (s.sets !== undefined) {
    if (!Array.isArray(s.sets) || !s.sets.length || s.sets.length > meshLimits.sets) bad();
    for (const set of s.sets) {
      if (!set || Object.keys(set).length !== 3 || !["point", "edge", "face"].includes(set.kind) || !setName.test(set.name) || m.groups.has(set.name)) bad();
      const r = new Reader(set.ids), ids: number[] = [];
      for (let i = 0; !r.done;) {
        // An edge is two points, any other a step from the one before.
        if (set.kind === "edge") {
          const a = i += r.count(), b = a + 1 + r.count();
          if (b >= m.points.length) bad();
          ids.push(edge(a, b));
        } else {
          i += r.count();
          if (i >= (set.kind === "face" ? m.faces : m.points).length || i === ids.at(-1)) bad();
          ids.push(i);
        }
      }
      m.groups.set(set.name, { kind: set.kind, ids });
    }
  }
  return m;
}

/** What the engine calls a face that nobody gave a finish. */
const plain = "Clay", grey = 0xada69c;
const tenth = (n: number) => Math.round(n * 10) || 0;
/**
 * A mesh of the engine as a part keeps it. `middle` is where the part has to stand, in whole mm: add it to the part's
 * own place. Empty slots go, and `points` and `faces` say which number each one has now, for a selection to follow.
 * `box`: keep the part where it is, in this box, which has to hold the mesh.
 */
export function saveMesh(m: Mesh, own: string, box?: SavedMesh["size"]) {
  const live = m.faces.flatMap((f, i) => f ? [i] : []);
  if (!live.length) throw Error("The mesh has no faces.");
  const mirrored = new Set(m.modifiers.filter(x => x[0] === "mirror").map(x => x[1]));
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  const include = (v: V) => v.forEach((n, i) => { low[i] = Math.min(low[i]!, tenth(n)); high[i] = Math.max(high[i]!, tenth(n)); });
  const inUse = new Set(live.flatMap(i => m.faces[i]!.v));
  // A mirrored half keeps its middle on the mirror.
  for (const i of inUse) include(m.points[i]!);
  const middle = low.map((n, i) => box || mirrored.has(i) ? 0 : Math.round((n + high[i]!) / 20) || 0) as V;
  const size = box ?? middle.map((c, i) => Math.max(1, Math.ceil(Math.max(high[i]! - 10 * c, 10 * c - low[i]!) / 5))) as V;

  const points = new Map<number, number>(), faces = new Map(live.map((id, i) => [id, i]));
  const p = new Writer(), f = new Writer();
  m.points.forEach((v, i) => {
    if (!v || !inUse.has(i)) return;
    points.set(i, points.size);
    v.forEach((n, k) => p.short(tenth(n) - 10 * middle[k]!));
  });
  let last = 0;
  for (const id of live) {
    const { v } = m.faces[id]!;
    f.count(v.length);
    for (const i of v) { const n = points.get(i)!; f.step(n - last); last = n; }
  }
  const out: SavedMesh = { size, points: p.text, faces: f.text };

  const index = <T>(list: T[], value: T, base: T) => value === base ? 0 : (list.includes(value) || list.push(value), list.indexOf(value) + 1);
  const slots: string[] = [], colors: number[] = [];
  const use = live.map(id => index(slots, m.faces[id]!.material === plain ? own : m.faces[id]!.material, own)), paint = live.map(id => index(colors, m.faces[id]!.material === plain && m.faces[id]!.color === grey ? 0xffffff : m.faces[id]!.color, 0xffffff));
  if (slots.length) Object.assign(out, { slots, use: runs(use) });
  if (colors.length) Object.assign(out, { colors, paint: runs(paint) });

  const tints = [...m.tint].filter(([i, v]) => points.has(i) && v.some(n => Math.round(n * 100) !== 100)).sort((a, b) => a[0] - b[0]);
  if (tints.length) {
    const w = new Writer();
    let before = -1;
    for (const [i, v] of tints) {
      const n = points.get(i)!;
      w.count(n - before - 1);
      w.bytes.push(...v.map(x => Math.max(0, Math.min(255, Math.round(x * 100)))));
      before = n;
    }
    out.tint = w.text;
  }
  const sides = new Set(live.flatMap(id => m.faces[id]!.v.map((a, i, v) => edge(a, v[(i + 1) % v.length]!))));
  const renamed = (e: number) => { const [a, b] = ends(e); return edge(points.get(a!)!, points.get(b!)!); };
  const sharp = [...m.creases].filter(([e, w]) => sides.has(e) && Math.round(w * 100) > 0).map(([e, w]) => [renamed(e), Math.round(w * 100)] as const).sort((a, b) => a[0] - b[0]);
  if (sharp.length) {
    const w = new Writer();
    let before = 0;
    for (const [e, weight] of sharp) {
      const [a, b] = ends(e) as [number, number];
      w.count(a - before); w.count(b - a - 1); w.bytes.push(weight);
      before = a;
    }
    out.edges = w.text;
  }
  if (live.some(id => placesOf(m.faces[id]!.v))) {
    const corners = live.reduce((n, id) => n + m.faces[id]!.v.length, 0), same: number[] = Array(Math.ceil(corners / 8)).fill(0), w = new Writer();
    const known = new Map<number, string>();
    let k = 0;
    for (const id of live) {
      const { v } = m.faces[id]!, at = placesOf(v);
      v.forEach((i, j) => {
        const pair = [0, 1].map(x => Math.round((at?.[2 * j + x] ?? 0) * 4096) || 0);
        if (pair.some(n => Math.abs(n) > 32767)) throw Error("Keep a texture within eight repeats.");
        if (known.get(i) === pair.join()) same[k >> 3]! |= 1 << (k & 7);
        else { pair.forEach(n => w.short(n)); known.set(i, pair.join()); }
        k++;
      });
    }
    out.places = text([...same, ...w.bytes]);
  }
  if (m.modifiers.length) out.modifiers = m.modifiers.map(x => [...x] as Modifier);
  const sets = [...m.groups].flatMap(([name, s]) => {
    const ids = s.kind === "edge" ? s.ids.filter(e => sides.has(e)).map(renamed) : s.ids.flatMap(i => (s.kind === "face" ? faces : points).get(i) ?? []);
    if (!ids.length) return [];
    const w = new Writer();
    let before = 0;
    for (const n of [...new Set(ids)].sort((a, b) => a - b)) {
      if (s.kind === "edge") { const [a, b] = ends(n) as [number, number]; w.count(a - before); w.count(b - a - 1); before = a; }
      else { w.count(n - before); before = n; }
    }
    return [{ name, kind: s.kind, ids: w.text }];
  });
  if (sets.length) out.sets = sets;
  return { mesh: out, middle, points, faces };
}

export type OpenMesh = { mesh: Mesh; shown: Mesh; surface: ReturnType<typeof surface>; triangles: number };
// The same few meshes are read again at each change of a model. Keep the last
// ones by their whole text: a mesh that was changed in place is another text.
const kept = new Map<string, OpenMesh>();
/** A saved mesh, checked, with its open steps worked out. Read it only: everyone gets the same one. */
export function meshOf(s: SavedMesh, own: string): OpenMesh {
  const key = own + JSON.stringify(s);
  let found = kept.get(key);
  if (found) kept.delete(key);
  else {
    const mesh = openMesh(s, own);
    let most = mesh.faces.reduce((n, f) => n + f!.v.length - 2, 0);
    for (const [kind, n] of mesh.modifiers) most *= kind === "mirror" ? 2 : 2 * 4 ** (n - 1);
    if (most > meshLimits.triangles * 2) throw Error("Smooth fewer times: the mesh would pass " + meshLimits.triangles.toLocaleString("en-US") + " triangles.");
    const shown = mesh.modifiers.length ? evaluate(mesh) : mesh, drawn = surface(shown), triangles = drawn.index.length / 3;
    if (triangles > meshLimits.triangles) throw Error("Use up to " + meshLimits.triangles.toLocaleString("en-US") + " triangles.");
    found = { mesh, shown, surface: drawn, triangles };
  }
  kept.set(key, found);
  if (kept.size > 48) kept.delete(kept.keys().next().value!);
  return found;
}
