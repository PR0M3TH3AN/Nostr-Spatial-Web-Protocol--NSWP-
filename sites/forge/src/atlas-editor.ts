import type {PageReuse} from "./page-reuse.js";
import { checked, id, thumbnail, title, type Document } from "./library.js";
import { studio } from "./voxel/studio.js";
import { canonical } from "./voxel/canonical.js";
import { nextStrokeId } from "./voxel/basins.js";
import {
  newRecipe,
  DISTRICT_MM,
  stateRoot,
  strokeReach,
  touchesDistrict,
  type Recipe,
  type Stroke,
} from "./voxel/recipe.js";
import { WorldAtlas, type AtlasChange } from "./world-atlas.js";
import { packDistrict, unpackDistrict } from "./atlas-document.js";

export type Address = [number, number];
export type AtlasHead = { id: string; name: string; root: string; at: Address };
export async function readDistrict(atlas: WorldAtlas, at: Address) {
  const release = await atlas.get(...at);
  if (!release) return;
  const doc = await unpackDistrict(atlas.store, release);
  if (String(doc.recipe.district) !== String(at))
    throw Error("District address mismatch.");
  return doc;
}
function blank(source: Recipe, at: Address): Recipe {
  const s = source.studio;
  const recipe = newRecipe(source.seed, 640);
  recipe.district = at;
  recipe.terrain = source.terrain;
  if (s) {
    // Neighbours share the environment and terrain palette. Leave every
    // placed object, gameplay system and painted mark in its own district.
    recipe.studio = {
      ...studio(),
      sky: s.sky,
      fill: s.fill,
      sun: s.sun,
      azimuth: s.azimuth,
      elevation: s.elevation,
      surface: s.surface,
      atmosphere: s.atmosphere,
      climate: s.climate,
      sea: s.sea,
      ocean: s.ocean,
      motion: s.motion,
      wind: s.wind,
      sounds: s.sounds,
      paint: s.paint,
    };
  }
  return checked(recipe);
}
type Delta = { dx: number; dz: number; removed: Stroke[]; added: Stroke[] };
// Clip candidate districts by swept bounds before the exact capsule test.
// Mirror undo from the opposite end too, even when the original centre is
// more than one district away. Preserve the full trajectory in every copy.
export function districtChanges(
  remove: Stroke[],
  add: Stroke[],
  step: Address,
) {
  const targets = new Map<string, Delta>();
  function target(dx: number, dz: number) {
    const name = dx + "," + dz;
    if (!targets.has(name))
      targets.set(name, { dx, dz, removed: [], added: [] });
    return targets.get(name)!;
  }
  if (step[0] || step[1]) target(...step);
  function collect(strokes: Stroke[], field: "added" | "removed") {
    for (const s of strokes) {
      if (s.flow) continue; // Transport patches have their own clipped simulation grid.
      const radius = strokeReach(s),
        reach = radius + DISTRICT_MM / 2;
      let x0 = Infinity,
        x1 = -Infinity,
        z0 = Infinity,
        z1 = -Infinity;
      for (const [x, , z] of s.pointsMm) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        z0 = Math.min(z0, z);
        z1 = Math.max(z1, z);
      }
      for (
        let dx = Math.ceil((x0 - reach) / DISTRICT_MM);
        dx <= Math.floor((x1 + reach) / DISTRICT_MM);
        dx++
      ) {
        for (
          let dz = Math.ceil((z0 - reach) / DISTRICT_MM);
          dz <= Math.floor((z1 + reach) / DISTRICT_MM);
          dz++
        ) {
          if (!dx && !dz) continue;
          const pointsMm: Stroke["pointsMm"] = s.pointsMm.map(([x, y, z]) => [
            x - dx * DISTRICT_MM,
            y,
            z - dz * DISTRICT_MM,
          ]);
          if (touchesDistrict(pointsMm, radius))
            target(dx || 0, dz || 0)[field].push({ ...s, pointsMm });
        }
      }
    }
  }
  collect(remove, "removed");
  collect(add, "added");
  return [...targets.values()];
}
const key = (s: Stroke) => canonical({ ...s, id: 1 });
// Only exchange the changed tail. Re-opening the other side must never
// stamp a second copy back into the original or reorder unrelated edits.
function reconcile(target: Recipe, removed: Stroke[], added: Stroke[]) {
  const counts = new Map<string, number>();
  for (const s of removed) {
    const k = key(s);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const edits: Stroke[] = [];
  for (let i = target.edits.length - 1; i >= 0; i--) {
    const s = target.edits[i],
      k = key(s),
      left = counts.get(k) ?? 0;
    if (left) counts.set(k, left - 1);
    else edits.push(s);
  }
  if ([...counts.values()].some(Boolean))
    throw Error("Missing shared stroke. Reopen the atlas before editing.");
  edits.reverse();
  let n = nextStrokeId(target);
  for (const s of added) edits.push({ ...s, id: n++ });
  return checked({ ...target, edits });
}

// Return a proposed immutable root. Only promote it after the caller has
// checked the account, the live scene and the previous on-device head.
export async function editDistrict(
  atlas: WorldAtlas,
  source: Document,
  name: string,
  step: Address = [0, 0],
  reuse?: PageReuse,
) {
  const [x, z] = source.recipe.district ?? [0, 0];
  const recipe = checked({ ...source.recipe, district: [x, z] });
  if (
    !Array.isArray(step) ||
    step.length !== 2 ||
    Math.abs(step[0]) + Math.abs(step[1]) > 1 ||
    !step.every(Number.isInteger)
  )
    throw Error("Invalid district step.");
  const before = await readDistrict(atlas, [x, z]);
  if (atlas.root && (!before || before.info.world !== source.info.world))
    throw Error("Reopen this district before saving.");
  if (
    before &&
    (recipe.seed !== before.recipe.seed ||
      canonical(recipe.terrain) !== canonical(before.recipe.terrain))
  )
    throw Error("The atlas terrain base changed. Start a new atlas to use it.");
  const old = before?.recipe.edits ?? [];
  let start = 0;
  while (
    start < old.length &&
    start < recipe.edits.length &&
    canonical(old[start]) === canonical(recipe.edits[start])
  )
    start++;
  const changes: AtlasChange[] = [];
  async function put(r: Recipe, prev?: Document) {
    const [a, b] = r.district!,
      root = await stateRoot(r);
    if (prev?.info.root === root) return prev;
    const info = {
      world: prev?.info.world ?? id(),
      name: title(a + ", " + b + " · " + name),
      root,
      count: r.edits.length,
      seed: r.seed,
      parent: prev?.info.root ?? null,
      date: Date.now(),
      thumb: thumbnail([], r),
    };
    const doc = { recipe: r, info };
    changes.push({ x: a, z: b, release: await packDistrict(atlas.store, doc, a===x && b===z ? reuse : undefined) });
    return doc;
  }
  let current = await put(recipe, before);
  const remove = old.slice(start),
    add = recipe.edits.slice(start);
  for (const { dx: i, dz: j, removed, added } of districtChanges(
    remove,
    add,
    step,
  )) {
    const dest = i === step[0] && j === step[1];
    const at: Address = [x + i, z + j],
      neighbor = await readDistrict(atlas, at);
    const target = neighbor?.recipe ?? blank(recipe, at);
    if (
      target.seed !== recipe.seed ||
      canonical(recipe.terrain) !== canonical(target.terrain)
    )
      throw Error("Neighbouring district has a different terrain base.");
    const doc = await put(reconcile(target, removed, added), neighbor);
    if (dest) current = doc;
  }
  const next = changes.length ? await atlas.update(changes) : atlas;
  return { atlas: next, current };
}
