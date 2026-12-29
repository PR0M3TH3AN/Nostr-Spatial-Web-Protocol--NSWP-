// World format 50, in a build without --cast: a world with characters opens, is kept, copied and published with every word, and nothing
// offers to place one. In co-op a page that doesn't read 50 is told so.
import { afterEach, expect, it, vi } from "vitest";
import { room } from "nswp-sdk";
import { original } from "../src/catalog.js";
import { chrWrites, type ChrAnchor } from "../src/character-level-data.js";
import { applyEdit, difference } from "../src/collaboration.js";
import { Coop } from "../src/coop.js";
import { empty } from "../src/effect-editor.js";
import { opening } from "../src/opening.js";
import { fileOf, fromFile, type Document } from "../src/library.js";
import { releaseOf } from "../src/release.js";
import { assemble, branches, split, treeLeaves, type Pending, type Pin } from "../src/release-codec.js";
import { FORMAT, formatNeeded, normalize, READS, recipeText, stateRoot, type Recipe } from "../src/voxel/recipe.js";
import { studio, type Studio } from "../src/voxel/studio.js";
import { commands } from "../src/workshop.js";
import { read, write } from "../src/workshop-records.js";
import { Names } from "../src/workshop-names.js";
import { readWorld, writeWorld } from "../src/stream-state.js";
import { railGroups } from "../src/workspace.js";
import { forge } from "./particle-fixture.js";

const dog: ChrAnchor = { id: 1, who: "dog", x: 12000, y: 0, z: 14000, size: 100, turn: 0, mode: "roam", ring: 5000 };
const cast = [dog, { ...dog, id: 7, who: "mara", x: -9000, mode: "follow", ring: 3000 } as ChrAnchor];
const T = 160000;
const park = (more: Partial<Studio> = {}, side = 32000) => normalize({ seed: 26, ...(side > 32000 ? { boundsMm: [-side, -8000, -side, side, 24000, side] } : {}), studio: { ...studio(), cast, ...more } } as Recipe);
const high = (s: Partial<Studio>) => normalize({ seed: 4, boundsMm: [-T, -128000, -T, T, 384000, T], terrain: { baseMm: 60000, heightMm: 0 }, studio: { ...studio(), ...s },
  edits: [{ id: 1, op: "add", radiusMm: 64000, pointsMm: [[90000, 60000, 90000]], profile: { curve: "linear", core: 0, height: 9000, noise: 0, scale: 8000, pitchMm: 1000 } }] } as unknown as Recipe);
const pond = { kind: "pond", natural: true, after: 0, radius: 6000, depth: 1500, points: [[0, 0, 60000]] } as NonNullable<Studio["marks"]>[number];
const own = { paint: { ...original, effects: { own: [{ ...empty, id: 1, name: "Mist" }] } } };
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

it("reads characters in every build, says 50, and offers no tool", () => {
  expect([FORMAT >= 50, READS.includes(50), chrWrites]).toEqual([true, true, false]);
  const r = park();
  expect([r.format, r.studio!.cast]).toEqual([50, cast]);
  expect(recipeText(JSON.parse(recipeText(r)))).toBe(recipeText(r));
  expect(railGroups.flat(2)).not.toContain("Characters");
  expect(commands.map((c) => c.name)).not.toContain("cast");
  expect(recipeText(normalize({ seed: 26, studio: studio() }))).not.toContain("cast");
});
it("says 50 for a world that needs 48 or 49 as well, and for one around it", () => {
  expect([high({ marks: [pond] }), high(own), high({ marks: [pond], cast }), high({ ...own, cast }), high({ marks: [pond], ...own, cast })].map((r) => r.format)).toEqual([49, 48, 50, 50, 50]);
  for (const more of [{}, own, { marks: [pond] }]) expect(formatNeeded({ ...high(more).studio!, backdrop: { source: park() } as never })).toBe(50);
  expect(normalize({ ...high({ marks: [pond], cast }), format: undefined, studio: high({ marks: [pond] }).studio }).format).toBe(49);
});
it("opens it, keeps every character when something else is changed and undone, and opens the copy on the device", async () => {
  const r = park(), { f } = await forge(JSON.parse(recipeText(r)));
  expect(recipeText(f.recipe())).toBe(recipeText(r));
  await f.change({ ...f.blockout.state, fill: 33 });
  const kept = (await opening(new URL("https://forge.test/?resume=1"))).recipe;
  expect([kept.format, kept.studio!.fill, kept.studio!.cast]).toEqual([50, 33, cast]);
  await f.undo();
  expect(recipeText(f.recipe())).toBe(recipeText(r));
});
it.each([32000, 160000, 320000])("keeps them in a file, in a published world of %i mm to each side, and by the names of its pieces", async (side) => {
  const r = park({ plants: [{ kind: "oak", x: 5000, z: 5000 }] as unknown as Studio["plants"] }, side);
  const info = { world: "a".repeat(24), name: "Dog park", root: await stateRoot(r), date: 1, seed: 26, count: 0, parent: null, thumb: "b".repeat(192) };
  expect((await fromFile(fileOf({ info, recipe: r }))).recipe.studio!.cast).toEqual(cast);
  const doc = { info, recipe: r } as unknown as Document, bodies = new Map<string, Uint8Array>();
  const pin = ({ body, ...p }: Pending) => { bodies.set(p.hash, body); return { ...p, url: "https://files.example.org/" + p.hash } as Pin; };
  const pages = (await split(doc, true)).map(pin), release = releaseOf(doc, [...pages, ...side > T ? (await branches(pages)).map(pin) : []]);
  const got = release.parts.map((p) => bodies.get(p.hash)!), leaves = side > T ? (await treeLeaves(release, got)).map((p) => bodies.get(p.hash)!) : [];
  expect((await assemble(release, [...got, ...leaves])).recipe).toEqual(r);
  const names = new Names(); names.start(r.studio!);
  expect(write(read(r.studio!, names)).cast).toEqual(cast);
  let n = 0;
  expect(writeWorld(readWorld(r, () => "a" + ++n)).recipe).toEqual(r);
});

