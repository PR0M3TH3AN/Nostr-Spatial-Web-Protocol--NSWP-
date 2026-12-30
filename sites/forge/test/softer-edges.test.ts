// "Compare softer edges": which strength is asked for and when, that the visitor's own comes back however a run ends, what the
// browser's own word does to the figures, and that nothing is sent.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { turnDrawn } from "../src/drawn-by.js";
import type { CostPage } from "../src/room-costs.js";
import { compare, compareLines, doneSays, steps, took, type Step, type StepTurn } from "../src/softer-edges-plan.js";
import { kept } from "../src/outbox.js";
import { goesWhere, sharing } from "../src/share-tests.js";
import { softerEdges, type SofterHead } from "../src/softer-edges-body.js";
import { comparesEdges, SofterEdges, softerPace } from "../src/softer-edges.js";
import { lasts } from "../src/room-costs.js";

vi.mock("nswp-sdk/three", async (real) => ({ ...(await real<object>()), runningBuild: () => "b".repeat(32) }));
vi.mock("nswp-sdk/menu", () => ({ arrivesUnseen: () => false }));

const stored = new Map<string, string>(), post = vi.fn();
const answer = (level: number | null, more: object = {}) => ({ seconds: 15, gpuMs: 2600 - 200 * (level ?? 0), gpuMHz: 545, samples: 4, resolve: "inPlace", foveation: level, foveationDriver: level || null, foveationTest: level ? 90 - 20 * level : null, pointTest: level ? 150 : null, interrupted: 0, stale: 3, ...more });
/** A browser that has the function, and notes what it was asked. */
function browser(more: { takes?: (level: number | null) => boolean; says?: (level: number | null) => object | null } = {}) {
  const asked: (number | null)[] = [], readings: { seconds: number; level: number | null; answer(): void }[] = [], state = { level: null as number | null };
  vi.stubGlobal("nswp", {
    can: (what: string) => ["gpuTime", "testSofterEdges"].includes(what),
    testSofterEdges(level: number | null) { asked.push(level); if (more.takes && !more.takes(level)) return false; state.level = level; return true; },
    gpuTime: (seconds: number) => new Promise((done) => { const level = state.level; readings.push({ seconds, level, answer: () => done((more.says ?? answer)(level)) }); }),
  });
  return { asked, readings, state };
}
let left: (() => void) | undefined;
beforeEach(() => {
  stored.clear(); post.mockClear(); left = undefined;
  vi.stubGlobal("localStorage", { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) });
  vi.stubGlobal("fetch", post);
  vi.stubGlobal("addEventListener", (what: string, f: () => void) => { if (what === "pagehide") left = f; });
  vi.stubGlobal("removeEventListener", (what: string) => { if (what === "pagehide") left = undefined; });
});
afterEach(() => vi.unstubAllGlobals());

function stage(b?: ReturnType<typeof browser>, busy = false, sends = false, map = "guard") {
  const state = { xr: true, seen: true, interruptions: 0, lent: false, held: false, away: [] as string[], breaks: false }, say = vi.fn(), signal = vi.fn();
  let hear: Parameters<CostPage["listen"]>[0], now = 1000;
  const page: CostPage = {
    inXR: () => state.xr, picture: () => "1680,1760,base", interruptions: () => state.interruptions, seen: () => state.seen, programs: () => 61, listen: (f) => { hear = f; }, hold: (on) => { state.held = on; }, graphics: () => 99, load: () => undefined,
  };
  const room = { map, whole: () => false, changed: () => ["damage"], lamps: () => "live", away: (what: string) => { state.away.push(what); }, ready: () => { if (state.breaks) throw Error("broken"); return true; }, inPlace: () => true, lend: (on: boolean) => { state.lent = on; } };
  const softer = new SofterEdges({ controls: { say, signal, add: vi.fn() }, editorXR: () => ({ getSession: () => ({ renderState: { layers: [{}] } }), getCamera: () => ({ cameras: [{ viewport: { z: 1680, w: 1760 } }] }) }) } as never, { ready: true, inXR: true, group: { visible: true } } as never, room as never, page, () => busy, undefined, undefined, sends), rows = [...softer.first(), ...softer.rows()];
  /** Pictures until this is so. The browser answers once its seconds have passed. */
  const until = async (so: () => boolean) => {
    const due = new Map<object, number>();
    for (let i = 0; i < 20000; i++) {
      if (so()) return;
      now += 100;
      for (const r of b?.readings ?? []) { if (!due.has(r)) due.set(r, now + r.seconds * 1000); else if (now >= due.get(r)!) r.answer(); }
      hear?.(now, 400, 1e6, 6);
      for (let k = 0; k < 12; k++) await Promise.resolve();
    }
    throw Error("It never came to that");
  };
  const shown = () => rows.filter((r) => !r.hidden?.()).map((r) => (typeof r.label === "string" ? r.label : r.label()));
  return { state, softer, say, signal, until, shown, get now() { return now; } };
}

