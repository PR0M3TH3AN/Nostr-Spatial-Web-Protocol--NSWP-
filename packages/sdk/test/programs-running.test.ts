import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BridgeStatus } from "../src/bridge-link.js";

/** The line to the computer, as the test says it is. */
let say: (status: BridgeStatus) => void = () => {};
vi.mock("../src/bridge-link.js", () => ({
  openBridgeLink: (o: { onStatus(s: BridgeStatus): void }) => ((say = o.onStatus), { close() {}, send() {}, resize() {} }),
}));
import { openTerminalPanel, type TerminalPanelOptions } from "../src/terminal.js";
import { freshAction, reloadWouldBreak, sayInVr } from "../src/ui/fresh.js";
import type { Controls, UiAction } from "../src/ui/model.js";

describe("a program running in a terminal on the page", () => {
  beforeEach(() => {
    const context = new Proxy({ measureText: () => ({ width: 60 }) } as Record<string | symbol, unknown>, { get: (t, k) => (k in t ? t[k] : () => {}), set: () => true });
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }), activeElement: null, addEventListener() {}, removeEventListener() {} });
    vi.stubGlobal("addEventListener", () => {});
    vi.stubGlobal("removeEventListener", () => {});
    vi.stubGlobal("requestAnimationFrame", () => 0);
  });
  afterEach(() => vi.unstubAllGlobals());
  const quiet = { view: () => ({ chat: { company: false } }) } as unknown as Parameters<typeof reloadWouldBreak>[0];
  const busy = () => reloadWouldBreak(quiet);
  const open = () => {
    let pane!: { onPress(x: number, y: number): void; onClose(): void };
    const panels = { keyboard: { voice: { state: "idle", subscribe: () => () => {}, add: () => () => {}, cancel() {} } }, open: (o: typeof pane) => ((pane = o), { close: () => pane.onClose() }) };
    const terminal = openTerminalPanel({ panels, bridge: "", relays: [], presenting: () => false } as unknown as TerminalPanelOptions);
    return { terminal, press: () => pane.onPress(0.5, 0.5) };
  };

  it("keeps the page from loading itself again, from the first asking until it ends", () => {
    expect(busy()).toBe(false);
    const { terminal, press } = open();
    expect(busy()).toBe(true);
    say({ at: "open", name: "desk", speech: false });
    expect(busy()).toBe(true);
    say({ at: "ended", code: 0 });
    expect(busy()).toBe(false);
    // Another program, opened in the same panel.
    press();
    expect(busy()).toBe(true);
    say({ at: "closed", why: "The connection to your computer closed." });
    expect(busy()).toBe(false);
    terminal.close();
  });

  it("is said in the question before a refresh, and only then", () => {
    const said: string[] = [];
    const items = new Map<string, UiAction>();
    let moving = "casual";
    const controls = { ...quiet, moving: () => moving, say: (line: string) => said.push(line), signal() {}, add: (...a: UiAction[]) => a.forEach((x) => items.set(x.id, x)) } as unknown as Controls;
    freshAction(controls, { fresh: { stale: false, check: async () => false, reload() {}, stop() {} } });
    const ask = () => (items.get("refresh-world")!.act(), items.get("refresh-later")!.act(), said.at(-1));
    expect(ask()).toBe("Refresh now? The world loads again. Press again to go on, or do nothing to stay.");
    const { terminal } = open();
    expect(ask()).toBe("Refresh now? The world loads again. Your terminal closes, and its program may stop. Press again to go on, or do nothing to stay.");
    terminal.close();
    moving = "headset";
    expect(ask()).toBe("Refresh now? This leaves VR and loads the world again. Press again to go on, or do nothing to stay.");
    const second = open().terminal;
    const longest = ask();
    second.close();
    expect(longest).toBe("Refresh now? This leaves VR. Your terminal closes, and its program may stop. Press again to go on, or do nothing to stay.");
    // The headset's line has three rows of about 41 letters (said-line.ts): more is cut, and the end says how to stay.
    expect(longest!.length).toBeLessThanOrEqual(123);
    // A page that never says how they play (a Godot world, a page of somebody's own): what draws the headset says it.
    moving = "casual";
    let presenting = true;
    sayInVr(controls, () => presenting);
    expect(ask()).toMatch(/^Refresh now\? This leaves VR and loads the world again\./);
    presenting = false;
    expect(ask()).toMatch(/^Refresh now\? The world loads again\./);
  });

  it("tells them that the terminal runs on where its Bridge says so, and only where all of them do", () => {
    const said: string[] = [];
    const items = new Map<string, UiAction>();
    const controls = { ...quiet, moving: () => "headset", say: (line: string) => said.push(line), signal() {}, add: (...a: UiAction[]) => a.forEach((x) => items.set(x.id, x)) } as unknown as Controls;
    freshAction(controls, { fresh: { stale: false, check: async () => false, reload() {}, stop() {} } });
    const ask = () => (items.get("refresh-world")!.act(), items.get("refresh-later")!.act(), said.at(-1)!);
    const asks = (words: string) => `Refresh now? This leaves VR. ${words} Press again to go on, or do nothing to stay.`;
    const STOPS = "Your terminal closes, and its program may stop.";
    const one = open().terminal, first = say;
    expect(ask()).toBe(asks(STOPS)); // still being reached: nobody has said yet
    first({ at: "open", name: "desk", speech: false, keptSec: 1800 });
    expect(ask()).toBe(asks("Your terminal runs on for up to 30 minutes."));
    expect(busy()).toBe(true); // it still doesn't refresh by itself: coming back needs a yes at the computer
    const two = open().terminal, second = say;
    second({ at: "open", name: "laptop", speech: false }); // an older Bridge, or one that keeps nothing
    expect(ask()).toBe(asks(STOPS));
    second({ at: "open", name: "laptop", speech: false, keptSec: 60 });
    expect(ask()).toBe(asks("Your terminal runs on for up to 1 minute."));
    two.close();
    // Never longer than the longest that is known to fit a headset's three rows (trials/refresh-question.mjs).
    for (const keptSec of [60, 1800, 119 * 60, 12 * 3600]) {
      first({ at: "open", name: "desk", speech: false, keptSec });
      expect(ask().length).toBeLessThanOrEqual(asks(STOPS).length);
    }
    expect(ask()).toBe(asks("Your terminal runs on for up to 12 hours."));
    one.close();
  });

  it("still being reached after three minutes, holds nothing; a program that runs does, however long", () => {
    vi.useFakeTimers();
    try {
      const { terminal, press } = open();
      say({ at: "asking", code: "1234" });
      vi.advanceTimersByTime(3 * 60_000 - 1);
      expect(busy()).toBe(true);
      vi.advanceTimersByTime(1);
      expect(busy()).toBe(false);
      say({ at: "closed", why: "Nobody at the computer said yes." });
      press();
      expect(busy()).toBe(true);
      say({ at: "open", name: "desk", speech: false });
      vi.advanceTimersByTime(24 * 3600_000);
      expect(busy()).toBe(true);
      terminal.close();
    } finally {
      vi.useRealTimers();
    }
  });

  it("holds nothing once its panel is closed, and one of two still does", () => {
    const [one, two] = [open(), open()];
    one.terminal.close();
    expect(busy()).toBe(true);
    two.terminal.close();
    expect(busy()).toBe(false);
  });
});
