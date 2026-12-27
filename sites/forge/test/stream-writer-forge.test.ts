// The editor's own ways to finish a change, each with its edit in the same write as the drawing (forge.ts, stream-writer.ts): by
// hand, by Undo and Redo, by another size, and by an agent whose pieces land while somebody walks. After each of them the version
// with the edits on this device is the very world on screen.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";

const small = memory(), large = largeStore();
vi.stubGlobal("localStorage", small.store);
vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
vi.stubGlobal("indexedDB", large.indexedDB);
const { Builder } = await import("../src/builder.js"), { Forge } = await import("../src/forge.js"), { handed, land, wayAgain } = await import("../src/landing-job.js"), { house } = await import("../src/watch-house.js");
const { newRecipe, normalize, stateRoot } = await import("../src/voxel/recipe.js"), { device } = await import("../src/device.js"), { streamed } = await import("../src/streamed.js");
const { Writer } = await import("../src/stream-writer.js"), { Lasting, newest } = await import("../src/stream-open.js"), { deviceEdits } = await import("../src/stream-device.js"), { drawnFrom } = await import("../src/day-names.js");
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";

// Its workers in the same thread.
class Workers {
  onmessage!: (event: { data: unknown }) => void;
  constructor(private url: URL) {}
  terminate() {}
  postMessage(job: never) {
    if (String(this.url).includes("release-worker")) {
      const { n, land: ask, way } = structuredClone(job) as { n: number; land?: Parameters<typeof land>[0]; way?: Parameters<typeof wayAgain>[0] };
      void (async () => { const value = ask ? await land(ask) : wayAgain(way!); this.onmessage({ data: structuredClone({ n, value }, { transfer: ask ? handed(value as object) : [] }) }); })();
      return;
    }
    const { job: at, keys } = job as MeshJob, points = new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 0]);
    for (const key of keys ?? []) queueMicrotask(() => this.onmessage({ data: { job: at, key, fieldMs: 0, meshMs: 0, digest: null,
      mesh: { positions: points.slice(), normals: points.slice(), wear: new Uint8Array(3), paint: new Uint8Array(24), worn: false, indices: new Uint32Array([0, 1, 2]) } } satisfies MeshAnswer }));
  }
}
const world = "c".repeat(24), clocks = new Set<ReturnType<typeof setInterval>>();
beforeEach(() => { small.raw.clear(); large.raw.clear(); large.refuse = () => false; });
afterEach(() => { for (const c of clocks) clearInterval(c); clocks.clear(); vi.restoreAllMocks(); streamed.open = false; });

/** A Forge with a world of its own open, kept with its names. */
async function forge(on = true) {
  streamed.open = on;
  vi.stubGlobal("Worker", Workers);
  const pen: object = new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 10 }) : () => pen), set: () => true });
  vi.stubGlobal("document", { baseURI: "https://forge.test/", createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => pen }) });
  const at = new THREE.Vector3(20, 1.6, 20), kit = { scene: new THREE.Scene(), head: at, editView: (c: () => void) => c(), sign: () => new THREE.Sprite(), controls: { say() {}, add() {} }, sound() {}, note() {} };
  const f = new Forge(kit as never, normalize({ seed: 7, terrain: { heightMm: 0 }, boundsMm: newRecipe(7, 64).boundsMm }));
  await f.build();
  f.view.active = false;
  f.follow(at, 0.01);
  const b = new Builder(f, kit as never, "Claude"), clock = setInterval(() => b.update(0.05), 1);
  clocks.add(clock);
  const version = f.recipe(), names = await Lasting.open(version, undefined, { name: "You", kind: "person" }, true, world), made = names.table(version), root = f.root!, writer = new Writer();
  const saved = await Lasting.open(version, made, { name: "You", kind: "person" }, true);
  writer.goOn(saved, null, world, saved.on, made);
  f.goesOnFrom = () => { const knew = writer.knew(world); return { world, root, parent: null, at: 1, ...(knew ? { knew } : {}) }; };
  f.beside = (r, by) => writer.change(r, null, world, by);
  let id = 0;
  const edits = () => deviceEdits(null, world, made), text = (k: string) => large.raw.get(k) ?? small.raw.get(k);
  return { f, b, edits, text, build: (...steps: object[]) => b.run("build", { id: "b" + ++id, job: "a", steps }),
    /** What this device would open: the version with its edits. It is what is on screen, and the last drawing is that one too. */
    async whole() {
      const all = await edits(), got = await newest({ recipe: version, made }, all);
      expect(got && (await stateRoot(got.recipe))).toBe(f.root);
      expect(text("forge:last")).toBe(f.root);
      expect(drawnFrom(text("forge:begun") as string, f.root!)!.knew).toEqual(Object.fromEntries([...new Set(all.map((e) => e.by))].map((by) => [by, Math.max(...all.filter((e) => e.by === by).map((e) => Number(e.n.split("-")[1])))])));
      return all.sort((a, b) => a.t! - b.t!);
    } };
}
const wall = (x: number, z = 0) => ({ do: "place", kind: "wall", set: { from: [x, z], to: [x + 3, z], y: 4 } });
const dig = (n: number) => ({ id: n, op: "dig" as const, radiusMm: 1500, pointsMm: [[n * 4000, 0, 8000]] as [number, number, number][] });

