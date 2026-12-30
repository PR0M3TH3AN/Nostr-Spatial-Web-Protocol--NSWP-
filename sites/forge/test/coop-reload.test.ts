// World format 49 in co-op: a page from before it can't take water at any height, and an edit carries no format number. So nothing that
// needs it goes out while somebody's page doesn't say that it reads it, and what was drawn waits instead of being lost.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { room } from "nswp-sdk";
import { readValueWord } from "../../../packages/sdk/src/room-values.js";
import { applyEdit, difference, rebase } from "../src/collaboration.js";
import { Coop, SAYS } from "../src/coop.js";
import { normalize, READS, stateRoot, type Recipe } from "../src/voxel/recipe.js";
import { studio, type Studio } from "../src/voxel/studio.js";

const T = 160000, me = "a".repeat(64), friend = "b".repeat(64), third = "c".repeat(64), session = "1".repeat(24), token = "2".repeat(24);
const LINE = /^Guest · [abc]{6} needs to reload first\. Your change is kept, and goes in after that\.$/;
const mountain = () => normalize({ seed: 4, boundsMm: [-T, -128000, -T, T, 384000, T], terrain: { baseMm: 60000, heightMm: 0 }, studio: studio(),
  edits: [{ id: 1, op: "add", radiusMm: 64000, pointsMm: [[90000, 60000, 90000]], profile: { curve: "linear", core: 0, height: 9000, noise: 0, scale: 8000, pitchMm: 1000 } }] } as unknown as Recipe);
const pond = (x: number, level: number) => ({ kind: "pond", natural: true, after: 0, radius: 6000, depth: 1500, points: [[x, 0, level]] }) as NonNullable<Studio["marks"]>[number];
const add = (r: Recipe, m: ReturnType<typeof pond>) => difference(r.studio!, { ...r.studio!, marks: [...(r.studio!.marks ?? []), m] });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

/** The browser's own small store, which a closed page leaves behind. */
const device = new Map<string, string>();
beforeEach(() => device.clear());
async function editor(self = me, world = mountain()) {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
  vi.stubGlobal("location", new URL("https://forge.test/#forge-invite=" + session + "." + friend));
  vi.stubGlobal("document", { hidden: false });
  const page = new Map<string, () => void>();
  vi.stubGlobal("addEventListener", (k: string, f: () => void) => page.set(k, f));
  vi.stubGlobal("localStorage", { getItem: (k: string) => device.get(k) ?? null, setItem: (k: string, v: string) => device.set(k, v), removeItem: (k: string) => device.delete(k) });
  const events = new Map<string, (...a: unknown[]) => void>(), rows = new Map<string, { act(t?: string): unknown }>(), said: string[] = [];
  const line = { self: { pubkey: self }, members: [me, friend, third].filter((k) => k !== self).map((pubkey) => ({ pubkey, name: "Guest" })),
    on: (k: string, f: never) => events.set(k, f), tellValue: vi.fn(), sendPose: vi.fn(), block: vi.fn(), leave: vi.fn() };
  const join = vi.spyOn(room, "join").mockResolvedValue(line as never);
  const f = { root: await stateRoot(world), panel: "team", ready: true, view: { active: true }, setMode() {}, cancel() {}, note() {}, wrist: { rows: (...r: unknown[]) => r }, recipe: () => world,
    async accept(r: Recipe, valid: () => boolean) { if (!valid()) return false; world = r; f.root = await stateRoot(r); return true; },
    async change(s: Studio) { world = normalize({ ...world, format: undefined, studio: s } as Recipe); f.root = await stateRoot(world); } };
  const team = new Coop({ controls: { add: (...i: { id: string; act(): unknown }[]) => i.forEach((x) => rows.set(x.id, x as never)), say: (t: string) => said.push(t) } } as never, f as never);
  const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 1)); };
  const beat = async (n = 2) => { for (let i = 0; i < n; i++) { vi.advanceTimersByTime(1500); await settle(); } };
  const told = (to: string) => line.tellValue.mock.calls.filter((c) => c[1] === to).map((c) => readValueWord(c[0] as string)!);
  return { close: () => { page.get("pagehide")!(); vi.clearAllTimers(); }, team, f, said, line, beat, settle, told, world: () => world, act: (id: string) => rows.get(id)!.act(),
    hears: (who: string, key: string, v: unknown) => events.get("value")!({ pubkey: who }, key, v), gone: (who: string) => { line.members = line.members.filter((m) => m.pubkey !== who); events.get("leave")!({ pubkey: who }); },
    session: () => join.mock.calls[0]![0]!.name!.slice(6) };
}
/** Me as the host, and builders whose pages say what they read, or say nothing as every page before this one. */
async function hosting(...builders: [string, number[] | undefined][]) {
  const e = await editor(); await e.act("team-host");
  const start = e.f.root, ask = (who: string, reads?: number[], t = token) => e.hears(who, "forge:join", { host: me, session: e.session(), token: t, start, seen: 0, ...(reads ? { reads } : {}) });
  for (const [who, reads] of builders) { ask(who, reads); await e.act("team-allow-0"); }
  await e.settle(); e.said.length = 0;
  return { ...e, ask, start };
}

