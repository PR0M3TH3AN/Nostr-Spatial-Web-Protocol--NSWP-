import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as T from "three";

const { openForgePage } = vi.hoisted(() => ({ openForgePage: vi.fn() }));
vi.mock("../src/opening.js", () => ({ openForgePage }));
import { arrive, carry, followed, listed, pages, places, pressed, questTests, section, Strokes, usedBefore, whereItRan, wrap } from "../src/quest-tests.js";
import { whichQuest } from "../src/ran.js";

function store() {
  const kept = new Map<string, string>();
  return { get length() { return kept.size; }, key: (i: number) => [...kept.keys()][i] ?? null, getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
}
beforeEach(() => {
  openForgePage.mockClear();
  const words: string[] = [];
  const g = new Proxy({}, { get: (_t, k) => k === "measureText" ? (t: string) => ({ width: t.length * 10 }) : k === "fillText" ? (t: string) => words.push(t) : () => {}, set: () => true });
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => g }), words });
  vi.stubGlobal("sessionStorage", store());
  // A device these tests have been used on, unless a test says otherwise.
  vi.stubGlobal("localStorage", store());
  localStorage.setItem("forge:quest-tests-used", "1");
});
afterEach(() => vi.unstubAllGlobals());

it("carries a press to the test's page once, and forgets an old or unknown one", () => {
  const s = store();
  carry("speed", s, 1000);
  expect(arrive(s, 2000)).toBe("speed");
  expect(arrive(s, 2000)).toBeUndefined();
  carry("sculpting", s, 1000);
  expect(arrive(s, 1000 + 180_001)).toBeUndefined();
  s.setItem("forge:quest-test", "anything 1000");
  expect(arrive(s, 1001)).toBeUndefined();
});

it("names the browser two runs are compared by", () => {
  const quest = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 Chrome/140.0.0.0 OculusBrowser/41.2.0.1 Safari/537.36";
  const day = new Date("2026-12-22T03:00:00Z"), at = (agent: string, ours = false) => whereItRan(agent, "0123456789abcdef", day, ours);
  expect(at("Mozilla/5.0 (Linux; Android 14; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.2.0.18 Chrome/146.0.0.0 VR Safari/537.36")).toEqual({
    name: "Quest Browser 41.2.0.18", ran: "Quest Browser 41.2.0.18 · Chromium 146 · Quest 3S · 2026-12-22 · Forge 01234567",
    load: "The Quest's own browser doesn't tell pages how hard the headset is working.",
  });
  // BitBrowser says its own name, build and all, whether or not its page tools are there.
  for (const build of ["2026-12-19u", "2026-12-21-engine"])
    expect(at("Mozilla/5.0 (Linux; Android 14; Quest 3S) Chrome/146.0.0.0 VR Safari/537.36 BitBrowser/1.5-" + build).name).toBe("BitBrowser " + build);
  expect(at(quest, true).name).toBe("BitBrowser");
  expect(at("Mozilla/5.0 Chrome/140.0.0.0")).toMatchObject({ name: "Chromium 140", load: "" });
  expect(at("").name).toBe("Browser not named");
});

it("reads frames only while a stroke is being made", () => {
  const s = new Strokes();
  s.read(false, { fps: 5, peakMs: 900 });
  expect(s.line()).toBe("0 strokes · no frames read");
  s.read(true, { fps: 61, peakMs: 20 });
  s.read(true, { fps: 48.6, peakMs: 31.4 });
  s.read(false, { fps: 72, peakMs: 14 });
  s.read(true);
  s.read(false);
  expect(s.line()).toBe("2 strokes · lowest 49 frames a second · longest frame 31 ms");
});

