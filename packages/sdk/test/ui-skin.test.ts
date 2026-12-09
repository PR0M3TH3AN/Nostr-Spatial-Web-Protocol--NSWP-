import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { currentSettings, arriveWith, resetSettings } from "../src/settings.js";
import { createControls } from "../src/ui/model.js";
import { ownLookOn, resetOwnLook, setOwnLook } from "../src/ui/own-look.js";
import { portBelow, LOOK_FADE_MS, type MenuBelowOptions } from "../src/ui/port-below.js";
import { CORNER_ROUNDNESS, ICON_WEIGHT, PIECE_SELECTORS, skinCss, skinnable, skinOf } from "../src/ui/skin.js";
import { contrastRatio, DEFAULT_THEME, LOOK_CONTRAST } from "../src/ui/theme.js";
import { layBar, drawBar, type Measure } from "../src/menu-drawing.js";

/**
 * A world's skin, drawn by the kit (protocol/11-the-visitors-console.md, "A world's skin";
 * docs/plans/worlds-skin-their-ui.md): the controls' levels and looks, the flat HUD's variables, the headset's canvas,
 * the visitor's own look in every world (D2), and a client drawing a framed world's skin.
 */
const kept = new Map<string, string>();
beforeEach(() => {
  vi.useFakeTimers();
  kept.clear();
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
  resetSettings();
  resetOwnLook();
});
afterEach(() => {
  vi.useRealTimers();
  delete (globalThis as { localStorage?: unknown }).localStorage;
  resetSettings();
  resetOwnLook();
});

const SKIN = { hud: "restyled", skin: { accent: "#ffb347", corners: "square", type: "mono", icons: "bold", bar: "top", size: 1.1, pieces: { console: { glass: "#f2f0e8", ink: "#202020" } } } };

describe("controls drawn from a world's skin", () => {
  it("draws a world with no skin as it always was: full, no looks, the bar below", () => {
    const controls = createControls({ title: "Plain" });
    const v = controls.view();
    expect(v.hud).toBe("full");
    expect(v.looks).toEqual({ whole: {}, pieces: {} });
    expect(v.barTop).toBe(false);
    expect(skinCss(v.looks, v.theme)).toBe("");
  });

  it("restyled: the whole look and each piece's own, the accent as the world's colour, the bar on top", () => {
    const controls = createControls({ title: "Skinned", ui: SKIN });
    const v = controls.view();
    expect(v.hud).toBe("restyled");
    expect(v.barTop).toBe(true);
    expect(v.theme.accent).toBe("#ffb347");
    expect(v.looks.whole).toMatchObject({ corners: "square", type: "mono", icons: "bold", size: 1.1 });
    expect(v.looks.pieces.console).toEqual({ glass: "#f2f0e8", ink: "#202020" });
    const css = skinCss(v.looks, v.theme);
    expect(css).toContain(":host {");
    expect(css).toContain(`--r: ${CORNER_ROUNDNESS.square}`);
    expect(css).toContain(`--icon-w: ${ICON_WEIGHT.bold}`);
    expect(css).toContain("--font: ui-monospace");
    // The size is the HUD's to multiply into `--s` on the host, so the visitor's own size is never lost.
    expect(css).not.toContain("--s:");
    expect(css).toContain(`:is(${PIECE_SELECTORS.console}) { --glass: 242, 240, 232; --ink: 32, 32, 32`);
  });

  it("full: only colours, even where the skin says more", () => {
    const controls = createControls({ title: "Full", ui: { ...SKIN, hud: "full" } });
    const v = controls.view();
    expect(v.looks.whole).toEqual({});
    expect(v.looks.pieces.console).toEqual({ glass: "#f2f0e8", ink: "#202020" });
    expect(v.barTop).toBe(false);
  });

  it("own: only the mark, in the world's corner, once the world means an action; the bar until then (D1)", () => {
    const controls = createControls({ title: "Own", ui: { hud: "own", mark: { corner: "bottom-left", dim: 0.5 } } });
    expect(controls.hud).toBe("restyled");
    expect(controls.view().presence).toBe("full");
    const means = controls.means([{ meaning: "use", says: "Use" }]);
    expect(controls.hud).toBe("own");
    expect(controls.view()).toMatchObject({ hud: "own", presence: "quiet", corner: "bottom-left", skin: { mark: { dim: 0.5 } } });
    means.done();
    expect(controls.hud).toBe("restyled");
  });

  it("tells the world's maker once, in the console, where own means nothing after a few seconds", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    createControls({ title: "Own", ui: { hud: "own" } });
    vi.advanceTimersByTime(4100);
    expect(warn.mock.calls.filter((c) => String(c[0]).includes('ui.hud is "own"'))).toHaveLength(1);
    warn.mockRestore();
  });

  it("setSkin draws afresh and tells whoever draws; a bad skin is cleaned to none", () => {
    const controls = createControls({ title: "Later" });
    let told = 0;
    controls.subscribe(() => void told++);
    controls.setSkin(SKIN);
    expect(told).toBeGreaterThan(0);
    expect(controls.view().barTop).toBe(true);
    controls.setSkin({ hud: "loud", skin: { corners: 7 } });
    expect(controls.view()).toMatchObject({ hud: "full", looks: { whole: {}, pieces: {} } });
  });

  it("openMenu is a signal whoever draws the menu hears", () => {
    const controls = createControls({ title: "Buttons" });
    const heard: string[] = [];
    controls.onSignal((n) => void heard.push(n));
    controls.openMenu();
    expect(heard).toEqual(["openMenu"]);
  });

  it("keeps the visitor's own colours over the skin's, its corners and type still drawn", () => {
    const controls = createControls({ title: "Mine", ui: SKIN });
    controls.setTheme({ accent: "#7fd1ff" }, true);
    const v = controls.view();
    expect(v.theme.accent).toBe("#7fd1ff");
    expect(v.looks.pieces.console).toBeUndefined();
    expect(v.looks.whole.corners).toBe("square");
  });
});

