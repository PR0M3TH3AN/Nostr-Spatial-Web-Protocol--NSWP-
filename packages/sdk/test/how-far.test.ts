import { describe, expect, it, vi } from "vitest";
import { cleanMenuWorld } from "@nswp/core";
import { describeWorld } from "../src/menu-above.js";
import { createMenuDrawing, drawSheet, laySheet, type Measure } from "../src/menu-drawing.js";
import { cleanProgress, litProgress } from "../src/ui/how-far.js";
import { createControls, type UiItemView } from "../src/ui/model.js";
import { mergeView, WORLDS } from "../src/ui/port-below.js";
import { SHEET_LOOK } from "../src/ui/sheet-look.js";

/** A row that only shows how far something is (`UiAction.progress`): seen in every menu, and pressed in none. */
const measure: Measure = (text, font) => text.length * 0.55 * Number(/ ([\d.]+)px /.exec(font)![1]);
const world = (progress: () => number | null) => {
  const c = createControls({ title: "A world" });
  const act = vi.fn();
  c.addSection({ id: "shop", label: "Shop" });
  c.add({ id: "saving", section: "shop", kind: "line", label: "Saving your world", progress, act }, { id: "plain", section: "shop", kind: "line", label: "Saving your world", act }, { id: "go", section: "shop", label: "Go", act });
  return { c, act };
};
const row = (c: ReturnType<typeof createControls>, id = "saving"): UiItemView => c.view().sections.find((s) => s.id === "shop")!.items.find((i) => i.id === id)!;
/** A canvas that writes down what is filled, in which ink, and how wide. */
const canvas = () => {
  const filled: { ink: string; wide: number }[] = [];
  const dashes: { x: number; y: number; w: number; h: number }[] = [];
  let ink = "", wide = 0;
  const g: object = new Proxy({}, {
    get: (_t, key) => key === "measureText" ? (s: string) => ({ width: String(s).length * 8 }) : key === "roundRect" ? (_x: number, _y: number, w: number) => void (wide = w)
      : key === "fillRect" ? (x: number, y: number, w: number, h: number) => void dashes.push({ x, y, w, h })
      : key === "fill" ? () => void filled.push({ ink, wide }) : /Gradient$/.test(String(key)) ? () => ({ addColorStop() {} }) : () => g,
    set: (_t, key, value) => (key === "fillStyle" && (ink = String(value)), true),
  });
  return { g: g as CanvasRenderingContext2D, filled, dashes };
};
const withCanvas = (run: (at: ReturnType<typeof canvas>) => void) => {
  const at = canvas();
  vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => at.g }) });
  vi.stubGlobal("Path2D", class {});
  try {
    run(at);
  } finally {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
};

