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
/** Someone who has just drawn their six lines. `crowd`: the crowded map opens too; without it the question is in front of them. */
async function drawn(crowd = false, eye?: { width: number }) {
  const rows = new Map<string, Row>(), clock = new StrokeClock();
  const kit = {
    closeEditor: vi.fn(), editingBlocked: () => false,
    ...(eye && { editorXR: () => ({ getSession: () => ({ frameRate: 72, renderState: { layers: [{ fixedFoveation: 0 }] } }), getFoveation: () => 1, getCamera: () => ({ cameras: [{ viewport: { z: eye.width, w: 1760 } }] }) }) }),
    controls: { worldTile: null, worldMenu: vi.fn(), addSection: vi.fn(), say: vi.fn(), signal: vi.fn(), add: (...all: Row[]) => all.forEach((a) => rows.set(a.id, a)) },
  };
  const forge = {
    tileSmoothing: true, ready: true, inXR: true, transitioning: false, busyDrawing: false, view: { active: true, zoom: vi.fn() }, lowering: false, useShape: vi.fn(), toggleView: vi.fn(),
    openLantern: vi.fn(async () => true), openCrowded: vi.fn(async () => crowd && forge.ready), leaveTest: vi.fn(), sculptTest: undefined as undefined | (() => void), strokeClock: clock, radiusM: 14, profile: { height: 400 },
    resize: (by: number) => { forge.radiusM += by; },
  };
  const update = questTests(kit as never, forge as never);
  let now = 0;
  const frames = (n: number) => { for (let i = 0; i < n; i++) { now += 20; clock.frame(now); update(now); } };
  forge.sculptTest!();
  await vi.advanceTimersByTimeAsync(0);
  frames(80);
  let id = 0;
  const line = () => {
    id++;
    clock.begin(now);
    forge.busyDrawing = true;
    forge.ready = false;
    frames(60);
    clock.release(id, now);
    forge.busyDrawing = false;
    clock.land(id, { started: now, prepared: now, meshed: now }, now, []);
    frames(3);
    forge.ready = true;
    frames(160);
  };
  for (let i = 0; i < 6; i++) line();
  await vi.advanceTimersByTimeAsync(0);
  const row = (id: string) => rows.get("fg-sculpt-" + id)!;
  const says = (id: string) => { const r = row(id); return r.hidden?.() ? undefined : typeof r.label === "string" ? r.label : r.label(); };
  const press = async (id: string) => { expect(says(id), id).toBeTruthy(); row(id).act(); await vi.advanceTimersByTimeAsync(0); };
  if (crowd) frames(160);
  else expect(says("asks")).toBe("How did the ground follow your hand?");
  return { says, press, forge, line, frames, said: kit.controls.say.mock.calls, settle: () => vi.advanceTimersByTimeAsync(0) };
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

it("goes with the answer alone where the browser doesn't name the Quest, as an assumed Quest 3S", async () => {
  vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (X11; Linux x86_64) Chrome/150.0.0.0 BitBrowser/1.5-2026-12-22-overlap Wolvic/1.5-2026-12-22-overlap Safari/537.36" });
  const w = await drawn();
  await w.press("instant");
  expect(sent()).toMatchObject([{ felt: "instant", ran: { device: "quest_3s", deviceFrom: null } }]);
  expect(w.says("status")).toMatch(/^Done and sent\./);
});

const waits = "The result goes to BitPulse with your answer, or without one after a minute.";
it("goes on with a crowded map by itself, and one answer goes with both results", async () => {
  const w = await drawn(true);
  expect([w.says("step"), w.says("asks"), w.forge.openCrowded.mock.calls.length]).toEqual(["Crowded map · Step 1 of 3 · Close up · Draw three lines · 0 of 3", undefined, 1]);
  // The first result is written down, and waits for the answer however long the second part takes.
  expect(JSON.parse(kept.get("forge:unsent-tests")!)).toMatchObject([{ state: "unconfirmed", body: { v: 7 } }]);
  await vi.advanceTimersByTimeAsync(3 * answerMs);
  expect(post).not.toHaveBeenCalled();
  // Each place brings its own view and brush, and always the same ones.
  const views = () => w.forge.view.zoom.mock.calls.slice(1);
  expect([views(), w.forge.radiusM]).toEqual([[[0, 14, 0, 0.012, [0, 5, 0]]], 4.5]);
  for (let i = 0; i < 3; i++) w.line();
  expect([w.says("step"), views()[1], w.forge.radiusM, w.forge.profile.height]).toEqual(["Crowded map · Step 2 of 3 · The wood with the river · Draw three lines · 0 of 3", [80, 5, -60, 0.0034, [0, 5, 0]], 25, 22000]);
  for (let i = 0; i < 3; i++) w.line();
  expect([w.says("step"), views()[2], views().length]).toEqual(["Crowded map · Step 3 of 3 · The hills from further away · Draw three lines · 0 of 3", [0, 14, 0, 0.0034, [0, 5, 0]], 3]);
  for (let i = 0; i < 3; i++) w.line();
  await w.settle();
  expect([w.says("asks"), w.says("status"), w.says("again"), w.forge.radiusM, post.mock.calls.length]).toEqual(["How did the ground follow your hand?", waits, undefined, 14, 0]);
  expect([0, 1, 2, 3, 4, 5].map((i) => w.says("result-" + i)?.split(":")[0])).toEqual(["Close up", "Whole map", "Crowded, close up", "Wood with the river", "Crowded, further away", "Close up, crowded beside Lantern Tarn"]);
  await w.press("a-beat-behind");
  const [first, second] = sent();
  expect([first, second]).toMatchObject([
    { v: 7, felt: "behind", small: { strokes: 3, radius: 45 }, large: { strokes: 3, radius: 250 } },
    { v: 13, map: "crowded-1", felt: "behind", heapSmall: { strokes: 3, radius: 45 }, heapLarge: { strokes: 3, radius: 250 }, riverLarge: { strokes: 3, radius: 250 } },
  ]);
  expect([sent().length, first.nonce === second.nonce, w.says("status")]).toEqual([2, false, expect.stringMatching(/^Done and sent\./)]);
  expect(JSON.parse(kept.get("forge:unsent-tests")!)).toEqual([]);
});

it("says how each part's picture was drawn, and leaves it out of the part in which it changed", async () => {
  const eye = { width: 1680 }, w = await drawn(true, eye), group = { width: 1680, height: 1760, samples: 4, route: "projection", backend: null, foveationAsked: 100, tileSmoothing: true };
  for (let i = 0; i < 3; i++) w.line();
  eye.width = 1200;
  w.line();
  await w.press("stop");
  await w.press("instant");
  const [first, second] = sent();
  expect(first).toMatchObject({ v: 7, ...group });
  expect(second.v).toBe(13);
  for (const k of Object.keys(group)) expect(second).not.toHaveProperty(k);
});

it("counts what was drawn when they stop, and sends no second result where nothing was", async () => {
  const some = await drawn(true);
  some.line();
  await some.press("stop");
  await some.press("instant");
  expect(sent()).toMatchObject([{ v: 7, felt: "instant" }, { v: 13, felt: "instant", heapSmall: { strokes: 1 }, heapLarge: { strokes: 0, radius: null }, riverLarge: { strokes: 0, finishMs: null } }]);
  post.mockClear();
  const none = await drawn(true);
  await none.press("stop");
  await none.press("instant");
  expect(sent().map((s) => s.v)).toEqual([7]);
});

it("lets the first result go after its minute once the headset is off, and not while it is on", async () => {
  const w = await drawn(true);
  w.forge.inXR = false; w.frames(1);
  await vi.advanceTimersByTimeAsync(answerMs - 1000);
  // Back in time: it waits for the answer again.
  w.forge.inXR = true; w.frames(1);
  await vi.advanceTimersByTimeAsync(3 * answerMs);
  expect(post).not.toHaveBeenCalled();
  w.forge.inXR = false; w.frames(1);
  await vi.advanceTimersByTimeAsync(answerMs);
  expect(sent()).toMatchObject([{ v: 7, felt: null }]);
  // They come back and finish: the second one has their answer.
  w.forge.inXR = true;
  for (let i = 0; i < 9; i++) w.line();
  await w.settle();
  await w.press("laggy");
  expect(sent()).toMatchObject([{ v: 7, felt: null }, { v: 13, felt: "laggy" }]);
});

it("loses nothing when the page closes, they go back or begin again in the second part", async () => {
  await drawn(true);
  leaving.at(-1)!();
  await vi.advanceTimersByTimeAsync(0);
  expect(sent().map((s) => [s.v, s.felt])).toEqual([[7, null]]);
  const back = await drawn(true);
  await back.press("back");
  expect([sent().length, back.forge.leaveTest.mock.calls.length, back.forge.radiusM]).toEqual([2, 1, 14]);
  // Over again means this map; the first part and its result stay.
  const again = await drawn(true);
  again.line();
  expect([again.says("again"), again.says("step")]).toEqual(["Start this map over", "Crowded map · Step 1 of 3 · Close up · Draw three lines · 1 of 3"]);
  await again.press("again");
  again.frames(200);
  expect([again.says("step"), again.forge.openLantern.mock.calls.length, sent().length]).toEqual(["Crowded map · Step 1 of 3 · Close up · Draw three lines · 0 of 3", 1, 2]);
  // Once all is done it means the whole test, from Lantern Tarn on.
  for (let i = 0; i < 9; i++) again.line();
  await again.settle();
  await again.press("instant");
  expect(sent().slice(2).map((s) => [s.v, s.felt])).toEqual([[7, "instant"], [13, "instant"]]);
  await again.press("again");
  again.frames(200);
  expect([again.says("step"), again.forge.openLantern.mock.calls.length]).toEqual(["Step 1 of 2 · Close up · Draw three lines · 0 of 3", 2]);
});

it("sends both with one press where sharing is off, and both as an assumed Quest 3S", async () => {
  kept.set("forge:share-tests", "0");
  const off = await drawn(true);
  off.line();
  await off.press("stop");
  await off.press("laggy");
  expect([post.mock.calls.length, off.says("send")]).toEqual([0, "Send these"]);
  await off.press("send");
  expect(sent().map((s) => [s.v, s.felt])).toEqual([[7, "laggy"], [13, "laggy"]]);
  kept.clear();
  post.mockClear();
  vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (X11; Linux x86_64) Chrome/150.0.0.0 BitBrowser/1.5-2026-12-22-overlap Wolvic/1.5-2026-12-22-overlap Safari/537.36" });
  const w = await drawn(true);
  w.line();
  await w.press("stop");
  await w.press("instant");
  const ran = { device: "quest_3s", deviceFrom: null };
  expect(sent()).toMatchObject([{ v: 7, felt: "instant", ran }, { v: 13, felt: "instant", ran }]);
});

it("a completed guide cannot restart or leave the map during an automatic run",async()=>{
  const w=await drawn();
  await w.press("instant");
  Object.assign(w.forge,{speedExtras:()=>false});
  expect(w.says("again")).toBeUndefined();
  expect(w.says("back")).toBeUndefined();
  w.forge.sculptTest!();
  expect(w.forge.openLantern).toHaveBeenCalledOnce();
});
