import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createControls } from "../src/ui/model.js";
import { portBelow } from "../src/ui/port-below.js";

/**
 * A place keeps its menu where the page before it in the frame loaded without a word (protocol/02-doors.md, "The client
 * has the menu"; found by BitPortal, 2026-12-29, where a page that didn't load came up on the second try). Both real ends
 * of the port, with the words between the two pages carried by hand, in the order they were said.
 */
const WORLD = "https://gallery.example";
const CLIENT = "https://client.example";
const timers = { toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance"] as const };
beforeEach(() => {
  vi.useFakeTimers({ toFake: [...timers.toFake] });
  vi.resetModules();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** The client's page, with a frame in it. What is said waits in `up` and `down` until it is carried. */
function client() {
  const up: unknown[] = [];
  const down: unknown[] = [];
  const asked: unknown[] = [];
  /** What the page in the frame said of itself, by kind: `here`, and each whole description. */
  const saidUp: string[] = [];
  const inFrame = { postMessage: (word: { nswp?: string; ask?: boolean }) => void (word.nswp === "here" ? (asked.push(word), down.push(word)) : down.push(word)) };
  let loaded = () => {};
  let hear: (e: MessageEvent) => void = () => {};
  /** The page in the frame that is made with the kit, once one is. */
  let page: ((e: unknown) => void) | null = null;
  const above = {
    postMessage(word: { nswp?: string; again?: boolean; world?: unknown }) {
      if (word.nswp === "here") saidUp.push(word.again ? "here again" : "here");
      if (word.world) saidUp.push("world");
      up.push(structuredClone(word));
    },
  };
  const state = { readyState: "loading" };
  const below = portBelow({ contentWindow: inFrame, addEventListener: (_: string, fn: () => void) => void (loaded = fn), removeEventListener: () => {}, focus: () => {} } as unknown as HTMLIFrameElement, {
    controls: createControls({ title: "The client" }),
    origin: CLIENT,
    settings: () => ({}),
    hear: { addEventListener: (_t, fn) => void (hear = fn), removeEventListener: () => {} },
  });
  const carry = () => {
    while (up.length || down.length) {
      for (const data of up.splice(0)) hear({ source: inFrame, origin: WORLD, data } as unknown as MessageEvent);
      for (const data of down.splice(0)) page?.({ source: above, origin: CLIENT, data });
    }
  };
  return {
    below,
    asked,
    saidUp,
    load() {
      state.readyState = "complete";
      loaded();
    },
    /** The client asks, whether or not it has a reason to. */
    ask: () => void down.push({ nswp: "here", ask: true }),
    /** The page in the frame goes to another address of its own without a load, and says so. */
    moved: (at: string) => above.postMessage({ nswp: "here", at, menu: 1, again: true } as never),
    title: () => below.world?.title,
    /** Said and carried, and what waits a moment said too. */
    async settle(ms = 200) {
      await Promise.resolve();
      carry();
      await vi.advanceTimersByTimeAsync(ms);
      carry();
    },
    /** The next page in the frame isn't made with the kit: nobody there hears a word. */
    silent: () => void (page = null),
    /** A world on the kit begins in the frame: its files run, and its `here` is said. */
    async world(title = "The Gallery") {
      vi.stubGlobal("window", { parent: above, addEventListener: () => {}, removeEventListener: () => {} });
      vi.stubGlobal("location", { pathname: "/", search: "" });
      state.readyState = "loading";
      vi.stubGlobal("document", state);
      vi.stubGlobal("addEventListener", (type: string, fn: (e: unknown) => void) => void (type === "message" && (page = fn)));
      // A page's first files run in one turn, and its `here` goes after them all. Here each is loaded in a turn of its own.
      const after: (() => void)[] = [];
      vi.stubGlobal("queueMicrotask", (fn: () => void) => void after.push(fn));
      const { portAbove } = await import("../src/menu-above.js");
      const { createControls: controlsOf } = await import("../src/ui/model.js");
      const controls = controlsOf({ title });
      controls.add({ id: "room-join", section: "room", label: "Join the room", act: () => {} });
      const port = portAbove(controls);
      for (const fn of after) fn();
      return { port, controls };
    },
  };
}

it("a page that loaded without a word, and then a world: its own load doesn't cost it its menu", async () => {
  const c = client();
  c.load();
  const { port } = await c.world();
  await c.settle();
  expect(c.below.world?.title).toBe("The Gallery");
  c.load();
  // Let go at once, as after any load it can't place: a name never stands over a page that may be another.
  expect([c.below.speaks, c.below.world]).toEqual([false, null]);
  await c.settle();
  expect([c.below.speaks, c.below.origin, c.below.world?.title]).toEqual([true, WORLD, "The Gallery"]);
  expect(c.below.world?.sections.flatMap((s) => s.rows.map((r) => r.id))).toContain("room-join");
  expect(port.has).toBe(true);
  port.dispose();
});

it("an ordinary arrival isn't asked", async () => {
  const c = client();
  const { port } = await c.world();
  await c.settle();
  c.load();
  await c.settle();
  expect(c.asked).toEqual([]);
  expect(c.below.world?.title).toBe("The Gallery");
  port.dispose();
});

it("a page that says nothing after a world has no menu, though it is asked", async () => {
  const c = client();
  const { port } = await c.world();
  await c.settle();
  c.load();
  port.dispose();
  c.silent();
  c.load();
  await c.settle(1000);
  expect(c.asked).toEqual([{ nswp: "here", ask: true }]);
  expect([c.below.speaks, c.below.world]).toEqual([false, null]);
});

it("a world whose load was told before its word keeps the menu it has when it answers", async () => {
  const c = client();
  const { port } = await c.world();
  c.load();
  const drawn: (string | undefined)[] = [];
  await c.settle();
  c.below.port.subscribe(() => void drawn.push(c.below.world?.title));
  await c.settle(1000);
  expect(c.below.world?.title).toBe("The Gallery");
  expect(drawn.every((title) => title === "The Gallery")).toBe(true);
  // And the next page's load still ends it.
  port.dispose();
  c.silent();
  c.load();
  await c.settle(1000);
  expect(c.below.speaks).toBe(false);
});

/** Every title the client's menu has had from here on, as it changes. */
const titles = (c: ReturnType<typeof client>) => {
  const seen: (string | undefined)[] = [];
  c.below.port.subscribe(() => void seen.push(c.title()));
  return seen;
};

it("`again` with no load since keeps what the client has; the same word after a load brings all of it back", async () => {
  const c = client();
  c.load();
  const { port } = await c.world();
  await c.settle();
  // Without a question: another address of its own, and nothing goes for a moment.
  const kept = titles(c);
  c.moved("/other");
  await c.settle();
  expect(kept.length).toBeGreaterThan(0);
  expect(kept.every((title) => title === "The Gallery")).toBe(true);
  // Its load: let go of, asked, and whole again.
  c.load();
  expect(c.title()).toBeUndefined();
  await c.settle();
  expect(c.title()).toBe("The Gallery");
  // And once more without a question, after the answer.
  const after = titles(c);
  c.moved("/third");
  await c.settle();
  expect(after.length).toBeGreaterThan(0);
  expect(after.every((title) => title === "The Gallery")).toBe(true);
  port.dispose();
});

it("a page that moves between the load and the question's coming is whole again all the same", async () => {
  const c = client();
  c.load();
  const { port } = await c.world();
  await c.settle();
  c.load();
  // Said before the question is carried to it: the client, having let go, takes it as a first `here`.
  c.moved("/other");
  await c.settle();
  expect([c.below.speaks, c.title()]).toEqual([true, "The Gallery"]);
  port.dispose();
});

it("answers once, and not before its own load, however often it is asked", async () => {
  const c = client();
  const { port } = await c.world();
  await c.settle();
  c.saidUp.length = 0;
  for (let i = 0; i < 20; i++) c.ask();
  await c.settle(1000);
  expect(c.saidUp).toEqual([]);
  c.load();
  for (let i = 0; i < 20; i++) c.ask();
  await c.settle(1000);
  for (let i = 0; i < 20; i++) c.ask();
  await c.settle(1000);
  expect(c.saidUp).toEqual(["here again", "world"]);
  expect(c.title()).toBe("The Gallery");
  port.dispose();
});
