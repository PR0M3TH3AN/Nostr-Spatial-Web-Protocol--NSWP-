/**
 * One fault log in Help: the world's and its client's together (protocol/02-doors.md, "The fault log"). Both real ends
 * of the menu's port, joined by a stand-in for the browser's messages between the two pages.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetClientWord, meetClient } from "../src/client-frame.js";
import { DebugLog, forgetKept, readKept, type Schema } from "../src/debug-log.js";
import { configure } from "../src/index.js";
import type { ClientLogPart } from "../src/log-lines.js";
import { portAbove, type MenuAbove } from "../src/menu-above.js";
import { arrivedSettings, arriveWith, currentSettings, resetSettings } from "../src/settings.js";
import type { ClientLog } from "../src/ui/client-log.js";
import { createControls } from "../src/ui/model.js";
import { portBelow, type MenuBelow } from "../src/ui/port-below.js";
import { addLogControls, createWorldLog, WORLD_LOG_KEY, type WorldLog } from "../src/world-log.js";

const CLIENT = "https://portal.example";
const WORLD = "https://grove.portal.example";
const words = { app: "shell", causes: [], events: { door: { step: ["asked", "open"] }, panel: { state: ["open", "closed"] } } } as const satisfies Schema;
const shared = { app: "shell", causes: [], events: { door: { step: ["asked", "open"] } } } as const satisfies Schema;

const store = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
type Hear = (e: { data: unknown; origin: string; source: unknown }) => void;
const g = globalThis as unknown as { window?: unknown; addEventListener?: unknown; localStorage?: unknown };
let toWorld: Hear = () => {};
let toClient: Hear = () => {};
const parent = { postMessage: (word: unknown) => toClient({ data: structuredClone(word), origin: worldAt, source: frameWindow }) };
let worldAt = WORLD;
let clientAt = CLIENT;
const down: Record<string, unknown>[] = [];
const frameWindow = {
  postMessage: (word: Record<string, unknown>) => {
    down.push(word);
    toWorld({ data: structuredClone(word), origin: clientAt, source: parent });
  },
};

let met = false;
let ends: (MenuAbove | MenuBelow | WorldLog)[] = [];
beforeEach(async () => {
  vi.useFakeTimers();
  worldAt = WORLD;
  clientAt = CLIENT;
  down.length = 0;
  g.localStorage = store();
  g.window = { parent, addEventListener: () => {}, removeEventListener: () => {} };
  toClient = () => {};
  g.addEventListener = (type: string, fn: Hear) => void (type === "message" && (toWorld = fn));
  resetSettings();
  forgetClientWord();
  configure({ defaultSigner: null, defaultAirlock: `${CLIENT}/go/`, trustedClients: null });
  // A page says `here` once, in a moment: said now, with nobody to hear, and each test says its own.
  if (!met) meetClient();
  met = true;
  await vi.advanceTimersByTimeAsync(1);
});
afterEach(() => {
  for (const e of ends) e.dispose();
  ends = [];
  forgetClientWord();
  resetSettings();
  configure({ defaultSigner: null, trustedClients: null });
  delete g.window;
  delete g.addEventListener;
  delete g.localStorage;
  vi.useRealTimers();
});

/** The client's own log, as BitPortal would hand it over: three reports, the sign-in panel's lines never shared. */
const clientLog = (tab = store()) => {
  const doors = store();
  const past = new DebugLog(words, { ran: null }, () => 0, tab);
  past.add("door", { step: "asked" });
  past.keep();
  past.keep(doors);
  const log = new DebugLog(words, { ran: null }, () => 0, tab);
  log.add("door", { step: "open" });
  log.add("panel", { state: "open" });
  const without = (r: ReturnType<typeof log.packed>) => ({ ...r, events: r.events.filter((e) => e[2] !== "panel") });
  const asked: boolean[] = [];
  const mine: ClientLog = {
    name: "BitPortal",
    on: () => log.on,
    setOn(on) {
      log.on = on;
      if (!on) this.clear();
    },
    clear() {
      log.clear();
      forgetKept(words, doors);
    },
    parts(share) {
      asked.push(share);
      const all: ClientLogPart[] = [{ which: "now", words, report: log.packed() }];
      const before = log.previous();
      if (before) all.push({ which: "before", words, report: before });
      const door = readKept(words, doors)?.report;
      if (door) all.push({ which: "door", words, report: door });
      return share ? all.map((p) => ({ ...p, words: shared, report: without(p.report) })) : all;
    },
    ours: (origin) => origin === WORLD,
  };
  return { log, mine, asked, doors };
};

