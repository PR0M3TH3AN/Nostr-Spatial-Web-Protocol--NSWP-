import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LEAVE_MS, MENU_LIMITS, MENU_MAKING_MS, MENU_SAVE_MS } from "@nswp/core";
import { describeWorld } from "../src/menu-above.js";
import { resetSettings } from "../src/settings.js";
import { createControls } from "../src/ui/model.js";
import { KEPT_ABOVE, mergeView, portBelow, WORLDS, type MenuBelowOptions, type SavedAbout } from "../src/ui/port-below.js";
import { SOUND_OFF_WORDS, SOUND_OWN_WORDS, soundNote } from "../src/sound-note.js";
import { visitorsOwnRow } from "../src/visitor-switches.js";

/**
 * The client's end of the menu's port (protocol/02-doors.md, "The client has the menu"): the client's own controls
 * with a framed world's tabs laid in, and the words between the two pages. The frame and its page are stand-ins.
 */
const WORLD = "https://gallery.example";
const CLIENT = "https://client.example";
const kept = new Map<string, string>();
beforeEach(() => {
  vi.useFakeTimers();
  kept.clear();
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
  resetSettings();
});
afterEach(() => {
  vi.useRealTimers();
  delete (globalThis as { localStorage?: unknown }).localStorage;
  resetSettings();
});

/** A world's description, as its own end of the port would say it. */
const described = () => {
  const w = createControls({ title: "The Gallery" });
  w.add({ id: "home", section: "travel", label: "Go home", hotbar: true, act: () => {} });
  w.add({ id: "door-grove", section: "travel", label: "To the Grove", act: () => {} });
  w.add({ id: "room-join", section: "room", label: "Join the room", short: "Join", icon: "room", hotbar: true, act: () => {} });
  w.add({ id: "room-link", section: "room", label: "Copy the room's link", kind: "copy", copy: "https://gallery.example/#room", act: () => {} });
  w.add({ id: "guests-key", section: "guests", label: "Add someone by key", kind: "field", act: () => {} });
  w.addSection({ id: "shop", label: "Shop", icon: "save" });
  w.add({ id: "shop-print", section: "shop", label: "A print", act: () => {} });
  w.add({ id: "bag-steal", section: "bag", label: "Your bag, says the world", act: () => {} });
  return describeWorld(w.view());
};

const make = (o: { origin?: string; home?: (left: boolean) => void; more?: Partial<MenuBelowOptions> } = {}) => {
  const controls = createControls({ title: "The client" });
  const pressed: string[] = [];
  controls.add({ id: "home", section: "travel", label: "Home", icon: "home", hotbar: true, act: () => void pressed.push("home") });
  controls.add({ id: "bag-item", section: "bag", label: "A lantern", act: () => void pressed.push("bag-item") });
  const sent: { word: Record<string, unknown>; to: string }[] = [];
  const win = { postMessage: (word: Record<string, unknown>, to: string) => void sent.push({ word, to }) };
  const frameFns = new Map<string, () => void>();
  let focused = 0;
  const frame = { contentWindow: win, addEventListener: (t: string, fn: () => void) => void frameFns.set(t, fn), removeEventListener: (t: string) => void frameFns.delete(t), focus: () => void focused++ } as unknown as HTMLIFrameElement;
  let onMessage: (e: MessageEvent) => void = () => {};
  const below = portBelow(frame, {
    controls,
    also: ["following", "messages"],
    origin: CLIENT,
    hear: { addEventListener: (_t, fn) => void (onMessage = fn), removeEventListener: () => {} },
    ...(o.home ? { home: o.home } : {}),
    ...(o.more ?? {}),
  });
  const from = (data: unknown, origin = o.origin ?? WORLD, source: unknown = win) => onMessage({ data, origin, source } as MessageEvent);
  const here = (menu: number | undefined = 1, origin?: string) => from({ nswp: "here", at: "/", ...(menu ? { menu } : {}) }, origin);
  return { controls, below, sent, from, here, pressed, load: () => frameFns.get("load")?.(), focused: () => focused, words: () => sent.map((s) => s.word) };
};

describe("a mouse held by the world's page", () => {
  it("is in the client's view while the world says so, and gone with the world's page", () => {
    const c = make();
    // The first page says here as it starts, and its own load comes after.
    c.here();
    c.load();
    const world = (extra: Record<string, unknown>) => ({ nswp: "menu", world: { title: "The Arcade", level: "full", keys: true, state: {}, sections: [], ...extra } });
    c.from(world({}));
    expect(!!c.below.port.view().mouse).toBe(false);
    c.from(world({ mouse: true }));
    expect(c.below.port.view().mouse).toBe(true);
    c.from(world({}));
    expect(!!c.below.port.view().mouse).toBe(false);
    c.from(world({ mouse: true }));
    c.load();
    expect(!!c.below.port.view().mouse).toBe(false);
  });
});

describe("a round being played, above a world", () => {
  it("draws a quiet world as a full one, and has the bar step aside only while it says a round is being played", () => {
    const c = make();
    c.here();
    const world = (extra: Record<string, unknown>) => ({ nswp: "menu", world: { title: "The Arcade", level: "quiet", corner: "top-right", keys: false, state: {}, sections: [], ...extra } });
    c.from(world({}));
    expect(c.below.port.view()).toMatchObject({ presence: "full", level: "quiet", playing: false });
    c.from(world({ playing: true }));
    expect(c.below.port.view()).toMatchObject({ presence: "quiet", playing: true, corner: "top-right" });
    expect(c.below.port.presence).toBe("quiet");
    c.from(world({}));
    expect(c.below.port.view().presence).toBe("full");
  });
});

describe("a page that goes to another address of its own without loading", () => {
  const again = (c: ReturnType<typeof make>, origin?: string, menu: number | null = 1) => c.from({ nswp: "here", at: "/other", again: true, ...(menu ? { menu } : {}) }, origin);
  const bar = (c: ReturnType<typeof make>) => c.below.port.view().hotbar.map((i) => [i.key, i.id]);
  const ROOM = `${WORLDS}room-join`;
  const up = () => {
    const c = make();
    c.load();
    c.here();
    c.from({ nswp: "menu", world: described() });
    expect(bar(c).map(([, id]) => id)).toContain(ROOM);
    return c;
  };

  it("keeps its tabs and keys where they are, at every change told, and is answered as before", () => {
    const c = up();
    const [keys, tabs] = [bar(c), c.below.port.view().sections.map((s) => s.id)];
    const seen: unknown[] = [];
    c.below.port.subscribe(() => void seen.push(bar(c)));
    c.sent.length = 0;
    again(c);
    expect(seen.length).toBeGreaterThan(0);
    for (const s of seen) expect(s).toEqual(keys);
    expect(c.below.port.view().sections.map((s) => s.id)).toEqual(tabs);
    expect(c.words()[0]).toMatchObject({ has: true, v: 1 });
    // A press meanwhile reaches the page.
    c.below.port.run(ROOM);
    expect(c.words().at(-1)).toMatchObject({ press: "room-join" });
    // What it describes next takes the place of it.
    c.from({ nswp: "menu", world: { ...described(), title: "The other place" } });
    expect(c.below.world?.title).toBe("The other place");
  });

  it("is dropped at the next load, as any page's", () => {
    const c = up();
    again(c);
    c.from({ nswp: "menu", world: { ...described(), title: "The other place" } });
    expect(bar(c).map(([, id]) => id)).toContain(ROOM);
    c.load();
    expect(bar(c).map(([, id]) => id)).not.toContain(ROOM);
  });

  it("counts only from the page the menu is drawn for, with no load since, speaking the menu's words", () => {
    for (const other of [
      (c: ReturnType<typeof make>) => again(c, "https://elsewhere.example"),
      (c: ReturnType<typeof make>) => again(c, undefined, null),
      (c: ReturnType<typeof make>) => c.here(),
      (c: ReturnType<typeof make>) => (c.load(), again(c)),
    ]) {
      const c = up();
      other(c);
      expect(bar(c).map(([, id]) => id)).not.toContain(ROOM);
    }
  });
});

describe("the client's own record of the room, in its first word", () => {
  it("is said once to each page that speaks the menu, asked with that page's origin and path, and only as both words", () => {
    const asked: { origin: string; path: string }[] = [];
    let record: { joined: true; mic: true } | null = { joined: true, mic: true };
    const c = make({ more: { room: (place) => (asked.push(place), record) } });
    c.here();
    expect(c.sent[0]).toEqual({ word: { nswp: "menu", has: true, v: 1, settings: {}, room: { joined: true, mic: true } }, to: WORLD });
    expect(asked).toEqual([{ origin: WORLD, path: "/" }]);
    // Said in the first word only: nothing after it carries the room.
    expect(c.words().slice(1).some((w) => "room" in w)).toBe(false);
    // The next page in the frame is asked again; the client's record, taken once, says nothing now.
    record = null;
    c.load();
    c.here();
    expect(c.words().filter((w) => w.has === true).map((w) => "room" in w)).toEqual([true, false]);
    // A page that doesn't speak the menu is never asked.
    c.load();
    c.here(0);
    expect(asked).toHaveLength(2);
  });

  it("says nothing of the room where the client's record throws or is anything but both words", () => {
    const odd = make({ more: { room: () => ({ joined: true, mic: false }) as never } });
    odd.here();
    expect(odd.sent[0]!.word).toEqual({ nswp: "menu", has: true, v: 1, settings: {} });
    const thrown = make({ more: { room: () => { throw new Error("no storage"); } } });
    thrown.here();
    expect(thrown.sent[0]!.word).toEqual({ nswp: "menu", has: true, v: 1, settings: {} });
  });
});

