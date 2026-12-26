/**
 * The page a door sends this one to never comes (docs/backlog/stopped-on-the-way-out.md): stopped, an empty answer, or
 * none. The visitor is told so and let go on, by every way out, and a page still on its way is never called off.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GO_UNANSWERED_S, portal } from "../src/index.js";

const AIRLOCK = "https://airlock.example/go/";
const DEST = { url: "https://grove.example/" };

describe("a way out whose page never comes", () => {
  let page: EventTarget;
  let navigation: EventTarget;
  let shown: { visibilityState: string };
  let assign: ReturnType<typeof vi.fn>;
  /** The browser's own part: each way out is a navigation with a signal, stopped by aborting it. */
  let going: AbortController[];
  const stubs = (withNavigation: boolean) => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("document", shown);
    vi.stubGlobal("addEventListener", page.addEventListener.bind(page));
    vi.stubGlobal("removeEventListener", page.removeEventListener.bind(page));
    vi.stubGlobal("navigation", withNavigation ? navigation : undefined);
    vi.stubGlobal("location", { href: "https://here.example/", origin: "https://here.example", pathname: "/", hostname: "here.example", hash: "", search: "", assign });
  };
  beforeEach(() => {
    vi.useFakeTimers();
    page = new EventTarget();
    navigation = new EventTarget();
    shown = { visibilityState: "visible" };
    going = [];
    assign = vi.fn((to: string) => {
      // A browser that is going somewhere new calls off what it was doing first.
      going.at(-1)?.abort();
      const c = new AbortController();
      going.push(c);
      navigation.dispatchEvent(Object.assign(new Event("navigate"), { destination: { url: new URL(to).href }, signal: c.signal }));
    });
    stubs(true);
  });
  afterEach(() => {
    page.dispatchEvent(new Event("pagehide"));
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const leave = async (way: Promise<unknown>) => {
    await vi.advanceTimersByTimeAsync(0);
    await way;
  };

  it("says so once this page has been in view as long as an unanswering browser gets, by every way out", async () => {
    for (const way of [
      (stayed: () => void) => portal.go(DEST, { airlock: AIRLOCK, stayed }),
      (stayed: () => void) => portal.home({ airlock: AIRLOCK, stayed }),
      (stayed: () => void) => portal.doors({ airlock: AIRLOCK, stayed }),
      (stayed: () => void) => portal.ask("agents", { airlock: AIRLOCK, stayed }),
    ]) {
      const stayed = vi.fn();
      await leave(way(stayed));
      await vi.advanceTimersByTimeAsync(GO_UNANSWERED_S * 1000 - 500);
      expect(stayed).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1000);
      expect(stayed).toHaveBeenCalledTimes(1);
      expect(stayed).toHaveBeenCalledWith("unanswered");
      await vi.advanceTimersByTimeAsync(GO_UNANSWERED_S * 2000);
      expect(stayed).toHaveBeenCalledTimes(1);
    }
    expect(assign).toHaveBeenCalledTimes(4);
    // Nothing of ours called one off: each was only given up by the browser for the next.
    expect(going.at(-1)!.signal.aborted).toBe(false);
  });

  it("counts only time in view", async () => {
    const stayed = vi.fn();
    await leave(portal.go(DEST, { airlock: AIRLOCK, stayed }));
    shown.visibilityState = "hidden";
    await vi.advanceTimersByTimeAsync(GO_UNANSWERED_S * 3000);
    expect(stayed).not.toHaveBeenCalled();
    shown.visibilityState = "visible";
    await vi.advanceTimersByTimeAsync(GO_UNANSWERED_S * 1000 + 250);
    expect(stayed).toHaveBeenCalledTimes(1);
  });

  it("hears Stop within a moment, where the browser says", async () => {
    const stayed = vi.fn();
    await leave(portal.go(DEST, { airlock: AIRLOCK, stayed }));
    await vi.advanceTimersByTimeAsync(1000);
    going.at(-1)!.abort();
    await vi.advanceTimersByTimeAsync(300);
    expect(stayed).toHaveBeenCalledWith("unanswered");
  });

  it("still lets them go on in a browser that can't say it was stopped", async () => {
    stubs(false);
    const stayed = vi.fn();
    await leave(portal.go(DEST, { airlock: AIRLOCK, stayed }));
    await vi.advanceTimersByTimeAsync(GO_UNANSWERED_S * 1000 + 250);
    expect(stayed).toHaveBeenCalledTimes(1);
  });

  it("says nothing once the page has gone, though its navigation ends as it goes", async () => {
    const stayed = vi.fn();
    await leave(portal.go(DEST, { airlock: AIRLOCK, stayed }));
    going.at(-1)!.abort();
    page.dispatchEvent(new Event("pagehide"));
    await vi.advanceTimersByTimeAsync(GO_UNANSWERED_S * 2000);
    expect(stayed).not.toHaveBeenCalled();
  });

  it("another way out taken meanwhile is the one that counts", async () => {
    const first = vi.fn();
    const second = vi.fn();
    await leave(portal.go(DEST, { airlock: AIRLOCK, stayed: first }));
    await vi.advanceTimersByTimeAsync(3000);
    await leave(portal.home({ airlock: AIRLOCK, stayed: second }));
    await vi.advanceTimersByTimeAsync(GO_UNANSWERED_S * 1000 + 250);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  describe("in a frame, said to the page above (protocol/02-doors.md, \"The world is leaving\")", () => {
    /** What was said up, and how often the address had been set by then. */
    let said: [unknown, number][];
    beforeEach(() => {
      stubs(true);
      said = [];
      vi.stubGlobal("window", { parent: { postMessage: (word: unknown) => void said.push([word, assign.mock.calls.length]) } });
    });
    const LEAVING = { nswp: "leaving", going: true };
    const STAYED = { nswp: "leaving", going: false };

    it("goes just before the address is set, by a door and by the ways home, and says nothing else", async () => {
      await portal.go(DEST, { airlock: AIRLOCK });
      expect(said).toEqual([[LEAVING, 0]]);
      await portal.home({ airlock: AIRLOCK });
      await portal.doors({ airlock: AIRLOCK });
      await portal.ask("look", { airlock: AIRLOCK });
      // Another way out taken instead is only said again: nobody stayed between.
      expect(said).toEqual([0, 1, 2, 3].map((n) => [LEAVING, n]));
    });

    it("is taken back when they press Stop, and when no page comes, once", async () => {
      await portal.go(DEST, { airlock: AIRLOCK });
      going.at(-1)!.abort();
      await vi.advanceTimersByTimeAsync(300);
      expect(said.map(([word]) => word)).toEqual([LEAVING, STAYED]);
      await portal.home({ airlock: AIRLOCK });
      await vi.advanceTimersByTimeAsync(GO_UNANSWERED_S * 3000);
      expect(said.map(([word]) => word)).toEqual([LEAVING, STAYED, LEAVING, STAYED]);
    });

    it("isn't taken back by a page that goes", async () => {
      await portal.go(DEST, { airlock: AIRLOCK });
      page.dispatchEvent(new Event("pagehide"));
      await vi.advanceTimersByTimeAsync(GO_UNANSWERED_S * 3000);
      expect(said.map(([word]) => word)).toEqual([LEAVING]);
    });

    it("isn't said by a page of its own", async () => {
      const own: Record<string, unknown> = { postMessage: (word: unknown) => void said.push([word, 0]) };
      own.parent = own;
      vi.stubGlobal("window", own);
      await portal.go(DEST, { airlock: AIRLOCK });
      expect(assign).toHaveBeenCalledTimes(1);
      expect(said).toEqual([]);
    });
  });
});
