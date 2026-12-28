// What a model holds beside its parts: finishes of its own, moving parts, points
// where things attach, lights, effects and sounds, and clips. Every place is in
// tenths of a mm in the model's own space at rest, +y up and the front toward -z.
// Directions are thousandths, turns are hundredths of a degree. No three.js.
import { canonical } from "./voxel/canonical.js";
import type { Model } from "./studio-model.js";

type V = [number, number, number];
/** How a hand closes, in the words of an item (NSWP-17). */
export const closes = ["wrap", "pinch", "flat"] as const;
/** A finish of the model's own, beside the ready ones. */
export type Material = {
  id: number; name: string; color: number;
  /** Thousandths. */
  rough: number; metal: number; glow?: number;
  /** Pictures by the hash of their file. The file itself is never in the model. */
  pictures?: { color?: string; surface?: string; relief?: string };
};
/**
 * A group that moves. It is a group of the model (a number in `path` of its parts), so one inside another moves with
 * it. `slide` and `swing` hold a direction and then the lowest and highest value, with 0 at rest; `path` holds the
 * places it passes after its rest, each a shift and a turn round x, y and z. How far along it is runs 0–1000.
 */
export type Move = {
  group: number; name: string; pivot: V; hidden?: 1;
  slide?: [number, number, number, number, number];
  swing?: [number, number, number, number, number];
  path?: [number, number, number, number, number, number][];
  stops?: number[];
};
export const pointKinds = ["Point", "Main hand", "Other hand", "Sight", "Muzzle", "Casing port", "Mount"] as const;
export type Point = {
  id: number; name: string; kind: (typeof pointKinds)[number]; at: V; forward: V; up: V;
  /** The moving part it goes along with. */
  move?: number;
  hand?: { palm: V; fingers: V; close: (typeof closes)[number]; closed: number; trigger?: V };
  /** For a sight, thousandths of the ordinary view. */
  zoom?: number;
  /** For a muzzle: what leaves it. */
  sends?: string;
};
export const lightForms = ["Spot", "Glow", "Line"] as const;
type Where = { id: number; name: string; point?: number; move?: number; off?: 1 };
export type Element = Where & (
  | { kind: "Light"; light: { form: (typeof lightForms)[number]; color: number; power: number; reach: number; angle?: number; soft?: number; shadow?: 1 } }
  | { kind: "Effect"; effect: { format: number; settings: { [key: string]: unknown } } }
  | { kind: "Sound"; sound: { hash: string; ms: number; bytes: number } });
export const eases = ["Smooth", "Linear", "Step"] as const;
/** `along`: where on its own slide, swing or path. Or `place` and `turn`, freely, from its rest. Neither is its rest. */
export type Key = { at: number; along?: number; place?: V; turn?: V; hide?: 1; ease?: (typeof eases)[number] };
export type Clip = {
  name: string; ms: number; loop?: 1;
  rows: { move: number; keys: Key[] }[];
  /** At a time, start an element or let something out of a point. */
  marks?: { at: number; element?: number; point?: number }[];
};
export type Kit = { materials?: Material[]; moves?: Move[]; points?: Point[]; elements?: Element[]; clips?: Clip[] };
export const kitKeys = ["materials", "moves", "points", "elements", "clips"] as const;
export const kitLimits = { materials: 16, moves: 64, points: 64, elements: 48, clips: 64, sounds: 12, path: 32, keys: 64, allKeys: 4096, marks: 64, ms: 60000, effect: 8000, soundMs: 4000, soundBytes: 150000 } as const;
export const kitName = /^[A-Za-z0-9](?:[A-Za-z0-9 _-]{0,38}[A-Za-z0-9])?$/;