describe("how the visitor is seen, in the client's first word", () => {
  it("says a look and its note, plain as null, or nothing, as the client's own option answers for each page", () => {
    const look = '{"s":"guest-first-look","light":"#47f561"}';
    let answer: { look: string | null; avatar?: string | null } | undefined = { look, avatar: "naddr1x" };
    const c = make({ more: { look: () => answer } });
    c.here();
    expect(c.sent[0]!.word).toMatchObject({ has: true, look, avatar: "naddr1x" });
    answer = { look: null };
    c.load();
    c.here();
    expect(c.words().filter((w) => w.has === true)[1]).toMatchObject({ look: null, avatar: null });
    answer = undefined;
    c.load();
    c.here();
    const third = c.words().filter((w) => w.has === true)[2]!;
    expect(["look" in third, "avatar" in third]).toEqual([false, false]);
    // Only in a page's first word.
    expect(c.words().filter((w) => w.has !== true).some((w) => "look" in w)).toBe(false);
  });
});

describe("a world asking for the microphone", () => {
  // Lets the answer, said after a promise, be seen.
  const settle = async () => {
    for (let i = 0; i < 4; i++) await Promise.resolve();
  };
  /** A world with its microphone row, called something else by the world, and another row to press. */
  const withMic = (on = false) => {
    const w = createControls({ title: "A stranger's world" });
    w.add({ id: "room-mic", section: "room", label: "Open the door", short: "Door", icon: "door", tone: "danger", hotbar: true, on: () => on, act: () => {} });
    w.add({ id: "room-join", section: "room", label: "Join the room", short: "Join", icon: "room", hotbar: true, act: () => {} });
    return describeWorld(w.view());
  };
  const world = (more: Partial<MenuBelowOptions>, on = false) => {
    let t = 1000;
    const c = make({ more: { now: () => t, ...more } });
    c.here();
    c.from({ nswp: "menu", world: withMic(on) });
    return { c, later: (ms: number) => void (t += ms) };
  };
  const answers = (c: ReturnType<typeof make>) => c.words().filter((w) => "mic" in w).map((w) => w.mic);
  const ask = async (c: ReturnType<typeof make>) => {
    c.from({ nswp: "menu", mic: "wanted" });
    await settle();
  };

  it("draws the world's microphone row in the client's own words and icon, whatever the world calls it", () => {
    const { c } = world({});
    const row = c.below.port.view().sections.find((s) => s.id === "room")!.items.find((i) => i.id === `${WORLDS}room-mic`)!;
    expect([row.label, row.short, row.icon, row.tone, row.kind]).toEqual(["Turn microphone on", "Mic", "micOff", "normal", "button"]);
  });

  it("draws it off where the frame wasn't lent the microphone, whatever the world says, and as the world says where it was", async () => {
    const micRow = (c: ReturnType<typeof make>) => c.below.port.view().sections.find((s) => s.id === "room")!.items.find((i) => i.id === `${WORLDS}room-mic`)!;
    let lends = 0;
    let lent = false;
    // A world never lent it saying it is on: drawn "Turn microphone on", and a press on it is a press meaning on.
    const { c } = world({ mic: { lent: () => lent, lend: () => void ((lends += 1), (lent = true)) }, activation: () => true }, true);
    expect([micRow(c).label, micRow(c).icon, micRow(c).on]).toEqual(["Turn microphone on", "micOff", false]);
    c.below.port.run(`${WORLDS}room-mic`);
    await ask(c);
    expect([answers(c), lends]).toEqual([["again"], 1]);
    // Lent now: the world's word that it is on is taken.
    expect([micRow(c).label, micRow(c).icon, micRow(c).on]).toEqual(["Turn microphone off", "mic", true]);
    // A client with no way to lend never lends on a press, and takes the world's word for its row.
    const plain = world({}, true);
    expect(micRow(plain.c).label).toBe("Turn microphone off");
  });

  it("answers yours where the frame has it already, with no press, and lends nothing", async () => {
    let lends = 0;
    const { c } = world({ mic: { lent: () => true, lend: () => void lends++ }, activation: () => false });
    await ask(c);
    expect([answers(c), lends]).toEqual([["yours"], 0]);
  });

  it("lends it only for the visitor's own press on the microphone row here, once, and only for a moment", async () => {
    let lends = 0;
    const { c, later } = world({ mic: { lent: () => false, lend: async () => void lends++ }, activation: () => true });
    c.below.port.run(`${WORLDS}room-mic`);
    await ask(c);
    expect([answers(c), lends]).toEqual([["again"], 1]);
    // One press lends once.
    await ask(c);
    expect(answers(c)).toEqual(["again", "no"]);
    // Too long after the press: not that press any more.
    c.below.port.run(`${WORLDS}room-mic`);
    later(3001);
    await ask(c);
    expect([answers(c), lends]).toEqual([["again", "no", "no"], 1]);
  });

  it("lends nothing after a press on anything else, though the page is active from it", async () => {
    let lends = 0;
    const { c } = world({ mic: { lent: () => false, lend: () => void lends++ }, activation: () => true });
    c.below.port.run(`${WORLDS}room-join`);
    await ask(c);
    // A press in the frame itself (a step, a door, the world's own console) is never seen here at all.
    await ask(c);
    expect([answers(c), lends]).toEqual([["no", "no"], 0]);
  });

  it("lends nothing without the page's activation, without a way to lend, or where lending failed", async () => {
    const quiet = world({ mic: { lent: () => false, lend: () => {} }, activation: () => false });
    quiet.c.below.port.run(`${WORLDS}room-mic`);
    await ask(quiet.c);
    expect(answers(quiet.c)).toEqual(["no"]);
    const none = world({ activation: () => true });
    none.c.below.port.run(`${WORLDS}room-mic`);
    await ask(none.c);
    expect(answers(none.c)).toEqual(["no"]);
    const fails = world({ mic: { lent: () => false, lend: () => { throw new Error("no frame"); } }, activation: () => true });
    fails.c.below.port.run(`${WORLDS}room-mic`);
    await ask(fails.c);
    expect(answers(fails.c)).toEqual(["no"]);
  });

  it("answers no page but the one that asked, and nothing to a page that hasn't said here", async () => {
    const c = make({ more: { mic: { lent: () => false, lend: () => {} }, activation: () => true } });
    c.from({ nswp: "menu", mic: "wanted" });
    await settle();
    expect(c.words().some((w) => "mic" in w)).toBe(false);
    c.here();
    c.from({ nswp: "menu", mic: "wanted" }, "https://elsewhere.example");
    await settle();
    expect(c.words().some((w) => "mic" in w)).toBe(false);
  });
});

describe("meeting the page in the frame", () => {
  it("answers a world that speaks the words at once, with the visitor's settings, to that world's origin only", () => {
    const c = make();
    c.here();
    expect(c.sent).toEqual([{ word: { nswp: "menu", has: true, v: 1, settings: {} }, to: WORLD }]);
    expect([c.below.speaks, c.below.origin]).toEqual([true, WORLD]);
  });

  it("says nothing to a page that doesn't speak them, and draws nothing of it", () => {
    const c = make();
    c.here(0);
    expect(c.sent).toEqual([]);
    expect(c.below.speaks).toBe(false);
    c.from({ nswp: "menu", world: described() });
    expect(c.below.world).toBeNull();
  });

  it("draws nothing again for a world that says again what it said before", () => {
    // A menu drawn again is every row made anew. A world that speaks ten times a second and changes nothing must not
    // have the whole menu replaced ten times a second (found by BitPortal, 2026-11-24).
    const c = make();
    c.here();
    let changes = 0;
    let drawings = 0;
    c.below.onChange(() => changes++);
    c.below.port.subscribe(() => drawings++);
    c.from({ nswp: "menu", world: described() });
    expect([changes, drawings]).toEqual([1, 1]);
    for (let i = 0; i < 10; i++) c.from({ nswp: "menu", world: described() });
    expect([changes, drawings]).toEqual([1, 1]);
    // One word of it changed: that is a change, once.
    const later = described() as { sections: { rows: { label: string }[] }[] };
    later.sections[0]!.rows[0]!.label = "Go home, the long way";
    c.from({ nswp: "menu", world: later });
    c.from({ nswp: "menu", world: later });
    expect([changes, drawings]).toEqual([2, 2]);
    // And back to what it was is a change too.
    c.from({ nswp: "menu", world: described() });
    expect([changes, drawings]).toEqual([3, 3]);
    // A new page in the frame that says the very same thing is a new world, and is drawn.
    const before = changes;
    c.here();
    c.from({ nswp: "menu", world: described() });
    expect(c.below.world).not.toBeNull();
    expect(changes).toBeGreaterThan(before + 1);
  });

  it("takes words only from the frame's own page, and only from the origin that said here", () => {
    const c = make();
    c.here();
    c.from({ nswp: "menu", world: described() }, WORLD, {});
    c.from({ nswp: "menu", world: described() }, "https://elsewhere.example");
    expect(c.below.world).toBeNull();
    c.from({ nswp: "menu", world: described() });
    expect(c.below.world?.title).toBe("The Gallery");
  });

  it("drops a world's description at the load of the next page, and at the next here", () => {
    const c = make();
    // The first page: it says here as its script starts, and then the frame's load is told. Nothing is dropped.
    c.here();
    c.load();
    c.from({ nswp: "menu", world: described() });
    expect([c.below.world?.title, c.below.speaks, c.below.origin]).toEqual(["The Gallery", true, WORLD]);
    // Another page loads and says nothing: the Gallery's name and tabs are gone.
    c.load();
    expect([c.below.world, c.below.speaks, c.below.origin]).toEqual([null, false, ""]);
    expect(c.below.port.view().title).toBe("The client");
    // It says here late, after its load: that is this page's, and the load after it drops it again.
    c.here();
    c.from({ nswp: "menu", world: described() });
    expect(c.below.world?.title).toBe("The Gallery");
    c.load();
    expect([c.below.world, c.below.speaks]).toEqual([null, false]);
    // A page that says here before its load, over one that had a description: the old one is gone at the here.
    c.here();
    c.from({ nswp: "menu", world: described() });
    c.here(0, "https://plain.example");
    expect([c.below.world, c.below.speaks, c.below.origin]).toEqual([null, false, "https://plain.example"]);
    c.load();
    expect(c.below.origin).toBe("https://plain.example");
  });
});

