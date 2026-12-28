import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { portAbove, type MenuAbove } from "../src/menu-above.js";
import { keepMenu } from "../src/menu-keeper.js";
import { resetSettings } from "../src/settings.js";
import type { Hud } from "../src/ui/hud.js";
import { coverMayHaveChanged, edgesCovered, onCoverChange, watchCover } from "../src/ui/bar-cover.js";
import { createControls } from "../src/ui/model.js";
import { portBelow } from "../src/ui/port-below.js";
import { keepSheet } from "../src/ui/sheet-box.js";

/**
 * The view clear of the menu (docs/plans/the-clients-menu.md, section 15; `covers`). Where its client draws the
 * menu, a world is told what of its view the menu covers, and answers the two calls a world's own menu has
 * (`cover()`, `bounds()`) from that. The pages are stand-ins; the words between them are the kit's own.
 */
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

const NONE = { top: 0, bottom: 0, left: 0, right: 0 };
const HAS = { nswp: "menu", has: true, v: 1, settings: {} };

describe("a world whose client has the menu", () => {
  /** A world 1000 by 600, and the page above it. */
  const world = () => {
    const controls = createControls({ title: "The Gallery" });
    let hear: ((word: unknown) => void) | null = null;
    const above = portAbove(controls, { view: () => ({ w: 1000, h: 600 }), above: { framed: () => true, sinceHere: () => 0, say: () => {}, hear: (fn) => void (hear = fn) } });
    return { above, from: (word: unknown) => hear?.(word) };
  };

  it("knows nothing is covered until it is told", () => {
    const { above, from } = world();
    expect(above.menu.cover()).toEqual(NONE);
    expect(above.menu.bounds()).toEqual([]);
    from(HAS);
    expect(above.menu.cover()).toEqual(NONE);
    expect(above.menu.bounds()).toEqual([]);
  });

  it("answers what its client said: the edges for what is always there, a box for each part", () => {
    const { above, from } = world();
    from(HAS);
    from({ nswp: "menu", covers: { top: 48, bottom: 64, left: 0, right: 0 } });
    expect(above.menu.cover()).toEqual({ top: 48, bottom: 64, left: 0, right: 0 });
    expect(above.menu.bounds()).toEqual([
      { x: 0, y: 0, width: 1000, height: 48 },
      { x: 0, y: 536, width: 1000, height: 64 },
    ]);
  });

  it("is told of the sheet as a box, and never as an edge: a view moved clear of the edges stays still", () => {
    const { above, from } = world();
    from(HAS);
    from({ nswp: "menu", covers: { top: 48, bottom: 64, left: 0, right: 0 } });
    const before = above.menu.cover();
    from({ nswp: "menu", covers: { top: 48, bottom: 64, left: 0, right: 0, sheet: { x: 110, y: 100, width: 780, height: 420 } } });
    expect(above.menu.cover()).toEqual(before);
    expect(above.menu.bounds()).toContainEqual({ x: 110, y: 100, width: 780, height: 420 });
    from({ nswp: "menu", covers: { top: 48, bottom: 64, left: 0, right: 0 } });
    expect(above.menu.cover()).toEqual(before);
    expect(above.menu.bounds()).toHaveLength(2);
  });

  it("is told of a bar at a side too", () => {
    const { above, from } = world();
    from(HAS);
    from({ nswp: "menu", covers: { top: 0, bottom: 0, left: 72, right: 30 } });
    expect(above.menu.cover()).toEqual({ top: 0, bottom: 0, left: 72, right: 30 });
    expect(above.menu.bounds()).toEqual([
      { x: 0, y: 0, width: 72, height: 600 },
      { x: 970, y: 0, width: 30, height: 600 },
    ]);
  });

  it("reads more of a side than the view has as the whole side, and a sheet as what of it is over the view", () => {
    const { above, from } = world();
    from(HAS);
    from({ nswp: "menu", covers: { top: 5000, bottom: 64, left: 0, right: 8192, sheet: { x: 900, y: 500, width: 780, height: 420 } } });
    expect(above.menu.cover()).toEqual({ top: 600, bottom: 64, left: 0, right: 1000 });
    expect(above.menu.bounds()).toContainEqual({ x: 900, y: 500, width: 100, height: 100 });
  });

  it("takes nothing of it from a page that hasn't said it has the menu, and nothing that is not the word", () => {
    const { above, from } = world();
    from({ nswp: "menu", covers: { top: 48, bottom: 64, left: 0, right: 0 } });
    expect(above.menu.cover()).toEqual(NONE);
    from(HAS);
    for (const covers of [{ top: 48, bottom: 64 }, { top: -1, bottom: 0, left: 0, right: 0 }, { top: 9000, bottom: 0, left: 0, right: 0 }, { top: 1.5, bottom: 0, left: 0, right: 0 }, 64, "all of it"]) from({ nswp: "menu", covers });
    expect(above.menu.cover()).toEqual(NONE);
  });

  it("forgets it when its client no longer has the menu", () => {
    const { above, from } = world();
    from(HAS);
    from({ nswp: "menu", covers: { top: 48, bottom: 64, left: 0, right: 0 } });
    from({ nswp: "menu", has: false });
    expect(above.menu.cover()).toEqual(NONE);
    expect(above.menu.bounds()).toEqual([]);
    // And a client that takes it up again has said nothing yet.
    from(HAS);
    expect(above.menu.cover()).toEqual(NONE);
  });
});

