import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { answerMs, questTests } from "../src/quest-tests.js";
import { StrokeClock } from "../src/stroke-clock.js";

vi.mock("nswp-sdk/three", () => ({ runningBuild: () => "b".repeat(32) }));
vi.mock("nswp-sdk/menu", () => ({ arrivesUnseen: () => false }));

const post = vi.fn(async (_to: string, _init: RequestInit) => ({ status: 204 })), leaving: (() => void)[] = [];
const sent = () => post.mock.calls.map(([, init]) => JSON.parse(init.body as string));
let kept: Map<string, string>;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  post.mockClear();
  leaving.length = 0;
  kept = new Map();
  const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
  const page = {}; Object.assign(page, { top: page });
  for (const [name, what] of Object.entries({
    fetch: post, window: page, localStorage: store, sessionStorage: store, location: new URL("https://forge.bitblocks.network/"),
    addEventListener: (type: string, then: () => void) => { if (type === "pagehide") leaving.push(then); },
  })) vi.stubGlobal(name, what);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

type Row = { id: string; label: string | (() => string); hidden?: () => boolean; act(): void };
/** Someone who has just drawn their six lines, with the question in front of them. */
async function drawn() {
  const rows = new Map<string, Row>(), clock = new StrokeClock();
  const kit = {
    closeEditor: vi.fn(), editingBlocked: () => false,
    controls: { worldTile: null, worldMenu: vi.fn(), addSection: vi.fn(), say: vi.fn(), signal: vi.fn(), add: (...all: Row[]) => all.forEach((a) => rows.set(a.id, a)) },
  };
  const forge = {
    ready: true, inXR: true, transitioning: false, busyDrawing: false, view: { active: true, zoom: vi.fn() }, lowering: false, useShape: vi.fn(), toggleView: vi.fn(),
    openLantern: async () => true, leaveTest: vi.fn(), sculptTest: undefined as undefined | (() => void), strokeClock: clock, radiusM: 14, profile: { height: 400 },
    resize: (by: number) => { forge.radiusM += by; },
  };
  const update = questTests(kit as never, forge as never);
  let now = 0;
  const frames = (n: number) => { for (let i = 0; i < n; i++) { now += 20; clock.frame(now); update(now); } };
  forge.sculptTest!();
  await vi.advanceTimersByTimeAsync(0);
  frames(80);
  for (let id = 1; id <= 6; id++) {
    clock.begin(now);
    forge.busyDrawing = true;
    forge.ready = false;
    frames(60);
    clock.release(id, now);
    forge.busyDrawing = false;
    clock.land(id, { started: now, prepared: now, meshed: now }, now, []);
    frames(3);
    forge.ready = true;
    frames(80);
  }
  await vi.advanceTimersByTimeAsync(0);
  const row = (id: string) => rows.get("fg-sculpt-" + id)!;
  const says = (id: string) => { const r = row(id); return r.hidden?.() ? undefined : typeof r.label === "string" ? r.label : r.label(); };
  const press = async (id: string) => { expect(says(id), id).toBeTruthy(); row(id).act(); await vi.advanceTimersByTimeAsync(0); };
  expect(says("asks")).toBe("How did the ground follow your hand?");
  return { says, press, forge };
}

it("waits for the answer and goes with it, once", async () => {
  const w = await drawn();
  await vi.advanceTimersByTimeAsync(answerMs - 1000);
  expect([post.mock.calls.length, w.says("status"), w.says("send")]).toEqual([0, "The result goes to BitPulse with your answer, or without one after a minute.", undefined]);
  await w.press("a-beat-behind");
  expect(sent()).toMatchObject([{ v: 7, felt: "behind", small: { strokes: 3 }, large: { strokes: 3 } }]);
  expect([w.says("asks"), w.says("felt"), w.says("status")]).toEqual([undefined, "Your answer: a beat behind.", expect.stringMatching(/^Done and sent\./)]);
  await vi.advanceTimersByTimeAsync(2 * answerMs);
  leaving.forEach((then) => then());
  expect(post).toHaveBeenCalledTimes(1);
});

it("goes without an answer after a minute, on the way back, or as the page closes", async () => {
  const after = await drawn();
  await vi.advanceTimersByTimeAsync(answerMs);
  expect([sent().map((s) => s.felt), after.says("asks"), after.says("instant"), after.says("felt")]).toEqual([[null], undefined, undefined, "Your answer: none."]);
  const back = await drawn();
  await back.press("back");
  expect([sent().length, back.forge.leaveTest.mock.calls.length]).toEqual([2, 1]);
  await drawn();
  leaving.at(-1)!();
  await vi.advanceTimersByTimeAsync(0);
  expect(sent().map((s) => s.felt)).toEqual([null, null, null]);
  expect(new Set(sent().map((s) => s.nonce)).size).toBe(3);
});

it("is kept in this browser while it waits, so a page that dies loses no result", async () => {
  await drawn();
  expect(JSON.parse(kept.get("forge:unsent-tests")!)).toMatchObject([{ state: "unconfirmed", body: { v: 7, felt: null } }]);
});

it("sends nothing with sharing off, and one press sends it with the answer in it", async () => {
  kept.set("forge:share-tests", "0");
  const w = await drawn();
  await vi.advanceTimersByTimeAsync(5 * answerMs);
  await w.press("laggy");
  expect([post.mock.calls.length, w.says("send")]).toEqual([0, "Send this one"]);
  await w.press("send");
  expect(sent()).toMatchObject([{ felt: "laggy" }]);
});

it("sends one with both answers where the browser doesn't name the Quest, in either order", async () => {
  vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (X11; Linux x86_64) Chrome/150.0.0.0 BitBrowser/1.5-2026-12-22-overlap Safari/537.36" });
  const first = await drawn();
  await vi.advanceTimersByTimeAsync(5 * answerMs);
  await first.press("instant");
  expect(post).not.toHaveBeenCalled();
  await first.press("quest-is-quest_3s");
  expect(sent()).toMatchObject([{ felt: "instant", ran: { device: "quest_3s", deviceFrom: "person" } }]);
  kept.clear();
  const second = await drawn();
  await second.press("quest-is-quest_3s");
  expect(post).toHaveBeenCalledTimes(1);
  await second.press("laggy");
  expect(sent()[1]).toMatchObject({ felt: "laggy", ran: { device: "quest_3s" } });
});