it("finds the button a press landed on", () => {
  for (const stacked of [false, true]) for (const n of [1, 2, 3, 4]) {
    const all = places(n, stacked);
    all.forEach((b, i) => expect(pressed((b.x + b.w / 2) / 1024, (b.y + b.h / 2) / 720, n, stacked)).toBe(i));
    for (const b of all) expect([b.x >= 48, b.x + b.w <= 976.01, b.y + b.h <= 672, b.w > 280]).toEqual([true, true, true, true]);
  }
  expect(pressed(.5, .1, 2)).toBe(-1);
  expect(pages(["a".repeat(200), "b".repeat(200), "c"])).toEqual([["a".repeat(200)], ["b".repeat(200), "c"]]);
});

it("begins and ends no line with a dot", () => {
  const g = { measureText: (t: string) => ({ width: t.length }) as TextMetrics }, row = "Quest 3S, as you said · kit 0.173.1 · 2026-12-22";
  for (let most = 12; most < 50; most++) for (const line of wrap(g, row, most)) expect(line).not.toMatch(/^·|·$/);
  expect(wrap(g, row, 24)).toEqual(["Quest 3S, as you said", "kit 0.173.1 · 2026-12-22"]);
  // "kit" stays with its number, though it would have fitted the line before.
  expect(wrap(g, row, 28)).toEqual(["Quest 3S, as you said", "kit 0.173.1 · 2026-12-22"]);
  expect(wrap(g, "one long sentence · that has to break", 12)).toEqual(["one long", "sentence", "that has to", "break"]);
});
it("lists the headset's figures one under the other, each whole, on one page", () => {
  const row = "Headset over the whole test: graphics chip 88%, 97% at most · processor 41%, 55% at most · graphics clock 545 MHz, 492 at the lowest · " +
    "graphics 13.1 ms a frame, 15.9 at most · 2210 MiB of memory free · heat light · battery 70% · 112 frames shown again";
  expect(listed(row)).toEqual(["Headset over the whole test:", "graphics chip 88%, 97% at most", "processor 41%, 55% at most",
    "graphics clock 545 MHz, 492 at the lowest", "graphics 13.1 ms a frame, 15.9 at most", "2210 MiB of memory free · heat light", "battery 70% · 112 frames shown again"]);
  expect(pages(listed(row))).toHaveLength(1);
  for (const plain of ["", "BitBrowser didn't give how hard the headset worked over the whole test."]) expect(listed(plain)).toEqual([plain]);
});

function world(o: { bellwater?: boolean; here?: "palmbay640"; start?: boolean } = {}) {
  const rows = new Map<string, { id: string; section?: string; label: unknown; act(): void; hidden?: () => boolean }>();
  const boards: { onPress(x: number, y: number): void; open: boolean; place: { position: number[] }; words(): string[] }[] = [];
  const said: string[] = [], signals: string[] = [], ran: string[] = [];
  const results: { id: string; label: string }[] = [];
  const monitor = { active: false, options: {} as { blocked?: () => boolean }, reading: { fps: 55, peakMs: 25 }, toggle() { this.active = !this.active; } };
  const camera = new T.PerspectiveCamera();
  const look = (degrees: number) => { camera.rotation.y = -degrees * Math.PI / 180; camera.updateMatrixWorld(); };
  const kit = {
    head: new T.Vector3(0, 1.6, 0), monitor, closeEditor: vi.fn(),
    editorXR: () => ({ isPresenting: true, getCamera: () => camera }),
    panel(content: { onPress(x: number, y: number): void }, place: { position: number[] }) {
      const b = { ...content, open: true, place, words: () => (document as unknown as { words: string[] }).words };
      boards.push(b);
      return () => void (b.open = false);
    },
    controls: {
      addSection: vi.fn(), say: (t: string) => said.push(t), signal: (s: string) => signals.push(s),
      add: (...all: { id: string; label: unknown; act(): void }[]) => all.forEach((a) => rows.set(a.id, a)),
      run: (id: string) => { ran.push(id); return true; }, view: () => ({ sections: [{ items: results }] }),
    },
  };
  const forge = {
    root: "a", ready: true, inXR: true, transitioning: false, busyDrawing: false, view: { active: true }, displays: { comparison: vi.fn() },
    benchmarkFrame: undefined as unknown, resultPanel: undefined as undefined | (() => boolean), panel: "", lowering: true, useShape: vi.fn(), toggleView: vi.fn(), openLantern: vi.fn(async () => true), leaveTest: vi.fn(),
    strokeClock: { clear: vi.fn(), reading: () => ({ behind: [80, 420], after: [900, 900] }) },
  };
  const update = questTests(kit as never, forge as never, { ...(o.bellwater ? { here: "bellwater640" as const } : o.here && { here: o.here }), start: !!o.start, where: () => ({ name: "Quest Browser 41", ran: "Quest Browser 41 · build 01234567", load: "No load here." }) });
  const up = () => boards.filter((b) => b.open);
  const press = (i: number, of: number, stacked = false) => { const b = places(of, stacked)[i]; up()[0].onPress((b.x + b.w / 2) / 1024, (b.y + b.h / 2) / 720); };
  const words = () => (document as unknown as { words: string[] }).words.splice(0).join(" | ");
  return { rows, boards, up, press, words, said, signals, ran, results, monitor, forge, update, look, kit };
}

