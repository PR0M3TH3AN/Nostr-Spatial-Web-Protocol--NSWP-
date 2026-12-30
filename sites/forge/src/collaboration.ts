import { original } from "./catalog.js";
import { freeNumber, joinPaint } from "./effect-join.js";
import { nearest } from "./effect-style.js";
import { bursts, type Burst, type OwnEffect, type Site, type Recipe as EffectRecipe } from "./fx-data.js";
import { assetId, type Asset } from "./studio-assets.js";
import { lantern, type Model } from "./studio-model.js";
import { fromShelf, keepShelved, loadShelved, SHELVED, shelfHas } from "./shelf-models.js";
import { checked, MAX_BYTES, sculptWork } from "./library.js";
import { joinPeople, joinScenes, storyClash } from "./story-join.js";
import { canonical } from "./voxel/canonical.js";
import { nextStrokeId } from "./voxel/basins.js";
import { chunksAround, strokeBox } from "./voxel/field.js";
import { validateClearance } from "./voxel/architecture.js";
import { type Recipe, type Stroke } from "./voxel/recipe.js";
import { studio, type Studio } from "./voxel/studio.js";

const fields = [
  "models",
  "vans",
  "entities",
  "signs",
  "effects", "decals",
  "zones",
  "blocks",
  "lights",
  "plants",
  "marks",
  "sea",
  "ocean",
  "waters",
  "wind",
  "sounds",
  "game",
  "inputs",
  "rules",
  "dive",
  "ranger",
  "cast",
  "people",
  "scenes",
  "joints",
  "paint",
  "sky",
  "atmosphere",
  "light",
  "motion",
  "climate",
  "fill",
  "sun",
  "azimuth",
  "elevation",
  "surface",
] as const;
type Field = (typeof fields)[number];
// Replace only the changed run of each list. Never send the original scene, skybox or account metadata.
type EffectPatch = ["paint", "own" | "linked", [number, number, OwnEffect[]]] | ["paint", "recipe", [Burst, EffectRecipe | null]];
type Patch = [Field, unknown] | [Field, number, number, unknown[]] | EffectPatch;
export const editBytes = 3200;
export const soloEffect = "This effect is too large to change together. End co-op to edit it.";
const fits = (edit: Edit) => new TextEncoder().encode(JSON.stringify(edit)).length <= editBytes;
export function fitsEffect(key: number | Burst, recipe: EffectRecipe) {
  const p: EffectPatch = typeof key === "number" ? ["paint","own",[key,1,[recipe as OwnEffect]]] : ["paint","recipe",[key,recipe]];
  return fits({patch:[p]});
}
export type Edit = { stroke: Stroke } | { patch: Patch[] } | { remove: number };
export type RecordOfEdit = { seq: number; by: string; request: number; edit: Edit; root: string };
// Keep the co-op envelope unchanged. Refer to a known version by hash and
// send edited parts as tuples only on the first use of that content hash.
const originalLamp = assetId(lantern());
/** `whole`: also a piece of the shelf with all its parts, for a page that hasn't got it. */
function packModel(a: Asset, before: Studio, whole = false) {
  const known = a.hash === originalLamp || before.models?.some((m) => m.hash === a.hash), shelf = !known && !whole && shelfHas(a.hash);
  if (shelf) keepShelved(a.hash, a.model);
  return {
    hash: a.hash,
    poses: a.poses,
    ...(shelf ? { shelf } : {}),
    ...(known || shelf
      ? {}
      : {
          next: a.model.next,
          ...(a.model.grip ? {grip:a.model.grip} : {}),
          ...(a.model.glaze ? {glaze:a.model.glaze} : {}),
          parts: a.model.parts.map((p) => {
            const { path, recipe, stamp } = p, more = path || recipe || stamp;
            return [p.id, p.name, p.shape, p.finish, p.x, p.y, p.z, p.width, p.height, p.depth, p.yaw, ...(p.edits || more ? [p.edits ?? null] : []),
              ...(more ? [{ ...(path ? { path } : {}), ...(recipe ? { recipe } : {}), ...(stamp ? { stamp } : {}) }] : [])];
          }),
        }),
  };
}
function unpackModel(raw: unknown, before: Studio): Asset {
  const a = raw as ReturnType<typeof packModel>;
  const model = a.parts
    ? {
        version: 1 as const,
        next: a.next!,
        ...(a.grip !== undefined ? {grip:a.grip} : {}),
        ...(a.glaze !== undefined ? {glaze:a.glaze} : {}),
        parts: a.parts.map((row) => {
          if (!Array.isArray(row) || row.length < 11 || row.length > 13) throw Error("Bad model part");
          const [id, name, shape, finish, x, y, z, width, height, depth, yaw] = row;
          return { id, name, shape, finish, x, y, z, width, height, depth, yaw, ...(row.length===12 || row[11] ? {edits:row[11]} : {}), ...(row.length===13 ? row[12] as object : {}) } as Model["parts"][number];
        }),
      }
    : a.hash === originalLamp
      ? lantern()
      : before.models?.find((m) => m.hash === a.hash)?.model ?? (a.shelf ? fromShelf(a.hash) : undefined);
  if (!model) throw Error("Missing model version");
  return { hash: a.hash, poses: a.poses, model };
}
const equal = (a: unknown, b: unknown) => canonical(a ?? null) === canonical(b ?? null);
// Placements keep a fallback preset. A changed design can update dozens
// of them at once. Reconstruct only when the result matches exactly.
function relink(site: Site, before: OwnEffect[], after: OwnEffect[], stamp = false): Site {
  if (!site.own) return site;
  const recipe = after.find(e => e.id === site.own);
  if (recipe) return stamp ? site : { ...site, burst: nearest(recipe) };
  if (!before.some(e => e.id === site.own)) return site;
  const { own: _gone, ...fallback } = site;
  return fallback;
}

