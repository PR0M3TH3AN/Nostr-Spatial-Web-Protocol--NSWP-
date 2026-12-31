// Writing what characters say, by hand or by an agent: the same steps, checked before, and one Undo for each job.
import { expect, it, vi } from "vitest";
import { sceneOf, personOf, type Scene } from "../src/story-data.js";
import { storyApply, voices, voiceName, type StoryEdit } from "../src/story-edit.js";
import { normalize, recipeText, type Recipe } from "../src/voxel/recipe.js";
import { studio, type Studio } from "../src/voxel/studio.js";
import { cast, lab, MARLOW, SEVEN, people } from "./lab-scene.js";
import { made } from "./workshop-page.js";

vi.hoisted(() => { vi.stubGlobal("__forgeCast", true); vi.stubGlobal("__forgeStory", true); });
const world = (more: Partial<Studio> = {}) => normalize({ seed: 7, terrain: { baseMm: 0, heightMm: 0 }, studio: { ...studio(), cast, ...more } } as unknown as Recipe);
function page(more?: Partial<Studio>) {
  const t = made(world(more)); let n = 0;
  return { ...t, before: recipeText(t.page.recipe()), text: () => recipeText(t.page.recipe()), scenes: () => (t.page.recipe().studio!.scenes ?? []) as Scene[],
    job: (...steps: StoryEdit[]) => t.run("scene", { id: "job-" + ++n, steps }) as Promise<any>, attempt: (...steps: StoryEdit[]) => t.run("scene", { try: true, steps }) as Promise<any> };
}
it("the lab's four lines are one job and one Undo, and come out as they were written", async () => {
  const p = page(), first = await p.job({ do: "write", character: SEVEN, to: MARLOW, text: " The reading is too high. " }), scene = first.made[0].scene;
  expect(first).toMatchObject({ ok: true, scenes: [{ scene, at: SEVEN, when: "near", lines: [{ character: SEVEN, to: MARLOW, textFromWorld: "The reading is too high." }] }] });
  const rest = await p.job({ do: "write", scene, character: MARLOW, to: SEVEN, text: "The reading is fine." }, { do: "write", scene, character: MARLOW, text: "Finally. Hold this." },
    { do: "write", scene, character: SEVEN, to: MARLOW, text: "Doctor, I would advise against…" }, { do: "name", character: MARLOW, name: "Marlow" }, { do: "voice", character: MARLOW, voice: "deep" });
  expect(rest.ok).toBe(true);
  expect(p.scenes()[0]!.lines.map(({ id: _, ...l }) => l)).toEqual(lab.lines.map(({ id: _, ...l }) => l));
  expect(rest.characters).toMatchObject([{ character: SEVEN, voice: "machine" }, { character: MARLOW, voice: "deep", nameFromWorld: "Marlow" }]);
  expect(p.scenes().every((s) => sceneOf(s))).toBe(true); expect(p.page.recipe().studio!.people!.every((s) => personOf(s))).toBe(true);
  p.undo(); expect(p.scenes()[0]!.lines).toHaveLength(1);
  p.undo(); expect(p.text()).toBe(p.before);
});
it("a finished sound stays beside its line when the scene changes, and one that can't be read goes with the next change", async () => {
  const clip = "ab".repeat(32), first = { ...lab.lines[0]!, clip, clipMs: 1500 }, p = page({ scenes: [{ ...lab, lines: [first, { ...lab.lines[1]!, clip: "x".repeat(4000) }, ...lab.lines.slice(2)] }], people }), s = lab.id;
  await p.job({ do: "move", scene: s, line: 1, after: 4 }); expect(p.scenes()[0]!.lines).toEqual([...lab.lines.slice(1), first]);
  await p.job({ do: "change", scene: s, line: 1, to: 0 }); const { to: _, ...rest } = first; expect(p.scenes()[0]!.lines[3]).toEqual(rest);
  p.undo(); p.undo(); expect(p.text()).toBe(p.before);
  // Of other words, or of somebody else, it is the wrong one.
  await p.job({ do: "change", scene: s, line: 1, text: first.text }); expect(p.scenes()[0]!.lines[0]).toEqual(first);
  await p.job({ do: "change", scene: s, line: 1, text: "It is too high." }); expect(p.scenes()[0]!.lines[0]).toEqual({ ...lab.lines[0], text: "It is too high." });
  p.undo(); expect(p.scenes()[0]!.lines[0]).toEqual(first);
  await p.job({ do: "change", scene: s, line: 1, character: MARLOW }); expect(p.scenes()[0]!.lines[0]).toEqual({ id: 1, by: MARLOW, text: lab.lines[0]!.text });
});
it("a line is changed, moved, given to somebody else and taken out, and with the last one the scene is gone", async () => {
  const p = page({ scenes: [lab], people }), ids = () => p.scenes()[0]?.lines.map((l) => l.id), s = lab.id;
  await p.job({ do: "move", scene: s, line: 4, after: 0 }); expect(ids()).toEqual([4, 1, 2, 3]);
  await p.job({ do: "move", scene: s, line: 4, after: 2 }); expect(ids()).toEqual([1, 2, 4, 3]);
  await p.job({ do: "change", scene: s, line: 2, text: "It is fine." }); expect(p.scenes()[0]!.lines[1]).toEqual({ id: 2, by: MARLOW, to: SEVEN, text: "It is fine." });
  // Seven can't say it to Seven: it is for the player then.
  await p.job({ do: "change", scene: s, line: 2, character: SEVEN }); expect(p.scenes()[0]!.lines[1]).toEqual({ id: 2, by: SEVEN, text: "It is fine." });
  await p.job({ do: "change", scene: s, line: 1, to: 0 }); expect(p.scenes()[0]!.lines[0]).not.toHaveProperty("to");
  await p.job({ do: "when", scene: s, when: "signal", channel: 7 }); expect(p.scenes()[0]).toMatchObject({ when: "signal", channel: 7 });
  await p.job({ do: "when", scene: s, when: "press" }); expect(p.scenes()[0]).not.toHaveProperty("channel");
  await p.job(...[1, 2, 3, 4].map((line) => ({ do: "takeOut" as const, scene: s, line }))); expect(p.page.recipe().studio).not.toHaveProperty("scenes");
  p.undo(); expect(ids()).toHaveLength(4);
});
it("says in plain words what can't be, and changes nothing then", async () => {
  const p = page({ scenes: [lab], people }), s = lab.id;
  for (const [step, why] of [
    [{ do: "write", character: 99, text: "Hello." }, "Choose a character that stands in this world."],
    [{ do: "write", character: SEVEN, to: SEVEN, text: "Hello." }, "A character can’t say it to itself. Choose somebody else, or the player."],
    [{ do: "write", character: SEVEN, text: "  " }, "Write something first."],
    [{ do: "write", character: SEVEN, text: "See <b>this</b>" }, "Use plain words, without links or signs like < > [ ] * #."],
    [{ do: "write", character: SEVEN, text: "Hello.", scene: 9 }, "Choose a scene of this world."],
    [{ do: "write", character: SEVEN, text: "Hello.", scene: s, after: 9 }, "Choose a line of this scene."],
    [{ do: "when", scene: s, when: "signal" }, "Add a push button or an area first."],
    [{ do: "name", character: SEVEN, name: "A name of more than twenty-four letters" }, "Use up to 24 letters."],
  ] as [StoryEdit, string][]) {
    // One that is right goes with it: neither of them is done.
    expect(await storyApply(p.page, [{ do: "name", character: MARLOW, name: "Tobin" }, step]), JSON.stringify(step)).toMatchObject({ ok: false, error: why });
    expect(p.text()).toBe(p.before);
  }
  const tried = await p.attempt({ do: "write", character: SEVEN, text: "Hello." }); expect(tried).toMatchObject({ ok: true, preview: true }); expect(tried.scenes).toHaveLength(2);
  expect(p.text()).toBe(p.before);
});
it("a full scene and a full world say so", async () => {
  const p = page(), line = (scene?: number): StoryEdit => ({ do: "write", character: SEVEN, text: "Well.", ...(scene ? { scene } : {}) });
  const scene = (await p.job(line())).made[0].scene;
  expect(await p.job(...Array.from({ length: 11 }, () => line(scene)))).toMatchObject({ ok: true });
  expect(await p.job(line(scene))).toMatchObject({ ok: false, error: "This scene is full. Start a new one." });
  expect(await p.job(...Array.from({ length: 7 }, () => line()))).toMatchObject({ ok: true, available: 0 });
  expect(await p.job(line())).toMatchObject({ ok: false, error: "This world is full: 8 scenes." });
  const long = page(), wide = (n?: number): StoryEdit => ({ do: "write", character: SEVEN, text: "é".repeat(120), ...(n ? { scene: n } : {}) }), first = (await long.job(wide())).made[0].scene;
  const said: unknown[] = []; for (let i = 0; i < 11; i++) said.push((await long.job(wide(first))).error);
  expect(said.filter(Boolean)[0]).toBe("This scene is full. Start a new one."); expect(sceneOf(long.scenes()[0]!)).toBeTruthy();
});
it("leaves what it can't read as it is, beside what is written", async () => {
  const odd = { id: 4, from: "a later Forge" }, p = page({ scenes: [odd as never] });
  expect(await p.job({ do: "write", character: SEVEN, text: "Hello." })).toMatchObject({ ok: true });
  expect(p.scenes()[0]).toEqual(odd); expect(p.scenes()).toHaveLength(2);
});
it("a world that changed meanwhile isn't written over", async () => {
  const p = page({ scenes: [lab], people }), take = p.page.take;
  p.page.take = async (s, by, guard, visit) => { p.page.take = take; await take({ ...p.page.recipe().studio!, scenes: [] as never }); return take(s, by, guard, visit); };
  expect(await storyApply(p.page, [{ do: "takeOut", scene: 1, line: 1 }])).toEqual({ ok: false, error: "The world changed. Read the scenes again." });
});
it("four voices, each known again by its numbers", () => {
  expect(Object.values(voices).map((v) => [v.title, voiceName({ ...v.voice })])).toEqual([["Warm", "warm"], ["Deep", "deep"], ["Bright", "bright"], ["Machine", "machine"]]);
  expect(Object.values(voices).every((v, i) => !!personOf({ id: i + 1, voice: v.voice }))).toBe(true);
});
it("a name gives nobody a voice, the first line does, and without either nothing is left of them", async () => {
  const p = page(), told = () => p.page.recipe().studio!.people;
  const named = await p.job({ do: "name", character: MARLOW, name: "Marlow" });
  expect([told(), named.characters[1]]).toEqual([[{ id: MARLOW, name: "Marlow" }], { character: MARLOW, who: "tobin", nameFromWorld: "Marlow" }]);
  for (let i = 0; i < 2; i++) { await p.job({ do: "name", character: MARLOW, name: "" }); expect(p.text()).toBe(p.before); }
  await p.job({ do: "name", character: MARLOW, name: "Marlow" }, { do: "write", character: MARLOW, text: "Hello." });
  expect(told()).toEqual([{ id: MARLOW, name: "Marlow", voice: voices.warm.voice }]);
  await p.job({ do: "name", character: MARLOW, name: "" }); expect(told()).toEqual([{ id: MARLOW, voice: voices.warm.voice }]);
  // Somebody with just a name who is given another's line gets a voice too.
  await p.job({ do: "name", character: SEVEN, name: "Seven" }); const s = p.scenes()[0]!;
  await p.job({ do: "change", scene: s.id, line: s.lines[0]!.id, character: SEVEN }); expect(told()![1]).toEqual({ id: SEVEN, name: "Seven", voice: voices.machine.voice });
});
it("a scene has a number from the whole range, and its lines short ones, so that a full scene keeps its room", async () => {
  const by = vi.spyOn(Math, "random").mockReturnValue(1 - 2 ** -53), p = page();
  try { await p.job({ do: "write", character: SEVEN, text: "Hello." }); } finally { by.mockRestore(); }
  expect([p.scenes()[0]!.id, p.scenes()[0]!.lines[0]!.id]).toEqual([2147483647, 999999]);
});
it("an agent finds the two commands at the end of the list, behind all that were there before", async () => {
  const { commands } = await import("../src/workshop.js"), names = commands.map((c) => c.name);
  expect(names.slice(-3)).toEqual(["scenes", "scene", "logic"]); expect(new Set(names).size).toBe(names.length);
});