const both = (o: { client?: ClientLog | null; world?: boolean; device?: ReturnType<typeof store> } = {}) => {
  const xr = Object.assign(new EventTarget(), { session: null as unknown, isPresenting: false, getSession: () => xr.session, getBaseLayer: () => null });
  const loop = Object.assign(new EventTarget(), { requestAnimationFrame: () => 0, cancelAnimationFrame: () => {} });
  const renderer = { domElement: new EventTarget(), xr, info: { programs: [], memory: { textures: 0, geometries: 0 }, render: { calls: 0, triangles: 0 } } };
  const me = createWorldLog(renderer as never, { page: loop as never, agent: "Quest 3S", device: o.device ?? store(), tab: store(), build: "abcdef01", clock: () => 0 });
  const w = createControls({ title: "The Grove" });
  w.addSection({ id: "help", label: "Help", note: "Somewhere to sit. Drag to look around." });
  w.add({ id: "help-pond", section: "help", kind: "line", label: "The pond is deep.", act: () => {} });
  if (o.world !== false) addLogControls(w, me);
  me.log.add("part", { stopped: "doors" });

  const c = createControls({ title: "BitPortal" });
  c.addSection({ id: "help", label: "Help", note: "Drag to look around." });
  c.add({ id: "help-own", section: "help", label: "Show the tour again", act: () => {} });
  const reported: unknown[] = [];
  const frame = { contentWindow: frameWindow, addEventListener: () => {}, removeEventListener: () => {}, focus: () => {} } as unknown as HTMLIFrameElement;
  const below = portBelow(frame, {
    controls: c, origin: CLIENT, settings: () => ({}), onReported: (s) => void reported.push(s),
    hear: { addEventListener: (_t, fn) => void (toClient = fn as unknown as Hear), removeEventListener: () => {} },
    ...(o.client ? { log: o.client } : {}),
  });
  let presenting = false;
  const above = portAbove(w, { keys: null as never, help: () => "Somewhere to sit.", state: () => ({ headset: { supported: true, presenting } }) });
  ends.push(me, below, above);
  toClient({ data: { nswp: "here", at: "/", menu: 1 }, origin: worldAt, source: frameWindow });
  vi.advanceTimersByTime(1000);
  const helpOf = (view: ReturnType<typeof w.view>) => view.sections.find((s) => s.id === "help")!.items;
  return {
    me, w, c, below, reported,
    /** Help as the client draws it: each row's words, under whose name. */
    help: () => helpOf(below.port.view()).map((i) => (i.from ? `${i.from}: ${i.label}` : i.label)),
    /** The words under its rows: the client's own, and the world's of itself. */
    words: () => (({ note, said }) => [note, said?.note ?? ""])(below.port.view().sections.find((s) => s.id === "help")!),
    worldWords: () => w.view().sections.find((s) => s.id === "help")!.note,
    row: (label: string) => helpOf(below.port.view()).find((i) => i.label === label)!,
    async press(label: string) {
      below.port.run(this.row(label).id);
      await vi.advanceTimersByTimeAsync(1000);
    },
    /** Help as the world draws it, in a headset. */
    worldHelp: () => helpOf(w.view()).map((i) => i.label),
    worldCopy: () => helpOf(w.view()).find((i) => i.id === "log-copy")?.copy ?? "",
    async worldPress(id: string) {
      w.run(id);
      await vi.advanceTimersByTimeAsync(2000);
    },
    headset(on: boolean) {
      presenting = on;
      xr.session = on ? Object.assign(new EventTarget(), { requestAnimationFrame: () => 0, visibilityState: "visible" }) : null;
      const s = xr.session;
      if (on) xr.dispatchEvent(new Event("sessionstart"));
      vi.advanceTimersByTime(1000);
      return s as EventTarget | null;
    },
  };
};