const where = (list: string, n: number, name?: unknown) => list + " " + (typeof name === "string" && kitName.test(name) ? "“" + name + "”" : n + 1);
const no = (at: string, words: string): never => { throw Error(at + ": " + words + "."); };
/** Refuses a missing field and one it doesn't know, by name. */
function fields(o: unknown, at: string, must: string[], may: string[] = []) {
  if (!o || typeof o !== "object" || Array.isArray(o)) no(at, "not readable");
  const has = Object.keys(o as object), extra = has.find(k => !must.includes(k) && !may.includes(k)), missing = must.find(k => !has.includes(k));
  if (extra !== undefined) no(at, "“" + extra.slice(0, 30) + "” isn't known here");
  if (missing) no(at, "“" + missing + "” is missing");
}
function whole(n: unknown, at: string, low: number, high: number) {
  if (!Number.isInteger(n) || Object.is(n, -0) || n as number < low || n as number > high) no(at, "needs a whole number from " + low + " to " + high);
}
function three(v: unknown, at: string, most: number) {
  if (!Array.isArray(v) || v.length !== 3) no(at, "needs three numbers");
  for (const n of v as number[]) whole(n, at, -most, most);
}
function way(v: unknown, at: string) {
  three(v, at, 1000);
  if (Math.hypot(...v as V) < 500) no(at, "needs a direction, in thousandths");
}
function apart(a: V, b: V, at: string) {
  const cos = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / Math.hypot(...a) / Math.hypot(...b);
  if (Math.abs(cos) > Math.cos(Math.PI / 6)) no(at, "needs two directions well apart");
}
const flag = (n: unknown, at: string) => { if (n !== undefined && n !== 1) no(at, "is 1 or left out"); };
const reach = 40000, turns = 72000;
const hash = (s: unknown, at: string) => { if (typeof s !== "string" || !/^[0-9a-f]{64}$/.test(s)) no(at, "needs the hash of a file"); };

function list(m: Kit, key: (typeof kitKeys)[number], names: boolean) {
  const all = m[key] as ({ name?: unknown }[] | undefined);
  if (all === undefined) return [];
  if (!Array.isArray(all) || !all.length || all.length > kitLimits[key]) throw Error("Use 1 to " + kitLimits[key] + " " + key + ", or leave them out.");
  if (names) {
    const seen = new Set<string>();
    all.forEach((o, i) => {
      if (typeof o?.name !== "string" || !kitName.test(o.name)) no(where(key, i), "needs a name of letters and numbers");
      if (seen.has(o.name as string)) no(where(key, i, o.name), "the name is used twice");
      seen.add(o.name as string);
    });
  }
  return all as never[];
}

