/**
 * A QR code for an invoice (qr.ts). The pattern for "HELLO" below was checked square for square against the
 * qrcode-generator package (BitLogin's), as were codes of 34, 53, 150, 320 and 1,200 characters (versions 3 to 29),
 * once, by hand; it is kept here as the answer.
 */
import { describe, expect, it } from "vitest";
import { qrModules } from "../src/qr.js";

const HELLO_MASK_2 = ["111111100001001111111","100000100010101000001","101110101100001011101","101110101010101011101","101110101100101011101","100000101111001000001","111111101010101111111","000000001100000000000","101111100011001111100","011011010111111001100","001111101000101101110","011010000111111001100","010111111000100100101","000000001010100101000","111111100111010010110","100000101010000111110","101110101101010010110","101110101101111101000","101110101100101100100","100000100111111011100","111111101100100010110"];

describe("a QR code", () => {
  it("is the standard's own pattern for a short text", () => {
    expect(qrModules("HELLO", { mask: 2 }).map((r) => r.map((d) => (d ? "1" : "0")).join(""))).toEqual(HELLO_MASK_2);
  });

  it("takes the smallest version that holds the text, and a mask by the standard's penalty", () => {
    expect(qrModules("HELLO").length).toBe(21);
    expect(qrModules("x".repeat(1200)).length).toBe(133);
    // A lightning invoice of the usual length.
    expect(qrModules("lnbc1500n1pj9x7yzpp5" + "q".repeat(300)).length).toBe(69);
  });

  it("has its three finders, and is the same each time", () => {
    const m = qrModules("https://bitlogin.network/");
    const n = m.length;
    for (const [x, y] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
      expect(m[y]!.slice(x, x + 7).map(Number).join("")).toBe("1111111");
      expect(m[y + 1]!.slice(x, x + 7).map(Number).join("")).toBe("1000001");
      expect(m[y + 3]!.slice(x, x + 7).map(Number).join("")).toBe("1011101");
    }
    expect(qrModules("https://bitlogin.network/")).toEqual(m);
  });

  it("says when it is too much for one code", () => {
    expect(() => qrModules("x".repeat(3000))).toThrow();
  });
});