describe("one fault log, where the client draws the menu", () => {
  it("has one set of rows, the client's own; the world's lines and then the client's, each under its name", async () => {
    const t = both({ client: clientLog().mine });
    expect(t.help()).toEqual(["Show the tour again", "Read the fault log", "Keep a fault log", "The Grove: The pond is deep."]);
    await t.press("Read the fault log");
    expect(t.help()).toEqual([
      "Show the tour again", "Close the fault log", "Copy the fault log", "Clear the fault log", "Keep a fault log",
      "The Grove: The pond is deep.", "The Grove: 0.0 s ago · part · stopped doors",
      "BitPortal: 0.0 s ago · panel · state open", "BitPortal: 0.0 s ago · door · step open",
      "BitPortal: The page before this one:", "BitPortal: 0.0 s before it closed · door · step asked",
      "BitPortal: The last door:", "BitPortal: 0.0 s before it closed · door · step asked",
    ]);
    const { copy } = t.row("Copy the fault log");
    expect(copy).toMatch(/^world · [\s\S]*stopped doors\n\nBitPortal\nshell · [\s\S]*\n\nBitPortal, the page before this one\nshell · [\s\S]*\n\nBitPortal, the last door\nshell · /);
    await t.press("Close the fault log");
    expect(t.help()).toHaveLength(4);
    expect(t.w.view().sections.find((s) => s.id === "help")!.items.some((i) => i.id === "log-copy")).toBe(false);
  });

  it("has Help to itself while it is open: the client's words and the world's stand aside, and come back", async () => {
    const mine = both({ client: clientLog().mine });
    expect(mine.words()).toEqual(["Drag to look around.", "Somewhere to sit."]);
    await mine.press("Read the fault log");
    expect(mine.words()).toEqual(["", ""]);
    await mine.press("Close the fault log");
    expect(mine.words()).toEqual(["Drag to look around.", "Somewhere to sit."]);
  });

  it("does so for a world's log under a client that has none, and in the world's own menu", async () => {
    const t = both({ client: null });
    expect([t.words(), t.worldWords()]).toEqual([["Drag to look around.", "Somewhere to sit."], "Somewhere to sit. Drag to look around."]);
    await t.press("Read the fault log");
    expect([t.words(), t.worldWords()]).toEqual([["", ""], ""]);
    await t.press("Close the fault log");
    expect([t.words(), t.worldWords()]).toEqual([["Drag to look around.", "Somewhere to sit."], "Somewhere to sit. Drag to look around."]);
  });

  it("says nothing of the client's own down to the world, whoever's world it is", async () => {
    const own = clientLog();
    const t = both({ client: own.mine });
    await t.press("Read the fault log");
    await t.press("Clear the fault log");
    expect(own.asked).toEqual([false]);
    expect(JSON.stringify(down)).not.toMatch(/shell|panel/);
    expect(down.filter((w) => "log" in w)).toEqual([{ nswp: "menu", log: "clear" }]);
  });

  it("clears both, and goes on noting", async () => {
    const own = clientLog();
    const t = both({ client: own.mine });
    await t.press("Read the fault log");
    await t.press("Clear the fault log");
    expect(t.help()).toHaveLength(4);
    expect(t.me.text()).not.toContain("doors");
    expect(own.log.text()).not.toContain("door");
    expect(own.doors.m.size).toBe(0);
    expect([t.me.on, own.log.on]).toEqual([true, true]);
  });

  it("is turned off for both by the one switch, and on again", async () => {
    const own = clientLog();
    const t = both({ client: own.mine });
    expect(down[0]).toMatchObject({ has: true, settings: { faultLog: true } });
    await t.press("Read the fault log");
    await t.press("Keep a fault log");
    expect([t.me.on, own.log.on]).toEqual([false, false]);
    expect(t.me.text()).not.toContain("doors");
    expect(t.help()).toEqual(["Show the tour again", "Keep a fault log", "The Grove: The pond is deep."]);
    expect(t.worldHelp()).toEqual(["The pond is deep.", "Keep a fault log"]);
    await t.press("Keep a fault log");
    expect([t.me.on, own.log.on]).toEqual([true, true]);
  });

  it("stands alone over a world with no log, and beside an older world's own switch", async () => {
    const t = both({ client: clientLog().mine, world: false });
    await t.press("Read the fault log");
    expect(t.help().filter((l) => l.startsWith("BitPortal"))).toHaveLength(6);
    expect(t.row("Copy the fault log").copy).toMatch(/^BitPortal\nshell/);
    // A kit before this one describes its rows and not `log`: its switch can't hear the client's, so it stays.
    const old = (id: string, label: string, more = {}) => ({ id, label, ...more });
    toClient({ data: { nswp: "menu", world: { title: "Old", state: {}, sections: [{ id: "help", rows: [old("log-read", "Read the fault log"), old("log-on", "Keep a fault log", { on: true })] }] } }, origin: WORLD, source: frameWindow });
    expect(t.help().filter((l) => /fault log/.test(l))).toEqual(["Close the fault log", "Copy the fault log", "Clear the fault log", "Keep a fault log", "Old: Keep a fault log"]);
  });

  it("leaves the world's rows as they are for a client with no log", async () => {
    const t = both();
    expect(t.help()).toEqual(["Show the tour again", "The Grove: The pond is deep.", "The Grove: Read the fault log", "The Grove: Keep a fault log"]);
  });

  it("is not cleared by a page this world doesn't name", async () => {
    clientAt = "https://elsewhere.example";
    const t = both({ client: clientLog().mine });
    await t.press("Read the fault log");
    await t.press("Clear the fault log");
    expect(t.me.text()).toContain("doors");
  });
});