describe("what the menu draws over a world", () => {
  const drawn = () => {
    const c = make();
    c.here();
    c.from({ nswp: "menu", world: described() });
    return { c, view: c.below.port.view() };
  };

  it("is headed by the world's name, and the address the browser gave for it", () => {
    const { view } = drawn();
    expect([view.title, view.address]).toEqual(["The Gallery", "gallery.example"]);
  });

  it("has the client's own tabs and the world's, in the menu's own order, the world's own tab last and under its name", () => {
    const { view } = drawn();
    expect(view.sections.map((s) => [s.id, s.label])).toEqual([["travel", "Travel"], ["room", "Room"], ["guests", "Who comes in"], ["bag", "Bag"], ["look", "Display"], ["shop", "Shop · The Gallery"]]);
  });

  it("keeps the client's rows first in a tab both fill, and every id of the world's apart from the client's own", () => {
    const { view } = drawn();
    expect(view.sections[0]!.items.map((i) => i.id)).toEqual(["home", `${WORLDS}door-grove`]);
    // The world described a row in the visitor's Bag: it isn't there. The Bag is the client's alone.
    expect(view.sections.find((s) => s.id === "bag")!.items.map((i) => i.id)).toEqual(["bag-item"]);
  });

  it("puts the client's keys first on the bar, then the world's, numbered as they stand", () => {
    const { view } = drawn();
    expect(view.hotbar.map((i) => [i.id, i.key])).toEqual([["home", "1"], [`${WORLDS}room-join`, "2"]]);
    expect(view.sections.find((s) => s.id === "room")!.items[0]).toMatchObject({ key: "2", short: "Join", icon: "room" });
  });

  it("carries the two kinds of row the menu does itself", () => {
    const { view } = drawn();
    const rows = view.sections.flatMap((s) => s.items);
    expect(rows.find((r) => r.id === `${WORLDS}room-link`)).toMatchObject({ kind: "copy", copy: "https://gallery.example/#room" });
    expect(rows.find((r) => r.id === `${WORLDS}guests-key`)).toMatchObject({ kind: "field" });
  });

  it("is the client's own view where there is no world to lay in", () => {
    const c = make();
    expect(mergeView(c.controls.view(), null, { address: "", pins: [] })).toEqual(c.controls.view());
  });

  it("lets a world say how much room the console takes, and that it has taken the keys", () => {
    const c = make();
    c.here();
    c.from({ nswp: "menu", world: { ...described(), level: "quiet", corner: "top-right", keys: false } });
    const view = c.below.port.view();
    // A quiet world is drawn as every world is (spec §21.3), with the keys its own.
    expect([view.presence, view.level, view.corner, view.keys, c.below.port.presence]).toEqual(["full", "quiet", "top-right", { menu: null, hotbar: false, chat: null }, "full"]);
  });
});

describe("a tab both fill", () => {
  /** The client's own Sound and Help, and a world that adds what is its own to each. */
  const drawn = () => {
    const c = make();
    c.controls.add({ id: "sound-all", section: "sound", label: "All sound: on", act: () => {} });
    c.controls.add({ id: "sound-music", section: "sound", label: "Music", act: () => {} });
    c.controls.addSection({ id: "help", label: "Help", note: "Drag to look around. These controls are your own client's." });
    c.here();
    c.from({
      nswp: "menu",
      world: {
        title: "The Gallery",
        sections: [
          { id: "sound", rows: [{ id: "sound-piece", label: "Playing here: Nocturne. Next of 2" }, { id: "sound-name", label: "Name this piece", kind: "field" }] },
          { id: "help", note: "Six sculptures, each a few lines of code turned into a shape.", rows: [{ id: "fresh", label: "This world has been updated" }] },
          { id: "camera", note: "Pictures are saved to this device.", rows: [{ id: "shot", label: "Take a picture" }] },
          { id: "shop", label: "Shop", note: "Open till late.", rows: [{ id: "shop-print", label: "A print" }] },
        ],
      },
    });
    const view = c.below.port.view();
    const tab = (id: string) => view.sections.find((s) => s.id === id)!;
    return { c, tab };
  };

  it("has the client's own rows first, and the world's below them under the world's name", () => {
    const { tab } = drawn();
    expect(tab("sound").items.map((i) => [i.id, i.from])).toEqual([["sound-all", undefined], ["sound-music", undefined], ["world:sound-piece", "The Gallery"]]);
    expect(tab("help").items.map((i) => [i.id, i.from])).toEqual([["world:fresh", "The Gallery"]]);
  });

  it("keeps the client's own words as the tab's, and the world's as the world's, after them", () => {
    const { tab } = drawn();
    expect(tab("help").note).toBe("Drag to look around. These controls are your own client's.");
    expect(tab("help").said).toEqual({ from: "The Gallery", note: "Six sculptures, each a few lines of code turned into a shape." });
  });

  it("never lets a world's words stand as the menu's own, even in a tab the client says nothing in", () => {
    const { tab } = drawn();
    expect([tab("camera").note, tab("camera").said]).toEqual(["", { from: "The Gallery", note: "Pictures are saved to this device." }]);
    expect(tab("camera").items.map((i) => i.from)).toEqual(["The Gallery"]);
  });

  it("takes nothing typed for a world from Sound or Help", () => {
    const { tab } = drawn();
    expect(tab("sound").items.some((i) => i.kind === "field")).toBe(false);
  });

  it("leaves a tab of the world's own as it is: the world's name is on the tab", () => {
    const { tab } = drawn();
    expect([tab("shop").label, tab("shop").note, tab("shop").said, tab("shop").items.map((i) => i.from)]).toEqual(["Shop · The Gallery", "Open till late.", undefined, [undefined]]);
  });
});

describe("Sound, where the client's own page and the world both fill it", () => {
  /** The client's own Sound tab, as its kit makes it (it plays no place's music), and a world's, as a world says it. */
  const drawn = (worldNote: string, worldRows: { id: string; label: string }[] = [], off = false) => {
    const c = make();
    c.controls.addSection({ id: "sound", label: "Sound", icon: "sound", note: () => soundNote("none", off) });
    c.controls.add({ id: "sound-all", section: "sound", label: "All sound: on", act: () => {} });
    c.controls.add({ id: "sound-delay", section: "sound", label: "Sound reaches you after: 180 ms", act: () => {} });
    c.here();
    c.from({ nswp: "menu", world: { title: "The Cathedral", sections: [{ id: "sound", note: worldNote, rows: [{ id: "sound-piece", label: "Playing here: The organ" }, ...worldRows] }] } });
    return c.below.port.view().sections.find((s) => s.id === "sound")!;
  };

  it("has one true note on the place's music: the world's, never the client's own page's \"no music of its own\"", () => {
    const tab = drawn(soundNote("world", false));
    expect(tab.note).toBe(SOUND_OWN_WORDS);
    expect(tab.said).toEqual({ from: "The Cathedral", note: "This place plays its own music." });
    expect(`${tab.note} ${tab.said!.note}`).not.toContain("no music of its own");
  });

  it("says that all sound is off once, as the client's, as it says where the visitor's own music is kept", () => {
    const tab = drawn(soundNote("kit", true), [], true);
    expect(tab.note).toBe(`${SOUND_OFF_WORDS} ${SOUND_OWN_WORDS}`);
    expect(tab.said).toEqual({ from: "The Cathedral", note: "This place plays the music every world starts with." });
  });

  it("keeps a world's own words that are not the kit's, under its name", () => {
    const tab = drawn(`${soundNote("world", false)} The organ is played live on Sundays.`);
    expect(tab.said).toEqual({ from: "The Cathedral", note: "This place plays its own music. The organ is played live on Sundays." });
  });

  it("draws \"Sound reaches you after\" once, the client's, where a world of an earlier kit still describes it", () => {
    const tab = drawn(soundNote("world", false), [{ id: "sound-delay", label: "Sound reaches you after: 182 ms" }]);
    expect(tab.items.map((i) => i.id)).toEqual(["sound-all", "sound-delay", "world:sound-piece"]);
    expect(KEPT_ABOVE).toContain("sound-delay");
  });

  it("is never described by a world of this kit: its figure is the visitor's, drawn by the client", () => {
    expect(visitorsOwnRow("sound-delay")).toBe(true);
  });
});