it("stands both tests straight ahead as VR begins, comes round with the first look, and goes at the first stroke", () => {
  const w = world({ start: true });
  w.forge.inXR = false;
  w.update(0);
  expect(w.boards).toHaveLength(0);
  w.forge.inXR = true;
  w.update(1000);
  expect(w.up()).toHaveLength(1);
  const [x, y, z] = w.up()[0].place.position;
  expect([x, y, z].map((v) => Math.round(v * 100) / 100 + 0)).toEqual([0, 1.5, -1.2]);
  expect(w.words()).toMatch(/Trees, land and sea · 4 minutes.*Speed test · 4 minutes.*Drawing order · 2 minutes.*Sculpting · 4 minutes.*Empty room · 2 minutes/);
  // A glance away leaves it; looking away brings it.
  w.look(90);
  w.update(2000);
  w.look(0);
  w.update(2900);
  expect(w.boards).toHaveLength(1);
  w.look(90);
  w.update(3000);
  w.update(3700);
  expect(w.boards).toHaveLength(2);
  expect(w.up()).toHaveLength(1);
  expect(w.up()[0].place.position[0]).toBeCloseTo(1.2);
  // Settled in: it no longer follows someone who works on the map.
  w.look(0);
  w.update(9500);
  w.update(10500);
  expect(w.boards).toHaveLength(2);
  w.forge.busyDrawing = true;
  w.update(10600);
  expect(w.up()).toHaveLength(0);
  w.forge.busyDrawing = false;
  w.update(10700);
  expect(w.boards).toHaveLength(2);
});

it("comes up by itself only on a device where these tests have been used, which the first visit settles", () => {
  const with_ = (...keys: string[]) => { const s = store() as unknown as Storage; for (const k of keys) s.setItem(k, "x"); return s; };
  // Before this rule: a saved world, signed in or not, or an answer to "which Quest is this" counts.
  for (const known of ["forge:last", "forge:user:" + "a".repeat(64) + ":last", "forge:speed-quest"]) expect(usedBefore(with_("nswp:theme", known))).toBe(true);
  for (const other of [[], ["forge:library"], ["forge:draft:last-one"], ["other:last"]]) expect(usedBefore(with_(...other))).toBe(false);
  // A newcomer who saves a world later still isn't met by it.
  const fresh = with_();
  expect(usedBefore(fresh)).toBe(false);
  fresh.setItem("forge:last", "x");
  expect(usedBefore(fresh)).toBe(false);
  vi.stubGlobal("localStorage", fresh);
  const w = world({ start: true });
  w.update(1);
  expect(w.up()).toHaveLength(0);
  // They find the tests in the menu, and from then on the panel comes up.
  expect([w.rows.get("fg-quest-open")!.section, w.rows.get("fg-quest-open-forge")!.section]).toEqual(["travel", "my-worlds"]);
  w.rows.get("fg-quest-speed")!.act();
  expect(w.ran).toEqual(["fg-test-stress640"]);
  const again = world({ start: true });
  again.update(1);
  expect(again.up()).toHaveLength(1);
  // A browser that keeps nothing never shows it.
  vi.stubGlobal("localStorage", undefined);
  expect(usedBefore()).toBe(false);
});

