// Two Forges in one co-op session (two-forges.ts): what one of them places stands at the other.
import { expect, it, vi } from "vitest";
import * as T from "three";
import { room } from "nswp-sdk";
import type { Model } from "../src/studio-model.js";
import { bursts } from "../src/fx-data.js";

vi.hoisted(() => { vi.stubGlobal("__forgeLibrary", true); vi.stubGlobal("__treeGenWrite", true); vi.stubGlobal("__forgeCast", true); });
vi.mock("../src/character-level-render.js", () => ({ ChrLevelRender: class {
  browse() {} leaveShelf() {} clear() {} request() {} update() {} thumbnail() {} blocked() {} stats() {} ready() { return true; } pins() { return []; } at() {}
} }));
const { friend, me, page, together } = await import("./two-forges.js"), { SAYS } = await import("../src/coop.js"), { pieces } = await import("../src/library-models.js");
const { assetId } = await import("../src/studio-assets.js"), { blank } = await import("../src/studio-tree.js");

it("places each of the ready pieces at both, whoever of the two puts it down", async () => {
  const { a, b, beat } = await together(), hashes: string[] = [];
  for (const [i, p] of pieces().entries()) {
    const model = await p.load();
    (i % 2 ? b : a).put(model, p.scale, i * 4);
    hashes.push(assetId(model));
    await beat(5);
    expect([p.id, a.kinds(), b.kinds()]).toEqual([p.id, hashes, hashes]);
  }
  expect(a.f.root).toBe(b.f.root);
});

it("carries a model whose parts are painted, too", async () => {
  const { a, b, beat } = await together(), model = blank();
  model.parts[0]!.stamp = [bursts[0], 0, 500, 0, -1];
  a.put(model); await beat(5);
  expect(b.f.blockout.state.models?.[0]!.model).toEqual(model);
  expect(a.f.root).toBe(b.f.root);
});

it.each(["host", "guest"])("takes a new kind of plant in hand at the first press, with the Library open all the while (%s)", async (who) => {
  const { a, b, beat } = await together(), { f } = who === "host" ? a : b, plants: string[] = [];
  const { treeTools } = await import("../src/tree-tools.js"), { catalog } = await import("../src/library-list.js"), { Library } = await import("../src/library-panel.js");
  const change = async (edit: (s: typeof f.blockout.state) => void) => { const s = structuredClone(f.blockout.state); edit(s); await f.change(s); };
  const tools = treeTools(f, () => {}, (() => {}) as never, change as never, (k) => plants.push(k), () => {}, () => {}, () => {})!;
  const library = f.library = new Library(f, { controls: { add() {} } } as never, [], () => false, tools);
  library.active = true;
  const card = catalog(f.blockout.state, true).find((c) => c.plant?.family === "tree" && !c.plant.kind)!;
  let done: boolean | undefined;
  void tools.fromLibrary(card.plant!).then((v) => { done = v; });
  for (let i = 0; i < 8 && done === undefined; i++) { library.frame(false); await beat(1); }
  library.frame(false);
  expect([done, plants.length, library.active]).toEqual([true, 1, true]);
  await beat();
  expect(Object.keys(a.f.blockout.state.paint!.garden!)).toEqual(plants);
  expect(b.f.blockout.state.paint!.garden).toEqual(a.f.blockout.state.paint!.garden);
});

it("says who has to reload where a page doesn't know such a model yet, and places it once it does", async () => {
  let reads: number[] | undefined = [47, 48, 49];
  const { a, b, beat } = await together(() => reads), table = await pieces().find((p) => p.id === "table")!.load();
  a.put(table, 230); await beat();
  expect(a.said.at(-1)).toBe("Ben · bbbbbb needs to reload first. Your change is kept, and goes in after that.");
  expect([a.kinds(), b.kinds()]).toEqual([[], []]);
  // A lantern is known to every page.
  a.put(await pieces().find((p) => p.id === "lantern")!.load(), 100, 5); await beat(5);
  expect([a.kinds().length, b.kinds().length]).toEqual([1, 1]);
  reads = SAYS; await beat(6);
  expect(a.kinds()).toContain(assetId(table));
  expect(b.kinds()).toEqual(a.kinds());
});

