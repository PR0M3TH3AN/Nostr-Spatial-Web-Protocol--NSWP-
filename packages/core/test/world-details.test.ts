// A world's details (world-details.ts): what its store page shows, on BitPortal's site and in the panel a door opens,
// from one announcement and the listings it is entered by.
import { describe, expect, it } from "vitest";
import type { Listing } from "../src/listing.js";
import { buildWorldEvent, parseWorldEvent, type WorldInput } from "../src/world.js";
import { comfortWords, costOf, hostOf, inputWords, playsOf, worldDetails } from "../src/world-details.js";

const K = "a".repeat(64);
const H = (c: string) => c.repeat(32);
const input = (over: Partial<WorldInput> = {}): WorldInput => ({
  d: "museum",
  title: "Museum",
  url: "https://museum.example/",
  summary: "Three wings of art",
  description: "Walk through **three wings**.",
  previews: [{ url: "https://museum.example/p.webp", type: "pano", sha256: H("ab"), width: 2048, height: 1024 }],
  modes: ["immersive-vr", "inline-3d"],
  inputs: ["controllers", "touch"],
  capabilities: ["rooms"],
  ...over,
});
const read = (over: Partial<WorldInput> = {}) => {
  const r = parseWorldEvent({ ...buildWorldEvent(input(over)), pubkey: K });
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.value;
};
const listing = (name: string, sats: number, term: number | null, over: Partial<Listing> = {}): Listing =>
  ({ coordinate: `30078:${K}:${name}`, seller: K, name, sats, term, for: `37300:${K}:museum`, issuer: {} as Listing["issuer"], ...over }) as Listing;

describe("a world's details", () => {
  it("say what its announcement says, its words its own only where Verified", () => {
    const w = read({ media: [{ url: "https://museum.example/h.webp", type: "webp", sha256: H("2a"), width: 1920, height: 1080, alt: "The hall" }, { url: "https://museum.example/w.mp4", type: "mp4", sha256: H("2b"), width: 1920, height: 1080, alt: "A walk" }] });
    const d = worldDetails(w, { verified: true });
    expect(d).toMatchObject({ coordinate: `37300:${K}:museum`, title: "Museum", summary: "Three wings of art", description: "Walk through **three wings**.", url: "https://museum.example/", verified: true, whose: "As Museum describes itself", together: true, status: "live", cost: { free: true } });
    expect(d.gallery.map((g) => [g.kind, g.alt])).toEqual([["pano", "The view into Museum"], ["picture", "The hall"], ["clip", "A walk"]]);
    expect(worldDetails(w).whose).toBe("As announced for museum.example, not verified");
    expect(worldDetails(w).verified).toBe(false);
  });

  it("keep a content-warned world's gallery behind a press, and say who it is for as a careful reader takes it", () => {
    const d = worldDetails(read({ contentWarning: "gore" }));
    expect(d.heldBehindPress).toBe(true);
    expect(d.audience).toBe("adult");
    expect(worldDetails(read()).heldBehindPress).toBe(false);
    expect(worldDetails(read()).audience).toBe("unrated");
  });

  it("say where it can be played, for a library's filters", () => {
    expect(playsOf({ modes: ["immersive-vr", "inline-3d"] })).toEqual({ desktop: true, mobile: true, vr: true });
    expect(playsOf({ modes: ["immersive-vr"], perf: "standalone" })).toEqual({ desktop: false, mobile: false, vr: true });
    expect(playsOf({ modes: [], perf: "mobile" })).toEqual({ desktop: true, mobile: true, vr: false });
    // `perf` is the weakest device it targets: one for a standalone headset or a desk still plays at a desk, not on a phone.
    expect(playsOf({ modes: ["inline-3d"], perf: "standalone" })).toEqual({ desktop: true, mobile: false, vr: false });
    expect(playsOf({ modes: ["inline-3d", "immersive-vr"], perf: "desktop" })).toEqual({ desktop: true, mobile: false, vr: true });
    expect(worldDetails(read({ perf: "standalone" })).runsOn).toEqual(["desktop", "vr"]);
  });

  it("say its inputs, comfort and address in words", () => {
    expect(inputWords({ inputs: ["keyboard-mouse", "controllers", "eye-tracking", "controllers"] })).toEqual(["keyboard and mouse", "controllers", "eye tracking"]);
    expect(comfortWords({ comfort: { locomotion: "teleport", intensity: "low", seated: "supported" } })).toEqual(["teleport movement", "low intensity", "seated works"]);
    expect(comfortWords({ comfort: { seated: "required" } })).toEqual(["played seated"]);
    expect(comfortWords({ comfort: {} })).toEqual([]);
    expect(hostOf("https://museum.example/")).toBe("museum.example");
    expect(hostOf("https://worlds.example/museum/")).toBe("worlds.example/museum/");
    // A Home's address: whose it is where its site vouched for it, and else its key, cut in its middle.
    const npub = `npub1${"q".repeat(54)}wxyz`;
    const home = read({ title: "Ada's Home", url: `https://homes.example/${npub}` });
    expect(worldDetails(home, { verified: true })).toMatchObject({ host: "homes.example, Ada's Home", url: `https://homes.example/${npub}` });
    expect(worldDetails(home)).toMatchObject({ host: "homes.example/npub1qqqqq…wxyz", whose: "As announced for homes.example/npub1qqqqq…wxyz, not verified" });
    const d = worldDetails(read({ comfort: { locomotion: "smooth", intensity: "medium", seated: "supported" } }));
    expect(d).toMatchObject({ host: "museum.example", inputWords: ["controllers", "touch"], comfortWords: ["smooth movement", "medium intensity", "seated works"], intensity: "medium", seated: true });
    expect(worldDetails(read()).seated).toBe(false);
    expect(worldDetails(read()).intensity).toBeUndefined();
  });
});

describe("what a world costs", () => {
  const paid = () => read({ access: [`30078:${K}:season`, `30078:${K}:day`] });

  it("is free where it names no listing", () => {
    expect(costOf(read())).toEqual({ free: true });
  });

  it("is each listing it names, as its seller signed it, cheapest first", () => {
    expect(costOf(paid(), [listing("season", 5000, 90 * 86400), listing("day", 500, 86400)])).toEqual({
      free: false,
      known: true,
      prices: [
        { coordinate: `30078:${K}:day`, name: "day", sats: 500, term: 86400 },
        { coordinate: `30078:${K}:season`, name: "season", sats: 5000, term: 90 * 86400 },
      ],
    });
  });

  it("is paid with its price not known while none of its listings could be read: never free", () => {
    expect(costOf(paid(), [])).toEqual({ free: false, known: false, prices: [] });
  });

  it("leaves out a listing it doesn't name, or one for another world", () => {
    const other = listing("day", 1, 86400, { for: `37300:${K}:elsewhere` });
    const unnamed = listing("week", 2000, 7 * 86400);
    expect(costOf(paid(), [other, unnamed])).toEqual({ free: false, known: false, prices: [] });
  });
});