it("starts any of the five tests from the panel in one press", async () => {
  const nature = world({ start: true });
  nature.update(1);
  nature.press(0, 5, true);
  expect(nature.ran).toEqual(["fg-test-palmbay640"]);
  expect(arrive()).toBe("nature");
  const speed = world({ start: true });
  speed.update(1);
  speed.press(1, 5, true);
  expect(speed.ran).toEqual(["fg-test-stress640"]);
  expect(arrive()).toBe("speed");
  const order = world({ start: true });
  order.update(1);
  order.press(2, 5, true);
  expect(order.ran).toEqual(["fg-test-stress640"]);
  expect(arrive()).toBe("order");
  const sculpt = world({ start: true });
  sculpt.update(1);
  sculpt.press(3, 5, true);
  expect(sculpt.forge.openLantern).toHaveBeenCalledTimes(1);
  // The empty room is a page of its own. My Worlds keeps the edit before it opens.
  const room = world({ start: true });
  room.update(1);
  room.press(4, 5, true);
  expect(room.ran).toEqual(["fg-test-room"]);
  expect(openForgePage).not.toHaveBeenCalled();
  const there = world({ bellwater: true });
  there.rows.get("fg-quest-room")!.act();
  expect(openForgePage).toHaveBeenCalledWith("/empty-room/", true);
});

it("walks Palm Bay's own nine views, and goes straight from one test map to the other", () => {
  carry("nature");
  const there = world({ here: "palmbay640" });
  there.update(1);
  expect(there.up()).toHaveLength(1);
  expect(there.words()).toMatch(/Trees, land and sea · 4 minutes.*nine views.*Start/);
  there.press(0, 2);
  expect(there.forge.displays.comparison).toHaveBeenCalledWith(false);
  // Arriving on the wrong map starts nothing.
  carry("speed");
  const wrong = world({ here: "palmbay640" });
  wrong.update(1);
  expect(wrong.up()).toHaveLength(0);
  // There is no edit to keep on a test map, so no menu of worlds is asked.
  wrong.rows.get("fg-quest-speed")!.act();
  expect(openForgePage).toHaveBeenLastCalledWith("/?example=stress640", true);
  expect([wrong.ran, arrive()]).toEqual([[], "speed"]);
});

