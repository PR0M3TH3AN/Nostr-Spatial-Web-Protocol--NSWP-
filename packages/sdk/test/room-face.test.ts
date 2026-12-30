import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getPublicKey } from "@nswp/core";

/**
 * The emoji on a member's face (NSWP-06, the `face` word; the chat's `/face`): one emoji, said with their look, taken
 * at most once in two seconds from a member. As in room-avatar.test.ts, a session is stood up with stand-ins for the
 * other members' connections and handed what a channel would.
 */
const WORLD = "https://world.example/";
const key = (n: number) => sha256(utf8ToBytes(`nswp room face test key ${n}`));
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
  const faces: [string, string][] = [];
  s.on("face", (m: Member, emoji: string) => faces.push([m.pubkey.slice(0, 4), emoji]));
  const internals = s as unknown as { createPeer(pubkey: string): { member: Member; open: boolean; pose?: unknown }; wirePoseChannel(peer: unknown, ch: unknown): void };
  const arrive = (n: number) => {
    const pubkey = getPublicKey(key(100 + n));
    const peer = internals.createPeer(pubkey);
    const sent: string[] = [];
    const ch: Record<string, unknown> = { readyState: "open", send: (t: string) => void sent.push(t) };
    internals.wirePoseChannel(peer, ch);
    (ch.onopen as () => void)();
    const say = (text: string) => (ch.onmessage as (e: { data: string }) => void)({ data: text });
    return { member: peer.member, say, sent };
  };
  return { s, faces, arrive };
}

describe("the emoji on a member's face", () => {
  it("is one emoji, kept whole; anything else is nothing; and the same said again is nothing new", () => {
    const r = room();
    const ada = r.arrive(1);
    ada.say("face:👍🏽");
    expect(ada.member.face).toBe("👍🏽");
    ada.say("face:👍🏽");
    expect(r.faces).toHaveLength(1);
    vi.advanceTimersByTime(2500);
    ada.say("face:hello");
    expect(ada.member.face).toBeUndefined();
    expect(r.faces.at(-1)?.[1]).toBe("");
  });
  it("is taken at most once in two seconds from one member", () => {
    const r = room();
    const ada = r.arrive(1);
    ada.say("face:😀");
    ada.say("face:😢");
    expect(ada.member.face).toBe("😀");
    vi.advanceTimersByTime(2100);
    ada.say("face:😢");
    expect(ada.member.face).toBe("😢");
  });
  it("is said by this visitor to everyone, a few times, and with their look to anyone who comes in later", () => {
    const r = room();
    const ben = r.arrive(2);
    r.s.setFace("🎉 and words");
    // Not one emoji alone: nothing to show.
    r.s.setFace("hello");
    expect(r.s.self.face).toBeUndefined();
    r.s.setFace("🎉");
    expect(r.s.self.face).toBe("🎉");
    // Someone coming in later is told it with the rest of how this visitor looks.
    const cal = r.arrive(3);
    expect(cal.sent.some((t) => t === "face:🎉")).toBe(true);
    void ben;
    r.s.setFace("");
    expect(r.s.self.face).toBeUndefined();
  });
});

describe("the hat on a member's head (the `wear` word)", () => {
  const party = `37303:${"a".repeat(64)}:party`;
  it("is a hat's coordinate and its colours; the same said again is nothing new; `wear:` alone is none", () => {
    const r = room();
    const worn: { item: string; tints: Record<string, string> }[] = [];
    r.s.on("wearing", (_m: Member, w: { item: string; tints: Record<string, string> }) => worn.push(w));
    const ada = r.arrive(1);
    ada.say(`wear:${party} tint:cone=ff5fa2,pom=ffe14d`);
    expect(ada.member.wearing).toEqual({ item: party, tints: { cone: "#ff5fa2", pom: "#ffe14d" } });
    ada.say(`wear:${party} tint:cone=ff5fa2,pom=ffe14d`);
    expect(worn).toHaveLength(1);
    // Her own colours changed: said again.
    ada.say(`wear:${party} tint:cone=46d95a`);
    expect(worn.at(-1)).toEqual({ item: party, tints: { cone: "#46d95a" } });
    // Anything unreadable is ignored; "wear:" is nothing on her head.
    ada.say("wear:https://evil.example/hat");
    expect(ada.member.wearing?.item).toBe(party);
    ada.say("wear:");
    expect(ada.member.wearing).toBeUndefined();
    expect(worn.at(-1)).toEqual({ item: "", tints: {} });
  });
  it("is said by this visitor to everyone, and to anyone who comes in later", () => {
    const r = room();
    const ben = r.arrive(2);
    r.s.setWearing(party, { cone: "#ff5fa2" });
    expect(r.s.self.wearing).toEqual({ item: party, tints: { cone: "#ff5fa2" } });
    expect(ben.sent).toContain(`wear:${party} tint:cone=ff5fa2`);
    const cal = r.arrive(3);
    expect(cal.sent).toContain(`wear:${party} tint:cone=ff5fa2`);
    r.s.setWearing("");
    expect(r.s.self.wearing).toBeUndefined();
    expect(ben.sent.at(-1)).toBe("wear:");
  });
});

describe("the lamp and the laser of what a member holds (the `lit` word)", () => {
  const rifle = `37303:${"a".repeat(64)}:rifle`;
  it("is said to everyone, and to whoever comes in later while one is on; another thing in hand begins dark", () => {
    const r = room();
    const ben = r.arrive(2);
    r.s.setHolding(rifle);
    r.s.tellPlay("lit:");
    expect(r.arrive(3).sent.some((t) => t.startsWith("lit:"))).toBe(false);
    r.s.tellPlay("lit:lamp,laser");
    expect(ben.sent).toContain("lit:lamp,laser");
    expect(r.arrive(4).sent).toContain("lit:lamp,laser");
    r.s.setHolding(`37303:${"a".repeat(64)}:dart-blaster`);
    expect(r.arrive(5).sent.some((t) => t.startsWith("lit:"))).toBe(false);
  });
  it("is passed on to whoever draws the room", () => {
    const r = room();
    const heard: string[] = [];
    r.s.on("play", (_m: Member, said: string) => heard.push(said));
    r.arrive(1).say("lit:laser");
    expect(heard).toEqual(["lit:laser"]);
  });
});