it.each(["they reload", "co-op ends"])("puts in all three copies of a new model that waited, each with its paint and its physics, once %s", async (how) => {
  let reads: number[] | undefined = [47, 48, 49];
  const { a, b, beat } = await together(() => reads), loose = blank(), painted = blank();
  loose.parts[0]!.name = "Loose block";
  loose.parts[0]!.stamp = painted.parts[0]!.stamp = [bursts[0], 0, 500, 0, -1];
  // The table is new to them; so is the painted one, which brings its paint along, and the block one can push.
  const table = await pieces().find((p) => p.id === "table")!.load(), press = (m: Model, x: number) => { a.f.placeModel(m, 0, 100, m === loose); a.f.begin(new T.Vector3(x, 4, 0), "mouse"); a.f.placing = undefined; };
  for (const [i, m] of [table, painted, loose].entries()) for (const x of [0, 2, 4]) { press(m, x + 10 * (i - 1)); await beat(1); }
  expect([a.kinds(), a.f.team!.waits]).toEqual([[], true]);
  if (how === "they reload") reads = SAYS; else a.act("team-leave");
  await beat(24);
  const s = a.f.blockout.state;
  expect(s.models!.map((m) => [m.hash, m.poses.map((p) => p.x)])).toEqual([[assetId(table), [-10000, -8000, -6000]], [assetId(painted), [0, 2000, 4000]], [assetId(loose), [10000, 12000, 14000]]]);
  const on = (m: Model, what: "studioFace" | "studioBody") => s.effects!.flatMap((e) => (e[what]?.hash === assetId(m) ? [e[what]!.copy] : []));
  expect([on(painted, "studioFace"), on(loose, "studioFace"), on(loose, "studioBody"), s.effects!.length]).toEqual([[0, 1, 2], [0, 1, 2], [0, 1, 2], 9]);
  expect(a.f.team!.waits).toBe(false);
  if (how === "they reload") expect(b.f.root).toBe(a.f.root);
});

it("says that there are too many copies, not that the model is too large, once they no longer fit in one change", async () => {
  const { a, beat } = await together(), seat = await pieces()[0]!.load(), hash = assetId(seat);
  const row = (n: number) => ({ ...a.f.blockout.state, models: [{ hash, model: seat, poses: Array.from({ length: n }, (_, i) => ({ x: -31000 + 900 * i, y: 4000, z: -20111, yaw: 100, scale: 100 })) }] });
  await a.f.change(row(1)); await beat(5);
  await a.f.change(row(64)); await beat(2);
  expect(a.said.at(-1)).toBe("There are too many of this model to change while you build together. End co-op first.");
  expect(a.f.blockout.state.models![0]!.poses).toHaveLength(1);
});

it("names the host where the older page is theirs", async () => {
  const { b, beat } = await together(() => undefined, true);
  b.put(await pieces()[0]!.load(), 230); await beat();
  expect(b.said.at(-1)).toBe("Ada · aaaaaa needs to reload first. Your change is kept, and goes in after that.");
  expect(b.kinds()).toEqual([]);
});

it("says that it reads the larger models, and holds one back while somebody's page doesn't", async () => {
  expect(SAYS).toContain(35);
  let reads = SAYS.filter((n) => n !== 35);
  const { a, b, beat } = await together(() => reads), wide = blank();
  wide.parts[0]!.width = 2000;
  const big = () => ({ ...a.f.blockout.state, models: [{ hash: assetId(wide), model: wide, poses: [{ x: 0, y: 4000, z: 0, yaw: 0, scale: 100 }] }] });
  await a.f.change(big()); await beat();
  expect(a.said.at(-1)).toBe("Ben · bbbbbb needs to reload first. Your change is kept, and goes in after that.");
  expect(a.kinds()).toEqual([]);
  reads = SAYS; await beat(6);
  expect([a.kinds(), b.kinds()]).toEqual([[assetId(wide)], [assetId(wide)]]);
  expect(a.f.recipe().format).toBe(35);
});

it("lets nobody in who can't read the larger models that came in since", async () => {
  const lines: Line[] = [], a = await page(me, lines), b = await page(friend, lines, () => SAYS.filter((n) => n !== 35)), join = vi.spyOn(room, "join"), wide = blank();
  wide.parts[0]!.width = 2000;
  const beat = async () => { vi.advanceTimersByTime(1500); for (let k = 0; k < 25; k++) await new Promise((r) => setTimeout(r, 1)); };
  join.mockImplementation(a.join as never); await a.act("team-host"); await beat();
  await a.f.change({ ...a.f.blockout.state, models: [{ hash: assetId(wide), model: wide, poses: [{ x: 0, y: 4000, z: 0, yaw: 0, scale: 100 }] }] }); await beat(); await beat();
  expect(a.kinds()).toHaveLength(1);
  const session = join.mock.calls[0]![0]!.name!.slice(6);
  join.mockImplementation(b.join as never); await b.act("team-connect", "https://forge.test/#forge-invite=" + session + "." + me); await beat();
  await a.act("team-allow-0"); await beat();
  expect(a.said.at(-1)).toBe("Ben · bbbbbb needs to reload first.");
});

