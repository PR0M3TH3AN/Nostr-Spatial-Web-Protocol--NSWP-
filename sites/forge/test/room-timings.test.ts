// The guard room's two timings from the last turn to BitPulse and back: what is sent, when nothing is, and what stands in Travel later.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { closeRows, closeTurns } from "../src/close-room-stop.js";
import { atmosphereRows, effectTurns } from "../src/room-atmosphere-stop.js";
import { kept } from "../src/outbox.js";
import { besideOf, RoomTiming, type RoomTest, type TimedTurn } from "../src/room-timings.js";

vi.mock("nswp-sdk/three", async (real) => ({ ...(await real<object>()), runningBuild: () => "b".repeat(32) }));
vi.mock("nswp-sdk/menu", () => ({ arrivesUnseen: () => false }));

const stored = new Map<string, string>();
let answer: number | "none" = 204;
const post = vi.fn(async (_to: string, _init: RequestInit) => { if (answer === "none") throw Error("offline"); return { status: answer }; });
const quest = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36";
function page(agent = quest, more: object = {}) {
  const top = {};
  for (const [name, what] of Object.entries({
    fetch: post, window: Object.assign(top, { top }), location: new URL("https://forge.bitblocks.network/?tour=guard"), navigator: { userAgent: agent, ...more },
    localStorage: { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) },
  })) vi.stubGlobal(name, what);
}
beforeEach(() => { stored.clear(); post.mockClear(); answer = 204; page(); });
afterEach(() => vi.unstubAllGlobals());

const lines = Array.from({ length: 10 }, (_, i) => "Thing " + i + ": 72.0 frames a second, longest 15 ms");
const turns: TimedTurn[] = Array.from({ length: 20 }, (_, i) => ({ name: "Thing", frames: 360 - i, seconds: 5.004, longestMs: 14.236, gpuMs: i ? 9.87 : null, MHz: i ? 545 : null }));
const sent = () => post.mock.calls.map(([, init]) => JSON.parse(init.body as string));
const soon = () => new Promise((done) => setTimeout(done));

function room(test: RoomTest = "room-parts", beside: "off" | "whole" | "changed" = "off") {
  const say = vi.fn(), forge = { inXR: true }, state = { timing: false, on: true };
  const timing = new RoomTiming({ controls: { say, add: vi.fn() }, editorXR: () => ({ getSession: () => ({ frameRate: 72 }) }) } as never, forge as never, test, { name: "Evening atmosphere", now: () => beside });
  const rows = [...timing.before("t", "travel", () => !state.on || state.timing), ...timing.after("t", "travel", () => state.timing)];
  const shown = () => rows.filter((r) => !r.hidden?.()).map((r) => (typeof r.label === "string" ? r.label : r.label()));
  const press = async (label: string) => { rows.find((r) => !r.hidden?.() && (typeof r.label === "string" ? r.label : r.label()) === label)!.act(); await soon(); };
  return { timing, forge, state, say, shown, press, run: async () => { timing.begin(); timing.end(turns, lines); await soon(); } };
}

it("sends the twenty turns by itself, says so under the lines, and still says it when the room is entered again", async () => {
  const w = room("room-effects", "whole");
  expect(w.shown()).toEqual([expect.stringMatching(/goes to BitPulse by itself/), "Share test results"]);
  await w.run();
  expect(sent()).toHaveLength(1);
  const [body] = sent();
  expect(Object.keys(body)).toEqual(["v", "project", "test", "synthetic", "nonce", "ran", "load", "session", "build", "map", "hz", "refreshSource", "beside", "turns"]);
  expect(body).toMatchObject({ v: 15, project: "forge", test: "room-effects", synthetic: false, load: null, session: "xr", build: "b".repeat(32), map: "guard", hz: 72, refreshSource: "session", beside: "whole" });
  expect(body.ran).toMatchObject({ browser: "quest-browser", device: "quest_3s" });
  expect(body.turns).toHaveLength(20);
  expect(body.turns.slice(0, 2)).toEqual([[360, 500, 1424, null, null], [359, 500, 1424, 987, 545]]);
  expect(JSON.stringify(body).length).toBeLessThan(3072);
  const after = [expect.stringMatching(/^Timed at .+ · Evening atmosphere on$/), ...lines, expect.stringMatching(/^Done and sent\. BitPulse has it · [0-9a-f]{10}$/)];
  expect(w.shown().slice(2)).toEqual(after);
  expect(kept()).toEqual([]);
  // The room is left and entered again: another page, the same device.
  expect(room("room-effects").shown().slice(2)).toEqual(after);
  // The other timing has none yet.
  expect(room("room-parts").shown()).toHaveLength(2);
});