// Reuse the verified paint on both sides. Only a single changed run or
// one built-in recipe qualifies. A kit replacement is still a paint edit.
function effectChange(before: Studio, after: Studio): EffectPatch | undefined {
  if (!after.paint?.effects) return;
  const { effects: a = {}, ...oldPaint } = before.paint ?? original;
  const { effects: b, ...newPaint } = after.paint;
  if (!equal(oldPaint, newPaint)) return;
  const { own: x = [], recipes: first = {}, ...oldKit } = a;
  const { own: y = [], recipes: last = {}, ...newKit } = b;
  let linked = false;
  if (!equal(x, y) && (!equal(before.effects, after.effects) || !equal(oldKit.stamp, newKit.stamp))) {
    linked = equal(before.effects?.map(e => relink(e, x, y)), after.effects);
    if (linked && oldKit.stamp) oldKit.stamp = relink(oldKit.stamp, x, y, true);
  }
  if (!equal(oldKit, newKit)) return;
  if (equal(first, last)) {
    let head = 0, tail = 0;
    const n = Math.min(x.length, y.length);
    while (head < n && equal(x[head], y[head])) head++;
    while (tail < n-head && equal(x[x.length-1-tail], y[y.length-1-tail])) tail++;
    return ["paint", linked ? "linked" : "own", [head, x.length-head-tail, y.slice(head,y.length-tail)]];
  }
  const keys = bursts.filter(k => !equal(first[k],last[k]));
  if (keys.length === 1 && equal(x,y)) return ["paint","recipe",[keys[0],last[keys[0]] ?? null]];
}
function applyEffect(s: Studio, p: EffectPatch) {
  const paint = s.paint ?? original, effects = { ...paint.effects };
  if (!Array.isArray(p[2])) throw Error("Invalid effect edit.");
  if (p[1] === "own" || p[1] === "linked") {
    const [at, remove, add] = p[2], list = [...(effects.own ?? [])];
    if (p[2].length !== 3 || !Number.isSafeInteger(at) || !Number.isSafeInteger(remove) ||
        at < 0 || remove < 0 || at+remove > list.length || !Array.isArray(add)) throw Error("Invalid effect list.");
    list.splice(at, remove, ...add);
    if (p[1] === "linked") {
      const prior = effects.own ?? [];
      if (s.effects) s.effects = s.effects.map(e => relink(e, prior, list));
      if (effects.stamp) effects.stamp = relink(effects.stamp, prior, list, true);
    }
    if (list.length) effects.own = list;
    else delete effects.own;
  } else if (p[1] === "recipe") {
    const [key, recipe] = p[2];
    if (p[2].length !== 2 || !bursts.includes(key) ||
        (recipe !== null && (!recipe || typeof recipe !== "object" || Array.isArray(recipe)))) throw Error("Invalid effect recipe.");
    const recipes = { ...effects.recipes };
    if (recipe === null) delete recipes[key];
    else recipes[key] = recipe;
    if (Object.keys(recipes).length) effects.recipes = recipes;
    else delete effects.recipes;
  } else throw Error("Invalid effect edit.");
  s.paint = { ...paint, effects };
}

