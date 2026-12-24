import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { Builder } from "../src/builder.js";
import { Forge } from "../src/forge.js";
import { handed, land, wayAgain } from "../src/landing-job.js";
import { CHANGED, LANDING_MS } from "../src/landing.js";
import { made } from "./workshop-page.js";
import { RegionStage } from "../src/region-stage.js";
import { house } from "../src/watch-house.js";
import { normalize, stateRoot } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import { memory } from "./device-memory.js";

// The Forge without a screen, its workers in the same thread.
class Workers {
  onmessage!: (event: { data: unknown }) => void;
  constructor(private url: URL) { if (!/release-worker|forge-worker/.test(String(url))) throw Error("not here"); }
  terminate() {}
  postMessage(job: never) {
    if (String(this.url).includes("release-worker")) {
      const { n, land: ask, way } = structuredClone(job) as { n: number; land?: Parameters<typeof land>[0]; way?: Parameters<typeof wayAgain>[0] };
      void (async () => { const value = ask ? await land(ask) : wayAgain(way!); this.onmessage({ data: structuredClone({ n, value }, { transfer: ask ? handed(value as object) : [] }) }); })();
      return;
    }
    const { job: at, keys } = job as MeshJob, points = new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 0]);
    for (const key of keys) queueMicrotask(() => this.onmessage({ data: { job: at, key, fieldMs: 0, meshMs: 0, digest: null,
      mesh: { positions: points.slice(), normals: points.slice(), wear: new Uint8Array(3), paint: new Uint8Array(24), worn: false, indices: new Uint32Array([0, 1, 2]) } } satisfies MeshAnswer }));
  }
}
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

async function forge(at = new THREE.Vector3(20, 1.6, 20)) {
  const { raw, store } = memory();
  vi.stubGlobal("Worker", Workers);
  // Signs are painted on a canvas that isn't one.
  const pen: object = new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 10 }) : () => pen), set: () => true });
  vi.stubGlobal("document", { baseURI: "https://forge.test/", createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => pen }) });
  vi.stubGlobal("localStorage", store);
  const kit = { scene: new THREE.Scene(), head: at, editView: (c: () => void) => c(), sign: () => new THREE.Sprite(), controls: { say() {}, add() {} }, sound() {}, note() {} };
  const f = new Forge(kit as never, normalize({ seed: 7, terrain: { heightMm: 0 } }));
  await f.build();
  f.view.active = false;
  f.follow(at, 0.01);
  const b = new Builder(f, kit as never, "Claude");
  // The page's own frames.
  const clock = setInterval(() => b.update(0.05), 1);
  let id = 0;
  return { f, b, raw, at, stop: () => { clearInterval(clock); b.gone(); }, build: (...steps: object[]) => b.run("build", { id: "b" + ++id, job: "a", steps }), back: () => b.run("take_back", { id: "t" + ++id, job: "a" }) };
}
const wall = (x: number, z = 0) => ({ do: "place", kind: "wall", set: { from: [x, z], to: [x + 3, z], y: 4 } });

it("puts a house up while somebody walks, to the words and hash the editor saves, and takes it back", async () => {
  const w = await forge(), before = await stateRoot({ ...w.f.recipe(), studio: studio() });
  w.f.exploring = true;
  for (const steps of house(0, 0, 4.06)) {
    const a = await w.build(...steps);
    expect(a, String(a.error)).toMatchObject({ ok: true, kept: true });
    expect(w.f.root).toBe(await stateRoot(w.f.recipe()));
    expect(w.raw.get("forge:last")).toBe(w.f.root);
  }
  expect(w.f.blockout.state).toBe(w.f.recipe().studio);
  expect(w.f.blockout.clear(3.9, 4.2, 2.5, 1.6)).toBe(false);
  expect(w.f.blockout.clear(12, 4.2, 12, 1.6)).toBe(true);
  expect([...w.b.landing.figures.keys()]).toEqual(expect.arrayContaining(["in place", "building", "things in place"]));
  expect(await w.back()).toMatchObject({ ok: true, stays: [] });
  expect(w.f.root).toBe(before);
  w.stop();
});

it("is one step of Undo for each command, and an Undo pressed meanwhile goes first", async () => {
  const w = await forge();
  await w.build(wall(0), wall(5));
  await w.f.change({ ...w.f.blockout.state, sun: 100 });
  const going = w.build(wall(0, 8));
  await w.f.undo();
  expect(await going).toMatchObject({ ok: true });
  expect(w.f.recipe().studio).toMatchObject({ sun: 195 });
  expect(w.f.recipe().studio!.blocks).toHaveLength(3);
  await w.f.undo();
  expect(w.f.recipe().studio!.blocks).toHaveLength(2);
  await w.f.redo();
  expect(w.f.recipe().studio!.blocks).toHaveLength(3);
  expect(w.f.root).toBe(await stateRoot(w.f.recipe()));
  w.stop();
});