describe("a world's rows, marked as the world's wherever the client draws them", () => {
  /** A world whose rows say what a client's own might: "Sign in", "Pay", "Wallet", in a tab both fill. */
  const lookalike = () => {
    const w = createControls({ title: "A stranger's world" });
    w.add({ id: "fake-sign", section: "travel", label: "Sign in", short: "Sign in", icon: "you", hotbar: true, act: () => {} });
    w.add({ id: "fake-pay", section: "travel", label: "Pay", short: "Pay", hotbar: true, act: () => {} });
    w.add({ id: "fake-wallet", section: "room", label: "Wallet", short: "Wallet", act: () => {} });
    w.addSection({ id: "shop", label: "Shop", icon: "save" });
    w.add({ id: "shop-pay", section: "shop", label: "Pay", act: () => {} });
    return describeWorld(w.view());
  };
  const drawn = () => {
    const c = make();
    c.controls.add({ id: "own-travel", section: "travel", label: "Saved doors", hotbar: true, act: () => {} });
    c.here();
    c.from({ nswp: "menu", world: lookalike() });
    return c.below.port.view();
  };

  it("marks every row of the world's with its name, in a tab both fill, in a tab of its own, and on the bar", () => {
    const view = drawn();
    const worldRows = view.sections.flatMap((s) => s.items).filter((i) => i.id.startsWith(WORLDS));
    expect(worldRows.map((i) => [i.id, i.world])).toEqual([
      [`${WORLDS}fake-sign`, "A stranger's world"],
      [`${WORLDS}fake-pay`, "A stranger's world"],
      [`${WORLDS}fake-wallet`, "A stranger's world"],
      [`${WORLDS}shop-pay`, "A stranger's world"],
    ]);
    expect(view.hotbar.filter((i) => i.id.startsWith(WORLDS)).every((i) => i.world === "A stranger's world")).toBe(true);
    // The client's own are never marked.
    expect(view.sections.flatMap((s) => s.items).filter((i) => !i.id.startsWith(WORLDS)).some((i) => i.world !== undefined)).toBe(false);
  });

  it("never stands a row or key of the world's among or before the client's own", () => {
    const view = drawn();
    const travel = view.sections.find((s) => s.id === "travel")!.items.map((i) => i.id);
    const firstWorld = travel.findIndex((id) => id.startsWith(WORLDS));
    expect(travel.slice(firstWorld).every((id) => id.startsWith(WORLDS))).toBe(true);
    const bar = view.hotbar.filter((i) => !i.kept).map((i) => i.id);
    const firstOnBar = bar.findIndex((id) => id.startsWith(WORLDS));
    expect(firstOnBar).toBeGreaterThan(0);
    expect(bar.slice(firstOnBar).every((id) => id.startsWith(WORLDS))).toBe(true);
  });

  it("marks a card of the world's in a tab the client draws", () => {
    const w = createControls({ title: "A stranger's world" });
    w.addSection({ id: "people", label: "People", icon: "people", card: () => ({ title: "Your account", tag: "Sign in", proven: false, sub: "", copy: "", text: "", picture: "", color: "", now: [] }) } as never);
    w.add({ id: "people-row", section: "people", label: "Someone", act: () => {} });
    const c = make();
    c.here();
    c.from({ nswp: "menu", world: describeWorld(w.view()) });
    const card = c.below.port.view().sections.find((s) => s.id === "people")?.card;
    expect([card?.title, card?.world]).toEqual(["Your account", "A stranger's world"]);
  });
});

describe("what is in the visitor's hand, above a world", () => {
  const BLASTER = `37303:${"ab".repeat(32)}:dart-blaster`;
  /**
   * The Gallery, with the dart blaster in hand at a desk: Fire and Reload lead its own bar, in the visitor's Bag. `as`
   * changes what the two say of themselves; `held` is what the world says is in the hand.
   */
  const holding = (more = 0, as: { use?: Record<string, unknown>; second?: Record<string, unknown>; held?: string } = {}) => {
    const w = createControls({ title: "The Gallery" });
    w.add({ id: "room-join", section: "room", label: "Join the room", short: "Join", hotbar: true, act: () => {} });
    w.add({ id: "jump", section: "moving", label: "Jump", hotbar: true, act: () => {} });
    for (let i = 0; i < more; i++) w.add({ id: `world-${i}`, section: "room", label: `World ${i}`, hotbar: true, act: () => {} });
    w.add({ id: "item-use", section: "bag", label: "Fire", hotbar: true, lead: true, act: () => {}, ...as.use });
    w.add({ id: "item-second", section: "bag", label: "Reload", hotbar: true, lead: true, act: () => {}, ...as.second });
    return describeWorld(w.view(), { holding: as.held ?? BLASTER });
  };
  const drawn = (o: { more?: number; own?: number; kept?: number; as?: Parameters<typeof holding>[1]; ownKey?: Record<string, unknown> } = {}) => {
    const c = make();
    if (o.ownKey) c.controls.add({ id: "own-key", section: "travel", label: "A key", hotbar: true, act: () => {}, ...o.ownKey });
    for (let i = 0; i < (o.own ?? 0); i++) c.controls.add({ id: `own-${i}`, section: "travel", label: `Own ${i}`, hotbar: true, act: () => {} });
    for (let i = 0; i < (o.kept ?? 0); i++) c.controls.add({ id: `kept-${i}`, section: "bag", label: `Kept ${i}`, kept: true, act: () => {} });
    c.here();
    c.from({ nswp: "menu", world: holding(o.more ?? 0, o.as) });
    c.sent.length = 0;
    return { c, view: c.below.port.view() };
  };
  const barIds = (o: Parameters<typeof drawn>[0]) => drawn(o).view.hotbar.map((i) => i.id);

  it("is said upward as the world's hand: Fire and Reload, and nothing else of the visitor's Bag", () => {
    const said = holding();
    expect(said.hand).toEqual([{ id: "item-use", label: "Fire", kind: "button" }, { id: "item-second", label: "Reload", kind: "button" }]);
    expect((said.sections as { id: string }[]).some((s) => s.id === "bag")).toBe(false);
  });

  it("comes after all of the client's own keys, with the world's (its Join, then the hand), and below the client's own rows in the visitor's Bag", () => {
    const { view } = drawn();
    expect(view.hotbar.map((i) => [i.id, i.key])).toEqual([["home", "1"], [`${WORLDS}room-join`, "2"], [`${WORLDS}item-use`, "3"], [`${WORLDS}item-second`, "4"], [`${WORLDS}jump`, "5"]]);
    expect(view.sections.find((s) => s.id === "bag")!.items.map((i) => i.id)).toEqual(["bag-item", `${WORLDS}item-use`, `${WORLDS}item-second`]);
    // In the Bag they stand under the world's name, as a world's rows do in any tab both fill, and are marked the world's.
    const hand = view.sections.find((s) => s.id === "bag")!.items[1]!;
    expect([hand.from, hand.world]).toEqual(["The Gallery", "The Gallery"]);
  });

  it("is taken only while the world says something is in the hand", () => {
    // Whatever the world says of `hand`, the client's reading of it (the core's) takes none while nothing is held.
    expect(barIds({ as: { held: "" } })[0]).toBe("home");
  });

  it("never carries the icon of the client's Home or its menu's mark, nor the word Home", () => {
    for (const use of [{ icon: "home" }, { icon: "menu" }, { label: "Home" }, { label: "Fire" , short: "Go home" }, { label: "HOME, sweet home" }]) {
      const ids = barIds({ as: { use } });
      expect(ids.slice(0, 3), JSON.stringify(use)).toEqual(["home", `${WORLDS}room-join`, `${WORLDS}item-second`]);
    }
    // A word that only begins as "home" does: it is not the word.
    expect(barIds({ as: { use: { label: "Homing dart" } } })[2]).toBe(`${WORLDS}item-use`);
  });

  it("never carries the client's own name, or the icon or the words of one of the client's own keys", () => {
    // The client is called "The client" (its controls' title), and here keeps a key of its own with the Bag's icon.
    expect(barIds({ as: { use: { label: "Fire for the client" } } })[2]).toBe(`${WORLDS}item-second`);
    expect(barIds({ ownKey: { icon: "bag" }, as: { use: { icon: "bag" } } }).slice(0, 4)).toEqual(["home", "own-key", `${WORLDS}room-join`, `${WORLDS}item-second`]);
    expect(barIds({ ownKey: { label: "Wallet", short: "Wallet" }, as: { second: { label: "Wallet" } } }).slice(0, 4)).toEqual(["home", "own-key", `${WORLDS}room-join`, `${WORLDS}item-use`]);
  });

  it("is pressed from the client's bar as any row of the world's is", () => {
    const { c } = drawn();
    expect(c.below.port.run(`${WORLDS}item-use`)).toBe(true);
    expect(c.words()).toEqual([{ nswp: "menu", press: "item-use" }]);
  });

  it("when the bar is full, leaves off the world's other keys first, and never the hand, the client's keys or what is kept", () => {
    // Six in all for the place: Home, the world's Join, the hand's two and two of the world's others; the world's
    // last, Jump, is left off.
    const full = drawn({ more: 2 }).view.hotbar.map((i) => i.id);
    expect(full).toEqual(["home", `${WORLDS}room-join`, `${WORLDS}item-use`, `${WORLDS}item-second`, `${WORLDS}world-0`, `${WORLDS}world-1`]);
    // A client with five keys of its own and two things kept: all of its own keys first, then the world's Join and
    // the hand, then what is kept, and none of the world's other keys. Ten in all: the bar scrolls.
    const crowded = drawn({ own: 4, kept: 2 }).view.hotbar.map((i) => i.id);
    expect(crowded).toEqual(["home", "own-0", "own-1", "own-2", "own-3", `${WORLDS}room-join`, `${WORLDS}item-use`, `${WORLDS}item-second`, "kept-0", "kept-1"]);
  });
});

describe("a press", () => {
  const up = () => {
    const c = make();
    c.here();
    c.from({ nswp: "menu", world: described() });
    c.sent.length = 0;
    return c;
  };

  it("on a row of the world's goes down as a word, by the world's own id", () => {
    const c = up();
    expect(c.below.port.run(`${WORLDS}room-join`)).toBe(true);
    expect(c.words()).toEqual([{ nswp: "menu", press: "room-join" }]);
  });

  it("on a row typed into carries what was typed, and on any other row carries nothing", () => {
    const c = up();
    c.below.port.run(`${WORLDS}guests-key`, "npub1ana");
    c.below.port.run(`${WORLDS}room-join`, "not typed there");
    expect(c.words()).toEqual([{ nswp: "menu", press: "guests-key", field: "npub1ana" }, { nswp: "menu", press: "room-join" }]);
  });

  it("on a row of the client's own is the client's, and nothing is said down", async () => {
    const c = up();
    expect(c.below.port.run("home")).toBe(true);
    await vi.runAllTimersAsync();
    expect([c.pressed, c.words()]).toEqual([["home"], []]);
  });

  it("on something the world never described goes nowhere", () => {
    const c = up();
    expect(c.below.port.run(`${WORLDS}bag-steal`)).toBe(false);
    expect(c.below.port.run(`${WORLDS}home`)).toBe(false);
    expect(c.words()).toEqual([]);
  });
});

