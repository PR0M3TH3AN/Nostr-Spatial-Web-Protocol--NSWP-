// "What this room costs": the order of its turns, the pieces that go, what a stop or somebody leaving does, and going on after a crash.
import { drawingOf } from "../src/drawn-by.js";
import "../place-switches.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Color, type Object3D } from "three";
import { closeCheaper, closeRows, CloseRoom, CloseStop } from "../src/close-room-stop.js";
import { eveningCheaper } from "../src/room-atmosphere.js";
import { atmosphereRows, AtmosphereStop } from "../src/room-atmosphere-stop.js";
import { settingsTaken } from "../src/test-settings.js";
import { guardOpening } from "../src/room-opening.js";
import { cornersCarry } from "../src/pixel-work.js";
import { keep, kept, ranAs, sendKept, type Result } from "../src/outbox.js";
import { CostRun, type CostPage } from "../src/room-costs.js";
import { freshHex, roomCosts, type RunHead } from "../src/room-costs-body.js";
import { closedAt, costLines, doneSays, leftAfter, thereAndBack, turnsOf, whatItCosts, type Away, type CostTurn, type Part } from "../src/room-costs-plan.js";
import { RoomCosts } from "../src/room-costs-stop.js";
import { GuardCosts, type CostRoom } from "../src/room-costs-switches.js";
import { goesWhere, sharing, told } from "../src/share-tests.js";

vi.mock("nswp-sdk/three", async (real) => ({ ...(await real<object>()), runningBuild: () => "b".repeat(32) }));
vi.mock("nswp-sdk/menu", () => ({ arrivesUnseen: () => false }));

const every: Part[] = ["grain", "joints", "relief", "damage", "window-light", "tube-light", "spotlight", "dust", "marks", "contact-shadows", "furniture", "small-pieces", "outside", "close-up", "evening", "nothing"];
const stored = new Map<string, string>();
let answer: number | "none" = 204;
const post = vi.fn(async (_to: string, _init: RequestInit) => { if (answer === "none") throw Error("offline"); return { status: answer }; });
const ours = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/150.0.0.0 BitBrowser/1.5-2026-12-28 Wolvic/1.5-2026-12-28 Safari/537.36";
function page(agent = ours, more: object = {}) {
  const top = {};
  for (const [name, what] of Object.entries({
    fetch: post, window: Object.assign(top, { top }), location: new URL("https://forge.bitblocks.network/?tour=guard"), navigator: { userAgent: agent, ...more },
    document: { hidden: false, addEventListener() {}, removeEventListener() {} },
    localStorage: { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) },
  })) vi.stubGlobal(name, what);
}
beforeEach(() => { stored.clear(); post.mockClear(); answer = 204; sharing.on = true; page(); });
afterEach(() => vi.unstubAllGlobals());
const sent = () => post.mock.calls.map(([, init]) => JSON.parse(init.body as string));
const soon = () => new Promise((done) => setTimeout(done));

const turn = (name: Away, gpuMs: number | null = 20, more: Partial<CostTurn> = {}): CostTurn => ({ name, frames: 210, seconds: 5.01, longestMs: 43, gpuMs, MHz: gpuMs === null ? null : 545, readings: gpuMs === null ? 0 : 5, cpuMs: 6.4, draws: 412, triangles: 1_830_000, programs: 61, ...more });

it("takes each part away there and back, with the full room first, after every four parts and last", () => {
  const order = turnsOf(thereAndBack(every));
  expect(order).toHaveLength(41);
  expect(order.filter((n) => n === "full")).toHaveLength(9);
  expect(order.slice(0, 7)).toEqual(["full", "grain", "joints", "relief", "damage", "full", "window-light"]);
  expect(order.map((n, i) => (n === "full" ? i : -1)).filter((i) => i >= 0)).toEqual([0, 5, 10, 15, 20, 25, 30, 35, 40]);
  expect(order).toEqual([...order].reverse());
  for (const part of every) expect(order.filter((n) => n === part)).toHaveLength(2);
  expect(turnsOf(["grain", "dust"])).toEqual(["full", "grain", "dust", "full"]);
  expect(turnsOf([])).toEqual([]);
  // Only what stands between two full rooms counts; the rest is measured again.
  expect([0, 1, 4, 6, 9, 11].map((n) => closedAt(order, n))).toEqual([0, 0, 0, 6, 6, 11]);
  expect(leftAfter(order, 36)).toEqual(["damage", "relief", "joints", "grain"]);
});

it("puts a full room between two turns alike, so that it is never dark for two in a row", () => {
  // Every number of parts a room can have, one more with a wet floor.
  const all: Part[] = [...every.slice(0, 4), "reflections", ...every.slice(4)];
  for (let n = 1; n <= all.length; n++) {
    const parts = all.slice(-n), order = turnsOf(thereAndBack(parts));
    expect(order.some((name, i) => name === order[i + 1]), n + " parts").toBe(false);
    expect([order[0], order.at(-1), order.filter((name) => name !== "full").length]).toEqual(["full", "full", 2 * n]);
    // BitPulse takes 48 turns in a run and ten in a piece.
    expect(order.length).toBeLessThanOrEqual(48);
    const closed = order.flatMap((_, i) => (closedAt(order, i + 1) === i + 1 ? [i + 1] : []));
    expect(Math.max(...closed.map((at, i) => at - (closed[i - 1] ?? 0)))).toBeLessThanOrEqual(6);
    // Whatever is left after a stop makes a run with the same rules.
    for (const at of closed) { const rest = turnsOf(leftAfter(order, at)); expect(rest.some((name, i) => name === rest[i + 1])).toBe(false); }
  }
  expect(turnsOf(["nothing", "nothing"])).toEqual(["full", "nothing", "full", "nothing", "full"]);
});