it("runs the speed test, shows what Send gives and sends, all from the panel, and sends nothing by itself", () => {
  const here = world();
  here.rows.get("fg-quest-speed")!.act();
  expect(here.ran).toEqual(["fg-test-stress640"]);
  const there = world({ bellwater: true }), say = (id: string, label: string) => {
    const at = there.results.findIndex((r) => r.id === "forge-route-" + id);
    if (at >= 0) there.results.splice(at, 1);
    if (label) there.results.push({ id: "forge-route-" + id, label });
  };
  there.forge.inXR = false;
  there.update(0);
  expect(there.up()).toHaveLength(0);
  there.forge.inXR = true;
  there.update(1);
  expect(there.up()).toHaveLength(1);
  expect(there.words()).toMatch(/Nothing is sent\..*Quest Browser 41 · build 01234567.*Start/);
  expect([there.ran, there.forge.displays.comparison.mock.calls.length]).toEqual([[], 0]);
  // The frame-rate box is out of the way of the panel, and back while the test measures.
  expect(there.monitor.options.blocked!()).toBe(true);
  there.press(0, 2);
  expect([there.ran, there.forge.displays.comparison.mock.calls.length]).toEqual([["forge-route-start"], 1]);
  // Nothing of ours is in the picture while it measures, and the result comes up after.
  there.forge.benchmarkFrame = () => {};
  there.update(3);
  expect(there.up()).toHaveLength(0);
  expect([there.monitor.options.blocked!(), there.forge.resultPanel!()]).toEqual([false, true]);
  there.forge.benchmarkFrame = undefined;
  say("verdict", "Smooth: yes.");
  say("share-send", "Send to BitPulse");
  say("share-quest", whichQuest);
  say("share-what", "Send gives " + "these numbers ".repeat(20));
  say("share-names", "It names your browser. " + "And more. ".repeat(10));
  there.words();
  there.update(600);
  there.update(1200);
  expect(there.kit.closeEditor).toHaveBeenCalledTimes(1);
  // Which Quest first: Send isn't there until they have said.
  expect(there.words()).toMatch(/Smooth: yes\..*no account\..*Which Quest is this\? \| What is sent \| Back to Forge$/);
  there.press(0, 3);
  expect(there.ran.at(-1)).toBe("forge-route-share-quest");
  say("share-quest", "Headset: Quest 3S · press to change");
  there.update(1800);
  expect(there.words()).toMatch(/Send to BitPulse \| Quest 3S · change \| What is sent \| Back to Forge$/);
  // Everything it gives, a page at a time, and back.
  there.press(2, 4);
  expect(there.words()).toMatch(/^What Send gives · 1 of 2 \| Send gives these.*More \| Back to the result$/);
  there.press(0, 2);
  expect(there.words()).toMatch(/2 of 2 \| It names your browser/);
  there.press(0, 1);
  there.words();
  expect(there.ran.filter((id) => id === "forge-route-share-send")).toHaveLength(0);
  there.press(0, 4);
  expect(there.ran.at(-1)).toBe("forge-route-share-send");
  // Figures nobody has sent before: the result says it is marked and what that means, before Send.
  expect(there.words()).not.toContain("Marked as a test");
  say("share-new", "New here, in full.");
  there.update(2100);
  expect(there.words()).toMatch(/no account\..*Marked as a test: a real run, kept out of the averages\..*Send to BitPulse/);
  for (const id of ["share-send", "share-quest", "share-what", "share-names", "share-new"]) say(id, "");
  say("share-status", "BitPulse received · abcde");
  there.update(2700);
  expect(there.words()).toMatch(/BitPulse received · abcde \| Quest Browser 41 \| Back to Forge$/);
  there.press(0, 1);
  expect(openForgePage).toHaveBeenCalledWith("/", true);
});

it("says why a speed test stopped, and starts it again", () => {
  const w = world({ bellwater: true });
  w.rows.get("fg-quest-speed")!.act();
  w.update(1);
  w.forge.benchmarkFrame = () => {};
  w.update(2);
  w.forge.benchmarkFrame = undefined;
  w.results.push({ id: "forge-route-status", label: "Stopped." });
  w.words();
  w.update(3);
  expect(w.words()).toMatch(/Stopped\. \| Quest Browser 41 \| Start again \| Back to Forge$/);
  w.press(0, 2);
  expect(w.ran).toEqual(["forge-route-start"]);
});