describe("the kept menu answers the same two calls, whoever draws", () => {
  const make = (has: boolean) => {
    const controls = createControls({ title: "The Gallery" });
    const above: MenuAbove = {
      ready: Promise.resolve(has),
      has,
      onChange: () => () => {},
      menu: { open: false, setOpen: () => {}, cover: () => ({ top: 48, bottom: 64, left: 0, right: 0 }), bounds: () => [{ x: 0, y: 0, width: 1000, height: 48 }] },
      dispose: () => {},
    };
    const own = { open: false, setOpen: () => {}, setHidden: () => {}, remove: () => {}, cover: () => ({ top: 40, bottom: 56, left: 0, right: 0 }), bounds: () => [{ x: 0, y: 544, width: 1000, height: 56 }] } as unknown as Hud;
    return keepMenu(controls, above, () => own);
  };

  it("from the world's own menu where the world draws it", async () => {
    const menu = make(false);
    await menu.ready;
    expect(menu.cover()).toEqual({ top: 40, bottom: 56, left: 0, right: 0 });
    expect(menu.bounds()).toEqual([{ x: 0, y: 544, width: 1000, height: 56 }]);
  });

  it("from the client's word where the client draws it", async () => {
    const menu = make(true);
    await menu.ready;
    expect(menu.cover()).toEqual({ top: 48, bottom: 64, left: 0, right: 0 });
    expect(menu.bounds()).toEqual([{ x: 0, y: 0, width: 1000, height: 48 }]);
  });

  it("and nothing while hidden, as in a headset session, whoever draws", async () => {
    for (const has of [false, true]) {
      const menu = make(has);
      await menu.ready;
      menu.setHidden(true);
      expect(menu.cover()).toEqual(NONE);
      expect(menu.bounds()).toEqual([]);
      menu.setHidden(false);
      expect(menu.cover().bottom).toBeGreaterThan(0);
    }
  });
});

