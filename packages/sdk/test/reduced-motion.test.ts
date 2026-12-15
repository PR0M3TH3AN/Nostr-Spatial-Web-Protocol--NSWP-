/**
 * The device's ask for less motion (reduced-motion.ts), as a door asks it before each draw: one query for the page,
 * read live, made again only where `matchMedia` itself is replaced.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { prefersReducedMotion } from "../src/reduced-motion.js";

afterEach(() => vi.unstubAllGlobals());

describe("prefersReducedMotion", () => {
  it("makes one query however often it is asked, and follows the setting as it changes", () => {
    const query = { matches: false };
    const made = vi.fn(() => query);
    vi.stubGlobal("matchMedia", made);
    for (let i = 0; i < 100; i++) expect(prefersReducedMotion()).toBe(false);
    query.matches = true;
    expect(prefersReducedMotion()).toBe(true);
    expect(made).toHaveBeenCalledTimes(1);
    expect(made).toHaveBeenCalledWith("(prefers-reduced-motion: reduce)");
  });

  it("asks the new matchMedia where it is replaced, and says no where there is none or it throws", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    expect(prefersReducedMotion()).toBe(false);
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    expect(prefersReducedMotion()).toBe(true);
    vi.stubGlobal("matchMedia", undefined);
    expect(prefersReducedMotion()).toBe(false);
    vi.stubGlobal("matchMedia", () => {
      throw new Error("no");
    });
    expect(prefersReducedMotion()).toBe(false);
  });
});
