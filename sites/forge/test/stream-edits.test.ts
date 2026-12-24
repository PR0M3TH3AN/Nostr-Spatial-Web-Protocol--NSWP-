import { expect, test } from "vitest";
import { holds, namesIn, numberOf, stampOf, type Made } from "../src/lasting-table.js";
import { inOrder, packEdits, readEdits, readSlotHead } from "../src/stream-edits.js";
import { missing, newest } from "../src/stream-open.js";
import { Lasting, readWorld, writeWorld } from "../src/stream-state.js";
import { Apart, Gap, NewerForm } from "../src/streamed.js";
import { palmBay } from "../src/palm-bay.js";
import { checked } from "../src/library.js";
import { normalize, stateRoot, type Recipe } from "../src/voxel/recipe.js";
import { rich, walls } from "./rich-world.js";
import { allSorts, listOf } from "../src/workshop-names.js";
import { replay, type EditRecord } from "../src/workshop-records.js";

/** The world the tables here are for, where it doesn't matter which. */
const W = "a".repeat(24);

const person = { name: "Robin Example", kind: "person" as const }, agent = { name: "Builder", kind: "agent" as const };
/** The same row of numbers each time. */
function dice(seed: number) { return (n: number) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor((seed / 4294967296) * n); }; }
/** One change as a hand makes it: something new, moved, taken away, put elsewhere in its list, or a setting. It may be refused. */
function change(r: Recipe, roll: (n: number) => number): Recipe {
  const t = structuredClone(r) as any, s = t.studio, shift = () => (roll(20) - 10) * 100;
  const move = (v: any) => {
    if (v.pointsMm) v.pointsMm = v.pointsMm.map(([x, y, z]: number[]) => [x + shift(), y, z + shift()]);
    else if (v.points) v.points = v.points.map(([x, z, ...more]: number[]) => [x + shift(), z + shift(), ...more]);
    else if (v.x !== undefined) { v.x += shift(); v.z += shift(); }
    return v;
  };
  const what = roll(12);
  if (what === 0) { s.sun = roll(600); s.wind = { heading: roll(360), strength: roll(90), gust: roll(90) }; return checked(t); }
  if (what === 1) { t.terrain.heightMm = 1000 + roll(9000); return checked(t); }
  if (what < 5 || !Object.values(s).some((v) => Array.isArray(v) && v.length)) {
    if (what === 4 && t.edits.length) t.edits.splice(roll(t.edits.length), 1);
    else t.edits.push({ id: (t.edits.at(-1)?.id ?? 0) + 1, op: roll(2) ? "add" : "dig", radiusMm: 1000 + roll(2000), pointsMm: [[shift(), 0, shift()], [shift(), 500, shift()]] });
    return checked(t);
  }
  // A thing stands under its model, and may move to nowhere but there.
  const lists = Object.keys(s).filter((k) => Array.isArray(s[k]) && s[k].length && k !== "joints"), from = s[lists[roll(lists.length)]], all = from[0].poses ? from[roll(from.length)].poses : from, i = roll(all.length), how = roll(5);
  if (how === 0) {
    all.splice(i, 1);
    if (s.models) s.models = s.models.filter((a: any) => a.poses.length);
  } else if (how === 1) all.push(...all.splice(i, 1));
  else if (how === 2) all.splice(roll(all.length), 0, ...all.splice(i, 1));
  else if (how === 3) { const v = move(structuredClone(all[i])); if (v.id) v.id = Array.from({ length: 12 }, () => roll(16).toString(16)).join(""); all.splice(roll(all.length + 1), 0, v); }
  else move(all[i]);
  return checked(t);
}
/** A few hundred steps of a person and an agent, with Undo and Redo, each as an edit. */
async function session(start: Recipe, steps: number, seed: number) {
  const roll = dice(seed), at = await Lasting.open(start, undefined, person, true, W), hand = at.tag, bot = at.names.author(agent), made = at.table(start), stamp = await stampOf(start, made);
  const undo: Recipe[] = [], redo: Recipe[] = [], edits: EditRecord[] = [], states: Recipe[] = [];
  let now = start, refused = 0;
  while (edits.length < steps) {
    const how = roll(10);
    let next: Recipe | undefined;
    // Undo gives back what stood there: sometimes the same objects, sometimes read again.
    if (how < 2 && undo.length) { redo.push(now); next = undo.pop()!; if (roll(2)) next = normalize(next); }
    else if (how === 2 && redo.length) { undo.push(now); next = redo.pop()!; }
    else {
      try { next = change(now, roll); } catch { if (++refused > steps * 4) throw Error("Nearly everything was refused."); continue; }
      undo.push(now);
      redo.length = 0;
    }
    now = next;
    const edit = at.change(now, stamp, how > 6 ? bot : hand);
    if (edit) edits.push(JSON.parse(JSON.stringify(edit))), states.push(now);
  }
  return { start, made, stamp, edits, states, now, hand, bot, table: at.table(now) };
}
const root = stateRoot;