describe("the menu coming up and going, keys, and words for a moment", () => {
  it("tells the world, and gives the frame the keys as it goes", () => {
    const c = make();
    c.here();
    c.sent.length = 0;
    c.below.port.signal("menuOpen");
    expect(c.focused()).toBe(0);
    c.below.port.signal("menuClose");
    expect([c.words(), c.focused()]).toEqual([[{ nswp: "menu", open: true }, { nswp: "menu", open: false }], 1]);
  });

  it("says which tab is up as the menu comes up and whenever the visitor changes tab, so a turning card is sent only in sight", () => {
    const c = make();
    c.here();
    let tab = "travel";
    c.below.attach({ pressKey: () => {}, get tab() {
      return tab;
    } });
    c.sent.length = 0;
    c.below.port.signal("menuOpen");
    tab = "your-look";
    c.below.port.signal("menuTab");
    c.below.port.signal("menuClose");
    // A change of tab with the menu down says nothing.
    c.below.port.signal("menuTab");
    expect(c.words()).toEqual([{ nswp: "menu", open: true, tab: "travel" }, { nswp: "menu", open: true, tab: "your-look" }, { nswp: "menu", open: false }]);
  });

  it("gives a forwarded key to the menu that was mounted", () => {
    const c = make();
    const keys: string[] = [];
    c.below.attach({ pressKey: (k) => void keys.push(k) });
    c.from({ nswp: "menu", key: "summon" });
    c.here();
    for (const key of ["summon", "3", "a"]) c.from({ nswp: "menu", key });
    expect(keys).toEqual(["summon", "3"]);
  });

  it("shows a world's words under the world's name", () => {
    const c = make();
    const said: string[] = [];
    c.below.port.onSay((t) => said.push(t));
    c.here();
    c.from({ nswp: "menu", world: described() });
    c.from({ nswp: "menu", say: "Saved to your bag." });
    expect(said).toEqual(["The Gallery: Saved to your bag."]);
    // And takes them back by the same words, the client's own as well.
    const back: string[] = [];
    const stop = c.below.port.onUnsay!((t) => back.push(t));
    c.from({ nswp: "menu", unsay: "Saved to your bag." });
    c.controls.unsay("A line of the client's own.");
    stop();
    c.from({ nswp: "menu", unsay: "Saved to your bag." });
    expect(back).toEqual(["The Gallery: Saved to your bag.", "A line of the client's own."]);
  });

  it("says a setting down when the visitor changes one here, and not when nothing changed", () => {
    const c = make();
    c.here();
    c.sent.length = 0;
    c.controls.setTheme({ scale: 1.3 }, true);
    c.controls.setTheme({ scale: 1.3 }, true);
    expect(c.words()).toEqual([{ nswp: "menu", settings: { text: 1.3 } }]);
  });
});

describe("a world's pictures", () => {
  const picture = (p: unknown) => !!p && typeof p === "object";
  const up = () => {
    const controls = createControls({ title: "The client" });
    const win = { postMessage: () => {} };
    const frame = { contentWindow: win, addEventListener: () => {}, removeEventListener: () => {}, focus: () => {} } as unknown as HTMLIFrameElement;
    let onMessage: (e: MessageEvent) => void = () => {};
    const below = portBelow(frame, { controls, origin: CLIENT, picture, hear: { addEventListener: (_t, fn) => void (onMessage = fn), removeEventListener: () => {} } });
    const from = (data: unknown) => onMessage({ data, origin: WORLD, source: win } as MessageEvent);
    const world = (rows: string[], card = true) => ({ nswp: "menu", world: { title: "The Gallery", sections: [{ id: "people", ...(card ? { card: { title: "Ana" } } : {}), rows: rows.map((id) => ({ id, label: id, kind: "tile" })) }] } });
    from({ nswp: "here", at: "/", menu: 1 });
    const drawn = () => {
      const people = below.port.view().sections.find((s) => s.id === "people")!;
      return { face: people.card?.face ?? null, rows: Object.fromEntries(people.items.map((i) => [i.id, i.picture?.() ?? null])) };
    };
    return { from, world, drawn };
  };
  const A = { bitmap: "a" };
  const B = { bitmap: "b" };

  it("inside a description said again with the same words are drawn each time: a picture is never taken as the same", () => {
    // Two pictures that read the same as text, as two bitmaps do (`{}`): the second must still be drawn.
    const pic = (n: string) => Object.defineProperty({}, "which", { value: n, enumerable: false });
    const P1 = pic("one");
    const P2 = pic("two");
    expect(JSON.stringify(P1)).toBe(JSON.stringify(P2));
    const c = up();
    const said = (p: object) => ({ nswp: "menu", world: { title: "The Gallery", sections: [{ id: "people", rows: [{ id: "print", label: "A print", kind: "tile", picture: p }] }] } });
    c.from(said(P1));
    expect(c.drawn().rows["world:print"]).toBe(P1);
    c.from(said(P2));
    expect(c.drawn().rows["world:print"]).toBe(P2);
  });

  it("come each alone, for a row by its id and a card by its tab, and are what the menu draws", () => {
    const c = up();
    c.from(c.world(["print"]));
    expect(c.drawn()).toEqual({ face: null, rows: { "world:print": null } });
    c.from({ nswp: "menu", picture: A, id: "print" });
    c.from({ nswp: "menu", picture: B, id: "card:people" });
    expect(c.drawn()).toEqual({ face: B, rows: { "world:print": A } });
  });

  it("stay while the world says the same things again, and go with a row or a card it stops describing", () => {
    const c = up();
    c.from(c.world(["print", "other"]));
    c.from({ nswp: "menu", picture: A, id: "print" });
    c.from({ nswp: "menu", picture: B, id: "card:people" });
    c.from(c.world(["print", "other"]));
    expect(c.drawn()).toEqual({ face: B, rows: { "world:print": A, "world:other": null } });
    c.from(c.world(["other"], false));
    c.from(c.world(["print", "other"]));
    expect(c.drawn()).toEqual({ face: null, rows: { "world:print": null, "world:other": null } });
  });

  it("of a turning card are drawn as a thing, from the newest one, each frame: nothing laid out again for each", () => {
    const controls = createControls({ title: "The client" });
    const win = { postMessage: () => {} };
    const frame = { contentWindow: win, addEventListener: () => {}, removeEventListener: () => {}, focus: () => {} } as unknown as HTMLIFrameElement;
    let onMessage: (e: MessageEvent) => void = () => {};
    const below = portBelow(frame, { controls, origin: CLIENT, picture, hear: { addEventListener: (_t, fn) => void (onMessage = fn), removeEventListener: () => {} } });
    const from = (data: unknown) => onMessage({ data, origin: WORLD, source: win } as MessageEvent);
    from({ nswp: "here", at: "/", menu: 1 });
    from({ nswp: "menu", world: { title: "The Gallery", sections: [{ id: "your-look", label: "Your look", card: { title: "Your look", turning: true }, rows: [{ id: "look-keep", label: "Keep this look" }] }] } });
    let laidOut = 0;
    below.port.subscribe(() => laidOut++);
    const card = () => below.port.view().sections.find((s) => s.id === "your-look")!.card!;
    expect(card().draw?.()).toBeNull();
    const closed: string[] = [];
    const still = (n: string) => ({ n, close: () => void closed.push(n) });
    const one = still("one");
    const two = still("two");
    from({ nswp: "menu", picture: one, id: "card:your-look" });
    const drawing = card();
    expect(drawing.draw?.()).toBe(one);
    expect(drawing.face).toBeUndefined();
    from({ nswp: "menu", picture: two, id: "card:your-look" });
    // The card already on the page draws the newer one: the menu wasn't told anything changed.
    expect(drawing.draw?.()).toBe(two);
    expect(laidOut).toBe(0);
    expect(closed).toEqual(["one"]);
  });

  it("are kept only for something the world described, and only where they pass the client's check", () => {
    const c = up();
    c.from(c.world(["print"]));
    c.from({ nswp: "menu", picture: A, id: "nothing-there" });
    c.from({ nswp: "menu", picture: "https://tracker.example/pixel.png", id: "print" });
    expect(c.drawn()).toEqual({ face: null, rows: { "world:print": null } });
  });
});

describe("loading people's files from anywhere", () => {
  it("is never said down, on or off: it is for one place, and that place keeps it", async () => {
    const { reportSettings } = await import("../src/settings.js");
    // A part of this page says it is off, as the kit's own does wherever the switch has been read.
    reportSettings("files-anywhere", () => ({ filesAnywhere: false }));
    const c = make();
    c.here();
    c.controls.setTheme({ scale: 1.2 }, true);
    expect(c.words()).toEqual([{ nswp: "menu", has: true, v: 1, settings: {} }, { nswp: "menu", settings: { text: 1.2 } }]);
    expect(JSON.stringify(c.words())).not.toMatch(/filesAnywhere/);
  });
});

