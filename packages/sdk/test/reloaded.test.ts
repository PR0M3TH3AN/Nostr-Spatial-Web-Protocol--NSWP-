import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { markReloaded, RELOADED_KEY, RELOADED_SEC, takeReloaded } from "../src/reloaded.js";
import { freshAction } from "../src/ui/fresh.js";
import type { Controls, UiAction } from "../src/ui/model.js";

const store = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const T = 1_800_000_000;
const refused = { getItem() { throw new Error("refused"); }, setItem() { throw new Error("refused"); }, removeItem() { throw new Error("refused"); } };

describe("the mark the page around leaves when it was refreshed", () => {
  it("fits the page it names, once, while it is fresh", () => {
    const s = store();
    expect(markReloaded("/", { storage: s, now: () => T })).toBe(true);
    expect(takeReloaded("/", { storage: s, now: () => T + RELOADED_SEC })).toBe(true);
    expect(takeReloaded("/", { storage: s, now: () => T + RELOADED_SEC })).toBe(false);
  });

  it("for another page, too old, from the future or not a mark: nothing, and gone all the same", () => {
    const wrong: [string, string][] = [
      ["another page", JSON.stringify({ at: T, path: "/other/" })],
      ["too old", JSON.stringify({ at: T - RELOADED_SEC - 1, path: "/" })],
      ["from the future", JSON.stringify({ at: T + 3600, path: "/" })],
      ["no time", JSON.stringify({ path: "/" })],
      ["not JSON", "yes"],
      ["null", "null"],
    ];
    for (const [name, mark] of wrong) {
      const s = store();
      s.setItem(RELOADED_KEY, mark);
      expect([name, takeReloaded("/", { storage: s, now: () => T }), s.getItem(RELOADED_KEY)]).toEqual([name, false, null]);
    }
  });

  it("where storage is refused or missing, is no mark, and nothing throws", () => {
    for (const storage of [refused, null]) expect([markReloaded("/", { storage }), takeReloaded("/", { storage })]).toEqual([false, false]);
  });
});

describe("a world's own page, as it starts", () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());
  /** A page at `path`, in a frame or not, that the browser says was loaded in the ordinary way. */
  const page = (path: string, framed: boolean, storage: unknown) => {
    const window = {} as { parent: unknown };
    window.parent = framed ? {} : window;
    vi.stubGlobal("window", window);
    vi.stubGlobal("location", { pathname: path });
    vi.stubGlobal("sessionStorage", storage);
    return import("../src/stay.js");
  };

  it("takes the mark before anyone asks, and whoever asks hears the same: the place, the room, the terminals", async () => {
    const s = store();
    s.setItem("nswp:stood:/", JSON.stringify({ x: 1.5, z: -1.5, yaw: 0, headset: false, at: Math.floor(Date.now() / 1000) }));
    markReloaded("/", { storage: s });
    const { wasRefreshed, createStay } = await page("/", true, s);
    expect(s.getItem(RELOADED_KEY)).toBeNull();
    expect([wasRefreshed(), wasRefreshed(), wasRefreshed()]).toEqual([true, true, true]);
    expect(createStay().before).toMatchObject({ x: 1.5, z: -1.5 });
    // The next page in that frame is an arrival.
    vi.resetModules();
    const next = await page("/", true, s);
    expect([next.wasRefreshed(), next.createStay().before]).toEqual([false, null]);
  });

  it("reached instead of the page it was for, arrives as anyone does, and leaves nothing for the next", async () => {
    const s = store();
    markReloaded("/", { storage: s });
    expect((await page("/elsewhere/", true, s)).wasRefreshed()).toBe(false);
    vi.resetModules();
    expect((await page("/", true, s)).wasRefreshed()).toBe(false);
  });

  it("the page around, loading a part of the kit late, leaves the mark for the frame", async () => {
    const s = store();
    markReloaded("/", { storage: s });
    expect((await page("/shell/", false, s)).wasRefreshed()).toBe(false);
    expect(s.getItem(RELOADED_KEY)).not.toBeNull();
    vi.resetModules();
    expect((await page("/", true, s)).wasRefreshed()).toBe(true);
  });

  it("starts where storage is refused, and with no mark", async () => {
    expect((await page("/", true, refused)).wasRefreshed()).toBe(false);
    vi.resetModules();
    expect((await page("/", true, store())).wasRefreshed()).toBe(false);
  });
});

