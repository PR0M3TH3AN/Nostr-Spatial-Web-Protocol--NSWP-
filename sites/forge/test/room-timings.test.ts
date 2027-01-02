// The guard room's two timings from the last turn to BitPulse and back: what is sent, when nothing is, and what stands in Travel later.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { closeCheaper, closeFull, closeRows, CloseStop, closeTurns } from "../src/close-room-stop.js";
import { atmosphereRows, effectTurns } from "../src/room-atmosphere-stop.js";
import { evening, eveningCheaper } from "../src/room-atmosphere.js";
import { drawnLight } from "../src/room-shadow-test.js";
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
const turns: TimedTurn[] = Array.from({ length: 20 }, (_, i) => ({ name: "Thing", frames: 360 - i, seconds: 5.004, longestMs: 14.236, gpuMs: i ? 9.87 : null, MHz: i ? 545 : null, readings: i ? 5 : 0, overlap: true }));
const sent = () => post.mock.calls.map(([, init]) => JSON.parse(init.body as string));
const soon = () => new Promise((done) => setTimeout(done));

function room(test: RoomTest = "room-parts", beside: "off" | "whole" | "changed" = "off", cheaper = false) {
  const say = vi.fn(), forge = { inXR: true }, state = { timing: false, on: true }, around = { choices: "", lamps: "new", width: 1680 };
  const heard = new Map<string, () => void>(), session = { frameRate: 72, renderState: { layers: [{}] }, addEventListener: (what: string, then: () => void) => heard.set(what, then), removeEventListener: (what: string) => heard.delete(what) };
  const timing = new RoomTiming({ controls: { say, add: vi.fn() }, editorXR: () => ({ getSession: () => session, getCamera: () => ({ cameras: [{ viewport: { z: around.width, w: 1760 } }] }) }) } as never, forge as never, test, { name: "Evening atmosphere", now: () => beside, cheaper: () => cheaper, choices: () => around.choices }, () => around.lamps as never);
  const rows = [...timing.before("t", "travel", () => !state.on || state.timing), ...timing.after("t", "travel", () => state.timing)];
  const shown = () => rows.filter((r) => !r.hidden?.()).map((r) => (typeof r.label === "string" ? r.label : r.label()));
  const press = async (label: string) => { rows.find((r) => !r.hidden?.() && (typeof r.label === "string" ? r.label : r.label()) === label)!.act(); await soon(); };
  return { timing, forge, state, say, shown, press, around, heard,
    run: async (between?: () => void, ran = turns) => { timing.begin(); timing.look(); await soon(); between?.(); timing.look(); timing.halt(); timing.end(ran, lines); await soon(); } };
}

