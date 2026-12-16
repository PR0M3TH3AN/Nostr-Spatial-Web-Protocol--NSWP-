/**
 * The door's card (docs/backlog/the-door-card.md): what a door shows of where it leads, cleaned as a browser that takes
 * doors itself reads it, and handed as `navigate`'s third argument only where there is one.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { finalizeEvent } from "@nswp/core";
import { DOOR_CARD, doorCard, portal } from "../src/index.js";

const HASH = "a".repeat(64);
const announcement = (content: string) =>
  finalizeEvent({ kind: 37300, created_at: 1_700_000_000, tags: [["d", "museum"], ["title", "The Museum"], ["r", "https://museum.example/world"]], content }, new Uint8Array(32).fill(7));

describe("doorCard", () => {
  it("has a title, or is no card: then the browser shows the door's address alone", () => {
    expect(doorCard({ title: "  The Museum  " })).toEqual({ title: "The Museum" });
    expect(doorCard({ title: "" })).toBeNull();
    expect(doorCard({ title: " \n\t " })).toBeNull();
    expect(doorCard({ title: 42 })).toBeNull();
    expect(doorCard({})).toBeNull();
  });

  it("is plain text: control characters, zero widths and the marks that turn text round become spaces", () => {
    expect(doorCard({ title: "The\u0000Mu\u202eseum\u200b\nWing", summary: "A\u2066b\tc" })).toEqual({ title: "The Mu seum Wing", summary: "A b c" });
  });

  it("cuts the title to 60 characters and the summary to 280, by characters, never inside one", () => {
    const card = doorCard({ title: "🚪".repeat(70), summary: "x".repeat(400) })!;
    expect([...card.title].length).toBe(DOOR_CARD.title);
    expect(card.title).toBe("🚪".repeat(60));
    expect(card.summary!.length).toBe(DOOR_CARD.summary);
  });

  it("keeps a picture only at an https address with a sha256: never plain http, an address with a password, or a bad hash", () => {
    const at = (url: string, sha256 = HASH) => doorCard({ title: "T", image: { url, sha256 }, logo: { url, sha256 } });
    expect(at("https://museum.example/p.webp")).toEqual({ title: "T", image: { url: "https://museum.example/p.webp", sha256: HASH }, logo: { url: "https://museum.example/p.webp", sha256: HASH } });
    expect(at("http://museum.example/p.webp")).toEqual({ title: "T" });
    expect(at("https://me:secret@museum.example/p.webp")).toEqual({ title: "T" });
    expect(at("https://museum.example/p.webp", "A".repeat(64))).toEqual({ title: "T" });
    expect(at("https://museum.example/p.webp", "a".repeat(63))).toEqual({ title: "T" });
    expect(at("not an address")).toEqual({ title: "T" });
    expect(doorCard({ title: "T", image: "https://museum.example/p.webp" })).toEqual({ title: "T" });
  });

  it("carries the announcement while the card stays within 12 KB, and leaves only it out past that", () => {
    const small = announcement("A museum of light.");
    expect(doorCard({ title: "T", summary: "S", announcement: small })).toEqual({ title: "T", summary: "S", announcement: small });
    const big = announcement("x".repeat(DOOR_CARD.bytes));
    expect(doorCard({ title: "T", summary: "S", announcement: big })).toEqual({ title: "T", summary: "S" });
    expect(doorCard({ title: "T", announcement: { kind: 37300 } })).toEqual({ title: "T" });
  });
});

describe("portal.go hands the card to a browser that takes doors itself", () => {
  let navigate: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    vi.useFakeTimers();
    navigate = vi.fn();
    const page = new EventTarget();
    vi.stubGlobal("window", { nswp: { navigate } });
    vi.stubGlobal("document", { visibilityState: "visible" });
    vi.stubGlobal("addEventListener", page.addEventListener.bind(page));
    vi.stubGlobal("removeEventListener", page.removeEventListener.bind(page));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const DEST = { url: "https://museum.example/world" };

  it("as its third argument", async () => {
    const card = doorCard({ title: "The Museum" })!;
    const going = portal.go(DEST, { card });
    await vi.advanceTimersByTimeAsync(0);
    await going;
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate.mock.calls[0]).toHaveLength(3);
    expect(navigate.mock.calls[0]![2]).toEqual({ title: "The Museum" });
  });

  it("and with none, two arguments, as before", async () => {
    for (const card of [undefined, null]) {
      navigate.mockClear();
      const going = portal.go(DEST, card === null ? { card } : {});
      await vi.advanceTimersByTimeAsync(0);
      await going;
      expect(navigate.mock.calls[0]).toHaveLength(2);
    }
  });
});
