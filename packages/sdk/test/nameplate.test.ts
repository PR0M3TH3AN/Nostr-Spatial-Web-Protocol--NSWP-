import { afterEach, describe, expect, it, vi } from "vitest";
import { createNameplate, layPlate, plateLines } from "../src/nameplate.js";

const wide = (s: string) => [...s].length;

describe("the words on a Home's wall", () => {
  it("take as many lines as they need, and no more than they may", () => {
    expect(plateLines("Ada", 1, 10, wide)).toEqual(["Ada"]);
    expect(plateLines("small places at night", 2, 12, wide)).toEqual(["small places", "at night"]);
    expect(plateLines("small places to walk through at night", 2, 12, wide)).toEqual(["small places", "to walk thr…"]);
    expect(plateLines("", 2, 12, wide)).toEqual([]);
  });

  it("cut a word that fits no line, by whole letters", () => {
    const [line] = plateLines("🌲".repeat(20), 1, 6, wide);
    expect(line).toBe(`${"🌲".repeat(5)}…`);
    for (const l of plateLines("a-very-long-name-without-a-break and more", 2, 9, wide)) expect(wide(l)).toBeLessThanOrEqual(9);
  });
});

describe("the plate over a Home's doors", () => {
  /** Every letter a little over half as wide as it is tall, as a bold face's are. */
  const measure = (font: string, s: string) => [...s].length * 0.56 * Number(/(\d+)px/.exec(font)![1]);
  const about = "I build small places to walk through at night. Most of them have water.";
  /** A door's far name as seen from where a visitor arrives (far-names.ts, 1.55 degrees), in the plate's dots. */
  const doorName = 67;

  it("writes a name larger than a door's, and a long one whole, no smaller than a door's", () => {
    const ada = layPlate({ name: "Ada", about, key: "ad" }, measure);
    expect([ada.size, ada.name]).toEqual([116, ["Ada"]]);
    const long = layPlate({ name: "Adelheid Wintergarten-Lindholm", about, key: "ad" }, measure);
    expect(long.name).toEqual(["Adelheid Wintergarten-Lindholm"]);
    expect(long.size).toBeGreaterThan(doorName);
    const longer = layPlate({ name: "A".repeat(60), key: "ad" }, measure);
    expect(longer.size).toBeGreaterThan(doorName);
    expect(longer.name[0]!.endsWith("…")).toBe(true);
    for (const l of [ada, long, longer]) expect(l.wide).toBeLessThanOrEqual(7.4 * 200);
  });

  it("keeps every line clear of the plate's edges, whatever it says", () => {
    for (const says of [{ name: "Ada", about, key: "ad" }, { name: "Ada", about }, { name: "Ada" }, { name: "Ada", key: "ad" }, { name: "", about }]) {
      const l = layPlate(says, measure);
      expect(l.nameY - l.size / 2).toBeGreaterThanOrEqual(30);
      for (const y of l.aboutY) expect(y + 27).toBeLessThanOrEqual(l.high - 30);
    }
  });

  describe("with a picture", () => {
    afterEach(() => vi.unstubAllGlobals());
    it("cuts it from the middle and never squeezes it", () => {
      const drawn: number[][] = [];
      const g = new Proxy({ font: "", measureText: (s: string) => ({ width: s.length * 10 }), drawImage: (_: unknown, ...n: number[]) => void drawn.push(n) } as Record<string, unknown>, { get: (t, k) => t[k as string] ?? (() => {}), set: (t, k, v) => ((t[k as string] = v), true) });
      vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => g }) });
      for (const picture of [{ width: 600, height: 800 }, { naturalWidth: 1600, naturalHeight: 900, width: 40, height: 40 }, { width: 300, height: 300 }, { width: 0, height: 0 }]) createNameplate({ name: "Ada", picture: picture as unknown as CanvasImageSource });
      expect(drawn.map((n) => n.slice(0, 4))).toEqual([[0, 100, 600, 600], [350, 0, 900, 900], [0, 0, 300, 300]]);
      for (const n of drawn) expect(n[6]).toBe(n[7]);
    });
  });
});
