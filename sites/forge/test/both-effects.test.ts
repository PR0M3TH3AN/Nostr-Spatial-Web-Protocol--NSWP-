// Two devices make effects of the world's own without knowing of each other. An effect goes by its number, and a new one takes the
// lowest that is free: both are number 1. In the end every device has both, what was placed plays the effect it was placed with,
// and each Undo takes back one's own (effect-join.ts).
import { afterEach, describe, expect, it, vi } from "vitest";
import { original } from "../src/catalog.js";
import { rebase, type Edit } from "../src/collaboration.js";
import { empty } from "../src/effect-editor.js";
import { site, type OwnEffect, type Site } from "../src/fx-data.js";
import { LOOKS } from "../src/effect-join.js";
import { holds, namesIn, type Made } from "../src/lasting-table.js";
import { inOrder } from "../src/stream-edits.js";
import { newest } from "../src/stream-open.js";
import { Lasting, readWorld, withEdits, writeWorld } from "../src/stream-state.js";
import { normalize, recipeText, type Recipe } from "../src/voxel/recipe.js";
import { studio, type Studio } from "../src/voxel/studio.js";
import { noRoomFor, put, type EditRecord } from "../src/workshop-records.js";

afterEach(() => { vi.restoreAllMocks(); });
const W = "a".repeat(24), start = normalize({ seed: 7, terrain: { heightMm: 0 }, studio: studio() }), who = { name: "You", kind: "person" as const };
const own = (id: number, name: string, more: Partial<OwnEffect> = {}): OwnEffect => ({ ...empty, id, name, ...more });
type Own = readonly [id: number, name: string, more?: Partial<OwnEffect>];
const at = (x: number, id: number): Site => ({ ...site("Emitter"), burst: "Smoke", own: id, x });
/** A layout with these effects, and with these placed: where, and which. */
const has = (effects: readonly Own[], placed: readonly (readonly [number, number])[], more: Partial<Studio> = {}, kit: object = {}): Studio =>
  ({ ...studio(), ...(effects.length || Object.keys(kit).length ? { paint: { ...original, effects: { ...kit, ...(effects.length ? { own: effects.map((e) => own(...e)) } : {}) } } } : {}), ...(placed.length ? { effects: placed.map((p) => at(...p)) } : {}), ...more });
/** What is seen: which effects there are, and which one is played where. */
const seen = (r: Recipe) => { const all = r.studio?.paint?.effects?.own ?? []; return { effects: all.map((e) => e.name).sort(), placed: Object.fromEntries((r.studio?.effects ?? []).map((e) => [e.x, all.find((o) => o.id === e.own)?.name ?? "none"])) }; };

/** Several devices with the same version. Each knows only its own edits until it `hears` the others'. */
async function devices(n: number, from = start) {
  const first = await Lasting.open(from, undefined, who, true, W), made = first.table(from), sent: EditRecord[][] = [];
  const all = await Promise.all(Array.from({ length: n }, async (_, i) => {
    let names = await Lasting.open(from, made, who, true), now = from, known: EditRecord[] = [];
    // Undo, as the page keeps it (forge.ts).
    const steps: { before?: Studio; after?: Studio; theirs: import("../src/workshop-records.js").RecordStep[] }[] = [];
    sent[i] = [];
    let undone: (typeof steps)[number] | undefined;
    const goes = (s?: Studio) => { const next = normalize({ ...now, studio: s }), e = names.change(next, names.on); now = next; if (e) sent[i]!.push(e), known.push(e); };
    return {
      get now() { return now; },
      get undoes() { return steps.length; },
      does(s: Studio) { const before = now.studio; undone = undefined; goes(s); steps.push({ before, after: now.studio, theirs: [] }); },
      undo() { const e = steps.pop()!, s = e.theirs.length ? names.carry(e.before, e.theirs) : e.before; expect(s).toBeDefined(); goes(s); undone = e; },
      redo() { const e = undone!; goes(e.theirs.length ? names.carry(e.after, e.theirs) : e.after); steps.push(e); undone = undefined; },
      /** What the others sent comes into the open world. */
      async hears(...which: number[]) {
        const edits = inOrder(known, ...(which.length ? which : all.map((_, j) => j)).map((j) => sent[j]!)), got = (await newest({ recipe: from, made }, edits))!;
        known = got.edits;
        const told = names.take(now, got.recipe, got.made, got.edits, got.told)!;
        expect(told).toBeDefined();
        for (const e of undone ? [...steps, undone] : steps) e.theirs.push(...told);
        now = got.recipe;
      },
      /** A version with all that this device knows of. */
      async saves() { const got = await newest({ recipe: from, made }, known); return got && { recipe: got.recipe, made: got.made }; },
      /** The page is closed and opened again. */
      async opens() { const got = (await newest({ recipe: from, made }, known))!; names = await Lasting.open(got.recipe, got.made, who, true); steps.length = 0; undone = undefined; now = got.recipe; },
    };
  }));
  return { all, made, sent, anywhere: async (base: { recipe: Recipe; made: Made } = { recipe: from, made }, edits = sent.flat()) => (await newest(base, inOrder(edits)))! };
}