it("runs the drawing order test from its own row, shows the answer and every figure, and offers nothing to send", () => {
  const w = world({ bellwater: true });
  w.rows.get("fg-quest-order")!.act();
  w.update(1);
  expect(w.words()).toMatch(/^Drawing order · 2 minutes.*In BitBrowser only\. Nothing is sent\..*Start \| Back to Forge$/);
  w.press(0, 2);
  expect([w.ran, w.forge.displays.comparison.mock.calls]).toEqual([["forge-route-start"], [[true]]]);
  w.forge.benchmarkFrame = () => {};
  w.update(2);
  expect(w.up()).toHaveLength(0);
  w.forge.benchmarkFrame = undefined;
  for (const [id, label] of [["verdict", "Keep today's order."], ["order-0", "Fires: today 13.0"], ["order-1", "Ridge: today 9.0"], ["order-2", "Graphics clock 545 to 545 MHz"]])
    w.results.push({ id: "forge-route-" + id, label });
  w.words();
  w.update(600);
  expect(w.words()).toBe("Drawing order · your result | Keep today's order. | Fires: today 13.0 | Ridge: today 9.0 | Graphics clock 545 to 545 MHz | " +
    "Nothing was sent. A picture of this panel is all we need. | Quest Browser 41 | Back to Forge");
  // The other test's Start would open this result and not begin.
  w.rows.get("fg-quest-speed")!.act();
  expect(w.said.at(-1)).toBe("Clear the last test's result first, then press Speed test again.");
  expect(w.forge.displays.comparison).toHaveBeenCalledTimes(1);
});

it("sets the sculpting test up in one press: the map, the table, Raise and the monitor", async () => {
  const w = world();
  w.rows.get("fg-quest-sculpt")!.act();
  await vi.waitFor(() => { w.update(0); expect(w.forge.toggleView).toHaveBeenCalledWith(true); });
  expect(w.forge.useShape).toHaveBeenCalled();
  expect(w.forge.lowering).toBe(false);
  expect(w.monitor.active).toBe(true);
  w.update(1);
  w.forge.busyDrawing = true;
  w.update(2);
  w.forge.busyDrawing = false;
  w.update(3);
  w.words();
  // The box of frame rates is there to be read while they sculpt, clear of the panel, and gone from over the result.
  expect([w.monitor.options.blocked!(), w.up()[0].place.position[0] > .5]).toEqual([false, true]);
  // Turned to read the panel, the box would cover its corner; back at the table it is there again.
  w.look(30);
  expect(w.monitor.options.blocked!()).toBe(true);
  w.look(0);
  expect(w.monitor.options.blocked!()).toBe(false);
  w.press(0, 2);
  expect(w.monitor.options.blocked!()).toBe(true);
  const result = w.words();
  expect(result).toContain("1 stroke · lowest 55 frames a second · longest frame 25 ms");
  expect(result).toContain("Ground behind your hand: 80 to 420 ms");
  expect(result).toContain("Finished after letting go: 900 ms");
  w.press(1, 3);
  expect(w.words()).toContain("Done · a beat behind");
  w.press(0, 1);
  expect(w.forge.leaveTest).toHaveBeenCalled();
  expect(openForgePage).not.toHaveBeenCalled();
});

it("keeps the question after Done when the test was chosen on the opening panel", async () => {
  const w = world({ start: true });
  w.update(1);
  w.press(3, 5, true);
  // Lantern Tarn is another map than the one the opening panel stood beside.
  w.forge.root = "b";
  await vi.waitFor(() => { w.update(100); expect(w.forge.toggleView).toHaveBeenCalledWith(true); });
  w.update(200);
  w.words();
  w.press(0, 2);
  for (const now of [300, 400, 500, 9000]) w.update(now);
  expect(w.up()).toHaveLength(1);
  expect(w.words()).toMatch(/How did the ground follow your hand\?.*Instant \| A beat behind \| Laggy$/);
  w.press(1, 3);
  for (const now of [9100, 9200, 18000]) w.update(now);
  expect(w.up()).toHaveLength(1);
  expect(w.words()).toContain("Done · a beat behind");
});

it("starts nothing when Lantern Tarn can't open", async () => {
  const w = world();
  w.forge.openLantern.mockResolvedValue(false);
  w.rows.get("fg-quest-sculpt")!.act();
  await Promise.resolve();
  await Promise.resolve();
  w.update(0);
  expect(w.forge.toggleView).not.toHaveBeenCalled();
  expect(w.boards).toHaveLength(0);
});
