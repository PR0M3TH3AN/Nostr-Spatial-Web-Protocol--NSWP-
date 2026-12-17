// The world's picture lost, and back (ui/lost-context.ts; docs/backlog/headset-lost-context.md). No browser here: a
// stand-in canvas and page, enough to say what is shown and when. The trials judge the real screen
// (trials/lost-context.mjs), flat and in a made-up Quest 3.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LOST_SAYS, LOST_STUCK_MS, watchLostContext } from "../src/ui/lost-context.js";

type Bit = { id?: string; type?: string; textContent: string; style: Record<string, string>; children: Bit[]; attrs: Record<string, string>; append(...b: Bit[]): void; remove(): void; setAttribute(k: string, v: string): void; addEventListener(t: string, fn: () => void): void; click(): void; parent: Bit | null };
const made = (): Bit => {
  const clicks: (() => void)[] = [];
  const b: Bit = {
    textContent: "",
    style: {},
    children: [],
    attrs: {},
    parent: null,
    append(...more) {
      for (const m of more) {
        m.parent = b;
        b.children.push(m);
      }
    },
    remove() {
      if (b.parent) b.parent.children = b.parent.children.filter((c) => c !== b);
      b.parent = null;
    },
    setAttribute(k, v) {
      b.attrs[k] = v;
    },
    addEventListener(t, fn) {
      if (t === "click") clicks.push(fn);
    },
    click() {
      for (const fn of clicks) fn();
    },
  };
  return b;
};
let body: Bit;
let reloaded = 0;
const canvas = () => {
  const ears = new Map<string, (() => void)[]>();
  return {
    style: { backgroundColor: "" } as Record<string, string>,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    addEventListener: (t: string, fn: () => void) => void ears.set(t, [...(ears.get(t) ?? []), fn]),
    removeEventListener: (t: string, fn: () => void) => void ears.set(t, (ears.get(t) ?? []).filter((f) => f !== fn)),
    fire: (t: string) => (ears.get(t) ?? []).forEach((fn) => fn()),
  };
};
const veil = () => body.children.find((c) => c.id === "nswp-lost") ?? null;
const words = (b: Bit | null): string[] => (b ? [b.textContent, ...b.children.flatMap(words)].filter(Boolean) : []);

beforeEach(() => {
  vi.useFakeTimers();
  body = made();
  reloaded = 0;
  vi.stubGlobal("document", { body, createElement: () => made() });
  vi.stubGlobal("addEventListener", () => undefined);
  vi.stubGlobal("removeEventListener", () => undefined);
  vi.stubGlobal("location", { reload: () => void reloaded++ });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the world's picture lost", () => {
  it("says so over the world's own colour, not a white page, and goes once the picture is back", async () => {
    const c = canvas();
    const told: string[] = [];
    const sight = watchLostContext(c as unknown as HTMLCanvasElement, { color: () => "#123456", onLost: () => void told.push("lost"), onBack: () => void told.push("back") });
    expect(sight.lost()).toBe(false);
    await expect(sight.back()).resolves.toBeUndefined();
    c.fire("webglcontextlost");
    expect(sight.lost()).toBe(true);
    expect(sight.everLost()).toBe(true);
    expect(c.style.backgroundColor).toBe("#123456");
    expect(veil()?.style.background).toBe("#123456");
    expect(veil()?.attrs.role).toBe("status");
    expect(words(veil())).toEqual([LOST_SAYS.lost]);
    let came = false;
    void sight.back().then(() => void (came = true));
    await Promise.resolve();
    expect(came).toBe(false);
    c.fire("webglcontextrestored");
    await Promise.resolve();
    expect(came).toBe(true);
    expect(sight.lost()).toBe(false);
    expect(sight.everLost()).toBe(true);
    expect(veil()).toBeNull();
    expect(c.style.backgroundColor).toBe("");
    expect(told).toEqual(["lost", "back"]);
  });

  it("keeps its words quiet while something over it says the same, its colour shown; says them again after, and over it once stuck", () => {
    const c = canvas();
    const sight = watchLostContext(c as unknown as HTMLCanvasElement, { color: () => "#0a0b0c" });
    sight.hush(true);
    c.fire("webglcontextlost");
    const said = () => veil()!.children[0]!;
    expect(said().style.visibility).toBe("hidden");
    expect(veil()?.style.background).toBe("#0a0b0c");
    sight.hush(false);
    expect(said().style.visibility).toBe("visible");
    sight.hush(true);
    expect(said().style.visibility).toBe("hidden");
    // Not coming back by itself: said, with the reload, over what waits on it.
    vi.advanceTimersByTime(LOST_STUCK_MS);
    expect(said().style.visibility).toBe("visible");
    expect(said().textContent).toBe(LOST_SAYS.stuck);
    expect(Number(veil()!.style.zIndex)).toBeGreaterThan(50);
  });

  it("still lost after a while: says it couldn't come back by itself, and offers a reload", () => {
    const c = canvas();
    watchLostContext(c as unknown as HTMLCanvasElement);
    c.fire("webglcontextlost");
    vi.advanceTimersByTime(LOST_STUCK_MS - 1);
    expect(words(veil())).toEqual([LOST_SAYS.lost]);
    vi.advanceTimersByTime(1);
    expect(words(veil())).toEqual([LOST_SAYS.stuck, LOST_SAYS.reload]);
    const again = veil()!.children.find((b) => b.id === "nswp-lost-reload")!;
    expect(again.style.pointerEvents).toBe("auto");
    again.click();
    expect(reloaded).toBe(1);
  });

  it("back before the reload is offered: none is, and a second loss starts again", () => {
    const c = canvas();
    const sight = watchLostContext(c as unknown as HTMLCanvasElement);
    c.fire("webglcontextlost");
    c.fire("webglcontextrestored");
    vi.advanceTimersByTime(LOST_STUCK_MS * 2);
    expect(veil()).toBeNull();
    c.fire("webglcontextlost");
    expect(words(veil())).toEqual([LOST_SAYS.lost]);
    sight.dispose();
    expect(veil()).toBeNull();
    c.fire("webglcontextlost");
    expect(veil()).toBeNull();
  });
});