// Whose tag sorts first is a matter of chance, and with it whose effect keeps its number: several times.
describe.each([1, 2, 3, 4])("both make number 1 (%s)", () => {
  it("both effects are there on each device, and each placed one plays its own", async () => {
    const { all: [a, b], anywhere } = await devices(2);
    a!.does(has([[1, "Mine"]], [[1000, 1]]));
    b!.does(has([[1, "Theirs", { rate: 40 }]], [[5000, 1]]));
    // Neither knows of the other yet, and both go on with theirs.
    a!.does(has([[1, "Mine"]], [[1000, 1], [2000, 1]]));
    b!.does(has([[1, "Theirs", { rate: 50 }]], [[5000, 1], [6000, 1]]));
    await a!.hears(); await b!.hears();
    const both = { effects: ["Mine", "Theirs"], placed: { 1000: "Mine", 2000: "Mine", 5000: "Theirs", 6000: "Theirs" } };
    expect([seen(a!.now), seen(b!.now)]).toEqual([both, both]);
    expect(recipeText(a!.now)).toBe(recipeText(b!.now));
    expect(recipeText((await anywhere()).recipe)).toBe(recipeText(a!.now));
    expect(a!.now.studio!.paint!.effects!.own!.find((e) => e.name === "Theirs")!.rate).toBe(50);
  });

  it("each Undo takes back one's own, and the other's stays", async () => {
    const { all: [a, b], anywhere } = await devices(2);
    a!.does(has([[1, "Mine"]], [[1000, 1]]));
    b!.does(has([[1, "Theirs"]], [[5000, 1]]));
    await a!.hears(); await b!.hears();
    a!.undo();
    expect(seen(a!.now)).toEqual({ effects: ["Theirs"], placed: { 5000: "Theirs" } });
    await b!.hears();
    expect(seen(b!.now)).toEqual({ effects: ["Theirs"], placed: { 5000: "Theirs" } });
    b!.undo();
    expect(seen(b!.now)).toEqual({ effects: [], placed: {} });
    expect(seen((await anywhere()).recipe)).toEqual({ effects: [], placed: {} });
  });

  it("once they know of each other, a number means what it means on their screen", async () => {
    const { all: [a, b], anywhere } = await devices(2);
    a!.does(has([[1, "Mine"]], [[1000, 1]]));
    b!.does(has([[1, "Theirs"]], [[5000, 1]]));
    await a!.hears(); await b!.hears();
    const id = (r: Recipe, name: string) => r.studio!.paint!.effects!.own!.find((e) => e.name === name)!.id;
    // Each places the other's.
    a!.does({ ...a!.now.studio!, effects: [...a!.now.studio!.effects!, at(2000, id(a!.now, "Theirs"))] });
    b!.does({ ...b!.now.studio!, effects: [...b!.now.studio!.effects!, at(6000, id(b!.now, "Mine"))] });
    const all = { effects: ["Mine", "Theirs"], placed: { 1000: "Mine", 2000: "Theirs", 5000: "Theirs", 6000: "Mine" } };
    expect(seen((await anywhere()).recipe)).toEqual(all);
    await a!.hears(); await b!.hears();
    expect([seen(a!.now), seen(b!.now)]).toEqual([all, all]);
  });

  it("taken back and made again: it has the number that everybody has", async () => {
    const { all: [a, b], anywhere } = await devices(2);
    a!.does(has([[1, "Mine"]], [[1000, 1]])); b!.does(has([[1, "Theirs"]], [[5000, 1]]));
    await a!.hears(); await b!.hears();
    for (const d of [a!, b!]) { d.undo(); d.redo(); expect(recipeText((await anywhere()).recipe)).toBe(recipeText(d.now)); await a!.hears(); await b!.hears(); }
    expect(seen(a!.now)).toEqual({ effects: ["Mine", "Theirs"], placed: { 1000: "Mine", 5000: "Theirs" } });
  });

  it("one that got another number, and its maker, who doesn't know, gives that very number to the next", async () => {
    const { all: [a, b], anywhere } = await devices(2);
    a!.does(has([[1, "Mine"]], [[1000, 1]])); b!.does(has([[1, "Theirs"]], [[5000, 1]]));
    const got = (await anywhere()).recipe.studio!.paint!.effects!.own!, other = got.find((e) => e.id !== 1)!, d = other.name === "Mine" ? a! : b!, x = d === a ? 1000 : 5000;
    d.does(has([[1, other.name], [other.id, "Next"]], [[x, 1], [2000, other.id]]));
    await a!.hears(); await b!.hears();
    const all = { effects: ["Mine", "Next", "Theirs"], placed: { 1000: "Mine", 2000: "Next", 5000: "Theirs" } };
    expect([seen(a!.now), seen(b!.now)]).toEqual([all, all]);
  });

  it("Undo brings back a placed one, with the effect it had", async () => {
    const { all: [a, b] } = await devices(2);
    a!.does(has([[1, "Mine"]], [[1000, 1]]));
    a!.does(has([[1, "Mine"]], []));
    b!.does(has([[1, "Theirs"]], [[5000, 1]]));
    await a!.hears();
    a!.undo();
    expect(seen(a!.now)).toEqual({ effects: ["Mine", "Theirs"], placed: { 1000: "Mine", 5000: "Theirs" } });
  });

  it("both take theirs back without knowing of each other: nothing is left, not even the colours", async () => {
    const { all: [a, b], anywhere } = await devices(2);
    a!.does(has([[1, "Mine"]], [[1000, 1]])); b!.does(has([[1, "Theirs"]], [[5000, 1]]));
    a!.undo(); b!.undo();
    expect(recipeText((await anywhere()).recipe)).toBe(recipeText(start));
  });

  it("on a version that has an effect with the number, that is the one meant", async () => {
    const { all: [a, b], made, sent } = await devices(2);
    a!.does(has([[1, "Saved"]], [[1000, 1]]));
    const version = (await newest({ recipe: start, made }, sent[0]!))!;
    b!.does(has([[1, "Late"]], [[5000, 1]]));
    // Somebody opens that version, hears of the late one, and places the saved one again.
    const names = await Lasting.open(version.recipe, version.made, who, true), got = (await newest(version, sent[1]!))!;
    expect(names.take(version.recipe, got.recipe, got.made, got.edits)).toBeDefined();
    const s = got.recipe.studio!, id = s.paint!.effects!.own!.find((e) => e.name === "Saved")!.id;
    expect(id).toBe(1);
    const e = names.change(normalize({ ...got.recipe, studio: { ...s, effects: [...s.effects!, at(2000, id)] } }), names.on)!;
    expect(seen((await newest(version, inOrder(sent[1]!, [e])))!.recipe)).toEqual({ effects: ["Late", "Saved"], placed: { 1000: "Saved", 2000: "Saved", 5000: "Late" } });
  });

  it("with everything of one of them left out, the other's still plays its own", async () => {
    const { all: [a, b], made, sent } = await devices(2);
    a!.does(has([[1, "Mine"]], [[1000, 1]])); b!.does(has([[1, "Theirs"]], [[5000, 1]]));
    await a!.hears(); await b!.hears();
    const id = b!.now.studio!.paint!.effects!.own!.find((e) => e.name === "Theirs")!.id;
    b!.does({ ...b!.now.studio!, effects: [...b!.now.studio!.effects!, at(6000, id)] });
    const edits = inOrder(sent.flat()), without = withEdits(start, made, edits, edits[0]!.on, sent[0]![0]!.by);
    expect(seen(without.recipe)).toEqual({ effects: ["Theirs"], placed: { 5000: "Theirs", 6000: "Theirs" } });
  });

  it("a version is saved with both in it, and each goes on before it hears of that: placed ones play their own, and only their own is changed", async () => {
    const { all: [a, b], made, sent, anywhere } = await devices(2);
    a!.does(has([[1, "Mine"]], [[1000, 1]]));
    b!.does(has([[1, "Theirs"]], [[5000, 1]]));
    const version = (await newest({ recipe: start, made }, inOrder(sent.flat())))!, before = sent.map((s) => s.length);
    a!.does(has([[1, "Mine"]], [[1000, 1], [2000, 1]]));
    b!.does(has([[1, "Theirs"]], [[5000, 1], [6000, 1]]));
    // One of a pair of placed ones is moved, and both effects are changed.
    a!.does(has([[1, "Mine", { rate: 40 }]], [[1500, 1], [2000, 1]]));
    b!.does(has([[1, "Theirs", { rate: 50 }]], [[5000, 1], [6000, 1]]));
    const got = (await anywhere(version, sent.flatMap((s, i) => s.slice(before[i])))).recipe;
    expect(seen(got)).toEqual({ effects: ["Mine", "Theirs"], placed: { 1500: "Mine", 2000: "Mine", 5000: "Theirs", 6000: "Theirs" } });
    expect(Object.fromEntries(got.studio!.paint!.effects!.own!.map((e) => [e.name, e.rate]))).toEqual({ Mine: 40, Theirs: 50 });
  });
  it("what goes along of its look is no change, and says nothing where the version has the effect", async () => {
    const { all: [a], made, sent } = await devices(2);
    a!.does(has([[1, "Mine"]], [[1000, 1]]));
    a!.does(has([[1, "Mine"]], [[1000, 1], [2000, 1]]));
    const [first, second] = sent[0]!, looks = (e: EditRecord) => e.steps.filter((s) => s[2] === LOOKS);
    expect([looks(first!), looks(second!).map((s) => [s[0], (s[3].is as { effects: { own: OwnEffect[] } }).effects.own.map((e) => e.name), s[3]])]).toEqual([[], [["set", ["Mine"], looks(second!)[0]![4]]]]);
    const got = (await newest({ recipe: start, made }, sent[0]!))!;
    expect([...got.told.values()].flat().some((s) => s[2] === LOOKS)).toBe(false);
    // Its maker took all of it back meanwhile: a world without any paint stays one. So it does where nobody reads the look.
    const lone = readWorld(start, namesIn(made), {});
    for (const step of looks(second!)) put(lone.lists, step);
    expect(recipeText(writeWorld(lone).recipe)).toBe(recipeText(start));
    const names = await Lasting.open(got.recipe, got.made, who, true), s = got.recipe.studio!;
    const e = names.change(normalize({ ...got.recipe, studio: { ...s, effects: [...s.effects!, at(3000, 1)] } }), names.on)!;
    expect(looks(e)).toEqual([]);
  });

  it.each(["has it still", "has lost it"])("a placed one is put back whose effect its maker took away meanwhile: on a version that %s, it plays nobody else's", async (which) => {
    const { all: [a, b, c], made, sent, anywhere } = await devices(3), late = which === "has lost it";
    a!.does(has([[1, "Mine"]], [[1000, 1]]));
    await b!.hears();
    b!.does({ ...b!.now.studio!, effects: [...b!.now.studio!.effects!, at(2000, 1)] });
    const early = (await newest({ recipe: start, made }, inOrder(sent.flat())))!;
    a!.undo();
    const lost = (await newest({ recipe: start, made }, inOrder(sent.flat())))!;
    // Somebody who knows of none of that makes another with the same number.
    c!.does(has([[1, "Late"]], [[5000, 1]]));
    await b!.hears();
    b!.undo(); b!.redo();
    const all = { effects: ["Late"], placed: { 2000: "none", 5000: "Late" } };
    expect([seen(b!.now), seen((await anywhere()).recipe)]).toEqual([all, all]);
    expect(seen((await anywhere(late ? lost : early)).recipe)).toEqual(all);
    // Its maker brings it back: it is heard and seen there again.
    await a!.hears();
    a!.redo();
    const again = { effects: ["Late", "Mine"], placed: { 1000: "Mine", 2000: "Mine", 5000: "Late" } };
    expect([seen(a!.now), seen((await anywhere()).recipe)]).toEqual([again, again]);
    expect(seen((await anywhere(late ? lost : early)).recipe)).toEqual(again);
  });

  it("a version saved by one of them before the other's edits came", async () => {
    const { all: [a, b], made, sent, anywhere } = await devices(2);
    b!.does(has([[1, "Theirs"]], [[5000, 1]]));
    const version = (await newest({ recipe: start, made }, sent[1]!))!;
    a!.does(has([[1, "Mine"]], [[1000, 1]]));
    a!.does(has([[1, "Mine"]], [[1000, 1], [2000, 1]]));
    expect(holds(version.made)).not.toEqual({});
    expect(seen((await anywhere({ ...version, made: { ...version.made } }, sent[0]!)).recipe)).toEqual({ effects: ["Mine", "Theirs"], placed: { 1000: "Mine", 2000: "Mine", 5000: "Theirs" } });
  });
});