describe("any world's own code reads what the menu covers from its controls (`controls.cover()`, games-with-items step 6)", () => {
  it("is told by the kept menu, whoever draws, a moment after a change; and hears of each change once", async () => {
    for (const has of [false, true]) {
      const controls = createControls({ title: "The Gallery" });
      const above: MenuAbove = {
        ready: Promise.resolve(has),
        has,
        onChange: () => () => {},
        menu: { open: false, setOpen: () => {}, cover: () => ({ top: 48, bottom: 64, left: 0, right: 0 }), bounds: () => [] },
        dispose: () => {},
      };
      const own = { open: false, setOpen: () => {}, setHidden: () => {}, remove: () => {}, cover: () => ({ top: 40, bottom: 56, left: 0, right: 0 }), bounds: () => [] } as unknown as Hud;
      const heard: unknown[] = [];
      controls.onCover((c) => void heard.push(c));
      expect(controls.cover()).toEqual(NONE);
      const menu = keepMenu(controls, above, () => own);
      await menu.ready;
      await vi.advanceTimersByTimeAsync(100);
      const said = has ? { top: 48, bottom: 64, left: 0, right: 0 } : { top: 40, bottom: 56, left: 0, right: 0 };
      expect(controls.cover()).toEqual(said);
      // A change to the controls that leaves the bars as they were: measured again, and nothing heard.
      controls.add({ id: "a-thing", section: "play", label: "A thing", act: () => {} });
      await vi.advanceTimersByTimeAsync(100);
      expect(heard).toEqual([said]);
      // Hidden, as in a headset: nothing covered, and that heard.
      menu.setHidden(true);
      await vi.advanceTimersByTimeAsync(100);
      expect(controls.cover()).toEqual(NONE);
      expect(heard).toEqual([said, NONE]);
      menu.remove();
    }
  });

  it("keeps whole pixels, and nothing that isn't a number", () => {
    const controls = createControls({ title: "The Gallery" });
    controls.setCover({ top: 40.4, bottom: -3, left: Number.NaN, right: 12 } as never);
    expect(controls.cover()).toEqual({ top: 40, bottom: 0, left: 0, right: 12 });
  });
});

