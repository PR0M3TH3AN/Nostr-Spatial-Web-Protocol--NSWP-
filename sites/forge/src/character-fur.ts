/**
 * Fur: a few thin skins over the body, each with fewer hairs than the one below, so that it has depth and a ragged outline. Close by
 * several, farther off one with whole tufts, and from afar the figure as it was modelled. Skins and body together stay inside what a
 * figure may have (7,000 triangles near by, 3,000 farther off), and are drawn in two draws for all copies.
 */
import * as T from "three";
import type { ChrFigure, ChrLevel } from "./character-skin.js";
import { chrCorners, chrHolder, chrHollow, chrSmooth, chrTurns, chrWeld } from "./character-fine.js";

type V = readonly [number, number, number];
/**
 * How the coat lies: at each place which way the hair goes, and how long it is, in millimetres on the shepherd as modelled (nose to
 * +Z). Left and right are alike, `way` too. Between the places it goes over from one to the next. A hand that strokes it is to change
 * these, and nothing else.
 */
export type ChrCoat = { place: string; at: V; reach: number | V; way: V; length: number; /** Counts more than its neighbours. */ firm?: number };
export const chrCoat: readonly ChrCoat[] = [
  { place: "muzzle", at: [0, 595, 490], reach: 85, way: [0, 0.1, -1], length: 3 },
  { place: "brow", at: [35, 690, 405], reach: 60, way: [0.1, 0.6, -1], length: 6 },
  { place: "crown", at: [0, 740, 310], reach: 75, way: [0, 0.1, -1], length: 14 },
  { place: "cheek", at: [118, 590, 325], reach: 62, way: [0.3, -0.6, -1], length: 32 },
  // Hair of the head stands up round it, and hides where it begins.
  { place: "root of the ear", at: [98, 700, 300], reach: [62, 26, 62], way: [0.35, 1, -0.55], length: 30, firm: 3 },
  { place: "ear", at: [105, 785, 305], reach: 70, way: [0.2, 1, -0.2], length: 7 },
  { place: "throat", at: [0, 530, 385], reach: 80, way: [0, -1, -0.3], length: 26 },
  // The collar holds it down.
  { place: "collar", at: [0, 526, 245], reach: [400, 24, 260], way: [0, -1, -0.5], length: 7, firm: 14 },
  { place: "nape", at: [0, 640, 190], reach: 95, way: [0, -0.5, -1], length: 44 },
  { place: "side of the neck", at: [130, 590, 240], reach: 70, way: [0.1, -1, -0.8], length: 46 },
  { place: "ruff", at: [145, 430, 235], reach: 95, way: [0.1, -1, -0.5], length: 52 },
  { place: "chest", at: [0, 385, 360], reach: 100, way: [0, -1, -0.1], length: 52 },
  { place: "withers", at: [0, 570, 90], reach: 85, way: [0, -0.1, -1], length: 38 },
  { place: "back", at: [0, 550, -90], reach: [110, 60, 130], way: [0, 0, -1], length: 26 },
  { place: "rump", at: [0, 540, -290], reach: 90, way: [0, -0.2, -1], length: 30 },
  { place: "flank", at: [130, 430, -40], reach: [60, 90, 170], way: [0, -0.5, -1], length: 27 },
  { place: "belly", at: [0, 285, 20], reach: [140, 55, 170], way: [0, -1, -0.8], length: 42 },
  { place: "haunch", at: [130, 340, -200], reach: 80, way: [0, -1, -0.5], length: 24 },
  { place: "back of the thigh", at: [95, 370, -330], reach: 62, way: [0, -1, -0.5], length: 46 },
  { place: "shoulder", at: [140, 340, 200], reach: 70, way: [0, -1, -0.4], length: 26 },
  { place: "elbow", at: [100, 270, 105], reach: 45, way: [0, -1, -0.7], length: 30 },
  { place: "leg", at: [105, 170, 0], reach: [70, 70, 400], way: [0, -1, -0.15], length: 8 },
  { place: "paw", at: [108, 30, 0], reach: [90, 50, 400], way: [0, -0.4, 1], length: 4 },
  { place: "root of the tail", at: [0, 465, -350], reach: 60, way: [0, -0.7, -1], length: 38 },
  { place: "tail", at: [28, 300, -500], reach: 100, way: [0.1, -1, -0.7], length: 66 },
  { place: "tip of the tail", at: [120, 270, -700], reach: 75, way: [0.35, 0.35, -1], length: 56 },
];
/** Of its length a hair stands off by this much. The rest lies along the body. */
const lift = 0.42;
/** Skins between the body and the tips. Where hair is short fewer of them are drawn. A headset may do with three. */
export const chrSkins = 6;
/** Triangles near by and farther off. The first is for the one animal nearest to the eye. */
export const chrFurLimit = [9000, 3000] as const;
/** Metres the hair sheet covers, along the hair and across. */
const span = 0.096;
const fur = 7;

