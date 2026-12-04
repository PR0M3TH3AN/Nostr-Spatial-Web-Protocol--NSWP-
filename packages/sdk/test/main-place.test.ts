import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { arrival, configure } from "../src/index.js";

// The client's main place, the first row of every Travel tab (protocol/03-arrival.md, "The main place"; the owner,
// 2026-12-03: "all travel tab UIs need to have it as the top link. Not home."). Said by the visitor's own client beside
// its Airlock, or, for someone who opened a world's address themselves, the world's home client's.
describe("the main place, by how the visitor came", () => {
  let kept: Map<string, string>;
  const AIRLOCK = "https://portal.example/go/";
  const CYBERSPACE = { title: "Cyberspace", url: "https://portal.example/walk/cyberspace/" };
  beforeEach(() => {
    kept = new Map();
    vi.stubGlobal("window", {
      sessionStorage: {
        getItem: (k: string) => kept.get(k) ?? null,
        setItem: (k: string, v: string) => void kept.set(k, v),
        removeItem: (k: string) => void kept.delete(k),
      },
    });
    configure({ defaultMain: null });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    configure({ defaultMain: null, trustedClients: null });
  });

  it("is none where neither the client nor the world names one", () => {
    expect(arrival.mainPlace()).toBeUndefined();
  });

  it("is the world's home client's for someone no client brought", () => {
    configure({ defaultAirlock: AIRLOCK, defaultMain: CYBERSPACE });
    expect(arrival.mainPlace()).toEqual(CYBERSPACE);
  });

  it("is their client's for someone a client brought, kept for the tab, and held to that client's Airlock", () => {
    // A client this page names (`trustedClients`): a main place's name is believed only from one (signer-place.test.ts).
    configure({ defaultAirlock: AIRLOCK, defaultMain: CYBERSPACE, trustedClients: ["https://client.example"] });
    kept.set("nswp:return-airlock", "https://client.example/go/");
    kept.set("nswp:main-place", JSON.stringify({ title: "Their square", url: "https://client.example/square/" }));
    expect(arrival.mainPlace()).toEqual({ title: "Their square", url: "https://client.example/square/" });
    // One kept that isn't on that client's site is no main place at all, never the world's in its stead.
    kept.set("nswp:main-place", JSON.stringify({ title: "Elsewhere", url: "https://elsewhere.example/" }));
    expect(arrival.mainPlace()).toBeUndefined();
  });

  it("is none for a client that brought them and named none: the world's isn't put in its place", () => {
    configure({ defaultAirlock: AIRLOCK, defaultMain: CYBERSPACE });
    kept.set("nswp:return-airlock", "https://client.example/go/");
    expect(arrival.mainPlace()).toBeUndefined();
  });

  it("takes from the world only a plain title and an https address on its Airlock's site", () => {
    configure({ defaultAirlock: AIRLOCK });
    expect(() => configure({ defaultMain: { title: "Cyberspace", url: "https://elsewhere.example/walk/" } })).toThrow();
    expect(() => configure({ defaultMain: { title: "Cyberspace", url: "http://portal.example/walk/" } })).toThrow();
    expect(() => configure({ defaultMain: { title: "Cyber\u202espace", url: CYBERSPACE.url } })).toThrow();
    expect(() => configure({ defaultMain: { title: "", url: CYBERSPACE.url } })).toThrow();
    configure({ defaultMain: CYBERSPACE });
    configure({ defaultMain: null });
    expect(arrival.mainPlace()).toBeUndefined();
  });

  it("is an engine's to name in start(), held to the same rule, and none where it isn't kept", async () => {
    const engine = await import("../src/engine.js");
    const start = (o: unknown) => {
      try {
        engine.start(JSON.stringify(o));
      } catch {
        /* what start() returns needs a page; what it configured is what is checked here */
      }
    };
    start({ airlock: AIRLOCK, main: CYBERSPACE });
    expect(arrival.mainPlace()).toEqual(CYBERSPACE);
    configure({ defaultMain: null });
    start({ airlock: AIRLOCK, main: { title: "Cyberspace", url: "https://elsewhere.example/walk/" } });
    expect(arrival.mainPlace()).toBeUndefined();
  });
});