it("holds each part against the full rooms beside it, at one clock, dearest first", () => {
  const said = whatItCosts([([["full", 40], ["window-light", 36], ["furniture", 30], ["full", 40.8]] as const).map(([name, ms]) => turn(name, ms, { MHz: 272.5 }))], 72);
  expect(said.costs.map((c) => [c.part, +c.ms.toFixed(2), Math.round(c.percent)])).toEqual([["furniture", 5.2, 26], ["window-light", 2.2, 11]]);
  expect(costLines(said)).toEqual({ list: ["Furniture and the rifle, without their shadows · 5.2 ms · 26%", "Window light · 2.2 ms · 11%"], ends: ["The graphics chip is what's slow here."] });
  expect(costLines(whatItCosts([[turn("full", 20), turn("dust", 20), turn("full", 21.2)]], 72)).ends).toContain("This run was uneven, please try it once more.");
  expect(whatItCosts([[turn("full", 5, { cpuMs: 21 }), turn("dust", 5), turn("full", 5, { cpuMs: 21 })]], 72).holds).toBe("processor");
  expect(whatItCosts([[turn("full", 9, { frames: 361 }), turn("dust", 9), turn("full", 9, { frames: 361 })]], 72).holds).toBe("nothing");
  // Without graphics time it is the time between pictures, and says so.
  const plain = whatItCosts([[turn("full", null), turn("nothing", null, { frames: 361 }), turn("full", null)]], 72);
  expect([plain.by, plain.holds]).toEqual(["frame", "graphics"]);
  expect(costLines(plain).ends.at(-1)).toMatch(/doesn't tell graphics time/);
});

const head = (): RunHead => ({ run: freshHex(), planned: 41, map: "guard", whole: true, lamps: "finished", picture: { width: 1680, height: 1760, samples: 4, route: "projection", backend: null } as never, overlap: false, ran: ranAs("xr"), session: "xr", hz: 72 });
it("makes a piece of exactly BitPulse's fields, and none of what can't be right", () => {
  const body = roomCosts(head(), 6, [turn("grain", 22.104), turn("full", 22.2, { longestMs: 43.004 })])!;
  expect(Object.keys(body)).toEqual("v project test synthetic nonce ran load session build map hz refreshSource run first planned room lamps picture turns".split(" "));
  expect(body).toMatchObject({ v: 16, project: "forge", test: "room-costs", synthetic: false, load: null, map: "guard", first: 6, planned: 41, room: "whole", lamps: "finished", picture: [1680, 1760, 4, "projection", null, false] });
  expect(body.turns).toEqual([["grain", 210, 501, 4300, 2210, 545, 5, 640, 412, 1830000, 61], ["full", 210, 501, 4300, 2220, 545, 5, 640, 412, 1830000, 61]]);
  // Nobody said which headset: ours counts as a Quest 3S, and says that nobody said so. Only in a real headset.
  expect(body.ran).toMatchObject({ browser: "bitbrowser", device: "quest_3s", deviceFrom: null });
  expect(roomCosts({ ...head(), session: "xr-emulated" }, 0, [turn("full")])!.turns[0]!.slice(4, 7)).toEqual([null, null, 0]);
  expect(roomCosts(head(), 40, [turn("full"), turn("full")])).toBeUndefined();
  expect(roomCosts(head(), 0, [turn("full", 20, { seconds: .5 })])).toBeUndefined();
  expect(roomCosts(head(), 0, [])).toBeUndefined();
  expect(roomCosts(head(), 0, [turn("full")], "" as never)).toBeUndefined();
  page("Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36");
  expect(roomCosts(head(), 0, [turn("full")])!.turns[0]!.slice(4, 7)).toEqual([null, null, 0]);
});

/** A room of names and a page of one's own clock. */
function stage(parts: Part[] = every) {
  const log: Away[] = [], state = { xr: true, picture: "1680", interruptions: 0, seen: true, programs: 61, ready: true, lent: false, held: false, away: "full" as Away, choices: "a" };
  let hear: Parameters<CostPage["listen"]>[0], now = 1000;
  const room: CostRoom = { map: "guard", parts: () => parts, away: (what) => { state.away = what; log.push(what); }, ready: () => state.ready, inPlace: () => true, whole: () => state.choices === "a", choices: () => state.choices, lamps: () => "finished", lend: (on) => { state.lent = on; } };
  const p: CostPage = {
    inXR: () => state.xr, picture: () => state.picture, interruptions: () => state.interruptions, seen: () => state.seen, programs: () => state.programs, listen: (f) => { hear = f; }, hold: (on) => { state.held = on; }, graphics: () => null,
    load: () => ({ end: async () => ({ load: { gpuMs: [state.away === "full" ? 2200 : 2000, 2300], gpuMHz: [545, 545], seconds: 5 } as never, overlap: true }) }),
  };
  /** Pictures until this is so. */
  const until = async (so: () => boolean) => { for (let i = 0; i < 60000; i++) { if (so()) return; now += 100; hear?.(now, 400, 1e6, 6); await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); } throw Error("It never came to that"); };
  return { log, state, room, page: p, until, get heard() { return !!hear; }, get now() { return now; }, skip(ms: number) { now += ms; } };
}

it("shows every state once before it counts, then counts each turn, and leaves the room as it was", async () => {
  const s = stage(), run = new CostRun(s.room, s.page, thereAndBack(every), () => {}), end = run.start();
  expect([s.state.lent, s.state.held]).toEqual([true, true]);
  await s.until(() => !run.running);
  const { turns, why, order } = await end;
  expect(why).toBe("");
  expect(turns.map((t) => t.name)).toEqual(order);
  // Not the picture of nothing: the room goes dark twice, as is said before the start, and no third time.
  expect(s.log.slice(0, 18)).toEqual(["full", "full", ...every.slice(0, -1), "full"]);
  expect(s.log.filter((n) => n === "nothing")).toHaveLength(2);
  expect(turns[0]).toMatchObject({ frames: 50, seconds: 5, longestMs: 100, gpuMs: 22, MHz: 545, readings: 5, cpuMs: 6, draws: 400, triangles: 1e6, programs: 61 });
  expect([s.state.away, s.state.lent, s.state.held, s.heard, run.overlap]).toEqual(["full", false, false, false, true]);
});

it("puts the room back whichever part is away when it is stopped", async () => {
  for (let i = 0; i < 41; i++) {
    const s = stage(), run = new CostRun(s.room, s.page, thereAndBack(every), () => {}), end = run.start();
    await s.until(() => run.at === i && s.state.away === run.order[i]);
    run.stop();
    expect([(await end).why, s.state.away, s.state.lent, s.state.held, s.heard]).toEqual(["Stopped.", "full", false, false, false]);
  }
});

it("does a turn again that somebody left, once, and ends the second time", async () => {
  const s = stage(), run = new CostRun(s.room, s.page, thereAndBack(every), () => {}), end = run.start();
  await s.until(() => run.at === 7 && s.state.away === run.order[7]);
  // Taken off: nothing is counted, and the room stands whole until they are back.
  s.state.interruptions++; s.state.seen = false;
  run.watch(s.now);
  expect([s.state.away, run.at, run.running]).toEqual(["full", 7, true]);
  s.skip(20_000); s.state.seen = true; s.state.interruptions++;
  await s.until(() => run.at === 8);
  expect(run.turns.map((t) => t.name)).toEqual(run.order.slice(0, 8));
  expect(run.turns.every((t) => t.longestMs === 100)).toBe(true);
  await s.until(() => s.state.away === run.order[8]);
  s.state.xr = false; run.watch(s.now); s.state.xr = true;
  // It warms up again first, and somebody who leaves then has spoiled nothing.
  const back = s.now;
  await s.until(() => s.now - back > 2000 && s.log.slice(-2).join() === "full," + run.order[8]);
  expect(run.at).toBe(8);
  s.state.interruptions++; run.watch(s.now);
  expect((await end).why).toBe("It was interrupted twice in the same place.");
  expect(run.closed).toHaveLength(6);
});

it("ends when nobody comes back, when the picture stays another one, and when the room isn't ready", async () => {
  for (const [spoil, why] of [[(s: ReturnType<typeof stage>) => { s.state.xr = false; }, "Nobody came back to it."], [(s: ReturnType<typeof stage>) => { s.state.picture = "1400"; }, "Nobody came back to it."], [(s: ReturnType<typeof stage>) => { s.state.ready = false; }, "The room wasn't ready in time."]] as const) {
    const s = stage(), run = new CostRun(s.room, s.page, thereAndBack(every), () => {}), end = run.start();
    await s.until(() => run.at === 2 && s.state.away === run.order[2]);
    spoil(s);
    await s.until(() => !run.running);
    expect([(await end).why, s.state.away]).toEqual([why, "full"]);
  }
});

