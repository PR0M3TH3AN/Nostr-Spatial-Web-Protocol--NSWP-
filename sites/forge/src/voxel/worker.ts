/**
 * The Forge's mesher, off the page's thread: given a recipe and chunk names, each chunk's field and surface, timed.
 * Each answer names its job. The page stages the full batch and ignores canceled previews. Transfer one exposure byte per vertex.
 * The palette stays on the page so repainting never needs a field job.
 *
 * No world, kit or DOM dependency beyond a worker's own `postMessage`: this file can move into the kit as it is.
 */
import { sha256Hex } from "./canonical.js";
import { BrushCache, parseKey } from "./field.js";
import { meshChunk, type ChunkMesh } from "./mc.js";
import type { Recipe } from "./recipe.js";

export interface MeshJob {
  job: number;
  recipe: Recipe;
  keys: string[];
  /** Also give each chunk's field digest (SHA-256 of its samples): for a trial comparing two loads. */
  digest?: boolean;
}

export interface MeshAnswer {
  job: number;
  key: string;
  /** Null where the chunk holds no surface. */
  mesh: { positions: Float32Array; normals: Float32Array; wear: Uint8Array; worn: boolean; indices: ChunkMesh["indices"] } | null;
  hillHit?: boolean;
  fieldMs: number;
  meshMs: number;
  digest: string | null;
  /** Why this chunk couldn't be made, where it couldn't: the answer still comes, so nothing waits for it forever. */
  error?: string;
}

const fields = new BrushCache();

const scope = self as unknown as { onmessage: ((e: MessageEvent<MeshJob>) => void) | null; postMessage(m: unknown, transfer: Transferable[]): void };

scope.onmessage = async (e) => {
  const { job, recipe, keys, digest } = e.data;
  const field = fields.prepare(recipe);
  for (const key of keys) {
    try {
      scope.postMessage(...(await make(job, recipe, key, field, digest)));
    } catch (err) {
      scope.postMessage({ job, key, mesh: null, fieldMs: 0, meshMs: 0, digest: null, error: String((err as Error)?.message ?? err).slice(0, 200) || "Worker error" } satisfies MeshAnswer, []);
    }
  }
};

/** One chunk: its field, its surface, timed, and what to hand over without copying. */
async function make(job: number, recipe: Recipe, key: string, field: ReturnType<BrushCache["prepare"]>, digest?: boolean): Promise<[MeshAnswer, Transferable[]]> {
  {
    const t0 = performance.now();
    const before = fields.hits;
    const f = field(parseKey(key));
    const t1 = performance.now();
    const m = !digest && f.crosses ? meshChunk(f, recipe.grid.cellMm) : null;
    const t2 = performance.now();
    let mesh: MeshAnswer["mesh"] = null;
    const transfer: Transferable[] = [];
    if (m && m.indices.length) {
      const wear = m.wear;
      mesh = { positions: m.positions, normals: m.normals, wear, worn: !!f.wear && wear.some(v => v > 0), indices: m.indices };
      transfer.push(m.positions.buffer, m.normals.buffer, wear.buffer, m.indices.buffer);
    }
    const answer: MeshAnswer = { job, key, mesh, hillHit: fields.hits !== before, fieldMs: t1 - t0, meshMs: t2 - t1, digest: digest ? await sha256Hex(new Uint8Array(f.values.buffer)) : null };
    return [answer, transfer];
  }
}