describe("the flat HUD's corners", () => {
  it("are each length times the skin's roundness; a picture's 50%, inherit and 0 stay", () => {
    expect(skinnable(".a { border-radius: 20px 0 10px 4.5px; }")).toBe(".a { border-radius: calc(20px * var(--r, 1)) 0 calc(10px * var(--r, 1)) calc(4.5px * var(--r, 1)); }");
    expect(skinnable(".b { border-top-left-radius: 8px }")).toBe(".b { border-top-left-radius: calc(8px * var(--r, 1)) }");
    expect(skinnable(".face { border-radius: 50%; } .c { border-radius: inherit; } .d { border-radius: 0px; }")).toBe(".face { border-radius: 50%; } .c { border-radius: inherit; } .d { border-radius: 0px; }");
    expect(skinnable(".e { padding: 12px; }")).toBe(".e { padding: 12px; }");
  });
});

describe("the visitor's own look in every world (D2)", () => {
  it("drops the skin and the world's colours while on, and draws them again when off", () => {
    const controls = createControls({ title: "Skinned", ui: SKIN });
    setOwnLook(true);
    let v = controls.view();
    expect(v.looks).toEqual({ whole: {}, pieces: {} });
    expect(v.barTop).toBe(false);
    expect(v.theme.accent).toBe(DEFAULT_THEME.accent);
    setOwnLook(false);
    v = controls.view();
    expect(v.theme.accent).toBe("#ffb347");
    expect(v.barTop).toBe(true);
  });

  it("is a row in Look, and only on travels", async () => {
    const controls = createControls({ title: "Row" });
    const row = () => controls.view().sections.find((s) => s.id === "look")!.items.find((a) => a.id === "look-own")!;
    expect(row().label).toBe("Use BitPortal's look in every world: off");
    controls.run("look-own");
    await vi.runAllTimersAsync();
    expect(ownLookOn()).toBe(true);
    expect(row()).toMatchObject({ label: "Use BitPortal's look in every world: on", on: true });
    expect(currentSettings()).toMatchObject({ ownLook: true });
    controls.run("look-own");
    await vi.runAllTimersAsync();
    expect(currentSettings().ownLook).toBeUndefined();
  });

  it("comes on with a link, which can never take it away", () => {
    arriveWith({ ownLook: true });
    expect(ownLookOn()).toBe(true);
    resetOwnLook();
    arriveWith({ ownLook: false });
    // Kept from before, on this device: a link's false is not even read.
    expect(ownLookOn()).toBe(true);
  });
});

describe("a skin's colours on a piece", () => {
  it("are kept readable on the glass they stand on", () => {
    const controls = createControls({ title: "Faint", ui: { hud: "restyled", skin: { pieces: { panels: { glass: "#f4f4f4", ink: "#e0e0e0", accent: "#ffee00" } } } } });
    const v = controls.view();
    const one = skinOf(v.looks, "panels", v.theme);
    expect(contrastRatio(one.colours.ink!, "#f4f4f4")).toBeGreaterThanOrEqual(LOOK_CONTRAST.ink);
    expect(contrastRatio(one.colours.accent!, "#f4f4f4")).toBeGreaterThanOrEqual(LOOK_CONTRAST.accent);
  });
});