it("begins a turn again when a shader was made while it counted, and names the parts that need another", async () => {
  const s = stage(["grain", "close-up"]), away = s.room.away, seen = new Set<Away>();
  s.room.away = (what) => { away(what); if (what === "close-up" && !seen.has(what)) { seen.add(what); s.state.programs += 3; } };
  const run = new CostRun(s.room, s.page, thereAndBack(["grain", "close-up"]), () => {}), end = run.start();
  await s.until(() => run.at === 1);
  await s.until(() => s.log.at(-1) === "grain");
  for (let i = 0; i < 20; i++) await s.until(() => s.now % 200 < 101);
  s.state.programs++;
  await s.until(() => !run.running);
  const { made, turns, why } = await end;
  expect([made, why, turns.length]).toEqual([["close-up"], "", 7]);
  expect(turns.every((t) => t.frames === 50)).toBe(true);
});

it("does a turn again in which no picture came for a long time, and ends the second time", async () => {
  const s = stage(), run = new CostRun(s.room, s.page, thereAndBack(every), () => {}), end = run.start();
  /** Pictures up to a turn that counts, and then none for a while. */
  const stall = async (r: CostRun) => { await s.until(() => r.at === 7 && (r as never as { phase: string }).phase === "count"); s.skip(5100); };
  await stall(run);
  await s.until(() => run.at === 8);
  expect(run.turns.every((t) => t.longestMs === 100)).toBe(true);
  run.stop();
  expect((await end).why).toBe("Stopped.");
  const two = new CostRun(s.room, s.page, thereAndBack(every), () => {}), over = two.start();
  await stall(two);
  await s.until(() => (two as never as { phase: string }).phase === "away");
  await stall(two);
  await s.until(() => !two.running);
  expect((await over).why).toBe("It was interrupted twice in the same place.");
  expect(two.closed).toHaveLength(6);
});

/** The stop's rows, on the stage above. */
function stop(s = stage(), xr = true, hz = 72, arrived = false, renderState: object = { layers: [{}] }) {
  const say = vi.fn(), signal = vi.fn(), session = { frameRate: hz, visibilityState: "visible", renderState, addEventListener() {}, removeEventListener() {} };
  s.state.xr = xr;
  const kit = { controls: { say, signal, add: vi.fn() }, editorXR: () => ({ getSession: () => (xr ? session : null), getCamera: () => ({ cameras: [{ viewport: { z: 1680, w: 1760 } }] }) }) };
  const costs = new RoomCosts(kit as never, { ready: true, inXR: xr, group: { visible: true } } as never, s.room, () => false, s.page), rows = costs.rows(arrived);
  const shown = () => rows.filter((r) => !r.hidden?.()).map((r) => (typeof r.label === "string" ? r.label : r.label()));
  const press = (id: string) => rows.find((r) => r.id === id && !r.hidden?.())!.act();
  return { s, costs, say, signal, shown, press };
}

it("ends its list with the way this device's walls are read, for whoever holds it, and sends nothing of it", async () => {
  const w = stop(), walls = () => w.shown().filter((l) => l.startsWith("Walls"));
  expect(walls()).toEqual([]);
  const end = w.costs.start()!;
  await w.s.until(() => !w.costs.running); await end; await soon();
  for (const [vectors, says] of [[31, "Walls · quick reading"], [28, "Walls · quick reading"], [27, "Walls · slow reading (27 of 28)"], [undefined, "Walls · slow reading (not known)"]] as const) { cornersCarry(vectors); expect(walls()).toEqual([says]); }
  expect(sent().length).toBeGreaterThan(0);
  expect(JSON.stringify(sent())).not.toMatch(/walls|reading|vector/i);
});

it("says the rate our own browser asks for where the headset doesn't tell it, the same in every piece", async () => {
  const w = stop(stage(), true, 0), end = w.costs.start()!;
  await w.s.until(() => !w.costs.running); await end; await soon();
  expect(new Set(sent().map((b) => `${b.hz} ${b.refreshSource}`))).toEqual(new Set(["72 declared"]));
});

it("asks the browser about the picture with its turns until it answers, and every piece says it", async () => {
  const s = stage(), plain = s.page.load, asked: boolean[] = [];
  s.page.load = (words) => { const nth = asked.push(words), own = plain(words)!; return { end: async () => ({ ...(await own.end()), told: words && nth > 2 ? { samples: 4, resolve: "copy", backend: "opengles" } : null, drawing: words && nth > 2 ? { foveation: 3, foveationDriver: 3, foveationTest: 24, pointTest: 210 } : null }) }; };
  const w = stop(s, true, 72, false, { baseLayer: {} }), end = w.costs.start()!;
  await w.s.until(() => !w.costs.running); await end; await soon();
  expect(asked.slice(0, 5)).toEqual([true, true, true, false, false]);
  expect(sent()).toHaveLength(8);
  expect(new Set(sent().map((b) => JSON.stringify(b.picture)))).toEqual(new Set([JSON.stringify([1680, 1760, 4, "base", "copy", true])]));
  expect(new Set(sent().map((b) => JSON.stringify(b.drawing)))).toEqual(new Set([JSON.stringify({ foveation: 3, foveationDriver: 3, foveationTest: 24, pointTest: 210 })]));
});

it("leaves the rate open in a browser that doesn't say", async () => {
  page(ours.replace(/ BitBrowser\S+/, " OculusBrowser/41.0"));
  const w = stop(stage(), true, 0), end = w.costs.start()!;
  await w.s.until(() => !w.costs.running); await end; await soon();
  const all = sent().length ? sent() : kept().map((r) => r.body as unknown as Record<string, unknown>);
  expect(all.length).toBeGreaterThan(0);
  expect(new Set(all.map((b) => `${b.hz} ${b.refreshSource}`))).toEqual(new Set(["null null"]));
});

it("sends eight pieces without a gap while it runs, and shows the list at the end", async () => {
  const w = stop();
  expect(w.shown().slice(0, 3)).toEqual([expect.stringMatching(/Twice the whole room goes dark for a few seconds/), goesWhere, "What this room costs · about 4 minutes"]);
  const end = w.costs.start()!;
  await w.s.until(() => w.costs.run!.at === 7);
  await soon();
  expect(sent()).toHaveLength(1);
  expect(w.shown()[0]).toBe("Stop measuring · 8 of 41");
  await w.s.until(() => !w.costs.running);
  await end; await soon();
  const all = sent();
  expect(all.map((b) => [b.first, b.turns.length])).toEqual([[0, 6], [6, 5], [11, 5], [16, 5], [21, 5], [26, 5], [31, 5], [36, 5]]);
  expect(all.flatMap((b) => b.turns.map((t: unknown[]) => t[0]))).toEqual(turnsOf(thereAndBack(every)));
  for (const same of ["run", "planned", "room", "lamps", "build", "hz", "map"]) expect(new Set(all.map((b) => JSON.stringify(b[same]))).size, same).toBe(1);
  expect(new Set(all.map((b) => JSON.stringify(b.picture)))).toEqual(new Set([JSON.stringify([1680, 1760, 4, "projection", null, true])]));
  expect(new Set(all.map((b) => b.nonce)).size).toBe(8);
  expect(all.every((b) => JSON.stringify(b).length < 3072)).toBe(true);
  expect(kept()).toEqual([]);
  expect(w.costs.list).toHaveLength(16);
  expect(w.shown()).toEqual(expect.arrayContaining(["Fine grain · 2.0 ms · 9%", "The graphics chip is what's slow here.", expect.stringMatching(/^BitPulse has all of it so far/)]));
  expect(w.signal).toHaveBeenCalledWith("show:room-costs");
  // The room is entered again: another page, the same device.
  expect(stop().costs.list).toEqual(w.costs.list);
});

