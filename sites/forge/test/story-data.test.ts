// World format 58: what characters say, and when. Read and kept by every build, and by those who build along. Nothing writes it yet.
import { fitsInSave } from "@nswp/core";
import { expect, it, vi } from "vitest";
import { applyEdit, difference, editBytes, rebase } from "../src/collaboration.js";
import { opening } from "../src/opening.js";
import { fileOf, fromFile, type Document } from "../src/library.js";
import { releaseOf } from "../src/release.js";
import { assemble, branches, split, treeLeaves, type Pending, type Pin } from "../src/release-codec.js";
import { asBackdrop } from "../src/scenery.js";
import { fitsScene, lettersLeft, lineLimit, playable, readScenes, sceneFull, sceneOf, personOf, type Line, type Scene, type Person } from "../src/story-data.js";
import { inOrder, packEdits, readEdits } from "../src/stream-edits.js";
import { readWorld, writeWorld } from "../src/stream-state.js";
import { formatNeeded, needsNewer, normalize, READS, recipeText, stateRoot, type Recipe } from "../src/voxel/recipe.js";
import { studio, type Studio } from "../src/voxel/studio.js";
import { replay, stepsBetween, type EditRecord, type Lists } from "../src/workshop-records.js";
import { cast, lab, MARLOW, SEVEN, people } from "./lab-scene.js";
import { forge } from "./particle-fixture.js";

const story = { cast, scenes: [lab], people };
const world = (more: Partial<Studio> = story, side = 32000) => normalize({ seed: 26, ...(side > 32000 ? { boundsMm: [-side, -8000, -side, side, 24000, side] } : {}), studio: { ...studio(), ...more } } as Recipe);
const said = (r: Recipe) => [r.studio!.scenes, r.studio!.people];