/** Checks all of it against the model's parts. `next` is past every number in use. */
export function readKit(m: Model) {
  const taken = new Set(m.parts.map(p => p.id)), groups = new Map<number, string>();
  for (const p of m.parts) p.path?.forEach((id, i) => {
    const above = p.path!.slice(0, i).join();
    if ((groups.get(id) ?? above) !== above) throw Error("Group " + id + " stands in two places.");
    groups.set(id, above);
  });
  const claim = (id: unknown, at: string) => {
    whole(id, at, 1, m.next - 1);
    if (taken.has(id as number) || groups.has(id as number)) no(at, "its number is used twice");
    taken.add(id as number);
    return id as number;
  };
  for (const [i, o] of (list(m, "materials", true) as Material[]).entries()) {
    const at = where("materials", i, o.name);
    fields(o, at, ["id", "name", "color", "rough", "metal"], ["glow", "pictures"]);
    claim(o.id, at);
    whole(o.color, at + " color", 0, 0xffffff);
    whole(o.rough, at + " rough", 0, 1000);
    whole(o.metal, at + " metal", 0, 1000);
    if (o.glow !== undefined) whole(o.glow, at + " glow", 1, 1000);
    if (o.pictures !== undefined) {
      fields(o.pictures, at + " pictures", [], ["color", "surface", "relief"]);
      if (!Object.keys(o.pictures).length) no(at + " pictures", "are empty");
      for (const [k, h] of Object.entries(o.pictures)) hash(h, at + " " + k);
    }
  }
  const moves = new Set<number>();
  for (const [i, o] of (list(m, "moves", true) as Move[]).entries()) {
    const at = where("moves", i, o.name);
    fields(o, at, ["group", "name", "pivot"], ["hidden", "slide", "swing", "path", "stops"]);
    if (!groups.has(o.group)) no(at, "its group has no parts");
    if (moves.has(o.group)) no(at, "its group moves already");
    moves.add(o.group);
    three(o.pivot, at + " pivot", reach);
    flag(o.hidden, at + " hidden");
    for (const [k, most] of [["slide", reach], ["swing", turns]] as const) {
      const v = o[k];
      if (v === undefined) continue;
      if (!Array.isArray(v) || v.length !== 5) no(at + " " + k, "needs a direction, a lowest and a highest value");
      way(v.slice(0, 3), at + " " + k);
      whole(v[3], at + " " + k, -most, 0);
      whole(v[4], at + " " + k, 0, most);
      if (v[3] === v[4]) no(at + " " + k, "needs some way to go");
    }
    if (o.path !== undefined) {
      if (o.slide || o.swing) no(at, "follows a path, or slides and swings, not both");
      if (!Array.isArray(o.path) || !o.path.length || o.path.length > kitLimits.path) no(at + " path", "needs 1 to " + kitLimits.path + " places");
      for (const v of o.path) {
        if (!Array.isArray(v) || v.length !== 6) no(at + " path", "needs six numbers for each place");
        three(v.slice(0, 3), at + " path", reach);
        three(v.slice(3), at + " path", turns);
      }
    }
    if (o.stops !== undefined) {
      if (!o.path && !o.slide && !o.swing) no(at + " stops", "need a way to go");
      if (!Array.isArray(o.stops) || !o.stops.length || o.stops.length > 32) no(at + " stops", "are 1 to 32 numbers");
      o.stops.forEach((n, k) => { whole(n, at + " stops", 0, 1000); if (k && n <= o.stops![k - 1]!) no(at + " stops", "go up"); });
    }
  }
  if (moves.size && !m.parts.some(p => !p.path?.some(id => m.moves!.some(o => o.hidden && o.group === id)))) throw Error("Leave one part of the model showing at rest.");
  const on = (id: number | undefined, at: string) => { if (id !== undefined && !moves.has(id)) no(at, "goes along with a part that doesn't move"); };
  const points = new Map<number, Point>();
  for (const [i, o] of (list(m, "points", true) as Point[]).entries()) {
    const at = where("points", i, o.name);
    fields(o, at, ["id", "name", "kind", "at", "forward", "up"], ["move", "hand", "zoom", "sends"]);
    points.set(claim(o.id, at), o);
    if (!pointKinds.includes(o.kind)) no(at, "its kind isn't known here");
    three(o.at, at, reach);
    way(o.forward, at + " forward");
    way(o.up, at + " up");
    apart(o.forward, o.up, at);
    on(o.move, at);
    if (o.hand !== undefined) {
      if (o.kind !== "Main hand" && o.kind !== "Other hand") no(at, "only a hand's point says how the hand closes");
      const h = o.hand;
      fields(h, at + " hand", ["palm", "fingers", "close", "closed"], ["trigger"]);
      way(h.palm, at + " palm");
      way(h.fingers, at + " fingers");
      apart(h.palm, h.fingers, at + " hand");
      if (!closes.includes(h.close)) no(at + " hand", "closes as " + closes.join(", "));
      whole(h.closed, at + " closed", 0, 1000);
      if (h.trigger !== undefined) three(h.trigger, at + " trigger", reach);
    }
    if (o.zoom !== undefined) { if (o.kind !== "Sight") no(at, "only a sight zooms"); whole(o.zoom, at + " zoom", 1, 1000); }
    if (o.sends !== undefined && (o.kind !== "Muzzle" || typeof o.sends !== "string" || !kitName.test(o.sends))) no(at, "only a muzzle sends something, by a name");
  }
  if ([...points.values()].filter(p => p.kind === "Main hand").length > 1) throw Error("Use one point for the main hand.");
  const elements = new Set<number>();
  let sounds = 0;
  for (const [i, o] of (list(m, "elements", true) as Element[]).entries()) {
    const at = where("elements", i, o.name), own = o?.kind === "Light" ? "light" : o?.kind === "Effect" ? "effect" : o?.kind === "Sound" ? "sound" : no(at, "its kind isn't known here");
    fields(o, at, ["id", "name", "kind", own], ["point", "move", "off"]);
    elements.add(claim(o.id, at));
    flag(o.off, at + " off");
    if (o.point !== undefined && (o.move !== undefined || !points.has(o.point))) no(at, "sits on one point of the model, or on a moving part");
    on(o.move, at);
    if (o.kind === "Light") {
      const l = o.light;
      fields(l, at + " light", ["form", "color", "power", "reach"], ["angle", "soft", "shadow"]);
      if (!lightForms.includes(l.form)) no(at + " light", "is a " + lightForms.join(", a "));
      whole(l.color, at + " color", 0, 0xffffff);
      whole(l.power, at + " power", 1, 100000);
      whole(l.reach, at + " reach", 1, 1000000);
      if (l.form !== "Spot" && (l.angle !== undefined || l.soft !== undefined)) no(at + " light", "only a spot has an angle");
      if (l.form === "Spot") whole(l.angle, at + " angle", 100, 8500);
      if (l.soft !== undefined) whole(l.soft, at + " soft", 0, 1000);
      flag(l.shadow, at + " shadow");
    } else if (o.kind === "Effect") {
      fields(o.effect, at + " effect", ["format", "settings"]);
      whole(o.effect.format, at + " effect", 1, 1000);
      const s = o.effect.settings;
      if (!s || typeof s !== "object" || Array.isArray(s) || canonical(s).length > kitLimits.effect) no(at + " effect", "needs its settings, up to " + kitLimits.effect + " characters");
    } else {
      fields(o.sound, at + " sound", ["hash", "ms", "bytes"]);
      hash(o.sound.hash, at);
      whole(o.sound.ms, at + " ms", 1, kitLimits.soundMs);
      whole(o.sound.bytes, at + " bytes", 1, kitLimits.soundBytes);
      if (++sounds > kitLimits.sounds) throw Error("Use up to " + kitLimits.sounds + " sounds.");
    }
  }
  let keys = 0;
  for (const [i, o] of (list(m, "clips", true) as Clip[]).entries()) {
    const at = where("clips", i, o.name), rows = new Set<number>();
    fields(o, at, ["name", "ms", "rows"], ["loop", "marks"]);
    whole(o.ms, at + " ms", 1, kitLimits.ms);
    flag(o.loop, at + " loop");
    if (!Array.isArray(o.rows) || o.rows.length > kitLimits.moves || !o.rows.length && !o.marks) no(at, "needs a row or a mark");
    for (const r of o.rows) {
      fields(r, at + " row", ["move", "keys"]);
      on(r.move, at);
      if (rows.has(r.move) || r.move === undefined) no(at, "needs one row for each moving part");
      rows.add(r.move);
      const move = m.moves!.find(x => x.group === r.move)!;
      if (!Array.isArray(r.keys) || !r.keys.length || r.keys.length > kitLimits.keys || (keys += r.keys.length) > kitLimits.allKeys) no(at, "has too many or no keys");
      r.keys.forEach((k, j) => {
        fields(k, at + " key", ["at"], ["along", "place", "turn", "hide", "ease"]);
        whole(k.at, at + " key", j ? r.keys[j - 1]!.at + 1 : 0, o.ms);
        if (k.along !== undefined) {
          whole(k.along, at + " along", 0, 1000);
          if (k.place || k.turn) no(at, "a key goes along its way, or to a place, not both");
          if (!move.slide && !move.swing && !move.path) no(at, "“" + move.name + "” has no way of its own to go along");
        }
        if (k.place !== undefined) three(k.place, at + " place", reach);
        if (k.turn !== undefined) three(k.turn, at + " turn", turns);
        flag(k.hide, at + " hide");
        if (k.ease !== undefined && !eases.slice(1).includes(k.ease)) no(at, "a key eases Linear or Step, or leaves it out");
      });
    }
    if (o.marks !== undefined) {
      if (!Array.isArray(o.marks) || !o.marks.length || o.marks.length > kitLimits.marks) no(at + " marks", "are 1 to " + kitLimits.marks);
      o.marks.forEach((k, j) => {
        fields(k, at + " mark", ["at"], ["element", "point"]);
        whole(k.at, at + " mark", j ? o.marks![j - 1]!.at : 0, o.ms);
        if ((k.element === undefined) === (k.point === undefined) || k.element !== undefined && !elements.has(k.element) || k.point !== undefined && !points.has(k.point))
          no(at + " mark", "starts one element or one point of the model");
      });
    }
  }
}