it("offers to go on after a crash with only what is missing, under a new run number", async () => {
  const w = stop();
  void w.costs.start();
  await w.s.until(() => w.costs.run!.at === 38);
  await soon();
  const before = sent();
  expect(before.reduce((n, b) => n + b.turns.length, 0)).toBe(36);
  // The page is gone. Another one opens.
  const again = stop();
  expect(again.shown()).toContain("Go on where it stopped · about 1 minute");
  // Not with other choices: that would be another room.
  again.s.state.choices = "b";
  expect(again.costs.left).toEqual([]);
  again.s.state.choices = "a";
  const end = again.costs.start(true)!;
  expect(again.costs.run!.order).toEqual(["full", "damage", "relief", "joints", "grain", "full"]);
  await again.s.until(() => !again.costs.running);
  await end; await soon();
  const last = sent().at(-1);
  expect([last.first, last.planned, last.turns.length]).toEqual([0, 6, 6]);
  expect(last.run).not.toBe(before[0].run);
  expect(again.costs.list).toHaveLength(16);
  expect([again.costs.left, stop().costs.left]).toEqual([[], []]);
  expect(again.shown()).toContainEqual(expect.stringMatching(/^Measured at .+ · in 2 goes$/));
});

it("runs without sending where nothing may go, and says so before the start", async () => {
  page(ours, { doNotTrack: "1" });
  const w = stop();
  expect(w.shown()[1]).toMatch(/^Your browser asks not to be tracked, so nothing is sent\./);
  const end = w.costs.start()!;
  await w.s.until(() => !w.costs.running);
  await end;
  expect([post.mock.calls.length, w.costs.list.length]).toEqual([0, 16]);
  page(); vi.stubGlobal("window", { top: {} });
  expect(stop().shown()[1]).toBe("Nothing is sent from inside another site. Open the Forge by itself or through BitPortal. The list stands here either way.");
  page(); sharing.on = false;
  expect(stop().shown()[1]).toMatch(/^Sharing test results is off/);
  sharing.on = true;
  // On a screen nothing goes, whatever it measures.
  const desk = stop(stage(), false), over = desk.costs.start()!;
  await desk.s.until(() => !desk.costs.running);
  await over;
  expect(post).not.toHaveBeenCalled();
});

it("keeps a whole run beside the five results of other tests, and tries once more at the end", async () => {
  const other = (n: number): Result => ({ own: true, load: null, state: "unconfirmed", body: { v: 15, project: "forge", test: "room-parts", nonce: String(n).padStart(32, "0"), build: "a".repeat(32), ran: { day: "2026-12-28" }, turns: [] } as never });
  for (let n = 1; n <= 5; n++) keep(other(n));
  answer = "none";
  const w = stop(), end = w.costs.start()!;
  await w.s.until(() => !w.costs.running);
  await end; await soon();
  expect(kept().filter((r) => r.body.v === 16)).toHaveLength(8);
  expect(kept().filter((r) => r.body.v === 15)).toHaveLength(5);
  expect(w.shown()).toContain("BitPulse has 0 of 8 pieces. The rest is kept here.");
  // An older result isn't pushed out by the pieces, and they not by newer results.
  for (let n = 6; n <= 9; n++) keep(other(n));
  expect([kept().filter((r) => r.body.v === 16).length, kept().filter((r) => r.body.v === 15).length]).toEqual([8, 5]);
  answer = 204;
  const good = stop(), then = good.costs.start()!;
  await good.s.until(() => good.costs.run!.at === 3);
  answer = "none";
  await good.s.until(() => good.costs.run!.at === 12); await soon();
  answer = 204;
  await good.s.until(() => !good.costs.running);
  await then; await soon(); await soon();
  expect(good.shown()).toContainEqual(expect.stringMatching(/^BitPulse has all of it so far/));
});

/** A run of 41 turns that is stopped when this many are closed. */
async function stopped(at: number, w = stop()) {
  const end = w.costs.start()!;
  await w.s.until(() => w.costs.run!.at === at);
  w.costs.stop();
  await end; await soon();
  return w;
}

it.each(["a visit that isn't counted", "a browser that asks not to be tracked"])("never sends the pieces from %s by itself, at the run's end or later", async (visit) => {
  if (visit.startsWith("a visit")) stored.set("nswp:unseen", "1"); else page(ours, { doNotTrack: "1" });
  const w = stop(), end = w.costs.start()!;
  await w.s.until(() => w.costs.run!.at === 39);
  // Back to a plain visit before the run is over: what was measured until then stays.
  stored.delete("nswp:unseen"); page();
  await w.s.until(() => !w.costs.running);
  await end; await soon();
  const last = sent().map((b) => b.first);
  expect(last).toEqual([36]);
  await sendKept(() => {});
  expect(sent()).toHaveLength(1);
  expect(kept()).toHaveLength(7);
});

it("asks again before each piece it tries once more, and leaves out what BitPulse refused", async () => {
  answer = "none";
  const w = stop(), end = w.costs.start()!;
  await w.s.until(() => w.costs.run!.at === 39); await soon();
  post.mockClear();
  // The run's last piece and the first of the others go; sharing is switched off before that one is answered.
  let free!: () => void;
  post.mockImplementation(async () => { await new Promise<void>((done) => { free = done; }); return { status: 204 }; });
  await w.s.until(() => !w.costs.running); await end; await soon();
  expect(post).toHaveBeenCalledTimes(2);
  sharing.on = false; free(); await soon(); await soon();
  expect(post).toHaveBeenCalledTimes(2);
  stored.clear(); sharing.on = true; answer = 400;
  post.mockReset(); post.mockImplementation(async () => ({ status: 400 }));
  await stopped(12);
  expect([sent().length, new Set(sent().map((b) => b.nonce)).size]).toEqual([2, 2]);
  post.mockImplementation(async () => { if (answer === "none") throw Error("offline"); return { status: answer as number }; });
});

