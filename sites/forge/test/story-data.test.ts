// World format 54: what characters say, and when. Read and kept by every build, and by those who build along. Nothing writes it yet.
import { expect, it } from "vitest";
import { applyEdit, difference, editBytes, rebase } from "../src/collaboration.js";
import { opening } from "../src/opening.js";
import { fileOf, fromFile, type Document } from "../src/library.js";
import { releaseOf } from "../src/release.js";
import { assemble, branches, split, treeLeaves, type Pending, type Pin } from "../src/release-codec.js";
import { asBackdrop } from "../src/scenery.js";
import { fitsScene, lettersLeft, lineLimit, playable, readScenes, sceneFull, sceneOf, speakerOf, type Line, type Scene, type Speaker } from "../src/story-data.js";
import { inOrder } from "../src/stream-edits.js";
import { readWorld, writeWorld } from "../src/stream-state.js";
import { formatNeeded, needsNewer, normalize, READS, recipeText, stateRoot, type Recipe } from "../src/voxel/recipe.js";
import { studio, type Studio } from "../src/voxel/studio.js";
import { replay, stepsBetween, type EditRecord, type Lists } from "../src/workshop-records.js";
import { cast, lab, MARLOW, SEVEN, speakers } from "./lab-scene.js";
import { forge } from "./particle-fixture.js";

const story = { cast, scenes: [lab], speakers };
const world = (more: Partial<Studio> = story, side = 32000) => normalize({ seed: 26, ...(side > 32000 ? { boundsMm: [-side, -8000, -side, side, 24000, side] } : {}), studio: { ...studio(), ...more } } as Recipe);
const said = (r: Recipe) => [r.studio!.scenes, r.studio!.speakers];

