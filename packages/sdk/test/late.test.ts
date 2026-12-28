import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { askAgain, importedAddress, onceQuiet, QUIET } from "../src/late.js";

// A load as a build writes it: its text holds the built address. What it gives is up to the test.
const written = <T>(give: () => Promise<T>, text = '()=>import("../chunks/later-ABC.js")'): (() => Promise<T>) => Object.assign(() => give(), { toString: () => text });

describe("a file loaded when it is wanted, asked for again (askAgain)", () => {
  it("asks plainly first, and under a new address each time after a failure", async () => {
    const asked: string[] = [];
    let good = false;
    const load = askAgain(
      written(async () => {
        asked.push("plain");
        throw new Error("offline");
      }),
      "https://world.test/walk/main.js",
      async (a) => {
        asked.push(a);
        if (!good) throw new Error("offline");
        return "there";
      },
    );
    await expect(load()).rejects.toThrow("offline");
    await expect(load()).rejects.toThrow("offline");
    good = true;
    expect(await load()).toBe("there");
    expect(asked).toEqual(["plain", "https://world.test/chunks/later-ABC.js?again=2", "https://world.test/chunks/later-ABC.js?again=3"]);
  });

  it("asks the plain way while nothing has failed, and where no address can be read", async () => {
    let plain = 0;
    const never = async () => {
      throw new Error("not this way");
    };
    const well = askAgain(written(async () => ++plain), "https://world.test/main.js", never);
    await well();
    expect(await well()).toBe(2);
    const other = askAgain(
      written(async () => {
        plain++;
        throw new Error("offline");
      }, "() => other()"),
      "https://world.test/",
      never,
    );
    await other().catch(() => {});
    await expect(other()).rejects.toThrow("offline");
    expect(plain).toBe(4);
  });

  it("reads the address as a build and as the source write it, and makes none up", () => {
    expect(importedAddress('()=>import("./chunks/later_H7DM.js")')).toBe("./chunks/later_H7DM.js");
    expect(importedAddress("() => import('./later.js')")).toBe("./later.js");
    expect(importedAddress("() => __vite_ssr_dynamic_import__(x)")).toBeNull();
  });
});

describe("what waits until the place stands still (onceQuiet)", () => {
  let page: { readyState: string; visibilityState: string };
  let frame: number;
  const LONG = QUIET.restMs + QUIET.lookMs * 2;
  /** Time goes by, drawing at 20 pictures a second. */
  const pass = async (ms: number, drawing = true) => {
    for (let t = 0; t < ms; t += 50) {
      if (drawing) frame++;
      await vi.advanceTimersByTimeAsync(50);
    }
  };
  const frames = () => frame;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    page = { readyState: "complete", visibilityState: "visible" };
    frame = 0;
    vi.stubGlobal("document", page);
    vi.stubGlobal("window", {});
  });
  afterEach(async () => {
    // What still waits has its turn before the next test: they share one row.
    page.visibilityState = "visible";
    await pass(LONG * 2);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  it("runs once the page has loaded and has drawn a while, and once", async () => {
    page.readyState = "interactive";
    const run = vi.fn();
    onceQuiet(run, { frames });
    await pass(LONG * 2);
    expect(run).not.toHaveBeenCalled();
    page.readyState = "complete";
    await pass(QUIET.restMs - 100);
    expect(run).not.toHaveBeenCalled();
    await pass(LONG);
    expect(run).toHaveBeenCalledTimes(1);
    await pass(LONG);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("waits while nothing is drawn, and while the page is out of sight", async () => {
    const run = vi.fn();
    onceQuiet(run, { frames });
    await pass(LONG * 2, false);
    expect(run).not.toHaveBeenCalled();
    page.visibilityState = "hidden";
    await pass(LONG);
    expect(run).not.toHaveBeenCalled();
    page.visibilityState = "visible";
    await pass(LONG);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("waits for a page that says itself when it is ready, also where that goes wrong", async () => {
    let ready!: () => void;
    let broken!: (e: Error) => void;
    const [a, b] = [vi.fn(), vi.fn()];
    onceQuiet(a, { frames, after: new Promise<void>((ok) => (ready = ok)) });
    onceQuiet(b, { frames, after: new Promise<void>((_ok, no) => (broken = no)) });
    await pass(LONG);
    expect([a.mock.calls.length, b.mock.calls.length]).toEqual([0, 0]);
    ready();
    await pass(LONG);
    expect([a.mock.calls.length, b.mock.calls.length]).toEqual([1, 0]);
    broken(new Error("no ground"));
    await pass(LONG);
    expect(b).toHaveBeenCalledTimes(1);
  });

  it("with no rest first, where somebody would miss it", async () => {
    const [soon, later] = [vi.fn(), vi.fn()];
    onceQuiet(later, { frames });
    onceQuiet(soon, { frames, soon: true });
    await pass(QUIET.restMs);
    expect([soon.mock.calls.length, later.mock.calls.length]).toEqual([1, 0]);
  });

  it("one at a time, and one that fails holds up none after it", async () => {
    const order: string[] = [];
    let done!: () => void;
    onceQuiet(() => (order.push("a"), new Promise<void>((ok) => (done = ok))), { frames });
    onceQuiet(() => (order.push("b"), Promise.reject(new Error("offline"))), { frames });
    onceQuiet(() => void order.push("c"), { frames });
    await pass(LONG);
    expect(order).toEqual(["a"]);
    done();
    await pass(QUIET.apartMs * 3);
    expect(order).toEqual(["a", "b", "c"]);
  });

  it("called off, it never runs", async () => {
    const run = vi.fn();
    const off = onceQuiet(run, { frames });
    await pass(LONG / 2);
    off();
    await pass(LONG * 2);
    expect(run).not.toHaveBeenCalled();
  });
});
