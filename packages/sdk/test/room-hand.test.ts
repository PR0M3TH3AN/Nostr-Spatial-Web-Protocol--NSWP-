import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getPublicKey } from "@nswp/core";

/**
 * Which hand a member holds things in (the room word `hand`, protocol/06-rooms.md): `hand:left` or `hand:right` and
 * nothing else, the right where nothing is said, a change taken no oftener than `HAND_SAID_MS`, said three times and to
 * anyone who comes in later where it is the left. As in room-proof.test.ts, a session is stood up with stand-ins for
 * the other members' connections.
 */
const WORLD = "https://world.example/";
const key = (n: number) => sha256(utf8ToBytes(`nswp room hand test key ${n}`));
type Member = import("../src/room.js").Member;
let RoomSession: typeof import("../src/room.js").RoomSession;
let HAND_SAID_MS: number;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
  vi.stubGlobal("location", { origin: "https://world.example", pathname: "/" });
  vi.stubGlobal("RTCPeerConnection", class {
    connectionState = "connected";
    signalingState = "stable";
    close() {}
    getTransceivers() { return []; }
  });
  ({ RoomSession, HAND_SAID_MS } = await import("../src/room.js"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function room() {
  const s = new RoomSession({ world: WORLD, relays: [] });
  const heard: string[] = [];
  s.on("hand", (_m: Member, side: "left" | "right") => void heard.push(side));
  const internals = s as unknown as { createPeer(pubkey: string): { member: Member; open: boolean; pose?: unknown }; wirePoseChannel(peer: unknown, ch: unknown): void };
  const arrive = (n: number) => {
    const peer = internals.createPeer(getPublicKey(key(100 + n)));
    const sent: string[] = [];
    const ch: Record<string, unknown> = { readyState: "open", send: (t: string) => void sent.push(t) };
    internals.wirePoseChannel(peer, ch);
    (ch.onopen as () => void)();
    (peer as { open: boolean }).open = true;
    const say = (text: string) => (ch.onmessage as (e: { data: string }) => void)({ data: text });
    return { member: peer.member, say, sent };
  };
  return { s, heard, arrive };
}

describe("which hand a member holds things in (the `hand` word)", () => {
  it("is taken only as hand:left or hand:right; the right is what nothing said means", () => {
    const r = room();
    const ada = r.arrive(1);
    expect(ada.member.heldSide).toBeUndefined();
    for (const not of ["hand:", "hand:LEFT", "hand:left ", "hand:both", "hand:left,right", "hands:left"]) ada.say(not);
    ada.say("hand:right");
    expect(r.heard).toEqual([]);
    ada.say("hand:left");
    expect(ada.member.heldSide).toBe("left");
    expect(r.heard).toEqual(["left"]);
    // The same again is nothing new.
    vi.advanceTimersByTime(HAND_SAID_MS);
    ada.say("hand:left");
    expect(r.heard).toEqual(["left"]);
    ada.say("hand:right");
    expect(ada.member.heldSide).toBeUndefined();
    expect(r.heard).toEqual(["left", "right"]);
  });

  it("takes a change no oftener than HAND_SAID_MS, and the word said again then is taken", () => {
    const r = room();
    const ada = r.arrive(1);
    ada.say("hand:left");
    ada.say("hand:right");
    expect(r.heard).toEqual(["left"]);
    vi.advanceTimersByTime(HAND_SAID_MS);
    ada.say("hand:right");
    expect(r.heard).toEqual(["left", "right"]);
  });

  it("is said three times on a change, and to someone who comes in later only where it is the left, after what is held", () => {
    const r = room();
    const ben = r.arrive(2);
    vi.advanceTimersByTime(6000);
    // The right, as at the start: nothing.
    r.s.setHeldSide("right");
    vi.advanceTimersByTime(3000);
    expect(ben.sent.filter((t) => t.startsWith("hand:"))).toEqual([]);
    r.s.setHeldSide("left");
    vi.advanceTimersByTime(3000);
    expect(ben.sent.filter((t) => t.startsWith("hand:"))).toEqual(["hand:left", "hand:left", "hand:left"]);
    r.s.setHolding(`37303:${"a".repeat(64)}:a-blaster`);
    const cal = r.arrive(3);
    const hold = cal.sent.findIndex((t) => t.startsWith("hold:"));
    const hand = cal.sent.indexOf("hand:left");
    expect(hold).toBeGreaterThanOrEqual(0);
    expect(hand).toBeGreaterThan(hold);
    // Back to the right: said, and nobody new is told anything of it.
    r.s.setHeldSide("right");
    vi.advanceTimersByTime(3000);
    expect(ben.sent.filter((t) => t === "hand:right")).toHaveLength(3);
    r.s.setHolding("");
    const dee = r.arrive(4);
    vi.advanceTimersByTime(6000);
    expect(dee.sent.some((t) => t.startsWith("hand:"))).toBe(false);
  });
});
