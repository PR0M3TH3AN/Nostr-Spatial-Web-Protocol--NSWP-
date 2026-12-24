import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { describeWorld, portAbove } from "../src/menu-above.js";
import { resetSettings } from "../src/settings.js";
import { LEND_EVERY_MS } from "../src/ui/lend-tab.js";
import { LENT } from "../src/ui/lent-tab.js";
import { createChatBox, readersOf } from "../src/ui/chat-box.js";
import { createControls } from "../src/ui/model.js";
import { portBelow } from "../src/ui/port-below.js";

/**
 * A tab the client lends the world in its frame (protocol/02-doors.md, "A tab the client lends"): BitAgents,
 * drawn in the visitor's own world's headset menu. Both ends, with the words between them carried by hand.
 */
const WORLD = "https://own.example";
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

/** A row's press runs a moment later (`controls.run`): wait for it. */
const flush = async () => {
  for (let i = 0; i < 4; i++) await Promise.resolve();
};

/** The client, with a BitAgents tab of its own, and the frame its world is in. */
const client = () => {
  const controls = createControls({ title: "BitPortal" });
  const pressed: [string, string | undefined][] = [];
  const sentTo: string[] = [];
  controls.addSection({ id: "agents", label: "BitAgents", icon: "chat", note: "Your computers and their sessions." });
  controls.add({ id: "agents-s-1", section: "agents", icon: "chat", label: "Fix the build, waiting on you", act: () => void pressed.push(["agents-s-1", undefined]) });
  controls.add({ id: "agents-line", section: "agents", kind: "line", label: "ThinkPad: online", act: () => void pressed.push(["agents-line", undefined]) });
  controls.add({ id: "agents-add", section: "agents", kind: "field", label: "Add a computer", act: (t) => void pressed.push(["agents-add", t]) });
  controls.add({ id: "bag-item", section: "bag", label: "A lantern", act: () => void pressed.push(["bag-item", undefined]) });
  const sent: Record<string, unknown>[] = [];
  const win = { postMessage: (word: Record<string, unknown>, to: string) => void (sent.push(word), sentTo.push(to)) };
  const frameFns = new Map<string, () => void>();
  const frame = { contentWindow: win, addEventListener: (t: string, fn: () => void) => void frameFns.set(t, fn), removeEventListener: () => {}, focus: () => {} } as unknown as HTMLIFrameElement;
  let onMessage: (e: MessageEvent) => void = () => {};
  const below = portBelow(frame, { controls, origin: CLIENT, hear: { addEventListener: (_t, fn) => void (onMessage = fn), removeEventListener: () => {} } });
  const from = (data: unknown, origin = WORLD) => onMessage({ data, origin, source: win } as MessageEvent);
  from({ nswp: "here", at: "/", menu: 1 });
  return { controls, below, sent, sentTo, from, pressed, load: () => frameFns.get("load")?.(), lent: () => sent.filter((w) => "clientTab" in w).map((w) => w.clientTab as Record<string, unknown> | null) };
};

/** A world under that client, whose words up are kept. */
const world = () => {
  const controls = createControls({ title: "My own world" });
  const up: Record<string, unknown>[] = [];
  let hear: ((word: unknown) => void) | null = null;
  const signals: string[] = [];
  controls.onSignal((n) => signals.push(n));
  portAbove(controls, { above: { framed: () => true, sinceHere: () => 0, say: (w) => void up.push({ ...w, nswp: "menu" }), hear: (fn) => void (hear = fn) }, keys: null });
  hear!({ nswp: "menu", has: true, v: 1, settings: {} });
  return { controls, up, down: (w: unknown) => hear?.(w), signals, presses: () => up.filter((w) => "tabPress" in w) };
};

