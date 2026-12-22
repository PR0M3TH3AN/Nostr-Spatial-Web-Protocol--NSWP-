import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Fullscreen, Escape and the button at the top (ui/fullscreen.ts). The owner, 2026-11-21: "a little fullscreen
 * button ... at the top center", and in fullscreen "Escape once should not exit full screen. It should pull up the
 * menu. Escape again from the menu should exit full screen." A browser lets a page hold Escape in fullscreen only
 * where the Keyboard Lock API is offered (Chromium); these stand in for a page with and without it.
 */
type Fullscreen = typeof import("../src/ui/fullscreen.js");
let fs: Fullscreen;
let doc: EventTarget & { fullscreenElement: unknown; fullscreenEnabled: boolean; documentElement: { requestFullscreen(): Promise<void> }; exitFullscreen(): Promise<void> };
let locked: string[][];
let lockOffered = true;

const fill = () => {
  doc.fullscreenElement = {};
  doc.dispatchEvent(new Event("fullscreenchange"));
};
const unfill = () => {
  doc.fullscreenElement = null;
  doc.dispatchEvent(new Event("fullscreenchange"));
};

beforeEach(async () => {
  vi.resetModules();
  locked = [];
  doc = Object.assign(new EventTarget(), {
    fullscreenElement: null as unknown,
    fullscreenEnabled: true,
    documentElement: { requestFullscreen: async () => fill() },
    exitFullscreen: async () => unfill(),
  });
  vi.stubGlobal("document", doc);
  vi.stubGlobal("navigator", lockOffered ? { keyboard: { lock: async (keys: string[]) => void locked.push(keys), unlock: () => void locked.push([]) } } : {});
  fs = await import("../src/ui/fullscreen.js");
});
afterEach(() => {
  vi.unstubAllGlobals();
  lockOffered = true;
});

describe("what Escape does", () => {
  it("in fullscreen, where the page holds Escape: the first opens the menu, the next leaves fullscreen", () => {
    expect(fs.escapeDoes({ menuOpen: false, held: true })).toBe("open-menu");
    expect(fs.escapeDoes({ menuOpen: true, held: true })).toBe("leave-fullscreen");
  });

  it("otherwise as before: it closes an open menu, and does nothing to a closed one", () => {
    expect(fs.escapeDoes({ menuOpen: true, held: false })).toBe("close-menu");
    expect(fs.escapeDoes({ menuOpen: false, held: false })).toBe("nothing");
  });
});

describe("holding Escape in fullscreen", () => {
  it("holds it for every visitor while the screen is filled, where the browser lets it, and lets it go after", async () => {
    fs.watchEscape();
    expect(fs.escapeHeld()).toBe(false);
    fill();
    await Promise.resolve();
    await Promise.resolve();
    expect(locked).toEqual([["Escape"]]);
    expect(fs.escapeHeld()).toBe(true);
    unfill();
    expect(fs.escapeHeld()).toBe(false);
    expect(locked.at(-1)).toEqual([]);
  });

  it("says when the browser took the screen back by itself, and not when the page left it", async () => {
    fs.watchEscape();
    const left = vi.fn();
    fs.onBrowserLeftFullscreen(left);
    fill();
    await fs.leaveFullscreen();
    expect(left).not.toHaveBeenCalled();
    fill();
    unfill();
    expect(left).toHaveBeenCalledOnce();
  });
});