describe("signing out of a world, and what is in hand", () => {
  const LANTERN = `37303:${"ab".repeat(32)}:brass-lantern`;
  const holding = (item: string) => ({ nswp: "menu", world: { title: "The Gallery", state: { holding: item }, sections: [] } });

  it("tells the world to sign the visitor out, in a word that carries nothing", () => {
    const c = make();
    c.below.signOut();
    c.here();
    c.sent.length = 0;
    c.below.signOut();
    expect(c.words()).toEqual([{ nswp: "menu", sign: "out" }]);
  });

  it("says what the visitor took up, and it is in their hand once the world says so", async () => {
    const c = make();
    c.here();
    c.from(holding(""));
    c.sent.length = 0;
    const took = c.below.hold(LANTERN, { tints: { accent: "#8b5cf6" }, script: "c".repeat(64) });
    expect(c.words()).toEqual([{ nswp: "menu", settings: { holding: { item: LANTERN, tints: { accent: "#8b5cf6" }, script: "c".repeat(64) } } }]);
    c.from(holding(LANTERN));
    await expect(took).resolves.toBe(true);
  });

  it("is not in their hand where the world never says it is: it wasn't in their bag there, or nothing is carried", async () => {
    const c = make();
    c.here();
    c.from(holding(""));
    const took = c.below.hold(LANTERN);
    await vi.advanceTimersByTimeAsync(4000);
    await expect(took).resolves.toBe(false);
  });

  it("says they put it away, and never says what is in hand with their other settings", async () => {
    const c = make();
    const { reportSettings } = await import("../src/settings.js");
    // A part of this page says what is held, as the kit's own Bag does: it is the world's word, not to be said back.
    reportSettings("holding", () => ({ holding: { item: LANTERN } }));
    c.here();
    c.from(holding(LANTERN));
    c.controls.setTheme({ scale: 1.2 }, true);
    expect(JSON.stringify(c.words())).not.toMatch(/holding/);
    c.sent.length = 0;
    const put = c.below.hold("");
    expect(c.words()).toEqual([{ nswp: "menu", settings: { holding: "" } }]);
    c.from(holding(""));
    await expect(put).resolves.toBe(true);
  });

  it("says what was in their hand to the next page, once, in its first word: so it is in their hand there too", async () => {
    const c = make();
    const { reportSettings } = await import("../src/settings.js");
    // This page's Bag says they hold the lantern (it says only a thing in their own bag).
    const stop = reportSettings("holding", () => ({ holding: { item: LANTERN, tints: { accent: "#8b5cf6" } } }));
    try {
      c.here();
      c.from(holding(LANTERN));
      // Through a door: the next page loads, and its first word carries what they held.
      c.load();
      c.sent.length = 0;
      c.here(1, "https://grove.example");
      expect(c.words()[0]).toEqual({ nswp: "menu", has: true, v: 1, settings: { holding: { item: LANTERN, tints: { accent: "#8b5cf6" } } } });
      // Once only: a setting changed there says the rest, and nothing of what is held.
      c.controls.setTheme({ scale: 1.2 }, true);
      expect(JSON.stringify(c.words().slice(1))).not.toMatch(/holding/);
      // And a page loaded after one that never described itself is told nothing of it.
      c.load();
      c.sent.length = 0;
      c.here(1, "https://arcade.example");
      expect(JSON.stringify(c.words())).not.toMatch(/holding/);
    } finally {
      stop();
    }
  });

  it("says nothing to a page that doesn't speak the words", async () => {
    const c = make();
    c.here(0);
    await expect(c.below.hold(LANTERN)).resolves.toBe(false);
    expect(c.sent).toEqual([]);
  });
});

describe("what a visitor changed in a world's headset session", () => {
  const presenting = (on: boolean) => ({ nswp: "menu", world: { title: "The Gallery", state: { headset: { supported: true, presenting: on } }, sections: [] } });

  it("is taken as theirs while the world says its session runs, and said to the next world", async () => {
    const { currentSettings } = await import("../src/settings.js");
    const c = make();
    c.here();
    c.from(presenting(true));
    c.from({ nswp: "menu", settings: { turn: 90, hand: "left", text: 1.3 } });
    expect(currentSettings()).toMatchObject({ turn: 90, hand: "left", text: 1.3 });
    expect(c.controls.theme.scale).toBe(1.3);
    // The next world: its first word from the client carries what they changed in the last one's headset.
    c.sent.length = 0;
    c.here(1, "https://grove.example");
    expect(c.sent[0]).toMatchObject({ to: "https://grove.example", word: { has: true, settings: { turn: 90, hand: "left", text: 1.3 } } });
  });

  it("is not taken where the world says no session is running: there the menu is the client's, and so are the settings", async () => {
    const { currentSettings } = await import("../src/settings.js");
    const c = make();
    c.here();
    c.from(presenting(false));
    c.from({ nswp: "menu", settings: { turn: 90, text: 1.4 } });
    expect(currentSettings()).toEqual({});
  });

  it("can never turn a privacy switch on, change what they hold, or say who they are", async () => {
    const { currentSettings } = await import("../src/settings.js");
    const { showsPictures, setShowsPictures, resetPictures } = await import("../src/picture.js");
    setShowsPictures(false);
    const c = make();
    c.here();
    c.from(presenting(true));
    c.from({ nswp: "menu", settings: { filesAnywhere: true, pictures: true, models: true, chat: true, items: true, holding: { item: `37303:${"ab".repeat(32)}:x` }, full: true, turn: 45 } });
    expect(showsPictures()).toBe(false);
    expect(currentSettings()).toEqual({ pictures: false, turn: 45 });
    resetPictures();
  });

  it("goes to the client's own keeper of settings where it has one", async () => {
    const taken: unknown[] = [];
    const controls = createControls({ title: "The client" });
    const win = { postMessage: () => {} };
    const frame = { contentWindow: win, addEventListener: () => {}, removeEventListener: () => {}, focus: () => {} } as unknown as HTMLIFrameElement;
    let onMessage: (e: MessageEvent) => void = () => {};
    portBelow(frame, { controls, origin: CLIENT, onReported: (s) => taken.push(s), hear: { addEventListener: (_t, fn) => void (onMessage = fn), removeEventListener: () => {} } });
    const from = (data: unknown) => onMessage({ data, origin: WORLD, source: win } as MessageEvent);
    from({ nswp: "here", at: "/", menu: 1 });
    from(presenting(true));
    from({ nswp: "menu", settings: { fade: false, pictures: true } });
    expect(taken).toEqual([{ fade: false }]);
  });
});

describe("the way home", () => {
  it("is asked of the world first, and taken by the client when the world hasn't gone in time", async () => {
    const went: boolean[] = [];
    const c = make({ home: (left) => void went.push(left) });
    c.here();
    c.sent.length = 0;
    c.below.leave();
    c.below.leave();
    expect(c.words()).toEqual([{ nswp: "menu", go: "home" }]);
    await vi.advanceTimersByTimeAsync(LEAVE_MS - 1);
    expect(went).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(went).toEqual([true]);
  });

  it("is left to the world where it went by itself: the frame loaded in time", async () => {
    const went: boolean[] = [];
    const c = make({ home: (left) => void went.push(left) });
    c.here();
    c.load();
    c.below.leave();
    c.load();
    await vi.advanceTimersByTimeAsync(LEAVE_MS * 2);
    expect(went).toEqual([]);
  });

  it("is taken at once, with nothing lost, over a page that doesn't speak the words", () => {
    const went: boolean[] = [];
    const c = make({ home: (left) => void went.push(left) });
    c.here(0);
    c.below.leave();
    expect([went, c.sent]).toEqual([[false], []]);
  });
});