it("says which new formats this page reads", () => {
  // These tests read what the Library reads: 35 with models up to 4 m.
  expect(READS).toEqual([35, 47, 48, 49, 50, 51, 52, 53]);
});

it("says that everyone needs to reload before the first pond high up, and puts nothing into a world somebody can't read", async () => {
  const e = await hosting([friend, undefined]);
  e.team.propose(add(e.world(), pond(0, 60000))); await e.beat();
  expect(e.said).toEqual([expect.stringMatching(LINE)]);
  expect([e.world().format, e.world().studio!.marks, e.f.root]).toEqual([5, undefined, e.start]);
  expect(e.told(friend).some((v) => v.name.startsWith("forge:op"))).toBe(false);
  // Everything else goes on as before.
  e.team.propose({ stroke: { id: 2, op: "add", radiusMm: 500, pointsMm: [[0, 60000, 0]] } }); await e.beat();
  expect(e.world().edits).toHaveLength(2); expect(e.team.waits).toBe(true);
});

it("puts the pond in by itself once they have reloaded, and sends it to them", async () => {
  const e = await hosting([friend, undefined]);
  e.team.propose(add(e.world(), pond(0, 60000))); await e.beat();
  // Their page loads again: a new token, and now it says what it reads.
  e.ask(friend, READS, "3".repeat(24)); await e.act("team-allow-0"); await e.beat(4);
  expect(e.world().studio!.marks).toMatchObject([{ kind: "pond", points: [[0, 0, 60000]] }]);
  expect([e.world().format, e.team.waits]).toEqual([49, false]);
  expect(e.told(friend).some((v) => v.name.startsWith("forge:op"))).toBe(true);
});

it("goes on without a word where every page reads it", async () => {
  const e = await hosting([friend, READS]);
  e.team.propose(add(e.world(), pond(0, 60000))); await e.beat();
  expect(e.said).not.toContainEqual(expect.stringMatching(LINE)); expect(e.world().format).toBe(49);
});

it("counts everybody: one older page among three is enough", async () => {
  const e = await hosting([friend, READS], [third, undefined]);
  await e.beat();
  expect((e.told(friend).at(-1)!.value as { reads?: number[] }).reads).toEqual([]);
  e.team.propose(add(e.world(), pond(0, 60000))); await e.beat();
  expect([e.said, e.world().format]).toEqual([[expect.stringMatching(LINE)], 5]);
  e.gone(third); await e.beat();
  expect(e.world().format).toBe(49);
});

it("keeps a builder's own pond while the host's page is the older one, and puts it into their copy when co-op ends", async () => {
  const e = await editor(); await e.act("team-accept");
  const mine = (e.told(friend)[0]!.value as { token: string; reads: number[] }), start = e.f.root;
  expect(mine.reads).toEqual(SAYS);
  const board = { session, start, head: start, revision: 0, seats: [{ key: me, token: mine.token, from: 0, ack: 0, rejected: 0 }] };
  e.hears(friend, "forge:host", board); await e.settle(); e.said.length = 0;
  e.team.propose(add(e.world(), pond(0, 60000))); await e.beat();
  expect(e.said).toEqual([expect.stringMatching(LINE)]); expect(e.told(friend).some((v) => v.name === "forge:edit")).toBe(false);
  e.gone(friend); await e.settle();
  expect(e.world().studio!.marks).toHaveLength(1); expect([e.world().format, e.team.active, e.team.waits]).toEqual([49, false, false]);
});

