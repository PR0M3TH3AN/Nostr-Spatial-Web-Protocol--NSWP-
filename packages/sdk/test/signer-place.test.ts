import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configure } from "../src/index.js";
import { signerPlace } from "../src/ui/identity.js";

// Where a page's signer is found (protocol/10-identity.md, "One sign-in"): never beside the world's own default Airlock.
// A world that offers no signer had one framed all the same, from its home client's `/signer/` (the stranger's walk,
// 2026-12-04, stop 12: a clean template under `npm run dev` framed https://portal.bitblocks.network/signer/, which
// answers 404 and refuses to be framed).
describe("where this page's signer is", () => {
  let kept: Map<string, string>;
  const AIRLOCK = "https://portal.example/go/";
  beforeEach(() => {
    kept = new Map();
    vi.stubGlobal("window", { sessionStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) } });
    configure({ defaultAirlock: AIRLOCK, defaultSigner: null });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    configure({ defaultSigner: null });
  });

  it("is nowhere for someone no client brought, where the world offers none: not beside its own default Airlock", () => {
    expect(signerPlace()).toEqual({ under: undefined, airlock: null });
  });

  it("is the one the world offers, for someone no client brought", () => {
    configure({ defaultSigner: "https://sign.example/" });
    expect(signerPlace()).toEqual({ under: "https://sign.example/", airlock: null });
  });

  it("is beside the Airlock of the client that brought them, where it named none; or where it said", () => {
    kept.set("nswp:return-airlock", "https://client.example/go/");
    expect(signerPlace()).toEqual({ under: undefined, airlock: "https://client.example/go/" });
    kept.set("nswp:signer", "https://client-sign.example/");
    expect(signerPlace().under).toBe("https://client-sign.example/");
  });
});