for (const [name, start, steps] of [["a small world", rich, 400], ["walls of their own", walls, 200], ["Palm Bay", palmBay, 200]] as const)
  test("the edits put onto the start of " + name + " give the same world, every time", { timeout: 120_000 }, async () => {
    for (const seed of [1, 2]) {
      const s = await session(normalize(start()), name === "Palm Bay" ? steps / 2 : steps, seed), base = { recipe: s.start, made: s.made };
      const got = (await newest(base, s.edits))!;
      expect(await root(got.recipe)).toBe(await root(s.now));
      // And the names, which the next edits speak of.
      expect(namesIn(got.made)).toEqual(namesIn(s.table));
      for (const sort of allSorts) expect(new Set(namesIn(got.made)[sort]).size).toBe(listOf(got.recipe, sort).length);
      // On the way too, and one by one as well as all at once.
      let one = readWorld(s.start, namesIn(s.made), holds(s.made));
      for (const [i, e] of s.edits.entries()) {
        one = replay(one, [e]);
        if (i % 41 === 0) expect(await root(writeWorld(one).recipe), "after " + e.n).toBe(await root(s.states[i]));
      }
      expect(await root(writeWorld(one).recipe)).toBe(await root(s.now));
      // In two halves, as two pages would.
      const half = (await newest(base, s.edits.slice(0, 57)))!, rest = (await newest(half, s.edits))!;
      expect(await root(rest.recipe)).toBe(await root(s.now));
      // Through the slot, and with some of them twice.
      const slot = await readEdits(await packEdits(s.stamp, s.edits));
      expect(slot.edits).toEqual(s.edits);
      expect(await root((await newest(base, slot.edits, s.edits.slice(20, 90)))!.recipe)).toBe(await root(s.now));
    }
  });

test("one author's work taken back leaves the others'", { timeout: 60_000 }, async () => {
  const s = await session(rich(), 250, 7), world = readWorld(s.start, namesIn(s.made), holds(s.made)), all = replay(world, s.edits), left = replay(world, s.edits, s.bot);
  const { recipe, names } = writeWorld(left);
  expect(await root(recipe)).not.toBe(await root(s.now));
  expect(Object.values(names).flat().some((n) => numberOf(n).tag === s.bot)).toBe(false);
  const touched = new Set(s.edits.filter((e) => e.by === s.bot).flatMap((e) => e.steps.map((t) => t[1] + t[2])));
  let same = 0;
  for (const sort of allSorts) for (const [n, v] of all.lists[sort]) if (!touched.has(sort + n)) { expect(left.lists[sort].get(n), n).toEqual(v); same++; }
  expect(same).toBeGreaterThan(10);
});

test("materials of single walls, entrances and new cracks as edits: put on, changed, taken off and undone", async () => {
  const end = walls(), start = rich(), at = await Lasting.open(start, undefined, person, true, W), made = at.table(start), stamp = await stampOf(start, made), base = { recipe: start, made };
  const step = (from: Recipe, work: (s: any) => void) => { const r = structuredClone(from); work(r.studio); return normalize(r); };
  const other = step(end, (s) => { s.blocks[2].skins[0].turn = 90; s.blocks[2].doorWidth = 3000; }), bare = step(other, (s) => { delete s.blocks[2].skins; delete s.blocks[0].skins; delete s.blocks[2].doorWidth; delete s.blocks[2].doorHeight; delete s.decals; });
  const states = [end, other, bare, other, start], edits = states.map((r) => at.change(r, stamp)!);
  expect(states.map((r) => r.format)).toEqual([22, 22, start.format, 22, start.format]);
  const slot = (await readEdits(await packEdits(stamp, edits))).edits;
  expect(slot).toEqual(edits);
  for (const [i, r] of states.entries()) {
    const got = (await newest(base, slot.slice(0, i + 1)))!;
    expect(got.recipe, String(i)).toEqual(r);
    // The rooms are the same ones all along.
    expect(namesIn(got.made).block).toEqual(namesIn(made).block);
  }
});