it("two people place characters, change them and take them away, and each sees the same", async () => {
  const { a, b, beat } = await together(), { ChrLevel } = await import("../src/character-level.js");
  const tools = [a, b].map(({ f }) => {
    const rows = new Map<string, { act(v?: string): unknown }>(), cast = f.cast = new ChrLevel(f.kit, f);
    cast.actions((r) => rows.set(r.id, r));
    const done = async (work: unknown) => { let over = false; void Promise.resolve(work).then(() => { over = true; }); for (let i = 0; i < 12 && !over; i++) await beat(1); expect(over).toBe(true); await beat(2); };
    return { cast, done, act: (id: string, v?: string) => done(rows.get("fg-cast-" + id)!.act(v)),
      async put(who: "dog" | "mara", x: number) {
        expect(cast.chooseCard(who)).toBe(true);
        await vi.waitFor(() => expect(cast.stats().ready).toBe(true));
        expect(cast.begin(new T.Vector3(x, 4, -4))).toBe(true);
        cast.extend(new T.Vector3(x + 3, 4, -4)); await done(cast.end());
      } };
  });
  const [host, guest] = tools as [typeof tools[0], typeof tools[0]], said = () => [a.said.splice(0), b.said.splice(0)].flat(), there = () => {
    const [x, y] = [a, b].map((p) => (p.f.recipe().studio!.cast ?? []).map((c) => [c.who, c.x, c.turn, c.size, c.mode]));
    expect(y).toEqual(x); return x;
  };
  await host.put("dog", -6);
  expect(there()).toEqual([["dog", -6000, 90, 100, "roam"]]);
  await guest.put("mara", 6);
  expect(there()).toEqual([["dog", -6000, 90, 100, "roam"], ["mara", 6000, 90, 100, "stay"]]);
  // Whoever put it down has it chosen, and the other one goes on with their own.
  expect([host, guest].map((t) => t.cast.stats().characters.find((c) => c.id === t.cast.stats().selected)?.who)).toEqual(["dog", "mara"]);
  await guest.act("size", "20"); await guest.act("mode-roam"); await host.act("mode-stay");
  expect(there()).toEqual([["dog", -6000, 90, 100, "stay"], ["mara", 6000, 90, 150, "roam"]]);
  // It follows only the one who asked it to.
  await guest.act("mode-follow");
  const mara = a.f.recipe().studio!.cast![1]!.id;
  expect([host.cast.followed(mara), guest.cast.followed(mara)]).toEqual([false, true]);
  // Each hears of their own, and of nothing else.
  expect(said()).toEqual(["Dog placed · Drag to move.", "Mara placed · Drag to move."]);
  await host.act("remove");
  expect(there()).toEqual([["mara", 6000, 90, 150, "follow"]]);
  expect(a.f.root).toBe(b.f.root);
});

it("whoever deletes one that speaks is told what goes along, both lose the same words, and Undo gives them back to both", async () => {
  const { cast, lab, people, MARLOW } = await import("./lab-scene.js"), { studio: empty } = await import("../src/voxel/studio.js"), { ChrLevel } = await import("../src/character-level.js"), { a, b, beat } = await together();
  const rows = new Map<string, { act(v?: string): unknown }>(), tool = b.f.cast = new ChrLevel(b.f.kit, b.f); tool.actions((r) => rows.set(r.id, r));
  const settle = async (work: unknown) => { let over = false; void Promise.resolve(work).then(() => { over = true; }); for (let i = 0; i < 12 && !over; i++) await beat(1); expect(over).toBe(true); await beat(2); };
  const told = () => [a, b].map(({ f }) => { const s = f.recipe().studio!; return [s.cast ?? [], s.scenes ?? [], s.people ?? []]; });
  await settle(a.f.change({ ...empty(), ...a.f.recipe().studio, cast, scenes: [lab], people }));
  expect(told()).toEqual([[cast, [lab], people], [cast, [lab], people]]);
  tool.open(); (tool as any).select(MARLOW); b.said.length = 0;
  await settle(rows.get("fg-cast-remove")!.act());
  expect(b.said).toContain("Marlow and 2 lines deleted. Undo brings them back.");
  const [x, y] = told(); expect(y).toEqual(x); expect(x).toMatchObject([[cast[0]], [{ lines: [{ id: 1 }, { id: 4 }] }], [people[0]]]);
  // As it says.
  await settle(b.f.undo());
  expect(told()).toEqual([[cast, [lab], people], [cast, [lab], people]]);
});