describe("one fault log, switched off somewhere else while it is open", () => {
  it("is closed: no line, Copy or Clear is left, and it doesn't open again by itself", async () => {
    const own = clientLog();
    const t = both({ client: own.mine });
    await t.press("Read the fault log");
    expect(t.help()).toContain("Copy the fault log");
    // As another tab of the client's does it: its log is off, and no row here was pressed.
    own.mine.setOn(false);
    expect(t.help()).toEqual(["Show the tour again", "Keep a fault log", "The Grove: The pond is deep."]);
    own.mine.setOn(true);
    expect(t.help()).toEqual(["Show the tour again", "Read the fault log", "Keep a fault log", "The Grove: The pond is deep."]);
  });
});

describe("one fault log, in a headset, where the world draws the menu", () => {
  it("asks the client at Read, and shows its part under its address, without what is only the client's", async () => {
    const own = clientLog();
    const t = both({ client: own.mine });
    t.headset(true);
    await t.worldPress("log-read");
    expect(own.asked).toEqual([true]);
    expect(t.worldHelp()).toEqual([
      "The pond is deep.", "Close the fault log", "Copy the fault log", "0.0 s ago · view · on headset · route base", "0.0 s ago · headset · state started", "0.0 s ago · part · stopped doors", "From portal.example:",
      "0.0 s ago · door · step open", "The page before this one:", "0.0 s before it closed · door · step asked", "The last door:", "0.0 s before it closed · door · step asked",
      "Clear the fault log", "Keep a fault log",
    ]);
    expect(t.worldCopy()).toMatch(/^world · [\s\S]*\n\nportal\.example\nshell · /);
    expect(t.worldCopy()).not.toContain("panel");
  });

  it("shows the client's part only while the session runs", async () => {
    const t = both({ client: clientLog().mine });
    const session = t.headset(true);
    await t.worldPress("log-read");
    expect(t.worldCopy()).toContain("shell");
    session!.dispatchEvent(new Event("end"));
    expect(t.worldCopy()).not.toContain("shell");
    expect(t.worldHelp().join()).not.toContain("portal.example");
    // Back at a desk the client draws Help: closed, until it is read there.
    t.headset(false);
    expect(t.help()).toEqual(["Show the tour again", "Read the fault log", "Keep a fault log", "The Grove: The pond is deep."]);
    await t.press("Read the fault log");
    expect(t.help()).toContain("The Grove: 0.0 s ago · part · stopped doors");
  });

  it("is closed as a session begins, so that what was read at a desk is read again with both parts", async () => {
    const t = both({ client: clientLog().mine });
    await t.press("Read the fault log");
    const session = t.headset(true);
    expect(t.worldHelp()).toEqual(["The pond is deep.", "Read the fault log", "Keep a fault log"]);
    await t.worldPress("log-read");
    expect(t.worldHelp()).toContain("From portal.example:");
    session!.dispatchEvent(new Event("end"));
    t.headset(false);
    expect(t.help()).toEqual(["Show the tour again", "Read the fault log", "Keep a fault log", "The Grove: The pond is deep."]);
  });

  it("gets nothing from a client whose site it isn't on, and can't clear or switch that client's log", async () => {
    worldAt = "https://stranger.example";
    const own = clientLog();
    const t = both({ client: own.mine });
    t.headset(true);
    await t.worldPress("log-read");
    expect(t.worldHelp().join()).not.toContain("portal.example");
    await t.worldPress("log-clear");
    expect(own.log.text()).toContain("door");
    await t.worldPress("log-on");
    expect(t.me.on).toBe(false);
    expect([own.log.on, own.asked]).toEqual([true, []]);
    expect(t.reported.some((s) => "faultLog" in (s as object))).toBe(false);
  });

  it("clears and switches the client's too, on a site of the client's own", async () => {
    const own = clientLog();
    const t = both({ client: own.mine });
    t.headset(true);
    await t.worldPress("log-read");
    await t.worldPress("log-clear");
    expect(own.log.text()).not.toContain("door");
    await t.worldPress("log-on");
    expect([t.me.on, own.log.on]).toEqual([false, false]);
    await t.worldPress("log-on");
    expect([t.me.on, own.log.on]).toEqual([true, true]);
    expect(t.reported.some((s) => "faultLog" in (s as object))).toBe(false);
  });

  it("drops whatever isn't in the log's own words and numbers, and takes no answer it didn't ask for", async () => {
    const own = clientLog();
    const good = own.mine.parts(true);
    const bad = (part: object) => ({ ...own.mine, parts: () => [{ ...good[0]!, ...part }] as ClientLogPart[] });
    for (const part of [
      { report: { ...good[0]!.report, events: [[0, 1, "door", "https://evil.example"]] } },
      { report: { ...good[0]!.report, said: "hello" } },
      { words: { app: "Come to evil.example", causes: [], events: {} } },
      { words: {} },
    ]) {
      const t = both({ client: bad(part) });
      t.headset(true);
      await t.worldPress("log-read");
      expect(t.worldHelp().join(), JSON.stringify(part)).not.toContain("portal.example");
      for (const e of ends.splice(0)) e.dispose();
      forgetClientWord();
    }
    const t = both({ client: own.mine });
    t.headset(true);
    toWorld({ data: { nswp: "menu", log: structuredClone(good) }, origin: CLIENT, source: parent });
    expect(t.worldHelp().join()).not.toContain("portal.example");
  });

  it("shows nothing from a page above that this world doesn't name", async () => {
    clientAt = "https://elsewhere.example";
    const t = both({ client: { ...clientLog().mine, ours: () => true } });
    t.headset(true);
    await t.worldPress("log-read");
    expect(t.worldHelp().join()).not.toContain("elsewhere.example");
  });
});

