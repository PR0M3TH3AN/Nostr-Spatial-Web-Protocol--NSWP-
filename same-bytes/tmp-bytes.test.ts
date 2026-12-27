// Throwaway: everything that is stored, after each step, with the clock and the dice made up. Run on two heads, then compared. Never committed.
import { appendFileSync } from "node:fs";
import { afterAll, beforeEach, expect, test, vi } from "vitest";
const now = vi.hoisted(() => {
  let seed = 12345, t = 1_790_000_000_000;
  const next = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed >>> 0; }, real = Date.now;
  Object.defineProperty(globalThis.crypto, "getRandomValues", { value: (a: any) => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < b.length; i++) b[i] = next(); return a; }, configurable: true });
  Object.defineProperty(globalThis.crypto, "randomUUID", { value: () => { const h = Array.from({ length: 32 }, () => (next() & 15).toString(16)).join(""); return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join("-"); }, configurable: true });
  Math.random = () => next() / 2 ** 32;
  const D = Date;
  (globalThis as any).Date = class extends D { constructor(...a: any[]) { if (a.length) super(...(a as [any])); else super(t); } static now() { return t; } };
  return { on: (ms: number) => { t += ms; }, seed: (n: number) => { seed = n; }, real };
});
import * as THREE from "three";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { account, open, pubkey, signer, slotOf } from "./worlds-page.js";
const small = memory(), large = largeStore(), OUT = process.env.BYTES_OUT!;
vi.stubGlobal("localStorage", small.store); vi.stubGlobal("IDBKeyRange", large.IDBKeyRange); vi.stubGlobal("indexedDB", { open: () => large.indexedDB.open() });
const { newRecipe, normalize } = await import("../src/voxel/recipe.js"), { streamed } = await import("../src/streamed.js");
const rest = (ms = 150) => new Promise((r) => setTimeout(r, ms));
// FULL=1: the small store has no room left, as with a big world. Everything then goes to the large one.
const FILL = "forge:filler", fill = () => { if (process.env.FULL) small.raw.set(FILL, "x".repeat(760_000)); };
let steps = 0, most = 0;
async function dump(what: string) {
  await rest(250);
  const sort = (m: Map<string, unknown>) => [...m].filter(([k]) => k !== FILL).sort(([a], [b]) => (a < b ? -1 : 1));
  const inside = [...account.db.values()].map((e) => { const slot = slotOf(e); return [slot, account.read(slot)] as [string, unknown]; }).sort(([a], [b]) => (a < b ? -1 : 1));
  appendFileSync(OUT, JSON.stringify({ step: ++steps, what, small: sort(small.raw), large: sort(large.raw), account: inside, signed: account.signed }) + "\n");
  most = Math.max(most, large.raw.size);
  now.on(61_000); now.seed(1000 + steps);
}
beforeEach(() => { small.raw.clear(); large.raw.clear(); fill(); account.reset(); expect(streamed.open).toBe(false); vi.spyOn(console, "warn").mockImplementation(() => {}); });
afterAll(() => { expect(most > 0).toBe(!!process.env.FULL); appendFileSync(OUT, "end\n"); });

const strokes = (n: number) => normalize({ ...newRecipe(5), edits: Array.from({ length: n }, (_, i) => ({ id: i + 1, op: "dig" as const, pointsMm: [[(i + 1) * 1000, 0, 0]] as any, radiusMm: 1500 })) });
const flat = newRecipe(1), empty = normalize({ ...flat, terrain: { ...flat.terrain, heightMm: 0 } });
type Page = Awaited<ReturnType<typeof open>>;
const said = (p: Page) => p.f.keeping.said().line as string, there = async (p: Page) => { for (let i = 0; i < 400 && said(p) !== "In your account"; i++) await rest(20); expect(said(p)).toBe("In your account"); };
const listed = async (p: Page) => { for (let i = 0; i < 400 && !/(?:versions?|Nothing) in your account/.test(p.line()); i++) await rest(20); };
async function draw(page: Page, n: number) {
  const { device } = await import("../src/device.js"), { writeDrawing } = await import("../src/day-names.js"), recipe = strokes(n);
  await page.draw(recipe);
  await writeDrawing(device, page.f.prefix, page.root(), JSON.stringify(recipe), Date.now(), page.f.goesOnFrom());
}
// Each run says which source it really has: without this, a run of the old one once passed as the new one.
test("this run has the source it should", async () => { expect("olderSource" in await import("../src/streamed.js")).toBe(!!process.env.WAS); });
test("My Worlds: signed in", async () => {
  let page = await open(empty); await listed(page); await dump("opened");
  await page.draw(strokes(1)); await page.press("fg-as", "Harbor"); await there(page); await dump("saved as Harbor");
  await draw(page, 2); await dump("drawn");
  await draw(page, 3); await dump("drawn again");
  await page.press("fg-save"); await there(page); await dump("saved");
  await draw(page, 4); page = await open(empty, false, true); await listed(page); await dump("opened again, unsaved");
  if (page.f.startOffer.visible()) page.f.startOffer.go(); await rest(400); await dump("gone on");
  await draw(page, 5); await page.press("fg-save"); await there(page); await dump("saved after going on");
  await page.press("fg-as", "Cove"); await there(page); await dump("saved as Cove");
  await page.openWorld("Harbor"); await rest(400); await dump("opened Harbor");
  await draw(page, 6); await page.press("fg-save"); await there(page); await dump("Harbor saved");
}, 120_000);
test("My Worlds: a guest, who signs in", async () => {
  const page = await open(empty, true); await dump("guest opened");
  await draw(page, 1); await dump("guest drew");
  await page.press("fg-as", "Shed"); await rest(300); await dump("guest saved");
  await draw(page, 2); await page.press("fg-save"); await rest(300); await dump("guest saved again");
  page.signIn(); await listed(page); await rest(400); await dump("signed in");
  await draw(page, 3); await dump("drew signed in");
  await page.press("fg-save"); await rest(1500); await dump("saved signed in");
}, 120_000);
test("My Worlds: a world that has its names", async () => {
  const { inAccount, lastingWorld } = await import("../../../trials/forge-lasting.mjs" as string).catch(() => ({} as any));
  if (!lastingWorld) throw Error("no made-up world with names");
  const w = await lastingWorld("Hills"); await inAccount({ write: account.write, read: (slot: string) => { const data = account.read(slot); return data && { data }; } }, w, { edits: "none" });
  await dump("in the account");
  const page = await open(empty); await listed(page); await dump("listed");
  await page.openWorld("Hills"); await rest(800); await dump("opened");
  const r = page.f.recipe(), next = normalize({ ...r, edits: [...r.edits, { id: (r.edits.at(-1)?.id ?? 0) + 1, op: "dig", radiusMm: 1500, pointsMm: [[9000, 0, 3000]] }] });
  const { device } = await import("../src/device.js"), { writeDrawing } = await import("../src/day-names.js");
  await page.draw(next); await writeDrawing(device, page.f.prefix, page.root(), JSON.stringify(next), Date.now(), page.f.goesOnFrom()); await dump("drawn");
  await page.press("fg-save"); await rest(1500); await dump("saved");
}, 120_000);