/** What one list has instead of the other: from where, how many go, and what comes there. */
function spliced(x: readonly unknown[], y: readonly unknown[]): [number, number, unknown[]] {
  let head = 0,
    tail = 0;
  const n = Math.min(x.length, y.length);
  while (head < n && equal(x[head], y[head])) head++;
  while (tail < n - head && equal(x[x.length - tail - 1], y[y.length - tail - 1])) tail++;
  return [head, x.length - head - tail, y.slice(head, y.length - tail)];
}
export function difference(before: Studio, after: Studio): Edit {
  if (!equal(before.visitors, after.visitors)) throw Error("End co-op before changing visitor settings.");
  if (!equal(before.backdrop, after.backdrop)) throw Error("End co-op before changing the skybox.");
  const patch: Patch[] = [];
  const effect = equal(before.paint, after.paint) ? undefined : effectChange(before, after);
  for (const field of fields) {
    const a = before[field],
      b = after[field];
    if (equal(a, b)) continue;
    if (field === "effects" && effect?.[1] === "linked") continue;
    if (field === "paint" && effect) { patch.push(effect); continue; }
    // The host already verified this map with the base root. Keep ordinary
    // sky edits well inside the real-time co-op envelope.
    if (field === "atmosphere" && after.atmosphere?.globe) {
      if (before.atmosphere?.globe !== after.atmosphere.globe) throw Error("End co-op before importing a planet map.");
      patch.push([field, { ...after.atmosphere, globe: true }]);
      continue;
    }
    if (Array.isArray(a) || Array.isArray(b)) {
      const x = a ?? [],
        y = b ?? [];
      if (!Array.isArray(x) || !Array.isArray(y)) throw Error("Invalid list.");
      const [head, gone, added] = spliced(x, y);
      patch.push([
        field,
        head,
        gone,
        field === "models" ? (added as Asset[]).map((a) => packModel(a, before)) : added,
      ]);
    } else patch.push([field, b ?? null]);
  }
  if (patch.some(p => p.length === 3) && !fits({patch})) throw Error(soloEffect);
  return { patch };
}
/** Whether an edit is said in words that a page from before world format 48 doesn't know, whatever world comes of it. */
export const newWords = (edit: Edit) => "patch" in edit && edit.patch.some((p) => p.length === 3);
/**
 * What a page has to say that it reads in co-op besides world formats, which stay below this: a model with its own coat of
 * color, or with parts that are drawn, joined or painted. A page that doesn't know them would build another model from it.
 */
export const COATED = 1001;
type Sent = ReturnType<typeof packModel>;
/** The pieces of the shelf that this edit only names. */
const shelved = (edit: Edit) => ("patch" in edit ? edit.patch : []).flatMap((p) =>
  p[0] === "models" && p.length === 4 && Array.isArray(p[3]) ? (p[3] as Sent[]).filter((m) => m?.shelf) : []);
