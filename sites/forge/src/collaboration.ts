import { assetId, type Asset } from "./studio-assets.js";
import { lantern, type Model } from "./studio-model.js";
import { checked, MAX_BYTES, sculptWork } from "./library.js";
import { canonical } from "./voxel/canonical.js";
import { nextStrokeId } from "./voxel/basins.js";
import { chunksTouched, strokeBox } from "./voxel/field.js";
import { Seating } from "./voxel/attach.js";
import { validateClearance } from "./voxel/architecture.js";
import { type Recipe, type Stroke } from "./voxel/recipe.js";
import { studio, type Studio } from "./voxel/studio.js";

const fields = [
  "models",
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
  "joints",
  "stairs",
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
type Patch = [Field, unknown] | [Field, number, number, unknown[]];
export type Edit = { stroke: Stroke } | { patch: Patch[] } | { remove: number };
export type RecordOfEdit = { seq: number; by: string; request: number; edit: Edit; root: string };
// Keep the co-op envelope unchanged. Refer to a known version by hash and
// send edited parts as tuples only on the first use of that content hash.
const originalLamp = assetId(lantern());
function packModel(a: Asset, before: Studio) {
  const known = a.hash === originalLamp || before.models?.some((m) => m.hash === a.hash);
  return {
    hash: a.hash,
    poses: a.poses,
    ...(known
      ? {}
      : {
          next: a.model.next,
          ...(a.model.grip ? {grip:a.model.grip} : {}),
          ...(a.model.fit ? {fit:a.model.fit} : {}),
          parts: a.model.parts.map((p) => [p.id, p.name, p.shape, p.finish, p.x, p.y, p.z, p.width, p.height, p.depth, p.yaw, ...(p.edits ? [p.edits] : [])]),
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
        ...(a.fit !== undefined ? {fit:a.fit} : {}),
        parts: a.parts.map((row) => {
          if (!Array.isArray(row) || (row.length !== 11 && row.length !== 12)) throw Error("Bad model part");
          const [id, name, shape, finish, x, y, z, width, height, depth, yaw] = row;
          return { id, name, shape, finish, x, y, z, width, height, depth, yaw, ...(row.length===12 ? {edits:row[11]} : {}) } as Model["parts"][number];
        }),
      }
    : a.hash === originalLamp
      ? lantern()
      : before.models?.find((m) => m.hash === a.hash)?.model;
  if (!model) throw Error("Missing model version");
  return { hash: a.hash, poses: a.poses, model };
}
// Where a fastened copy stands follows from its building, so both sides work it out. Pulling a long wall then sends the wall
// alone, not every piece on it.
function withoutPlaces(s: Studio): Asset[] | undefined {
  if (!s.models?.some((a) => a.poses.some((p) => p.fix))) return s.models;
  const seating = new Seating(s);
  return s.models.map((a) => ({ ...a, poses: a.poses.map((p) => (p.fix && seating.seats(a.model, p)?.length ? { ...p, x: 0, y: 0, z: 0, yaw: 0 } : p)) }));
}
const equal = (a: unknown, b: unknown) => canonical(a ?? null) === canonical(b ?? null);
export function difference(before: Studio, after: Studio): Edit {
  if (!equal(before.visitors, after.visitors)) throw Error("End co-op before changing visitor settings.");
  if (!equal(before.backdrop, after.backdrop)) throw Error("End co-op before changing the skybox.");
  const patch: Patch[] = [];
  for (const field of fields) {
    const a = field === "models" ? withoutPlaces(before) : before[field],
      b = field === "models" ? withoutPlaces(after) : after[field];
    if (equal(a, b)) continue;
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
      let head = 0,
        tail = 0;
      const n = Math.min(x.length, y.length);
      while (head < n && equal(x[head], y[head])) head++;
      while (tail < n - head && equal(x[x.length - tail - 1], y[y.length - tail - 1])) tail++;
      const added = y.slice(head, y.length - tail);
      patch.push([
        field,
        head,
        x.length - head - tail,
        field === "models" ? (added as Asset[]).map((a) => packModel(a, before)) : added,
      ]);
    } else patch.push([field, b ?? null]);
  }
  return { patch };
}
export function applyEdit(base: Recipe, edit: Edit): Recipe {
  if (
    !edit ||
    typeof edit !== "object" ||
    Array.isArray(edit) ||
    Object.keys(edit).length !== 1 ||
    new TextEncoder().encode(JSON.stringify(edit)).length > 3200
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
      if (["models", "zones", "rules", "signs", "effects", "decals", "entities", "blocks", "lights", "plants", "marks", "waters", "joints", "stairs"].includes(field)) {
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
          (field === "rules" || field === "models" ||
            field === "effects" || field === "decals" ||
            field === "zones" ||
            field === "signs" ||
            field === "entities" ||
            field === "plants" ||
            field === "marks" ||
            field === "waters" ||
            field === "joints" ||
            field === "stairs")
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
          chunksTouched(result,last).length*last.pointsMm.length>2304))
      throw Error("Use a shorter stroke.");
  }
  if (result.studio) validateClearance(result.studio, base.studio);
  if (new TextEncoder().encode(JSON.stringify(result)).length > MAX_BYTES - 4096) throw Error("World is full.");
  return result;
}

function separate(a: Stroke, b: Stroke) {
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
