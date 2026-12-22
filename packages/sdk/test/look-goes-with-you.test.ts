/**
 * Your look goes with you (protocol/05-looks.md): at the top of a tab only an Airlock arrival sets or clears the look,
 * and a reload or a link inside the world keeps it; under a client its first word rules, waited for up to
 * `CLIENT_WORD_MS`, believed only from a client the page names, and a word that comes later still wins. The page's
 * window, its tab's storage and its history are stand-ins; each case loads the kit afresh.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { encodeArrival, encodeLook, encodeNaddr, generatedLook } from "@nswp/core";

const WORLD = "https://gallery.example";
const CLIENT = "https://portal.bitblocks.network";
const L1 = encodeLook({ ...generatedLook("guest-first-look"), light: "#47f561" }, "guest-first-look");
const L2 = encodeLook({ ...generatedLook("guest-second-look"), light: "#ff3b3b" }, "guest-second-look");
const NOTE = encodeNaddr({ kind: 37301, pubkey: "a".repeat(64), identifier: "default" });

const g = globalThis as Record<string, unknown>;
let saved: Record<string, unknown>;
let kept: Map<string, string>;
const page = (o: { framed: boolean; hash?: string }) => {
  const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
  const win: Record<string, unknown> = { sessionStorage: storage };
  win.parent = o.framed ? {} : win;
  Object.assign(globalThis, {
    window: win,
    location: { origin: WORLD, href: `${WORLD}/${o.hash ?? ""}`, hash: o.hash ?? "", pathname: "/", search: "", hostname: "gallery.example" },
    history: { state: null, replaceState: () => {} },
    addEventListener: () => {},
    removeEventListener: () => {},
  });
};
const fresh = async () => {
  vi.resetModules();
  const index = await import("../src/index.js");
  const frame = await import("../src/client-frame.js");
  index.configure({ defaultAirlock: `${CLIENT}/go/` });
  return { ...index, ...frame };
};
const fromAirlock = (extra: Record<string, unknown> = {}) => `#nswp=${encodeArrival({ airlock: `${CLIENT}/go/`, ...extra })}`;

beforeEach(() => {
  saved = { location: g.location, window: g.window, history: g.history, addEventListener: g.addEventListener, removeEventListener: g.removeEventListener };
  kept = new Map();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  Object.assign(globalThis, saved);
});

describe("your look, at the top of a tab", () => {
  it("is set or cleared only by an Airlock's arrival; a reload or another fragment keeps it", async () => {
    page({ framed: false, hash: fromAirlock({ look: L1, avatar: NOTE }) });
    let k = await fresh();
    k.arrival.read();
    expect([k.arrival.look(), k.arrival.avatar()]).toEqual([L1, NOTE]);
    // A reload: no fragment, the tab's own look.
    page({ framed: false });
    k = await fresh();
    k.arrival.read();
    expect(k.arrival.look()).toBe(L1);
    // A fragment that isn't an Airlock's (a world's own link with an arrival in it) leaves it as it is.
    page({ framed: false, hash: `#nswp=${encodeArrival({ joined: true })}` });
    k = await fresh();
    k.arrival.read();
    expect(k.arrival.look()).toBe(L1);
    // An Airlock's arrival with no look: plain, the note with it.
    page({ framed: false, hash: fromAirlock() });
    k = await fresh();
    k.arrival.read();
    expect([k.arrival.look(), k.arrival.avatar()]).toEqual([undefined, undefined]);
  });
});

describe("your look, under a client", () => {
  it("waits for the client's first word, and takes its look over the fragment's", async () => {
    page({ framed: true, hash: fromAirlock({ look: L1 }) });
    const k = await fresh();
    k.arrival.read();
    // Held: nothing taken yet.
    expect(k.arrival.look()).toBeUndefined();
    let told = 0;
    k.arrival.onLook(() => told++);
    k.heardClientHas(null, CLIENT, { look: L2, avatar: NOTE });
    expect([k.arrival.look(), k.arrival.avatar(), told]).toEqual([L2, NOTE, 1]);
    // The fragment's never comes after it.
    vi.advanceTimersByTime(k.CLIENT_WORD_MS * 2);
    expect(k.arrival.look()).toBe(L2);
  });

  it("takes the client's plain over the fragment's look, and clears the kept one", async () => {
    kept.set("nswp:look", L1);
    page({ framed: true, hash: fromAirlock({ look: L1, avatar: NOTE }) });
    const k = await fresh();
    k.arrival.read();
    k.heardClientHas(null, CLIENT, { look: null });
    expect([k.arrival.look(), k.arrival.avatar()]).toEqual([undefined, undefined]);
  });

  it("takes the Airlock arrival's look after the wait where no word came, and a later word still wins", async () => {
    page({ framed: true, hash: fromAirlock({ look: L1 }) });
    const k = await fresh();
    k.arrival.read();
    vi.advanceTimersByTime(k.CLIENT_WORD_MS - 1);
    expect(k.arrival.look()).toBeUndefined();
    vi.advanceTimersByTime(1);
    expect(k.arrival.look()).toBe(L1);
    let told = 0;
    k.arrival.onLook(() => told++);
    k.heardClientHas(null, CLIENT, { look: L2 });
    expect([k.arrival.look(), told]).toEqual([L2, 1]);
  });

  it("believes no word about the look from a page it doesn't name, and one that says nothing changes nothing", async () => {
    page({ framed: true, hash: fromAirlock({ look: L1 }) });
    let k = await fresh();
    k.arrival.read();
    k.heardClientHas(null, "https://evil.example", { look: L2 });
    // The fragment's, at once, not the stranger's.
    expect(k.arrival.look()).toBe(L1);
    // A reload under a client that says nothing of the look: the tab's look stays.
    page({ framed: true });
    k = await fresh();
    k.arrival.read();
    k.heardClientHas(null, CLIENT, {});
    vi.advanceTimersByTime(k.CLIENT_WORD_MS * 2);
    expect(k.arrival.look()).toBe(L1);
    // A reload where the client's word says a look: that one, every load.
    page({ framed: true });
    k = await fresh();
    k.arrival.read();
    k.heardClientHas(null, CLIENT, { look: L2 });
    expect(k.arrival.look()).toBe(L2);
  });

  it("takes the word of a client on the page's own site, where the page doesn't name it; not one sandboxed page's of another", async () => {
    const at = async (origin: string) => {
      page({ framed: true, hash: fromAirlock({ look: L1 }) });
      g.location = { ...(g.location as object), origin };
      const k = await fresh();
      k.arrival.read();
      k.heardClientHas(null, origin, { look: L2 });
      return k.arrival.look();
    };
    expect(await at(WORLD)).toBe(L2);
    kept.clear();
    expect(await at("null")).toBe(L1);
  });
});