describe("a tab the client lends", () => {
  it("is said down only when lent, and taken back when the client says so", () => {
    const c = client();
    expect(c.lent()).toEqual([]);
    c.below.lendTab("agents");
    const tab = c.lent()[0]!;
    expect(tab).toMatchObject({ id: "agents", label: "BitAgents", icon: "chat" });
    expect((tab.rows as { id: string }[]).map((r) => r.id)).toEqual(["agents-s-1", "agents-line", "agents-add"]);
    expect(c.sentTo.at(-1)).toBe(WORLD);
    c.below.lendTab(null);
    expect(c.lent().at(-1)).toBeNull();
  });

  it("is drawn in the world's own menu, and a press there goes up by the client's id and runs the client's row", async () => {
    const c = client();
    const w = world();
    c.below.lendTab("agents");
    w.down(c.sent.at(-1));
    const section = w.controls.view().sections.find((s) => s.id === `${LENT}agents`)!;
    expect(section.items.map((i) => i.label)).toEqual(["Fix the build, waiting on you", "ThinkPad: online", "Add a computer"]);
    w.controls.run(`${LENT}agents-s-1`);
    w.controls.run(`${LENT}agents-add`, "npub1abc wss://relay.example");
    await flush();
    expect(w.presses()).toEqual([
      { nswp: "menu", tabPress: "agents-s-1" },
      { nswp: "menu", tabPress: "agents-add", typed: "npub1abc wss://relay.example" },
    ]);
    for (const p of w.presses()) c.from(p);
    await flush();
    expect(c.pressed).toEqual([
      ["agents-s-1", undefined],
      ["agents-add", "npub1abc wss://relay.example"],
    ]);
  });

  it("is never described back upward by the world", () => {
    const c = client();
    const w = world();
    c.below.lendTab("agents");
    w.down(c.sent.at(-1));
    const sections = (describeWorld(w.controls.view()).sections as { id: string }[]).map((s) => s.id);
    expect(sections.some((id) => id.startsWith(LENT))).toBe(false);
  });

  it("refuses a forged press: an id it didn't lend, a line, a button with text, a field without, a tab taken back", async () => {
    const c = client();
    c.below.lendTab("agents");
    c.from({ nswp: "menu", tabPress: "bag-item" });
    c.from({ nswp: "menu", tabPress: "agents-line" });
    c.from({ nswp: "menu", tabPress: "agents-s-1", typed: "sneaked in" });
    c.from({ nswp: "menu", tabPress: "agents-add" });
    // From another page's origin: not the page that said here.
    c.from({ nswp: "menu", tabPress: "agents-s-1" }, "https://elsewhere.example");
    await flush();
    expect(c.pressed).toEqual([]);
    c.below.lendTab(null);
    c.from({ nswp: "menu", tabPress: "agents-s-1" });
    await flush();
    expect(c.pressed).toEqual([]);
    // And the same press, while it is lent, does run: the refusals above were refusals.
    c.below.lendTab("agents");
    c.from({ nswp: "menu", tabPress: "agents-s-1" });
    await flush();
    expect(c.pressed).toEqual([["agents-s-1", undefined]]);
  });

  it("lends nothing to the next page until the client lends it again", async () => {
    const c = client();
    c.below.lendTab("agents");
    c.load();
    c.from({ nswp: "here", at: "/", menu: 1 }, "https://another.example");
    c.from({ nswp: "menu", tabPress: "agents-s-1" }, "https://another.example");
    await flush();
    expect(c.pressed).toEqual([]);
    const before = c.lent().length;
    c.controls.add({ id: "agents-s-2", section: "agents", label: "Another", act: () => {} });
    vi.advanceTimersByTime(LEND_EVERY_MS * 2);
    expect(c.lent().length).toBe(before);
  });

  it("is said again when the tab changes, no oftener than eight times a second, and never twice the same", () => {
    const c = client();
    c.below.lendTab("agents");
    const n = c.lent().length;
    c.controls.add({ id: "agents-s-2", section: "agents", label: "Another session", act: () => {} });
    c.controls.add({ id: "agents-s-3", section: "agents", label: "A third", act: () => {} });
    expect(c.lent().length).toBe(n);
    vi.advanceTimersByTime(LEND_EVERY_MS);
    expect(c.lent().length).toBe(n + 1);
    expect((c.lent().at(-1)!.rows as { id: string }[]).map((r) => r.id)).toContain("agents-s-3");
    c.controls.setTitle("BitPortal");
    vi.advanceTimersByTime(LEND_EVERY_MS * 2);
    expect(c.lent().length).toBe(n + 1);
  });

  it("carries the conversation only where the client says it is the tab's: drawn in the world, sent and suggested back through the client", () => {
    const c = client();
    const w = world();
    const sends: string[] = [];
    c.controls.letters.attach({
      with: "Fix the build",
      lines: () => [{ key: "a1", mine: false, who: "Fix the build", text: "Shall I go on?", at: 100 }],
      ordered: true,
      limit: 8000,
      title: (name) => `${name}, on ThinkPad`,
      suggestion: () => "Run the tests",
      send: async (text) => (sends.push(text), { ok: true, said: "" }),
    });
    c.below.lendTab("agents");
    expect(c.lent().at(-1)).not.toHaveProperty("letters");
    let mine = true;
    c.below.lendTab("agents", { letters: () => mine });
    w.down(c.sent.at(-1));
    expect(w.signals).toContain("open:letters");
    expect(w.controls.view().letters).toMatchObject({ ready: true, with: "Fix the build", title: "Fix the build, on ThinkPad", suggestion: "Run the tests" });
    expect(w.controls.view().letters.lines.map((l) => l.text)).toEqual(["Shall I go on?"]);
    w.controls.letters.send("Yes, go on.");
    w.controls.letters.take();
    for (const p of w.presses()) c.from(p);
    expect(sends).toEqual(["Yes, go on.", "Run the tests"]);
    // Taken through the client's own take: not suggested again.
    expect(c.controls.view().letters.suggestion).toBe("");
    // Not the tab's now: a message for it is refused.
    mine = false;
    c.from({ nswp: "menu", tabPress: "agents-letters", typed: "sneaked in" });
    expect(sends).toEqual(["Yes, go on.", "Run the tests"]);
  });

  it("a message written in the world goes to the conversation it was written for, or nowhere", () => {
    const c = client();
    const w = world();
    const sends: string[] = [];
    const talk = (name: string, key?: string) => c.controls.letters.attach({ with: name, ...(key ? { key } : {}), lines: () => [], send: async (text) => (sends.push(`${name}: ${text}`), { ok: true, said: "" }) });
    talk("Fix the build", "one");
    c.below.lendTab("agents", { letters: () => true });
    w.down(c.sent.at(-1));
    const first = w.controls.letters.about();
    // The client turns to another session of the same name. The world hasn't been told yet: what it sends now was for the first.
    talk("Fix the build", "two");
    w.controls.letters.send("Yes, delete it.");
    c.from(w.presses().at(-1));
    expect(sends).toEqual([]);
    vi.advanceTimersByTime(LEND_EVERY_MS);
    w.down(c.sent.at(-1));
    expect(w.controls.letters.about()).not.toBe(first);
    expect(w.controls.view().letters.said).toBe("Not sent: another conversation is open now.");
    w.controls.letters.send("Wait.");
    c.from(w.presses().at(-1));
    expect(sends).toEqual(["Fix the build: Wait."]);
    // Back at the first: the same one again to the world, so what waited there for it is its own.
    talk("Fix the build", "one");
    vi.advanceTimersByTime(LEND_EVERY_MS);
    w.down(c.sent.at(-1));
    expect(w.controls.letters.about()).toBe(first);
  });

  it("words left for one session wait for it at the world's end, and a press for it is refused while another is lent", () => {
    const c = client();
    const w = world();
    const sends: string[] = [];
    const talk = (key: string) => {
      c.controls.letters.attach({ with: "Fix the build", key, lines: () => [], send: async (text) => (sends.push(`${key}: ${text}`), { ok: true, said: "" }) });
      vi.advanceTimersByTime(LEND_EVERY_MS);
      w.down(c.sent.at(-1));
    };
    c.below.lendTab("agents", { letters: () => true });
    const box = createChatBox(() => "me", w.controls);
    let field = "";
    const look = () => (field = box.turn(readersOf(w.controls, "letters"), field));
    talk("the-first-key");
    const first = (c.lent().at(-1)!.letters as { id: string }).id;
    look();
    field = "yes, but";
    talk("the-second-key");
    expect(look()).toBe("");
    c.from({ nswp: "menu", tabPress: first, typed: "yes, but" });
    expect(sends).toEqual([]);
    talk("the-first-key");
    expect(look()).toBe("yes, but");
    expect((c.lent().at(-1)!.letters as { id: string }).id).toBe(first);
    c.from({ nswp: "menu", tabPress: first, typed: "yes, but" });
    expect(sends).toEqual(["the-first-key: yes, but"]);
    // Only a number tells them apart: the world isn't told the key.
    expect(first).toBe("agents-letters-1");
    expect(JSON.stringify(c.sent)).not.toMatch(/-key/);
  });

  it("another conversation opens the panel only where the visitor pressed for it", async () => {
    const c = client();
    const w = world();
    const talk = (key: string) => {
      c.controls.letters.attach({ with: key, key, lines: () => [], send: async () => ({ ok: true, said: "" }) });
      vi.advanceTimersByTime(LEND_EVERY_MS);
      w.down(c.sent.at(-1));
    };
    const opened = () => w.signals.filter((s) => s === "open:letters").length;
    c.below.lendTab("agents", { letters: () => true });
    talk("one");
    expect(opened()).toBe(1);
    vi.advanceTimersByTime(60_000);
    talk("two");
    expect([opened(), w.controls.view().letters.with]).toEqual([1, "two"]);
    w.controls.run(`${LENT}agents-s-1`);
    await flush();
    talk("one");
    expect(opened()).toBe(2);
  });

  it("an older client gives every conversation one id: its name tells them apart", () => {
    const w = world();
    const say = (name: string) => w.down({ nswp: "menu", clientTab: { id: "agents", label: "BitAgents", rows: [], letters: { id: "agents-letters", with: name, title: name, lead: "", said: "", suggestion: "", limit: 8000, lines: [] } } });
    say("Fix the build");
    const first = w.controls.letters.about();
    say("Fix the build");
    expect(w.controls.letters.about()).toBe(first);
    say("Write the notes");
    expect(w.controls.letters.about()).not.toBe(first);
  });

  it("goes from the world with the client: a client that no longer has the menu takes its tab with it", () => {
    const c = client();
    const w = world();
    c.below.lendTab("agents");
    w.down(c.sent.at(-1));
    expect(w.controls.view().sections.some((s) => s.id === `${LENT}agents`)).toBe(true);
    w.down({ nswp: "menu", has: false });
    expect(w.controls.view().sections.some((s) => s.id === `${LENT}agents`)).toBe(false);
  });
});