it("shows Off, Medium, Strong and back, each once before it counts, and leaves out the seconds after each change", async () => {
  const b = browser(), s = stage(b), end = s.softer.start()!;
  expect([s.state.lent, s.state.held]).toEqual([true, true]);
  await s.until(() => !s.softer.running);
  const { turns, why } = await end;
  expect(why).toBe("");
  // The visitor's own, every strength once, the six turns, and the visitor's own again.
  expect(b.asked).toEqual([null, 0, 2, 3, 0, 2, 3, 3, 2, 0, null]);
  expect(b.readings.map((r) => r.level)).toEqual([0, 2, 3, 3, 2, 0]);
  expect(turns.map((t) => [t.name, t.gpuMs, t.MHz, t.drawn!.drawing.foveation, t.drawn!.samples, t.drawn!.resolve])).toEqual(
    [["off", 26, 545, 0, 4, "inPlace"], ["medium", 22, 545, 2, 4, "inPlace"], ["strong", 20, 545, 3, 4, "inPlace"], ["strong", 20, 545, 3, 4, "inPlace"], ["medium", 22, 545, 2, 4, "inPlace"], ["off", 26, 545, 0, 4, "inPlace"]]);
  expect(turns.every((t) => t.seconds === 17)).toBe(true);
  expect(softerPace.settleMs).toBeGreaterThan(1000);
  expect(lasts(steps.length, 3, softerPace) / 60_000).toBeCloseTo(2, 0);
  // The browser's reading ends before the turn does, or its last seconds would belong to the next strength.
  expect(b.readings.every((r) => r.seconds * 1000 < softerPace.countMs && r.seconds <= 30)).toBe(true);
  // The room is the whole one all the time, and nothing went anywhere.
  expect(new Set(s.state.away)).toEqual(new Set(["full"]));
  expect([s.state.lent, s.state.held, post.mock.calls.length]).toEqual([false, false, 0]);
  expect(s.say).toHaveBeenLastCalledWith("Done. Medium saves 4.0 ms, Strong saves 6.0 ms.");
  expect(s.shown().join("\n")).toMatch(/Medium · 22\.0 and 22\.0 ms · 4\.0 ms less \(15%\) · .+ · 15 readings each · 1000k triangles each/);
  // It stands there in another page too.
  expect(stage(b).shown().some((l) => l.startsWith("Strong · 20.0 and 20.0 ms"))).toBe(true);
});

it("gives the visitor's own strength back however it ends", async () => {
  const ends: [string, (s: ReturnType<typeof stage>) => void, string][] = [
    ["stopped", (s) => s.softer.stop(), "Stopped."],
    ["the page goes", () => left!(), "The page was left."],
    ["something breaks", (s) => { s.state.breaks = true; s.state.interruptions++; s.softer.run!.watch(s.now); s.state.seen = true; }, "Something went wrong in the middle of it."],
  ];
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  for (const [what, how, why] of ends) for (const at of [0, 1, 3]) {
    const b = browser(), s = stage(b), end = s.softer.start()!;
    await s.until(() => s.softer.run!.at === at && b.readings.length === at + 1);
    how(s);
    await s.until(() => !s.softer.running);
    expect([what, (await end).why, b.asked.at(-1), b.state.level, s.state.lent, s.state.held, left]).toEqual([what, why, null, null, false, false, undefined]);
  }
  quiet.mockRestore();
});