// ---- Building together.
const me = "a".repeat(64), friend = "b".repeat(64), token = "2".repeat(24), OLD = [47, 48, 49];
const LINE = expect.stringMatching(/^Guest · b{6} needs to reload first\. Your change is kept, and goes in after that\.$/);
async function hosting(world: Recipe) {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
  vi.stubGlobal("location", new URL("https://forge.test/")); vi.stubGlobal("document", { hidden: false }); vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("localStorage", { getItem: () => null, setItem() {}, removeItem() {} });
  const events = new Map<string, (...a: unknown[]) => void>(), rows = new Map<string, { act(): unknown }>(), said: string[] = [];
  const line = { self: { pubkey: me }, members: [{ pubkey: friend, name: "Guest" }], on: (k: string, f: never) => events.set(k, f), tellValue() {}, sendPose() {}, block() {}, leave() {} };
  const join = vi.spyOn(room, "join").mockResolvedValue(line as never), start = await stateRoot(world);
  const f = { root: start, panel: "team", ready: true, view: { active: true }, setMode() {}, cancel() {}, note() {}, wrist: { rows: (...r: unknown[]) => r }, recipe: () => world,
    async accept(r: Recipe, valid: () => boolean) { if (!valid()) return false; world = r; f.root = await stateRoot(r); return true; } };
  const team = new Coop({ controls: { add: (...i: { id: string; act(): unknown }[]) => i.forEach((x) => rows.set(x.id, x)), say: (t: string) => said.push(t) } } as never, f as never);
  const beat = async (n = 2) => { for (let i = 0; i < n; i++) { vi.advanceTimersByTime(1500); for (let k = 0; k < 20; k++) await new Promise((r) => setTimeout(r, 1)); } };
  await rows.get("team-host")!.act();
  const ask = async (reads: number[], from = start, t = token) => { events.get("value")!({ pubkey: friend }, "forge:join", { host: me, session: join.mock.calls[0]![0]!.name!.slice(6), token: t, start: from, seen: 0, reads }); await rows.get("team-allow-0")!.act(); };
  return { team, said, beat, ask, start, world: () => world };
}
it("holds a character back while somebody's page doesn't read 50, and puts it in once they have reloaded", async () => {
  const plain = normalize({ seed: 26, studio: studio() }), e = await hosting(plain);
  await e.ask(OLD); await e.beat(); e.said.length = 0;
  const edit = difference(plain.studio!, park().studio!);
  expect(edit).toEqual({ patch: [["cast", 0, 0, cast]] });
  e.team.propose(edit); await e.beat();
  expect([e.said, e.world().studio!.cast, e.team.waits]).toEqual([[LINE], undefined, true]);
  await e.ask(READS, e.start, "3".repeat(24)); await e.beat(4);
  expect([e.world().format, e.world().studio!.cast, e.team.waits]).toEqual([50, cast, false]);
  // Taken away again, nothing of it is left, and a page of before may come in.
  expect(applyEdit(e.world(), difference(e.world().studio!, plain.studio!))).toEqual(plain);
});
it("doesn't let an older page into a world that holds characters by now", async () => {
  const plain = normalize({ seed: 26, studio: studio() }), e = await hosting(plain);
  e.team.propose(difference(plain.studio!, park().studio!)); await e.beat(4);
  expect(e.world().format).toBe(50);
  await e.ask(OLD); expect(e.said.at(-1)).toMatch(/needs to reload first\.$/);
  await e.ask(READS); expect(e.said.at(-1)).toMatch(/^Approved/);
});
it("says the same to a page that asks from another world because it can't open this one", async () => {
  const e = await hosting(park()), other = "ab".repeat(e.start.length / 2);
  await e.ask(OLD, other); expect(e.said.at(-1)).toMatch(/needs to reload first\.$/);
  await e.ask(READS, other); expect(e.said.at(-1)).toMatch(/^Different world revision/);
});