it("says 58 only for a world in which somebody speaks, and changes no word of another", () => {
  const plain = world({}), silent = world({ cast });
  expect([plain.format, silent.format, world().format]).toEqual([undefined, 50, 58]);
  for (const r of [plain, silent]) expect(recipeText(r)).not.toMatch(/scenes|people/);
  expect(recipeText(normalize({ ...world(), format: undefined, studio: silent.studio }))).toBe(recipeText(silent));
  expect(recipeText(JSON.parse(recipeText(world())))).toBe(recipeText(world()));
  expect(formatNeeded({ ...studio(), backdrop: { source: world() } as never })).toBe(58);
  expect([asBackdrop(world()).source.format, READS.includes(58)]).toEqual([undefined, true]);
});
it("numbers that were passed over stay closed, and those of others are not taken for it", () => {
  expect([50, 53, 54, 55, 56, 57, 58, 59, 60].map((format) => needsNewer({ format }))).toEqual([false, false, true, true, true, true, false, false, true]);
  expect(READS.filter((f) => f > 53)).toEqual([58, 59]);
  for (const format of [54, 55, 57]) expect(() => normalize({ ...world(), format })).toThrow(/needs a newer Forge/);
});
it("keeps both story and free pieces at the highest required format, including miniatures", () => {
  const blocks = [{ type: "shape", x: 0, y: 0, z: 0, w: 2000, h: 2000, d: 1000, thickness: 200, finish: "gray", shape: {v: 1, kind: "wedge"} }] as Studio["blocks"];
  const both = world({ ...story, blocks });
  expect(both.format).toBe(59);
  expect(recipeText(JSON.parse(recipeText(both)))).toBe(recipeText(both));
  expect(formatNeeded({ ...studio(), ...story, backdrop: { source: both } as never })).toBe(59);
  expect(formatNeeded({ ...studio(), blocks, backdrop: { source: world() } as never })).toBe(59);
});
it("a world with a scene and a survey van says 58, and a Forge without vans asks for a newer one", async () => {
  const vans = [{ x: 0, y: 0, z: 0, yaw: 0 }], both = { seed: 26, studio: { ...studio(), ...story, vans } };
  expect(() => normalize({ ...both, format: 58 })).toThrow(/newer Forge/);
  vi.resetModules(); vi.stubGlobal("__readSurveyVan", true);
  try {
    const now = await import("../src/voxel/recipe.js"), r = now.normalize(both);
    expect([r.format, r.studio!.vans, r.studio!.scenes, now.READS.filter((f) => f > 53)]).toEqual([58, vans, [lab], [56, 58, 59]]);
    expect(now.recipeText(JSON.parse(now.recipeText(r)))).toBe(now.recipeText(r));
  } finally { vi.unstubAllGlobals(); vi.resetModules(); }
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
    expect([r.format, r.studio!.scenes, plays(r.studio!)], JSON.stringify(v).slice(0, 90)).toEqual([58, [v, good], [2]]);
    expect(recipeText(normalize(JSON.parse(recipeText(r))))).toBe(recipeText(r));
  }
  for (const v of ["a lot", {}, [], [null, 3], [{ ...lab, id: 1.5 }]]) expect(world({ cast, scenes: v as never })).toEqual(world({ cast }));
  expect(plays({ cast, scenes: [lab, lab, ...many(12, lab)] })).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  expect(plays({ ...story, cast: [cast[0]!] })).toEqual([]);
  expect(said(world({ ...story, cast: [cast[0]!] }))).toEqual([[lab], people]);
  for (const text of ["Das Gerät ist zu heiß.", "値が高すぎます。", "Значение слишком высокое."]) expect(sceneOf(with1({ text }))).toBeTruthy();
  expect(sceneOf({ ...lab, when: "signal", channel: 2 })).toBeTruthy();
  // A guard who never speaks has just a name, and one that nobody named just a voice.
  for (const { voice, ...named } of people) expect(personOf(named)).toBe(named);
  for (const { name, ...voiced } of people) expect(personOf(voiced)).toBe(voiced);
  expect(personOf({ id: SEVEN })).toBeUndefined();
  for (const p of [{ name: "" }, { name: "a".repeat(25) }, { voice: { ...people[0]!.voice, pitch: 900 } }, { voice: 1 }, { more: 1 }]) {
    const v = { ...people[0], ...p };
    expect([personOf(v), world({ ...story, people: [v] }).studio!.people]).toEqual([undefined, [v]]);
  }
});
// ---- A finished sound beside a line. Nothing plays or writes one yet.
const clip = "0123456789abcdef".repeat(4), sounds: Scene = { ...lab, lines: lab.lines.map((l, i) => (i % 2 ? { ...l, clip } : { ...l, clip, clipMs: 1 + i * 10000 })) };
it("reads a finished sound beside a line, and leaves out one that can't be", () => {
  expect([sceneOf(sounds), sceneOf({ ...lab, lines: [{ ...lab.lines[0]!, clip, clipMs: 30000 }] })?.lines[0]]).toEqual([sounds, { ...lab.lines[0], clip, clipMs: 30000 }]);
  const bad: [object, object][] = [
    ...["", clip.slice(1), clip + "0", clip.toUpperCase(), "https://example.org/a.ogg", "g".repeat(64), "a".repeat(5000), 7, null, {}, [clip]].map((v): [object, object] => [{ clip: v, clipMs: 900 }, {}]),
    ...[0, -1, 1.5, 30001, "900", null].map((v): [object, object] => [{ clip, clipMs: v }, { clip }]), [{ clipMs: 900 }, {}],
  ];
  for (const [more, left] of bad) {
    const v = { ...lab, lines: [{ ...lab.lines[0]!, ...more }, ...lab.lines.slice(1)] }, name = JSON.stringify(more).slice(0, 90);
    expect(sceneOf(v), name).toEqual({ ...lab, lines: [{ ...lab.lines[0]!, ...left }, ...lab.lines.slice(1)] });
    expect(sceneOf(v), name).toBe(sceneOf(v));
    // The world opens and the scene plays.
    expect([plays({ ...story, scenes: [v] }), plays(world({ ...story, scenes: [v] }).studio!)], name).toEqual([[1], [1]]);
  }
  expect(sceneOf({ ...lab, lines: [{ ...lab.lines[0]!, clip, sound: 1 }] as never })).toBeUndefined();
});
it("has room for twelve lines with a sound each, eleven of them as long as can be, and counts what the sounds take", () => {
  const size = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length;
  const full = (lines: number, letters: number): Scene => ({ id: 2147483647, at: 2147483647, when: "near", lines: Array.from({ length: lines }, (_, i) => ({ id: 999900 + i, by: 2147483647, to: 2147483646, text: "a".repeat(letters), clip, clipMs: 30000 })) });
  for (const s of [full(12, 100), full(11, 120)]) {
    expect(size(s)).toBeLessThanOrEqual(3000);
    expect(sceneOf(s)).toBe(s);
    expect(size(difference(world().studio!, world({ ...story, scenes: [s] }).studio!))).toBeLessThan(editBytes);
  }
  expect(sceneOf(full(12, 120))).toBeUndefined();
  const near = full(12, 100), one = (n: number) => ({ ...near.lines[0]!, text: "a".repeat(n) }), left = lettersLeft(near, one(100));
  expect(left).toBeLessThan(12);
  expect([left, left + 1].map((n) => fitsScene({ ...near, lines: [one(100 + n), ...near.lines.slice(1)] }))).toEqual([true, false]);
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
  const r = world({ ...story, scenes: [sounds] }), { f } = await forge(JSON.parse(recipeText(r)));
  await f.change({ ...f.blockout.state, fill: 33 });
  const kept = (await opening(new URL("https://forge.test/?resume=1"))).recipe;
  expect([kept.format, kept.studio!.fill, ...said(kept)]).toEqual([58, 33, [sounds], people]);
  await f.undo();
  expect(recipeText(f.recipe())).toBe(recipeText(r));
});
it.each([32000, 160000, 320000])("keeps it in a file, in a published world of %i mm to each side, and by the names of its pieces", async (side) => {
  const r = world({ ...story, scenes: [sounds], plants: [{ kind: "oak", x: 5000, z: 5000 }] as unknown as Studio["plants"] }, side);
  const info = { world: "a".repeat(24), name: "The lab", root: await stateRoot(r), date: 1, seed: 26, count: 0, parent: null, thumb: "b".repeat(192) };
  expect(said((await fromFile(fileOf({ info, recipe: r }))).recipe)).toEqual([[sounds], people]);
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
  expect(edit).toEqual({ patch: [["people", 0, 0, people], ["scenes", 0, 0, [lab]]] });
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
it("a finished sound stays when others change the scene, on two devices and in one world together", () => {
  const with1 = (more: object) => scene([{ ...a, ...more }, b, c, d]), sound = { clip, clipMs: 1500 }, first = (s: Studio) => (s.scenes![0] as Scene).lines[0];
  for (const both of [[[with1(sound)], [with1({ to: undefined })]], [[with1({ to: undefined })], [with1(sound)]]] as Partial<Studio>[][][]) {
    const got = after(story, ...(both.map((p) => p.map((s) => JSON.parse(JSON.stringify(s)))) as Partial<Studio>[][]));
    expect(first(got)).toEqual({ id: a.id, by: a.by, text: a.text, ...sound });
  }
  const from = { ...story, scenes: [sounds] };
  expect((after(from, [{ ...from, scenes: [{ ...sounds, when: "press" }] }], [{ ...from, scenes: [{ ...sounds, lines: sounds.lines.slice(0, 3) }] }]).scenes![0] as Scene)).toEqual({ ...sounds, when: "press", lines: sounds.lines.slice(0, 3) });
  // Another sound, without a length: that of the one before goes with it.
  const next = "f".repeat(64);
  expect(first(after(with1(sound), [with1({ clip: next })], [scene([{ ...a, ...sound }, b, c, d], { when: "press" })]))).toEqual({ ...a, clip: next });
  expect(first(after(with1(sound), [story], [with1({ ...sound, to: undefined })].map((s) => JSON.parse(JSON.stringify(s)))))).toEqual({ id: a.id, by: a.by, text: a.text });
  // Somebody writes other words while somebody else puts the sound of the old ones there.
  const other = with1({ text: "Too high." });
  for (const [one, two] of [[other, with1(sound)], [with1(sound), other]] as const) expect(first(after(story, [one], [two]))).toEqual({ ...a, text: "Too high." });
  const silent = world({ cast });
  expect(applyEdit(silent, difference(silent.studio!, world(from).studio!))).toEqual(world(from));
});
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
  expect(after(story, [{ cast, people }], [story]).scenes).toBeUndefined();
  const named = (name: string, voice = people[0]!.voice): Partial<Studio> => ({ ...story, people: [{ ...people[0]!, name, voice }, people[1]!] });
  const deep = { ...people[0]!.voice!, pitch: 90 };
  // One names somebody while the other gives them their first line, whoever comes first. With both taken away again nothing is left.
  const { voice, ...justNamed } = people[0]!, { name, ...justVoiced } = people[0]!, naming = { cast, people: [justNamed] }, writing = { ...story, people: [justVoiced] };
  for (const [one, two] of [[naming, writing], [writing, naming]] as const) expect(after({ cast }, [one], [two])).toMatchObject({ scenes: [lab], people: [people[0]] });
  expect(after({ cast, people: [people[0]!] }, [{ cast, people: [justNamed] }], [{ cast, people: [justVoiced] }]).people).toBeUndefined();
  // One takes a name away while the other gives the first line: the voice stays, whoever comes first.
  for (const [one, two] of [[{ cast }, story], [story, { cast }]] as const) expect(after(naming, [one], [{ ...two, ...(two === story ? { people: [people[0]!] } : {}) }]).people?.[0]).toMatchObject({ id: SEVEN, voice: people[0]!.voice });
  expect(after(story, [named("Eight")], [named("Seven", deep)]).people![0]).toEqual({ id: SEVEN, name: "Eight", voice: deep } satisfies Person);
  const long = (n: number, text: string) => scene([...lab.lines, ...Array.from({ length: n }, (_, i) => ({ id: 5 + i, by: MARLOW, text: text + i }))]);
  expect(after(story, [long(8, "One ")], [long(3, "Two ")]).scenes![0]).toMatchObject({ lines: { length: lineLimit } });
});
it("a character that one device took away while the other wrote for it: the world opens, the words are kept, and nobody says them", () => {
  const got = after(story, [{ ...story, cast: [cast[0]!] }], [scene([a, b, c, { ...d, text: "Doctor!" }])]);
  expect([got.cast, texts(got)]).toEqual([[cast[0]], [[a.text, b.text, c.text, "Doctor!"]]]);
  expect(playable(got)).toEqual([]);
});
it("as many scenes as a world takes, each as full as can be: ten changed lines still fit into one record for the account", async () => {
  // A change says the whole list, before and after. Letters without any order pack worst.
  let seed = 7; const letters = (n: number, of: string) => Array.from({ length: n }, () => of[(seed = (seed * 48271) % 2147483647) % of.length]).join("");
  const any = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789", most = 2147483647;
  let now = Array.from({ length: 8 }, (_, i): Scene => ({ id: most - i, at: most, when: "near", lines: Array.from({ length: lineLimit }, (_, k) => ({ id: 999999 - k, by: most, to: most - 1, text: letters(100, any), clip: letters(64, "0123456789abcdef"), clipMs: 30000 })) }));
  expect(now.every((s) => sceneOf(s) === s)).toBe(true);
  expect(JSON.stringify(now).length).toBeGreaterThan(23900);
  const lists = (scenes: Scene[]) => readWorld(world({ cast, scenes }), () => "-").lists as Lists, edits: EditRecord[] = [];
  for (let n = 1; n <= 10; n++) {
    const next = now.map((s, i) => (i === n % 8 ? { ...s, lines: [{ ...s.lines[0]!, text: letters(100, any) }, ...s.lines.slice(1)] } : s));
    edits.push({ v: 1, n: "aaaaaaaa-" + n, by: "aaaaaaaa", t: n, at: n, prev: n - 1, on: "", steps: stepsBetween(lists(now), lists(next)) } as unknown as EditRecord);
    now = next;
  }
  const data = await packEdits("a".repeat(64), edits);
  expect(fitsInSave(data)).toBe(true);
  expect((await readEdits(data)).edits).toEqual(edits);
});