export function chrCoatAt([x, y, z]: V, coat = chrCoat) {
  let sum = 0, length = 0;
  const way = [0, 0, 0], s = x < 0 ? -1 : 1;
  for (const c of coat) {
    const r = typeof c.reach === "number" ? [c.reach, c.reach, c.reach] : c.reach;
    // The tail's own places aren't mirrored: it lies to one side.
    const px = c.place.includes("tail") ? x : Math.abs(x);
    const w = (c.firm ?? 1) * Math.exp(-(((px - c.at[0]) / r[0]) ** 2) - ((y - c.at[1]) / r[1]) ** 2 - ((z - c.at[2]) / r[2]) ** 2) + 1e-9;
    sum += w;
    length += w * c.length;
    way[0] += w * c.way[0] * (c.place.includes("tail") ? 1 : s);
    way[1] += w * c.way[1];
    way[2] += w * c.way[2];
  }
  const l = Math.hypot(...way) || 1;
  return { length: length / sum, way: way.map((v) => v / l) as unknown as V };
}

/** The nearest of the 26 ways to a cube's sides, edges and corners. */
const nearest = (n: readonly number[]) => {
  const m = Math.max(...n.map(Math.abs)) || 1, r = n.map((v) => Math.round((1.3 * v) / m) || 0).map((v) => Math.max(-1, Math.min(1, v))), l = Math.hypot(...r) || 1;
  return r.map((v) => v / l);
};
/**
 * Along the hair and across it, for one triangle, millimetres. Limbs, tail and neck are rolled off. On the trunk the hair turns too
 * much for that: there each triangle gets one of a few flat views, so that most neighbours share theirs.
 */
function lie(name: string, ruff: boolean, p: readonly V[], out: readonly number[], way: readonly number[]) {
  const tail = [[0, 485, -294], [0, 409, -417], [17, 331, -466], [36, 258, -522], [62, 227, -588], [91, 237, -661], [135, 312, -726]] as const;
  const round = (r: number, angle: (q: V) => number, along: (q: V) => number) => {
    const a = chrTurns(p.map(angle)), n = Math.max(1, Math.round((2 * Math.PI * r) / (span * 1000)));
    return p.map((q, i) => [along(q), (a[i] / (2 * Math.PI)) * n * span * 1000]);
  };
  if (/^foot/.test(name)) {
    const s = Math.sign(p[0][0] + p[1][0] + p[2][0]), front = p[0][2] > -50;
    return round(45, (q) => Math.atan2(q[0] - s * 105, q[2] - (front ? 180 : -260)), (q) => -q[1]);
  }
  if (name === "tail") {
    const mid = (z: number) => {
      const i = Math.max(1, tail.findIndex((t) => t[2] <= z)), a = tail[i - 1], b = tail[i], t = Math.max(0, Math.min(1, (z - a[2]) / (b[2] - a[2])));
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    };
    return round(62, (q) => { const m = mid(q[2]); return Math.atan2(q[0] - m[0], q[1] - m[1]); }, (q) => -1.25 * q[2] - 0.2 * q[1]);
  }
  if (/^ear/.test(name)) return round(32, (q) => Math.atan2(q[0] - Math.sign(q[0]) * 95, q[2] - 306), (q) => q[1]);
  if (/^(head|jaw|brow)/.test(name)) return round(75, (q) => Math.atan2(q[0], q[1] - 610), (q) => -q[2]);
  if (ruff) return round(140, (q) => Math.atan2(q[0], q[2] - 235), (q) => -q[1] - 0.25 * q[2]);
  const n = nearest(out), a = nearest(Math.abs(n[1]) > 0.9 ? [0, 0, -1] : [0, -1, 0]), d = a[0] * n[0] + a[1] * n[1] + a[2] * n[2];
  const down = a.map((v, k) => v - n[k] * d), l = Math.hypot(...down), u = down.map((v) => v / l), v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  const dot = (b: readonly number[], c: readonly number[]) => b[0] * c[0] + b[1] * c[1] + b[2] * c[2];
  const step = Math.PI / 6, angle = Math.round(Math.atan2(dot(way, v), dot(way, u)) / step) * step, c = Math.cos(angle), s = Math.sin(angle);
  return p.map((q) => { const x = dot(q, u), y = dot(q, v); return [x * c + y * s, y * c - x * s]; });
}