/** Those of them that this page hasn't read yet. */
export const unreadPieces = (edit: Edit) => shelved(edit).some((m) => !fromShelf(m.hash));
/** They are read from this page's own address before such an edit is applied. */
export const readShelved = async (edit: Edit) => { for (const m of shelved(edit)) await loadShelved(m.hash); };
/** The same edit with all the parts in it, for a page without this shelf. Only the smaller pieces fit into one change. */
export function wholePieces(edit: Edit): Edit {
  if (!("patch" in edit) || !shelved(edit).length) return edit;
  const whole = { patch: edit.patch.map((p) => p[0] === "models" && p.length === 4 ? [p[0], p[1], p[2], (p[3] as Sent[]).map((m) => {
    const model = m.shelf && fromShelf(m.hash);
    return model ? packModel({ hash: m.hash, poses: m.poses, model }, studio(), true) : m;
  })] as Patch : p) };
  return fits(whole) ? whole : edit;
}
/** The new words in this edit, as the numbers a page says it reads. */
export const wordsIn = (edit: Edit): number[] => [...(newWords(edit) ? [48] : []), ...(shelved(edit).length ? [SHELVED ?? 0] : []), ...("patch" in edit && edit.patch.some((p) =>
  p[0] === "models" && p.length === 4 && (p[3] as ReturnType<typeof packModel>[]).some((m) => m?.glaze || m?.parts?.some((row) => row.length > 12))) ? [COATED] : [])];