it("tries a piece once more from memory where the browser stored none, under the same rules", async () => {
  const full = () => vi.stubGlobal("localStorage", { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => { if (k === "forge:unsent-tests") throw Error("full"); stored.set(k, v); } });
  const run = async (at: (n: number) => void) => {
    const w = stop(), end = w.costs.start()!;
    for (const n of [3, 8, 39]) { await w.s.until(() => w.costs.run!.at === n); await soon(); at(n); }
    await w.s.until(() => !w.costs.running); await end; await soon(); await soon();
    return sent().map((b) => b.first);
  };
  full(); answer = "none";
  expect(await run((n) => { if (n === 8) answer = 204; })).toEqual([0, 6, 11, 16, 21, 26, 31, 36, 0]);
  // Switched off by the end, or when it was measured: it stays.
  post.mockClear(); answer = "none";
  expect(await run((n) => { if (n === 8) answer = 204; if (n === 39) sharing.on = false; })).toEqual([0, 6, 11, 16, 21, 26, 31]);
  post.mockClear();
  expect(await run((n) => { if (n === 8) sharing.on = true; })).toEqual([6, 11, 16, 21, 26, 31, 36]);
  // Stored and then removed is not the same as never stored.
  page(); post.mockClear(); answer = "none";
  expect(await run((n) => { if (n === 8) { answer = 204; stored.delete("forge:unsent-tests"); } })).toEqual([0, 6, 11, 16, 21, 26, 31, 36]);
});

it("keeps the last list and what was left until a new run has measured something", async () => {
  const w = await stopped(8);
  const { list, left } = stop().costs;
  expect([list.length, left.length]).toEqual([4, 28]);
  // Stopped while it warms up, in the first turns, or twice in one breath.
  for (const at of [0, 3]) await stopped(at, w);
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  const one = w.costs.start()!; w.costs.stop(); const two = w.costs.start()!;
  await one; expect(vi.getTimerCount()).toBe(1); w.costs.stop(); await two; expect(vi.getTimerCount()).toBe(0);
  vi.useRealTimers();
  for (const { costs } of [w, stop()]) expect([costs.list, costs.left]).toEqual([list, left]);
  expect(w.say.mock.lastCall![0]).toBe("Stopped. The last list still stands here.");
  // The page goes away in the first turns.
  const gone = stop(); void gone.costs.start(); await gone.s.until(() => gone.costs.run!.at === 3);
  expect(stop().costs.list).toEqual(list);
  await stopped(6, w);
  expect([w.costs.list.length, w.costs.left.length]).toEqual([4, 28]);
});

it("goes on only in the same kind of session, with the same picture and refresh rate", async () => {
  const w = await stopped(6);
  expect(w.costs.left).toHaveLength(28);
  expect(stop(stage(), true, 90).costs.left).toEqual([]);
  const smaller = stage(); smaller.state.picture = "1400";
  expect(stop(smaller).costs.left).toEqual([]);
  const flat = stop(stage(), false);
  expect(flat.costs.left).toEqual([]);
  // The list still stands, and says how to go on.
  expect(flat.costs.list).toHaveLength(4);
  expect(flat.shown()).toContainEqual(expect.stringMatching(/^Measured at .+ · not finished: stopped · go on in VR$/));
  vi.stubGlobal("__xr", {});
  expect(stop().costs.left).toEqual([]);
});

it("shows what goes where before the first start from the bar in a headset, and only then", async () => {
  const w = stop(stage(), true, 72, true);
  w.press("fg-costs-now");
  expect([w.costs.running, w.signal.mock.lastCall, w.say.mock.lastCall]).toEqual([false, ["show:room-costs"], ["Read first what is sent and where. Then press Start."]]);
  expect(w.shown()).toEqual(expect.arrayContaining([goesWhere, "Share test results"]));
  w.press("fg-costs-now");
  expect(w.costs.running).toBe(true);
  // Pressed again it stops, and from now on one press begins, on a later visit too.
  w.press("fg-costs-now");
  const later = stop(stage(), true, 72, true);
  later.press("fg-costs-now");
  expect(later.costs.running).toBe(true); later.costs.stop();
  // Whoever started it from the menu had it beside the button.
  stored.clear();
  const menu = stop(stage(), true, 72, true);
  menu.press("fg-costs"); menu.costs.stop(); menu.press("fg-costs-now");
  expect(menu.costs.running).toBe(true); menu.costs.stop();
  // Nothing goes, so there is nothing to read first.
  stored.clear(); sharing.on = false;
  const off = stop(stage(), true, 72, true);
  off.press("fg-costs-now"); expect(off.costs.running).toBe(true); off.costs.stop();
  sharing.on = true; stored.clear();
  const desk = stop(stage(), false, 72, true);
  desk.press("fg-costs-now"); expect(desk.costs.running).toBe(true); desk.costs.stop();
});

it("is one notice with the tests that begin by themselves: whoever has seen either isn't shown it again", () => {
  told.now();
  const w = stop(stage(), true, 72, true);
  w.press("fg-costs-now");
  expect([w.costs.running, w.signal.mock.calls]).toEqual([true, []]);
  expect(w.say.mock.lastCall![0]).toMatch(/ Its result goes to BitPulse\.$/);
  w.costs.stop();
  // And the other way round.
  stored.clear();
  const bar = stop(stage(), true, 72, true);
  expect(told.before).toBe(false);
  bar.press("fg-costs-now");
  expect([told.before, bar.costs.running]).toEqual([true, false]);
  // Inside another site nothing goes: nothing to show, and nothing said of BitPulse.
  stored.clear(); vi.stubGlobal("window", { top: {} });
  const away = stop(stage(), true, 72, true);
  away.press("fg-costs-now");
  expect([away.costs.running, told.before]).toEqual([true, false]);
  expect(away.say.mock.lastCall![0]).not.toContain("BitPulse");
  away.costs.stop();
});

/** Nobody switches anything. */
const still = { lend() {}, stands: () => true };

it("puts the real guard room back exactly after every part, and hides nothing that belongs to another", async () => {
  const { guardScene } = await import("../bake-place-scene.js"), { scene, model, b } = await guardScene();
  model.name = "";
  const mood = { on: true, setup: { ...eveningCheaper }, comes: eveningCheaper, inPlace: true, beside: "whole" } as never as { held?: unknown; lent?: boolean; beside: string }, close = { on: true, setup: { ...closeCheaper }, comes: closeCheaper, beside: "whole" } as { held?: unknown };
  const costs = new GuardCosts({ group: model, blockout: b } as never, scene, mood as never, close as never, still), contacts = b.coatings.shade.contacts;
  const state = () => { const all: unknown[] = [scene.background, contacts.amount.value, mood.held, close.held]; scene.traverse((o: Object3D) => all.push(o.layers.mask, o.visible)); return all; };
  const was = state(), found = costs.parts();
  expect(contacts.amount.value).toBeGreaterThan(0);
  expect(found).toEqual(expect.arrayContaining(["grain", "joints", "relief", "damage", "window-light", "tube-light", "spotlight", "dust", "contact-shadows", "furniture", "small-pieces", "close-up", "evening", "nothing"]));
  expect(costs.whole()).toBe(true);
  const gone = (what: Part) => { costs.away(what); const names: string[] = []; model.traverse((o) => { if (o.layers.mask === 0 && o.visible) names.push(o.name); }); expect(costs.inPlace(), what).toBe(true); return names; };
  for (const part of every) { gone(part); costs.away("full"); expect(state(), part).toEqual(was); }
  // Straight from one part to the next, too.
  for (const part of every) gone(part);
  costs.away("full");
  expect(state()).toEqual(was);
  expect(gone("grain")).toEqual([]);
  expect(close.held).toEqual({ ...closeCheaper, grain: false });
  expect(new Set(gone("small-pieces"))).toEqual(new Set(["forge-room-pieces"]));
  // The locker, the drawers, the bunk, the things on the desk and the desk. Lamps that hang in other rooms too stay.
  expect(new Set(gone("furniture")).size).toBe(5);
  expect(gone("contact-shadows")).toEqual(["studio-contact"]);
  expect(contacts.amount.value).toBe(0);
  expect(gone("window-light")).toEqual([]);
  expect([mood.held, contacts.amount.value]).toEqual([{ ...eveningCheaper, window: "off" }, was[1]]);
  gone("nothing");
  // Black, not the evening sky's bright color. What somebody else puts there meanwhile stays.
  expect((scene.background as Color).getHex()).toBe(0);
  expect(was[0]).not.toBe(scene.background);
  let drawn = 0;
  model.traverse((o) => { if ((o as { material?: unknown }).material && o.layers.mask) drawn++; });
  expect(drawn).toBe(0);
  const other = (scene.background = new Color(0x123456));
  expect(costs.inPlace()).toBe(false);
  costs.away("full");
  expect(scene.background).toBe(other);
}, 60_000);

