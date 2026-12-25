// What a guest built in a shared world, seen by whoever signs in afterwards: its row, a look, taking it over, putting it back.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { finalizeEvent, prepareForWorld, type NostrEvent } from "@nswp/core";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { account, open, pubkey, signer } from "./worlds-page.js";

const small = memory(), large = largeStore();
vi.stubGlobal("localStorage", small.store);
vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
vi.stubGlobal("indexedDB", { open: () => large.indexedDB.open() });
const { newRecipe, normalize, stateRoot } = await import("../src/voxel/recipe.js"), { checked, thumbnail } = await import("../src/library.js"), { publicNote } = await import("../src/cloud.js"), { prepareParts } = await import("../src/release.js");
const site = "https://forge.bitblocks.network", own = "forge:user:" + pubkey + ":", flat = newRecipe(1), empty = normalize({ ...flat, terrain: { ...flat.terrain, heightMm: 0 } });
const stroke = (id: number) => ({ id, op: "add" as const, radiusMm: 1200, pointsMm: [[id * 1000, 4000, 0]] });
const recipe = checked({ ...newRecipe(573, 640), edits: [stroke(1), { ...stroke(2), pointsMm: [[141000, 4000, 0]] }] } as never);
const doc = { recipe, info: { name: "Lantern Tarn", world: "5".repeat(24), root: await stateRoot(recipe), seed: recipe.seed, count: 2, parent: null, thumb: thumbnail([], recipe), date: 1700000000000 } };
const pins = (await prepareParts(doc, true)).map(({ body, ...p }) => ({ ...p, url: "https://files.example/" + p.hash }));
const post = finalizeEvent(prepareForWorld(await publicNote(doc, undefined, pins as never), site, 1700000000)!, crypto.getRandomValues(new Uint8Array(32))) as NostrEvent;
const root = doc.info.root, at = (prefix: string, what: string) => prefix + "regions:" + root + ":" + what, read = (prefix: string, what = "last") => small.raw.get(at(prefix, what));
const guests = [stroke(3), stroke(4)], hers = [stroke(5)], day = new Date(2026, 11, 24, 21, 4).getTime();
const put = (prefix: string, strokes: unknown[]) => { small.raw.set(at(prefix, "last"), JSON.stringify(strokes)); small.raw.set(at(prefix, "from"), JSON.stringify({ name: "Lantern Tarn", post })); if (prefix === "forge:") small.raw.set(at(prefix, "at"), JSON.stringify([day, recipe.boundsMm])); };

type Page = Awaited<ReturnType<typeof open>>;
/** The page's own ground is made up: what it keeps, and where, is the real thing. */
async function come(guest = false) {
  const page = await open(empty, guest), f = page.f, load = f.load.bind(f), { BlossomTiles } = await import("../src/blossom-tiles.js"), before = await import("../src/before.js");
  const tiles = () => ({ editing: false, spatial: true, bundled: true, overlay: [] as unknown[], allPins: [], postKept: "", post: undefined, cancel() {}, draftKey: (prefix: string) => prefix + "regions:" + root + ":", index: { info: doc.info },
    editable: async () => checked({ ...recipe, edits: [...recipe.edits, ...f.stream.overlay] } as never) });
  vi.spyOn(BlossomTiles, "start").mockImplementation(async () => ({ recipe, info: doc.info, stream: tiles() }) as never);
  f.load = async (r: unknown, prefix: string, _valid: unknown, stream: unknown) => { f.stream = stream; await load(r, prefix); };
  f.startRegionalEdit = async (strokes: unknown[]) => { f.stream.editing = true; f.stream.overlay = strokes; };
  await page.until(() => /account revisions|Local only|On this device/.test(page.line()));
  return Object.assign(page, {
    async stroke(id: number) { f.stream.overlay = [...f.stream.overlay, stroke(id)]; if (await before.writeStrokes(f.stream, f.prefix, recipe.boundsMm)) f.builtIn(); },
    said: () => f.keeping.said(), tiles, told: page.said,
  });
}
const row = async (page: Page, id = "fg-old-0") => (await page.until(() => page.label(id), 5000), page.label(id));

afterEach(async () => { signer.state = "locked"; await new Promise((r) => setTimeout(r, 100)); vi.restoreAllMocks(); });
beforeEach(() => { small.raw.clear(); large.raw.clear(); account.reset(); vi.spyOn(console, "warn").mockImplementation(() => {}); });

test("a look leaves nothing behind, and says whose it is", async () => {
  put("forge:", guests);
  const page = await come(), was = [...small.raw];
  expect(await row(page)).toBe("Built in Lantern Tarn before you signed in · 24 December");
  await page.press("fg-old-0");
  expect(await page.until(() => page.f.stream?.editing)).toBe(true);
  expect(page.f.stream.overlay).toEqual(guests);
  expect(page.said()).toEqual({ name: "Lantern Tarn", line: "Built in this browser before you signed in", more: "Not yours?", presses: ["put-back"], warn: false });
  expect(page.label("fg-old-0")).toBe("");
  for (const [k, v] of was) if (k.includes("regions:")) expect(small.raw.get(k)).toBe(v);
  expect([...small.raw.keys(), ...large.raw.keys()].filter((k) => k.startsWith(own + "regions:"))).toEqual([]);
  expect(account.signed.filter((s) => /^fg-[hv]-/.test(s))).toEqual([]);
}, 40_000);

