// A version on its way into the person's own folder (stream-outbox.ts), and every way it can go wrong there: it is told to be
// saved only when the folder gives it back, the very bytes stay on the device until then, and nothing goes over another's work.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { madeUpFolder } from "./own-folder.js";
import { stampOf, type Made } from "../src/lasting-table.js";
import { Outbox, type Handed, type Version } from "../src/stream-outbox.js";
import { Files } from "../src/stream-own.js";
import { Lasting } from "../src/stream-state.js";
import { streamed } from "../src/streamed.js";
import { newRecipe, normalize, type Recipe } from "../src/voxel/recipe.js";
import type { EditRecord } from "../src/workshop-records.js";

const world = "b".repeat(24), who = "c".repeat(64), folder = madeUpFolder(), here = new Map<string, string>();
const store = {
  full: false, body: async (k: string) => here.get(k) ?? null, drop: async (all: string[]) => { for (const k of all) here.delete(k); },
  async keep(all: [string, string][]) { if (store.full) throw Error("Full."); for (const [k, v] of all) here.set(k, v); },
};
const strokes = (n: number): Recipe => normalize({ ...newRecipe(7), edits: Array.from({ length: n }, (_, i) => ({ id: i + 1, op: "add" as const, radiusMm: 3000, pointsMm: [[((i * 7919) % 59) * 1000 - 29000, 4000, ((i * 104729) % 57) * 1000 - 28000]] as [number, number, number][] })) });
/** A page: it knows nothing of what another had read. */
const page = () => new Outbox(() => folder.own, new Files(() => folder.own), store, who);
/** Somebody builds on, stroke by stroke. */
async function builder(name = "You") {
  const names = await Lasting.open(strokes(0), undefined, { name, kind: "person" }, true, world), edits: EditRecord[] = [];
  let on = "";
  return {
    edits,
    async at(n: number): Promise<Version & { made: Made }> {
      const recipe = strokes(n), edit = names.change(recipe, on || "0".repeat(64)), made = names.table(recipe);
      if (edit) edits.push(edit);
      on = await stampOf(recipe, made);
      names.saved(on, recipe, made);
      return { world, recipe, made, edits: [...edits], info: { name: "Hills", date: 1000 + n, thumb: "A".repeat(192), parent: null } };
    },
  };
}
/** What another device would open now. */
const there = async () => { const files = new Files(() => folder.own), front = await files.newest(world); return front && (await files.open(front)).recipe.edits.length; };
const isSaved = (h: Handed) => h.is === "saved";
beforeEach(() => { folder.reset(); folder.yes = true; here.clear(); store.full = false; streamed.open = true; vi.spyOn(console, "warn").mockImplementation(() => {}); });
afterEach(() => { streamed.open = false; vi.restoreAllMocks(); });

test("each save is one small file made from the one before, and another device opens all of it", async () => {
  const b = await builder(), one = page();
  for (const [i, n] of [400, 401, 402].entries()) {
    expect(isSaved(await one.send(await b.at(n)))).toBe(true);
    expect(await there()).toBe(n);
    const put = folder.puts[i]!;
    expect([put.key, put.name, put.base, put.open]).toEqual([world, "Hills", i ? folder.worlds.get(world)!.versions[1]!.file : undefined, put.base]);
  }
  expect(folder.puts).toHaveLength(3);
  // Half of the first file is the way there, which no later one needs: the second is whole again. From then on only the part with the new stroke goes.
  expect([folder.puts[1]!.uses, folder.puts[2]!.uses]).toEqual([undefined, [folder.worlds.get(world)!.versions[1]!.file]]);
  expect(folder.puts[2]!.bytes.length).toBeLessThan(folder.puts[1]!.bytes.length / 2);
  expect(here.size).toBe(0);
});
test("forty saves on: never more earlier files than a version may name, and it opens whole", async () => {
  const b = await builder(), one = page();
  for (let n = 1; n <= 40; n++) expect(isSaved(await one.send(await b.at(n * 5)))).toBe(true);
  expect(Math.max(...folder.puts.map((p) => p.uses?.length ?? 0))).toBeLessThanOrEqual(40);
  expect(await there()).toBe(200);
}, 60_000);
test("no yes for the folder: nothing goes there, and nothing is asked", async () => {
  folder.yes = false;
  expect(await page().send(await (await builder()).at(1))).toEqual({ is: "no" });
  expect(folder.asked).toEqual([]);
});
test("shut, it writes nothing", async () => {
  const v = await (await builder()).at(1);
  streamed.open = false;
  await expect(page().send(v)).rejects.toThrow("aren't written");
  expect(folder.asked).toEqual([]);
});
for (const [what, says, want] of [
  ["no answer", { is: "unknown" }, { is: "wait", why: "silent" }], ["no server answers", { is: "refused", why: "unreachable" }, { is: "wait", why: "silent" }],
  ["it can't be told whether it is there", { is: "refused", why: "unclear" }, { is: "wait", why: "silent" }], ["the page isn't sure", { is: "refused", why: "unanswered" }, { is: "wait", why: "silent" }],
  ["storage full", { is: "refused", why: "full", room: { used: 5e6, of: 5e6 } }, { is: "full" }], ["all folders full", { is: "refused", why: "folders-full" }, { is: "full" }],
  ["the day's files used up", { is: "refused", why: "too-many-today", after: 3600 }, { is: "wait", why: "today", after: expect.any(Number) }], ["too quick", { is: "refused", why: "slow", after: 20 }, { is: "wait", why: "busy", after: expect.any(Number) }],
  ["their yes taken back", { is: "refused", why: "not-allowed" }, { is: "no" }], ["signed out", { is: "refused", why: "signed-out" }, { is: "no" }],
] as const)
  test(what + ": the very bytes stay on this device, and the next page sends them, and what came after, once each", async () => {
    const b = await builder(), v = await b.at(3), one = page();
    folder.instead = (w) => (w.startsWith("put:") ? says : undefined);
    expect(await one.send(v)).toEqual(want);
    expect([...here.keys()]).toEqual(["forge-file:" + who + ":" + world]);
    const bytes = JSON.parse([...here.values()][0]!).sha256;
    folder.instead = () => undefined;
    expect(isSaved(await page().send(await b.at(4)))).toBe(true);
    expect(folder.worlds.get(world)!.versions.map((x) => x.sha256)[1]).toBe(bytes);
    expect([folder.puts.length, await there(), here.size]).toEqual([2, 4, 0]);
  });
