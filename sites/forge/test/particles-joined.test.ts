// The particle panel joined with the Forge of 29 December 2026 (world format 49), in a build that keeps the panel closed: worlds made
// before keep every byte, worlds with effects open and go back unchanged, and nobody gets words in co-op that their page doesn't know.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { room } from "nswp-sdk";
import { original } from "../src/catalog.js";
import { applyEdit, difference, rebase, type Edit } from "../src/collaboration.js";
import { Coop } from "../src/coop.js";
import { empty } from "../src/effect-editor.js";
import { preset, site, type OwnEffect, type Site } from "../src/fx-data.js";
import { opening } from "../src/opening.js";
import { particleEditor } from "../src/particle-switch.js";
import { normalize, READS, recipeText, stateRoot, type Recipe } from "../src/voxel/recipe.js";
import { studio, type Studio } from "../src/voxel/studio.js";
import { forge } from "./particle-fixture.js";
import before from "./worlds-before-particles.json" with { type: "json" };

const T = 160000, own = (id: number, name: string, more: Partial<OwnEffect> = {}): OwnEffect => ({ ...empty, id, name, ...more });
const pond = { kind: "pond", natural: true, after: 0, radius: 6000, depth: 1500, points: [[0, 0, 60000]] } as NonNullable<Studio["marks"]>[number];
const mountain = (s: Partial<Studio>) => normalize({ seed: 4, boundsMm: [-T, -128000, -T, T, 384000, T], terrain: { baseMm: 60000, heightMm: 0 }, studio: { ...studio(), ...s },
  edits: [{ id: 1, op: "add", radiusMm: 64000, pointsMm: [[90000, 60000, 90000]], profile: { curve: "linear", core: 0, height: 9000, noise: 0, scale: 8000, pitchMm: 1000 } }] });