it("gives it back while the headset is off, and goes on once the reading from before is over", async () => {
  const b = browser(), s = stage(b);
  void s.softer.start();
  await s.until(() => b.readings.length === 2);
  s.state.xr = false; s.softer.run!.watch(s.now);
  expect([b.state.level, s.softer.running]).toEqual([null, true]);
  s.state.xr = true;
  // One reading at a time: a second one asked for now would only be told "null".
  let answered = false; const first = b.readings[1]!, plain = first.answer; first.answer = () => { answered = true; plain(); };
  await s.until(() => { if (b.readings.length === 3) expect(answered).toBe(true); return b.readings.length === 3; });
  await s.until(() => !s.softer.running);
  expect(s.softer.last!.turns.map((t) => t.name)).toEqual(steps);
  expect(s.softer.last!.turns.every((t) => t.gpuMs !== null)).toBe(true);
});

it("ends at once where the browser doesn't take a strength, and keeps what stood there", async () => {
  const b = browser({ takes: (level) => level !== 3 }), s = stage(b), end = s.softer.start()!;
  await s.until(() => !s.softer.running);
  expect((await end).why).toMatch(/didn't take the setting/);
  expect([b.asked.at(-1), b.readings.length, stored.size]).toEqual([null, 0, 0]);
});

it("stands only where the browser has the function and times graphics, and starts only in VR and alone", () => {
  browser();
  const s = stage();
  expect([comparesEdges(), s.shown().filter((l) => l.startsWith("Compare softer edges · about 2 minutes")).length]).toEqual([true, 2]);
  expect(stage(undefined, true).shown()).toEqual([]);
  const flat = stage(); (flat.softer as never as { forge: { inXR: boolean } }).forge.inXR = false;
  expect(flat.softer.start()).toBeUndefined();
  expect(flat.say).toHaveBeenCalledWith(expect.stringContaining("Go into VR first"));
  for (const has of [{}, { can: () => true }, { can: (w: string) => w === "gpuTime", testSofterEdges() {} }, { can: (w: string) => w === "testSofterEdges", testSofterEdges() {} }, { can() { throw Error(); } }]) {
    vi.stubGlobal("nswp", has);
    expect([comparesEdges(), stage().shown(), stage().softer.start()]).toEqual([false, [], undefined]);
  }
});

const turn = (name: Step, gpuMs: number | null, foveation: unknown, more: Partial<StepTurn> = {}): StepTurn => ({ name, frames: 612, seconds: 17, longestMs: 40, gpuMs, MHz: 545, readings: 15, cpuMs: 6, draws: 400, triangles: 1e6, programs: 61, drawn: turnDrawn({ foveation, foveationDriver: foveation || null, samples: 4, resolve: "copy" })!, ...more });
it("stands first in the tab until the other list is the newer one", async () => {
  const b = browser(), s = stage(b);
  let other = 0;
  const softer = new SofterEdges({ controls: { say: s.say, signal: s.signal, add: vi.fn() } } as never, {} as never, {} as never, {} as never, () => false, undefined, () => other);
  const seen = () => [softer.first(), softer.rows()].map((rows) => rows.filter((r) => !r.hidden?.() && /-(first|line)-/.test(r.id)).length);
  expect(seen()).toEqual([0, 0]);
  softer.last = { at: 5000, build: null, picture: "1680,1760", why: "", turns: [turn("off", 25, 0), turn("medium", 21, 2)] };
  const [n] = seen();
  expect([n! > 3, seen()]).toEqual([true, [n, 0]]);
  other = 6000;
  expect(seen()).toEqual([0, n]);
});

it("claims a saving only for a strength that was really drawn", () => {
  const c = compare([turn("off", 26, 0), turn("medium", 23, 1), turn("strong", 26, "refused"), turn("strong", 26, "refused"), turn("medium", 23, 1), turn("off", 26, 0)]);
  expect(c.steps.map((s) => [s.step, s.took, s.saves])).toEqual([["off", true, null], ["medium", false, null], ["strong", false, null]]);
  const { drawn } = compareLines(c);
  expect(drawn[1]).toContain("asked low");
  expect(drawn[2]).toContain("the headset refused it");
  expect(took(turn("strong", 20, null))).toBeNull();
  expect(doneSays(c)).toBe("Done. The figures stand in the list.");
});
it("claims nothing for a strength that the driver holds otherwise, or doesn't tell", () => {
  const run = (driver: unknown, one: unknown = driver) => compare(steps.map((n, i) => turn(n, { off: 26, medium: 23, strong: 20 }[n], { off: 0, medium: 2, strong: 3 }[n], n === "medium" ? { drawn: turnDrawn({ foveation: 2, foveationDriver: i === 1 ? one : driver, samples: 4, resolve: "copy" }) } : {})));
  const medium = (c: ReturnType<typeof run>) => [c.steps[1]!.took, c.steps[1]!.saves, compareLines(c).drawn[1]];
  expect(medium(run(2))).toEqual([true, 3, "Medium · asked medium · driver on · 4 samples · extra smoothing copy"]);
  expect(medium(run(1))).toEqual([false, null, "Medium · asked medium · driver mismatch · 4 samples · extra smoothing copy"]);
  expect(medium(run(null))).toEqual([null, null, "Medium · asked medium · driver unknown · 4 samples · extra smoothing copy"]);
  expect(medium(run(2, 0))).toEqual([false, null, "Medium · asked medium · driver unconfirmed / on · 4 samples · extra smoothing copy"]);
  expect(run(2, null).steps[2]!.saves).toBe(6);
  // Off, there is nothing for the driver to hold, unless it still holds something.
  expect(took(turn("off", 26, 0))).toBe(true);
  expect(took(turn("off", 26, 0, { drawn: turnDrawn({ foveation: 0, foveationDriver: 2 }) }))).toBe(false);
});

it("calls a strength uneven from three percent apart, and shows both of its times", () => {
  const run = (second: number) => compare([turn("off", 100, 0), turn("medium", 90, 2), turn("strong", 80, 3), turn("strong", 80, 3), turn("medium", 90, 2), turn("off", second, 0)]);
  expect([run(102.9).uneven, run(103.1).uneven, run(97).uneven]).toEqual([false, true, true]);
  expect(compareLines(run(103.1)).list[0]).toMatch(/^Off · 100\.0 and 103\.1 ms · /);
  const c = compare([turn("off", 25, 0), turn("medium", 21, 2, { readings: 14, triangles: 139_600 }), turn("strong", 20, 3), turn("strong", 20, 3), turn("medium", 21, 2, { triangles: 142_000 })]);
  expect(compareLines(c).list[1]).toMatch(/ · 14 and 15 readings · 140k and 142k triangles$/);
  expect(compareLines(c).list[0]).toMatch(/ · 15 readings · 1000k triangles$/);
});

it("claims a saving only where Off and the strength each have both times, and alike", () => {
  const run = (...ms: number[]) => compare(ms.map((n, i) => turn(steps[i]!, n, { off: 0, medium: 2, strong: 3 }[steps[i]!]))), saves = (...ms: number[]) => run(...ms).steps.map((s) => s.saves);
  expect(saves(30, 27, 25, 25, 27, 30)).toEqual([null, 3, 5]);
  expect(saves(30, 27, 25, 25, 27, 33)).toEqual([null, null, null]);
  expect(saves(30, 27, 25, 25, 29.8, 30)).toEqual([null, null, 5]);
  // Stopped after three, and after five: the times stand there, and no saving.
  expect(saves(30, 27, 25)).toEqual([null, null, null]);
  expect(saves(30, 27, 25, 25, 27)).toEqual([null, null, null]);
  expect(compareLines(run(30, 27, 25)).list.map((l) => l.split(" · ").slice(0, 3))).toEqual([["Off", "30.0 ms", "36 pictures a second"], ["Medium", "27.0 ms", "36 pictures a second"], ["Strong", "25.0 ms", "36 pictures a second"]]);
});

it("compares only pairs with known, identical clocks and smoothing, including both Off turns", () => {
  const run = (at: number, more: Partial<StepTurn>) => compare(steps.map((name, i) =>
    turn(name, name === "off" ? 30 : 20, { off: 0, medium: 2, strong: 3 }[name], i === at ? more : {})));
  for (const MHz of [null, 544, 492]) {
    const c = run(5, { MHz });
    expect(c.steps.map((s) => s.saves)).toEqual([null, null, null]);
    expect(doneSays(c)).not.toContain("saves");
    expect(compareLines(c).list[0]).toContain("545 / " + (MHz ?? "unknown") + " MHz");
  }
  for (const more of [{ MHz: 544 }, { readings: 1 }, ...[{ samples: 2, resolve: "copy" }, { samples: 4, resolve: "inPlace" }, {}].map((p) =>
    ({ drawn: turnDrawn({ foveation: 3, foveationDriver: 3, ...p })! }))]) {
    expect(run(3, more).steps.map((s) => s.saves)).toEqual([null, 10, null]);
  }
});
it("shows both driver readings, even if a reply was lost, and keeps zero distinct from unknown", () => {
  const turns = six();
  turns[1]!.drawn = null;
  turns[3]!.drawn!.drawing.foveationDriver = 0;
  const lines = compareLines(compare(turns)).drawn;
  expect(lines[0]).toContain("Off · asked off · driver —");
  expect(lines[1]).toContain("asked unknown / asked medium · driver unknown / on");
  expect(lines[2]).toContain("asked strong · driver on / unconfirmed");
});
it("says so when a strength came out differently there and back, or the clock moved", () => {
  const c = compare([turn("off", 26, 0), turn("medium", 22, 2), turn("strong", 20, 3), turn("strong", 23, 3), turn("medium", 22, 2), turn("off", 26, 0, { MHz: 492 })]);
  expect([c.uneven, c.speed, c.whole]).toEqual([true, true, true]);
  expect(doneSays(c)).toMatch(/uneven/);
  expect(compareLines(c).ends).toHaveLength(2);
});
it("passes on the browser's word field by field, as BitPulse has it, and nothing that can't be right", () => {
  expect(turnDrawn({ foveation: 2, foveationDriver: 2, foveationTest: 61, pointTest: 160, samples: 4, resolve: "inPlace", interrupted: 12, stale: 1, more: "x" })).toEqual({ drawing: { foveation: 2, foveationDriver: 2, foveationTest: 61, pointTest: 160 }, samples: 4, resolve: "inPlace", interrupted: 12, stale: 1 });
  expect(turnDrawn({ foveation: 7, foveationDriver: 1.5, foveationTest: 101, pointTest: 0, samples: 3, resolve: "x" })).toEqual({ drawing: { foveation: null, foveationDriver: null, foveationTest: null, pointTest: null }, samples: null, resolve: null, interrupted: null, stale: null });
  expect(turnDrawn({ foveation: "refused" })!.drawing.foveation).toBe("refused");
  expect(turnDrawn(null)).toBeNull();
});

const ran = { browser: "bitbrowser", device: "quest_3s" } as unknown as SofterHead["ran"];
const head = (more: object = {}): SofterHead => ({ map: "guard", whole: true, changed: [], lamps: "live", picture: { width: 1680, height: 1760, samples: null, route: "projection", backend: null }, ran, session: "xr", hz: 72, hzSource: "declared", ...more }) as SofterHead;
const six = () => steps.map((name) => ({ ...turn(name, 25, { off: 0, medium: 2, strong: 3 }[name]), drawn: turnDrawn(answer({ off: 0, medium: 2, strong: 3 }[name])) }));

it("makes one report of exactly BitPulse's fields, in the fixed order of steps", () => {
  const b = softerEdges(head(), six(), "finished")!;
  expect(Object.keys(b)).toEqual("v project test synthetic nonce ran load session build map hz refreshSource room changed lamps picture ended steps".split(" "));
  expect([b.v, b.test, b.synthetic, b.load, b.hz, b.refreshSource, b.room, b.changed, b.ended]).toEqual([17, "softer-edges", false, null, 72, "declared", "whole", [], "finished"]);
  // Samples and smoothing from the first step that said them.
  expect(b.picture).toEqual([1680, 1760, 4, "projection", "inPlace", null]);
  expect(b.steps.map((t) => t.step)).toEqual(["off", "medium", "strong", "strong", "medium", "off"]);
  expect(b.steps[1]).toEqual({ step: "medium", counted: [612, 1700, 4000, 2500, 545, 15, 600, 400, 1e6, 61, 0], drawing: { foveation: 2, foveationDriver: 2, foveationTest: 50, pointTest: 150 }, samples: 4, resolve: "inPlace", stale: 3 });
  expect(JSON.stringify(b).length).toBeLessThan(3072);
  expect(softerEdges(head({ whole: false, changed: ["damage"] }), six(), "finished")).toMatchObject({ room: "changed", changed: ["damage"] });
  // The browser said nothing in one step: that is null, not a guess.
  const mute = six(); mute[0] = { ...mute[0]!, drawn: null, gpuMs: null, MHz: null };
  expect(softerEdges(head(), mute, "finished")!.steps[0]).toEqual({ step: "off", counted: [612, 1700, 4000, null, null, 0, 600, 400, 1e6, 61, null], drawing: null, samples: null, resolve: null, stale: null });
});

it("makes none that BitPulse couldn't take", () => {
  const all = six();
  expect(softerEdges(head(), all.slice(0, 2), "stopped")!.steps).toHaveLength(2);
  expect(softerEdges(head(), [], "refused")!.steps).toEqual([]);
  for (const [h, turns, ended, build] of [
    [head(), all, "stopped"], [head(), all.slice(0, 5), "finished"], [head(), all.slice(1, 3), "stopped"], [head(), [{ ...all[0]!, seconds: 21 }], "stopped"], [head(), all, "finished", "x"],
    [head({ ran: { ...ran, browser: "quest" } }), all, "finished"], [head({ session: "xr-emulated" }), all, "finished"], [head({ map: "cabin" }), all, "finished"],
  ] as const) expect(softerEdges(h, turns as StepTurn[], ended, build ?? "b".repeat(32))).toBeUndefined();
});

it("marks a trial in a made-up headset, whose browser says what it is", () => {
  vi.stubGlobal("__xr", {});
  const b = softerEdges(head({ ran: { ...ran, browser: "chrome", device: "desktop" }, session: "xr-emulated" }), six(), "finished")!;
  expect([b.synthetic, b.session, b.steps[0]!.counted[3], b.steps[0]!.counted[10]]).toEqual([true, "xr-emulated", null, null]);
});

/** A page that may send, in our own browser on a headset. */
function mayPost() {
  const top = {};
  for (const [name, what] of Object.entries({ window: Object.assign(top, { top }), location: new URL("https://forge.bitblocks.network/?tour=guard"), navigator: { userAgent: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/150.0.0.0 BitBrowser/1.5-2026-12-28 Safari/537.36" } })) vi.stubGlobal(name, what);
  post.mockImplementation(async () => ({ status: 204 }));
  sharing.on = true;
}
const bodies = () => post.mock.calls.map(([, init]) => JSON.parse((init as RequestInit).body as string));
const settled = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); await new Promise((r) => setTimeout(r)); };

it("uses the X10 desk name for v17 and keeps the six readings in the outbox", async () => {
  mayPost();
  post.mockResolvedValueOnce({ status: 503 });
  const b = browser(), s = stage(b, false, true, "x10-desk");
  const done = s.softer.start()!;
  await s.until(() => !s.softer.running); await done; await settled();
  expect(bodies()).toHaveLength(1);
  expect(bodies()[0]).toMatchObject({ v:17, map:"x10-desk", ended:"finished" });
  expect(bodies()[0].steps.map((t: {drawing:{foveation:number}}) => t.drawing.foveation)).toEqual([0,2,3,3,2,0]);
  expect(kept().some(r => r.body.v === 17 && r.body.map === "x10-desk")).toBe(true);
});

it("keeps other maps on the page and says so before and after measuring", async () => {
  mayPost();
  const b = browser(), s = stage(b, false, true, "x10-yard");
  expect(s.shown().join()).toContain("The result stays on this page.");
  const done = s.softer.start()!;
  expect(s.say).not.toHaveBeenCalledWith(expect.stringContaining("goes to BitPulse"));
  await s.until(() => !s.softer.running); await done; await settled();
  expect(s.shown().join()).toContain("The result stays on this page.");
  expect(s.shown().join()).toContain("Strong · 20.0 and 20.0 ms");
  expect([bodies(), kept()]).toEqual([[], []]);
  expect(softerEdges(head({ map:"x10-yard" }), six(), "finished")).toBeUndefined();
});

it("sends one report at the end of a run, says so before, and says when BitPulse has it", async () => {
  mayPost();
  const b = browser(), s = stage(b, false, true);
  expect(s.shown().filter((l) => l.startsWith(goesWhere))).toHaveLength(2);
  expect(s.shown().join()).not.toContain("The result stays on this page.");
  const end = s.softer.start()!;
  expect(s.say).toHaveBeenCalledWith(expect.stringContaining("The result goes to BitPulse."));
  await s.until(() => !s.softer.running); await end; await settled();
  expect(bodies()).toHaveLength(1);
  expect(bodies()[0]).toMatchObject({ v: 17, ended: "finished", changed: ["damage"], room: "changed" });
  expect(bodies()[0].steps).toHaveLength(6);
  expect(s.shown().join()).toContain("BitPulse has it");
});

it("tells a refusal from a stop, and leaves out the sentence and the visitor's own setting", async () => {
  mayPost();
  let n = 0;
  const b = browser({ takes: (level) => level === null || ++n < 6 }), s = stage(b, false, true), end = s.softer.start()!;
  await s.until(() => !s.softer.running); await end; await settled();
  const c = browser(), t = stage(c, false, true), stop = t.softer.start()!;
  await t.until(() => t.softer.run!.at === 1); t.softer.stop(); await stop; await settled();
  expect(bodies().map((x) => [x.ended, x.steps.length])).toEqual([["refused", 2], ["stopped", 1]]);
  expect(JSON.stringify(bodies())).not.toMatch(/setting|why|own/i);
});

it("sends nothing from a build that may not, nor with sharing off, and says that beforehand", async () => {
  mayPost();
  const b = browser(), shut = stage(b), end = shut.softer.start()!;
  expect(shut.shown().join()).not.toContain("BitPulse");
  await shut.until(() => !shut.softer.running); await end; await settled();
  expect([post.mock.calls.length, kept().length]).toEqual([0, 0]);
  sharing.on = false;
  const c = browser(), off = stage(c, false, true);
  expect(off.shown().filter((l) => l.startsWith("Sharing test results is off, so nothing is sent."))).toHaveLength(2);
  const ended = off.softer.start()!;
  await off.until(() => !off.softer.running); await ended; await settled();
  expect([post.mock.calls.length, kept().length]).toEqual([0, 1]);
});