describe("a bar that isn't laid out yet", () => {
  /** A part's box as `getBoundingClientRect` gives it: from the top left, all zeros for one that isn't laid out. */
  const box = (top = 0, height = 0, width = height ? 300 : 0) => ({ top, bottom: top + height, width, height });

  it("covers nothing, and neither does a mark; laid out, each covers what it did", () => {
    // Read as a place, a bar with no size was at the view's top, and so covered all of a phone's 844.
    expect(edgesCovered(box(), box(), 844)).toEqual(NONE);
    expect(edgesCovered(box(12, 44), box(), 844)).toEqual({ ...NONE, top: 56 });
    expect(edgesCovered(box(), box(770, 62), 844)).toEqual({ ...NONE, bottom: 74 });
    expect(edgesCovered(box(12.4, 44), box(770.4, 62), 844)).toEqual({ top: 56, bottom: 74, left: 0, right: 0 });
    // Slid out past the view's foot: nothing, never less than nothing.
    expect(edgesCovered(box(12, 44), box(860, 62), 844).bottom).toBe(0);
  });

  it("is told to the world's own page as soon as it is laid out, with nothing else changing", async () => {
    const controls = createControls({ title: "The Gallery" });
    const above: MenuAbove = { ready: Promise.resolve(false), has: false, onChange: () => () => {}, menu: { open: false, setOpen: () => {}, cover: () => NONE, bounds: () => [] }, dispose: () => {} };
    let bar = box();
    const own = { open: false, setOpen: () => {}, setHidden: () => {}, remove: () => {}, cover: () => edgesCovered(box(12, 44), bar, 844), bounds: () => [] } as unknown as Hud;
    const heard: number[] = [];
    controls.onCover((c) => void heard.push(c.bottom));
    const menu = keepMenu(controls, above, () => own);
    await menu.ready;
    await vi.advanceTimersByTimeAsync(1000);
    expect(heard).toEqual([0]);
    bar = box(770, 62);
    coverMayHaveChanged(own);
    await vi.advanceTimersByTimeAsync(100);
    expect(heard).toEqual([0, 74]);
    // Put away: nothing more is told.
    menu.remove();
    bar = box(700, 132);
    coverMayHaveChanged(own);
    await vi.advanceTimersByTimeAsync(100);
    expect(heard).toEqual([0, 74]);
  });

  it("is told once it is back, though it went and came between two drawn frames and was measured in between", () => {
    // As a browser does it: at a drawn frame, whatever hasn't the size it was last reported with; at first, none.
    const drawn: (() => void)[] = [];
    vi.stubGlobal("ResizeObserver", class {
      last = new Map<{ high: number }, number>();
      constructor(fn: () => void) {
        drawn.push(() => {
          const changed = [...this.last].filter(([part, was]) => part.high !== was);
          for (const [part] of changed) this.last.set(part, part.high);
          if (changed.length) fn();
        });
      }
      observe(part: { high: number }) { this.last.set(part, 0); }
      unobserve(part: { high: number }) { this.last.delete(part); }
      disconnect() { this.last.clear(); }
    });
    try {
      const frame = () => drawn.forEach((fn) => fn());
      const [menu, bar] = [{}, { high: 62 }];
      let told = 0;
      onCoverChange(menu, () => void told++);
      const watch = watchCover(menu, [bar as unknown as Element]);
      frame();
      frame();
      expect(told).toBe(1);
      bar.high = 0;
      watch.unsized(bar as unknown as Element);
      bar.high = 62;
      frame();
      expect(told).toBe(2);
      // Away for longer, and measured often: nothing is told until it is back, and then once.
      bar.high = 0;
      frame();
      expect(told).toBe(3);
      for (let i = 0; i < 5; i++) (watch.unsized(bar as unknown as Element), frame());
      expect(told).toBe(3);
      bar.high = 62;
      frame();
      frame();
      expect(told).toBe(4);
      watch.stop();
      bar.high = 80;
      frame();
      expect(told).toBe(4);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("is passed on in a world as its client says it, with nothing else changing there", async () => {
    const controls = createControls({ title: "The Gallery" });
    let hear: ((word: unknown) => void) | null = null;
    const above = portAbove(controls, { view: () => ({ w: 390, h: 844 }), above: { framed: () => true, sinceHere: () => 0, say: () => {}, hear: (fn) => void (hear = fn) } });
    const from = (word: unknown) => hear?.(word);
    const heard: number[] = [];
    controls.onCover((c) => void heard.push(c.bottom));
    from(HAS);
    const menu = keepMenu(controls, above, () => ({ remove: () => {} }) as unknown as Hud);
    await menu.ready;
    from({ nswp: "menu", covers: { top: 56, bottom: 0, left: 0, right: 0 } });
    await vi.advanceTimersByTimeAsync(1000);
    expect(heard).toEqual([0]);
    from({ nswp: "menu", covers: { top: 56, bottom: 74, left: 0, right: 0 } });
    await vi.advanceTimersByTimeAsync(100);
    expect(heard).toEqual([0, 74]);
    menu.remove();
    above.dispose();
  });
});

describe("a client says what its menu covers of the frame", () => {
  const WORLD = "https://gallery.example";
  /**
   * A client's page 1200 by 800 with the world's frame in it, and a menu that covers 48 at the top of the page and
   * 64 at the bottom. `at` is where the frame is in the page; `scaled` is how much this page has scaled it.
   */
  const client = (o: { at?: { left: number; top: number; width: number; height: number }; scaled?: number } = {}) => {
    const at = o.at ?? { left: 0, top: 0, width: 1200, height: 800 };
    const scaled = o.scaled ?? 1;
    const controls = createControls({ title: "The client" });
    const sent: Record<string, unknown>[] = [];
    const win = { postMessage: (word: Record<string, unknown>) => void sent.push(word) };
    const frame = {
      contentWindow: win,
      addEventListener: () => {},
      removeEventListener: () => {},
      focus: () => {},
      offsetWidth: at.width / scaled,
      getBoundingClientRect: () => ({ left: at.left, top: at.top, right: at.left + at.width, bottom: at.top + at.height, width: at.width, height: at.height }),
    } as unknown as HTMLIFrameElement;
    let onMessage: (e: MessageEvent) => void = () => {};
    let time = 1000;
    const below = portBelow(frame, { controls, origin: "https://client.example", view: () => ({ w: 1200, h: 800 }), now: () => time, hear: { addEventListener: (_t, fn) => void (onMessage = fn), removeEventListener: () => {} } });
    const covered = { top: 48, bottom: 64 };
    const sheet = { box: null as null | { x: number; y: number; width: number; height: number }, moving: false };
    const menu = { pressKey: () => {}, cover: () => ({ ...covered, left: 0, right: 0 }) };
    keepSheet(menu, () => ({ ...sheet }));
    const here = () => onMessage({ data: { nswp: "here", at: "/", menu: 1 }, origin: WORLD, source: win } as unknown as MessageEvent);
    const pass = (ms: number) => { time += ms; vi.advanceTimersByTime(ms); };
    return { below, controls, menu, covered, sheet, here, pass, covers: () => sent.filter((w) => w.covers !== undefined).map((w) => w.covers) };
  };

  it("with its answer that it has the menu: how far the menu reaches into the frame from each edge", () => {
    const c = client();
    c.below.attach(c.menu);
    c.here();
    expect(c.covers()).toEqual([{ top: 48, bottom: 64, left: 0, right: 0 }]);
  });

  it("says nothing of it where no menu is mounted, or the menu can't say what it covers", () => {
    const c = client();
    c.here();
    c.pass(1000);
    expect(c.covers()).toEqual([]);
    c.below.attach({ pressKey: () => {} });
    c.pass(1000);
    expect(c.covers()).toEqual([]);
  });

  it("says it once a menu is mounted, where the world came up first", () => {
    const c = client();
    c.here();
    c.below.attach(c.menu);
    c.pass(60);
    expect(c.covers()).toEqual([{ top: 48, bottom: 64, left: 0, right: 0 }]);
  });

  it("says it again as its bar is laid out, with nothing else changing; and not for a menu it no longer has", () => {
    const c = client();
    c.covered.bottom = 0;
    c.below.attach(c.menu);
    c.here();
    c.pass(1000);
    expect(c.covers()).toEqual([{ top: 48, bottom: 0, left: 0, right: 0 }]);
    c.covered.bottom = 64;
    coverMayHaveChanged(c.menu);
    c.pass(60);
    expect(c.covers()).toEqual([{ top: 48, bottom: 0, left: 0, right: 0 }, { top: 48, bottom: 64, left: 0, right: 0 }]);
    c.below.attach(null);
    c.pass(200);
    coverMayHaveChanged(c.menu);
    c.pass(200);
    expect(c.covers()).toHaveLength(2);
  });

  it("measures from the frame's own edges: a frame set in from the page's is covered by less", () => {
    // The frame starts 30 down and ends 20 above the foot of the page, and is 100 in from each side.
    const c = client({ at: { left: 100, top: 30, width: 1000, height: 750 } });
    c.below.attach(c.menu);
    c.here();
    expect(c.covers()).toEqual([{ top: 18, bottom: 44, left: 0, right: 0 }]);
  });

  it("a frame clear of the menu is covered by nothing, and is told so", () => {
    const c = client({ at: { left: 100, top: 60, width: 1000, height: 660 } });
    c.below.attach(c.menu);
    c.here();
    expect(c.covers()).toEqual([NONE]);
  });

  it("in pixels of the world's own page: a frame shown at half size is told twice the pixels", () => {
    const c = client({ scaled: 0.5 });
    c.below.attach(c.menu);
    c.here();
    expect(c.covers()).toEqual([{ top: 96, bottom: 128, left: 0, right: 0 }]);
  });

  it("nothing crosses while nothing changes", () => {
    const c = client();
    c.below.attach(c.menu);
    c.here();
    // Settings change, the menu comes and goes with no sheet over the frame, the window says it was resized.
    c.controls.setTheme({ scale: 1 }, true);
    c.pass(400);
    c.below.port.signal("menuOpen");
    c.pass(400);
    c.below.port.signal("menuClose");
    c.pass(400);
    expect(c.covers()).toHaveLength(1);
  });

  it("says it again when a number changes, and only then", () => {
    const c = client();
    c.below.attach(c.menu);
    c.here();
    c.covered.bottom = 80;
    c.controls.setTheme({ scale: 1 }, true);
    c.pass(200);
    expect(c.covers()).toEqual([{ top: 48, bottom: 64, left: 0, right: 0 }, { top: 48, bottom: 80, left: 0, right: 0 }]);
  });

  it("no oftener than eight times a second", () => {
    const c = client();
    c.below.attach(c.menu);
    c.here();
    // The bar grows a pixel every 10 ms for a second: a hundred changes.
    for (let i = 0; i < 100; i++) {
      c.covered.bottom++;
      c.controls.setTheme({ scale: 1 }, true);
      c.pass(10);
    }
    c.pass(500);
    const said = c.covers();
    expect(said.length).toBeLessThanOrEqual(1 + 8 + 1);
    // And the last one said is where it came to rest.
    expect(said.at(-1)).toEqual({ top: 48, bottom: 164, left: 0, right: 0 });
  });

  it("the sheet, while it is up: as its box in the frame, and gone again when it goes", () => {
    const c = client({ at: { left: 100, top: 0, width: 1000, height: 800 } });
    c.below.attach(c.menu);
    c.here();
    c.sheet.box = { x: 210, y: 150, width: 780, height: 500 };
    c.below.port.signal("menuOpen");
    c.pass(200);
    expect(c.covers().at(-1)).toEqual({ top: 48, bottom: 64, left: 0, right: 0, sheet: { x: 110, y: 150, width: 780, height: 500 } });
    c.sheet.box = null;
    c.below.port.signal("menuClose");
    c.pass(200);
    expect(c.covers().at(-1)).toEqual({ top: 48, bottom: 64, left: 0, right: 0 });
    expect(c.covers()).toHaveLength(3);
  });

  it("a sheet on its way is not said until it has come to rest, and then once", () => {
    const c = client();
    c.below.attach(c.menu);
    c.here();
    c.sheet.box = { x: 210, y: 700, width: 780, height: 500 };
    c.sheet.moving = true;
    c.below.port.signal("menuOpen");
    for (let i = 0; i < 4; i++) {
      c.pass(100);
      c.sheet.box = { x: 210, y: 700 - (i + 1) * 100, width: 780, height: 500 };
    }
    expect(c.covers()).toHaveLength(1);
    c.sheet.box = { x: 210, y: 150, width: 780, height: 500 };
    c.sheet.moving = false;
    c.pass(300);
    expect(c.covers()).toHaveLength(2);
    expect(c.covers().at(-1)).toEqual({ top: 48, bottom: 64, left: 0, right: 0, sheet: { x: 210, y: 150, width: 780, height: 500 } });
  });

  it("only as much of the sheet as is over the frame", () => {
    const c = client({ at: { left: 400, top: 200, width: 600, height: 400 } });
    c.below.attach(c.menu);
    c.here();
    c.sheet.box = { x: 210, y: 150, width: 780, height: 500 };
    c.below.port.signal("menuOpen");
    c.pass(200);
    expect(c.covers().at(-1)).toEqual({ ...NONE, sheet: { x: 0, y: 0, width: 590, height: 400 } });
  });

  it("a new page in the frame is told afresh, though nothing changed", () => {
    const c = client();
    c.below.attach(c.menu);
    c.here();
    c.here();
    expect(c.covers()).toHaveLength(2);
  });
});