it("measures no wall damage that couldn't be made, and doesn't call that room whole", () => {
  const blockout = { coatings: { reflection: { uniforms: { roomAuto: { value: true }, roomMix: { value: 1 } } }, shade: { contacts: { amount: { value: 1 } }, programs: { settled: true } }, fine: { on: true, close: { uniforms: { closeSheets: { value: true } } } } } };
  const room = Object.assign(Object.create(CloseRoom.prototype), { b: blockout, why: "" }) as CloseRoom;
  const close = Object.assign(Object.create(CloseStop.prototype), { on: true, setup: { ...closeCheaper }, comes: closeCheaper, room }) as CloseStop;
  const mood = Object.assign(Object.create(AtmosphereStop.prototype), { on: true, setup: { ...eveningCheaper }, comes: eveningCheaper, effects: { settled: true } }) as AtmosphereStop;
  const costs = new GuardCosts({ group: { traverse() {} }, blockout } as never, { children: [] } as never, mood, close, still), now = () => [costs.whole(), costs.parts().includes("damage"), costs.ready()];
  // Still on its way: a run waits for it.
  expect(now()).toEqual([true, true, false]);
  const before = costs.choices();
  costs.lend(true);
  // It fails while a run waits: that run never counts it as there.
  room.why = "The damage could not be worked out.";
  expect(costs.ready()).toBe(false);
  costs.lend(false);
  // The next one leaves it out from the start, and doesn't go on with what was measured before.
  expect(now()).toEqual([false, false, false]);
  expect(costs.choices()).not.toBe(before);
  costs.lend(true);
  expect(costs.ready()).toBe(true);
});

it("measures no fine grain where the walls' pictures couldn't be made, and doesn't call that room whole", () => {
  const fine = { on: false, state: "coming", close: { uniforms: { closeSheets: { value: false } } } }, blockout = { coatings: { shade: { contacts: { amount: { value: 1 } }, programs: { settled: true } }, fine, reflection: { uniforms: { roomAuto: { value: true }, roomMix: { value: 1 } } } } };
  const room = Object.assign(Object.create(CloseRoom.prototype), { b: blockout, why: "", damage: {} }) as CloseRoom;
  const close = Object.assign(Object.create(CloseStop.prototype), { on: true, setup: { ...closeCheaper }, comes: closeCheaper, room }) as CloseStop;
  const mood = Object.assign(Object.create(AtmosphereStop.prototype), { on: true, setup: { ...eveningCheaper }, comes: eveningCheaper, effects: { settled: true } }) as AtmosphereStop;
  const costs = new GuardCosts({ group: { traverse() {} }, blockout } as never, { children: [] } as never, mood, close, still), now = () => [costs.whole(), costs.parts().includes("grain"), costs.parts().includes("damage"), costs.ready()];
  expect(now()).toEqual([true, true, true, false]);
  const before = costs.choices();
  fine.state = "failed";
  expect(now()).toEqual([false, false, true, false]);
  expect(costs.choices()).not.toBe(before);
  costs.lend(true);
  expect(costs.ready()).toBe(true);
});

