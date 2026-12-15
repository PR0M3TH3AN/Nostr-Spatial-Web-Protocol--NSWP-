/**
 * The Forge's mesher, off the page's thread: given a recipe and chunk names, each chunk's field and surface, timed.
 * Each answer names its job. The page stages the full batch and ignores canceled previews. Colours are chosen here too, from the slope: grass where the ground lies flat, rock
 * where it is steep. They are drawing only, never part of the world's state.
 *
 * No world, kit or DOM dependency beyond a worker's own `postMessage`: this file can move into the kit as it is.
 */
import { surfaces } from "../catalog.js";
import { sha256Hex } from "./canonical.js";
import { chunkField, HillCache, parseKey } from "./field.js";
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
  mesh: { positions: Float32Array; normals: Float32Array; colors: Float32Array; indices: ChunkMesh["indices"] } | null;
  hillHit?: boolean;
  fieldMs: number;
  meshMs: number;
  digest: string | null;
  /** Why this chunk couldn't be made, where it couldn't: the answer still comes, so nothing waits for it forever. */
  error?: string;
}

const hills = new HillCache();
const { grass: GRASS, rock: ROCK, steep: STEEP } = surfaces;

const scope = self as unknown as { onmessage: ((e: MessageEvent<MeshJob>) => void) | null; postMessage(m: unknown, transfer: Transferable[]): void };

scope.onmessage = async (e) => {
  const { job, recipe, keys, digest } = e.data;
  for (const key of keys) {
    try {
      scope.postMessage(...(await make(job, recipe, key, digest)));
    } catch (err) {
      scope.postMessage({ job, key, mesh: null, fieldMs: 0, meshMs: 0, digest: null, error: String((err as Error)?.message ?? err).slice(0, 200) || "Worker error" } satisfies MeshAnswer, []);
    }
  }
};

/** One chunk: its field, its surface, timed, and what to hand over without copying. */
async function make(job: number, recipe: Recipe, key: string, digest?: boolean): Promise<[MeshAnswer, Transferable[]]> {
  {
    const t0 = performance.now();
    const before = hills.hits;
    const f = chunkField(recipe, parseKey(key), hills);
    const t1 = performance.now();
    const m = !digest && f.crosses ? meshChunk(f, recipe.grid.cellMm) : null;
    const t2 = performance.now();
    let mesh: MeshAnswer["mesh"] = null;
    const transfer: Transferable[] = [];
    if (m && m.indices.length) {
      const colors = new Float32Array(m.normals.length);
      for (let i = 0; i < m.normals.length; i += 3) {
        const c = m.normals[i + 1]! > STEEP ? GRASS : ROCK;
        colors[i] = c[0]!;
        colors[i + 1] = c[1]!;
        colors[i + 2] = c[2]!;
      }
      mesh = { positions: m.positions, normals: m.normals, colors, indices: m.indices };
      transfer.push(m.positions.buffer, m.normals.buffer, colors.buffer, m.indices.buffer);
    }
    const answer: MeshAnswer = { job, key, mesh, hillHit: hills.hits !== before, fieldMs: t1 - t0, meshMs: t2 - t1, digest: digest ? await sha256Hex(new Uint8Array(f.values.buffer)) : null };
    return [answer, transfer];
  }
}