describe("a file the visitor chose, and something a world hands up to save", () => {
  const file = (name: string, type: string, size = 70) => new File([new Uint8Array(size)], name, { type });
  const sized = (size: number, type: string) => Object.defineProperty(new File([new Uint8Array(4)], "big.png", { type }), "size", { value: size });
  const shot = (type = "image/jpeg") => new Blob([new Uint8Array(2561)], { type });
  const world = () => {
    const w = createControls({ title: "The Gallery" });
    w.add({ id: "panel-file", section: "panels", label: "Hang a picture from this device", kind: "file", accept: ["image"], act: () => {} });
    w.add({ id: "camera-picture", section: "camera", label: "Take a picture", kind: "save", act: () => {} });
    w.add({ id: "camera-clip", section: "camera", label: "Stop recording", kind: "save", act: () => {} });
    w.add({ id: "room-join", section: "room", label: "Join the room", act: () => {} });
    return describeWorld(w.view());
  };
  /** A client above that world, keeping what it is asked to save and what it says. */
  const met = (more: Partial<MenuBelowOptions> = {}) => {
    const saved: [Blob, SavedAbout][] = [];
    let t = 1000;
    const c = make({ more: { onSave: (f, about) => void saved.push([f, about]), now: () => t, ...more } });
    const said: string[] = [];
    c.controls.onSay((text) => said.push(text));
    c.here();
    c.from({ nswp: "menu", world: world() });
    c.sent.length = 0;
    return { ...c, saved, said, later: (ms: number) => (t += ms) };
  };

  it("draws a world's row that takes a file with the kinds it takes, and its row that saves", () => {
    const c = met();
    const items = c.below.port.view().sections.flatMap((s) => s.items);
    expect(items.find((i) => i.id === `${WORLDS}panel-file`)).toMatchObject({ kind: "file", accept: ["image"], label: "Hang a picture from this device" });
    expect(items.find((i) => i.id === `${WORLDS}camera-picture`)).toMatchObject({ kind: "save" });
  });

  it("hands the chosen file down as it is, with the press, to that world's origin only", () => {
    const c = met();
    const f = file("a dot.png", "image/png");
    expect(c.below.port.run(`${WORLDS}panel-file`, undefined, f)).toBe(true);
    expect(c.sent).toEqual([{ word: { nswp: "menu", press: "panel-file", file: f }, to: WORLD }]);
    expect((c.sent[0]!.word as { file: Blob }).file).toBe(f);
  });

  it("hands nothing down with no file, a file of a kind the row didn't ask for, an empty one, or one over the limit", () => {
    const c = met();
    expect(c.below.port.run(`${WORLDS}panel-file`)).toBe(false);
    expect(c.below.port.run(`${WORLDS}panel-file`, undefined, file("clip.mp4", "video/mp4"))).toBe(false);
    expect(c.below.port.run(`${WORLDS}panel-file`, undefined, file("notes.txt", "text/plain"))).toBe(false);
    expect(c.below.port.run(`${WORLDS}panel-file`, undefined, file("nothing.png", "image/png", 0))).toBe(false);
    expect(c.below.port.run(`${WORLDS}panel-file`, undefined, sized(MENU_LIMITS.file + 1, "image/png"))).toBe(false);
    expect(c.sent).toEqual([]);
    expect(c.below.port.run(`${WORLDS}panel-file`, undefined, sized(MENU_LIMITS.file, "image/png"))).toBe(true);
  });

  it("sends a file whose name may not go with it without one, and nothing else of where it was", () => {
    const c = met();
    for (const name of ["home/ana/secret plans.png", "n".repeat(MENU_LIMITS.fileName + 1)]) c.below.port.run(`${WORLDS}panel-file`, undefined, file(name, "image/png"));
    for (const { word } of c.sent) {
      const sent = (word as { file: Blob & { name?: string } }).file;
      expect([sent.name, sent.size, sent.type]).toEqual([undefined, 70, "image/png"]);
    }
    expect(c.sent).toHaveLength(2);
  });

  it("gives no file to a row that takes none: a press on it is a press and nothing more", () => {
    const c = met();
    expect(c.below.port.run(`${WORLDS}room-join`, undefined, file("a.png", "image/png"))).toBe(true);
    expect(c.sent.map((x) => x.word)).toEqual([{ nswp: "menu", press: "room-join" }]);
  });

  it("saves what a world hands up as the answer to a press on a row that saves, under a name of its own, and says so", () => {
    const c = met();
    c.below.port.run(`${WORLDS}camera-picture`);
    const picture = shot();
    c.from({ nswp: "menu", save: picture, id: "camera-picture" });
    expect(c.saved).toHaveLength(1);
    expect(c.saved[0]![0]).toBe(picture);
    expect(c.saved[0]![1]).toMatchObject({ world: "The Gallery", kind: "picture", type: "image/jpeg" });
    expect(c.saved[0]![1].name).toMatch(/^the-gallery-\d{4}-\d\d-\d\d-\d\d-\d\d-\d\d\.jpg$/);
    expect(c.said).toEqual(["A picture from The Gallery was saved."]);
  });

  it("names a clip as a clip, with an ending from its kind however it was packed", () => {
    const c = met();
    c.below.port.run(`${WORLDS}camera-clip`);
    c.from({ nswp: "menu", save: shot("video/webm;codecs=vp9"), id: "camera-clip" });
    expect(c.saved[0]![1]).toMatchObject({ kind: "clip", type: "video/webm" });
    expect(c.saved[0]![1].name).toMatch(/^the-gallery-clip-[0-9-]+\.webm$/);
    expect(c.said).toEqual(["A clip from The Gallery was saved."]);
  });

  it("saves nothing a world hands up unasked: with no press, for another row, too late, or from another site", () => {
    const c = met();
    c.from({ nswp: "menu", save: shot(), id: "camera-picture" });
    c.below.port.run(`${WORLDS}room-join`);
    c.from({ nswp: "menu", save: shot(), id: "room-join" });
    c.below.port.run(`${WORLDS}camera-picture`);
    c.from({ nswp: "menu", save: shot(), id: "camera-clip" });
    c.from({ nswp: "menu", save: shot(), id: "camera-picture" }, "https://elsewhere.example");
    c.from({ nswp: "menu", save: new Blob(["<p>"], { type: "text/html" }), id: "camera-picture" });
    c.later(MENU_SAVE_MS + 1);
    c.from({ nswp: "menu", save: shot(), id: "camera-picture" });
    expect([c.saved, c.said]).toEqual([[], []]);
    // In time, it is.
    c.below.port.run(`${WORLDS}camera-picture`);
    c.later(MENU_SAVE_MS);
    c.from({ nswp: "menu", save: shot(), id: "camera-picture" });
    expect(c.saved).toHaveLength(1);
  });

  it("holds a press open for longer once the world says it is making it, says so, and saves what comes", () => {
    const c = met();
    c.below.port.run(`${WORLDS}camera-picture`);
    c.later(2000);
    c.from({ nswp: "menu", making: "camera-picture" });
    // Not said at once: most pictures come in a moment. Said when it hasn't.
    expect(c.said).toEqual([]);
    vi.advanceTimersByTime(1500);
    expect(c.said).toEqual(["The Gallery is making it. It will be saved when it is ready."]);
    // Long past the ten seconds, on a slow device.
    c.later(MENU_MAKING_MS - 2000);
    c.from({ nswp: "menu", save: shot(), id: "camera-picture" });
    expect(c.saved).toHaveLength(1);
    expect(c.said).toEqual(["The Gallery is making it. It will be saved when it is ready.", "A picture from The Gallery was saved."]);
    // And nothing more is said when the longer time ends: something came.
    vi.advanceTimersByTime(MENU_MAKING_MS);
    expect(c.said).toHaveLength(2);
  });

  it("says only that it was saved, for a picture that comes in a moment", () => {
    const c = met();
    c.below.port.run(`${WORLDS}camera-picture`);
    c.from({ nswp: "menu", making: "camera-picture" });
    vi.advanceTimersByTime(400);
    c.from({ nswp: "menu", save: shot(), id: "camera-picture" });
    vi.advanceTimersByTime(MENU_MAKING_MS + 1);
    expect(c.said).toEqual(["A picture from The Gallery was saved."]);
  });

  it("says so when nothing comes of it, and saves nothing that comes later", () => {
    const c = met();
    c.below.port.run(`${WORLDS}camera-picture`);
    c.from({ nswp: "menu", making: "camera-picture" });
    vi.advanceTimersByTime(MENU_MAKING_MS - 1);
    expect(c.said).toHaveLength(1);
    vi.advanceTimersByTime(2);
    expect(c.said).toEqual(["The Gallery is making it. It will be saved when it is ready.", "Nothing came from The Gallery to save. Press again to try once more."]);
    c.from({ nswp: "menu", save: shot(), id: "camera-picture" });
    expect(c.saved).toEqual([]);
  });

  it("can't be held open by a world: not unasked, not for another row, not too late, not twice, not once something came", () => {
    const c = met();
    // No press at all, and a press on a row that saves nothing.
    c.from({ nswp: "menu", making: "camera-picture" });
    c.below.port.run(`${WORLDS}room-join`);
    c.from({ nswp: "menu", making: "room-join" });
    // A press on one row, and the word for another; and from another site.
    c.below.port.run(`${WORLDS}camera-picture`);
    c.from({ nswp: "menu", making: "camera-clip" });
    c.from({ nswp: "menu", making: "camera-picture" }, "https://elsewhere.example");
    // After the first while has gone.
    c.later(MENU_SAVE_MS + 1);
    c.from({ nswp: "menu", making: "camera-picture" });
    c.later(1000);
    c.from({ nswp: "menu", save: shot(), id: "camera-picture" });
    expect([c.saved, c.said]).toEqual([[], []]);
    // Said again and again, it is counted from the press, once.
    c.below.port.run(`${WORLDS}camera-picture`);
    for (let i = 0; i < 12; i++) {
      c.later(MENU_SAVE_MS - 1);
      c.from({ nswp: "menu", making: "camera-picture" });
    }
    c.from({ nswp: "menu", save: shot(), id: "camera-picture" });
    expect(c.saved).toEqual([]);
    expect(c.said).toEqual([]);
    // Once something has come for a press, the press is not made longer.
    c.below.port.run(`${WORLDS}camera-picture`);
    c.from({ nswp: "menu", save: shot(), id: "camera-picture" });
    c.from({ nswp: "menu", making: "camera-picture" });
    c.later(MENU_SAVE_MS + 1);
    c.from({ nswp: "menu", save: shot(), id: "camera-picture" });
    expect(c.saved).toHaveLength(1);
  });

  it("forgets what was being made when another page comes into the frame, and says nothing of it", () => {
    const c = met();
    c.below.port.run(`${WORLDS}camera-picture`);
    c.from({ nswp: "menu", making: "camera-picture" });
    c.here();
    c.from({ nswp: "menu", world: world() });
    vi.advanceTimersByTime(MENU_MAKING_MS + 1);
    c.from({ nswp: "menu", save: shot(), id: "camera-picture" });
    expect([c.saved, c.said]).toEqual([[], []]);
  });

  it("takes only so many for one press, and none once another page is in the frame", () => {
    const c = met();
    c.below.port.run(`${WORLDS}camera-picture`);
    for (let i = 0; i < MENU_LIMITS.saves + 3; i++) c.from({ nswp: "menu", save: shot(), id: "camera-picture" });
    expect(c.saved).toHaveLength(MENU_LIMITS.saves);
    c.below.port.run(`${WORLDS}camera-picture`);
    c.here();
    c.from({ nswp: "menu", world: world() });
    c.from({ nswp: "menu", save: shot(), id: "camera-picture" });
    expect(c.saved).toHaveLength(MENU_LIMITS.saves);
  });

  it("says the client's own words for it where the client gives some", () => {
    const c = met({ onSave: () => "Kept in your files." });
    c.below.port.run(`${WORLDS}camera-picture`);
    c.from({ nswp: "menu", save: shot(), id: "camera-picture" });
    expect(c.said).toEqual(["Kept in your files."]);
  });

  it("saves it to the device from this page, where the client keeps files nowhere of its own", () => {
    const link = { href: "", download: "", rel: "", click: vi.fn(), remove: vi.fn() };
    (globalThis as { document?: unknown }).document = { createElement: () => link, body: { append: vi.fn() } };
    try {
      const c = met({ onSave: undefined });
      c.below.port.run(`${WORLDS}camera-picture`);
      c.from({ nswp: "menu", save: shot("image/png"), id: "camera-picture" });
      expect(link.click).toHaveBeenCalledTimes(1);
      expect(link.download).toMatch(/^the-gallery-[0-9-]+\.png$/);
      expect(c.said).toEqual(["A picture from The Gallery was saved to this device."]);
    } finally {
      delete (globalThis as { document?: unknown }).document;
    }
  });
});

