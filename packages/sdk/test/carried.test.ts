import { afterEach, describe, expect, it, vi } from "vitest";
import { CARRIED_KEY } from "@nswp/core";
import { CARRIED_SAY_MS, sayWhatStayed, whatStayed } from "../src/carried.js";

const storage = (v?: unknown) => {
  const m = new Map<string, string>();
  if (v !== undefined) m.set(CARRIED_KEY, JSON.stringify(v));
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, x: string) => void m.set(k, x) };
};

afterEach(() => vi.useRealTimers());

describe("what stayed at a world's old address is said once at its new one", () => {
  it("names the visitor's own music and pictures, once", () => {
    const s = storage({ from: "https://grove.bitblocks.network", at: 1, left: ["files"] });
    expect(whatStayed(s)).toBe("Your music and pictures from before aren't here yet: choose them again.");
    expect(whatStayed(s)).toBeNull();
    expect(JSON.parse(s.m.get(CARRIED_KEY)!)).toMatchObject({ from: "https://grove.bitblocks.network", told: true });
  });

  it("says nothing where nothing stayed, or nothing was carried", () => {
    expect(whatStayed(storage({ from: "x", at: 1, left: [] }))).toBeNull();
    expect(whatStayed(storage())).toBeNull();
    expect(whatStayed(null)).toBeNull();
    const broken = storage();
    broken.m.set(CARRIED_KEY, "{not json");
    expect(whatStayed(broken)).toBeNull();
  });

  it("is said a moment after the controls are up, in the world's own line", () => {
    vi.useFakeTimers();
    const said: string[] = [];
    sayWhatStayed({ say: (t) => said.push(t) }, storage({ from: "x", at: 1, left: ["files", "saves"] }));
    expect(said).toEqual([]);
    vi.advanceTimersByTime(CARRIED_SAY_MS);
    expect(said).toEqual(["Your music and pictures from before aren't here yet: choose them again. Some of your saves from before didn't fit to come here."]);
  });
});
