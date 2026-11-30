import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildSignal, getPublicKey, packPose } from "@nswp/core";

/**
 * Someone gone from a room, and where they went from (gone.ts; presence.ts, `onGone`): the place they last sent,
 * at their goodbye, or nowhere where none was heard in the last 3 s. A room is WebRTC, which a unit test doesn't
 * have, so as in room-rules.test.ts the other members' connections are stand-ins handed what a channel would, and
 * a goodbye comes as the signal a relay would bring.
 */
const WORLD = "https://world.example/";
const key = (n: number) => sha256(utf8ToBytes(`nswp gone test key ${n}`));

let RoomSession: typeof import("../src/room.js").RoomSession;
let gone: typeof import("../src/gone.js");
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
  vi.stubGlobal("location", { origin: "https://world.example", pathname: "/" });
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("RTCPeerConnection", class {
    connectionState = "connected";
    signalingState = "stable";
    ontrack: ((e: unknown) => void) | null = null;
    onconnectionstatechange: (() => void) | null = null;
    close() {}
    getTransceivers() { return []; }
  });
  ({ RoomSession } = await import("../src/room.js"));
  gone = await import("../src/gone.js");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function room() {
  const s = new RoomSession({ world: WORLD, relays: [] });
  const told: [string, number[] | null][] = [];
  let quitting = false;
  let hidden = false;
  gone.goneFrom(s, { tell: (who, at) => told.push([who, at ? at.toArray() : null]), quitting: () => quitting, hidden: () => hidden });
  const internals = s as unknown as { topic: string; createPeer(pubkey: string): { member: { pubkey: string } }; wirePoseChannel(peer: unknown, ch: unknown): void; onEvent(raw: unknown): Promise<void> };
  const arrive = (n: number) => {
    const secret = key(100 + n);
    const pubkey = getPublicKey(secret);
    const peer = internals.createPeer(pubkey);
    const ch: Record<string, unknown> = { readyState: "open", send() {} };
    internals.wirePoseChannel(peer, ch);
    (ch.onopen as () => void)();
    return {
      pubkey,
      /** They send where they are. */
      at: (x: number, y: number, z: number) => (ch.onmessage as (e: { data: unknown }) => void)({ data: packPose({ head: { position: [x, y, z], quaternion: [0, 0, 0, 1] } }) }),
      /** Their goodbye, as a relay brings it. */
      bye: () => internals.onEvent(buildSignal(internals.topic, secret, s.self.pubkey, { t: "bye" })),
    };
  };
  return { s, told, arrive, quit: (q: boolean) => (quitting = q), hide: (h: boolean) => (hidden = h) };
}

describe("someone gone, and where they went from", () => {
  it("is told at their goodbye, with the place they last sent", async () => {
    const r = room();
    const them = r.arrive(1);
    them.at(1, 1.6, -3);
    vi.advanceTimersByTime(1000);
    them.at(2, 1.6, -4);
    await them.bye();
    expect(r.told.map(([who]) => who)).toEqual([them.pubkey]);
    const [x, y, z] = r.told[0]![1]!;
    expect([x, y, z].map((n) => Math.round(n! * 1000) / 1000)).toEqual([2, 1.6, -4]);
  });

  it("is told with no place where none was heard in the last 3 s", async () => {
    const r = room();
    const them = r.arrive(2);
    them.at(2, 1.6, -4);
    vi.advanceTimersByTime(gone.GONE_FRESH_MS + 1);
    await them.bye();
    expect(r.told).toEqual([[them.pubkey, null]]);
    // Nor anywhere for someone who never said where they were.
    const quiet = r.arrive(3);
    await quiet.bye();
    expect(r.told.at(-1)).toEqual([quiet.pubkey, null]);
  });

  it("is told with no place while nobody is drawn, and not at all as the visitor leaves, or for someone blocked", async () => {
    const r = room();
    const a = r.arrive(4);
    a.at(0, 1.6, 0);
    r.hide(true);
    await a.bye();
    expect(r.told).toEqual([[a.pubkey, null]]);
    r.hide(false);
    const blocked = r.arrive(6);
    blocked.at(0, 1.6, 0);
    r.s.block(blocked.pubkey);
    expect(r.told).toHaveLength(1);
    const b = r.arrive(5);
    b.at(0, 1.6, 0);
    r.quit(true);
    r.s.leave();
    expect(r.told).toHaveLength(1);
  });
});
