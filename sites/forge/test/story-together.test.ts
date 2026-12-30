// Two who build together write what characters say: both keep their words, a line says so where that can't be, Undo brings back what
// was deleted, and what somebody else wrote can be taken back scene by scene.
import { afterEach, expect, it, vi } from "vitest";
import { applyEdit, difference, rebase, type Edit } from "../src/collaboration.js";
import { onto } from "../src/coop-join.js";
import { withoutPerson, type Line, type Scene } from "../src/story-data.js";
import { goesBack } from "../src/take-back.js";
import { readWorld, writeWorld } from "../src/stream-state.js";
import { layout, studio, type Studio } from "../src/voxel/studio.js";
import { newRecipe, normalize, type Recipe } from "../src/voxel/recipe.js";
import { replay, stepsBetween, type EditRecord, type Lists } from "../src/workshop-records.js";
import { layoutName } from "../src/ux-history.js";
import { pages, type Builder } from "./coop-pages.js";
import { cast, lab, MARLOW, people, SEVEN } from "./lab-scene.js";

vi.hoisted(() => { vi.stubGlobal("__forgeCast", true); vi.stubGlobal("__forgeStory", true); });
let open: { close(): void } | undefined;
afterEach(() => { open?.close(); open = undefined; vi.restoreAllMocks(); });
type Story = Partial<Studio>;
const own: Scene = { id: 2, at: MARLOW, when: "press", lines: [{ id: 1, by: MARLOW, text: "Not now." }] };
const all: Story = { cast, scenes: [lab, own], people };
const flat = (s: Story = all) => normalize({ ...newRecipe(7), terrain: { baseMm: 4000, heightMm: 0 }, studio: layout({ ...studio(), ...s }) });
const said = (s?: Studio) => ({ cast: s?.cast, scenes: s?.scenes, people: s?.people });
const lines = (s: Scene, change: (l: Line[]) => Line[], more: Partial<Scene> = {}): Scene => ({ ...s, ...more, lines: change(s.lines) });
const says = (id: number, text: string) => (all: Line[]) => all.map((l) => (l.id === id ? { ...l, text } : l));
const both = (from: Story, mine: Story, now: Story) => {
  const [a, b, c] = [from, mine, now].map(flat) as [Recipe, Recipe, Recipe], edit = difference(a.studio!, b.studio!), e = onto(edit, a, c), waits = rebase(edit, a.studio!, c.studio!);
  const put = (e: Edit) => ("patch" in e && !e.patch.length ? "the same" : said(applyEdit(c, e).studio)), live = typeof e === "string" ? e : put(e), kept = waits ? put(waits) : "told";
  // What waited for a page to reload is put together in the same way.
  expect(kept).toEqual(typeof e === "string" ? "told" : live);
  return live;
};