/** Works out one level once, for the body and for each kind of skin. Corner numbers: along, across (metres), length (metres), which way (3), and for the skins how high (0 to 1). */
function comb(figure: ChrFigure, level: ChrLevel, measure: V) {
  const weld = chrWeld(level), normal = chrSmooth(level, weld), at = (i: number): V => [0, 1, 2].map((k) => (level.position[3 * i + k] * 1000) / measure[k]) as unknown as V;
  // Parts that hang together: the ruff is one of its own round the neck.
  const whole = Uint32Array.from(weld), find = (i: number) => { while (whole[i] !== i) i = whole[i] = whole[whole[i]]; return i; };
  for (let t = 0; t < level.index.length; t += 3) for (const k of [1, 2]) whole[find(weld[level.index[t + k]])] = find(weld[level.index[t]]);
  const count = new Map<number, number>();
  for (let t = 0; t < level.index.length; t += 3) { const r = find(weld[level.index[t]]); count.set(r, (count.get(r) ?? 0) + 1); }
  const trunk = [...count].sort((a, b) => b[1] - a[1])[0][0];
  // In a crease between two limbs there is no room for long hair.
  const hollow = chrHollow(level, weld, normal);
  const coat = Array.from(weld, (_, i) => {
    const { way, length } = chrCoatAt(at(i)), n = [0, 1, 2].map((k) => normal[3 * i + k]), d = way[0] * n[0] + way[1] * n[1] + way[2] * n[2];
    const flat = way.map((v, k) => v - n[k] * d), l = Math.hypot(...flat) || 1;
    // A skin goes along with its hair where the body ends or bulges. In a crease it stays, so that nothing lies bare there.
    const goes = 1 - Math.min(1, Math.max(0, hollow[i] - 0.05) / 0.25);
    return { length: (length / 1000) * (1 - 0.75 * Math.max(0, hollow[i])), way: flat.map((v) => v / l), goes };
  });
  const box = new Map<number, { near: number; z: [number, number]; y: number }>();
  for (const i of level.index) {
    const r = find(weld[i]), [x, y, z] = at(i), b = box.get(r) ?? box.set(r, { near: 1e9, z: [1e9, -1e9], y: -1e9 }).get(r)!;
    b.near = Math.min(b.near, Math.abs(x)); b.y = Math.max(b.y, y); b.z = [Math.min(b.z[0], z), Math.max(b.z[1], z)];
  }
  const head = (points: readonly number[]) => figure.joints[chrHolder(level, points[0])].name === "head";
  const tuft = (points: readonly number[]) => { const b = box.get(find(weld[points[0]]))!; return head(points) && b.near > 55 && b.y < 670 && b.z[0] + b.z[1] < 765; };
  // On the small shapes of the face the hair is only painted.
  const few = level === figure.levels[0] ? 100 : 40;
  const small = (points: readonly number[]) => /^(jaw|brow|foot)/.test(figure.joints[chrHolder(level, points[0])].name) || (head(points) && (count.get(find(weld[points[0]])) ?? 0) < few && !tuft(points));
  const numbers = (points: readonly number[], high: number) => {
    const name = figure.joints[chrHolder(level, points[0])].name, mean = (of: (i: number, k: number) => number) => [0, 1, 2].map((k) => points.reduce((s, i) => s + of(i, k), 0) / 3);
    const along = lie(name, find(weld[points[0]]) !== trunk, points.map(at), mean((i, k) => normal[3 * i + k]), mean((i, k) => coat[i].way[k]));
    return points.map((i, c) => [along[c][0] / 1000, along[c][1] / 1000, small(points) ? Math.min(0.009, coat[i].length) : coat[i].length, ...coat[i].way.map((v) => v * coat[i].goes), high]);
  };
  const done = ({ level: l, extra }: { level: ChrLevel; extra: Float32Array }, from: readonly number[]): ChrPelt => ({ level: l, extra, other: other(from) });
  const mixed = chrBorders(figure, level, weld, normal, (i) => (count.get(find(weld[i])) ?? 0) < few), other = (from: readonly number[]) => Uint8Array.from(from.flatMap((i) => [0, 1, 2, 3].map((k) => mixed[4 * i + k])));
  type Shells = { room: number; which: "one" | "outer" | "inner"; skins: number };
  return (shells?: Shells): ChrPelt => {
    if (!shells) { const c = chrCorners(level, 7, (_, points) => (level.surface[points[0]] === fur ? numbers(points, 0) : points.map(() => [0, 0, 0, 0, 0, 0, 0]))); return done(c, c.from); }
    const long = Array.from({ length: level.index.length / 3 }, (_, t) => {
      const points = [0, 1, 2].map((k) => level.index[3 * t + k]);
      return level.surface[points[0]] !== fur || small(points) ? 0 : (coat[points[0]].length + coat[points[1]].length + coat[points[2]].length) / 3;
    });
    const { skins, which } = shells, one = which === "one";
    // Keep the whole modeled animal. Spend only the triangles left over
    // on shells, giving long tufts first claim on additional layers.
    const many = new Uint8Array(long.length);
    const candidates: {t:number; weight:number}[]=[];
    long.forEach((length,t)=>{
      if(length<.0095)return;
      const layers=which==="inner" ? skins-1 : 1;
      for(let layer=0;layer<layers;layer++)candidates.push({t,weight:length/(1+.5*layer)});
    });
    candidates.sort((a,b)=>b.weight-a.weight);
    for(let i=0;i<Math.min(shells.room,candidates.length);i++)many[candidates[i].t]++;
    // The outermost first, so that what lies behind needn't be drawn.
    const parts: ChrPelt[] = [];
    for (let k = one ? 1 : which === "outer" ? skins : skins - 1; k > (which === "outer" ? skins - 1 : 0); k--) {
      const high = one ? 0.5 : k / (skins + 0.6);
      const part = chrCorners(level, 7, (t, points) => {
        const n = many[t], here = which !== "inner" ? n : Array.from({ length: n }, (_, i) => Math.ceil(((i + 0.6) * (skins - 1)) / n)).includes(k);
        return here ? numbers(points, high) : undefined;
      });
      part.level.normal = Float32Array.from(part.from.flatMap((i) => [normal[3 * i], normal[3 * i + 1], normal[3 * i + 2]]));
      if (part.from.length) parts.push(done(part, part.from));
    }
    return chrJoin(parts);
  };
}
/**
 * Where two colours of the coat meet, hairs of both stand among each other: for each point the colour on the other side, and how many
 * of its hairs have it (half of them on the border itself).
 */