it("three at once, and one of them hears of the others one after the other", async () => {
  const { all: [a, b, c], anywhere } = await devices(3);
  a!.does(has([[1, "A"]], [[1000, 1]])); b!.does(has([[1, "B"]], [[2000, 1]])); c!.does(has([[1, "C"]], [[3000, 1]]));
  await c!.hears(0);
  c!.does({ ...c!.now.studio!, effects: [...c!.now.studio!.effects!, at(4000, c!.now.studio!.paint!.effects!.own!.find((e) => e.name === "C")!.id)] });
  const all = { effects: ["A", "B", "C"], placed: { 1000: "A", 2000: "B", 3000: "C", 4000: "C" } };
  expect(seen((await anywhere()).recipe)).toEqual(all);
  await c!.hears();
  expect(seen(c!.now)).toEqual(all);
  c!.undo(); c!.undo();
  expect(seen(c!.now)).toEqual({ effects: ["A", "B"], placed: { 1000: "A", 2000: "B" } });
});

it("different effects of one world changed at once: each change stays, and so do the colours of the ground", async () => {
  const from = normalize({ ...start, studio: has([[1, "One"], [2, "Two"]], [[1000, 1], [2000, 2]]) }), { all: [a, b, c], anywhere } = await devices(3, from);
  a!.does(has([[1, "One", { rate: 77 }], [2, "Two"]], [[1000, 1], [2000, 2]]));
  b!.does(has([[1, "One"], [2, "Two", { rate: 88 }]], [[1000, 1], [2000, 2]], {}, { shade: { indoor: 5, trees: 6 } }));
  const s = from.studio!;
  c!.does({ ...s, paint: { ...s.paint!, gray: 0x123456 } });
  const got = (await anywhere()).recipe.studio!.paint!;
  expect([got.effects!.own!.map((e) => e.rate), got.effects!.shade, got.gray]).toEqual([[77, 88], { indoor: 5, trees: 6 }, 0x123456]);
});