it("takes back what waits with Undo, and of a slider moved twice keeps the last", async () => {
  const e = await hosting([friend, undefined]), low = add(e.world(), pond(0, 20000));
  e.team.propose(low); await e.beat(); expect(e.world().format ?? 0).toBeLessThan(47);
  const to = (level: number) => difference(e.world().studio!, { ...e.world().studio!, marks: [pond(0, level)] });
  e.team.propose(to(50000)); e.team.propose(to(60000)); e.team.propose(add(e.world(), pond(40000, 60000)));
  expect(e.team.takeBack()).toBe(true); expect(e.team.waits).toBe(true);
  e.gone(friend); await e.beat();
  expect(e.world().studio!.marks!.map((m) => m.points)).toEqual([[[0, 0, 60000]]]);
  expect(e.team.takeBack()).toBe(false);
});

it("doesn't let an older page into a world that already holds such water", async () => {
  const e = await hosting([friend, READS]);
  e.team.propose(add(e.world(), pond(0, 60000))); await e.beat(4);
  e.ask(third); await e.act("team-allow-0");
  expect(e.said.at(-1)).toMatch(/needs to reload first\.$/);
  e.ask(third, READS); await e.act("team-allow-0");
  expect(e.said.at(-1)).toMatch(/^Approved/);
});

it("finds what a waiting change belongs to after others went on", () => {
  const r = applyEdit(mountain(), add(mountain(), pond(0, 20000))), was = r.studio!, more = { ...was, marks: [pond(-50000, 20000), ...was.marks!] };
  const raise = difference(was, { ...was, marks: [pond(0, 60000)] }), extra = difference(was, { ...was, marks: [...was.marks!, pond(30000, 60000)] });
  const after = (e: ReturnType<typeof difference>, now: Studio) => applyEdit({ ...r, studio: now }, rebase(e, was, now)!).studio!.marks!.map((m) => m.points[0]);
  expect(after(raise, more)).toEqual([[-50000, 0, 20000], [0, 0, 60000]]);
  expect(after(extra, more)).toEqual([[-50000, 0, 20000], [0, 0, 20000], [30000, 0, 60000]]);
  expect(after(extra, { ...was, marks: undefined })).toEqual([[30000, 0, 60000]]);
  expect(rebase(raise, was, { ...was, marks: undefined })).toBeUndefined();
});

it("keeps what waits when the page is closed, and puts it in once that world is open again, and into no other", async () => {
  const e = await hosting([friend, undefined]);
  e.team.propose({ stroke: { id: 2, op: "add", radiusMm: 500, pointsMm: [[0, 60000, 0]] } }); await e.beat();
  e.team.propose(add(e.world(), pond(0, 60000))); e.team.propose(add(e.world(), pond(40000, 60000)));
  const left = e.world(); e.close(); await e.settle();
  expect([e.world(), device.size]).toEqual([left, 1]);
  const other = await editor(); await other.beat(); expect([other.world().studio!.marks, device.size]).toEqual([undefined, 1]); other.close();
  // Outside Overview too: the page opens in Edit.
  const again = await editor(me, left); again.f.view.active = false; await again.beat(4);
  expect(again.world().studio!.marks!.map((m) => m.points[0]![0])).toEqual([0, 40000]);
  expect([again.world().edits.length, again.team.waits, device.size]).toEqual([2, false, 0]);
  again.close(); const third = await editor(me, left); await third.beat(); expect(third.world().studio!.marks).toBeUndefined();
});

it("on foot with no room for its bank: it stays kept, and goes in once they stand elsewhere", async () => {
  const e = await editor(); await e.beat(); e.f.view.active = false;
  device.set("forge-coop-waits", JSON.stringify({ root: e.f.root, edits: [add(e.world(), pond(0, 60000))] }));
  const change = e.f.change; e.f.change = async () => {};
  await e.beat(3); expect([e.world().studio!.marks, e.team.waits]).toEqual([undefined, true]);
  e.f.change = change; await e.beat(); expect([e.world().studio!.marks!.length, e.team.waits]).toEqual([1, false]);
});

