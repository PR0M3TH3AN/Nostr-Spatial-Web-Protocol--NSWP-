import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as T from "three";

const { openForgePage } = vi.hoisted(() => ({ openForgePage: vi.fn() }));
vi.mock("../src/opening.js", () => ({ openForgePage }));
import { arrive, carry, followed, places, pressed, questTests, section, Strokes, whereItRan } from "../src/quest-tests.js";

function store() {
  const kept = new Map<string, string>();
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
}
beforeEach(() => {
  openForgePage.mockClear();
  const words: string[] = [];
  const g = new Proxy({}, { get: (_t, k) => k === "measureText" ? (t: string) => ({ width: t.length * 10 }) : k === "fillText" ? (t: string) => words.push(t) : () => {}, set: () => true });
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => g }), words });
  vi.stubGlobal("sessionStorage", store());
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
  for (const n of [1, 2, 3]) places(n).forEach((b, i) => expect(pressed((b.x + b.w / 2) / 1024, (b.y + b.h / 2) / 720, n)).toBe(i));
  expect(pressed(.5, .1, 2)).toBe(-1);
});

function world(o: { bellwater?: boolean; start?: boolean } = {}) {
  const rows = new Map<string, { id: string; section?: string; label: unknown; act(): void; hidden?: () => boolean }>();
  const boards: { onPress(x: number, y: number): void; open: boolean; words(): string[] }[] = [];
  const said: string[] = [], signals: string[] = [], ran: string[] = [];
  const results: { id: string; label: string }[] = [];
  const monitor = { active: false, reading: { fps: 55, peakMs: 25 }, toggle() { this.active = !this.active; } };
  const kit = {
    head: new T.Vector3(0, 1.6, 0), monitor, closeEditor: vi.fn(),
    editorXR: () => ({ isPresenting: true, getCamera: () => new T.PerspectiveCamera() }),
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
    benchmarkFrame: undefined as unknown, panel: "", lowering: true, useShape: vi.fn(), toggleView: vi.fn(), openLantern: vi.fn(async () => true), leaveTest: vi.fn(),
    strokeClock: { clear: vi.fn(), reading: () => ({ behind: [80, 420], after: [900, 900] }) },
  };
  const update = questTests(kit as never, forge as never, { bellwater: !!o.bellwater, start: !!o.start, where: () => ({ name: "Quest Browser 41", ran: "Quest Browser 41 · build 01234567", load: "No load here." }) });
  const up = () => boards.filter((b) => b.open);
  const press = (i: number, of: number) => { const b = places(of)[i]; up()[0].onPress((b.x + b.w / 2) / 1024, (b.y + b.h / 2) / 720); };
  const words = () => (document as unknown as { words: string[] }).words.splice(0).join(" | ");
  return { rows, boards, up, press, words, said, signals, ran, results, monitor, forge, update };
}

it("stands a button beside the opening map in VR, and takes it away at the first stroke", () => {
  const w = world({ start: true });
  w.forge.inXR = false;
  w.update(0);
  expect(w.boards).toHaveLength(0);
  w.forge.inXR = true;
  w.update(1);
  expect(w.up()).toHaveLength(1);
  w.press(0, 1);
  expect(w.signals).toEqual(["show:" + section]);
  w.forge.busyDrawing = true;
  w.update(2);
  expect(w.up()).toHaveLength(0);
  w.forge.busyDrawing = false;
  w.update(3);
  expect(w.boards).toHaveLength(1);
});

it("goes to Bellwater the way My Worlds does, so the edit is kept, and opens the send screen there without pressing it", () => {
  const here = world();
  here.rows.get("fg-quest-speed")!.act();
  expect(here.ran).toEqual(["fg-test-stress640"]);
  const there = world({ bellwater: true });
  there.forge.inXR = false;
  there.update(0);
  expect(there.forge.displays.comparison).not.toHaveBeenCalled();
  there.forge.inXR = true;
  there.update(1);
  there.update(2);
  expect(there.forge.displays.comparison).toHaveBeenCalledTimes(1);
  expect(there.ran).toEqual([]);
  // Nothing of ours is in the picture while it measures, and the result comes up after.
  there.forge.benchmarkFrame = () => {};
  there.update(3);
  expect(there.up()).toHaveLength(0);
  there.forge.benchmarkFrame = undefined;
  there.results.push({ id: "forge-route-status", label: "BitPulse received · abcde" });
  there.update(4);
  there.words();
  there.update(5);
  const shown = there.words();
  expect(shown).toContain("BitPulse received · abcde");
  expect(shown).toContain("Quest Browser 41 · build 01234567");
  expect(shown).not.toContain("To send it");
  there.results.push({ id: "forge-route-chip", label: "Graphics time from BitBrowser" }, { id: "forge-route-share-send", label: "Send to BitPulse" });
  there.update(1000);
  const more = there.words();
  expect(more).toContain("Graphics time from BitBrowser");
  expect(more).toContain("turn your left wrist up");
  there.press(0, 1);
  expect(openForgePage).toHaveBeenCalledWith("/", true);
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
  w.press(0, 2);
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