test("a stroke and a mark come back in their places", async () => {
  const r = rich();
  r.edits = [1, 2, 3].map((id) => ({ id, op: "dig" as const, radiusMm: 1000, pointsMm: [[id * 100, 0, 0]] as [number, number, number][] }));
  const start = normalize(r), at = await Lasting.open(start, undefined, person, true, W), without = normalize({ ...structuredClone(start), edits: [start.edits[0], start.edits[2]] });
  const cut = at.change(without, "")!, back = at.change(start, "")!;
  expect(cut.steps.map((t) => t.slice(0, 2))).toEqual([["cut", "stroke"]]);
  expect(back.steps).toEqual([["add", "stroke", cut.steps[0][2], start.edits[1], namesIn(at.table(start)).stroke[0]]]);
});

test("two devices drew on the same version: both see one and the same world, with the work of both", { timeout: 60_000 }, async () => {
  const start = rich(), first = await Lasting.open(start, undefined, person, false, W), made = first.table(start), stamp = await stampOf(start, made), all: EditRecord[][] = [];
  for (const seed of [11, 12]) {
    const roll = dice(seed), at = await Lasting.open(start, made, person, true), edits: EditRecord[] = [];
    let now = start;
    while (edits.length < 25) { try { now = change(now, roll); } catch { continue; } const e = at.change(now, stamp); if (e) edits.push(e); }
    all.push(edits);
  }
  const base = { recipe: start, made }, one = (await newest(base, all[0], all[1]))!, other = (await newest(base, all[1], all[0]))!;
  expect(one.recipe).toEqual(other.recipe);
  expect(namesIn(one.made)).toEqual(namesIn(other.made));
  expect(Object.keys(holds(one.made))).toHaveLength(3);
});

test("what this Forge can't read is said, and never put onto a world", async () => {
  const s = await session(rich(), 20, 3), base = { recipe: s.start, made: s.made }, text = await packEdits(s.stamp, s.edits), o = JSON.parse(text);
  expect(readSlotHead(text).upTo).toEqual(Object.fromEntries([s.hand, s.bot].filter((t) => s.edits.some((e) => e.by === t)).map((t) => [t, Math.max(...s.edits.filter((e) => e.by === t).map((e) => numberOf(e.n).n))])));
  for (const wrong of [{ ...o, v: 2 }, { ...o, edits: "AAAA" }, { ...o, on: "x" }, { ...o, upTo: { zz: 1 } }, { ...o, upTo: { ...o.upTo, [s.hand]: 99999 } }, null])
    await expect(readEdits(JSON.stringify(wrong)), JSON.stringify(wrong)?.slice(0, 80)).rejects.toBeInstanceOf(NewerForm);
  await expect(readEdits("{")).rejects.toThrow("This world has newer changes that this Forge can't read yet. Reload to get the newest Forge.");
  // One that doesn't say what came before it.
  await expect(readEdits(await packEdits(s.stamp, s.edits.map(({ prev, ...e }, i) => (i === 5 ? e : { ...e, prev }))))).rejects.toBeInstanceOf(NewerForm);
  const tag = "aaaaaaaaaaaa";
  for (const knew of [{ [s.edits[5].by]: 1 }, { [tag]: 0 }, { [tag]: 1.5 }, { [tag]: "1" }, { "no tag": 1 }, [], null, 3])
    await expect(readEdits(await packEdits(s.stamp, s.edits.map((e, i) => (i === 5 ? { ...e, knew } as any : e)))), JSON.stringify(knew)).rejects.toBeInstanceOf(NewerForm);
  const odd = structuredClone(s.edits);
  (odd[3].steps[0] as any)[1] = "cloud";
  await expect(readEdits(await packEdits(s.stamp, odd))).rejects.toBeInstanceOf(NewerForm);
  // Made on a version that isn't here, or on one that has lost its names.
  await expect(newest(base, s.edits.map((e) => ({ ...e, on: "0".repeat(64) })))).rejects.toBeInstanceOf(Apart);
  await expect(missing(s.edits, { recipe: s.start })).rejects.toBeInstanceOf(Apart);
});