function chrBorders(figure: ChrFigure, level: ChrLevel, weld: Uint32Array, normal: Float32Array, little: (i: number) => boolean) {
  const n = weld.length, out = new Uint8Array(4 * n), p = level.position, c = level.color, seen = new Set<string>(), size = 0.075, cells = new Map<number, number[]>();
  const cell = (i: number, k: number) => Math.floor(p[3 * i + k] / size) + 32, key3 = (x: number, y: number, z: number) => x + 64 * (y + 64 * z);
  for (let i = 0; i < n; i++) {
    const key = weld[i] + ":" + c[3 * i] + "," + c[3 * i + 1] + "," + c[3 * i + 2];
    if (level.surface[i] === fur && !seen.has(key)) { seen.add(key); const at = key3(cell(i, 0), cell(i, 1), cell(i, 2)); cells.get(at)?.push(i) ?? cells.set(at, [i]); }
  }
  for (let i = 0; i < n; i++) {
    if (level.surface[i] !== fur) continue;
    const reach = little(i) ? 0.012 : 0.03;
    let same = 0, others = 0, r = 0, g = 0, b = 0;
    for (let q = 0; q < 27; q++) for (const j of cells.get(key3(cell(i, 0) + (q % 3) - 1, cell(i, 1) + (Math.floor(q / 3) % 3) - 1, cell(i, 2) + Math.floor(q / 9) - 1)) ?? []) {
      const d = Math.hypot(p[3 * i] - p[3 * j], p[3 * i + 1] - p[3 * j + 1], p[3 * i + 2] - p[3 * j + 2]);
      if (d > size || normal[3 * i] * normal[3 * j] + normal[3 * i + 1] * normal[3 * j + 1] + normal[3 * i + 2] * normal[3 * j + 2] < -0.2) continue;
      const w = Math.exp(-((d / reach) ** 2)), off = Math.hypot(c[3 * i] - c[3 * j], c[3 * i + 1] - c[3 * j + 1], c[3 * i + 2] - c[3 * j + 2]), foreign = w * Math.min(1, Math.max(0, (off - 22) / 25));
      same += w - foreign; others += foreign; r += foreign * c[3 * j]; g += foreign * c[3 * j + 1]; b += foreign * c[3 * j + 2];
    }
    if (others > 1e-4) out.set([r / others, g / others, b / others, 255 * Math.min(0.5, others / (same + others))].map(Math.round), 4 * i);
  }
  return out;
}
function chrJoin(parts: readonly ChrPelt[]): ChrPelt {
  const all = <K extends keyof ChrLevel>(k: K) => { const out = new (parts[0].level[k].constructor as new (n: number) => ChrLevel[K])(parts.reduce((n, p) => n + p.level[k].length, 0)); let at = 0; for (const p of parts) { out.set(p.level[k], at); at += p.level[k].length; } return out; };
  const index: number[] = [], extra: number[] = [], other: number[] = [];
  let at = 0;
  for (const p of parts) { for (const i of p.level.index) index.push(i + at); for (const v of p.extra) extra.push(v); for (const v of p.other) other.push(v); at += p.level.surface.length; }
  return { level: { position: all("position"), normal: all("normal"), color: all("color"), surface: all("surface"), joint: all("joint"), weight: all("weight"), index: new Uint16Array(index) } as ChrLevel, extra: new Float32Array(extra), other: new Uint8Array(other) };
}

