/** Staying put through a refresh (stay.ts). */
import { describe, expect, it } from "vitest";
import { cleanStood, createStay } from "../src/stay.js";

const store = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const T = 1_800_000_000;

describe("where a visitor stood", () => {
  it("is given back after a refresh, and only after a refresh", () => {
    const s = store();
    createStay({ name: "/w/", storage: s, refreshed: false, now: () => T }).keep({ x: 3.5, z: -2, yaw: 450, headset: true });
    expect(createStay({ name: "/w/", storage: s, refreshed: true, now: () => T + 5 }).before).toEqual({ x: 3.5, z: -2, yaw: 90, headset: true, at: T });
    // A link, a door, a new visit: an arrival, at the entrance.
    expect(createStay({ name: "/w/", storage: s, refreshed: false, now: () => T + 5 }).before).toBeNull();
    // Another page of the same site keeps its own.
    expect(createStay({ name: "/other/", storage: s, refreshed: true, now: () => T + 5 }).before).toBeNull();
  });

  it("keeps the height of the floor they stood on, where the page says it, and leaves out one nobody could stand on", () => {
    const s = store();
    createStay({ name: "/w/", storage: s, refreshed: false, now: () => T }).keep({ x: 1, y: 2.5, z: -1, yaw: 0, headset: true });
    expect(createStay({ name: "/w/", storage: s, refreshed: true, now: () => T + 5 }).before).toEqual({ x: 1, y: 2.5, z: -1, yaw: 0, headset: true, at: T });
    // A page that says no floor (an older one) is put on the world's own, as before.
    createStay({ name: "/old/", storage: s, refreshed: false, now: () => T }).keep({ x: 1, z: -1, yaw: 0, headset: false });
    expect(createStay({ name: "/old/", storage: s, refreshed: true, now: () => T + 5 }).before).not.toHaveProperty("y");
    for (const y of [NaN, 1e6, "2"]) expect(cleanStood({ x: 1, y, z: 1, yaw: 0, at: T }, T), String(y)).toEqual({ x: 1, z: 1, yaw: 0, headset: false, at: T });
  });

  it("is forgotten when it is old, when they leave, and when nothing can be kept", () => {
    const s = store();
    const stay = createStay({ name: "/w/", storage: s, refreshed: false, now: () => T });
    stay.keep({ x: 1, z: 1, yaw: 0, headset: false });
    expect(createStay({ name: "/w/", storage: s, refreshed: true, now: () => T + 13 * 3600 }).before).toBeNull();
    stay.clear();
    expect(createStay({ name: "/w/", storage: s, refreshed: true, now: () => T + 5 }).before).toBeNull();
    const none = createStay({ name: "/w/", storage: null, refreshed: true, now: () => T });
    none.keep({ x: 1, z: 1, yaw: 0, headset: false });
    expect(none.before).toBeNull();
  });

  it("is never a place nobody could have stood", () => {
    for (const bad of [null, "here", {}, { x: 1, z: 1, yaw: 0 }, { x: NaN, z: 1, yaw: 0, at: T }, { x: 1e9, z: 1, yaw: 0, at: T }, { x: 1, z: 1, yaw: 0, at: T + 9999 }]) expect(cleanStood(bad, T), JSON.stringify(bad)).toBeNull();
    const s = store();
    s.m.set("nswp:stood:/w/", "{not json");
    expect(createStay({ name: "/w/", storage: s, refreshed: true, now: () => T }).before).toBeNull();
    createStay({ name: "/w/", storage: s, refreshed: false, now: () => T }).keep({ x: Infinity, z: 0, yaw: 0, headset: false });
    expect(s.m.get("nswp:stood:/w/")).toBe("{not json");
  });
});

describe("coming back from their own room, where the BitAgents row took them", () => {
  it("puts them back where they stood, though they arrived, once, and only from this tab's own mark", async () => {
    const { markComingBack, STAY_BACK_SEC } = await import("../src/stay.js");
    const s = store();
    createStay({ name: "/w/", storage: s, refreshed: false, now: () => T }).keep({ x: 4, y: 1.5, z: -3, yaw: 90, headset: true });
    markComingBack({ name: "/w/", storage: s, now: () => T });
    const back = createStay({ name: "/w/", storage: s, refreshed: false, now: () => T + 600 });
    expect(back.cameBack).toBe(true);
    expect(back.before).toMatchObject({ x: 4, y: 1.5, z: -3, yaw: 90 });
    // Read once: the next arrival is an arrival.
    expect(createStay({ name: "/w/", storage: s, refreshed: false, now: () => T + 601 }).cameBack).toBe(false);
    // A mark for another page of the site is that page's.
    markComingBack({ name: "/other/", storage: s, now: () => T });
    expect(createStay({ name: "/w/", storage: s, refreshed: false, now: () => T + 5 }).cameBack).toBe(false);
    // Too long away, or a mark from the future: an arrival at the entrance.
    markComingBack({ name: "/w/", storage: s, now: () => T });
    expect(createStay({ name: "/w/", storage: s, refreshed: false, now: () => T + STAY_BACK_SEC + 1 }).cameBack).toBe(false);
    s.setItem("nswp:stood-back:/w/", String(T + 3600));
    expect(createStay({ name: "/w/", storage: s, refreshed: false, now: () => T }).cameBack).toBe(false);
    s.setItem("nswp:stood-back:/w/", "soon");
    expect(createStay({ name: "/w/", storage: s, refreshed: false, now: () => T }).cameBack).toBe(false);
  });

  it("tells a page that is going that they are coming back, only just after the mark, and only for its own", async () => {
    const { goingToComeBack, markComingBack } = await import("../src/stay.js");
    const s = store();
    const at = (n: number, name = "/w/") => goingToComeBack({ name, storage: s, now: () => T + n });
    createStay({ name: "/w/", storage: s, refreshed: false, now: () => T }).keep({ x: 1, z: 2, yaw: 0, headset: false });
    expect(at(0)).toBe(false);
    markComingBack({ name: "/w/", storage: s, now: () => T });
    expect([at(0), at(20), at(21), at(0, "/other/")]).toEqual([true, true, false, false]);
    // Asking leaves the mark for the arrival.
    expect(createStay({ name: "/w/", storage: s, refreshed: false, now: () => T + 5 }).cameBack).toBe(true);
    expect(at(5)).toBe(false);
    expect(goingToComeBack({ name: "/w/", storage: null })).toBe(false);
  });

  it("with nowhere kept, is no coming back", async () => {
    const { markComingBack } = await import("../src/stay.js");
    const s = store();
    markComingBack({ name: "/w/", storage: s, now: () => T });
    const back = createStay({ name: "/w/", storage: s, refreshed: false, now: () => T + 5 });
    expect([back.cameBack, back.before]).toEqual([false, null]);
  });
});