it("names no dearest part after an uneven run", () => {
  const says = (last: number) => { const { list, ends } = costLines(whatItCosts([[turn("full", 20), turn("dust", 15), turn("full", last)]], 72)); return doneSays(list, ends, "Nothing drawn"); };
  expect(says(20.4)).toMatch(/^Done\. Dearest here: .+ The graphics chip is what's slow here\.$/);
  expect(says(30)).toBe("Done. This run was uneven, please try it once more.");
});

it("doesn't take a jumping clock reading for an uneven run, nor let it bend the order", () => {
  // Made up in the shape of a real run: the full rooms hardly differ, one reading stands high and one low.
  const clocks = [650, 600, 600, 600, 600, 600, 500, 600, 600], ms: [Away, number][] = [["full", 31], ["damage", 29], ["close-up", 26], ["evening", 28.5], ["full", 30.6], ["evening", 28.2], ["full", 30.2], ["close-up", 25.4], ["full", 30.4]];
  const run = ms.map(([name, m], i) => turn(name, m, { MHz: clocks[i] })), said = whatItCosts([run], 72);
  expect([said.uneven, said.speed, said.costs.map((c) => c.part)]).toEqual([false, false, ["close-up", "evening", "damage"]]);
  expect(costLines(said).list[0]).toContain("5.3 ms");
  // A turn without a reading changes nothing: the others say how fast the headset ran.
  expect(whatItCosts([run.map((t, i) => (i === 3 ? { ...t, MHz: null } : t))], 72).costs).toEqual(said.costs);
  // Gone on with later, on a headset that ran at half the speed: each go counts at its own clock.
  const later = run.map((t) => ({ ...t, gpuMs: t.gpuMs! * 2, MHz: 300 }));
  whatItCosts([run, later], 72).costs.forEach((c) => expect(c.ms).toBeCloseTo(said.costs.find((o) => o.part === c.part)!.ms, 6));
});

it("says so where the headset's own speed made the run uneven", () => {
  const said = whatItCosts([[turn("full", 20), turn("damage", 15), turn("full", 20), turn("damage", 30, { MHz: 272.5 }), turn("full", 20)]], 72);
  expect([said.uneven, said.speed]).toEqual([true, true]);
  expect(costLines(said).ends.slice(1)).toEqual(["This run was uneven, please try it once more.", "The headset's speed may have changed during the run."]);
  expect(whatItCosts([[turn("full", 20), turn("damage", 15), turn("full", 20), turn("damage", 20), turn("full", 20)]], 72).speed).toBe(false);
  // One turn without a reading, and nobody can say that.
  const unread = whatItCosts([[turn("full", 20), turn("damage", 15), turn("full", 20, { MHz: null }), turn("damage", 30, { MHz: 272.5 }), turn("full", 20)]], 72);
  expect([unread.uneven, unread.speed]).toEqual([true, false]);
});

it("counts plain graphics time for every go where one of them has no clock at all", () => {
  const slow = [turn("full", 40, { MHz: 272.5 }), turn("damage", 30, { MHz: 272.5 }), turn("full", 40, { MHz: 272.5 })], none = [turn("full", 22, { MHz: null }), turn("dust", 21, { MHz: null }), turn("full", 22, { MHz: null })];
  expect(whatItCosts([slow], 72).costs.map((c) => c.ms)).toEqual([5]);
  expect(whatItCosts([slow, none], 72).costs.map((c) => [c.part, c.ms])).toEqual([["damage", 10], ["dust", 1]]);
});

it("calls a run uneven where the dearest differ there and back, not where the headset only warms up", () => {
  const run = (...ms: [Away, number][]) => whatItCosts([ms.map(([name, m]) => turn(name, m))], 72);
  // Every turn a little slower than the one before, 12% in all: the same answer both ways.
  const warm = run(["full", 20], ["damage", 16.3], ["dust", 20.8], ["full", 21.2], ["dust", 21.6], ["damage", 17.7], ["full", 22.5]);
  expect([warm.uneven, warm.costs[0].part]).toEqual([false, "damage"]);
  // The dearest at a quarter one way and at nothing the other.
  expect(run(["full", 20], ["damage", 15], ["full", 20], ["damage", 20], ["full", 20]).uneven).toBe(true);
});

it("names the parts that this device couldn't make, and nothing else", () => {
  const w = opened(), now = () => [w.guard.whole(), w.guard.changed()];
  for (const row of w.switches()) w.row(row).act();
  expect(now()).toEqual([true, []]);
  w.room.why = "The damage could not be worked out."; w.room.damage = undefined;
  expect(now()).toEqual([false, ["damage"]]);
  w.room.bare = true;
  expect(now()).toEqual([false, ["grain", "joints", "relief", "damage"]]);
});

/** The guard room's rows as a headset opens it, with a pretend room behind them that tells what it draws. */
function opened() {
  type Row = { id: string; label: string | (() => string); hidden?: () => boolean; act(typed?: string): void };
  const s = stage(), rows: Row[] = [], session = { frameRate: 72, visibilityState: "visible", renderState: { layers: [{}] }, addEventListener() {}, removeEventListener() {} };
  const monitor = { active: false, toggle() { monitor.active = !monitor.active; } };
  const kit = { monitor, note() {}, controls: { add: (...all: Row[]) => void rows.push(...all), say: vi.fn(), signal: vi.fn(), theme: { motion: true } }, editorXR: () => ({ getSession: () => session, getCamera: () => ({ cameras: [{ viewport: { z: 1680, w: 1760 } }] }) }) };
  const blockout = { planting: { lowPoly: false, middleLOD: true }, atmosphere: { shadowsHere: undefined as boolean | undefined, invalidate() {} },
    coatings: { fine: { things: true, state: "drawn", told: { state: "drawn", why: "", tries: 1 } },
      shade: { programs: { declined: new Set(), shown: { paint: true } }, contacts: { amount: { value: 1 } }, rooms: { enabled: true, bounce: true, baked: false, sharp: false, flicker: "", mask: { ready: true, lighted: true }, place: { ready: true } } } } };
  const forge = { ready: true, inXR: true, handButtons: { setting: "look" }, group: { visible: true, userData: {} as Record<string, unknown>, traverse() {} }, frameBudget: { hold() {}, release() {} }, blockout };
  let close: ReturnType<typeof closeRows> | undefined;
  const mood = atmosphereRows(kit as never, forge as never, () => close, eveningCheaper);
  close = closeRows(kit as never, forge as never, () => mood, closeCheaper);
  const drawn = { walls: {}, evening: {} }, room = { why: "", damage: {} as object | undefined, bare: false, ready: () => true, apply: (what: object) => { drawn.walls = { ...what }; }, under() {}, frame() {} };
  close.room = room as never;
  mood.effects = { setup: {}, settled: true, frame() { drawn.evening = { ...mood.effects!.setup }; } } as never;
  /** All that makes the picture what it is. */
  const picture = () => { const { mask: _, place: __, ...lamps } = blockout.coatings.shade.rooms; return JSON.stringify([drawn, blockout.coatings.fine.things, blockout.planting, blockout.atmosphere.shadowsHere ?? "as it comes", lamps, forge.handButtons, monitor.active]); };
  const guard = new GuardCosts(forge as never, { children: [] } as never, mood, close, guardOpening(kit as never, forge as never, () => mood, () => close));
  const row = (id: string) => rows.find((r) => r.id === id)!;
  return { s, kit, forge, blockout, monitor, mood, close, room, guard, row, picture,
    /** Every row that changes something, the two whole halves last: their own rows are gone after that. */
    switches: () => [...rows.filter((r) => /^fg-(evening|close)-/.test(r.id) && !/-(time|share|goes|send|when|status|again|typed|shafts-bar|line-\d)$/.test(r.id)).map((r) => r.id), "fg-evening", "fg-close"],
    /** Every one of them, and the rows that aren't the room's own. */
    change() {
      for (const id of ["fg-things", ...this.switches()]) row(id).act();
      Object.assign(blockout.planting, { lowPoly: true, middleLOD: false }); blockout.atmosphere.shadowsHere = true; forge.handButtons.setting = "always"; monitor.active = true;
      Object.assign(blockout.coatings.shade.rooms, { enabled: false, bounce: false, baked: true, sharp: true, flicker: "am" });
    },
    own: () => JSON.stringify([mood.on, mood.setup, close!.on, close!.setup, blockout.coatings.fine.things, blockout.planting, blockout.atmosphere.shadowsHere, { ...blockout.coatings.shade.rooms }, forge.handButtons, monitor.active]),
  };
}

/** Runs one of the three tests to its end, and tells every picture that it counted, what was sent and whose the room is afterwards. */
async function measured(test: "costs" | "parts" | "effects", changed: boolean, stopAt = Infinity, first?: (w: ReturnType<typeof opened>) => void) {
  post.mockClear(); stored.clear();
  const w = opened(), seen: string[] = [], look = () => { const now = w.picture(); if (seen.at(-1) !== now) seen.push(now); };
  if (changed) w.change();
  first?.(w);
  const was = w.own();
  let choices = "", list: readonly string[] = [];
  if (test === "costs") {
    // Its graphics time comes from what is drawn, so that another picture is another result.
    const weigh = () => { w.mood.frame(); w.close.frame(); look(); return 1500 + [...w.picture()].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7); };
    w.s.page.load = () => ({ end: async () => ({ load: { gpuMs: [weigh(), 3000], gpuMHz: [545, 545], seconds: 5 } as never, overlap: true }) });
    const costs = new RoomCosts(w.kit as never, w.forge as never, w.guard, () => false, w.s.page), end = costs.start()!;
    expect(w.kit.controls.say.mock.lastCall![0]).toMatch(/^Measuring this room as it opens, /);
    await w.s.until(() => !costs.running || costs.run!.at >= stopAt);
    costs.stop(); await end; await soon();
    choices = JSON.parse(stored.get("forge:room-costs") ?? "{}").choices; list = costs.list;
  } else {
    const it = test === "parts" ? w.close : w.mood;
    it.time();
    // Integer ticks keep 50 ms steps exact across floating-point exponent boundaries.
    let now = Math.ceil(performance.now()), n = 0;
    while (it.timing && n++ < 20000) { w.mood.frame(now += 50); w.close.frame(now); look(); await Promise.resolve(); if (n >= stopAt) it.time(); }
    await soon();
    list = it.lines.map((l) => l.replace(/[\d.]+ (?=frames)/, ""));
  }
  const pieces = sent().map(({ nonce, run, ...b }) => ({ ...b, turns: b.turns.map((t: number[]) => (test === "costs" ? t : t.slice(0, 2))) }));
  return { seen, choices, list, pieces, back: w.own() === was };
}