describe("one lock for the page: Escape and a game's keys together (holdKeys)", () => {
  const settle = async () => {
    for (let i = 0; i < 3; i++) await Promise.resolve();
  };
  it("asks for Escape and the game's keys in one call while the screen is filled, and Escape alone once they're given back", async () => {
    fs.watchEscape();
    const giveBack = fs.holdKeys(["KeyW", "KeyR"]);
    // Not filled: nothing asked.
    expect(locked).toEqual([]);
    fill();
    await settle();
    expect(locked.at(-1)).toEqual(["Escape", "KeyW", "KeyR"]);
    expect(fs.escapeHeld()).toBe(true);
    expect(fs.keysHeld()).toEqual(["Escape", "KeyW", "KeyR"]);
    giveBack();
    await settle();
    expect(locked.at(-1)).toEqual(["Escape"]);
    expect(fs.escapeHeld()).toBe(true);
    unfill();
    expect(locked.at(-1)).toEqual([]);
    expect(fs.keysHeld()).toEqual([]);
  });

  it("holds a game's keys without Escape where the kit doesn't watch it (a client's own page), and none out of fullscreen", async () => {
    const giveBack = fs.holdKeys(["KeyW"]);
    fill();
    await settle();
    expect(locked).toEqual([["KeyW"]]);
    expect(fs.escapeHeld()).toBe(false);
    unfill();
    expect(locked.at(-1)).toEqual([]);
    giveBack();
    expect(locked).toHaveLength(2);
    expect(fs.canHoldKeys()).toBe(true);
  });
});

describe("holding Escape where the browser won't", () => {
  beforeEach(async () => {
    lockOffered = false;
    vi.resetModules();
    vi.stubGlobal("navigator", {});
    fs = await import("../src/ui/fullscreen.js");
  });

  it("holds nothing, so Escape leaves fullscreen as the browser insists, and the menu is told to come up", async () => {
    fs.watchEscape();
    const left = vi.fn();
    fs.onBrowserLeftFullscreen(left);
    fill();
    await Promise.resolve();
    expect(fs.escapeHeld()).toBe(false);
    unfill();
    expect(left).toHaveBeenCalledOnce();
  });
});

describe("the Full screen button at the top", () => {
  const controls = async () => {
    const { createControls } = await import("../src/ui/model.js");
    return createControls({ title: "A world" });
  };

  /** The device, as a page sees it: a mouse (a desk), or a touch screen only. */
  const device = (pointer: "fine" | "coarse") => vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes(pointer) }));

  it("leaves presses alone in a manual editor even after a fullscreen visit", async () => {
    device("fine");
    vi.stubGlobal("localStorage", { getItem: () => "1", setItem: vi.fn(), removeItem: vi.fn() });
    fs.resumeFullscreen(undefined, "manual");
    fs.resumeFullscreen();
    const c = await controls();
    const toggle = fs.fullscreenAction(c, () => false);
    expect(fs.fullscreenWaiting()).toBe(false);
    expect(doc.fullscreenElement).toBeNull();
    await toggle.act?.();
    expect(doc.fullscreenElement).not.toBeNull();
    await toggle.act?.();
    expect(doc.fullscreenElement).toBeNull();
  });

  it("shows on a desk while the screen isn't filled, hides once it is, and fills it when pressed", async () => {
    device("fine");
    const c = await controls();
    fs.fullscreenAction(c, () => false);
    expect(fs.fullscreenButton.shown()).toBe(true);
    expect(fs.fullscreenButton.label).toBe("Full screen");
    await fs.fullscreenButton.press(c);
    expect(doc.fullscreenElement).not.toBeNull();
    expect(fs.fullscreenButton.shown()).toBe(false);
    // Pressing it keeps a filled screen as what they prefer, as the menu's control does.
    expect(fs.prefersFullscreen()).toBe(true);
  });

  it("isn't on a touch screen: a phone that fills the screen at all keeps it in the menu", async () => {
    device("coarse");
    fs.fullscreenAction(await controls(), () => false);
    expect(fs.fullscreenButton.shown()).toBe(false);
  });

  it("never shows in a headset session, or where this page can't fill the screen", async () => {
    device("fine");
    const c = await controls();
    let presenting = true;
    fs.fullscreenAction(c, () => presenting);
    expect(fs.fullscreenButton.shown()).toBe(false);
    presenting = false;
    doc.fullscreenEnabled = false;
    expect(fs.fullscreenButton.shown()).toBe(false);
  });
});