// The editor's own writes, with its workers in the same thread.
test("the editor: a stroke, settings, Undo, Redo, another size, and what an agent builds", async () => {
  vi.resetModules();
  const { Builder } = await import("../src/builder.js"), { Forge } = await import("../src/forge.js"), { handed, land, wayAgain } = await import("../src/landing-job.js"), { house } = await import("../src/watch-house.js");
  class Workers {
    onmessage!: (event: { data: unknown }) => void;
    constructor(private url: URL) {}
    terminate() {}
    postMessage(job: any) {
      if (String(this.url).includes("release-worker")) { const { n, land: ask, way } = structuredClone(job); void (async () => { const value = ask ? await land(ask) : wayAgain(way); this.onmessage({ data: structuredClone({ n, value }, { transfer: ask ? handed(value as object) : [] }) }); })(); return; }
      const { job: at, keys } = job, points = new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 0]);
      for (const key of keys ?? []) queueMicrotask(() => this.onmessage({ data: { job: at, key, fieldMs: 0, meshMs: 0, digest: null, mesh: { positions: points.slice(), normals: points.slice(), wear: new Uint8Array(3), paint: new Uint8Array(24), worn: false, indices: new Uint32Array([0, 1, 2]) } } }));
    }
  }
  vi.stubGlobal("Worker", Workers);
  vi.stubGlobal("window", { history: { state: null, replaceState() {} }, addEventListener() {}, removeEventListener() {} });
  const pen: object = new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 10 }) : () => pen), set: () => true });
  vi.stubGlobal("document", { baseURI: "https://forge.test/", addEventListener() {}, removeEventListener() {}, createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => pen }) });
  const at = new THREE.Vector3(20, 1.6, 20), kit = { scene: new THREE.Scene(), head: at, editView: (c: () => void) => c(), sign: () => new THREE.Sprite(), controls: { say() {}, add() {} }, sound() {}, note() {} };
  const f: any = new Forge(kit as never, normalize({ seed: 7, terrain: { heightMm: 0 }, boundsMm: newRecipe(7, 64).boundsMm }));
  await f.build(); f.view.active = false; f.follow(at, 0.01);
  f.goesOnFrom = () => ({ world: "c".repeat(24), root: "d".repeat(64), parent: null, at: 1 });
  const b = new Builder(f, kit as never, "Claude"), clock = setInterval(() => b.update(0.05), 1);
  await dump("editor opened");
  const r = { ...f.recipe(), edits: [{ id: 1, op: "dig", radiusMm: 1500, pointsMm: [[4000, 0, 8000]] }] };
  expect(await f.replace(r, r.edits, [], "commit")).toBe(true); f.requested = 1; await dump("stroke");
  await f.change({ ...f.blockout.state, sun: 100 }); await dump("sun");
  await f.change({ ...f.blockout.state, fill: 60 }); await dump("fill");
  await f.undo(); await dump("undo"); await f.redo(); await dump("redo");
  f.exploring = true; let n = 0;
  for (const s of house(0, 0, 4.06).slice(0, 3)) { expect(await b.run("build", { id: "b" + ++n, job: "a", steps: s })).toMatchObject({ ok: true }); await dump("landed " + n); }
  f.exploring = false; await f.undo(); await dump("agent's taken back");
  large.refuse = () => true; await f.change({ ...f.blockout.state, sun: 110 }); await dump("no room");
  large.refuse = () => false; await f.change({ ...f.blockout.state, sun: 120 }); await dump("room again");
  expect(await f.resizeMap(320)).not.toBe(false); await dump("another size");
  clearInterval(clock);
}, 120_000);