it("says 54 only for a world in which somebody speaks, and changes no word of another", () => {
  const plain = world({}), silent = world({ cast });
  expect([plain.format, silent.format, world().format]).toEqual([undefined, 50, 54]);
  for (const r of [plain, silent]) expect(recipeText(r)).not.toMatch(/scenes|speakers/);
  expect(recipeText(normalize({ ...world(), format: undefined, studio: silent.studio }))).toBe(recipeText(silent));
  expect(recipeText(JSON.parse(recipeText(world())))).toBe(recipeText(world()));
  expect(formatNeeded({ ...studio(), backdrop: { source: world() } as never })).toBe(54);
  expect([asBackdrop(world()).source.format, READS.includes(54)]).toEqual([undefined, true]);
});
it("doesn't open what is kept for others: 51 to 53", () => {
  expect([50, 51, 52, 53, 54, 55].map((format) => needsNewer({ format }))).toEqual([false, true, true, true, false, true]);
  expect(READS.filter((f) => f > 50)).toEqual([54]);
});
const plays = (s: Partial<Studio>) => playable(s as Studio).map((v) => v.id);
it("whatever comes from outside, the world opens, keeps it as it came, and only whole scenes play", () => {
  const with1 = (line: object) => ({ ...lab, lines: [{ ...lab.lines[0], ...line }, lab.lines[1]] }), many = <T extends object>(n: number, v: T) => Array.from({ length: n }, (_, i) => ({ ...v, id: i + 1 }));
  const wrong = [
    ...["", " ", "a".repeat(121), "<b>Hi</b>", "See https://example.org", "One\nTwo", "\u202eolleH", 7].map((text) => with1({ text })),
    ...[{ by: 0 }, { by: "3" }, { to: SEVEN }, { look: "angry" }, { by: 99 }, { to: 99 }].map(with1),
    { ...lab, at: 99 }, { ...lab, when: "often" }, { ...lab, when: "signal" }, { ...lab, when: "signal", channel: 17 }, { ...lab, channel: 2 }, { ...lab, lines: [] }, { ...lab, lines: "all" }, { ...lab, lines: [null] },
    { ...lab, lines: [lab.lines[0], lab.lines[0]] }, { ...lab, lines: many(13, lab.lines[0]!) }, { ...lab, lines: many(12, { ...lab.lines[0]!, text: "値".repeat(120) }) }, { say: "Hello" }, [1, 2], { id: 1 },
  ];
  const good: Scene = { ...lab, id: 2 };
  for (const v of wrong) {
    const r = world({ ...story, scenes: [v, good] });
    expect([r.format, r.studio!.scenes, plays(r.studio!)], JSON.stringify(v).slice(0, 90)).toEqual([54, [v, good], [2]]);
    expect(recipeText(normalize(JSON.parse(recipeText(r))))).toBe(recipeText(r));
  }
  for (const v of ["a lot", {}, [], [null, 3], [{ ...lab, id: 1.5 }]]) expect(world({ cast, scenes: v as never })).toEqual(world({ cast }));
  expect(plays({ cast, scenes: [lab, lab, ...many(12, lab)] })).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  expect(plays({ ...story, cast: [cast[0]!] })).toEqual([]);
  expect(said(world({ ...story, cast: [cast[0]!] }))).toEqual([[lab], speakers]);
  for (const text of ["Das Gerät ist zu heiß.", "値が高すぎます。", "Значение слишком высокое."]) expect(sceneOf(with1({ text }))).toBeTruthy();
  expect(sceneOf({ ...lab, when: "signal", channel: 2 })).toBeTruthy();
  for (const p of [{ name: "" }, { name: "a".repeat(25) }, { voice: { ...speakers[0]!.voice, pitch: 900 } }, { voice: 1 }, { more: 1 }]) {
    const v = { ...speakers[0], ...p };
    expect([speakerOf(v), world({ ...story, speakers: [v] }).studio!.speakers]).toEqual([undefined, [v]]);
  }
});
it("counts down before a scene is full, also in an alphabet that takes more room", () => {
  const line = (text: string): Line => ({ id: 50, by: SEVEN, text }), fill = (n: number, text: string): Scene => ({ ...lab, lines: Array.from({ length: n }, (_, i) => ({ id: i + 1, by: MARLOW, to: SEVEN, text })) });
  expect([lettersLeft(lab, line("")), lettersLeft(lab, line("a".repeat(100))), lettersLeft(lab, { ...lab.lines[0]!, text: "Too high." })]).toEqual([120, 20, 111]);
  expect(lettersLeft(fill(12, "Yes."), line(""))).toBe(0);
  const near = fill(8, "値".repeat(100)), left = lettersLeft(near, line("値"));
  expect(left).toBeGreaterThan(0); expect(left).toBeLessThan(119);
  // What it promises fits, and one letter more doesn't.
  expect([left, left + 1].map((n) => fitsScene({ ...near, lines: [...near.lines, line("値".repeat(1 + n))] }))).toEqual([true, false]);
  expect(sceneFull).toBe("This scene is full. Start a new one.");
});
it("opens it, keeps every line when something else is changed and undone, and opens the copy on the device", async () => {
  const r = world(), { f } = await forge(JSON.parse(recipeText(r)));
  await f.change({ ...f.blockout.state, fill: 33 });
  const kept = (await opening(new URL("https://forge.test/?resume=1"))).recipe;
  expect([kept.format, kept.studio!.fill, ...said(kept)]).toEqual([54, 33, [lab], speakers]);
  await f.undo();
  expect(recipeText(f.recipe())).toBe(recipeText(r));
});
it.each([32000, 160000, 320000])("keeps it in a file, in a published world of %i mm to each side, and by the names of its pieces", async (side) => {
  const r = world({ ...story, plants: [{ kind: "oak", x: 5000, z: 5000 }] as unknown as Studio["plants"] }, side);
  const info = { world: "a".repeat(24), name: "The lab", root: await stateRoot(r), date: 1, seed: 26, count: 0, parent: null, thumb: "b".repeat(192) };
  expect(said((await fromFile(fileOf({ info, recipe: r }))).recipe)).toEqual([[lab], speakers]);
  const doc = { info, recipe: r } as unknown as Document, bodies = new Map<string, Uint8Array>();
  const pin = ({ body, ...p }: Pending) => { bodies.set(p.hash, body); return { ...p, url: "https://files.example.org/" + p.hash } as Pin; };
  const pages = (await split(doc, true)).map(pin), release = releaseOf(doc, [...pages, ...side > 160000 ? (await branches(pages)).map(pin) : []]);
  const got = release.parts.map((p) => bodies.get(p.hash)!), leaves = side > 160000 ? (await treeLeaves(release, got)).map((p) => bodies.get(p.hash)!) : [];
  expect((await assemble(release, [...got, ...leaves])).recipe).toEqual(r);
  let n = 0;
  expect(writeWorld(readWorld(r, () => "a" + ++n)).recipe).toEqual(r);
});

