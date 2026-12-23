import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { BridgeStatus } from "../src/bridge-link.js";

/** Each terminal opened, as the test drives it. */
interface Opened { back?: string; cols: number; onBack(back: string | null): void; onClosed(): void; status: BridgeStatus }
let opened: Opened[] = [];
vi.mock("../src/terminal.js", () => ({
  openTerminalPanel: (o: Opened) => {
    const it = Object.assign(o, { status: { at: "connecting" } as unknown as BridgeStatus });
    opened.push(it);
    return { panel: { place: () => ({ at: opened.indexOf(it) }), look: undefined, pin: undefined }, size: { cols: o.cols, rows: 30 }, get status() { return it.status; } };
  },
}));
vi.mock("../src/stay.js", () => ({ wasRefreshed: () => false }));
import { addBroughtTerminals, type BroughtTerminalsOptions } from "../src/bring-terminals.js";

const OPEN = "nswp:brought-open", A = "a".repeat(64), B = "b".repeat(64), NEW = "c".repeat(64);
let kept: Map<string, string>;
beforeEach(() => {
  vi.useFakeTimers();
  opened = [];
  kept = new Map();
  vi.stubGlobal("sessionStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
  vi.stubGlobal("addEventListener", () => {});
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
/** The world's page, loaded anew. */
const page = () => {
  opened = [];
  return addBroughtTerminals({
    brought: { bridge: "1".repeat(64), sessionKey: "2".repeat(64), name: "desk", relays: [], grant: { tags: [["expiration", String(Math.floor(Date.now() / 1000) + 3600)]] } },
    controls: { say() {}, add() {}, addSection() {} }, panels: {}, presenting: () => false,
  } as unknown as BroughtTerminalsOptions);
};
const list = () => (JSON.parse(kept.get(OPEN)!) as { cols: number; back?: string }[]).map((h) => [h.cols, h.back]);

it("a second refresh while the computer is still asking forgets nothing", async () => {
  kept.set(OPEN, JSON.stringify([{ cols: 100, back: A }, { cols: 80, back: B }]));
  void page().restore();
  expect(opened.map((t) => t.back)).toEqual([A]); // one question at a time
  expect(list()).toEqual([[100, A], [80, B]]);

  void page().restore();
  expect(opened.map((t) => t.back)).toEqual([A]);
  opened[0]!.onBack(NEW); // the computer said yes, and gave a new one
  opened[0]!.status = { at: "open", name: "desk", speech: false };
  expect(list()).toEqual([[100, NEW], [80, B]]);
  await vi.advanceTimersByTimeAsync(300);
  expect(opened.map((t) => t.back)).toEqual([A, B]);
  expect(list()).toEqual([[100, NEW], [80, B]]);
});

it("forgets what is over: a program that ended, a terminal put away, words that are no secret", async () => {
  kept.set(OPEN, JSON.stringify([{ cols: 100, back: A }, { cols: 80, back: "not one" }]));
  void page().restore();
  opened[0]!.onBack(null);
  opened[0]!.status = { at: "ended", code: 0 };
  await vi.advanceTimersByTimeAsync(300);
  expect(opened[1]!.back).toBeUndefined();
  expect(list()).toEqual([[100, undefined], [80, undefined]]);
  opened[0]!.onClosed();
  expect(list()).toEqual([[80, undefined]]);
});