describe("the headset's bar drawn from the skin", () => {
  const measure: Measure = (text, font) => ({ width: text.length * Number.parseFloat(font.split(" ")[1]!) * 0.55 });
  const record = () => {
    const radii: number[][] = [];
    const fonts: string[] = [];
    const widths: number[] = [];
    const g = new Proxy(
      {},
      {
        get: (t: Record<string, unknown>, k: string) => {
          if (k === "roundRect") return (_x: number, _y: number, _w: number, _h: number, r: number[]) => void radii.push([...r]);
          if (k === "measureText") return (s: string) => ({ width: s.length * 7 });
          if (k in t) return t[k];
          return () => {};
        },
        set: (t: Record<string, unknown>, k: string, v: unknown) => {
          if (k === "font") fonts.push(String(v));
          if (k === "lineWidth") widths.push(Number(v));
          t[k] = v;
          return true;
        },
      },
    ) as unknown as CanvasRenderingContext2D;
    return { g, radii, fonts, widths };
  };

  it("square corners, its type, and heavier icon lines; round and the kit's type with no skin", () => {
    // The icons' paths: a stand-in where node has no canvas.
    vi.stubGlobal("Path2D", class {});
    const draw = (ui?: unknown) => {
      const controls = createControls({ title: "Bar", ...(ui ? { ui } : {}) });
      controls.add({ id: "jump", section: "play", label: "Join", icon: "room", hotbar: true, act: () => {} });
      const view = controls.view();
      const r = record();
      drawBar(r.g, view, layBar(view, { measure }), { scale: 1 });
      return r;
    };
    const plain = draw();
    const skinned = draw({ hud: "restyled", skin: { corners: "square", type: "serif", icons: "bold" } });
    expect(plain.radii.some((r) => r.some((n) => n > 0))).toBe(true);
    expect(skinned.radii.every((r) => r.every((n) => n === 0))).toBe(true);
    expect(skinned.fonts.some((f) => f.includes("Georgia") || f.includes("serif"))).toBe(true);
    expect(plain.fonts.some((f) => f.includes("serif") && !f.includes("sans"))).toBe(false);
    // A world's type at least semi-bold in a headset, where thin strokes lose their contrast; the kit's own as it was.
    expect(skinned.fonts.filter((f) => !f.includes("monospace")).every((f) => Number(f.split(" ")[0]) >= 600)).toBe(true);
    expect(plain.fonts.some((f) => f.startsWith("500 "))).toBe(true);
    expect(Math.max(...skinned.widths)).toBeGreaterThan(Math.max(...plain.widths));
    vi.unstubAllGlobals();
  });
});

describe("a client drawing a framed world's skin", () => {
  const WORLD = "https://cathedral.example";
  const LOOK = { nswp: "look", accent: "#ff8fb1", ink: "#f4eef8", glass: "#140a12", warn: "#ff7566" };
  const make = (more: Partial<MenuBelowOptions> = {}) => {
    const controls = createControls({ title: "The client" });
    const win = { postMessage: () => {} };
    const frame = { contentWindow: win, addEventListener: () => {}, removeEventListener: () => {}, focus: () => {} } as unknown as HTMLIFrameElement;
    let onMessage: (e: MessageEvent) => void = () => {};
    const below = portBelow(frame, { controls, origin: "https://client.example", hear: { addEventListener: (_t, fn) => void (onMessage = fn), removeEventListener: () => {} }, ...more });
    const from = (data: unknown) => onMessage({ data, origin: WORLD, source: win } as MessageEvent);
    from({ nswp: "here", at: "/", menu: 1 });
    return { controls, below, from };
  };

  it("draws the client's bar in the world's skin, with hud as the world drew it, and lets it go on leaving", () => {
    const c = make();
    c.from({ ...LOOK, ui: { hud: "own", skin: { corners: "soft", accent: "#000001" } } });
    vi.advanceTimersByTime(LOOK_FADE_MS * 2);
    // As the world drew it: own, though this client means nothing of its own.
    expect(c.controls.view()).toMatchObject({ hud: "own", presence: "quiet", looks: { whole: { corners: "soft" } } });
    // The colours are the look word's, faded in; the skin's own accent is not drawn over them.
    expect(c.controls.theme.accent).toBe(LOOK.accent);
    c.below.dispose();
    expect(c.controls.view()).toMatchObject({ hud: "full", looks: { whole: {}, pieces: {} } });
  });
});
