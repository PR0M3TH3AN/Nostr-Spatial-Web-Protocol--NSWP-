import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildRoomPass, finalizeEvent, getPublicKey } from "@nswp/core";
import { arrival, configure } from "../src/index.js";
import type { WorldSigner } from "../src/signer.js";
import { hereAs, useWorldSigner } from "../src/ui/identity.js";

// Who the visitor is here, by one gate (`hereAs`; protocol/10-identity.md, "A pass from the signer"): a pass kept for
// the tab counts only while a signer this page has (named, or handed over) is unlocked for this world and holds the
// pass's own key. With no signer, no pass. The room, an engine's arrival and an item's credit all ask it.
const WORLD = "https://world.example";
const key = (n: number) => new Uint8Array(32).fill(n);
const now = () => Math.floor(Date.now() / 1000);

describe("who the visitor is here, by one gate", () => {
  let kept: Map<string, string>;
  const passer = key(7);
  const session = key(9);
  beforeEach(() => {
    kept = new Map();
    vi.stubGlobal("window", { sessionStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) } });
    vi.stubGlobal("location", { origin: WORLD, hostname: "world.example", href: `${WORLD}/` });
    configure({ defaultAirlock: "https://portal.example/go/", defaultSigner: null, trustedClients: null });
    // A pass kept for the tab, for this origin, its session key with it.
    const pass = finalizeEvent(buildRoomPass({ session: getPublicKey(session), origin: WORLD, name: "Someone", createdAt: now() }), passer);
    kept.set("nswp:pass", JSON.stringify({ pass, sessionKey: Buffer.from(session).toString("hex") }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    configure({ defaultSigner: null, trustedClients: null });
  });
  const handed = (state: "unlocked" | "locked", pubkey: string | null) =>
    ({ state, pubkey, name: "", onChange: () => () => {}, dispose: () => {} }) as unknown as WorldSigner;

  it("the pass is read and checked, as before", () => {
    expect(arrival.identity()?.pubkey).toBe(getPublicKey(passer));
  });

  it("with no signer the page has, no pass: a guest, whatever was kept", () => {
    expect(hereAs()).toBeUndefined();
  });

  it("with a signer named and not unlocked, a guest", () => {
    configure({ defaultSigner: "https://sign.example/" });
    expect(hereAs()).toBeUndefined();
  });

  it("with a signer handed over (a client's own page), the pass counts only while it is unlocked and holds its key", () => {
    useWorldSigner(handed("unlocked", getPublicKey(key(3))));
    expect(hereAs()).toBeUndefined();
    useWorldSigner(handed("locked", getPublicKey(passer)));
    expect(hereAs()).toBeUndefined();
    useWorldSigner(handed("unlocked", getPublicKey(passer)));
    expect(hereAs()?.pubkey).toBe(getPublicKey(passer));
  });
});

describe("the room joins by the same gate", () => {
  const root = join(import.meta.dirname, "../../..");
  it("in our worlds' page and in an engine's, the room is handed hereAs, never the arrival's pass unchecked", () => {
    for (const file of ["sites/shared/world.ts", "packages/sdk/src/engine-presence.ts"]) {
      const text = readFileSync(join(root, file), "utf8");
      expect(text, file).toContain("identity: () => hereAs()");
      expect(text, file).not.toContain("identity: () => arrival.identity()");
    }
  });
});
