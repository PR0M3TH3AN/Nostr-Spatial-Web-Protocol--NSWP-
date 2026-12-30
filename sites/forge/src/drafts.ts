import { needsNewer } from "./voxel/recipe.js";

/**
 * Drawings kept on this device that no list shows. Forge keeps a state for every stroke, each under its own hash, so
 * one drawing is many states. A state led up to another when its strokes and things are the beginning of the other's.
 * What led nowhere further is an end, and every end is a row of its own: two drawings begun from one saved world too.
 */
export interface Draft {
  root: string;
  /** What Delete takes: this end, and the states that led up to it on the same ground and to nothing else that is kept. */
  roots: string[];
  strokes: number; placed: number; marks: number; scenes: number; seed: number; side: number; newer: boolean;
  /** A step beside a drawing that is shown or saved: an undone stroke, a thing before it was moved, another setting. */
  small: boolean;
  /** Something else that is kept was begun the same way. It stays when this one is deleted. */
  kin: boolean;
}
/** The first `n` of these. States of one drawing share the longest list, so hundreds of them stay small. */
type List = { n: number; all: { each: Uint32Array; chain: Float64Array } };
/** What one kept state says of itself, small enough to remember for the visit: a state never changes. */
export interface State {
  root: string; base: string; settings: number; ground: number; lists: Record<string, List>;
  strokes: number; placed: number; marks: number; scenes: number; seed: number; side: number; newer: boolean;
}
/** 53 bits (cyrb53). */
function hash(text: string, seed = 0) {
  let a = 0xdeadbeef ^ seed, b = 0x41c6ce57 ^ seed;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 4294967296 * (2097151 & b) + (a >>> 0);
}
const placedIn = ["blocks", "plants", "entities", "effects", "signs", "marks", "models", "zones", "lights", "vans", "cast"];

/** Read without checking it: a world from a newer Forge must be found too. Nothing drawn yet gives null. */
export function stateOf(root: string, text: string, reads: number): State | null {
  let r;
  try { r = JSON.parse(text); } catch { return null; }
  if (!r || typeof r !== "object" || !Array.isArray(r.boundsMm) || !Array.isArray(r.edits)) return null;
  const lists: Record<string, List> = {}, settings: Record<string, unknown> = { terrain: r.terrain, bounds: r.boundsMm };
  const add = (name: string, items: unknown[]) => {
    if (!items.length) return;
    const list = { each: new Uint32Array(items.length), chain: new Float64Array(items.length) };
    lists[name] = { n: items.length, all: list };
    let so = 0;
    items.forEach((item, i) => {
      const one = hash(JSON.stringify(item) ?? "");
      list.each[i] = one % 4294967296;
      list.chain[i] = so = hash(so + "," + one);
    });
  };
  add("edits", r.edits);
  let placed = 0;
  for (const [k, v] of Object.entries(r.studio ?? {}))
    if (Array.isArray(v)) {
      add(k, v);
      if (placedIn.includes(k)) placed += v.length;
    } else settings[k] = v;
  if (!Object.keys(lists).length) return null;
  return { root, lists, settings: hash(JSON.stringify(settings)), ground: hash(JSON.stringify([r.terrain, r.boundsMm])), base: JSON.stringify([r.seed, r.boundsMm[0], r.boundsMm[3], r.district ?? null]),
    strokes: r.edits.length, placed, marks: marksOf(r), scenes: scenesOf(r), seed: Number(r.seed) || 0, side: Math.round((r.boundsMm[3] - r.boundsMm[0]) / 1000) || 0, newer: r.format > reads || needsNewer(r) };
}
/** What a version holds, wherever it is described. Of one made of placed things alone nobody hears "0 strokes". */
export function madeOf(strokes: number, placed: number, marks = 0, scenes = 0): string[] {
  const some = (n: number, what: string) => n + " " + what + (n === 1 ? "" : "s");
  return [strokes ? some(strokes, "stroke") : "", placed ? some(placed, "thing") + " placed" : "", marks ? some(marks, "mark") : "", scenes ? some(scenes, "scene") : ""].filter(Boolean);
}
/** How many things stand in a drawing, besides its ground. */
export const placedOf = (r: unknown) => placedIn.reduce((n, k) => { const list = (r as { studio?: Record<string, unknown> } | null)?.studio?.[k]; return n + (Array.isArray(list) ? list.length : 0); }, 0);
/** In how many scenes somebody speaks. Who the speakers are belongs to the characters, which are counted already. */
export const scenesOf = (r: unknown) => many(r, "scenes");
/** Decals, in people's words: a crack, a scuff, ash. They lie on something and don't stand there themselves. */
export const marksOf = (r: unknown) => many(r, "decals");
function many(r: unknown, list: "scenes" | "decals") { const all = (r as { studio?: Record<string, unknown> } | null)?.studio?.[list]; return Array.isArray(all) ? all.length : 0; }
/** Lets the states given to it one by one share their lists where one is the beginning of another. */
export function sharing() {
  const held = new Map<string, List["all"][]>();
  return (s: State) => {
    for (const k in s.lists) {
      const l = s.lists[k], all = held.get(k) ?? [], end = l.all.chain[l.n - 1];
      held.set(k, all);
      const longer = all.find((h) => h.chain[l.n - 1] === end);
      const shorter = longer ? undefined : all.find((h) => h.chain.length < l.n && l.all.chain[h.chain.length - 1] === h.chain[h.chain.length - 1]);
      if (longer) l.all = longer;
      else if (shorter) l.all = Object.assign(shorter, l.all);
      else all.push(l.all);
    }
    return s;
  };
}
const size = (s: State) => Object.values(s.lists).reduce((n, l) => n + l.n, 0);
/** Whether everything in `a` is the beginning of `b`. The same strokes and things with other settings are two states. */
function ledTo(a: State, b: State) {
  if (a === b || a.base !== b.base) return false;
  for (const k in a.lists) {
    const x = a.lists[k], y = b.lists[k];
    if (!y || y.n < x.n || y.all.chain[x.n - 1] !== x.all.chain[x.n - 1]) return false;
  }
  return size(a) < size(b);
}
/** The states that `to` goes on from: all they have is its beginning. */
export const earlier = (states: readonly State[], to: State) => states.filter((s) => ledTo(s, to)).map((s) => s.root);
/** "step": at most one stroke or thing of `a` isn't in `b`. "kin": more, but they began or end alike. Else nothing. */
function beside(a: State, b: State): "step" | "kin" | undefined {
  if (a.base !== b.base) return;
  let own = 0, alike = false;
  for (const k in a.lists) {
    const { n: an, all: x } = a.lists[k], l = b.lists[k];
    if (!l) { own += an; continue; }
    const y = l.all;
    // The chains agree up to where the two part, and never again.
    let from = 0, to = Math.min(an, l.n);
    while (from < to) {
      const mid = (from + to + 1) >> 1;
      if (x.chain[mid - 1] === y.chain[mid - 1]) from = mid; else to = mid - 1;
    }
    if (from) alike = true;
    // From there in step with each other, and never further than needed: a second one missing settles it.
    for (let i = from, j = from; i < an && own < 2; i++) {
      let at = j;
      while (at < l.n && at < j + 64 && y.each[at] !== x.each[i]) at++;
      if (at < l.n && at < j + 64) { j = at + 1; alike = true; continue; }
      own++;
      // Changed in place, or taken out.
      if (i + 1 < an && j + 1 < l.n && x.each[i + 1] === y.each[j + 1]) j++;
    }
  }
  return !alike ? undefined : own < 2 ? "step" : "kin";
}