/** The same change to the effects, said as every page knows it: the whole paint, and the whole list of what is placed. */
export function plainWords(edit: Edit, now: Studio = studio()): Edit {
  if (!("patch" in edit) || !newWords(edit)) return edit;
  const next = { ...now }, patch: Patch[] = [];
  for (const p of edit.patch) if (p.length === 3) applyEffect(next, p); else patch.push(p);
  patch.push(["paint", next.paint]);
  if (!equal(now.effects, next.effects)) patch.push(["effects", 0, now.effects?.length ?? 0, next.effects ?? []]);
  return { patch };
}
const ownOf = (s: Studio) => s.paint?.effects?.own ?? [];
/** An edit that waited while others went on: the same change in the lists as they are now. Undefined where what it changed has gone. */
export function rebase(edit: Edit, was: Studio = studio(), now: Studio = studio()): Edit | undefined {
  if (!("patch" in edit)) return edit;
  const patch: Patch[] = [], numbers = new Map<number, number>(), copies = new Map<string, number>();
  for (const p of edit.patch) {
    if (p.length === 3) {
      if (p[1] === "recipe") { patch.push(p); continue; }
      const [at, gone, added] = p[2], a = ownOf(was), b = ownOf(now), old = a.slice(at, at + gone);
      const to = equal(a, b) ? at : gone ? b.findIndex((_, i) => equal(b.slice(i, i + gone), old)) : b.length;
      if (to < 0) return;
      // Somebody's new effect, or an earlier one that waited as well, may have its number by now.
      const used = new Set([...b.filter((_, i) => i < to || i >= to + gone).map((e) => e.id), ...added.map((e) => e.id)]);
      const theirs = new Set(b.filter((_, i) => i < to || i >= to + gone).map((e) => e.id));
      const mine = added.map((e) => {
        if (!theirs.has(e.id)) return e;
        const id = freeNumber(used);
        used.add(id);
        numbers.set(e.id, id);
        return { ...e, id };
      });
      patch.push(["paint", p[1], [to, gone, mine]]);
      continue;
    }
    if (p.length === 2) {
      if (p[0] !== "paint") { patch.push(p); continue; }
      // All the paint at once: what others changed in it meanwhile stays.
      const here = new Set([...ownOf(was), ...ownOf(now)].map((e) => e.id)), theirs = new Set(ownOf(now).filter((e) => !ownOf(was).some((o) => o.id === e.id)).map((e) => e.id));
      const used = new Set([...here, ...((p[1] as Studio["paint"])?.effects?.own ?? []).map((e) => e.id)]);
      patch.push(["paint", joinPaint(was.paint, (p[1] ?? undefined) as Studio["paint"], now.paint, (id, made) => {
        if (!made || !theirs.has(id)) return id;
        const to = freeNumber(used);
        used.add(to);
        numbers.set(id, to);
        return to;
      }) ?? null]);
      continue;
    }
    if (p[0] === "scenes" || p[0] === "people") {
      // Line by line and name by name, as everywhere else where two wrote at the same time.
      const mine = (field: "cast" | "scenes" | "people") => { const list = [...(was[field] ?? [])] as unknown[], q = edit.patch.find((q) => q[0] === field); if (q?.length === 4) list.splice(q[1], q[2], ...q[3]); return list as never; };
      if (storyClash(was, { cast: mine("cast"), scenes: mine("scenes"), people: mine("people") }, now)) return;
      const next = (p[0] === "scenes" ? joinScenes : joinPeople)(was[p[0]], mine(p[0]), now[p[0]]) ?? [];
      const [at, gone, added] = spliced(now[p[0]] ?? [], next);
      // Somebody else did the same already.
      if (gone || added.length) patch.push([p[0], at, gone, added]);
      continue;
    }
    const [field, at, gone, added] = p, a = (was[field] ?? []) as unknown[], b = (now[field] ?? []) as unknown[];
    // The same new model came in meanwhile, or one of it waited before this: this one stands there as one more copy.
    if (field === "models" && !gone && added.length === 1) {
      const mine = added[0] as Asset, i = (now.models ?? []).findIndex((m) => m.hash === mine.hash), there = now.models?.[i];
      if (there) {
        copies.set(mine.hash, there.poses.length);
        patch.push([field, i, 1, [{ hash: mine.hash, poses: [...there.poses, ...mine.poses] }]]);
        continue;
      }
    }
    const old = a.slice(at, at + gone);
    const to = equal(a, b) ? at : gone ? b.findIndex((_, i) => equal(b.slice(i, i + gone), old)) : b.length;
    if (to < 0) return;
    patch.push([field, to, gone, added]);
  }
  // The paint on it and its physics go to the copy it has become.
  const shifted = <R extends { hash: string; copy: number }>(ref: R): R => ({ ...ref, copy: ref.copy + (copies.get(ref.hash) ?? 0) });
  if (copies.size) for (const [i, p] of patch.entries()) if (p.length === 4 && p[0] === "effects")
    patch[i] = ["effects", p[1], p[2], (p[3] as Site[]).map((e) => ({ ...e, ...(e.studioFace ? { studioFace: shifted(e.studioFace) } : {}),
      ...(e.studioBody ? { studioBody: shifted(e.studioBody) } : {}) }))];
  // What it places plays the effect under its new number.
  if (numbers.size) for (const [i, p] of patch.entries()) if (p.length === 4 && p[0] === "effects")
    patch[i] = ["effects", p[1], p[2], (p[3] as Site[]).map((e) => (e.own && numbers.has(e.own) ? { ...e, own: numbers.get(e.own)! } : e))];
  return { patch };
}
export function applyEdit(base: Recipe, edit: Edit): Recipe {
  if (
    !edit ||
    typeof edit !== "object" ||
    Array.isArray(edit) ||
    Object.keys(edit).length !== 1 ||
    !fits(edit)
  )
    throw Error("Invalid edit envelope.");
  const r = { ...base };
  if ("stroke" in edit) {
    const s = edit.stroke;
    if (!s?.pointsMm?.length || s.pointsMm.length > 96) throw Error("Use a shorter stroke.");
    r.edits = [...base.edits, { ...s, id: nextStrokeId(base) }];
  } else if ("remove" in edit) {
    if (!base.edits.some((s) => s.id === edit.remove)) throw Error("That stroke has already gone.");
    r.edits = base.edits.filter((s) => s.id !== edit.remove);
  } else {
    if (!Array.isArray(edit.patch) || !edit.patch.length || edit.patch.length > fields.length) throw Error("Invalid change.");
    const next = { ...(base.studio ?? studio()) };
    const seen = new Set();
    for (const p of edit.patch) {
      if (!Array.isArray(p) || !fields.includes(p[0]) || seen.has(p[0])) throw Error("Unknown or repeated field.");
      const field = p[0];
      seen.add(field);
      if (p.length === 3) {
        if (field !== "paint") throw Error("Invalid effect field.");
        applyEffect(next, p);
        continue;
      }
      if (["models", "vans", "zones", "rules", "signs", "effects", "decals", "entities", "blocks", "lights", "plants", "marks", "waters", "joints", "cast", "people", "scenes"].includes(field)) {
        const a = next[field] ?? [];
        if (
          !Array.isArray(a) ||
          p.length !== 4 ||
          !Number.isSafeInteger(p[1]) ||
          !Number.isSafeInteger(p[2]) ||
          p[1] < 0 ||
          p[2] < 0 ||
          p[1] + p[2] > a.length ||
          !Array.isArray(p[3])
        )
          throw Error("Invalid list edit.");
        const list = [...a];
        list.splice(p[1], p[2], ...((field === "models" ? p[3].map((row) => unpackModel(row, next)) : p[3]) as typeof list));
        if (
          !list.length &&
          (field === "rules" || field === "models" || field === "vans" ||
            field === "effects" || field === "decals" ||
            field === "zones" ||
            field === "signs" ||
            field === "entities" ||
            field === "plants" ||
            field === "marks" ||
            field === "waters" ||
            field === "cast" ||
            field === "people" ||
            field === "scenes" ||
            field === "joints")
        )
          delete next[field];
        else Object.assign(next, { [field]: list });
      } else {
        if (p.length !== 2) throw Error("Invalid setting.");
        if (field === "atmosphere" && p[1] && typeof p[1] === "object" && "globe" in p[1] && p[1].globe === true) {
          if (!next.atmosphere?.globe) throw Error("Missing planet map.");
          Object.assign(next, { atmosphere: { ...p[1], globe: next.atmosphere.globe } });
          continue;
        }
        if (
          (field === "motion" ||
            field === "climate" ||
            field === "atmosphere" ||
            field === "light" ||
            field === "paint" ||
            field === "sea" ||
            field === "ocean" ||
            field === "wind" ||
            field === "sounds" ||
            field === "game" ||
            field === "inputs" ||
            field === "dive" ||
            field === "ranger") &&
          p[1] === null
        )
          delete next[field];
        else Object.assign(next, { [field]: p[1] });
      }
    }
    r.studio = next;
  }
  const result = checked(r);
  if ("stroke" in edit) {
    // Shared landscape edits charge control sites and interpolation instead
    // of all underlying voxels. Keep the original limit on volume strokes.
    const last=result.edits.at(-1);
    if (!last || result.edits.length!==base.edits.length+1 ||
        (last.profile && result.boundsMm[3]>=160000 ? sculptWork(result,last)>8000000 :
          chunksAround(result,last)*last.pointsMm.length>2304))
      throw Error("Use a shorter stroke.");
  }
  if (result.studio) validateClearance(result.studio, base.studio);
  if (new TextEncoder().encode(JSON.stringify(result)).length > MAX_BYTES - 4096) throw Error("World is full.");
  return result;
}

