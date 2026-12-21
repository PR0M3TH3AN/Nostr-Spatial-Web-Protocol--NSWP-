import { expect, it, vi } from "vitest";
import { MeshJobs, poolSize } from "../src/jobs.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import { canonical } from "../src/voxel/canonical.js";
import { normalize, newRecipe } from "../src/voxel/recipe.js";

const ground = normalize(newRecipe(5, 64));

it("writes the same canonical text and names the same refused value", () => {
  const value = { b: [1, -2, { z: "é", a: null }], a: true, c: "x" };
  expect(canonical(value)).toBe('{"a":true,"b":[1,-2,{"a":null,"z":"é"}],"c":"x"}');
  expect(canonical(ground)).toBe(canonical(JSON.parse(JSON.stringify(ground))));
  expect(() => canonical({ a: [1, 2.5] })).toThrow("$.a[1]: 2.5 is not a safe integer");
  expect(() => canonical({ a: { b: undefined } })).toThrow("$.a.b: undefined");
  expect(() => canonical({ a: -0 })).toThrow("$.a: -0 is not allowed");
  expect(() => canonical({ s: "\uD800" })).toThrow("$.s: a string with a lone surrogate");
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