it("a stroke, a setting, Undo, Redo and another size are each one edit, in one write with the drawing", async () => {
  const { f, whole } = await forge(), write = vi.spyOn(device, "write"), keep = vi.spyOn(device, "keep");
  // The made-up worker cuts no ground, so the stroke is handed in where a finished one is taken up.
  const r = { ...f.recipe(), edits: [dig(1)] };
  expect(await (f as any).replace(r, r.edits, [], "commit")).toBe(true);
  (f as any).requested = 1;
  await f.change({ ...f.blockout.state, sun: 100 });
  await f.change({ ...f.blockout.state, fill: 60 });
  const made = (await whole()).length;
  await f.undo();
  expect(await whole()).toHaveLength(made + 1);
  await f.redo();
  expect(await whole()).toHaveLength(made + 2);
  expect(await f.resizeMap(320)).not.toBe(false);
  const all = await whole();
  expect(all).toHaveLength(made + 3);
  expect(all[0]!.steps.map((s) => s.slice(0, 2))).toEqual([["add", "stroke"]]);
  // As many writes as changes, each with the drawing in it.
  expect(keep).not.toHaveBeenCalled();
  const each = write.mock.calls.map(([, all]) => all.map(([k]) => k.split(":")[0]));
  expect(each.filter((k) => k.includes("forge-edits"))).toHaveLength(all.length);
  expect(each.every((k) => k.includes("forge"))).toBe(true);
}, 60_000);

it("what an agent builds while they walk is the agent's edit, and the world it stands in opens again", async () => {
  const { f, whole, build } = await forge();
  f.exploring = true;
  for (const steps of house(0, 0, 4.06).slice(0, 3)) expect(await build(...steps)).toMatchObject({ ok: true, kept: true });
  await f.change({ ...f.blockout.state, fill: 60 });
  await build(wall(12, 12));
  const all = await whole();
  expect(all.map((e) => e.who!.name)).toEqual(["Claude", "Claude", "Claude", "You", "Claude"]);
  expect(new Set(all.map((e) => e.by)).size).toBe(2);
}, 60_000);

it("drawn on before a landing was written: the later one is kept, with both in it, and nothing takes it back", async () => {
  const { f, whole, build } = await forge(), real = device.write.bind(device);
  // It landed, and is about to be written: just then their own change is on its way.
  let own: Promise<unknown> | undefined;
  const landing = (f as any).landing, write = landing.site.write;
  landing.site.write = async (root: string, text: string) => { own = f.change({ ...f.blockout.state, sun: 100 }); await vi.waitFor(() => expect(busy).toBe(true)); const late = write(root, text); go(); return late; };
  let busy = false, go = () => {};
  const held = new Promise<void>((r) => { go = r; });
  const slow = vi.spyOn(device, "write").mockImplementation(async (...a) => { busy = true; await held; return real(...a); });
  expect(await build(wall(0))).toMatchObject({ ok: true, kept: true });
  await own;
  expect(slow).toHaveBeenCalledTimes(1);
  expect(f.recipe().studio).toMatchObject({ sun: 100 });
  expect(f.recipe().studio!.blocks).toHaveLength(1);
  await whole();
  // And where theirs is on screen already.
  landing.site.write = async (root: string, text: string) => { await f.change({ ...f.blockout.state, sun: 110 }); return write(root, text); };
  await build(wall(5));
  expect(f.recipe().studio).toMatchObject({ sun: 110 });
  expect(f.recipe().studio!.blocks).toHaveLength(2);
  await whole();
}, 60_000);

it("no room: it is said in the words there are, it stays on the page, and goes along with the next", async () => {
  const { f, whole, build, text } = await forge();
  await f.change({ ...f.blockout.state, sun: 100 });
  const before = new Map(large.raw), told = vi.spyOn(f, "warning");
  large.refuse = () => true;
  await f.change({ ...f.blockout.state, sun: 110 });
  expect([f.unwritten, told.mock.calls.map(([w]) => w)]).toEqual([true, ["This device couldn't keep your last changes."]]);
  expect(await build(wall(0))).toMatchObject({ ok: true, kept: false });
  expect([large.raw, text("forge:last") === f.root]).toEqual([before, false]);
  large.refuse = () => false;
  await f.change({ ...f.blockout.state, sun: 120 });
  expect(f.unwritten).toBe(false);
  expect((await whole()).map((e) => e.who!.name)).toEqual(["You", "You", "Claude", "You"]);
}, 60_000);

it("shut, a landing and a change are written as ever", async () => {
  const { f, build, edits, text } = await forge(false);
  await f.change({ ...f.blockout.state, sun: 100 });
  expect(await build(wall(0))).toMatchObject({ ok: true, kept: true });
  expect([await edits(), [...large.raw.keys()].filter((k) => !k.startsWith("forge:")), text("forge:last")]).toEqual([[], [], f.root]);
}, 60_000);