describe("a row that shows how far something is", () => {
  it("is 0 to 1 in whole hundredths, never done before it is, and null where nobody knows", () => {
    expect([0, 0.4, 0.29, 0.999, 1, 7, -1].map(cleanProgress)).toEqual([0, 0.4, 0.29, 0.99, 1, 1, 0]);
    expect([null, undefined, NaN, Infinity, "0.4"].map(cleanProgress)).toEqual([null, null, null, null, null]);
    let at: number | null = 0.25;
    const { c } = world(() => at);
    expect(row(c).progress).toBe(0.25);
    at = null;
    expect(row(c).progress).toBeNull();
    expect("progress" in row(c, "plain")).toBe(false);
  });

  it("is only for a line: a button never has one", () => {
    const c = createControls({ title: "A world" });
    c.addSection({ id: "shop", label: "Shop" });
    c.add({ id: "saving", section: "shop", label: "Save", progress: () => 0.5, act() {} });
    expect("progress" in row(c)).toBe(false);
  });

  it("can't be pressed", () => {
    const { c, act } = world(() => 0.5);
    expect(c.run("saving")).toBe(false);
    expect(act).not.toHaveBeenCalled();
  });

  it("goes along where nobody knows how far, and stands still with less motion", () => {
    expect(litProgress(0.4, true)).toEqual({ from: 0, to: 0.4, strength: 1 });
    const seen = Array.from({ length: 16 }, (_, i) => litProgress(null, true, i * 600));
    expect(new Set(seen.map((s) => s.from)).size).toBe(8);
    for (const s of seen) expect(s.from >= 0 && s.to <= 1 + 1e-9 && s.to > s.from).toBe(true);
    for (const now of [0, 600, 5000]) expect(litProgress(null, false, now)).toEqual({ from: 0, to: 1, strength: SHEET_LOOK.far.still, dashed: true });
  });

  it("in the headset it is a line with room for its bar", () => {
    const { c } = world(() => 0.5);
    const { far } = SHEET_LOOK;
    for (const width of [SHEET_LOOK.sheet.wide, SHEET_LOOK.sheet.narrow]) {
      const L = laySheet(c.view(), "shop", { measure, width });
      const [saving, plain] = ["saving", "plain"].map((id) => L.rows.find((b) => b.item?.id === id)!);
      expect(saving!.kind).toBe("line");
      expect(saving!.h - plain!.h).toBeCloseTo(far.gap + far.bar, 5);
    }
  });

  it("in the headset no hand can point at it, its bar included", () => {
    withCanvas(() => {
      const d = createMenuDrawing(world(() => 0.5).c, {});
      d.section = "shop";
      d.paint();
      const at = (id: string, up = 6) => {
        const b = d.sheetLayout!.rows.find((r) => r.item?.id === id)!;
        return d.sheetAt(b.x + b.w / 2, b.y + b.h - up);
      };
      expect([at("saving"), at("saving", 20), at("go")]).toEqual([null, null, "act:go"]);
    });
  });

  it("in the headset the lit part is as long as it is far, with no knob", () => {
    withCanvas(({ g, filled }) => {
      const fills = (progress: number | null) => {
        const { c } = world(() => progress);
        const v = c.view();
        filled.length = 0;
        drawSheet(g, v, laySheet(v, "shop", { measure, width: 780 }), { scale: 1 });
        return filled.map((f) => `${f.ink} ${Math.round(f.wide)}`);
      };
      const none = fills(0), half = fills(0.5), all = fills(1);
      expect([half.length, all.length]).toEqual([none.length + 1, none.length + 1]);
      const lit = (list: string[]) => Number(list.find((x) => !none.includes(x))!.split(" ").at(-1));
      expect(lit(all) / lit(half)).toBeCloseTo(2, 1);
    });
  });

  it("in the headset, standing still, nobody knowing how far is dashes along the bar, never a whole bar as when it is done", () => {
    withCanvas(({ g, filled, dashes }) => {
      const drawn = (progress: number | null) => {
        const { c } = world(() => progress);
        c.setTheme({ motion: false });
        const v = c.view();
        filled.length = dashes.length = 0;
        drawSheet(g, v, laySheet(v, "shop", { measure, width: 780 }), { scale: 1 });
        return { bars: filled.map((f) => `${f.ink} ${Math.round(f.wide)}`), dashes: [...dashes] };
      };
      const none = drawn(0), unknown = drawn(null), done = drawn(1);
      const { dash, bar } = SHEET_LOOK.far;
      const own = unknown.dashes.filter((d) => d.h === bar && !none.dashes.some((n) => n.x === d.x && n.y === d.y));
      expect(done.dashes).toEqual(none.dashes);
      expect(unknown.bars).toEqual(none.bars);
      expect(own.length).toBeGreaterThan(20);
      own.slice(0, -1).forEach((d, i) => {
        expect(d.w).toBe(dash[0]);
        expect(own[i + 1]!.x - d.x).toBeCloseTo(dash[0] + dash[1], 5);
      });
      expect(own.at(-1)!.w).toBeLessThanOrEqual(dash[0]);
    });
  });

  it("in the headset it is drawn again only when it shows something else", () => {
    withCanvas(() => {
      vi.useFakeTimers({ now: 0 });
      let at: number | null = 0.5;
      const { c } = world(() => at);
      const d = createMenuDrawing(c, {});
      d.section = "shop";
      const again = () => d.paint();
      expect(again()).toBe(true);
      at = 0.504;
      expect(again()).toBe(false);
      at = 0.51;
      expect(again()).toBe(true);
      at = null;
      expect(again()).toBe(true);
      vi.setSystemTime(300);
      expect(again()).toBe(false);
      vi.setSystemTime(700);
      expect(again()).toBe(true);
      c.setTheme({ motion: false });
      again();
      vi.setSystemTime(9000);
      expect(again()).toBe(false);
    });
  });

  it("crosses to a client that draws the menu, and is its words alone for one from before", () => {
    for (const at of [0, 0.4, 1, null]) {
      const said = describeWorld(world(() => at).c.view());
      const read = cleanMenuWorld(said)!;
      const rows = read.sections.find((s) => s.id === "shop")!.rows;
      expect(rows.map((r) => ("progress" in r ? r.progress : "none"))).toEqual([at, "none", "none"]);
      const client = createControls({ title: "The client" });
      const items = mergeView(client.view(), read, { address: "gallery.example", pins: [] }).sections.flatMap((s) => s.items);
      expect(items.find((i) => i.id === `${WORLDS}saving`)).toMatchObject({ kind: "line", label: "Saving your world", progress: at });
      expect("progress" in items.find((i) => i.id === `${WORLDS}plain`)!).toBe(false);
    }
  });
});