it("in a room, somebody whose page says the whole paint at once doesn't lose the effect that took the same number", () => {
  const was = studio(), now = has([[1, "Theirs"]], [[5000, 1]]), mine = has([[1, "Mine"]], [[1000, 1]]);
  const got = rebase({ patch: [["paint", mine.paint], ["effects", 0, 0, mine.effects!]] } as Edit, was, now) as { patch: [["paint", Studio["paint"]], ["effects", number, number, Site[]]] };
  const all = got.patch[0][1]!.effects!.own!;
  expect(all.map((e) => e.name).sort()).toEqual(["Mine", "Theirs"]);
  expect(all.find((e) => e.id === got.patch[1][3][0]!.own)!.name).toBe("Mine");
});

describe("whatever several devices do at once", () => {
  /** What a device does next, and what it means by it: `plays` says which effect each placed one was given. */
  function next(r: Recipe, roll: (n: number) => number, plays: Map<number, string>, count: { n: number }, had: Set<number>): Studio {
    const s = r.studio!, kit = s.paint?.effects ?? {}, all = kit.own ?? [], what = roll(10);
    const paint = (list: OwnEffect[]) => ({ ...(s.paint ?? original), effects: { ...kit, own: list } });
    if (what < 3 || !all.length) {
      // The lowest number that this device never saw, so that they often have the same: the hardest case.
      let id = 1;
      while (had.has(id) || all.some((e) => e.id === id) || s.effects?.some((e) => e.own === id)) id++;
      had.add(id);
      const name = "E" + ++count.n, x = ++count.n * 10;
      plays.set(x, name);
      return { ...s, paint: paint([...all, own(id, name)]), effects: [...(s.effects ?? []), at(x, id)] };
    }
    const e = all[roll(all.length)]!;
    if (what === 3) return { ...s, paint: { ...s.paint!, gray: roll(1000) } };
    if (what === 4) return { ...s, paint: paint(all.map((o) => (o === e ? { ...o, rate: 1 + roll(90) } : o))) };
    const x = ++count.n * 10;
    plays.set(x, e.name);
    return { ...s, effects: [...(s.effects ?? []), at(x, e.id)] };
  }
  it.each(Array.from({ length: Number(process.env.MANY ?? 24) }, (_, i) => i + 1 + Number(process.env.FROM ?? 0)))("each placed one plays what it was placed with, on every device (%s)", async (seed) => {
    const roll = (n: number) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor((seed / 4294967296) * n); };
    // The tags of the authors too, so that one seed is always the same story.
    vi.spyOn(crypto, "getRandomValues").mockImplementation((a) => { const all = a as unknown as Uint8Array; for (let i = 0; i < all.length; i++) all[i] = roll(256); return a; });
    const { all, sent, anywhere } = await devices(3), plays = new Map<number, string>(), count = { n: 0 }, had = all.map(() => new Set<number>());
    const hear = async (d: (typeof all)[number]) => { await d.hears(); for (const e of d.now.studio!.paint?.effects?.own ?? []) had[all.indexOf(d)]!.add(e.id); };
    // Now and then a device saves a version of what it knows. The others go on without hearing of it.
    const versions: { recipe: Recipe; made: Made }[] = [];
    for (let i = 0; i < 16; i++) {
      const d = all[roll(3)]!;
      if (i % 4 === 3) { const v = await d.saves(); if (v) versions.push(v); }
      const s = next(d.now, roll, plays, count, had[all.indexOf(d)]!);
      if ((s.paint?.effects?.own?.length ?? 0) <= 6) d.does(s);
      if (roll(4) === 0) await hear(d);
    }
    for (const d of all) await hear(d);
    const want = Object.fromEntries([...plays].filter(([x]) => all[0]!.now.studio!.effects!.some((e) => e.x === x)));
    for (const d of all) expect(seen(d.now).placed).toEqual(want);
    expect(recipeText((await anywhere()).recipe)).toBe(recipeText(all[2]!.now));
    const whole = async () => {
      for (const v of versions) {
        const got = seen((await newest(v, inOrder(sent.flat())))?.recipe ?? v.recipe);
        expect(got).toEqual(seen(all[0]!.now));
      }
    };
    await whole();
    // Then each takes something back, and makes it again, while the others go on: still the same everywhere, and each plays its own.
    const right = async () => {
      for (const d of all) await hear(d);
      const texts = new Set([...all.map((d) => recipeText(d.now)), recipeText((await anywhere()).recipe)]);
      expect(texts.size).toBe(1);
      // An effect that its maker took back while somebody else placed it isn't there: the built-in one nearest to it plays.
      const { effects, placed } = seen(all[0]!.now);
      for (const [x, name] of Object.entries(placed)) expect(name).toBe(effects.includes(plays.get(+x)!) ? plays.get(+x) : "none");
    };
    if (all.every((d) => d.undoes)) { const v = await all[roll(3)]!.saves(); if (v) versions.push(v); }
    for (let i = 0; i < 6; i++) {
      const [d, other] = [all[roll(3)]!, all[roll(3)]!];
      if (!d.undoes) continue;
      d.undo();
      if (other !== d) other.does(next(other.now, roll, plays, count, had[all.indexOf(other)]!));
      if (roll(2)) await right();
      // A version without what was just taken back, and each may still speak of it.
      if (roll(3) === 0) { const v = await all[roll(3)]!.saves(); if (v) versions.push(v); }
      if (roll(2)) d.redo();
      await right();
      await whole();
    }
  });
});