describe("what the refresh row asks before it loads the page again (`prepare`)", () => {
  const reload = vi.fn();
  /** They come back to the tab. */
  let back = () => {};
  beforeEach(() => {
    reload.mockClear();
    back = () => {};
    vi.stubGlobal("document", { hidden: false, visibilityState: "visible", activeElement: null, querySelector: () => ({ content: "a".repeat(32) }), addEventListener: (_: string, f: () => void) => (back = f), removeEventListener() {} });
    vi.stubGlobal("addEventListener", () => {});
    vi.stubGlobal("setInterval", () => 0);
    vi.stubGlobal("location", { href: "https://world.example/", pathname: "/", reload });
    vi.stubGlobal("fetch", async (url: string) => (url === "/nswp-build.json" ? Response.json({ build: "b".repeat(32) }) : new Response("<!doctype html>", { headers: { "content-type": "text/html" } })));
  });
  afterEach(() => vi.unstubAllGlobals());
  const row = (prepare: (how: { manual: boolean }) => Promise<boolean | string>) => {
    const said: string[] = [];
    const items = new Map<string, UiAction>();
    const controls = { moving: () => "casual", view: () => ({ chat: { company: false } }), say: (line: string) => said.push(line), signal() {}, add: (...a: UiAction[]) => a.forEach((x) => items.set(x.id, x)) } as unknown as Controls;
    const bar = freshAction(controls, { prepare });
    const item = items.get("refresh-world")!;
    return { said, bar: () => bar.act(), press: () => item.act(), label: () => (item.label as () => string)() };
  };

  it("is told that a person pressed, and may wait as long as it needs: nothing is loaded again meanwhile", async () => {
    let answer!: (go: boolean) => void;
    const prepare = vi.fn(() => new Promise<boolean>((done) => (answer = done)));
    const r = row(prepare);
    r.press();
    expect(prepare).not.toHaveBeenCalled();
    r.press();
    await vi.waitFor(() => expect(prepare).toHaveBeenCalledWith({ manual: true }));
    expect(r.label()).toBe("Checking world…");
    // Pressed again while it waits: nothing more.
    r.press();
    r.press();
    await new Promise((done) => setTimeout(done, 20));
    expect([prepare.mock.calls.length, reload.mock.calls.length]).toEqual([1, 0]);
    answer(true);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  });

  it("the bar's key and Help's row are one question: either asks, either goes on, and left alone it ends", async () => {
    for (const [first, second] of [["bar", "press"], ["press", "bar"], ["bar", "bar"]] as const) {
      const prepare = vi.fn(async () => false);
      const r = row(prepare);
      r[first]();
      expect(r.label()).toBe("Refresh now");
      r[second]();
      await vi.waitFor(() => expect(prepare).toHaveBeenCalledTimes(1));
    }
    const prepare = vi.fn(async () => false);
    const r = row(prepare);
    const clock = vi.spyOn(Date, "now");
    try {
      const t = Date.now();
      clock.mockReturnValue(t);
      r.bar();
      clock.mockReturnValue(t + 20_000);
      expect(r.label()).toBe("Refresh World");
      r.bar();
      await new Promise((done) => setTimeout(done, 20));
      expect(prepare).not.toHaveBeenCalled();
      expect(r.said.filter((line) => line.startsWith("Refresh now?"))).toHaveLength(2);
    } finally {
      clock.mockRestore();
    }
  });

  it("answering no keeps the page open, and says so", async () => {
    const r = row(async () => false);
    r.press();
    r.press();
    await vi.waitFor(() => expect(r.said.at(-1)).toMatch(/^World kept open/));
    expect([reload.mock.calls.length, r.label()]).toEqual([0, "Refresh World"]);
  });

  it("answering in words keeps it open and says those, or nothing where they are empty", async () => {
    const own = row(async () => "Still here.");
    own.press();
    own.press();
    await vi.waitFor(() => expect(own.said.at(-1)).toBe("Still here."));
    const none = row(async () => "");
    none.press();
    none.press();
    await vi.waitFor(() => expect(none.label()).toBe("Checking world…"));
    await vi.waitFor(() => expect(none.label()).toBe("Refresh World"));
    expect(none.said.filter((line) => !/^(Refresh now|World update)/.test(line))).toEqual([]);
    expect(reload).not.toHaveBeenCalled();
  });

  it("is told that it happens by itself, where nobody pressed", async () => {
    const prepare = vi.fn(async () => true);
    const r = row(prepare);
    // Found while they look at the page: told only. Then they come back to it with nothing in hand.
    await vi.waitFor(() => expect(r.said).toHaveLength(1));
    expect(prepare).not.toHaveBeenCalled();
    back();
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(prepare.mock.calls).toEqual([[{ manual: false }]]);
  });
});