describe("in a frame: whether this page may fill the screen is read only once it may matter, and once", () => {
  let clock = 0;
  let reads = 0;
  let hear: (e: { source: unknown; data: unknown }) => void = () => {};
  const above = { postMessage: vi.fn() };
  const framedHere = async (o: { throws?: boolean } = {}) => {
    vi.resetModules();
    clock = 0;
    reads = 0;
    vi.stubGlobal("window", { parent: above });
    vi.stubGlobal("location", { pathname: "/", search: "" });
    vi.stubGlobal("performance", { now: () => clock });
    vi.stubGlobal("addEventListener", (type: string, fn: typeof hear) => {
      if (type === "message") hear = fn;
    });
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("fine") }));
    // WebKit reports a permission policy error at every read in a frame that may not fill the screen: counted here.
    Object.defineProperty(doc, "fullscreenEnabled", {
      configurable: true,
      get: () => {
        reads++;
        if (o.throws) throw new Error("Permission policy 'Fullscreen' check failed");
        return false;
      },
    });
    const f = await import("../src/ui/fullscreen.js");
    const { createControls } = await import("../src/ui/model.js");
    f.fullscreenAction(createControls({ title: "A world" }), () => false);
    return f;
  };

  it("under a client that holds the screen: never read; the row is the client's to fill", async () => {
    const f = await framedHere();
    expect(f.fullscreenButton.shown()).toBe(false);
    hear({ source: above, data: { nswp: "screen", holds: true, filled: false } });
    for (let i = 0; i < 11; i++) expect(f.fullscreenButton.shown()).toBe(true);
    clock = 10_000;
    f.fullscreenButton.shown();
    expect(reads).toBe(0);
  });

  it("before the page above has had its say: not read, and the row waits", async () => {
    const f = await framedHere();
    for (let i = 0; i < 11; i++) expect(f.fullscreenButton.shown()).toBe(false);
    expect(reads).toBe(0);
  });

  it("where the page above says nothing (not a client): read once, after it has stayed silent a while", async () => {
    const f = await framedHere();
    const { SCREEN_WAIT_MS } = await import("../src/client-frame.js");
    clock = SCREEN_WAIT_MS;
    for (let i = 0; i < 11; i++) expect(f.fullscreenButton.shown()).toBe(false);
    expect(reads).toBe(1);
  });

  it("a read that throws is taken as 'may not', once, and nothing breaks", async () => {
    const f = await framedHere({ throws: true });
    hear({ source: above, data: { nswp: "screen", holds: false } });
    for (let i = 0; i < 11; i++) expect(f.fullscreenButton.shown()).toBe(false);
    expect(reads).toBe(1);
  });
});

describe("where the button at the top stands", () => {
  // The button with its words is 110 wide, in the middle of the window; the menu's tile begins 56 from its right.
  const at = (wide: number, name: number, tiles = wide - 56) => fs.fullPlace({ from: name, to: tiles, left: wide / 2 - 55, right: wide / 2 + 55, tile: 44, gap: 8 });

  it("is the middle while that is clear of the name and the tiles, with a gap", () => {
    expect(at(1280, 432)).toBe("middle");
    expect(at(768, 321)).toBe("middle");
    expect(at(768, 322)).toBe("beside");
    expect(at(320, 0)).toBe("middle");
  });
  it("is an icon beside the menu's tile where it isn't, and under it where a long name leaves no room there", () => {
    expect([at(390, 222), at(517, 222), at(768, 432)]).toEqual(["beside", "beside", "beside"]);
    expect([at(320, 222), at(390, 316), at(517, 432)]).toEqual(["under", "under", "under"]);
    // The world's own tile beside the menu's takes that much more.
    expect(at(390, 222, 390 - 108)).toBe("beside");
    expect(at(390, 223, 390 - 108)).toBe("under");
  });
});
