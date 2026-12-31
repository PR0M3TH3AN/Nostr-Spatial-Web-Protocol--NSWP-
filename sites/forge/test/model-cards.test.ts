// The rule (Decision 524): a model isn't finished until it has its card in the Library, with a picture, a title, tags and its true size,
// so that anybody can put it into a level of their own. Every model in the repository has one, or stands below with the reason why not.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it, vi } from "vitest";
import type { Model } from "../src/studio-model.js";

const shelf = vi.hoisted(() => {
  for (const k of ["__forgeLibrary", "__treeGenWrite", "__readSurveyVan", "__surveyVan"]) vi.stubGlobal(k, true);
  const list: { id: string; hash: string; title: string; tags: string }[] = [];
  vi.stubGlobal("__libraryShelf", list);
  return list;
});
const { furnitureModels } = await import("../src/furniture-models.js"), { libraryStock } = await import("../library-stock.js");
// As build.mjs does it: what the shelf describes is what gets a card.
const stock = libraryStock();
for (const { id, hash, title, tags } of stock) shelf.push({ id, hash, title, tags });
const { noRoom, pieces } = await import("../src/library-models.js"), { bodyBounds } = await import("../src/studio-assets.js"), { chrNames } = await import("../src/character-examples.js");
const { vanSize } = await import("../src/van-placement.js");

const root = fileURLToPath(new URL("../../../", import.meta.url)), src = new URL("../src/", import.meta.url);

const level = "Part of our own level, built into it by the code. Not made to stand by itself yet: it wants a finish, a title and a picture first.";
const item = "Something to hold or wear. It has its picture, title and size in the item catalog, and a level can't hold items yet.";
const character = "A level made here can't take characters before the Forge that reads them is out everywhere. The card comes with the tool that places them.";
const better = "The shelf has a better one: ", tool = "No model of ours: ";
/** Every model without a card, and why. Take a line out when its card is there. */
const without: Record<string, string> = {
  "agent-camp: seat": better + "Spindle chair.", "agent-tavern: table": better + "Trestle table.", "agent-tavern: counter": better + "Bar counter.", "studio-model: lantern": better + "Wall lantern.",
  "agent-tavern: hearth": "Too plain beside the rest: one flat color of stone. It needs the stone finish with its joints, softened edges, a fire bed and a new picture.",
  "agent-camp: stone": "Too plain beside the rest: a block of 20 triangles. It needs a rounder shape, the stone finish and a new picture.",
  "agent-tavern: eaves": "A slope of roof for the tavern. Nothing puts it on top of a house yet.", "agent-tavern: flue": "The upper chimney for the tavern's roof. Nothing puts it on top of a house yet.",
  ...Object.fromEntries(["pipes", "lamp", "bench", "tank", "desk", "pump"].map((n) => ["bunker: " + n, level])),
  "bunker: flood": "The water in the bunker's lower rooms, cut to their size. Water has a tool of its own.", "bunker: puddle": "The bunker's wet floor. Water has a tool of its own.",
  "pump: made inside": level,
  ...Object.fromEntries(["villager", "child", "robot", "dog", "spider", "spirit"].map((n) => ["character: " + n, character])),
  "character-import: made inside": tool + "it reads the character somebody brings.", "agent-library: made inside": tool + "it joins copies for a building agent.", "workshop: made inside": tool + "it reads what a building agent makes.",
  "studio-tree: blank": tool + "the Studio's empty page.", "van-choice: vanStandIn": tool + "it holds the van's place in the hand.",
  "sites/forge/field-party-07/near-65da800a55ad13a0.bin": better + "Survey van. This is the older one, in the tour of the vehicles.",
  "sites/forge/rifle-trial/rifle.forge-model.json": "On trial in a room of its own. It is something to hold, so it goes to the item catalog, and gets a card when a level can hold items.",
  ...Object.fromEntries(["Brass lantern", "Old book", "Tin mug", "Lantern-tree seedling", "Paper pinwheel", "Dart blaster", "Horns", "TV aerial", "Bubbles", "Party hat", "Propeller cap", "Sprout",
    "Crown", "Cat ears", "Light bulb", "Satellite dish", "Pilot flame", "Unihorn"].map((n) => ["item: " + n, item])),
  "sites/items/models/1ec9a7f25ee3851e7531a715e9a9a701b3ad4b1dacf927d19f33b8f07fe131be.glb": "Not an item any more. The hats' trial keeps it as its too large model.",
  "sites/items/models/4630d73db3924854409bf75232eb3320064bcf60c40d067966186e4367856085.glb": "An older dart blaster. No item in the catalog uses it now.",
  "sites/items/models/c94fb049bf2d98b32bd497f7359dc45927a9ccf958847f2440a44f6c17c5629d.glb": "The rifle: something to hold, not a thing to place. It lies on the desk of the guard quarters and goes to the item catalog.",
  "sites/items/models/32d420befbcddcfb807e44ed257ed81523de5d8081150d08c09497d8b0f82856.glb": "The streak of light the rifle's every fourth round leaves.",
  "docs/examples/held-item/lantern.glb": "The example in the guide to making an item.",
  "packages/sdk/assets/docent/docent.glb": "The guide who stands in worlds. The kit draws it.", "engines/godot/addons/nswp/web/docent/kit/docent.glb": "The same guide, for Godot.",
  ...Object.fromEntries(["controller-left", "controller-right", "hand-left", "hand-right"].map((n) => ["packages/sdk/assets/hands/" + n + ".glb", "The visitor's own hands and controllers in a headset."])),
};
/** Where a card's model comes from, when it isn't one of the furniture. */
const from: Record<string, string> = {
  "yard-stock: loadingPallets": "yard-pallets", "yard-stock: cableReel": "yard-reel",
  "yard-stock: yardLight": "yard-light", "yard-stock: windrow": "yard-leaves",
  "guard-things: pipeRun": "works-pipe", "guard-things: consoleDesk": "works-desk",
};

