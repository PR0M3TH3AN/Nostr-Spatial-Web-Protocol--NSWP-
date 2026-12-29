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
  const inFrame = { postMessage: (word: { nswp?: string; ask?: boolean }) => void (word.nswp === "here" ? (asked.push(word), down.push(word)) : down.push(word)) };
  let loaded = () => {};
  let hear: (e: MessageEvent) => void = () => {};
  /** The page in the frame that is made with the kit, once one is. */
  let page: ((e: unknown) => void) | null = null;
  const above = { postMessage: (word: unknown) => void up.push(structuredClone(word)) };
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
    load: () => loaded(),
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
