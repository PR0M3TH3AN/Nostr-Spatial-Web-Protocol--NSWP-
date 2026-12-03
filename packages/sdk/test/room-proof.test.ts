import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getPublicKey } from "@nswp/core";

/**
 * The proof beside a paid thing held or worn (the room word `proof`; protocol/10-identity.md, "A proof's form"): only
 * its form is read by the room, the newest two are kept, two new ones are taken at once and then one each 2 s, and it
 * is said with the rest of how a visitor looks to anyone who comes in later. As in room-face.test.ts, a session is
 * stood up with stand-ins for the other members' connections. The proofs are BitUnlock's own (vectors/proofs.json).
 */
const WORLD = "https://world.example/";
const key = (n: number) => sha256(utf8ToBytes(`nswp room proof test key ${n}`));
const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const v = JSON.parse(readFileSync(join(root, "vectors/proofs.json"), "utf8")) as { fromBitUnlock: { proofs: { word: string }[] } };
const [HAT, WORLDTIME, GIFT] = v.fromBitUnlock.proofs.map((p) => p.word) as [string, string, string];
type Member = import("../src/room.js").Member;
let RoomSession: typeof import("../src/room.js").RoomSession;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
  vi.stubGlobal("location", { origin: "https://world.example", pathname: "/" });
  vi.stubGlobal("RTCPeerConnection", class {
    connectionState = "connected";
    signalingState = "stable";
    close() {}
    getTransceivers() { return []; }
  });
  ({ RoomSession } = await import("../src/room.js"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function room() {
  const s = new RoomSession({ world: WORLD, relays: [] });
  const heard: string[][] = [];
  s.on("proofs", (_m: Member, proofs: readonly string[]) => heard.push([...proofs]));
  const internals = s as unknown as { createPeer(pubkey: string): { member: Member; open: boolean; pose?: unknown }; wirePoseChannel(peer: unknown, ch: unknown): void };
  const arrive = (n: number) => {
    const peer = internals.createPeer(getPublicKey(key(100 + n)));
    const sent: string[] = [];
    const ch: Record<string, unknown> = { readyState: "open", send: (t: string) => void sent.push(t) };
    internals.wirePoseChannel(peer, ch);
    (ch.onopen as () => void)();
    const say = (text: string) => (ch.onmessage as (e: { data: string }) => void)({ data: text });
    return { member: peer.member, say, sent };
  };
  return { s, heard, arrive };
}

describe("a proof beside a paid thing (the `proof` word)", () => {
  it("is taken only in its exact form; the same again is nothing new; the newest two are kept", () => {
    const r = room();
    const ada = r.arrive(1);
    ada.say(`proof:${HAT}`);
    ada.say(`proof:${HAT}`);
    ada.say(`proof:${HAT.toUpperCase()}`);
    ada.say(`proof:${HAT}.`);
    ada.say("proof:");
    expect(ada.member.proofs).toEqual([HAT]);
    expect(r.heard).toEqual([[HAT]]);
    ada.say(`proof:${WORLDTIME}`);
    expect(ada.member.proofs).toEqual([WORLDTIME, HAT]);
    vi.advanceTimersByTime(2100);
    ada.say(`proof:${GIFT}`);
    expect(ada.member.proofs).toEqual([GIFT, WORLDTIME]);
  });

  it("takes two new ones at once, then one every two seconds", () => {
    const r = room();
    const ada = r.arrive(1);
    ada.say(`proof:${HAT}`);
    ada.say(`proof:${WORLDTIME}`);
    ada.say(`proof:${GIFT}`);
    expect(ada.member.proofs).toEqual([WORLDTIME, HAT]);
    vi.advanceTimersByTime(1900);
    ada.say(`proof:${GIFT}`);
    expect(ada.member.proofs).toEqual([WORLDTIME, HAT]);
    vi.advanceTimersByTime(200);
    ada.say(`proof:${GIFT}`);
    expect(ada.member.proofs).toEqual([GIFT, WORLDTIME]);
  });

  it("is said by this visitor a few times when new, to anyone who comes in later, and never otherwise", () => {
    const r = room();
    const ben = r.arrive(2);
    r.s.setProofs([HAT, "not a proof", HAT]);
    expect(r.s.self.proofs).toEqual([HAT]);
    expect(ben.sent.filter((t) => t === `proof:${HAT}`)).toHaveLength(1);
    vi.advanceTimersByTime(1500);
    expect(ben.sent.filter((t) => t === `proof:${HAT}`)).toHaveLength(3);
    // The same again: nothing more is said.
    r.s.setProofs([HAT]);
    vi.advanceTimersByTime(3000);
    expect(ben.sent.filter((t) => t === `proof:${HAT}`)).toHaveLength(3);
    // Someone who comes in later is told it, after what this visitor holds and wears.
    r.s.setHolding(`37303:${"a".repeat(64)}:a-hat`);
    const cal = r.arrive(3);
    const hold = cal.sent.findIndex((t) => t.startsWith("hold:"));
    const proof = cal.sent.findIndex((t) => t === `proof:${HAT}`);
    expect(hold).toBeGreaterThanOrEqual(0);
    expect(proof).toBeGreaterThan(hold);
    // None any more: nothing is said, and nobody new is told one.
    r.s.setProofs([]);
    expect(r.s.self.proofs).toBeUndefined();
    const dee = r.arrive(4);
    vi.advanceTimersByTime(6000);
    expect(dee.sent.some((t) => t.startsWith("proof:"))).toBe(false);
  });
});
