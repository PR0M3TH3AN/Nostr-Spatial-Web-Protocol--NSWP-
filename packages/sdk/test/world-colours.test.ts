import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetSettings } from "../src/settings.js";
import { createControls } from "../src/ui/model.js";
import { LOOK_FADE_MS, LOOK_WAIT_MS, portBelow, type MenuBelowOptions } from "../src/ui/port-below.js";
import { coloursFromLook, contrastRatio, DEFAULT_THEME, LOOK_CONTRAST } from "../src/ui/theme.js";

/**
 * The client's bar in the colours of the world it shows (protocol/02-doors.md, "A client that keeps the screen";
 * docs/backlog/client-bar-in-the-worlds-colours.md): the world's `{ nswp: "look" }`, kept readable, drawn by the
 * client under the visitor's own choice. The frame and its page are stand-ins.
 */
const WORLD = "https://cathedral.example";
const PINK = { nswp: "look", accent: "#ff8fb1", ink: "#f4eef8", glass: "#140a12", warn: "#ff7566" };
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

describe("a world's look word, as a client's colours", () => {
  it("takes the four six-digit colours and nothing else, or refuses the word whole", () => {
    expect(coloursFromLook({ ...PINK, font: "serif", accent: "#FF8FB1" })).toEqual({ accent: "#ff8fb1", ink: "#f4eef8", glass: "#140a12", warn: "#ff7566" });
    for (const bad of [null, "look", {}, { ...PINK, ink: undefined }, { ...PINK, accent: "#f8b" }, { ...PINK, glass: "black" }, { ...PINK, warn: "#ff7566; x" }]) expect(coloursFromLook(bad), JSON.stringify(bad)).toBeNull();
  });

  it("keeps text readable on the glass: too dark an accent is lightened, too pale an ink on pale glass darkened", () => {
    const dark = coloursFromLook({ ...PINK, accent: "#1a0a30", warn: "#300000", ink: "#202020" })!;
    expect(contrastRatio(dark.accent, dark.glass)).toBeGreaterThanOrEqual(LOOK_CONTRAST.accent);
    expect(contrastRatio(dark.warn, dark.glass)).toBeGreaterThanOrEqual(LOOK_CONTRAST.warn);
    expect(contrastRatio(dark.ink, dark.glass)).toBeGreaterThanOrEqual(LOOK_CONTRAST.ink);
    // Moved toward white on dark glass, and only as far as it needs: still the world's hue, not white.
    expect(dark.accent).not.toBe("#ffffff");
    const pale = coloursFromLook({ ...PINK, glass: "#f2f3f6", ink: "#eeeeee" })!;
    expect(contrastRatio(pale.ink, pale.glass)).toBeGreaterThanOrEqual(LOOK_CONTRAST.ink);
    // Readable already: kept as said.
    expect(coloursFromLook(PINK)!.accent).toBe("#ff8fb1");
  });
});

const make = (more: Partial<MenuBelowOptions> = {}) => {
  const controls = createControls({ title: "The client" });
  const win = { postMessage: () => {} };
  const frameFns = new Map<string, () => void>();
  const frame = { contentWindow: win, addEventListener: (t: string, fn: () => void) => void frameFns.set(t, fn), removeEventListener: (t: string) => void frameFns.delete(t), focus: () => {} } as unknown as HTMLIFrameElement;
  let onMessage: (e: MessageEvent) => void = () => {};
  const below = portBelow(frame, { controls, origin: "https://client.example", hear: { addEventListener: (_t, fn) => void (onMessage = fn), removeEventListener: () => {} }, ...more });
  const from = (data: unknown, origin = WORLD, source: unknown = win) => onMessage({ data, origin, source } as MessageEvent);
  const here = (origin = WORLD, menu = 1) => from({ nswp: "here", at: "/", ...(menu ? { menu } : {}) }, origin);
  return { controls, below, from, here, load: () => frameFns.get("load")?.() };
};

