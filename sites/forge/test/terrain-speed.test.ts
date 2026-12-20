import { expect, it, vi } from "vitest";
import { MeshJobs, poolSize } from "../src/jobs.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import { BrushCache, chunkField, chunksTouched, nearDistance, segmentsNear, strokeBox, strokeDistance } from "../src/voxel/field.js";
import { normalize, newRecipe, type Stroke } from "../src/voxel/recipe.js";

const ground = normalize(newRecipe(5, 64));

it("measures only the nearest segments of a swept sphere and matches strokeDistance exactly", () => {
  const s: Stroke = { id: 1, op: "add", radiusMm: 6000, pointsMm: [] };
  for (let i = 0; i < 14; i++) s.pointsMm.push([-20000 + i * 3000, 4000 + (i % 3) * 700, 2500 * Math.sin(i)]);
  s.pointsMm.push(s.pointsMm.at(-1)!);
  const lo = [-9000, 1000, -6000], hi = [-6750, 3250, -3750];
  const seg = segmentsNear(s, lo, hi);
  expect(seg.length / 7).toBeLessThan(6);
  for (let x = lo[0]; x <= hi[0]; x += 250) for (let y = lo[1]; y <= hi[1]; y += 250) for (let z = lo[2]; z <= hi[2]; z += 250)
    expect(nearDistance(seg, false, s.radiusMm, x, y, z)).toBe(strokeDistance(s, x, y, z));
  const dab: Stroke = { id: 2, op: "dig", radiusMm: 900, pointsMm: [[100, 4100, -300]] };
  expect(nearDistance(segmentsNear(dab, [], []), true, 900, 400, 3800, 0)).toBe(strokeDistance(dab, 400, 3800, 0));
});

it("builds the same sculpted field as before, chunk for chunk", () => {
  const s: Stroke = { id: 1, op: "add", radiusMm: 9000, pointsMm: [[-12000, 4000, 0], [-6000, 5200, 3000], [0, 4500, 1000], [7000, 3900, -4000]] };
  const dig: Stroke = { id: 2, op: "dig", radiusMm: 2500, pointsMm: [[-3000, 4200, 2000], [2000, 3800, 500]] };
  const r = normalize({ ...ground, edits: [s, dig] });
  const plain = (c: ReturnType<typeof chunksTouched>[number]) => {
    // The reference: every sample through strokeDistance, as sculpt() measures it.
    const f = chunkField({ ...r, edits: [] }, c);
    const cell = r.grid.cellMm;
    for (const e of r.edits) {
      const b = strokeBox(e);
      const range = (axis: number) => [Math.max(0, Math.ceil(b[axis]! / cell) - f.origin[axis]!), Math.min(f.size - 1, Math.floor(b[axis + 3]! / cell) - f.origin[axis]!)];
      const [i0, i1] = range(0), [j0, j1] = range(1), [k0, k1] = range(2);
      for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const at = i + f.size * (j + f.size * k), v = f.values[at]!;
      const d = strokeDistance(e, (f.origin[0] + i) * cell, (f.origin[1] + j) * cell, (f.origin[2] + k) * cell);
      const next = e.op === "add" ? Math.min(v, d) : Math.max(v, -d);
      f.values[at] = Math.max(-32767, Math.min(32767, next));
      }
    }
    return f.values;
  };
  const field = new BrushCache().prepare(r);
  const chunks = chunksTouched(r, s);
  expect(chunks.length).toBeGreaterThan(4);
  for (const c of chunks) expect(field(c).values).toEqual(plain(c));
});

it("keeps three workers in a headset and uses more cores on a desktop", () => {
  expect(poolSize(6, "Mozilla/5.0 (X11; Linux x86_64; Quest 3) OculusBrowser/40")).toBe(3);
  expect(poolSize(12, "Mozilla/5.0 (X11; Linux x86_64) Chrome/140")).toBe(6);
  expect(poolSize(4, "Chrome")).toBe(3);
  expect(poolSize(0, "")).toBe(1);
});

it("shares a batch: an idle worker takes keys from a busy one, and chunks return to their maker", async () => {
  const sent: { worker: number; message: MeshJob }[] = [];
  const workers: Fake[] = [];
  class Fake {
    onmessage!: (e: { data: MeshAnswer }) => void;
    id = workers.push(this) - 1;
    queue: MeshJob[] = [];
    postMessage(message: MeshJob) { sent.push({ worker: this.id, message }); this.queue.push(message); }
    // Answer one message's keys.
    step() {
      const m = this.queue.shift();
      if (m) for (const key of m.keys) this.onmessage({ data: { job: m.job, key, mesh: null, fieldMs: 0, meshMs: 0, digest: null } });
      return !!m;
    }
  }
  vi.stubGlobal("Worker", Fake);
  vi.stubGlobal("document", { baseURI: "https://forge.test/" });
  try {
    const jobs = new MeshJobs(2);
    const keys = Array.from({ length: 40 }, (_, i) => `${i},0,0`);
    const done = jobs.run(ground, keys);
    // Worker 1 is stuck: worker 0 alone finishes the batch.
    while (workers[0]!.step());
    const first = sent.filter(s => s.message.job === 1);
    expect(first.filter(s => s.worker === 1).flatMap(s => s.message.keys).length).toBeLessThan(10);
    while (workers[1]!.step());
    expect((await done).length).toBe(40);
    // The recipe goes once per worker; later handfuls name its revision.
    expect(first.filter(s => s.worker === 0 && s.message.recipe).length).toBe(1);
    expect(first.filter(s => s.worker === 0).every(s => s.message.revision === 1)).toBe(true);
    // The next batch sends each chunk back to the worker that made it.
    const made = new Map(first.flatMap(s => s.message.keys.map(k => [k, s.worker] as const)));
    const again = jobs.run(ground, keys.slice(0, 6));
    const second = sent.filter(s => s.message.job === 2);
    for (const w of [0, 1]) {
      const own = second.find(s => s.worker === w)?.message.keys[0];
      if (own) expect(made.get(own)).toBe(w);
    }
    expect(second.find(s => s.worker === 0)?.message.recipe).toBeUndefined();
    while (workers.some(w => w.step()));
    expect((await again).length).toBe(6);
  } finally { vi.unstubAllGlobals(); }
});
