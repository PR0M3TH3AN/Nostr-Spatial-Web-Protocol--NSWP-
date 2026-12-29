// A character that speaks is deleted: its words go with it, it is said, and one Undo brings all of it back.
import { afterEach, expect, it, vi } from "vitest";
import { chrApply, chrPick } from "../src/character-level-edit.js";
import { namedHere, playable, type Scene } from "../src/story-data.js";
import { normalize, recipeText, type Recipe } from "../src/voxel/recipe.js";
import { studio, type Studio } from "../src/voxel/studio.js";
import { cast, lab, MARLOW, SEVEN, speakers } from "./lab-scene.js";
import { forge } from "./particle-fixture.js";

vi.hoisted(() => vi.stubGlobal("__forgeCast", true));
afterEach(() => vi.restoreAllMocks());
const own: Scene = { id: 2, at: MARLOW, when: "press", lines: [{ id: 1, by: MARLOW, text: "Not now." }] };
const world = (more: Partial<Studio> = {}) => normalize({ seed: 7, terrain: { baseMm: 0, heightMm: 0 }, studio: { ...studio(), cast, scenes: [lab, own], speakers, ...more } } as unknown as Recipe);
const opened = async (r: Recipe) => { const { f } = await forge(JSON.parse(recipeText(r))), page = f.workshopPage(); return { f, page, now: () => f.recipe().studio! }; };

it("takes its lines and its voice along, says so, and Undo brings every word back", async () => {
  const r = world(), { f, page, now } = await opened(r), [a, , , d] = lab.lines;
  expect(await chrApply(page, [{ do: "remove", character: MARLOW }], true)).toMatchObject({ ok: true, also: "Marlow and 3 lines deleted. Undo brings them back." });
  expect(recipeText(f.recipe())).toBe(recipeText(r));
  expect(await chrApply(page, [{ do: "remove", character: MARLOW }])).toMatchObject({ ok: true, also: "Marlow and 3 lines deleted. Undo brings them back." });
  // What Seven said to Marlow is said to the player.
  const said = [{ id: a!.id, by: SEVEN, text: a!.text }, { id: d!.id, by: SEVEN, text: d!.text }];
  expect([now().cast, now().scenes, now().speakers]).toEqual([[cast[0]], [{ ...lab, lines: said }], [speakers[0]]]);
  expect([...namedHere(now())]).toEqual([SEVEN]);
  expect(playable(now())).toHaveLength(1);
  await f.undo();
  expect(recipeText(f.recipe())).toBe(recipeText(r));
  await f.redo();
  expect(now().speakers).toEqual([speakers[0]]);
});
it("a scene goes on at whoever speaks first in it, and is gone with its last line", async () => {
  const { page, now } = await opened(world());
  expect(await chrApply(page, [{ do: "remove", character: SEVEN }])).toMatchObject({ also: "Seven and 2 lines deleted. Undo brings them back." });
  expect(now().scenes).toMatchObject([{ id: 1, at: MARLOW, lines: [{ id: 2 }, { id: 3 }] }, own]);
  expect(await chrApply(page, [{ do: "remove", character: MARLOW }])).toMatchObject({ ok: true });
  expect(["cast", "scenes", "speakers"].filter((k) => k in now())).toEqual([]);
});
it("says nothing more about one that never spoke", async () => {
  const { page } = await opened(world({ scenes: undefined, speakers: undefined }));
  expect(await chrApply(page, [{ do: "remove", character: SEVEN }])).not.toHaveProperty("also");
});
it("a new character never gets the number of one that is still spoken of", async () => {
  // Another device took both away while this one wrote for them: their words are kept, and wait for nobody.
  const { page, now } = await opened(world({ cast: undefined })), free = chrPick.free, refused: number[] = [];
  vi.spyOn(chrPick, "free").mockImplementation((taken) => { for (let id = 1; ; id++) if (taken(id)) refused.push(id); else return id; });
  expect(free).toBeTypeOf("function");
  for (const x of [8, 12, 16, 20]) expect(await chrApply(page, [{ do: "place", who: "dog", x, z: 8 }])).toMatchObject({ ok: true });
  expect(refused).toEqual(expect.arrayContaining([SEVEN, MARLOW]));
  expect(now().cast!.map((v) => v.id)).toEqual(expect.not.arrayContaining([SEVEN, MARLOW]));
  expect([now().scenes, playable(now())]).toEqual([[lab, own], []]);
});
