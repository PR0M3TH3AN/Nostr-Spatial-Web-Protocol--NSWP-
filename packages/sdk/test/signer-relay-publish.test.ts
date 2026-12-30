import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { finalizeEvent, getPublicKey, signerMessage } from "@nswp/core";

/** The world's half of `relayPublish` (protocol/10-identity.md): what is asked of the sign-in address, and when. A stand-in signer. */
const SIGN_IN = "https://signin.example";
const mine = sha256(utf8ToBytes("nswp relay publish test key"));
const me = getPublicKey(mine);
const event = finalizeEvent({ kind: 37304, created_at: 1_800_000_000, tags: [["d", "x"]], content: "" }, mine);

let hear: (e: { source: unknown; origin: string; data: unknown }) => void = () => {};
let frameWindow: { postMessage: ReturnType<typeof vi.fn> };
let signer: import("../src/signer.js").WorldSigner;
const asked = () => frameWindow.postMessage.mock.calls.map((c) => c[0] as { t: string; id: string }).filter((m) => m.t === "relayPublish");
const say = (reply: Parameters<typeof signerMessage>[0]) => hear({ source: frameWindow, origin: SIGN_IN, data: signerMessage(reply) });

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
  frameWindow = { postMessage: vi.fn() };
  const frame = { contentWindow: frameWindow, style: {}, setAttribute: () => {}, addEventListener: () => {}, remove: () => {} };
  const self = { open: () => ({}), sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} } } as unknown as Window & { parent: unknown };
  self.parent = self;
  vi.stubGlobal("window", self);
  vi.stubGlobal("document", { createElement: () => frame, body: { append: () => {} } });
  vi.stubGlobal("location", { origin: "https://world.example", hostname: "world.example", href: "https://world.example/", search: "", pathname: "/" });
  vi.stubGlobal("addEventListener", (type: string, fn: typeof hear) => {
    if (type === "message") hear = fn;
  });
  vi.stubGlobal("removeEventListener", () => {});
  const { configure } = await import("../src/index.js");
  configure({ defaultAirlock: "https://portal.example/go/", defaultSigner: `${SIGN_IN}/`, trustedClients: null });
  const { createWorldSigner } = await import("../src/signer.js");
  signer = createWorldSigner({ at: { signer: `${SIGN_IN}/signer/`, window: `${SIGN_IN}/connect/` } } as Parameters<typeof createWorldSigner>[0]);
  await vi.advanceTimersByTimeAsync(0);
});
afterEach(() => {
  signer.dispose();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("handing a record to the sign-in address for BitRelay", () => {
  it("is asked only where the sign-in address says it can, and never for a guest or another's record", async () => {
    say({ t: "state", unlocked: true, pubkey: me });
    expect(signer.canRelayPublish).toBe(false);
    expect(await signer.relayPublish(event)).toBeNull();
    say({ t: "state", unlocked: true, pubkey: me, guest: true, supportsRelayPublish: true });
    expect(signer.canRelayPublish).toBe(false);
    say({ t: "state", unlocked: true, pubkey: me, supportsRelayPublish: true });
    expect(signer.canRelayPublish).toBe(true);
    expect(await signer.relayPublish(finalizeEvent({ kind: 1, created_at: 1, tags: [], content: "" }, sha256(utf8ToBytes("another"))))).toBeNull();
    expect(asked()).toEqual([]);
    say({ t: "state", unlocked: false });
    expect(signer.canRelayPublish).toBe(false);
  });

  it("sends the record whole and gives the answer, a refusal and a silence as none", async () => {
    say({ t: "state", unlocked: true, pubkey: me, supportsRelayPublish: true });
    const first = signer.relayPublish(event);
    expect(asked()).toEqual([expect.objectContaining({ t: "relayPublish", event })]);
    say({ t: "relayPublished", id: asked()[0]!.id, ok: false, why: "unclaimed" });
    expect(await first).toEqual({ ok: false, why: "unclaimed" });
    const second = signer.relayPublish(event);
    say({ t: "refused", id: asked()[1]!.id });
    expect(await second).toBeNull();
    // How full their room is by now, where it is said, stays readable until another account is there.
    expect(signer.relayRoom).toBeNull();
    const told = signer.relayPublish(event);
    say({ t: "relayPublished", id: asked()[2]!.id, ok: true, room: 72 });
    expect(await told).toEqual({ ok: true, room: 70 });
    expect(signer.relayRoom).toBe(70);
    const silent = signer.relayPublish(event);
    say({ t: "relayPublished", id: asked()[3]!.id, ok: true });
    expect(await silent).toEqual({ ok: true });
    expect(signer.relayRoom).toBe(70);
    say({ t: "state", unlocked: true, pubkey: "b".repeat(64), supportsRelayPublish: true });
    expect(signer.relayRoom).toBeNull();
    say({ t: "state", unlocked: true, pubkey: me, supportsRelayPublish: true });
    const third = signer.relayPublish(event);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await third).toBeNull();
  });
});