it("holds a sign at 60 m back in the same way (format 51), and lets it out once everyone reads it", async () => {
  const e = await hosting([friend, [35, 47, 48, 49]]), s = e.world().studio!;
  const sign = { id: "0123456789ab", x: 0, y: 60000, z: 0, yaw: 0, tilt: 0, width: 1000, color: 0, text: "Hi", next: "", font: "serif", style: "Plaque", action: "none", channel: 1 } as const;
  // On low ground they can take it.
  e.team.propose(difference(s, { ...s, signs: [{ ...sign, y: 20000 }] })); await e.beat();
  expect([e.world().studio!.signs!.length, e.team.waits]).toEqual([1, false]);
  const low = e.world().studio!;
  e.team.propose(difference(low, { ...low, signs: [sign] })); await e.beat();
  expect(e.said).toEqual([expect.stringMatching(LINE)]);
  expect([e.world().format, e.world().studio!.signs![0]!.y]).toEqual([5, 20000]);
  e.ask(friend, READS, "3".repeat(24)); await e.act("team-allow-0"); await e.beat(4);
  expect([e.world().format, e.world().studio!.signs![0]!.y, e.team.waits]).toEqual([51, 60000, false]);
});

// ---- a pattern of its own on one piece (format 47)
const built = () => normalize({ ...mountain(), format: undefined, studio: { ...studio(), blocks: [{ type: "wall", x: 0, y: 60000, z: 0, w: 4000, d: 200, h: 3000, thickness: 200, finish: "orange" }] } } as unknown as Recipe);
const bricks = (r: Recipe) => difference(r.studio!, { ...r.studio!, blocks: [{ ...r.studio!.blocks[0]!, tint: 0x9a4f3a, look: { pattern: "brick" as const, joint: 0xcfc6b8, scale: 50 } }] });

it("puts no brick on a wall while somebody's page would leave it out without a word, and both worlds stay as they were", async () => {
  const e = await editor(me, built()); await e.act("team-host");
  const start = e.f.root;
  e.hears(friend, "forge:join", { host: me, session: e.session(), token, start, seen: 0 }); await e.act("team-allow-0"); await e.settle(); e.said.length = 0;
  e.team.propose(bricks(e.world())); await e.beat();
  expect([e.said, e.world().studio!.blocks[0]!.look, e.f.root]).toEqual([[expect.stringMatching(LINE)], undefined, start]);
  expect(e.told(friend).some((v) => v.name.startsWith("forge:op"))).toBe(false);
  // Undo takes it back before it ever went in. Once they have reloaded, the next one goes in and out to them.
  expect(e.team.takeBack()).toBe(true); expect(e.team.waits).toBe(false);
  e.hears(friend, "forge:join", { host: me, session: e.session(), token: "3".repeat(24), start, seen: 0, reads: READS }); await e.act("team-allow-0"); await e.beat(4);
  e.team.propose(bricks(e.world())); await e.beat();
  expect([e.world().format, e.world().studio!.blocks[0]!.look?.pattern, e.team.waits]).toEqual([47, "brick", false]);
  expect(e.told(friend).some((v) => v.name.startsWith("forge:op"))).toBe(true);
});

it("keeps a builder's own bricks to themselves while the host's page is from before the patterns", async () => {
  const e = await editor(me, built()); await e.act("team-accept");
  const mine = e.told(friend)[0]!.value as { token: string }, start = e.f.root;
  e.hears(friend, "forge:host", { session, start, head: start, revision: 0, seats: [{ key: me, token: mine.token, from: 0, ack: 0, rejected: 0 }] }); await e.settle(); e.said.length = 0;
  e.team.propose(bricks(e.world())); await e.beat();
  expect([e.said, e.f.root, e.team.waits]).toEqual([[expect.stringMatching(LINE)], start, true]);
  expect(e.told(friend).some((v) => /propos|op/.test(v.name) && JSON.stringify(v.value).includes("brick"))).toBe(false);
});