test("an edit that is missing in the middle is seen, and one that another place has isn't missing", async () => {
  const s = await session(rich(), 30, 5), base = { recipe: s.start, made: s.made }, mine = s.edits.filter((e) => e.by === s.hand);
  expect(mine[0].prev).toBe(0);
  for (const [i, e] of mine.entries()) if (i) expect(e.prev).toBe(numberOf(mine[i - 1].n).n);
  // Each that another was built on, by the same author or not. The very last one nobody names.
  for (const e of s.edits.slice(0, -1)) await expect(missing(s.edits.filter((o) => o !== e), base), e.n).rejects.toBeInstanceOf(Gap);
  expect((await missing(s.edits.slice(0, -1), base)).edits).toHaveLength(s.edits.length - 1);
  // This device has the first three, the account the first two and those after the third.
  const [a, b, c, d, f] = mine, others = s.edits.filter((e) => e.by === s.bot || !mine.slice(0, 5).includes(e));
  const got = await missing(inOrder([a, b, c], [a, b, d, f, ...others]), base);
  expect(got.edits).toEqual(s.edits);
  await expect(missing(inOrder([a, b], [a, b, d, f, ...others]), base)).rejects.toThrow("some of them are missing here");
  // The one before stands in the version already.
  const half = (await newest(base, s.edits.slice(0, 12)))!;
  expect((await missing(s.edits.slice(12), half)).edits).toHaveLength(18);
});

test("an edit names only what is new to its author, and somebody alone names nothing", async () => {
  const s = await session(rich(), 40, 6), taken = new Map<string, Record<string, number>>(), last: Record<string, number> = {};
  for (const e of s.edits) {
    const other = e.by === s.hand ? s.bot : s.hand, fresh = (last[other] ?? 0) > (taken.get(e.by)?.[other] ?? 0);
    expect(e.knew, e.n).toEqual(fresh ? { [other]: last[other] } : undefined);
    last[e.by] = numberOf(e.n).n;
    taken.set(e.by, { ...last });
  }
  expect(s.edits.filter((e) => e.knew).length).toBeGreaterThan(3);
  // One that came from elsewhere: named once, by whoever draws next.
  const start = rich(), at = await Lasting.open(start, undefined, person, true, W), roll = dice(3), draw = (r: Recipe): Recipe => { for (;;) try { const t = change(r, roll); if (JSON.stringify(t) !== JSON.stringify(r)) return t; } catch { /* refused */ } };
  const one = draw(start), two = draw(one), tag = "aaaaaaaaaaaa";
  at.heard([{ v: 1, n: tag + "-7", by: tag, prev: 0, t: 9, at: 1, on: "", steps: [] }]);
  expect(at.change(one, "")).toMatchObject({ knew: { [tag]: 7 }, t: 10 });
  expect(at.change(two, "")!.knew).toBeUndefined();
  // What the version holds that an edit is made on needn't be named. What came while it was being saved must be.
  const bot = at.names.author(agent), made = at.table(two), three = draw(two), four = draw(three), five = draw(four), hand = at.change(three, "")!;
  at.saved("kept", two, made);
  expect(at.change(four, "kept", bot)!.knew).toEqual({ [at.tag]: numberOf(hand.n).n, [tag]: 7 });
  const all = at.table(four), other = at.names.author(agent);
  at.saved("again", four, all);
  expect(at.change(five, "again", other)!.knew).toEqual({ [tag]: 7 });
});

test("a version that has them all needs none of them", async () => {
  const s = await session(rich(), 30, 4), got = (await newest({ recipe: s.start, made: s.made }, s.edits))!;
  expect(await newest(got, s.edits)).toBeUndefined();
  expect(got.made.from[0]).toBe(s.stamp);
  const again: Made = JSON.parse(JSON.stringify(got.made));
  expect(await newest({ recipe: got.recipe, made: again }, s.edits.slice(5))).toBeUndefined();
});

test("what was built on something comes after it, whatever the clocks say", () => {
  const e = (by: string, n: number, t: number) => ({ v: 1 as const, n: by + "-" + n, by, prev: n - 1, t, at: 100 - t, on: "", steps: [] }), a = "aaaaaaaa", b = "bbbbbbbb";
  const got = inOrder([e(a, 1, 1), e(a, 3, 5), e(a, 2, 3)], [e(b, 1, 1), e(b, 2, 4)], [e(a, 2, 3)]);
  expect(got.map((x) => x.n)).toEqual([a + "-1", b + "-1", a + "-2", b + "-2", a + "-3"]);
});