// ---- Building together, and two devices apart.
it("goes to those who build along, comes away again, and a full scene still fits into one message", () => {
  const silent = world({ cast }), edit = difference(silent.studio!, world().studio!);
  expect(edit).toEqual({ patch: [["speakers", 0, 0, speakers], ["scenes", 0, 0, [lab]]] });
  expect(applyEdit(silent, edit)).toEqual(world());
  expect(applyEdit(world(), difference(world().studio!, silent.studio!))).toEqual(silent);
  const full: Scene = { ...lab, lines: Array.from({ length: lineLimit }, (_, i) => ({ id: i + 1, by: MARLOW, to: SEVEN, text: "a".repeat(120) })) };
  expect(fitsScene(full)).toBe(true);
  expect(new TextEncoder().encode(JSON.stringify(difference(world().studio!, world({ ...story, scenes: [full] }).studio!))).length).toBeLessThan(editBytes);
  expect(fitsScene({ ...full, lines: full.lines.map((l) => ({ ...l, text: "値".repeat(120) })) })).toBe(false);
  // One that waited while somebody else's scene went in stands behind it.
  const theirs: Scene = { id: 9, at: MARLOW, when: "press", lines: [{ id: 1, by: MARLOW, text: "Not now." }] }, now = world({ cast, scenes: [theirs] });
  expect(applyEdit(now, rebase(edit, silent.studio!, now.studio!)!).studio!.scenes).toEqual([theirs, lab]);
});
/** Each page's edits since the version, one after the other. */
function after(version: Partial<Studio>, ...pages: Partial<Studio>[][]) {
  let n = 0;
  const from = readWorld(world(version), () => "b" + ++n), lists = (s: Partial<Studio>) => ({ ...from.lists, rest: readWorld(world(s), () => "-").lists.rest }) as Lists;
  const records = pages.flatMap((page, i) => page.map((s, k) => ({ v: 1, n: "pq"[i]! + "-" + (k + 1), by: "pq"[i], t: k + 1, at: 1, on: "", steps: stepsBetween(lists(k ? page[k - 1]! : version), lists(s)) }) as unknown as EditRecord));
  // Each device has its own first. Both come to the same.
  const [here, there] = pages.map((_, i) => inOrder(...[records.slice(0, pages[0]!.length), records.slice(pages[0]!.length)].sort(() => (i ? -1 : 1))));
  expect(there).toEqual(here);
  return writeWorld(replay(from, here!)).recipe.studio!;
}
const scene = (lines: Line[], more: Partial<Scene> = {}) => ({ ...story, scenes: [{ ...lab, ...more, lines }] });
const [a, b, c, d] = lab.lines as [Line, Line, Line, Line];
const texts = (s: Studio) => (s.scenes as Scene[] | undefined)?.map((v) => v.lines.map((l) => l.text));
it("two devices that write in one scene: every line of both stays, where it was put", () => {
  const mine: Line = { id: 5, by: SEVEN, text: "Mine." }, yours: Line = { id: 5, by: MARLOW, text: "Yours." };
  const both = after(story, [scene([a, mine, b, c, d])], [scene([a, b, c, d, yours])]);
  expect(texts(both)).toEqual([[a, mine, b, c, d, yours].map((l) => l.text)]);
  expect(new Set((both.scenes![0] as Scene).lines.map((l) => l.id)).size).toBe(6);
  // At the same place: the earlier one's first. What each of them changes in theirs afterwards goes to their own.
  const one = scene([...lab.lines, mine]), two = scene([...lab.lines, yours]);
  expect(texts(after(story, [one], [two]))![0]!.slice(4)).toEqual(["Mine.", "Yours."]);
  expect(texts(after(story, [one], [two, scene([...lab.lines, { ...yours, text: "Yours, again." }])]))![0]!.slice(4)).toEqual(["Mine.", "Yours, again."]);
  expect(texts(after(story, [one, story], [two]))![0]!.slice(4)).toEqual(["Yours."]);
  expect(texts(after(story, [one], [two, story]))![0]!.slice(4)).toEqual(["Mine."]);
  // One moves a line, the other writes in it, whoever comes first.
  const moves = scene([c, a, b, d]), writes = scene([a, b, { ...c, text: "Hold this now." }, d]), want = [["Hold this now.", a.text, b.text, d.text]];
  expect([texts(after(story, [moves], [writes])), texts(after(story, [writes], [moves]))]).toEqual([want, want]);
  expect(texts(after(story, [scene([{ ...a, text: "Too high." }, b, c, d], { when: "press" })], [scene([a, { ...b, text: "It is fine." }, c, d])]))).toEqual([["Too high.", "It is fine.", c.text, d.text]]);
  expect(texts(after(story, [scene([a, b, d])], [scene([a, b, { ...c, text: "Changed." }, d])]))).toEqual([[a, b, d].map((l) => l.text)]);
  expect(texts(after(story, [scene([d, c, b, a])], [scene([a, b, mine, c, d])]))).toEqual([[d, c, b, mine, a].map((l) => l.text)]);
  expect(texts(after(story, [scene([a, mine, b, c, d])], [scene([d, c, b, a])]))).toEqual([[d, c, b, a, mine].map((l) => l.text)]);
  expect(after(story, [scene(lab.lines, { when: "press" })], [scene([a, b, c])]).scenes![0]).toMatchObject({ when: "press", lines: [a, b, c] });
});
it("two devices with a scene or a voice each, Undo of one, and no more than fits", () => {
  const press = (id: number, text: string): Scene => ({ id, at: MARLOW, when: "press", lines: [{ id: 1, by: MARLOW, text }] });
  const one = { ...story, scenes: [lab, press(2, "One.")] }, two = { ...story, scenes: [lab, press(2, "Two.")] };
  expect(texts(after(story, [one], [two]))!.slice(1)).toEqual([["One."], ["Two."]]);
  expect(texts(after(story, [one, story], [two]))!.slice(1)).toEqual([["Two."]]);
  expect(texts(after(story, [one], [two, { ...story, scenes: [lab, press(2, "Two, again.")] }]))!.slice(1)).toEqual([["One."], ["Two, again."]]);
  expect(texts(after({ cast }, [{ cast, scenes: [press(1, "One.")] }], [{ cast, scenes: [press(1, "Two.")] }]))).toEqual([["One."], ["Two."]]);
  expect(after(story, [{ cast, speakers }], [story]).scenes).toBeUndefined();
  const named = (name: string, voice = speakers[0]!.voice): Partial<Studio> => ({ ...story, speakers: [{ ...speakers[0]!, name, voice }, speakers[1]!] });
  const deep = { ...speakers[0]!.voice, pitch: 90 };
  expect(after(story, [named("Eight")], [named("Seven", deep)]).speakers![0]).toEqual({ id: SEVEN, name: "Eight", voice: deep } satisfies Speaker);
  const long = (n: number, text: string) => scene([...lab.lines, ...Array.from({ length: n }, (_, i) => ({ id: 5 + i, by: MARLOW, text: text + i }))]);
  expect(after(story, [long(8, "One ")], [long(3, "Two ")]).scenes![0]).toMatchObject({ lines: { length: lineLimit } });
});
it("a character that one device took away while the other wrote for it: the world opens, the words are kept, and nobody says them", () => {
  const got = after(story, [{ ...story, cast: [cast[0]!] }], [scene([a, b, c, { ...d, text: "Doctor!" }])]);
  expect([got.cast, texts(got)]).toEqual([[cast[0]], [[a.text, b.text, c.text, "Doctor!"]]]);
  expect(playable(got)).toEqual([]);
});