it("never loses what the person changes by hand while something is prepared", async () => {
  const w = await forge(), place = vi.spyOn(w.b.landing, "place"), going = w.build(wall(0));
  await vi.waitFor(() => expect(place).toHaveBeenCalled());
  await w.f.change({ ...w.f.blockout.state, fill: 60 });
  expect(await going).toMatchObject({ ok: true });
  expect(w.f.recipe().studio).toMatchObject({ fill: 60 });
  expect(w.f.recipe().studio!.blocks).toHaveLength(1);
  w.stop();
});

it("never takes a change of theirs for its own", async () => {
  // Their change is shown while the page still works on the builder's, and that one is refused then.
  const w = made(), take = w.page.take.bind(w.page);
  let first = true;
  w.page.take = async (s) => { if (!first) return take(s); first = false; w.adam((t) => { t.sun = 90; }); return CHANGED; };
  expect(await w.build("a", [wall(0)])).toMatchObject({ ok: true });
  expect(w.state()).toMatchObject({ sun: 90 });
  expect(w.state().blocks).toHaveLength(1);
});

it("asks them to step back, waits, and then lands; or gives up with words", async () => {
  const w = await forge(new THREE.Vector3(1.5, 1.6, 0.5)), said: string[] = [], say = w.b.figure.say.bind(w.b.figure);
  w.b.figure.say = (words) => { said.push(words); say(words); };
  const going = w.build(wall(0));
  await vi.waitFor(() => expect(said).toEqual(["Step back a little, please."]));
  expect(w.f.recipe().studio?.blocks ?? []).toHaveLength(0);
  w.f.follow(new THREE.Vector3(1.5, 1.6, 6), 0.01);
  expect(await going).toMatchObject({ ok: true });
  expect(said.at(-1)).toBe("");
  w.f.follow(new THREE.Vector3(11.5, 1.6, 0.5), 0.01);
  expect(await w.build(wall(10))).toMatchObject({ ok: false, nothingChanged: true, error: expect.stringContaining("too near") });
  expect(w.f.recipe().studio!.blocks).toHaveLength(1);
  w.stop();
}, 20_000);

it("lets their own Undo through where they stand and with the piece chosen", async () => {
  const w = await forge();
  await w.build(wall(0));
  w.f.blockout.pick = { index: 0, light: false };
  w.f.follow(new THREE.Vector3(1.5, 1.6, 0.6), 0.01);
  await w.f.undo();
  expect(w.f.recipe().studio!.blocks).toHaveLength(0);
  await w.f.redo();
  expect(w.f.recipe().studio!.blocks).toHaveLength(1);
  w.stop();
});

it("doesn't close them in", async () => {
  const w = await forge(new THREE.Vector3(0, 1.6, 0)), side = (from: number[], to: number[]) => ({ do: "place", kind: "wall", set: { from, to, y: 4 } });
  const three = [side([-3, -3], [3, -3]), side([-3, 3], [3, 3]), side([-3, -3], [-3, 3])];
  expect(await w.build(...three)).toMatchObject({ ok: true });
  expect(await w.build(side([3, -3], [3, 3]))).toMatchObject({ ok: false, error: expect.stringContaining("close the person in") });
  w.stop();
});

/** A stage with pictures by hand and a clock of its own. */
function stage() {
  let now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  const patient = { ms: LANDING_MS, finish: false, off: false, asleep: () => patient.off };
  return { s: new RegionStage(new THREE.Scene(), {} as never, false, patient), patient, take: (ms: number) => { now += ms; } };
}
const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

it("works no longer than its limit in one picture, and not at all while the headset is off", async () => {
  const { s, patient, take } = stage(), per: number[] = [];
  let ms = 0;
  function* work() { for (let i = 0; i < 40; i++) { take(0.3); ms += 0.3; yield; } return "done"; }
  const going = s.assemble(work(), () => true);
  let ended = false;
  void going.then(() => { ended = true; });
  for (let i = 0; i < 100 && !ended; i++) {
    per.push(ms);
    ms = 0;
    if (i === 3) {
      patient.off = true;
      for (let k = 0; k < 10; k++) { s.frame(); await settle(); }
      expect(ms).toBe(0);
      patient.off = false;
    }
    take(14);
    s.frame();
    await settle();
  }
  expect(await going).toBe("done");
  // It looks at the clock after each step, so at most the last one goes over.
  expect(Math.max(...per)).toBeLessThan(LANDING_MS + 0.31);
  expect(per.length).toBeGreaterThanOrEqual(5);
});