const painted = (effects: object, sites?: Site[]): Partial<Studio> => ({ paint: { ...original, effects }, ...(sites ? { effects: sites } : {}) });
const placed = (id: number): Site => ({ ...site("Emitter"), burst: "Embers", own: id });
beforeEach(() => { expect(particleEditor.open).toBe(false); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

it.each(Object.entries(before))("keeps every byte of a world from before: %s", async (_, text) => {
  expect(recipeText(JSON.parse(text))).toBe(text);
  // Opened, changed, changed back and kept by the Forge itself.
  const { f } = await forge(JSON.parse(text)), was = f.blockout.state;
  await f.change({ ...was, fill: was.fill === 40 ? 41 : 40 });
  await f.undo();
  const kept = await opening(new URL("https://forge.test/?resume=1"));
  expect(recipeText(kept.recipe)).toBe(text);
});
it("opens a world with effects of its own, and saves it back as it was after something else in it changed", async () => {
  const r = normalize({ seed: 7, studio: { ...studio(), ...painted({ own: [own(3, "Marsh light", { look: "Star", also: [{ ...empty, title: "Haze", every: 4 }] })], stamp: { ...site("Emitter"), own: 3 },
    recipes: { Fire: { ...preset("Fire"), glow: 90, burns: 0 } } }, [placed(3), { ...site("Paint"), own: 3, path: [[900, 0, 0]] }]) } });
  expect(r.format).toBe(48);
  const { f } = await forge(JSON.parse(recipeText(r)));
  expect(recipeText(f.recipe())).toBe(recipeText(r));
  await f.change({ ...f.blockout.state, fill: 33 });
  const kept = (await opening(new URL("https://forge.test/?resume=1"))).recipe;
  expect(kept.studio!.fill).toBe(33);
  expect([kept.format, kept.studio!.paint, kept.studio!.effects]).toEqual([48, r.studio!.paint, r.studio!.effects]);
});
it("says 48 for a world that has effects of its own and high water: the Forge before reads 49, and not 48", () => {
  const both = mountain({ marks: [pond], ...painted({ own: [own(1, "Mist")] }, [placed(1)]) });
  expect([mountain({ marks: [pond] }).format, both.format]).toEqual([49, 48]);
  expect(recipeText(JSON.parse(recipeText(both)))).toBe(recipeText(both));
  expect(both.studio!.marks).toHaveLength(1);
  // The same where the effects are in the world around it, and the high water isn't.
  const inside = normalize({ seed: 1, studio: { ...studio(), ...painted({ own: [own(1, "Mist")] }) } });
  const around = mountain({ marks: [pond], backdrop: { source: inside, scale: 8, yaw: 0, x: 0, y: 0, z: 0 } });
  expect([inside.format, around.format]).toEqual([48, 48]);
});

// ---- Building together.
const me = "a".repeat(64), friend = "b".repeat(64), third = "c".repeat(64), token = "2".repeat(24), OLD = [47, 49];
const LINE = "Everyone here needs to reload first. What you drew is kept, and goes in after that.";
async function hosting(world: Recipe, ...builders: [string, number[]][]) {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
  vi.stubGlobal("location", new URL("https://forge.test/")); vi.stubGlobal("document", { hidden: false }); vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("localStorage", { getItem: () => null, setItem() {}, removeItem() {} });
  const events = new Map<string, (...a: unknown[]) => void>(), rows = new Map<string, { act(): unknown }>(), said: string[] = [], records: { edit: Edit }[] = [];
  const line = { self: { pubkey: me }, members: [friend, third].map((pubkey) => ({ pubkey, name: "Guest" })), on: (k: string, f: never) => events.set(k, f), tellValue() {}, sendPose() {}, block() {}, leave() {} };
  const join = vi.spyOn(room, "join").mockResolvedValue(line as never), start = await stateRoot(world);
  const f = { root: start, panel: "team", ready: true, view: { active: true }, setMode() {}, cancel() {}, note() {}, wrist: { rows: (...r: unknown[]) => r }, recipe: () => world,
    async accept(r: Recipe, valid: () => boolean) { if (!valid()) return false; world = r; f.root = await stateRoot(r); return true; } };
  const team = new Coop({ controls: { add: (...i: { id: string; act(): unknown }[]) => i.forEach((x) => rows.set(x.id, x)), say: (t: string) => said.push(t) } } as never, f as never);
  const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 1)); };
  const beat = async (n = 2) => { for (let i = 0; i < n; i++) { vi.advanceTimersByTime(1500); await settle(); } };
  await rows.get("team-host")!.act();
  const ask = (who: string, reads: number[], t = token, from = start) => events.get("value")!({ pubkey: who }, "forge:join", { host: me, session: join.mock.calls[0]![0]!.name!.slice(6), token: t, start: from, seen: 0, reads });
  for (const [who, reads] of builders) { ask(who, reads); await rows.get("team-allow-0")!.act(); }
  await settle(); said.length = 0;
  return { team, said, beat, ask, start, records: () => (team as unknown as { live: { records: typeof records } }).live.records, world: () => world, act: (id: string) => rows.get(id)!.act(),
    draw: async (s: Partial<Studio>) => { team.propose(difference(world.studio!, normalize({ ...world, format: undefined, studio: { ...world.studio!, ...s } } as Recipe).studio!)); await beat(); } };
}
const meadow = (s: Partial<Studio> = {}) => normalize({ seed: 7, studio: { ...studio(), ...s } });
const longer = (edit: Edit) => (edit as { patch: unknown[][] }).patch.some((p) => p.length === 3);