it("two scenes, two lines of one, a name and a voice: both stay", () => {
  const mine = lines(lab, says(1, "Far too high.")), theirs = lines(lab, says(3, "At last."));
  expect(both(all, { ...all, scenes: [mine, own] }, { ...all, scenes: [theirs, own] })).toMatchObject({ scenes: [lines(mine, says(3, "At last.")), own] });
  expect(both(all, { ...all, scenes: [lab, lines(own, says(1, "Later."))] }, { ...all, scenes: [mine, own] })).toMatchObject({ scenes: [mine, lines(own, says(1, "Later."))] });
  const third = { ...own, id: 3 }, fourth = { ...own, id: 4, when: "start" as const };
  expect(both(all, { ...all, scenes: [lab, own, third] }, { ...all, scenes: [lab, own, fourth] })).toMatchObject({ scenes: [lab, own, fourth, third] });
  const add = (id: number, text: string) => (l: Line[]) => [...l, { id, by: SEVEN, text }];
  expect(both(all, { ...all, scenes: [lines(lab, add(8, "Mine.")), own] }, { ...all, scenes: [lines(lab, add(9, "Theirs.")), own] })).toMatchObject({ scenes: [{ lines: [...lab.lines, { text: "Theirs." }, { text: "Mine." }] }, own] });
  // Both gave the same character something for the first time.
  expect(both({ ...all, people: undefined }, { ...all, people: [{ id: SEVEN, voice: people[0]!.voice }] }, { ...all, people: [{ id: SEVEN, name: "Seven" }] })).toMatchObject({ people: [people[0]] });
});
it("where only one can be, whoever comes second is told", () => {
  const told = (mine: Story, now: Story) => both(all, { ...all, ...mine }, { ...all, ...now });
  expect.soft(told({ scenes: [lines(lab, says(1, "Mine.")), own] }, { scenes: [lines(lab, says(1, "Theirs.")), own] })).toBe("changed");
  expect.soft(told({ scenes: [{ ...lab, when: "start" }, own] }, { scenes: [{ ...lab, when: "press" }, own] })).toBe("changed");
  expect.soft(told({ scenes: [lab] }, { scenes: [lab, lines(own, says(1, "Later."))] })).toBe("changed");
  expect.soft(told({ scenes: [lab, lines(own, says(1, "Later."))] }, { scenes: [lab] })).toBe("gone");
  expect.soft(told({ scenes: [lines(lab, says(3, "At last.")), own] }, { scenes: [lines(lab, (l) => l.filter((v) => v.id !== 3)), own] })).toBe("gone");
  expect.soft(told({ scenes: [lines(lab, (l) => [l[1]!, l[0]!, l[2]!, l[3]!]), own] }, { scenes: [lines(lab, (l) => [l[0]!, l[2]!, l[1]!, l[3]!]), own] })).toBe("changed");
  expect.soft(told({ people: [{ ...people[0]!, name: "Six" }, people[1]!] }, { people: [{ ...people[0]!, name: "Eight" }, people[1]!] })).toBe("changed");
  // Twelve lines a scene: what doesn't fit beside theirs isn't left out in silence.
  const many = (from: number) => (l: Line[]) => [...l, ...Array.from({ length: 6 }, (_, i) => ({ id: from + i, by: SEVEN, text: "Line " + (from + i) }))];
  expect.soft(told({ scenes: [lines(lab, many(20)), own] }, { scenes: [lines(lab, many(40)), own] })).toBe("other");
  // The same on both sides is nothing to tell.
  expect.soft(told({ scenes: [lab] }, { scenes: [lab] })).toBe("the same");
});
it("nobody writes for a character that was just taken away, and none goes from under somebody's new words", () => {
  const without: Story = { cast: [cast[0]!], scenes: [lines(lab, (l) => l.filter((v) => v.by === SEVEN).map(({ to: _, ...v }) => v))], people: [people[0]!] };
  const wrote: Story = { ...all, scenes: [lab, own, { id: 9, at: MARLOW, when: "near", lines: [{ id: 1, by: MARLOW, text: "Hello." }] }] };
  expect(both(all, wrote, without)).toBe("stood");
  expect(both(all, without, wrote)).toBe("changed");
});

const together = async (s: Story = all) => { const p = await pages(flat(s)); open = p; return p; };
const story = (p: Builder) => said(p.b.state);
it("a friend's line and mine stand on both pages, and Undo brings back a scene, a line and a character with all it said", async () => {
  const { guest, host, agree } = await together(), at = story(host);
  const change = async (p: Builder, edit: (s: Studio) => Studio | void) => { const s = structuredClone(p.b.state); await p.f.change(edit(s) ?? s); await agree(); };
  await change(guest, (s) => { (s.scenes![0] as Scene).lines[0]!.text = "Far too high."; });
  await change(host, (s) => { (s.scenes![0] as Scene).lines.push({ id: 9, by: SEVEN, text: "Please." }); });
  expect(story(guest)).toEqual(story(host));
  expect(story(guest).scenes).toMatchObject([{ lines: [{ text: "Far too high." }, {}, {}, {}, { text: "Please." }] }, own]);
  const before = story(host), undo = async () => { await guest.f.undo(); await agree(); };
  for (const edit of [(s: Studio) => { s.scenes!.pop(); }, (s: Studio) => { (s.scenes![0] as Scene).lines.splice(2, 1); }, (s: Studio) => { s.people!.pop(); }]) {
    await change(guest, edit);
    expect(story(host)).not.toEqual(before);
    await undo();
    expect([story(host), story(guest)]).toEqual([before, before]);
  }
  await change(guest, (s) => withoutPerson({ ...s, cast: [s.cast![0]!] }, MARLOW).studio);
  expect(story(host)).toMatchObject({ cast: [cast[0]], people: [people[0]] });
  // What a friend wrote meanwhile stays.
  await change(host, (s) => { (s.scenes![0] as Scene).lines[0]!.text = "Much too high."; });
  await undo();
  expect(story(guest)).toEqual(story(host));
  expect(story(host)).toMatchObject({ cast: at.cast, people: at.people, scenes: [{ lines: [{ text: "Much too high." }, {}, {}, {}, {}] }, own] });
}, 60000);
it("both write at the same moment: nothing is lost, and what can't be is told", async () => {
  const { guest, host, agree } = await together(), write = (p: Builder, i: number, text: string) => { const s = structuredClone(p.b.state); (s.scenes![0] as Scene).lines[i]!.text = text; return p.f.change(s); };
  await Promise.all([write(host, 0, "Mine."), write(guest, 2, "Yours.")]); await agree();
  expect([story(host).scenes, story(guest).scenes]).toEqual(Array(2).fill([lines(lines(lab, says(1, "Mine.")), says(3, "Yours.")), own]));
  await Promise.all([write(host, 1, "First."), write(guest, 1, "Second.")]); await agree();
  expect(story(guest)).toEqual(story(host));
  expect((story(host).scenes![0] as Scene).lines[1]!.text).toBe("First.");
  expect(guest.words).toContain("Somebody just changed that too. Try again.");
}, 60000);

