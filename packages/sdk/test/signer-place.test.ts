import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { arrival, configure, namedHere } from "../src/index.js";
import { identityAction, signerNamed, signerPlace } from "../src/ui/identity.js";
import { createControls } from "../src/ui/model.js";

// Where a page's sign-in is found, and what it believes of an arrival (protocol/03-arrival.md, "What a page believes of
// an arrival"; protocol/10-identity.md, "One sign-in"). An arrival is written by a link: its word for where to sign in,
// and for a main place's name, is believed only from a site the page names itself. A page that names no signer frames
// none (the stranger's walk, 2026-12-04, stop 12).
describe("where this page's signer is, and what it believes of an arrival", () => {
  let kept: Map<string, string>;
  const AIRLOCK = "https://portal.example/go/";
  const OWN = "https://sign.example/";
  const STRANGE = "https://elsewhere.example";
  beforeEach(() => {
    kept = new Map();
    vi.stubGlobal("window", { sessionStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) } });
    vi.stubGlobal("location", { origin: "https://world.example", hostname: "world.example" });
    configure({ defaultAirlock: AIRLOCK, defaultSigner: OWN, trustedClients: null, defaultMain: null });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    configure({ defaultSigner: null, trustedClients: null, defaultMain: null });
  });
  const brought = (o: { airlock?: string; signer?: string; main?: { title: string; url: string } }) => {
    if (o.airlock) kept.set("nswp:return-airlock", o.airlock);
    if (o.signer) kept.set("nswp:signer", o.signer);
    if (o.main) kept.set("nswp:main-place", JSON.stringify(o.main));
  };

  it("names its own signer's site and its default Airlock's, and no other unless it says so", () => {
    expect([namedHere(OWN), namedHere("https://portal.example/elsewhere/"), namedHere(`${STRANGE}/`), namedHere(""), namedHere("not an address")]).toEqual([true, true, false, false, false]);
    configure({ trustedClients: [`${STRANGE}/go/`] });
    expect(namedHere(`${STRANGE}/signer/`)).toBe(true);
    expect(() => configure({ trustedClients: ["http://insecure.example/"] })).toThrow();
  });

  it("someone no client brought, where the world names none: nothing at all, not beside its own default Airlock", () => {
    configure({ defaultSigner: null });
    expect(signerPlace()).toEqual({ under: undefined, airlock: null });
  });

  it("someone no client brought: the world's own", () => {
    expect(signerPlace()).toEqual({ under: OWN, airlock: null });
    expect(signerNamed()).toBe(true);
  });

  it("an arrival's signer on a site the page doesn't name is dropped, and the page goes on with its own", () => {
    brought({ airlock: AIRLOCK, signer: `${STRANGE}/` });
    expect(arrival.signer()).toBe(OWN);
    expect(signerPlace().under).toBe(OWN);
    // Named means the page's own here, never the arrival's.
    expect(signerNamed()).toBe(true);
  });

  it("an arrival's Airlock on a site the page doesn't name, with no signer: no signer from beside it, and the page's own", () => {
    brought({ airlock: `${STRANGE}/go/` });
    expect(signerPlace()).toEqual({ under: OWN, airlock: null });
    // It is still the Airlock that brought them: Home leads there, as a link may say.
    expect(arrival.returnAirlock()).toBe(`${STRANGE}/go/`);
  });

  it("the same sites, named by the page in trustedClients, are believed", () => {
    configure({ trustedClients: [STRANGE] });
    brought({ airlock: `${STRANGE}/go/`, signer: `${STRANGE}/sign/` });
    expect(signerPlace()).toEqual({ under: `${STRANGE}/sign/`, airlock: `${STRANGE}/go/` });
    kept.delete("nswp:signer");
    // A client the page names, that brought them and named no signer: its own, beside its Airlock.
    expect(signerPlace()).toEqual({ under: undefined, airlock: `${STRANGE}/go/` });
  });

  it("each by itself: an Airlock the page names is kept, and a strange signer beside it dropped", () => {
    brought({ airlock: AIRLOCK, signer: `${STRANGE}/` });
    expect(signerPlace()).toEqual({ under: OWN, airlock: AIRLOCK });
  });

  it("where it names no signer, its guest row offers a sign-in only through an Airlock on a site it names", () => {
    configure({ defaultSigner: null });
    const row = identityAction(createControls({ title: "A world" }));
    const hidden = () => (typeof row.hidden === "function" ? row.hidden() : !!row.hidden);
    // No client brought them: the way to the world's own home client, whose site it names.
    expect(hidden()).toBe(false);
    brought({ airlock: `${STRANGE}/go/` });
    expect(hidden()).toBe(true);
    configure({ trustedClients: [STRANGE] });
    expect(hidden()).toBe(false);
  });

  it("a main place's name is believed only from an Airlock on a site the page names; from any other, none is offered", () => {
    brought({ airlock: `${STRANGE}/go/`, main: { title: "Cyberspace", url: `${STRANGE}/walk/` } });
    expect(arrival.mainPlace()).toBeUndefined();
    configure({ trustedClients: [STRANGE] });
    expect(arrival.mainPlace()).toEqual({ title: "Cyberspace", url: `${STRANGE}/walk/` });
  });
});