it("sends the twenty turns by itself, says so under the lines, and still says it when the room is entered again", async () => {
  const w = room("room-effects", "whole");
  expect(w.shown()).toEqual([expect.stringMatching(/goes to BitPulse by itself/), "Share test results"]);
  await w.run();
  expect(sent()).toHaveLength(1);
  const [body] = sent();
  expect(Object.keys(body)).toEqual(["v", "project", "test", "synthetic", "nonce", "ran", "load", "session", "build", "map", "hz", "refreshSource", "beside", "lamps", "picture", "turns"]);
  expect(body).toMatchObject({ v: 15, project: "forge", test: "room-effects", synthetic: false, load: null, session: "xr", build: "b".repeat(32), map: "guard", hz: 72, refreshSource: "session", beside: "whole" });
  expect(body.ran).toMatchObject({ browser: "quest-browser", device: "quest_3s" });
  expect(body.turns).toHaveLength(20);
  expect(body).toMatchObject({ lamps: "new", picture: [1680, 1760, 4, "projection", null, true] });
  // The Quest's own browser can't read the graphics chip, whatever a page may think it heard.
  expect(body.turns.slice(0, 2)).toEqual([[360, 500, 1424, null, null, 0], [359, 500, 1424, null, null, 0]]);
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

it("goes at once from BitBrowser, as an assumed Quest 3S where nobody has said", async () => {
  page("Mozilla/5.0 (X11; Linux x86_64) Chrome/150.0.0.0 BitBrowser/1.5-2026-12-22-overlap Wolvic/1.5-2026-12-22-overlap Safari/537.36");
  const w = room();
  await w.run();
  expect(sent()).toHaveLength(1);
  expect(sent()[0].ran).toMatchObject({ browser: "bitbrowser", device: "quest_3s", deviceFrom: null });
  expect(sent()[0].turns.slice(0, 2)).toEqual([[360, 500, 1424, null, null, 0], [359, 500, 1424, 987, 545, 5]]);
  expect(w.shown().at(-1)).toMatch(/^Done and sent/);
  // Who has corrected it, under My Worlds, has it in the next one.
  stored.set("forge:speed-quest", "quest_3");
  await w.run();
  expect(sent()[1].ran).toMatchObject({ device: "quest_3", deviceFrom: "person" });
});

it("goes from inside BitPortal too, and from inside no other page", async () => {
  const inside = (...above: string[]) => { page(); vi.stubGlobal("window", { top: {} }); vi.stubGlobal("location", Object.assign(new URL("https://forge.bitblocks.network/?tour=guard"), { ancestorOrigins: above })); };
  inside("https://bitportal.network");
  const w = room();
  await w.run();
  expect([sent().length, w.shown().at(-1)]).toEqual([1, expect.stringMatching(/^Done and sent/)]);
  for (const above of [[], ["https://www.bitportal.network"], ["https://bitportal.network.example"], ["http://bitportal.network"], ["https://bitportal.network", "https://example.com"], ["https://example.com", "https://bitportal.network"]]) {
    inside(...above);
    const other = room();
    await other.run();
    expect([sent().length, other.shown().at(-1)]).toEqual([1, "Done. Not sent. Kept here. Nothing is sent from inside another site. Open the Forge by itself or through BitPortal."]);
  }
});

it("sends nothing of a run on whose way something changed, and says what", async () => {
  const cases: [string, (w: ReturnType<typeof room>) => void][] = [
    ["Evening atmosphere changed", (w) => { w.around.choices = "{}"; }],
    ["The lamps' shadows changed", (w) => { w.around.lamps = "live"; }],
    ["The picture's size changed", (w) => { w.around.width = 1200; }],
    ["The headset was taken off or showed its own menu", (w) => w.heard.get("visibilitychange")!()],
    ["The headset was taken off or showed its own menu", (w) => w.heard.get("end")!()],
  ];
  for (const [why, change] of cases) {
    const w = room();
    await w.run(() => change(w));
    expect(w.shown().slice(3)).toEqual([...lines, why + " while this ran, so it isn't sent. Time it once more."]);
    // Also when the room is entered again.
    expect(room().shown().at(-1)).toMatch(/isn't sent/);
    expect(w.heard.size).toBe(0);
    // The next one counts again.
    await w.run();
    expect(w.shown().at(-1)).toMatch(/^Done and sent/);
  }
  expect(post).toHaveBeenCalledTimes(cases.length);
});

it("says whether the room's light came finished, or how the lamps' shadows are worked out", () => {
  const rooms = { enabled: true, baked: true, sharp: true, mask: { ready: true, lighted: true }, place: { ready: false } };
  const told = [{}, { sharp: false }, { baked: false }, { enabled: false }, { place: { ready: true } }].map((more) => drawnLight({ ...rooms, ...more } as never));
  expect(told).toEqual(["new", "baked", "live", "none", "finished"]);
});

it("leaves out a figure that can't be right", async () => {
  page("Mozilla/5.0 (X11; Linux x86_64; Quest 3S) Chrome/150.0.0.0 BitBrowser/1.5-2026-12-22-overlap Wolvic/1.5-2026-12-22-overlap Safari/537.36");
  const w = room();
  await w.run(undefined, turns.map((t, i) => ({ ...t, ...(i === 1 ? { gpuMs: 700 } : i === 2 ? { MHz: 4000 } : i === 3 ? { readings: 30, overlap: false } : {}) })));
  if (w.shown().includes("Quest 3S")) await w.press("Quest 3S");
  expect(sent()[0].turns.slice(1, 4).map((r: unknown[]) => r.slice(3))).toEqual([[null, null, 0], [987, null, 5], [987, 545, 10]]);
  expect(sent()[0].picture.at(-1)).toBe(null);
});

it("times nothing where the wall damage can't be made: a whole wall would look free", () => {
  const said: string[] = [], keeper = { begin: vi.fn(), look: vi.fn(), halt: vi.fn(), end: vi.fn() };
  const made = { why: "", damage: undefined, ready: () => true, apply: vi.fn(), under: vi.fn(), frame: vi.fn() };
  const stop = new CloseStop(() => made as never, (text) => said.push(text), () => undefined, () => ({}) as never, undefined, keeper);
  let now = performance.now();
  stop.time();
  const until = (name: string) => { for (let i = 0; i < 4000 && stop.timing && (stop as unknown as { wanted: object }).wanted !== closeTurns[name]; i++) stop.frame(now += 100); };
  made.why = "No worker here";
  return (async () => {
    for (let i = 0; i < 400 && stop.timing; i++) { until("Wall damage"); stop.frame(now += 100); await soon(); }
    expect(said.at(-1)).toBe("The wall damage couldn't be made here, so nothing was timed.");
    expect(stop.lines).toEqual([]);
    expect(keeper.end).not.toHaveBeenCalled();
    expect(keeper.halt).toHaveBeenCalledOnce();
  })();
});

it("times nothing where the walls' own detail can't be made", async () => {
  const said: string[] = [], keeper = { begin: vi.fn(), look: vi.fn(), halt: vi.fn(), end: vi.fn() };
  const made = { why: "", damage: {}, bare: true, ready: () => true, apply: vi.fn(), under: vi.fn(), frame: vi.fn() };
  const stop = new CloseStop(() => made as never, (text) => said.push(text), () => undefined, () => ({}) as never, undefined, keeper);
  let now = performance.now();
  stop.time();
  for (let i = 0; i < 20_000 && stop.timing; i++) { stop.frame(now += 100); await Promise.resolve(); }
  expect(said.at(-1)).toBe("The walls' close-up detail couldn't be made here, so nothing was timed.");
  expect(keeper.end).not.toHaveBeenCalled();
});

it("says On only of fine grain that is drawn, tells a test why not, and offers another try", () => {
  const rows: { id: string; label: string | (() => string); hidden?: () => boolean; act(): void }[] = [], notes: unknown[] = [];
  const add = vi.fn((...all: typeof rows) => void rows.push(...all));
  const fine = { state: "coming", why: "", tries: 1, get told() { const { state, why, tries } = this; return { state, why, tries }; }, again: vi.fn() };
  const kit = { controls: { add, say: vi.fn(), theme: { motion: true } }, note: (key: string, value: unknown) => void notes.push([key, value]) };
  const forge = { inXR: true, group: { userData: {} }, frameBudget: { hold: vi.fn(), release: vi.fn() }, blockout: { coatings: { fine, shade: { programs: { declined: new Set() }, rooms: { place: { ready: true } } } } } };
  const stop = closeRows(kit as never, forge as never, () => undefined, closeCheaper);
  const says = () => ["grain", "depth", "relief"].map((id) => (rows.find((r) => r.id === "fg-close-" + id)!.label as () => string)()), again = rows.find((r) => r.id === "fg-close-again")!;
  stop.heard!();
  expect(says()).toEqual(["Fine grain \u00b7 Coming", "Holes and brick joints \u00b7 Coming", "Relief shading \u00b7 Coming"]);
  expect(again.hidden!()).toBe(true);
  Object.assign(fine, { state: "failed", why: "too-late", tries: 3 });
  const drawn = add.mock.calls.length;
  stop.heard!(); stop.heard!();
  // An open menu hears of it once.
  expect(add.mock.calls.length).toBe(drawn + 1);
  expect(says()[0]).toBe("Fine grain \u00b7 Couldn't be made here");
  expect(again.hidden!()).toBe(false);
  again.act();
  expect(fine.again).toHaveBeenCalledOnce();
  Object.assign(fine, { state: "drawn", why: "", tries: 1 });
  stop.heard!();
  expect(says()[0]).toBe("Fine grain \u00b7 On");
  rows.find((r) => r.id === "fg-close-grain")!.act();
  expect(says()[0]).toBe("Fine grain \u00b7 Off");
  expect(notes).toEqual([["forge-fine", { state: "coming", why: "", tries: 1 }], ["forge-fine", { state: "failed", why: "too-late", tries: 3 }], ["forge-fine", { state: "drawn", why: "", tries: 1 }]]);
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
  const forge = { inXR: true, group: { userData: {} as Record<string, unknown> }, frameBudget: { hold: vi.fn(), release: vi.fn() }, blockout: { coatings: { shade: { programs: { declined: new Set() }, rooms: { place: { ready: true } } } } } };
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

function rowsOf(...opens: [] | [typeof eveningCheaper, typeof closeCheaper]) {
  const rows: { id: string; label: string | (() => string); on?: () => boolean; hidden?: () => boolean; act(): void }[] = [];
  const kit = { controls: { add: (...all: typeof rows) => void rows.push(...all), say: vi.fn(), theme: { motion: true } } };
  const forge = { inXR: true, group: { userData: {} as Record<string, unknown> }, frameBudget: { hold: vi.fn(), release: vi.fn() }, blockout: { coatings: { shade: { programs: { declined: new Set() }, rooms: { place: { ready: true } } } } } };
  let close: ReturnType<typeof closeRows> | undefined;
  const mood = atmosphereRows(kit as never, forge as never, () => close, opens[0]);
  close = closeRows(kit as never, forge as never, () => mood, opens[1]);
  const row = (id: string) => rows.find((r) => r.id === id)!, says = (id: string) => { const { label } = row(id); return typeof label === "string" ? label : label(); };
  return { mood, close, row, says };
}
it("opens with both on in the kind the headset gets, says so in the rows, and one press switches each off", () => {
  const w = rowsOf(eveningCheaper, closeCheaper);
  expect([w.row("fg-evening").on!(), w.row("fg-close").on!()]).toEqual([true, true]);
  expect(["fg-evening-tube", "fg-evening-spot", "fg-evening-window", "fg-evening-dust", "fg-close-quality", "fg-close-distance", "fg-close-mirror"].map(w.says))
    .toEqual(["Tube light \u00b7 Cheaper", "Spotlight \u00b7 Cheaper", "Window light \u00b7 Cheaper", "Dust \u00b7 Cheaper", "Wall shading \u00b7 Cheaper", "Seen from \u00b7 75%", "Wet floor and glaze \u00b7 Room and lamps"]);
  w.row("fg-evening").act(); w.row("fg-close").act();
  expect([w.mood.on, w.close.on]).toEqual([false, false]);
  const without = rowsOf();
  expect([without.mood.on, without.close.on]).toEqual([false, false]);
});

it("doesn't call the cheaper kind that a headset opens with somebody's own choice, nor the whole of it", async () => {
  const w = room("room-parts", "whole", true);
  await w.run();
  expect(sent()[0].beside).toBe("whole");
  expect(w.shown()[2]).toMatch(/ \u00b7 Evening atmosphere on, the cheaper kind$/);
  expect(room("room-parts").shown()[2]).toMatch(/on, the cheaper kind$/);
});

it.each([
  ["a headset", eveningCheaper, closeCheaper, evening, closeFull],
  ["a computer", evening, closeFull, eveningCheaper, closeCheaper],
] as const)("calls the room as it opens on %s whole, and changed once a person has switched something", (_, light, detail, otherLight, otherDetail) => {
  const w = rowsOf(light, detail);
  expect([w.mood.beside, w.close.beside]).toEqual(["whole", "whole"]);
  // Off and on again is still as it opens; the other device's kind is somebody's choice here.
  w.row("fg-evening").act(); w.row("fg-close").act();
  expect([w.mood.beside, w.close.beside]).toEqual(["off", "off"]);
  w.row("fg-evening").act(); w.row("fg-close").act();
  expect([w.mood.beside, w.close.beside]).toEqual(["whole", "whole"]);
  w.row("fg-evening-dust").act(); w.row("fg-close-quality").act();
  expect([w.mood.beside, w.close.beside]).toEqual(["changed", "changed"]);
  Object.assign(w.mood.setup, otherLight); Object.assign(w.close.setup, otherDetail);
  expect([w.mood.beside, w.close.beside]).toEqual(["changed", "changed"]);
});

it("times the parts only once the evening that was just switched off has left the walls", () => {
  const made = { why: "", damage: {}, ready: () => true, apply: vi.fn(), under: vi.fn(), frame: vi.fn() }, mood = { on: false, inPlace: false, timing: false, setup: eveningCheaper, held: undefined };
  const stop = new CloseStop(() => made as never, vi.fn(), () => mood as never, () => ({}) as never), counting = () => !!(stop as unknown as { now?: object }).now;
  let now = performance.now();
  stop.time();
  for (let i = 0; i < 100; i++) stop.frame(now += 50);
  expect(counting()).toBe(false);
  mood.inPlace = true;
  for (let i = 0; i < 40; i++) stop.frame(now += 50);
  expect(counting()).toBe(true);
});
