import { canonical, sha256Hex } from "./canonical.js";
import { adjustedStudio, bedChunks, chunksTouched, keyOf, strokeBox } from "./field.js";
import { changedChannels } from "./basins.js";
import type { Recipe, Stroke } from "./recipe.js";
import { landscapeBounds, normalizeEdits } from "./strokes.js";
import { countWork, readBudget, MAX_BYTES } from "./sculpt-budget.js";
import { onlyHills, solidAlone, streamedPlan, type Focus } from "./residency.js";

export type StrokeFrame = { before: string; after: string };
export type StrokeRequest = {
  /** Sealed stroke study only. Compare worker and page clocks relative to their time origins. */
  profile?: boolean;
  frame: StrokeFrame;
  // The target contains all additions. A branch from a queued undo can
  // remove and append strokes in the same swap. Rebuild both footprints.
  from: number;
  removed: Stroke[];
  focus?: Focus;
  prior?: Set<string>;
};

export async function prepareStroke(input: Recipe, request: StrokeRequest) {
  const stamps = request.profile ? [performance.timeOrigin + performance.now()] : undefined;
  const { frame, from, removed, focus, prior } = request;
  const edits = normalizeEdits(input.edits, input.boundsMm, input.district);
  const r = { ...input, edits };
  readBudget(r);
  const work = countWork(r);
  stamps?.push(performance.timeOrigin + performance.now());
  const text = frame.before + canonical(edits) + frame.after;
  const bytes = new TextEncoder().encode(text);
  if (bytes.length > MAX_BYTES - 4096) throw Error("Keep the landscape and skybox below 1 MiB including save details.");
  stamps?.push(performance.timeOrigin + performance.now());
  // Undoing the last broad stroke changes the vertical band too.
  const oldEdits = edits.slice(0, from).concat(removed);
  const before = { ...r, edits: oldEdits, boundsMm: landscapeBounds(r.boundsMm,oldEdits,!!r.terrain.map) };
  const dirty = new Set<string>();
  const changed=removed.concat(edits.slice(from));
  for (const stroke of changed) {
    for (const c of chunksTouched(r, stroke, !!focus)) dirty.add(keyOf(c));
  }
  const cuts = changedChannels({ ...before, studio: adjustedStudio(before) }, { ...r, studio: adjustedStudio(r) });
  if (cuts.length) for (const c of bedChunks(r, cuts)) dirty.add(keyOf(c));
  const keys = [...dirty];
  stamps?.push(performance.timeOrigin + performance.now());
  const plan = focus ? streamedPlan(r, focus, prior, keys, false) : undefined;
  // The column plan includes an 8 m neighbouring ring. For small groups
  // of surface strokes, discard existing patches outside the actual brush
  // and its normal/edge samples. Keep every new key, including new layers
  // and stitching changes. A recut can alter distant banks, so keep its ring.
  if(plan && prior && !cuts.length && changed.length<=8 && changed.every(s=>s.profile)){
    const boxes=changed.map(strokeBox);
    plan.keys=plan.keys.filter(key=>{
      if(!prior.has(key))return true;
      const tile=plan.tiles.get(key)!;
      const halo=tile.span*1000/16;
      return boxes.some(b=>b[0]<=(tile.x+tile.span)*1000+halo && b[3]>=tile.x*1000-halo &&
        b[2]<=(tile.z+tile.span)*1000+halo && b[5]>=tile.z*1000-halo);
    });
  }
  stamps?.push(performance.timeOrigin + performance.now());
  // Pieces the page may keep as they were drawn (drawn.ts).
  const hills = plan && !cuts.length ? plan.keys.filter((key) => onlyHills(r, plan.tiles.get(key)!)) : [];
  const blocks = plan && !cuts.length ? plan.keys.filter((key) => solidAlone(r, plan.tiles.get(key)!)) : [];
  const hash = await sha256Hex(bytes);
  stamps?.push(performance.timeOrigin + performance.now());
  return { text, hash, stamps, keys, plan, hills, blocks, recut: !!cuts.length, work };
}
export type PreparedStroke = Awaited<ReturnType<typeof prepareStroke>>;
