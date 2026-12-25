import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { Forge } from "../src/forge.js";
import { newRecipe, normalize } from "../src/voxel/recipe.js";
import { prepareStroke } from "../src/voxel/stroke-job.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import type { WorldKit } from "../../shared/world.js";

// Replies are held until the test lets them go: the ground's, and those of what follows from it (the shore, the plants' heights).
const held: { follows: boolean; go: () => void }[] = [], prepared: (() => Promise<void>)[] = [];
class Held {
  onmessage!: (event: { data: MeshAnswer }) => void;
  terminate() {}
  postMessage(job: MeshJob) {
    // Ground made ahead, or "forget": nobody waits for it here.
    if (!job.keys || (job as { ahead?: boolean }).ahead) return;
    const say = (key: string, more: Partial<MeshAnswer>) => this.onmessage({ data: { job: job.job, key, mesh: null, fieldMs: 1, meshMs: 1, digest: null, ...more } });
    if (job.prepare) return void prepared.push(async () => say(job.keys[0]!, { prepared: await prepareStroke(job.recipe!, job.prepare!) }));
    for (const key of job.keys) held.push(/^(shore|places)/.test(key) ? { follows: true, go: () => say(key, { error: "not here" }) } : { follows: false, go: () => {
      const points = new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 0]);
      say(key, { mesh: { positions: points, normals: points, wear: new Uint8Array(3), paint: new Uint8Array(24), worn: false, indices: new Uint32Array([0, 1, 2]) } as MeshAnswer["mesh"] });
    } });
  }
}
const letGo = (follows?: boolean) => { for (const h of held.splice(0)) if (follows === undefined || h.follows === follows) h.go(); else held.push(h); };
afterEach(() => { held.length = prepared.length = 0; vi.unstubAllGlobals(); });

async function forge() {
  vi.stubGlobal("Worker", Held);
  vi.stubGlobal("document", { baseURI: "https://forge.test/" });
  vi.stubGlobal("localStorage", { setItem() {} });
  const f = new Forge({ scene: new THREE.Scene(), head: new THREE.Vector3(), editView: (change: () => void) => change(), sign: () => new THREE.Sprite(), controls: { say() {}, add() {} }, sound() {}, note() {} } as unknown as WorldKit,
    normalize({ ...newRecipe(7, 640), terrain: { heightMm: 0 } }));
  const load = f.build();
  letGo();
  await load;
  f.mode = "add"; f.view.active = true; f.group.scale.setScalar(0.0017); f.showScale = false; f.radiusM = 6;
  /** The pieces somebody sees, by name. */
  const seen = () => f.group.children.filter((o) => o.name.startsWith("chunk ") && o.visible) as THREE.Mesh[];
  /** Draws a line, lets go, and is done once it is finished: until then its questions lie in `held`. */
  const line = async (x: number) => {
    expect(f.begin(new THREE.Vector3(x, 0, 0), "mouse")).toBe(true);
    letGo();
    await vi.waitFor(() => expect(f.strokeClock.batches.length).toBeGreaterThan(0));
    const done = f.end();
    await vi.waitFor(() => expect(prepared).toHaveLength(1));
    held.length = 0;
    await prepared.shift()!();
    return done;
  };
  return { f, seen, line };
}
/** The finished ground of a line is asked for, and what follows from it. */
const asked = () => vi.waitFor(() => expect([held.some((h) => h.follows), held.some((h) => !h.follows)]).toEqual([true, true]));
/** The pieces the map is made of now. */
const pieces = (f: Forge) => [...(f as unknown as { meshes: Map<string, THREE.Mesh> }).meshes.values()].map((m) => m.name).sort();
/** Every piece once: a second one in the same place would flicker. */
const once = (all: THREE.Mesh[]) => expect(new Set(all.map((o) => o.name)).size).toBe(all.length);

it("the finished ground is seen before the shore, the plants and the saving, and those move no piece of it", async () => {
  const { f, seen, line } = await forge(), before = f.root, was = new Set(seen());
  const done = line(0);
  await asked();
  letGo(false);
  const end = f.strokeClock.ends.at(-1)!;
  await vi.waitFor(() => { f.strokeClock.frame(500); expect(end.ground).toBe(500); });
  const early = seen(), fresh = early.filter((o) => !was.has(o));
  expect(fresh.length).toBeGreaterThan(0);
  once(early);
  // Still the world of before: not written down, and not told as finished.
  expect([f.root, f.strokes, end.shown]).toEqual([before, 0, undefined]);
  letGo();
  await done;
  f.strokeClock.frame(900);
  expect([f.strokes, end.ground, end.shown]).toEqual([1, 500, 900]);
  // The same pieces, not made and sent to the graphics chip a second time.
  expect(new Set(seen())).toEqual(new Set(early));
  expect(seen().map((o) => o.name).sort()).toEqual(pieces(f));
});

it("lies under nobody's next stroke: with one in hand the ground comes with the rest", async () => {
  const { f, seen, line } = await forge(), done = line(0);
  await asked();
  const ground = held.splice(0);
  expect(f.begin(new THREE.Vector3(3, 0, 0), "mouse")).toBe(true);
  letGo();
  for (const h of ground) if (!h.follows) h.go();
  await new Promise((r) => setTimeout(r, 20));
  f.strokeClock.frame(500);
  expect(f.strokeClock.ends.at(-1)!.ground).toBeUndefined();
  for (const h of ground) if (h.follows) h.go();
  await done;
  expect(f.strokes).toBe(1);
  once(seen());
  f.cancel();
});

it("a next stroke over ground that is seen already keeps what the hand draws, and leaves no piece twice", async () => {
  const { f, seen, line } = await forge(), done = line(0);
  await asked();
  letGo(false);
  await vi.waitFor(() => { f.strokeClock.frame(500); expect(f.strokeClock.ends.at(-1)!.ground).toBe(500); });
  const rest = held.splice(0), early = new Set(seen());
  expect(f.begin(new THREE.Vector3(0, 0, 0), "mouse")).toBe(true);
  letGo();
  await vi.waitFor(() => expect(seen().some((o) => !early.has(o))).toBe(true));
  once(seen());
  for (const h of rest) h.go();
  await done;
  once(seen());
  f.cancel();
  expect(seen().map((o) => o.name).sort()).toEqual(pieces(f));
});