export type ChrPelt = { level: ChrLevel; extra: Float32Array; /** The colour across the nearest border, and how much of it. */ other: Uint8Array };
/** The body and its skins, near by and farther off. Nothing for a figure without a coat. */
export function chrPelt(figure: ChrFigure, skins = chrSkins): { body: [ChrPelt, ChrPelt]; skin: [ChrPelt, ChrPelt] } | undefined {
  if ((figure.id !== "dog" && figure.id !== "wolf") || figure.materials[fur]?.name!=="fur") return;
  const measure: V = figure.id === "wolf" ? [1.105, 1.105, 1.15] : [1, 1, 1], near = figure.levels[0], middle = figure.levels[1], size = (l: ChrLevel) => l.index.length / 3;
  // The outermost skin gives the outline, so it has the finest shape there is. Those below it are only seen through it.
  const groomed = comb(figure, middle, measure), full = comb(figure, near, measure);
  const outer = full({ room: Math.floor((chrFurLimit[0]-size(near))*.55), which: "outer", skins });
  const inner = groomed({ room: chrFurLimit[0] - size(near) - size(outer.level), which: "inner", skins });
  return {
    body: [full(), groomed()],
    skin: [chrJoin([outer, inner]), groomed({ room: chrFurLimit[1] - size(middle), which: "one", skins })],
  };
}