it("sends a change of a built-in effect to an older page in words that page knows", async () => {
  const e = await hosting(meadow(painted({ recipes: { Fire: preset("Fire") } })), [friend, OLD]);
  await e.draw(painted({ recipes: { Fire: { ...preset("Fire"), rate: 77 } } }));
  expect(e.world().studio!.paint!.effects!.recipes!.Fire!.rate).toBe(77);
  expect([e.said, longer(e.records()[0].edit)]).toEqual([[], false]);
});
it("keeps an effect of one's own until everybody has reloaded, and then puts it in", async () => {
  const e = await hosting(meadow(), [friend, OLD]);
  await e.draw(painted({ own: [own(1, "Mist")] }));
  expect([e.said, e.world().format, e.team.waits]).toEqual([[LINE], undefined, true]);
  e.ask(friend, READS, "3".repeat(24)); await e.act("team-allow-0"); await e.beat(4);
  expect([e.world().studio!.paint!.effects!.own!.map((o) => o.name), e.world().format, e.team.waits]).toEqual([["Mist"], 48, false]);
});
it("keeps two new effects that were made while it waited, though each took the first free number", async () => {
  const e = await hosting(meadow(), [friend, OLD]);
  await e.draw(painted({ own: [own(1, "Mist")] })); await e.draw(painted({ own: [own(1, "Glow")] }));
  e.ask(friend, READS, "3".repeat(24)); await e.act("team-allow-0"); await e.beat(8);
  expect(e.world().studio!.paint!.effects!.own!.map((o) => [o.id, o.name])).toEqual([[1, "Mist"], [2, "Glow"]]);
});
it("lets nobody in whose page doesn't know the words of the edits since", async () => {
  const e = await hosting(meadow(painted({ recipes: { Fire: preset("Fire") } })));
  await e.draw(painted({ recipes: { Fire: { ...preset("Fire"), rate: 77 } } })); await e.draw({ fill: 12 });
  expect(longer(e.records()[0].edit)).toBe(true);
  e.ask(friend, OLD); await e.act("team-allow-0");
  expect(e.said.at(-1)).toMatch(/needs to reload first/);
});
it("says when the next change can go out", async () => {
  const e = await hosting(meadow(), [friend, READS]);
  e.team.propose(difference(meadow().studio!, meadow(painted({ own: [own(1, "Mist")] })).studio!));
  expect(e.world().studio!.paint).toBeUndefined();
  let done = false;
  void e.team.settled().then(() => { done = true; });
  await e.beat();
  expect([done, e.world().studio!.paint!.effects!.own!.length]).toEqual([true, 1]);
});

it("finds a waiting change of an effect again after others added theirs, and says when it is gone", () => {
  const was = meadow(painted({ own: [own(1, "A"), own(2, "B")] })), mine = difference(was.studio!, meadow(painted({ own: [own(1, "A"), own(2, "B", { rate: 99 })] })).studio!);
  const now = meadow(painted({ own: [own(4, "New"), own(1, "A"), own(2, "B")] }));
  expect(applyEdit(now, rebase(mine, was.studio, now.studio)!).studio!.paint!.effects!.own!.map((o) => [o.name, o.rate])).toEqual([["New", empty.rate], ["A", empty.rate], ["B", 99]]);
  expect(rebase(mine, was.studio, meadow(painted({ own: [own(1, "A")] })).studio)).toBeUndefined();
});
it("gives what was placed in the same change the effect's new number", () => {
  const was = meadow(), mine = difference(was.studio!, meadow(painted({ own: [own(1, "Mine")] }, [placed(1)])).studio!);
  const now = meadow(painted({ own: [own(1, "Theirs")] }, [placed(1)]));
  const { paint, effects } = applyEdit(now, rebase(mine, was.studio, now.studio)!).studio!;
  expect(paint!.effects!.own!.map((o) => [o.id, o.name])).toEqual([[1, "Theirs"], [2, "Mine"]]);
  expect(effects!.map((s) => s.own)).toEqual([1, 2]);
});
it("keeps the effects others made when a waiting change replaces all the paint", () => {
  const was = meadow(), mine = difference(was.studio!, meadow({ paint: { ...original, water: "Marsh" } }).studio!), now = meadow(painted({ own: [own(1, "Theirs")] }));
  const { paint } = applyEdit(now, rebase(mine, was.studio, now.studio)!).studio!;
  expect([paint!.water, paint!.effects!.own!.map((o) => o.name)]).toEqual(["Marsh", ["Theirs"]]);
});