/** A world by names, and an edit from one to the next. */
const world = (s: Story) => readWorld(flat(s), () => "-"), listsOf = (s: Story) => world(s).lists as Lists;
const edit = (from: Story, to: Story) => ({ steps: stepsBetween(listsOf(from), listsOf(to)) });
const back = (now: Story, ...edits: ReturnType<typeof edit>[]) => {
  const goes = goesBack(listsOf(now), edits), rec = { v: 1, n: "aaaaaaaa-1", by: "aaaaaaaa", at: 0, on: "", steps: goes.steps } as EditRecord;
  return { count: goes.count, stay: goes.stay, ...said(writeWorld(replay(world(now), [rec])).recipe.studio) };
};
it("taking back what an agent wrote leaves the scenes and names of others as they are", () => {
  const theirs: Scene = { ...own, id: 7, lines: [{ id: 1, by: SEVEN, text: "Welcome." }] }, was: Story = { cast, scenes: [lab], people: [people[0]!] };
  const did = edit(was, { cast, scenes: [lab, theirs], people }), now: Story = { cast: [{ ...cast[0]!, turn: 10 }, cast[1]!], scenes: [lines(lab, says(1, "Mine.")), theirs], people };
  expect(back(now, did)).toEqual({ count: 2, stay: 0, cast: now.cast, scenes: [now.scenes![0]], people: [people[0]] });
  // Written on by the person since: that one stays, the name goes.
  expect(back({ ...now, scenes: [lab, lines(theirs, says(1, "Hello."))] }, did)).toMatchObject({ count: 1, stay: 1, scenes: [lab, { id: 7 }], people: [people[0]] });
});
it("a character somebody else wrote for stays, and one they took away comes back with its words", () => {
  const first: Story = { cast: [cast[0]!] }, placed = edit(first, { cast }), wrote: Story = { cast, scenes: [own] };
  expect(back(wrote, placed)).toMatchObject({ count: 0, stay: 1, cast, scenes: [own] });
  expect(back({ cast }, placed)).toMatchObject({ count: 1, stay: 0, cast: [cast[0]] });
  const gone: Story = { cast: [cast[0]!], people: [people[0]!] };
  expect(back(gone, edit({ cast, scenes: [own], people }, gone))).toEqual({ count: 3, stay: 0, cast, scenes: [own], people });
});
it("Undo says what it takes back", () => {
  const name = (before: Story, after: Story) => layoutName({ before: flat(before).studio, after: flat(after).studio });
  expect([name({}, { cast: [cast[0]!] }), name({ cast }, { cast, scenes: [own], people: [people[1]!] }), name(all, { ...all, scenes: [lab, lines(own, says(1, "Later."))] }), name(all, { ...all, people: [people[0]!] })])
    .toEqual(["add character", "add scene", "scene edit", "name or voice change"]);
  expect(name(all, withoutPerson({ ...flat().studio!, cast: [cast[0]!] }, MARLOW).studio)).toBe("delete character");
  expect(name(all, { ...all, cast: [{ ...cast[0]!, turn: 7 }, cast[1]!], sun: 9 })).toBe("last change");
});