/** `known`: the hashes in any list, those of deleted worlds too, and what is on screen. `last`: the newest state kept. */
export function unsaved(states: State[], known: Set<string>, last?: string | null): Draft[] {
  const families = new Map<string, State[]>(), found: { s: State; draft: Draft }[] = [];
  for (const s of states) {
    const family = families.get(s.base);
    if (family) family.push(s); else families.set(s.base, [s]);
  }
  for (const family of families.values()) {
    const saved = family.filter((s) => known.has(s.root));
    const ends = family.filter((s) => !known.has(s.root) && !family.some((o) => ledTo(s, o)))
      .sort((a, b) => Number(b.root === last) - Number(a.root === last) || b.strokes - a.strokes || size(b) - size(a) || a.root.localeCompare(b.root));
    const all = [...saved, ...ends], kin = new Set<State>(), small = new Set<State>();
    // One step beside what is shown is small, and so is one step beside that: moving twenty things is one drawing.
    const waiting = new Set(ends);
    const near = (from: State[]) => {
      for (let o = from.pop(); o; o = from.pop())
        for (const s of waiting) {
          const how = beside(s, o);
          if (!how) continue;
          kin.add(s);
          if (how === "step") { small.add(s); waiting.delete(s); from.push(s); }
        }
    };
    near([...saved]);
    for (const s of ends) {
      if (!waiting.delete(s)) continue;
      near([s]);
      if (!kin.has(s) && ends.some((o) => o !== s && beside(s, o))) kin.add(s);
    }
    for (const s of ends) {
      // On other ground the same first strokes may be another drawing: that one stays, and is a row of its own afterwards.
      const roots = family.filter((a) => !known.has(a.root) && a.ground === s.ground && ledTo(a, s) && !all.some((o) => o !== s && ledTo(a, o))).map((a) => a.root);
      found.push({ s, draft: { root: s.root, roots: [s.root, ...roots], strokes: s.strokes, placed: s.placed, marks: s.marks, scenes: s.scenes, seed: s.seed, side: s.side, newer: s.newer,
        small: small.has(s), kin: kin.has(s) } });
    }
  }
  return found.sort((a, b) => Number(a.draft.small) - Number(b.draft.small) || b.s.strokes - a.s.strokes || size(b.s) - size(a.s)).map((f) => f.draft);
}