// Bound the actual hair tips in the rest pose for every joint that can
// move them. A skinned point is a weighted average, so if all the boxes
// are behind the same plane, every blended point is behind it too.
export class ChrFurBounds {
  private boxes=new Map<number,T.Box3>();
  private direction=new T.Vector3();
  constructor({level,extra}:ChrPelt){
    const p=new T.Vector3(),n=new T.Vector3(),way=new T.Vector3();
    for(let i=0;i<level.surface.length;i++){
      const at=i*7, high=extra[at+6], length=extra[at+2]*high;
      p.fromArray(level.position,i*3)
        .addScaledVector(n.fromArray(level.normal,i*3),length*lift)
        .addScaledVector(way.fromArray(extra,at+3),length*Math.sqrt(1-lift*lift)*(.35+.65*high));
      for(let j=i*4;j<i*4+4;j++)if(level.weight[j]){
        const joint=level.joint[j];
        if(!this.boxes.has(joint))this.boxes.set(joint,new T.Box3());
        this.boxes.get(joint)!.expandByPoint(p);
      }
    }
  }
  visible(eye:{x:number;y:number;z:number},reach:number,data:Float32Array,offset:number){
    const v=this.direction.set(eye.x-data[offset+12],eye.y-data[offset+13],eye.z-data[offset+14]).normalize();
    // Leave room for either eye and rounding at the very end of the fade.
    const plane=v.x*eye.x+v.y*eye.y+v.z*eye.z-reach-.05;
    for(const [joint,box] of this.boxes){
      const at=offset+16*joint;
      let tip=v.x*data[at+12]+v.y*data[at+13]+v.z*data[at+14];
      for(let k=0;k<3;k++){
        const a=at+4*k, projection=v.x*data[a]+v.y*data[a+1]+v.z*data[a+2];
        tip+=projection*(projection>0?box.max:box.min).getComponent(k);
      }
      if(tip>=plane)return true;
    }
    return false;
  }
}

/** Hair lying side by side: how high each point of it reaches, how light the hair is, and the same for whole tufts. Made once by the device. */
export function chrHair() {
  const side = 256, area = side * side, high = new Float32Array(area), tone = new Float32Array(area).fill(0.5), out = new Uint8Array(4 * area);
  let seed = 0x51f15e;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const lay = (count: number, length: number, wide: number, to: Float32Array, light?: Float32Array) => {
    for (let k = 0; k < count; k++) {
      const x0 = random() * side, y0 = random() * side, l = length * (0.6 + 0.8 * random()), w = wide * (0.7 + 0.7 * random()), top = 0.35 + 0.65 * Math.sqrt(random()), t = random(), bend = (random() - 0.5) * 0.35 * wide * 4;
      for (let i = 0; i < l; i++) {
        const q = i / l, body = Math.min(1, 4.5 * q) * (1 - q ** 4), mid = y0 + bend * q * q;
        for (let j = Math.floor(mid - w - 1); j <= mid + w + 1; j++) {
          const d = Math.abs(j - mid) / (w * (1.1 - 0.75 * q)), p = (j & (side - 1)) * side + (Math.floor(x0 + i) & (side - 1)), h = top * body * Math.max(0, 1 - d * d);
          if (h > to[p]) { to[p] = h; if (light) light[p] = t; }
        }
      }
    }
  };
  const tuft = new Float32Array(area);
  lay(3400, 44, 1.6, high, tone);
  lay(330, 88, 7.5, tuft);
  for (let i = 0; i < area; i++) out.set([255 * high[i], 255 * tone[i], 255 * tuft[i], 255].map(Math.round), 4 * i);
  const t = new T.DataTexture(out, side, side, T.RGBAFormat);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  t.generateMipmaps = t.needsUpdate = true;
  return t;
}