it("says that it couldn't be sent, keeps the lines, and sends the very same on a press, also later", async () => {
  answer = 400;
  const w = room();
  await w.run();
  const why = "Done. Not sent yet. Kept here. BitPulse doesn't take this result yet.";
  expect(w.shown().slice(-2)).toEqual([why, "Send again"]);
  expect(w.say).toHaveBeenLastCalledWith(why);
  answer = "none";
  const later = room();
  expect(later.shown().slice(3, 13)).toEqual(lines);
  await later.press("Send again");
  expect(later.shown().slice(-2)).toEqual(["Done. Not sent yet. Kept here. Couldn't reach BitPulse.", "Send again"]);
  answer = 204;
  await later.press("Send again");
  expect(later.shown().at(-1)).toMatch(/^Done and sent/);
  const bodies = post.mock.calls.map(([, init]) => init.body);
  expect([bodies.length, new Set(bodies).size]).toEqual([3, 1]);
});

it("sends nothing with the switch off or where the browser asks not to be tracked", async () => {
  stored.set("forge:share-tests", "0");
  const off = room();
  await off.run();
  expect(off.shown().slice(-2)).toEqual(["Done. Sharing test results is off, so nothing was sent. Kept here.", "Send this one"]);
  stored.clear();
  page(quest, { doNotTrack: "1" });
  const asks = room();
  await asks.run();
  expect(asks.shown().at(-1)).toBe("Your browser asks not to be tracked, so nothing is sent.");
  expect(post).not.toHaveBeenCalled();
});

it("sends nothing from a screen, or where VR was left on the way", async () => {
  const w = room();
  w.forge.inXR = false;
  expect(w.shown()).toEqual([]);
  await w.run();
  expect(w.shown().slice(1)).toEqual([...lines, "On a screen the result only stands here. In a headset it goes to BitPulse by itself."]);
  const half = room();
  half.timing.begin();
  half.forge.inXR = false;
  half.timing.end(turns, lines);
  await soon();
  expect([post.mock.calls.length, kept().length]).toEqual([0, 0]);
});

it("asks which Quest it is where BitBrowser doesn't say, and sends once that is chosen", async () => {
  page("Mozilla/5.0 (X11; Linux x86_64) Chrome/150.0.0.0 BitBrowser/1.5-2026-12-22-overlap Safari/537.36");
  const w = room();
  await w.run();
  expect(post).not.toHaveBeenCalled();
  expect(w.shown().slice(-5)).toEqual([expect.stringMatching(/Which Quest is this\?/), "Quest 3S", "Quest 3", "Quest 2", "Quest Pro"]);
  await w.press("Quest 3S");
  expect(sent()[0].ran).toMatchObject({ browser: "bitbrowser", device: "quest_3s", deviceFrom: "person" });
  expect(w.shown().at(-1)).toMatch(/^Done and sent/);
});

it("ignores what isn't a run of its own in the browser's store", () => {
  for (const bad of ["{", "7", "null", JSON.stringify({ "room-parts": { at: 1, beside: "off", lines: ["one"] } }), JSON.stringify({ "room-parts": { at: 1, beside: "sideways", lines } })]) {
    stored.set("forge:room-timings", bad);
    expect(room().shown()).toHaveLength(2);
  }
});

it("tells whether the other one was off, on as it comes, or on with a choice of their own", () => {
  const comes = { a: 1, b: "x" };
  expect([besideOf(false, { ...comes, a: 2 }, comes), besideOf(true, { ...comes }, comes), besideOf(true, { ...comes, a: 2 }, comes)]).toEqual(["off", "whole", "changed"]);
});

it("holds both timings to ten things, and puts every other row of the two away while one of them runs", () => {
  expect([Object.keys(closeTurns).length, Object.keys(effectTurns).length]).toEqual([10, 10]);
  const rows: { id: string; label: string | (() => string); hidden?: () => boolean; act(): void }[] = [];
  const kit = { controls: { add: (...all: typeof rows) => void rows.push(...all), say: vi.fn(), theme: { motion: true } } };
  const forge = { inXR: true, group: { userData: {} as Record<string, unknown> }, frameBudget: { hold: vi.fn(), release: vi.fn() }, blockout: { coatings: { shade: { rooms: { place: { ready: true } } } } } };
  let close: ReturnType<typeof closeRows> | undefined;
  const mood = atmosphereRows(kit as never, forge as never, () => close);
  close = closeRows(kit as never, forge as never, () => mood);
  const shown = () => rows.filter((r) => !r.hidden?.()).map((r) => r.id);
  expect(shown()).toEqual(["fg-evening", "fg-close"]);
  mood.on = close.on = true;
  expect(shown()).toEqual(expect.arrayContaining(["fg-evening-time", "fg-close-time", "fg-evening-goes", "fg-evening-share"]));
  expect(shown().filter((id) => /-(goes|share)$/.test(id))).toHaveLength(2);
  close.time();
  expect(shown()).toEqual(["fg-close-time"]);
  close.time();
  mood.time();
  expect(shown()).toEqual(["fg-evening-time"]);
});