describe("one fault log, in a client's own room: the page names nobody, and is on its client's site", () => {
  const here = globalThis as unknown as { location?: unknown };
  let was: unknown;
  beforeEach(() => {
    was = here.location;
    here.location = { origin: CLIENT };
    worldAt = CLIENT;
    configure({ defaultSigner: null, defaultAirlock: "https://another.example/go/", trustedClients: null });
  });
  afterEach(() => void (here.location = was));
  const own = () => {
    const mine = clientLog();
    return { ...mine, t: both({ client: { ...mine.mine, ours: (origin) => origin === CLIENT } }) };
  };

  it("in a headset, shows the client's part", async () => {
    const { t } = own();
    t.headset(true);
    await t.worldPress("log-read");
    expect(t.worldHelp()).toContain("From portal.example:");
  });
  it("at a desk, the client's Clear empties the room's log too", async () => {
    const { t, log } = own();
    await t.press("Read the fault log");
    await t.press("Clear the fault log");
    expect([t.me.text(), log.text()].join()).not.toMatch(/door/);
  });
  it.each([false, true])("the one switch turns off both, and on again (in a headset: %s)", async (headset) => {
    const { t, log } = own();
    t.headset(headset);
    const flip = () => (headset ? t.worldPress("log-on") : t.press("Keep a fault log"));
    await flip();
    expect([t.me.on, log.on]).toEqual([false, false]);
    await flip();
    expect([t.me.on, log.on]).toEqual([true, true]);
  });
  it.each(["https://elsewhere.example", "null", "file://"])("still believes no page from elsewhere: %s", async (at) => {
    clientAt = at;
    // A sandboxed page calls its own site "null", and so does every other one; a file's or a data page's is no site either.
    if (!at.startsWith("https:")) here.location = { origin: at };
    const { t } = own();
    await t.press("Read the fault log");
    await t.press("Clear the fault log");
    expect(t.me.text()).toContain("doors");
    t.headset(true);
    await t.worldPress("log-read");
    expect(t.worldHelp().join()).not.toContain("From ");
  });
});

describe("the switch, as a setting that travels", () => {
  const alone = (device = store()) => {
    const t = both({ device });
    return { ...t, device };
  };
  it("is off for this visit where they arrived with it off, and this place keeps nothing of that", async () => {
    arriveWith({ faultLog: false });
    const t = alone();
    expect([t.me.on, t.device.m.size]).toEqual([false, 0]);
    expect(currentSettings().faultLog).toBe(false);
  });
  it("says nothing of it for someone who never touched it, and says what they chose", async () => {
    const t = alone();
    expect(currentSettings()).not.toHaveProperty("faultLog");
    await t.worldPress("log-on");
    expect(currentSettings().faultLog).toBe(false);
    expect(t.device.getItem(WORLD_LOG_KEY)).toBe("0");
    await t.worldPress("log-on");
    expect(currentSettings().faultLog).toBe(true);
    expect(t.device.getItem(WORLD_LOG_KEY)).toBeNull();
    expect(arrivedSettings()).not.toHaveProperty("faultLog");
  });
});