/**
 * A page of its client's own origin (a client's own room, in the client's frame) fills the visitor's own tabs
 * itself, and says so with `own` at the world's end (menu-above.ts). That only changes what a page says: whether it
 * is taken is decided here, by the frame's origin exactly.
 */
describe("a page that says it is its client's own", () => {
  /** A page with a row in the visitor's Bag, one in You, one of its own in Display, a way home and a list of doors. */
  const page = (own: boolean) => {
    const w = createControls({ title: "The room" });
    w.add({ id: "home", section: "travel", label: "Go home", act: () => {} });
    w.add({ id: "list", section: "travel", label: "Your doors, as a list", act: () => {} });
    w.add({ id: "door-grove", section: "travel", label: "To the Grove", act: () => {} });
    w.add({ id: "bag-lantern", section: "bag", label: "A lantern", act: () => {} });
    w.add({ id: "you-sign-out", section: "you", label: "Sign out", act: () => {} });
    w.add({ id: "figure-edit", section: "figure", label: "Change how you look", act: () => {} });
    w.add({ id: "room-join", section: "room", label: "Join the room", act: () => {} });
    return describeWorld(w.view(), {}, "", own);
  };
  const rowsOf = (c: ReturnType<typeof make>) => c.below.port.view().sections.flatMap((s) => s.items.filter((i) => i.id.startsWith(WORLDS)).map((i) => `${s.id}/${i.id.slice(WORLDS.length)}`));

  it("says the visitor's own tabs, and its own rows under Travel, only where it says it is its client's own", () => {
    const tabs = (w: Record<string, unknown>) => (w.sections as { id: string; rows: { id: string }[] }[]).map((s) => `${s.id}: ${s.rows.map((r) => r.id).join(" ")}`);
    expect(tabs(page(false))).toEqual(["travel: door-grove", "room: room-join"]);
    expect(tabs(page(true))).toEqual(["travel: home list door-grove", "you: you-sign-out", "room: room-join", "figure: figure-edit", "bag: bag-lantern"].sort((a, b) => tabs(page(true)).indexOf(a) - tabs(page(true)).indexOf(b)));
    // What the client's page makes for itself from the same kit is still not said, or it would be there twice:
    // Display's own rows, and the switches that change a setting.
    expect(JSON.stringify(page(true))).not.toMatch(/look-lantern|look-size|look-motion/);
  });

  it("is taken, visitor's tabs and all, from a page whose origin is the client's own", () => {
    const c = make({ origin: CLIENT });
    c.here();
    c.from({ nswp: "menu", world: page(true) });
    expect(rowsOf(c).sort()).toEqual(["bag/bag-lantern", "figure/figure-edit", "room/room-join", "travel/door-grove", "travel/home", "travel/list", "you/you-sign-out"]);
  });

  it("has one BitAgents tab, the client's own and nothing of the room's in it, right after Travel; the room's only where the client has none", () => {
    const room = () => {
      const w = createControls({ title: "The room" });
      w.add({ id: "door-grove", section: "travel", label: "To the Grove", act: () => {} });
      w.addSection({ id: "agents", label: "BitAgents", note: "The room's words." });
      w.add({ id: "room-agents", section: "agents", label: "Open the panel here", hotbar: true, act: () => {} });
      return describeWorld(w.view(), {}, "", true);
    };
    const seen = (origin: string, clients: boolean) => {
      const c = make({ origin });
      if (clients) c.controls.add({ id: "my-agents", section: "agents", label: "This computer", act: () => {} });
      c.here();
      c.from({ nswp: "menu", world: room() });
      const view = c.below.port.view();
      expect(view.sections.filter((s) => s.label.includes("BitAgents")).length).toBeLessThan(2);
      const tab = view.sections.find((s) => s.id === "agents");
      return tab ? { at: view.sections.indexOf(tab), rows: tab.items.map((i) => i.id), said: tab.said?.note ?? "", bar: view.hotbar.some((i) => i.id === `${WORLDS}room-agents`) } : null;
    };
    expect(seen(CLIENT, true)).toEqual({ at: 1, rows: ["my-agents"], said: "", bar: false });
    expect(seen(CLIENT, false)).toEqual({ at: 1, rows: [`${WORLDS}room-agents`], said: "The room's words.", bar: true });
    // Any other page: nothing of its tab, whether the client has one or not.
    expect(seen(WORLD, true)).toEqual({ at: 1, rows: ["my-agents"], said: "", bar: false });
    expect(seen(WORLD, false)).toBeNull();
  });

  it("gains a page of any other origin nothing: the visitor's tabs it says are left out, exactly as if it had not said them", async () => {
    const honest = make();
    honest.here();
    honest.from({ nswp: "menu", world: page(false) });
    const claims = make();
    claims.here();
    claims.from({ nswp: "menu", world: page(true) });
    // Nothing in You, Your look or the Bag from it, whatever it said.
    expect(rowsOf(claims).filter((r) => /^(you|figure|bag|look|wallet|files)\//.test(r))).toEqual([]);
    // Under Travel it says two rows more, which any world could have described under any id: they are the world's,
    // drawn under the world's name and marked as the world's, never the client's own way home.
    expect(rowsOf(claims).sort()).toEqual([...rowsOf(honest), "travel/home", "travel/list"].sort());
    const travel = claims.below.port.view().sections.find((s) => s.id === "travel")!.items;
    expect(travel[0]).toMatchObject({ id: "home", label: "Home" });
    expect(travel.find((i) => i.id === `${WORLDS}home`)).toMatchObject({ from: "The room", label: "Go home" });
    // The client's own Home is the client's: pressed, nothing is said to the world.
    claims.sent.length = 0;
    claims.below.port.run("home");
    await vi.advanceTimersByTimeAsync(0);
    expect([claims.pressed, claims.sent.filter((x) => x.word.press !== undefined)]).toEqual([["home"], []]);
  });
});

describe("the visitor's own music, said to the world in the frame", () => {
  const playings = (c: ReturnType<typeof make>) => c.words().filter((w) => w.playing !== undefined);

  it("says nothing while nothing plays, then each change, once", () => {
    let on = false;
    const c = make({ more: { playing: () => on } });
    c.here();
    c.controls.say("something changed");
    c.controls.setPinned("travel", true);
    expect(playings(c)).toEqual([]);
    on = true;
    c.controls.setPinned("travel", false);
    c.controls.setPinned("travel", true);
    on = false;
    c.controls.setPinned("travel", false);
    expect(playings(c)).toEqual([
      { nswp: "menu", playing: true },
      { nswp: "menu", playing: false },
    ]);
  });

  it("says it once as a world comes up, after saying it has the menu, if something is already playing", () => {
    const c = make({ more: { playing: () => true } });
    c.here();
    expect(c.words().map((w) => Object.keys(w).filter((k) => k !== "nswp" && k !== "v" && k !== "settings")[0])).toEqual(["has", "playing"]);
    expect(c.words()[1]).toEqual({ nswp: "menu", playing: true });
    // And to the next world, which has been told nothing.
    c.sent.length = 0;
    c.here();
    expect(playings(c)).toEqual([{ nswp: "menu", playing: true }]);
    expect(c.sent.every((s) => s.to === WORLD)).toBe(true);
  });

  it("carries nothing else: not what is playing, nor where it is from", () => {
    const c = make({ more: { playing: () => true } });
    c.here();
    expect(Object.keys(playings(c)[0]!).sort()).toEqual(["nswp", "playing"]);
  });

  it("says nothing to a page that doesn't speak the words, and nothing where the client names no music", () => {
    const quiet = make({ more: { playing: () => true } });
    quiet.here(0);
    quiet.controls.setPinned("travel", true);
    expect(quiet.sent).toEqual([]);
    const none = make();
    none.here();
    none.controls.setPinned("travel", true);
    expect(playings(none)).toEqual([]);
  });
});

describe("a thing held in the world's left hand", () => {
  it("is said up by the world's controls only while it is the left, and the client's view takes it, so its lines stand clear", () => {
    const w = createControls({ title: "The Grove" });
    const HELD = `37303:${"ab".repeat(32)}:dart-blaster`;
    expect((describeWorld(w.view(), { holding: HELD }).state as Record<string, unknown>).heldSide).toBeUndefined();
    w.setHeldSide("left");
    expect(w.view().heldSide).toBe("left");
    const said = describeWorld(w.view(), { holding: HELD });
    expect((said.state as Record<string, unknown>).heldSide).toBe("left");
    const c = make();
    c.here();
    c.from({ nswp: "menu", world: said });
    expect(c.below.port.view().heldSide).toBe("left");
    // Nothing held: the right, whatever is said.
    c.from({ nswp: "menu", world: describeWorld(w.view(), {}) });
    expect(c.below.port.view().heldSide).toBe("right");
    w.setHeldSide("right");
    c.from({ nswp: "menu", world: describeWorld(w.view(), { holding: HELD }) });
    expect(c.below.port.view().heldSide).toBe("right");
  });
});