it("a world that is full of effects still opens, and what plays the one too many has the built-in one nearest to it", async () => {
  const many = Array.from({ length: 23 }, (_, i): Own => [i + 1, "E" + i]), from = normalize({ ...start, studio: has(many, []) }), { all: [a, b], made, sent, anywhere } = await devices(2, from);
  a!.does(has([...many, [24, "Mine"]], [[1000, 24]])); b!.does(has([...many, [24, "Theirs"]], [[5000, 24]]));
  const got = (await anywhere()).recipe;
  expect(got.studio!.paint!.effects!.own).toHaveLength(24);
  expect(Object.values(seen(got).placed).sort()).toEqual([expect.stringMatching(/Mine|Theirs/), "none"].sort());
  // Whose it was is told so as theirs comes in, once, and nobody else.
  const lost: string[] = [];
  for (const [d, i] of [[a!, 0], [b!, 1]] as const) for (let again = 0; again < 2; again++) {
    const was = d.now, all = (await newest({ recipe: from, made }, sent.flat()))!;
    await d.hears();
    lost.push(...noRoomFor(was.studio!.paint, d.now.studio!.paint, all.edits, all.told, sent[i]![0]!.by));
  }
  expect(lost).toEqual([["Mine", "Theirs"].find((n) => !seen(got).effects.includes(n))]);
});

it("the example that a kit brings goes along with its effect", async () => {
  const { all: [a, b], anywhere } = await devices(2), kit = (name: string, x: number) => has([[1, name]], [[x, 1]], {}, { stamp: at(0, 1) });
  a!.does(kit("Mine", 1000)); b!.does(kit("Theirs", 5000));
  const s = (await anywhere()).recipe.studio!, last = s.paint!.effects!.own!.at(-1)!;
  expect(s.paint!.effects!.own).toHaveLength(2);
  expect(s.paint!.effects!.stamp!.own).toBe(last.id);
});

it("two effects made at once seldom get one number to begin with", async () => {
  const { withOwn } = await import("../src/effect-editor.js");
  const ids = Array.from({ length: 40 }, () => withOwn({ own: [own(1, "New")] }, { own: [own(1, "Old")] })!.own![1]!.id);
  expect(new Set(ids).size).toBeGreaterThan(30);
  expect(Math.min(...ids)).toBeGreaterThan(1);
});