describe("the client's bar in the colours of the world it shows", () => {
  it("fades to the world's colours, never flashing: half way through it is between the two", () => {
    const c = make();
    c.here();
    c.from(PINK);
    vi.advanceTimersByTime(LOOK_FADE_MS / 2);
    const mid = c.controls.theme.accent;
    expect([DEFAULT_THEME.accent, PINK.accent]).not.toContain(mid);
    vi.advanceTimersByTime(LOOK_FADE_MS);
    expect(c.controls.theme).toMatchObject({ accent: PINK.accent, ink: PINK.ink, glass: PINK.glass, warn: PINK.warn });
  });

  it("is at once where the visitor asked for less motion", () => {
    const c = make();
    c.controls.setTheme({ motion: false }, true);
    c.here();
    c.from(PINK);
    expect(c.controls.theme.accent).toBe(PINK.accent);
  });

  it("leaves the visitor's own choice of colours as it is", () => {
    const c = make();
    c.controls.setTheme({ accent: "#4fd08b" }, true);
    c.here();
    c.from(PINK);
    vi.advanceTimersByTime(LOOK_FADE_MS * 2);
    expect(c.controls.theme.accent).toBe("#4fd08b");
    // Theirs only: the rest is the world's.
    expect(c.controls.theme.glass).toBe(PINK.glass);
    // And their choice is still theirs alone, not the world's: kept as it was.
    expect(JSON.parse([...kept.values()].find((v) => v.includes("accent")) ?? "{}").accent).toBe("#4fd08b");
  });

  it("takes the word only from the page in the frame, at the origin that said here, speaking the menu", () => {
    const c = make();
    c.from(PINK);
    c.here(WORLD, 0);
    c.from(PINK);
    c.here();
    c.from(PINK, "https://elsewhere.example");
    c.from(PINK, WORLD, {});
    vi.advanceTimersByTime(LOOK_FADE_MS * 2);
    expect(c.controls.theme.accent).toBe(DEFAULT_THEME.accent);
  });

  it("has the client's own colours back when the next page says none, and goes straight between two worlds that do", () => {
    const c = make();
    c.here();
    c.from(PINK);
    vi.advanceTimersByTime(LOOK_FADE_MS * 2);
    // The next world says its own in time: no stop at the client's yellow on the way.
    c.load();
    c.here("https://gallery.example");
    vi.advanceTimersByTime(LOOK_WAIT_MS / 2);
    c.from({ ...PINK, accent: "#62d9ff" }, "https://gallery.example");
    const seen: string[] = [];
    for (let t = 0; t < LOOK_WAIT_MS * 2; t += 25) {
      vi.advanceTimersByTime(25);
      seen.push(c.controls.theme.accent);
    }
    expect(seen).not.toContain(DEFAULT_THEME.accent);
    expect(c.controls.theme.accent).toBe("#62d9ff");
    // A place that says none: the client's own come back once it has had its time.
    c.load();
    c.here("https://plain.example", 0);
    vi.advanceTimersByTime(LOOK_WAIT_MS - 10);
    expect(c.controls.theme.accent).toBe("#62d9ff");
    vi.advanceTimersByTime(10 + LOOK_FADE_MS * 2);
    expect(c.controls.theme).toMatchObject({ accent: DEFAULT_THEME.accent, glass: DEFAULT_THEME.glass });
  });

  it("does nothing of it where the client says not to, and gives its own back when put away", () => {
    const off = make({ worldColours: false });
    off.here();
    off.from(PINK);
    vi.advanceTimersByTime(LOOK_FADE_MS * 2);
    expect(off.controls.theme.accent).toBe(DEFAULT_THEME.accent);
    const c = make();
    c.here();
    c.from(PINK);
    vi.advanceTimersByTime(LOOK_FADE_MS * 2);
    c.below.dispose();
    expect(c.controls.theme.accent).toBe(DEFAULT_THEME.accent);
  });
});
