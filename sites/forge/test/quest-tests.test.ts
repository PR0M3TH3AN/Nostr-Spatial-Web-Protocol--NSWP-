import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { arrive, carry } from "../src/carried-test.js";
import { costPages } from "../src/costs.js";
import { questTests } from "../src/quest-tests.js";
import { StrokeClock } from "../src/stroke-clock.js";
import { goesWhere, shareSwitch, sharing } from "../src/share-tests.js";

function store() {
  const kept = new Map<string, string>();
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
}
beforeEach(() => {
  vi.stubGlobal("sessionStorage", store());
  vi.stubGlobal("localStorage", store());
  vi.spyOn(performance, "now").mockReturnValue(0);
  // The Forge by itself, at its own address: a result may go.
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("top", globalThis);
  vi.stubGlobal("location", new URL("https://forge.bitblocks.network/"));
  // They have seen what a test sends, in this browser.
  localStorage.setItem("forge:share-told", "1");
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("carries a press to the test's page once, and forgets an old or unknown one", () => {
  const s = store();
  carry("speed", s, 1000);
  expect(arrive(s, 2000)).toEqual({ test: "speed" });
  expect(arrive(s, 2000)).toBeUndefined();
  carry("sculpting", s, 1000);
  expect(arrive(s, 1000 + 180_001)).toBeUndefined();
  s.setItem("forge:quest-test", "anything 1000");
  expect(arrive(s, 1001)).toBeUndefined();
});

type Row = { id: string; section?: string; label: string | (() => string); hidden?: () => boolean; act(): void };
function world(here?: "bellwater640" | "palmbay640-2") {
  const rows = new Map<string, Row>(), said: string[] = [], signals: string[] = [];
  const monitor = { active: false, reading: { fps: 55, peakMs: 25 }, toggle() { this.active = !this.active; } };
  const session = { frameRate: 90, supportedFrameRates: [72, 90], async updateTargetFrameRate(hz: number) { this.frameRate = hz; } };
  const kit = {
    monitor, editorXR: () => ({ getSession: () => session }), panel: vi.fn(), closeEditor: vi.fn(), editingBlocked: vi.fn(() => false),
    controls: {
      worldTile: null, worldMenu: vi.fn(), addSection: vi.fn(), say: (t: string) => said.push(t), signal: (t: string) => signals.push(t),
      add: (...all: Row[]) => all.forEach((a) => rows.set(a.id, a)),
    },
  };
  const forge = {
    testWaits: undefined as undefined | string, recipe: () => forge, blockout: { planting: { lowPoly: true, middleLOD: false } },
    ready: true, inXR: true, transitioning: false, busyDrawing: false, view: { active: true, zoom: vi.fn() }, startTest: vi.fn((_order: boolean, _size?: unknown) => true),
    panel: "", lowering: true, useShape: vi.fn(), toggleView: vi.fn(), openLantern: vi.fn(async () => true), leaveTest: vi.fn(),
    sculptTest: undefined as undefined | (() => void), strokeClock: new StrokeClock(), radiusM: 14, profile: { height: 400 }, resize: vi.fn((by: number) => { forge.radiusM += by; }),
  };
  const update = questTests(kit as never, forge as never, here);
  const shown = () => [...rows.values()].filter((r) => !r.hidden?.()).map((r) => typeof r.label === "string" ? r.label : r.label());
  return { rows, said, signals, monitor, forge, kit, update, shown, session, trees: forge.blockout.planting };
}

/** Frames a second apart, from one moment to another. */
const pass = (w: ReturnType<typeof world>, from: number, to: number) => { for (let now = from; now <= to; now += 1000) w.update(now); };

it("begins a test by itself: in VR, on its own map, once the map is still, and with no panel in the world", () => {
  carry("nature");
  const w = world("palmbay640-2");
  w.forge.inXR = false;
  w.update(1);
  expect(w.forge.testWaits).toBe("Press VR. The trees, land and sea test starts by itself when you're in.");
  w.forge.inXR = true;
  w.forge.ready = false;
  w.update(1000);
  expect([w.said, w.forge.testWaits]).toEqual([[], "The trees, land and sea test waits for the map to load."]);
  w.forge.ready = true;
  w.update(2000);
  expect(w.said).toEqual([expect.stringMatching(/^Look straight ahead and touch nothing\. The trees, land and sea test starts now\./)]);
  // Three quiet seconds. An open menu or a loading map begins them again, and the menu says so itself.
  w.update(4000);
  w.kit.editingBlocked.mockReturnValue(true);
  w.update(4500);
  expect(w.forge.testWaits).toBe("The trees, land and sea test starts three seconds after you close this menu.");
  w.kit.editingBlocked.mockReturnValue(false);
  w.update(5000);
  w.update(7900);
  expect(w.forge.startTest).not.toHaveBeenCalled();
  w.update(8000);
  expect([w.forge.startTest.mock.calls, w.forge.testWaits]).toEqual([[[false]], undefined]);
  pass(w, 9000, 20_000);
  expect(w.forge.startTest).toHaveBeenCalledTimes(1);
  expect(w.kit.panel).not.toHaveBeenCalled();
  // This page has no editor: the Forge's own tile opens the test's tab.
  expect(w.kit.controls.worldMenu).toHaveBeenCalledWith(expect.objectContaining({ name: "Forge", tabs: ["forge-compare"] }));
});

it("shows what is sent, with its switch, before the first test that begins by itself", () => {
  localStorage.removeItem("forge:share-told");
  carry("speed");
  const w = world("bellwater640");
  w.forge.ready = false;
  w.update(1);
  expect(w.signals).toEqual([]);
  w.forge.ready = true;
  w.kit.controls.signal = (t: string) => { w.signals.push(t); w.kit.editingBlocked.mockReturnValue(true); };
  pass(w, 1001, 200_001);
  expect([w.signals, w.forge.startTest.mock.calls.length]).toEqual([["show:forge-compare"], 0]);
  expect(w.forge.testWaits).toBe("The speed test starts three seconds after you close this menu.");
  w.kit.editingBlocked.mockReturnValue(false);
  pass(w, 201_001, 206_001);
  expect([w.signals.length, w.forge.startTest.mock.calls.length]).toEqual([1, 1]);
  expect(w.said.join()).toContain("Its result goes to BitPulse.");
});
it("shows it after a menu of their own that stood open on something else", () => {
  localStorage.removeItem("forge:share-told");
  carry("speed");
  const w = world("bellwater640");
  w.kit.editingBlocked.mockReturnValue(true);
  pass(w, 1, 5001);
  expect(w.signals).toEqual([]);
  w.kit.editingBlocked.mockReturnValue(false);
  w.kit.controls.signal = (t: string) => { w.signals.push(t); w.kit.editingBlocked.mockReturnValue(true); };
  pass(w, 6001, 20_001);
  expect([w.signals, w.forge.startTest.mock.calls.length]).toEqual([["show:forge-compare"], 0]);
});
it.each(["the switch is off", "the Forge is inside another site"])("starts at once where nothing would be sent: %s", (why) => {
  localStorage.removeItem("forge:share-told");
  if (why.startsWith("the switch")) sharing.on = false;
  else vi.stubGlobal("window", { top: {} });
  carry("speed");
  const w = world("bellwater640");
  pass(w, 1, 5001);
  expect([w.signals, w.forge.startTest.mock.calls.length]).toEqual([[], 1]);
  expect(w.said.join()).not.toContain("BitPulse");
});

it("starts the drawing orders the same way, and tries again while it can't yet", () => {
  carry("order");
  const w = world("bellwater640");
  w.forge.startTest.mockReturnValueOnce(false);
  for (const now of [1, 3001, 3100, 3200]) w.update(now);
  expect(w.forge.startTest.mock.calls).toEqual([[true], [true]]);
});

it("never waits in silence: it says what for, again and again, and gives up with the reason", () => {
  carry("speed");
  const w = world("bellwater640");
  w.forge.ready = false;
  pass(w, 1, 4001);
  expect(w.said).toEqual([]);
  pass(w, 5001, 40_001);
  expect(w.said).toEqual(Array(3).fill("The speed test waits for the map to load."));
  // An open menu can stay open as long as they like.
  w.kit.editingBlocked.mockReturnValue(true);
  pass(w, 41_001, 400_001);
  w.kit.editingBlocked.mockReturnValue(false);
  expect(w.said.length).toBe(3);
  w.forge.ready = true;
  w.forge.transitioning = true;
  pass(w, 401_001, 440_001);
  expect(w.said.at(-1)).toBe("The speed test waits for you to arrive.");
  pass(w, 441_001, 470_001);
  expect(w.said.at(-1)).toBe("The test didn't start: it waited 90 seconds for you to arrive. In VR, open the Forge menu and press Run the speed test.");
  // Then it is over, and nothing opened in front of them.
  w.forge.transitioning = false;
  pass(w, 471_001, 480_001);
  expect([w.forge.startTest.mock.calls.length, w.signals, w.forge.testWaits]).toEqual([0, [], undefined]);
});

it("leaves a test alone that they began themselves on its page", () => {
  carry("speed");
  const w = world("bellwater640");
  w.update(1);
  w.forge.testWaits = undefined;
  pass(w, 1001, 9001);
  expect(w.forge.startTest).not.toHaveBeenCalled();
});

it("starts nothing on the wrong map, without a press, or for someone who enters VR much later", () => {
  carry("speed");
  const wrong = world("palmbay640-2"), none = world("palmbay640-2");
  carry("nature");
  const late = world("palmbay640-2");
  late.forge.inXR = false;
  late.update(180_001);
  expect(late.said.at(-1)).toMatch(/^The test didn't start: nobody was in VR for three minutes\./);
  late.forge.inXR = true;
  for (const w of [wrong, none, late]) {
    pass(w, 181_000, 190_000);
    expect(w.forge.startTest).not.toHaveBeenCalled();
  }
});

it("leaves their own settings to them out of VR and after the way back, and holds the test's again when they return", async () => {
  const w = world(), theirs = { lowPoly: true, middleLOD: false }, set = { lowPoly: false, middleLOD: true };
  w.forge.sculptTest!();
  await vi.waitFor(() => { w.update(0); expect(w.forge.toggleView).toHaveBeenCalledWith(true); });
  expect(w.trees).toEqual(theirs);
  w.update(1);
  w.update(1100);
  expect(w.trees).toEqual(set);
  w.forge.inXR = false;
  w.update(1200);
  expect(w.trees).toEqual(theirs);
  w.forge.inXR = true;
  w.update(1300);
  expect(w.trees).toEqual(set);
  w.rows.get("fg-sculpt-back")!.act();
  expect(w.trees).toEqual(theirs);
});

it("sets the sculpting test up in one press, with its steps and its result in the menu", async () => {
  const w = world();
  expect([w.shown(), w.kit.controls.worldMenu.mock.calls.length]).toEqual([[], 0]);
  // The Forge switches its frame-rate board on for everybody in VR.
  w.monitor.active = true;
  w.forge.sculptTest!();
  await vi.waitFor(() => { w.update(0); expect(w.forge.toggleView).toHaveBeenCalledWith(true); });
  expect([w.forge.useShape.mock.calls.length, w.forge.lowering]).toEqual([1, false]);
  w.update(1);
  // The table is brought close, and stands still for a second before the first words.
  expect([w.forge.view.zoom.mock.calls, w.said.length]).toEqual([[[0, 8, 150, 0.012]], 1]);
  w.update(1100);
  expect([w.signals, w.said.at(-1), w.kit.closeEditor.mock.calls.length]).toEqual([[], expect.stringMatching(/^The green dome, about a hand wide, is your brush\. Hold the trigger/), 1]);
  // Everyone draws with the same settings and the same brush, which shows on the table, and nothing hangs in front of it.
  expect([w.trees, w.session.frameRate]).toEqual([{ lowPoly: false, middleLOD: true }, 72]);
  expect([w.forge.radiusM, w.forge.profile.height, w.monitor.active]).toEqual([4.5, 2000, false]);
  expect(w.shown()).toEqual(["Step 1 of 2 · Close up · Draw three lines · 0 of 3", "Start over", goesWhere, "Share test results", "Back to your world"]);
  let now = 1101;
  const clock = w.forge.strokeClock, frame = () => { now += 20; clock.frame(now); w.update(now); };
  const line = (id: number) => {
    clock.begin(now);
    w.forge.busyDrawing = true;
    // As in the editor: not ready while a line is drawn, nor while its ground is finished.
    w.forge.ready = false;
    for (let i = 0; i < 60; i++) frame();
    clock.release(id, now);
    w.forge.busyDrawing = false;
    clock.land(id, { started: now, prepared: now, meshed: now }, now, []);
    for (let i = 0; i < 3; i++) frame();
    w.forge.ready = true;
  };
  for (const id of [1, 2, 3]) line(id);
  frame();
  expect([w.shown()[0], w.forge.toggleView.mock.calls.length]).toEqual(["Opening the whole map…", 2]);
  for (let i = 0; i < 60; i++) frame();
  expect([w.shown()[0], w.forge.radiusM, w.forge.profile.height]).toEqual(["Step 2 of 2 · The whole map · Draw three lines · 0 of 3", 25, 22000]);
  // A brush made wider or narrower by hand is this step's again before the next line.
  w.forge.radiusM = 40; frame();
  expect(w.forge.radiusM).toBe(25);
  for (const id of [4, 5, 6]) line(id);
  // Its ground is in the picture, but until it is written down no other map opens.
  expect(w.said.at(-1)).toBe("Good. One moment.");
  frame();
  // Here the crowded map doesn't open, so Lantern Tarn is the whole test. Both parts: sculpt-answer.test.ts.
  expect(w.said.at(-1)).toBe("Good. Now a crowded map.");
  await Promise.resolve();
  // There is no Done to find: the question comes up on their wrist by itself.
  expect([w.signals, w.said.at(-1)]).toEqual([["show:forge-sculpt-test"], expect.stringMatching(/^All done\. One question on your wrist/)]);
  // And their own settings, brush and board are back.
  await vi.waitFor(() => expect(w.session.frameRate).toBe(90));
  expect(w.trees).toEqual({ lowPoly: true, middleLOD: false });
  expect([w.forge.radiusM, w.forge.profile.height, w.monitor.active]).toEqual([14, 400, true]);
  const figures = [expect.stringMatching(/^Close up: 3 lines · finished after letting go 20 ms · lowest 50 /), expect.stringMatching(/^Whole map: 3 lines · /)];
  expect(w.shown()).toEqual(["How did the ground follow your hand?", "Instant", "A beat behind", "Laggy", ...figures, "Back to your world"]);
  w.rows.get("fg-sculpt-a-beat-behind")!.act();
  expect(w.shown()).toEqual(["Start over", "Your answer: a beat behind.", ...figures, "Back to your world"]);
  w.rows.get("fg-sculpt-back")!.act();
  expect([w.shown(), w.forge.leaveTest.mock.calls.length, w.kit.panel.mock.calls.length]).toEqual([[], 1, 0]);
});

it("starts nothing when Lantern Tarn can't open", async () => {
  const w = world();
  w.forge.openLantern.mockResolvedValue(false);
  w.forge.sculptTest!();
  await Promise.resolve();
  await Promise.resolve();
  w.update(0);
  expect(w.forge.toggleView).not.toHaveBeenCalled();
});

it("shares results until switched off, and remembers it", () => {
  const add = vi.fn(), row = shareSwitch({ controls: { add } } as never, "x", "s");
  expect([sharing.on, row.on!()]).toEqual([true, true]);
  row.act();
  expect([sharing.on, row.on!(), add.mock.calls.length]).toEqual([false, false, 1]);
  row.act();
  expect(sharing.on).toBe(true);
  // A browser that keeps nothing: on, until they switch it off on this page.
  vi.stubGlobal("localStorage", undefined);
  expect(sharing.on).toBe(true);
  row.act();
  expect(sharing.on).toBe(false);
  row.act();
  expect(sharing.on).toBe(true);
  expect(goesWhere).toContain("No name, no account.");
  expect(goesWhere).toContain("BitPulse's operator and the operator's own AI assistants can read it.");
});

it("says before each part of the smaller-picture test what to do, and that the middle one is blurrier on purpose", () => {
  const view = { place: "fires" }, one = { drawn: {}, visit: {}, steps: [view, view, view] };
  for (const [parts, words, wait] of [
    [[], /^If BitBrowser has been open for a while, close it completely and open it again first\. Three parts, about 40 seconds each\. Don't open Agents until all three are done\. The middle one looks blurrier on purpose\. .*hold your head still in each view\. The smaller-picture test starts now\./, undefined],
    [[one], /^Look straight ahead and hold your head still again\. This part looks blurrier on purpose\. The smaller-picture test, part 2 of 3, starts now\./, "Press VR. The smaller-picture test, part 2 of 3, starts by itself when you're in."],
    [[one, one], /The picture is sharp again\. The smaller-picture test, part 3 of 3, starts now\./, "Press VR. The smaller-picture test, part 3 of 3, starts by itself when you're in."],
  ] as const) {
    carry("size", undefined, undefined, parts);
    const w = world("bellwater640");
    // VR doesn't always come along to the next page: then it says which part waits for the press.
    if (wait) expect(w.forge.testWaits).toBe(wait);
    pass(w, 1000, 8000);
    expect(w.said).toEqual([expect.stringMatching(words)]);
    // Time to read it.
    expect(w.forge.startTest).not.toHaveBeenCalled();
    pass(w, 9000, 10_000);
    expect(w.forge.startTest.mock.calls).toEqual([[false, parts]]);
  }
});

it("says before each part of what costs what what will be seen, and that the world goes away in the third", () => {
  const done = costPages.map((page) => ({ drawn: {}, visit: {}, steps: page.stops.flatMap((s) => s.steps.map((what) => ({ place: s.place, what }))) }));
  for (const [n, map, words] of [
    [0, "bellwater640", /^If BitBrowser has been open for a while, .*first\. Four parts, about eight minutes in all\. .*look wrong on purpose\. .*The test of what costs what starts now\. Opening the menu stops it\. Its result goes to BitPulse\.$/],
    [1, "bellwater640", /This part looks blurrier on purpose\. The test of what costs what, part 2 of 4, starts now\./],
    [2, "bellwater640", /For about a minute the world goes away and you see only a plain color\. That's part of the test\. The test of what costs what, part 3 of 4, starts now\. Opening the menu stops it\. Its result goes to BitPulse\.$/],
    [3, "palmbay640-2", /The picture will look wrong at times, on purpose\. The test of what costs what, part 4 of 4, starts now\./],
  ] as const) {
    carry("costs", undefined, undefined, done.slice(0, n));
    const w = world(map);
    pass(w, 1000, 8000);
    expect(w.said).toEqual([expect.stringMatching(words)]);
    pass(w, 9000, 10_000);
    expect(w.forge.startTest.mock.calls).toEqual([[false, undefined, done.slice(0, n)]]);
  }
});
