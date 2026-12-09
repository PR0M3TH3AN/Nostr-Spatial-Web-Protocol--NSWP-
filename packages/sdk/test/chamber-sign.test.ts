// The sign over the crossing chamber's doors (BitPortal's note on 1383, 2026-12-09): straight through, the address is
// only on the sign, so a long one is wrapped onto further lines, whole, never cut and never squeezed sideways.
import { describe, expect, it } from "vitest";
import { laySign, SIGN } from "../src/chamber.js";

/** A measure with no browser: each letter 0.55 of the font's size, bold a little wider. */
const measure = (s: string, f: string) => {
  const px = Number(/(\d+)px/.exec(f)?.[1] ?? 16);
  return s.length * px * (f.startsWith("bold") ? 0.6 : 0.55);
};
const long = "https://gallery.bitblocks.network/rooms/east-wing/the-long-hall-of-pictures-and-the-garden-beyond?from=grove&door=north";

describe("the crossing chamber's sign", () => {
  it("draws a short address on one line at its largest", () => {
    const rows = laySign(measure, ["To The Gallery", "gallery.bitblocks.network", "The doors open when it's ready"]);
    expect(rows.map((r) => r.text)).toEqual(["To The Gallery", "gallery.bitblocks.network", "The doors open when it's ready"]);
    expect(rows[1]!.px).toBe(SIGN.address[0]);
  });

  it("wraps a long address whole, every line within the sign, none cut or squeezed", () => {
    const rows = laySign(measure, ["To The Gallery", long, "Your Airlock checks the address next"]);
    const address = rows.filter((r) => !r.bold && r.alpha === 0.82);
    expect(address.length).toBeGreaterThan(1);
    expect(address.map((r) => r.text).join("")).toBe(long);
    for (const r of rows) expect(measure(r.text, `${r.bold ? "bold " : ""}${r.px}px x`)).toBeLessThanOrEqual(SIGN.across + 0.01);
    expect(Math.min(...address.map((r) => r.px))).toBeGreaterThanOrEqual(SIGN.address[SIGN.address.length - 1]!);
    // Inside the sign, top to bottom in order.
    for (const r of rows) {
      expect(r.y - r.px / 2).toBeGreaterThanOrEqual(0);
      expect(r.y + r.px / 2).toBeLessThanOrEqual(SIGN.h);
    }
    expect(rows.map((r) => r.y)).toEqual([...rows.map((r) => r.y)].sort((a, b) => a - b));
  });

  it("leaves the note off before the address gets any smaller than it can be read", () => {
    const longer = `${long}/${"and-on-".repeat(16)}end`;
    const rows = laySign(measure, ["To The Gallery", longer, "Your Airlock checks the address next"]);
    expect(rows.some((r) => r.text.includes("Airlock"))).toBe(false);
    expect(rows.filter((r) => !r.bold).map((r) => r.text).join("")).toBe(longer);
  });

  it("keeps every letter of an address too long for any size, its lines closer together", () => {
    const huge = `https://x.example/${"a".repeat(600)}`;
    const rows = laySign(measure, ["", huge, ""]);
    expect(rows.map((r) => r.text).join("")).toBe(huge);
    expect(rows.at(-1)!.y + rows.at(-1)!.px / 2).toBeLessThanOrEqual(SIGN.h);
  });

  it("draws nothing for an empty title, the address then first", () => {
    const rows = laySign(measure, ["", "gallery.bitblocks.network", ""]);
    expect(rows.map((r) => r.text)).toEqual(["gallery.bitblocks.network"]);
  });
});