test("the first stroke makes it theirs, and the row comes back only once a guest builds there again", async () => {
  put("forge:", guests);
  let page = await come();
  await row(page);
  await page.press("fg-old-0");
  await page.until(() => page.f.stream?.editing);
  await page.stroke(5);
  expect(JSON.parse(read(own)!)).toEqual([...guests, stroke(5)]);
  expect(JSON.parse(read("forge:")!)).toEqual(guests);
  expect(page.said().line).toBe("Only in this browser so far");
  page = await come();
  expect(await row(page, "fg-built-0")).toBe("What you built in Lantern Tarn");
  expect(page.label("fg-old-0")).toBe("");
  put("forge:", [...guests, stroke(6)]);
  page = await come();
  expect(await row(page)).toMatch(/^Built in Lantern Tarn/);
}, 40_000);

test("put back: the strokes stay as they were, and the row waits at the bottom", async () => {
  put("forge:", guests);
  let page = await come();
  await row(page);
  await page.press("fg-old-0");
  await page.until(() => page.f.stream?.editing);
  page.f.keeping.press("put-back");
  expect(await page.until(() => page.f.stream && !page.f.stream.before), JSON.stringify([page.told, page.warned])).toBe(true);
  expect(page.f.stream.editing).toBe(false);
  expect(await row(page, "fg-older-0")).toBe("From before you signed in · built in Lantern Tarn");
  expect(page.label("fg-old-0")).toBe("");
  expect([JSON.parse(read("forge:")!), read(own)]).toEqual([guests, undefined]);
  page = await come();
  await row(page, "fg-older-0");
  await page.press("fg-older-0");
  expect(await page.until(() => page.said()?.presses?.includes("put-back"))).toBe(true);
}, 40_000);

test("both built there: both rows, nothing drawn on the guest's, and a copy leaves both as they were", async () => {
  put("forge:", guests);
  put(own, hers);
  const page = await come();
  expect([await row(page), await row(page, "fg-built-0")]).toEqual(["Built in Lantern Tarn before you signed in · 24 December", "What you built in Lantern Tarn"]);
  await page.press("fg-old-0");
  await page.until(() => page.f.stream?.editing);
  expect(page.said()).toMatchObject({ more: "You've built here too, and the two can't be joined. Save this one as a world of its own.", presses: ["full-copy", "put-back"] });
  expect((await import("../src/before.js")).locked(page.f.stream)).toBe(true);
  page.f.keeping.press("full-copy");
  expect(await page.until(() => !page.f.stream && page.said()?.name === "Lantern Tarn copy"), JSON.stringify([page.told, page.warned])).toBe(true);
  expect(page.f.strokes).toBe(4);
  expect([read("forge:"), read(own)]).toEqual([JSON.stringify(guests), JSON.stringify(hers)]);
  expect(await page.until(() => page.label("fg-built-0") && !page.label("fg-old-0"))).toBe(true);
  expect(page.said().line).toBe("Only in this browser so far");
}, 40_000);

for (const [words, theirs] of [["", undefined], [", and has strokes of their own there", hers]] as const) test("somebody signs in with their strokes on screen" + words, async () => {
  if (theirs) put(own, theirs);
  const page = await come(true);
  page.f.stream = Object.assign(page.tiles(), { editing: true, post });
  await page.stroke(3);
  expect(read("forge:", "at")).toMatch(/^\[\d+,\[/);
  page.signIn();
  // One more, while it is still being looked at.
  await page.stroke(4);
  expect(await page.until(() => theirs ? page.f.stream.before?.both : !page.f.stream.before)).toBe(true);
  await page.stroke(5);
  const all = [3, 4, 5].map(stroke);
  if (theirs) {
    expect([JSON.parse(read("forge:")!), JSON.parse(read(own)!)]).toEqual([all, hers]);
    expect(page.said()).toMatchObject({ line: "Built in this browser before you signed in", presses: ["full-copy"] });
  } else {
    expect(JSON.parse(read(own)!)).toEqual(all);
    expect(page.said().line).toBe("Only in this browser so far");
  }
  await new Promise((r) => setTimeout(r, 300));
  expect([page.label("fg-old-0"), page.label("fg-older-0")]).toEqual(["", ""]);
  const next = await come();
  if (theirs) expect(await row(next)).toMatch(/^Built in Lantern Tarn/);
  else {
    expect(await row(next, "fg-built-0")).toBe("What you built in Lantern Tarn");
    expect(next.label("fg-old-0")).toBe("");
  }
}, 40_000);

test("strokes from an older Forge have no day, and damaged words beside them count as none", async () => {
  const { readWhen, markedThumb } = await import("../src/before.js");
  put("forge:", guests);
  small.raw.delete(at("forge:", "at"));
  expect(await row(await come())).toBe("Built in Lantern Tarn before you signed in");
  for (const text of [null, "", "7", "[]", "[1]", "[1,[0,0,0,0,0,0]]", '["x",[0,0,0,9,9,9]]', "[-1,[0,0,0,9,9,9]]"]) expect(readWhen(text)).toBeUndefined();
  const pixels = atob(markedThumb(btoa("\0".repeat(144)), [{ pointsMm: [[0, 0, 0]] }], [-6, 0, -6, 6, 1, 6]));
  expect([...pixels].flatMap((c, i) => (c === "\xff" ? [i] : []))).toEqual([6 * 12 + 6]);
}, 30_000);