test("the answer got lost after it was saved: the same file again, and it is there once", async () => {
  const b = await builder(), v = await b.at(3);
  folder.instead = (w) => (w.startsWith("put:") ? { is: "unknown", late: true } : undefined);
  expect((await page().send(v)).is).toBe("wait");
  folder.instead = () => undefined;
  expect(isSaved(await page().send(v))).toBe(true);
  expect([folder.puts.length, folder.worlds.get(world)!.versions.length, here.size]).toEqual([1, 1, 0]);
});
test("saved, but on no list yet: that isn't told as saved, and the file stays until it is", async () => {
  const v = await (await builder()).at(3);
  folder.listed = false;
  expect(await page().send(v)).toEqual({ is: "wait", why: "busy" });
  expect(here.size).toBe(1);
  folder.listed = true;
  expect(isSaved(await page().send(v))).toBe(true);
  expect([folder.puts.length, here.size]).toEqual([1, 0]);
});
test("it is said to be saved, and can't be read back: it stays on this device", async () => {
  const v = await (await builder()).at(3);
  let put = false;
  folder.instead = (w) => { if (w.startsWith("put:")) put = true; return put && w.startsWith("list:") ? { is: "unknown" } : undefined; };
  expect(await page().send(v)).toEqual({ is: "wait", why: "silent" });
  expect(here.size).toBe(1);
});
test("two devices at once: the second one is told, and nothing of either is gone", async () => {
  const b = await builder(), one = page();
  await one.send(await b.at(2));
  const ada = await builder("Ada"), theirs = await ada.at(5), n = folder.puts.length;
  expect(await page().send(theirs)).toEqual({ is: "newer" });
  expect(folder.puts).toHaveLength(n);
  // In the very moment between the look and the file.
  const mine = await b.at(3);
  folder.instead = (w) => (w.startsWith("put:") ? { is: "refused", why: "newer" } : undefined);
  expect(await one.send(mine)).toEqual({ is: "newer" });
  folder.instead = () => undefined;
  expect([await there(), here.size]).toEqual([2, 0]);
});
test("an earlier file is gone: it goes whole, and needs none", async () => {
  const b = await builder(), one = page();
  await one.send(await b.at(400));
  folder.instead = (w) => (w.startsWith("put:") && folder.asked.filter((a) => a.startsWith("put:")).length === 2 ? { is: "refused", why: "missing", files: ["x"] } : undefined);
  expect(isSaved(await one.send(await b.at(401)))).toBe(true);
  expect(folder.puts.at(-1)!.uses).toBeUndefined();
  expect(await there()).toBe(401);
});
test("a version there that this Forge can't read: nothing goes over it", async () => {
  const b = await builder(), v = await b.at(2);
  await page().send(v);
  const at = folder.worlds.get(world)!;
  at.versions[0]!.sealed = "project";
  expect(await page().send(await b.at(3))).toEqual({ is: "shut" });
  expect(folder.puts).toHaveLength(1);
});
test("no room on this device for the file: it goes out all the same", async () => {
  store.full = true;
  expect(isSaved(await page().send(await (await builder()).at(3)))).toBe(true);
  expect(await there()).toBe(3);
});
test("a file bent on this device is made again, and the bent one goes nowhere", async () => {
  const b = await builder(), v = await b.at(3), key = "forge-file:" + who + ":" + world;
  folder.instead = (w) => (w.startsWith("put:") ? { is: "unknown" } : undefined);
  await page().send(v);
  const o = JSON.parse(here.get(key)!);
  here.set(key, JSON.stringify({ ...o, bytes: btoa("bent") }));
  folder.instead = () => undefined;
  expect(isSaved(await page().send(v))).toBe(true);
  expect([folder.puts.length, await there()]).toEqual([1, 3]);
});
test("the same version once more: nothing is sent", async () => {
  const v = await (await builder()).at(3);
  await page().send(v);
  const n = folder.asked.filter((a) => a.startsWith("put:")).length;
  expect(isSaved(await page().send(v))).toBe(true);
  expect(folder.asked.filter((a) => a.startsWith("put:"))).toHaveLength(n);
});