/**
 * Before a changed model is kept: what stood on a part or a group that is gone goes too, empty lists go, and the
 * version is the lowest that can say it. So a model without any of this keeps its old text and its old hash.
 */
export function tidy(m: Model) {
  if (kitKeys.some(k => m[k] !== undefined)) {
    const groups = new Set(m.parts.flatMap(p => p.path ?? []));
    m.moves = m.moves?.filter(o => groups.has(o.group));
    const moves = new Set(m.moves?.map(o => o.group));
    m.points = m.points?.filter(o => o.move === undefined || moves.has(o.move));
    const points = new Set(m.points?.map(o => o.id));
    m.elements = m.elements?.filter(o => (o.move === undefined || moves.has(o.move)) && (o.point === undefined || points.has(o.point)));
    const elements = new Set(m.elements?.map(o => o.id));
    m.clips = m.clips?.flatMap(c => {
      const rows = c.rows.filter(r => moves.has(r.move)), marks = c.marks?.filter(k => k.element !== undefined ? elements.has(k.element) : points.has(k.point!));
      const { marks: _, ...rest } = c;
      return rows.length || marks?.length ? [{ ...rest, rows, ...(marks?.length ? { marks } : {}) }] : [];
    });
    for (const k of kitKeys) if (!m[k]?.length) delete m[k];
  }
  m.version = versionOf(m);
  return m;
}
export const versionOf = (m: Model): 1 | 2 =>
  kitKeys.some(k => m[k] !== undefined) || m.parts.some(p => p.mesh || p.tilt || p.nudge || p.material !== undefined) ? 2 : 1;