/** What stands in the source as a model: by name, in a table of them, or put together inside something else. */
export function modelsIn(file: string, text: string): string[] {
  const found = new Set<string>(), of = (name: string) => found.add(file + ": " + name), all = (r: RegExp, t = text) => [...t.matchAll(r)].map((m) => m[1]!);
  const makers = all(/^(?:export )?function (\w+)\([^\n]*\): ?Model \{/gm);
  if (/\bmake\b[^\n]*from "\.\/furniture-stock\.js"/.test(text)) makers.push("make");
  all(/^(?:export )?function (\w+)\(\): ?Model \{/gm).forEach(of);
  all(/^(?:export )?const (\w+)(?:: Model\b| = \(\): Model\b)/gm).forEach(of);
  if (makers.length) {
    const made = "(?:" + makers.join("|") + ")\\(";
    all(new RegExp("^(?:export )?const (\\w+) ?= ?(?:\\(\\) ?=> ?)?" + made, "gm")).forEach(of);
    all(new RegExp("^(?:export )?function (\\w+)\\(\\)[^\\n]*\\{\\s*return " + made, "gm")).forEach(of);
  }
  for (const [, table] of text.matchAll(/^(?:export )?const \w+ = \{\n([\s\S]*?)\n\} satisfies Record<string, Model>/gm)) all(/^  (\w+): /gm, table).forEach(of);
  if (!found.size && /version: ?1,(?: ?next: ?\d+,)? ?parts\b/.test(text)) of("made inside");
  return [...found];
}
/** All models of the repository: from the source, the tables and the files. Furniture and characters go by their tables. */
async function everything() {
  const found = new Set<string>();
  for (const f of readdirSync(src)) if (f.endsWith(".ts")) for (const m of modelsIn(f.slice(0, -3), readFileSync(new URL(f, src), "utf8"))) found.add(m);
  for (const id of Object.keys(furnitureModels)) found.add("furniture: " + id);
  found.delete("character-examples: made inside");
  for (const n of chrNames) found.add("character: " + n);
  const catalog = ["items", "hats"].map((f) => readFileSync(root + "sites/items/" + f + ".json", "utf8"));
  for (const c of catalog) for (const { title } of JSON.parse(c) as { title: string }[]) found.add("item: " + title);
  // Files, also one that nobody has committed yet. An item's own file goes by the item.
  const { stdout: files } = await promisify(execFile)("git", ["-C", root, "ls-files", "-co", "--exclude-standard", ":(icase)*.glb", ":(icase)*.gltf", ":(icase)*.vrm", ":(icase)*.fbx", "*.forge-model.json", "sites/forge/**/near-*.bin"], { encoding: "utf8" });
  for (const f of files.split("\n")) if (f && !(f.startsWith("sites/items/models/") && catalog.some((c) => c.includes(f.split("/").at(-1)!.slice(0, -4))))) found.add(f);
  return [...found];
}
const cards = pieces(), ids = new Set(cards.map((p) => p.id));
/** The card a model has, if any. A furniture recipe's own function goes by its name. */
const cardOf = (m: string) => {
  const id = from[m] ?? (m.startsWith("sites/forge/survey-van/near-") ? "van" :
    m.startsWith("guard-things: ") ? "works-" + m.slice("guard-things: ".length) : m.match(/^furniture(?:-\w+)?: (\w+)$/)?.[1]);
  return id !== undefined && ids.has(id) ? id : undefined;
};
const wrong = (models: string[]) => ({
  "Give it a card in the Library, or a line above with the reason why not": models.filter((m) => !cardOf(m) && !without[m]),
  "It has its card now: take its line out": models.filter((m) => cardOf(m) && without[m]),
  "It is gone: take its line out": Object.keys(without).filter((m) => !models.includes(m)),
});

it("has a card for every model, or the reason why not", async () => {
  const all = await everything();
  expect(new Set(stock.map(p=>p.hash)).size).toBe(stock.length);
  expect(wrong(all)).toEqual(wrong([...Object.keys(without)]));
  expect(new Set(all.map(cardOf).filter(Boolean))).toEqual(ids);
});

it("places the yard and equipment drawings at full size with their Library names", async () => {
  const { putModel } = await import("../src/studio-assets.js");
  const { titleOf } = await import("../src/library-models.js");
  const additions = stock.filter(p => /^(works|yard)-/.test(p.id));
  expect(additions).toHaveLength(13);
  for (const entry of additions) {
    const piece = cards.find(p => p.id === entry.id)!;
    expect(piece.tags).toContain(entry.category.toLowerCase());
    expect(piece.scale).toBe(100);
    const [placed] = putModel([], entry.load(), { x:0, y:0, z:0, yaw:0, scale:piece.scale });
    expect(placed.hash).toBe(entry.hash);
    expect(titleOf(placed.model)).toBe(piece.title);
  }
});

it("is red for a new model with neither", () => {
  const news = modelsIn("props", `export const kettle: Model = {\n  version: 1,\n};\nfunction cup(): Model {}\nconst models = {\n  spoon: pot(),\n} satisfies Record<string, Model>;\n`);
  expect(news).toEqual(["props: cup", "props: kettle", "props: spoon"]);
  expect(modelsIn("furniture-new", `import { make } from "./furniture-stock.js";\nexport const sofa = () => make(s => {});\nexport function shelf() {\n  return make(s => {});\n}`)).toEqual(["furniture-new: sofa", "furniture-new: shelf"]);
  expect(modelsIn("odd", "  const m = { version: 1, parts: [], next: 1 };")).toEqual(["odd: made inside"]);
  const late = [...Object.keys(without), ...news, "furniture-new: sofa", "sites/items/models/new.glb"];
  expect(Object.values(wrong(late))[0]).toEqual([...news, "furniture-new: sofa", "sites/items/models/new.glb"]);
});

it.each(cards.map((p) => [p.id, p] as const))("%s: title, tags, picture and true size", async (id, p) => {
  expect(p.title).toMatch(/^[A-Z][^.]{2,}$/);
  expect(p.tags.trim().split(/\s+/).length).toBeGreaterThan(1);
  // build.mjs renders one picture for each of these names (store-pictures.mjs).
  expect(p.picture).toBe(shelf.some((s) => s.id === id) || p.own ? id : "own-" + id);
  let size = [vanSize.x, vanSize.y, vanSize.z];
  if (!p.own) {
    const model = (stock.find(s => s.id === id)?.load() ?? await p.load()) as Model, { w, h, d } = bodyBounds(model, p.scale);
    size = [w, h, d];
    expect(noRoom([], model, 48)).toBeUndefined();
  }
  // As large as the real thing, in millimeters: from a mug to a market stall.
  expect(Math.max(...size)).toBeGreaterThan(60);
  expect(Math.max(...size)).toBeLessThan(6000);
});
