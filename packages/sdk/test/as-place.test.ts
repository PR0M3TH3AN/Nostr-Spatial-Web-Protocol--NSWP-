import { afterEach, describe, expect, it, vi } from "vitest";
import { AS_PLACE, asPlace, pressedOnPage, type AsBox } from "../src/ui/as-place.js";

const VIEW = { w: 1280, h: 720 };
const HOME: AsBox = { x: 540, y: 12, w: 200, h: 50 };
const bar = (y: number, h = 44): AsBox[] => Array.from({ length: 12 }, (_, i) => ({ x: 340 + i * 50, y, w: 44, h }));
const stands = (down: number): AsBox => ({ ...HOME, y: HOME.y + down });
const meets = (a: AsBox, b: AsBox) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe("where who they are signed in as is said", () => {
  it("stands in its own place where nothing is under it", () => {
    expect(asPlace(HOME, [], VIEW)).toBe(0);
    expect(asPlace(HOME, [{ x: 12, y: 12, w: 200, h: 44 }, { x: 1100, y: 12, w: 160, h: 44 }, { x: 600, y: 500, w: 90, h: 40 }], VIEW)).toBe(0);
  });

  it("stands just below a bar along the top, and below a second one under that", () => {
    const one = asPlace(HOME, bar(10), VIEW)!;
    expect(HOME.y + one).toBe(10 + 44 + AS_PLACE.gap);
    const both = [...bar(10), ...bar(70)];
    const two = asPlace(HOME, both, VIEW)!;
    expect(HOME.y + two).toBe(70 + 44 + AS_PLACE.gap);
    for (const b of both) expect(meets(stands(two), b)).toBe(false);
  });

  it("fits between two bars that leave it room", () => {
    const boxes = [...bar(10), ...bar(150)];
    const down = asPlace(HOME, boxes, VIEW)!;
    expect(HOME.y + down).toBe(62);
    for (const b of boxes) expect(meets(stands(down), b)).toBe(false);
  });

  it("has no place where buttons fill the top half, and a page pressed anywhere isn't a button on it", () => {
    expect(asPlace(HOME, [0, 1, 2, 3, 4, 5, 6].flatMap((n) => bar(10 + n * 48)), VIEW)).toBeNull();
    expect(asPlace(HOME, [{ x: 0, y: 0, w: 1280, h: 720 }], VIEW)).toBe(0);
  });

  it("stays where it is while nothing can be measured", () => {
    expect(asPlace({ x: 0, y: 0, w: 0, h: 0 }, bar(0), VIEW)).toBe(0);
    expect(asPlace({ ...HOME, x: NaN }, bar(0), VIEW)).toBe(0);
  });
});

describe("what can be pressed on the page", () => {
  afterEach(() => void vi.unstubAllGlobals());
  type Part = { box?: [number, number, number, number]; seen?: boolean; shadow?: Part[] };
  const element = (p: Part): object => ({
    getBoundingClientRect: () => { const [x, y, width, height] = p.box ?? [0, 0, 0, 0]; return { x, y, width, height }; },
    checkVisibility: () => p.seen !== false,
    shadowRoot: p.shadow ? root(p.shadow) : null,
    pressed: !!p.box,
  });
  const root = (parts: Part[]) => {
    const all = parts.map(element) as { pressed: boolean }[];
    return { all, querySelectorAll: (what: string) => (what === "*" ? all : all.filter((e) => e.pressed)) };
  };

  it("is found in the page and in every open shadow root but the menu's own, and only what is there to see", () => {
    const page = root([{ box: [0, 0, 10, 10] }, { box: [5, 5, 0, 10] }, { box: [20, 0, 10, 10], seen: false }, { shadow: [{ box: [40, 0, 10, 10] }, { shadow: [{ box: [60, 0, 10, 10] }] }] }, { shadow: [{ box: [80, 0, 10, 10] }] }]);
    vi.stubGlobal("document", page);
    expect(pressedOnPage(page.all[4] as unknown as Element).map((b) => b.x)).toEqual([0, 40, 60]);
  });

  it("is nothing where there is no page", () => {
    vi.stubGlobal("document", undefined);
    expect(pressedOnPage()).toEqual([]);
  });
});