export const chrFurVertex = `
attribute vec4 chrFur;
attribute vec3 chrWay;
attribute vec4 chrOther;
varying vec4 chrHairs;
varying vec4 chrBeside;
`;
/** In the rest pose, before the joints turn it. */
export const chrFurSet = `
chrHairs=chrFur;
chrBeside=vec4(chrOther.rgb,1.)*chrOther.a;
float chrSlide=chrFur.z*${Math.sqrt(1 - lift * lift).toFixed(4)}*chrFur.w*(.35+.65*chrFur.w);
transformed+=chrFur.z*objectNormal*${lift}*chrFur.w+chrWay*chrSlide;
// Where the skin stays, the hairs on it go on instead.
chrHairs.x-=chrSlide*(1.-min(1.,length(chrWay)));
`;
export const chrFurPars = `
uniform sampler2D chrHair;
varying vec4 chrHairs;
varying vec4 chrBeside;
`;
export const chrFurMap = `
#ifdef CHR_SKIN
  if(chrGain<=0. || chrHairs.z<=0.)discard;
#endif
if(chrHairs.z>0. && chrGain>0.){
  vec3 oldDye=diffuseColor.rgb,oldNormal=normal;
  vec2 at=chrHairs.xy*${1 / span};
  // Short hair is finer, too.
  at*=chrHairs.z<.0095?2.:1.;
  vec4 hair=texture(chrHair,at),wide=texture(chrHair,at*.41+.37);
  float pixel=max(length(dFdx(chrHairs.xy)),length(dFdy(chrHairs.xy)));
  // Single hairs close by, whole tufts where a hair is less than a picture's point.
  float far=smoothstep(.0009,.0032,pixel);
  float tuft=mix(hair.b,wide.b,.65),reach=mix(hair.r*(.58+.62*tuft),wide.b*1.12,far*.85);
  float high=chrHairs.w;
  #ifdef CHR_SKIN
    float soft=max(.10,1.2*fwidth(reach)),seen=clamp((reach-high)/soft+.5,0.,1.)*smoothstep(.0085,.015,chrHairs.z);
    seen*=chrGain;
    if(seen<.04)discard;
    diffuseColor.a=seen;
  #else
    // What the body itself shows is deep between the hairs.
    high=reach*.45*(1.-smoothstep(.006,.03,chrHairs.z));
  #endif
  float deep=smoothstep(0.,.030,chrHairs.z);
  float shade=mix(mix(.80,1.08,reach),mix(.42,1.22,high),deep);
  #ifdef CHR_SKIN
    // Each hair is round: light along its middle, dark beside the next one.
    shade*=mix(.66,1.10,smoothstep(0.,.26,reach-high))*(1.-.10*far)+.10*far;
  #else
    shade*=mix(1.,mix(.72,1.12,reach),deep);
  #endif
  shade=mix(shade,.92,max(.42*far,.8*smoothstep(.004,.011,pixel))*deep);
  // Hairs of the other colour, one by one close by.
  if(chrBeside.a>.004){
    float part=chrBeside.a,whose=mix(hair.g,wide.g,.3);
    diffuseColor.rgb=mix(diffuseColor.rgb,chrBeside.rgb/part,mix(smoothstep(whose-.10,whose+.10,part*1.24-.12),part,far));
  }
  float tint=mix((hair.g-.5)*.34,(wide.g-.5)*.12,far);
  diffuseColor.rgb*=shade*(1.+tint);
  // Tips are paler, as if the light came through.
  float rim=1.-min(1.,abs(dot(normal,normalize(vViewPosition))));
  diffuseColor.rgb+=diffuseColor.rgb*rim*rim*(.20+.45*high)*(1.-.5*far);
  normal=chrLean(normal,chrHairs.xy,vec2(.10,0.)+(vec2(hair.r,0.)-.5)*vec2(.30,0.)*(1.-far));
  chrRough=mix(chrRough,1.,chrGain);
  diffuseColor.rgb=mix(oldDye,diffuseColor.rgb,chrGain);
  normal=normalize(mix(oldNormal,normal,chrGain));
}
`;
