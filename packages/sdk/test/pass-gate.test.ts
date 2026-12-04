import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildRoomPass, finalizeEvent, getPublicKey } from "@nswp/core";
import { arrival, configure } from "../src/index.js";
import type { WorldSigner } from "../src/signer.js";
import { byName, hereAs, useWorldSigner } from "../src/ui/identity.js";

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

describe("the path that matters stays whole: a pass the page's own signer gave is believed, and the room joins with it", () => {
  let kept: Map<string, string>;
  const signerAt = "https://sign.example/";
  const sessionHex = (b: Uint8Array) => Buffer.from(b).toString("hex");
  const handedSigner = (pubkey: string, guest = false) =>
    ({ state: "unlocked", pubkey, name: guest ? "Guest" : "Someone", guest, onChange: () => () => {}, dispose: () => {} }) as unknown as WorldSigner;
  let RoomSession: typeof import("../src/room.js").RoomSession;
  beforeEach(async () => {
    kept = new Map();
    vi.stubGlobal("window", { sessionStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) } });
    vi.stubGlobal("location", { origin: WORLD, hostname: "world.example", pathname: "/", href: `${WORLD}/` });
    vi.stubGlobal("RTCPeerConnection", class {
      close() {}
    });
    ({ RoomSession } = await import("../src/room.js"));
    configure({ defaultAirlock: "https://portal.example/go/", defaultSigner: signerAt, trustedClients: null });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    configure({ defaultSigner: null, trustedClients: null });
  });
  /** The signer gives a pass for a session key it made, and the page keeps it (`arrival.keepIdentity`, as `seekPass` does). */
  const givenBySigner = (by: Uint8Array, session: Uint8Array) => {
    const pass = finalizeEvent(buildRoomPass({ session: getPublicKey(session), origin: WORLD, name: "Someone", createdAt: now() }), by);
    expect(arrival.keepIdentity(pass, sessionHex(session))).toBe(true);
    return pass;
  };

  it("for someone signed in: who they are here, and the room is theirs by it", () => {
    const visitor = key(11);
    const session = key(12);
    givenBySigner(visitor, session);
    useWorldSigner(handedSigner(getPublicKey(visitor)));
    expect(hereAs()?.pubkey).toBe(getPublicKey(visitor));
    const s = new RoomSession({ world: `${WORLD}/`, relays: [], identity: hereAs() });
    expect(s.self).toMatchObject({ guest: false, identity: getPublicKey(visitor), pubkey: getPublicKey(session) });
  });

  it("for the automatic guest, whose key the signer holds and signs the pass with: the same", () => {
    const guest = key(13);
    const session = key(14);
    givenBySigner(guest, session);
    useWorldSigner(handedSigner(getPublicKey(guest), true));
    expect(hereAs()?.pubkey).toBe(getPublicKey(guest));
    const s = new RoomSession({ world: `${WORLD}/`, relays: [], identity: hereAs() });
    expect(s.self).toMatchObject({ guest: false, identity: getPublicKey(guest) });
  });

  it("a pass no signer of the page holds the key of is believed nowhere: the room joins with a throwaway key of its own", () => {
    const someone = key(15);
    givenBySigner(someone, key(16));
    useWorldSigner(handedSigner(getPublicKey(key(17))));
    expect(hereAs()).toBeUndefined();
    const s = new RoomSession({ world: `${WORLD}/`, relays: [], identity: hereAs() });
    expect(s.self.guest).toBe(true);
    expect(s.self.pubkey).not.toBe(getPublicKey(key(16)));
  });

  it("the engine's arrival and an item's credit go by the same gate", () => {
    const root = join(import.meta.dirname, "../../..");
    expect(readFileSync(join(root, "packages/sdk/src/engine.ts"), "utf8")).toContain("const who = hereAs();");
    expect(readFileSync(join(root, "packages/sdk/src/engine-items.ts"), "utf8")).toContain("hereAs()?.pubkey");
  });
});

describe("on a page that names a signer, a room never took a pass its signer doesn't hold (`byName`)", () => {
  let kept: Map<string, string>;
  beforeEach(() => {
    kept = new Map();
    vi.stubGlobal("window", { sessionStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) } });
    vi.stubGlobal("location", { origin: WORLD, hostname: "world.example", pathname: "/", href: `${WORLD}/` });
    configure({ defaultAirlock: "https://portal.example/go/", defaultSigner: "https://sign.example/", trustedClients: null });
    // A pass kept for the tab, as an arrival can carry one: made with a key no signer of the page holds.
    const pass = finalizeEvent(buildRoomPass({ session: getPublicKey(key(22)), origin: WORLD, name: "Someone else", createdAt: now() }), key(21));
    kept.set("nswp:pass", JSON.stringify({ pass, sessionKey: Buffer.from(key(22)).toString("hex") }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    configure({ defaultSigner: null, trustedClients: null });
  });
  const signer = (state: "unlocked" | "locked", pubkey: string) =>
    ({ state, pubkey, name: "", onChange: () => () => {}, dispose: () => {}, whenAnswered: async () => {}, passWithGrant: async () => null }) as unknown as WorldSigner;

  it("signed out: the room gets nothing, whatever pass was kept", async () => {
    useWorldSigner(signer("locked", getPublicKey(key(23))));
    expect(await byName(arrival.identity())).toBeUndefined();
  });

  it("signed in as someone else: the room gets nothing of the kept pass", async () => {
    useWorldSigner(signer("unlocked", getPublicKey(key(23))));
    expect(await byName(arrival.identity())).toBeUndefined();
  });
});