it.each(["costs", "parts", "effects"] as const)("measures the same room with every row changed before as on a fresh page, and gives all of it back (%s)", async (test) => {
  // A row that changes nothing would prove nothing.
  const w = opened();
  for (const id of w.switches()) { const before = w.own(); w.row(id).act(); expect(w.own(), id).not.toBe(before); }
  expect(w.switches().length).toBeGreaterThan(17);
  const fresh = await measured(test, false), other = await measured(test, true);
  expect(fresh.seen.length).toBeGreaterThan(9);
  expect(fresh.pieces.length).toBe(test === "costs" ? fresh.pieces.length : 1);
  expect(fresh.pieces.length).toBeGreaterThan(0);
  expect(other).toEqual(fresh);
  expect(other.back).toBe(true);
  expect(other.pieces.every((p) => (p.room ?? p.beside) === "whole")).toBe(true);
  // Whatever was switched before, the test had it as it wants it.
  expect(other.pieces.map((p) => p.settings)).toEqual(other.pieces.map(() => "set"));
  // Stopped on the way, too.
  expect((await measured(test, true, 3)).back).toBe(true);
});

it.each(["costs", "parts", "effects"] as const)("says \"partly\" where somebody's bulb burns steadily for their own sake (%s)", async (test) => {
  const words = async (first: (w: ReturnType<typeof opened>) => void) => { const { pieces } = await measured(test, false, Infinity, first); expect(pieces.length).toBeGreaterThan(0); return new Set(pieces.map((p) => p.settings)); };
  expect(await words((w) => { w.mood.setup.comfort = "off"; })).toEqual(new Set(["partly"]));
  expect(await words((w) => { w.kit.controls.theme.motion = false; })).toEqual(new Set(["partly"]));
  // A choice the test may set for them doesn't count.
  expect(await words((w) => { w.mood.setup.comfort = "full"; })).toEqual(new Set(["set"]));
  settingsTaken.send = false;
  try { expect(await words(() => {})).toEqual(new Set([undefined])); } finally { settingsTaken.send = true; }
});

it("keeps \"partly\" for the rest of a run once it was true, and says nothing for a room that can't tell", async () => {
  let turnedDown = 0;
  const { pieces } = await measured("costs", false, Infinity, (w) => { const tell = Object.getOwnPropertyDescriptor(GuardCosts.prototype, "settings")!.value; w.guard.settings = function (this: GuardCosts) { w.kit.controls.theme.motion = ++turnedDown !== 2; return tell.call(this); }; });
  expect(pieces.length).toBeGreaterThan(2);
  expect(pieces.map((p) => p.settings)).toEqual(pieces.map((_, i) => (i ? "partly" : "set")));
  expect("settings" in roomCosts(head(), 0, [turn("full")], "b".repeat(32))!).toBe(false);
});

it("sets back what somebody switches during a run, and keeps it as their choice for afterwards", () => {
  const w = opened(), { guard } = w;
  guard.lend(true);
  expect(guard.inPlace()).toBe(true);
  w.blockout.planting.lowPoly = true; w.monitor.active = true;
  expect([guard.inPlace(), w.blockout.planting.lowPoly, w.monitor.active, guard.inPlace()]).toEqual([false, false, false, true]);
  guard.lend(false);
  expect([w.blockout.planting.lowPoly, w.monitor.active]).toEqual([true, true]);
});

it("shows nobody a flicker that they have switched off for themselves", () => {
  const w = opened();
  w.mood.setup.comfort = "off";
  w.guard.lend(true); expect(w.mood.setup.comfort).toBe("off"); w.guard.lend(false);
  w.mood.setup.comfort = "full";
  w.guard.lend(true); expect(w.mood.setup.comfort).toBe("gentle"); w.guard.lend(false);
  expect(w.mood.setup.comfort).toBe("full");
});

it("sends which parts were changed only in a build that may, and leaves out what isn't known", () => {
  const body = (changed?: Part[], ...tells: boolean[]) => roomCosts({ ...head(), whole: !changed?.length, changed }, 0, [turn("full")], "b".repeat(32), ...tells)!;
  expect(Object.keys(body(["grain"]))).toEqual(Object.keys(body()));
  expect("changed" in body(["grain"])).toBe(false);
  expect(body(["grain", "evening"], true)).toMatchObject({ room: "changed", changed: ["grain", "evening"] });
  expect(body([], true)).toMatchObject({ room: "whole", changed: [] });
  expect("changed" in body(undefined, true)).toBe(false);
});

it("keeps X10 maps and parts local without the flag and rejects unknown pairs even with it",()=>{
  const tour={...head(),map:"x10-road" as const};
  const row=turn("plants");
  expect(roomCosts(tour,0,[row])).toBeUndefined();
  expect(roomCosts(head(),0,[row])).toBeUndefined();
  expect(roomCosts(tour,0,[row],undefined,false,true)).toMatchObject({map:"x10-road",v:16});
  expect(roomCosts(tour,0,[turn("water")],undefined,false,true)).toBeUndefined();
  expect(roomCosts({...tour,map:"x10-other" as never},0,[turn("full")],undefined,false,true)).toBeUndefined();
});

it("keeps every tour piece offline and a rollback never retries one or blocks older results", async () => {
  const ordinary = roomCosts(head(),0,[turn("full")])!;
  const store = (body: typeof ordinary) => keep({own:true,body,load:null,state:"unconfirmed"});
  expect(store(ordinary)).toBe(true);
  for(let i=0;i<18;i++) {
    const body = roomCosts({...head(),map:"x10-road"},0,[turn("full"),turn("plants")],undefined,false,true)!;
    expect(store(body)).toBe(true);
  }
  expect(kept()).toHaveLength(19);
  await sendKept(()=>{});
  expect(sent().map(r=>r.map)).toEqual(["guard"]);
  expect(kept()).toHaveLength(18);
});

it("reads how sharp the edges are drawn, and nothing that can't be right", () => {
  expect(drawingOf({ foveation: 3, foveationDriver: 3, foveationTest: 24, pointTest: 210, gpuMs: 4061 })).toEqual({ foveation: 3, foveationDriver: 3, foveationTest: 24, pointTest: 210 });
  expect(drawingOf({ foveation: "refused", foveationDriver: 9, foveationTest: -1, pointTest: 0 })).toEqual({ foveation: "refused", foveationDriver: null, foveationTest: null, pointTest: null });
  expect(drawingOf({ gpuMs: 4061 })).toBeNull();
  expect(drawingOf(null)).toBeNull();
});