export function separate(a: Stroke, b: Stroke) {
  const x = strokeBox(a),
    y = strokeBox(b);
  // A landscape lift carries fine edits at any height through its X/Z footprint.
  const axes = a.profile?.pitchMm || b.profile?.pitchMm ? [0,2] : [0,1,2];
  return axes.some((i) => x[i + 3] < y[i] || y[i + 3] < x[i]);
}
// Simultaneous strokes can commute when disjoint. List indexes can shift, so a stale layout always retries.
export function compatible(edit: Edit, later: RecordOfEdit[]) {
  return !later.length || ("stroke" in edit && later.every((op) => "stroke" in op.edit && separate(edit.stroke, op.edit.stroke)));
}
export function undoStroke(history: RecordOfEdit[], by: string): number | undefined {
  const removed = new Set<number>();
  for (let i = history.length - 1; i >= 0; i--) {
    const op = history[i];
    if ("remove" in op.edit) removed.add(op.edit.remove);
    if (op.by === by && "stroke" in op.edit && !removed.has(op.edit.stroke.id)) {
      return compatible(
        op.edit,
        history.slice(i + 1).filter((r) => "stroke" in r.edit && !removed.has(r.edit.stroke.id)),
      )
        ? op.edit.stroke.id
        : undefined;
    }
  }
}
