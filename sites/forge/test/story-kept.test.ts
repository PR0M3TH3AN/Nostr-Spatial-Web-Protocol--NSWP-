// World format 58 beside everything else a world holds: what characters say and who they are stays when the map gets another
// size and when the world is kept for the account, and it is counted where somebody decides whether to keep a world.
import { expect, it } from "vitest";
import { madeOf, marksOf, placedOf, scenesOf, sharing, stateOf, unsaved } from "../src/drafts.js";
import { fileOf, fromPrivate, id, pack, PRIVATE_BYTES, privateFile, thumbnail, unpack, type Document } from "../src/library.js";
import { resizedMap } from "../src/map-size.js";
import { namesIn } from "../src/lasting-table.js";
import type { Scene } from "../src/story-data.js";
import { Lasting } from "../src/stream-state.js";
import { undone } from "../src/undone.js";
import { FORMAT, normalize, recipeText, stateRoot, type Recipe } from "../src/voxel/recipe.js";
import { studio, type Studio } from "../src/voxel/studio.js";
import { cast, lab, MARLOW, people, SEVEN } from "./lab-scene.js";

const story = { cast, scenes: [lab], people };
const world = (more: Partial<Studio> = story, edits: Recipe["edits"] = []) => normalize({ seed: 26, edits, studio: { ...studio(), ...more } });
const told = (r: Recipe) => [r.format, r.studio!.cast, r.studio!.scenes, r.studio!.people];
const stroke = (n: number) => ({ id: n, op: "dig" as const, pointsMm: [[n * 1000, 0, 0]] as [number, number, number][], radiusMm: 1500 });

it("a larger map and the small one again keep every word, and a map too small for a character is refused whole", () => {
  const small = world(), large = resizedMap(small, 320);
  expect(told(large)).toEqual(told(small));
  expect(recipeText(resizedMap(resizedMap(large, 640), 64))).toBe(recipeText(small));
  const far = normalize({ ...large, studio: { ...large.studio!, cast: [cast[0]!, { ...cast[1]!, x: 90_000 }] } });
  expect(() => resizedMap(far, 64)).toThrow("The current objects or edits won't fit. Choose a larger map.");
  expect(told(far)[2]).toEqual([lab]);
});

it("kept for the account, with the names of its pieces beside it, it comes back word for word", async () => {
  const recipe = world({ ...story, plants: [{ kind: "grass", x: 1000, z: 2000, scale: 100 }] }, [stroke(1)]), home = id();
  const made = (await Lasting.open(recipe, undefined, { name: "Robin Example", kind: "person" }, false, home)).table(recipe);
  const doc: Document = { recipe, made, info: { world: home, root: await stateRoot(recipe), name: "Lab", seed: 26, parent: null, count: 1, date: 1, thumb: thumbnail([], recipe) } };
  const packed = await pack(privateFile(doc), PRIVATE_BYTES), back = await fromPrivate(await unpack(packed, PRIVATE_BYTES));
  expect(told(back.recipe)).toEqual(told(recipe));
  expect(back).toEqual(doc);
  expect(namesIn(back.made!)).toEqual(namesIn(made));
  // What "Make room" adds up is the length of this: the words are in it.
  const silent = world({ cast, plants: recipe.studio!.plants }, [stroke(1)]);
  expect(packed.length).toBeGreaterThan((await pack(fileOf({ recipe: silent, info: { ...doc.info, root: await stateRoot(silent) } }))).length);
});

it("a world of characters and what they say isn't described as if nothing were in it", () => {
  const r = world(), text = recipeText(r), state = stateOf("a".repeat(64), text, FORMAT)!;
  expect([placedOf(r), scenesOf(r)]).toEqual([2, 1]);
  expect(state).toMatchObject({ strokes: 0, placed: 2, scenes: 1, newer: false });
  expect(madeOf(0, 2, 0, 1)).toEqual(["2 things placed", "1 scene"]);
  expect([madeOf(3, 0, 0, 2), madeOf(0, 4)]).toEqual([["3 strokes", "2 scenes"], ["4 things placed"]]);
  expect([scenesOf(null), scenesOf({ studio: { scenes: "all" } })]).toEqual([0, 0]);
});

it("marks on walls and floors have a count of their own, also where there is nothing else", () => {
  const mark = (x: number) => ({ kind: "Crack" as const, x, y: 0, z: 0, angle: 0, size: 800, normal: [0, 1000, 0] as [number, number, number] }), r = world({ decals: [mark(0), mark(1000), mark(2000)] });
  expect(r.studio!.decals).toHaveLength(3);
  expect([placedOf(r), marksOf(r), marksOf(null)]).toEqual([0, 3, 0]);
  expect(stateOf("a".repeat(64), recipeText(r), FORMAT)).toMatchObject({ strokes: 0, placed: 0, marks: 3, scenes: 0 });
  expect([madeOf(0, 0, 3), madeOf(0, 0, 1), madeOf(2, 4, 3, 1)]).toEqual([["3 marks"], ["1 mark"], ["2 strokes", "4 things placed", "3 marks", "1 scene"]]);
});

it("a drawing on this device in which somebody was given words is one drawing, shown at its last word", () => {
  const more: Scene = { ...lab, id: 2, at: MARLOW, when: "press" }, share = sharing();
  const kept = [world({ cast }), world({ cast, people }), world(), world({ ...story, scenes: [lab, more] })].map((r, i) => share(stateOf(String(i).repeat(64), recipeText(r), FORMAT)!));
  const shown = unsaved(kept, new Set());
  expect(shown).toHaveLength(1);
  expect(shown[0]).toMatchObject({ root: "3".repeat(64), placed: 2, scenes: 2, small: false });
  expect(shown[0]!.roots.map((r) => r[0]).sort()).toEqual(["0", "1", "2", "3"]);
  // Another drawing with other words is never taken along.
  const other = world({ ...story, scenes: [{ ...lab, at: MARLOW, lines: lab.lines.map((l) => ({ ...l, text: "No." })) }, { ...more, at: SEVEN }] });
  const two = unsaved([...kept, share(stateOf("9".repeat(64), recipeText(other), FORMAT)!)], new Set());
  expect(two.map((d) => d.root[0]).sort()).toEqual(["3", "9"]);
  expect(two.find((d) => d.root[0] === "3")!.roots).not.toContain("9".repeat(64));
});

it("Undo from a hand says that it was a scene, or who somebody is", () => {
  const whole = world(), without = (more: Partial<Studio>) => normalize({ ...whole, studio: { ...whole.studio!, ...more } });
  expect(undone(whole, without({ scenes: undefined }))?.name).toBe("scene");
  expect(undone(whole, without({ scenes: [{ ...lab, lines: lab.lines.slice(1) }] }))?.name).toBe("scene");
  expect(undone(whole, without({ people: [people[0]!] }))?.name).toBe("name or voice");
  // Whoever goes takes along what they said: it is the character that is named.
  expect(undone(whole, without({ cast: [cast[0]!], scenes: undefined, people: [people[0]!] }))?.name).toBe("character");
});
