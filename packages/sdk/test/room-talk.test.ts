import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildSay, finalizeEvent, getPublicKey } from "@nswp/core";
import type { Member, SaidLine } from "../src/room.js";

/**
 * A room only signed-in people talk in (protocol/07-homes.md, `talk`): a guest is seen, and what they say, write and
 * share stays out, on every side. WebRTC is stood in for: what is tested is the session's own reading of a member.
 */
const key = (n: number) => sha256(utf8ToBytes(`nswp room talk test key ${n}`));
const GUEST = [["nswp:guest", "1"]];
let RoomSession: typeof import("../src/room.js").RoomSession;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
  vi.stubGlobal("location", { origin: "https://world.example", pathname: "/" });
  vi.stubGlobal("RTCPeerConnection", class {
    connectionState = "connected";
    onconnectionstatechange = null;
    ontrack: ((e: unknown) => void) | null = null;
    lines: unknown[] = [];
    close() {}
    getTransceivers() {
      return this.lines;
    }
  });
  ({ RoomSession } = await import("../src/room.js"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const pass = (session: string, id: number, extra: string[][]) =>
  JSON.stringify(finalizeEvent({ kind: 27300, created_at: Math.floor(Date.now() / 1000), tags: [["nswp:session", session], ["nswp:origin", "https://world.example"], ["expiration", String(Math.floor(Date.now() / 1000) + 3600)], ...extra], content: "" }, key(id)));

function room(opts: Partial<import("../src/room.js").JoinOptions> = {}) {
  const s = new RoomSession({ world: "https://world.example/", relays: [], talk: "signed-in", ...opts });
  const heard: string[] = [];
  s.on("said", (m: Member, l: SaidLine) => void heard.push(`${m.name}: ${l.text}`));
  s.on("value", (_m, name, value) => void heard.push(`${name}=${JSON.stringify(value)}`));
  s.on("screen", (_m, on) => void heard.push(`screen ${on}`));
  const inside = s as unknown as { createPeer(k: string): { member: Member; pc: { ontrack(e: unknown): void; lines: unknown[] } }; wirePoseChannel(peer: unknown, ch: unknown): void; checkPass(peer: unknown, text: string): void; expire(now: number): void };
  const arrive = (n: number) => {
    const session = getPublicKey(key(100 + n));
    const peer = inside.createPeer(session);
    const ch: Record<string, unknown> = { readyState: "open", send() {} };
    inside.wirePoseChannel(peer, ch);
    (ch.onopen as () => void)();
    const track = { kind: "audio", enabled: true };
    peer.pc.lines.push({ receiver: { track } });
    peer.pc.ontrack({ track, streams: [{}], transceiver: null });
    const tell = (data: string) => (ch.onmessage as (e: unknown) => void)({ data });
    let seq = 0;
    return { peer, track, tell, write: (text: string) => tell(buildSay(text)!), value: (v: unknown) => tell(`val:${++seq}:home:sketch=${JSON.stringify(v)}`), show: (id: number, extra: string[][] = [["name", "Alice"]]) => inside.checkPass(peer, pass(session, id, extra)) };
  };
  return { s, heard, arrive, inside };
}

describe("a room only signed-in people talk in", () => {
  it("shows a guest, and keeps out their voice, words and screen", () => {
    for (const extra of [null, GUEST]) {
      const r = room();
      const them = r.arrive(1);
      if (extra) them.show(1, extra);
      them.write("hello");
      them.tell("scr:1");
      expect(r.s.members).toHaveLength(1);
      expect([r.heard, them.track.enabled, !!them.peer.member.sharing]).toEqual([[], false, false]);
    }
  });

  it("hears someone from when their pass checks out, with their first words", () => {
    const r = room();
    const them = r.arrive(1);
    them.write("hello");
    vi.advanceTimersByTime(1200);
    them.show(1);
    expect([r.heard, them.track.enabled]).toEqual([["Alice: hello"], true]);
    them.write("again");
    them.tell("scr:1");
    expect(r.heard).toEqual(["Alice: hello", "Alice: again", "screen true"]);
  });

  it("drops words that waited longer than five seconds, and a guest account's for good", () => {
    const late = room();
    const them = late.arrive(1);
    them.write("hello");
    vi.advanceTimersByTime(5100);
    them.show(1);
    expect(late.heard).toEqual([]);
    const r = room();
    const guest = r.arrive(2);
    guest.write("hello");
    guest.show(2, GUEST);
    r.s.setTalk(null);
    expect(r.heard).toEqual([]);
  });

  it("holds for everyone here the moment its owner turns it on or off", () => {
    const r = room({ talk: null });
    const guest = r.arrive(1);
    const named = r.arrive(2);
    named.show(2);
    guest.write("one");
    guest.tell("scr:1");
    expect([guest.track.enabled, guest.peer.member.sharing]).toEqual([true, true]);
    r.s.setTalk("signed-in");
    guest.write("two");
    named.write("three");
    expect([guest.track.enabled, guest.peer.member.sharing, named.track.enabled]).toEqual([false, false, true]);
    expect(r.heard.filter((l) => /two|three/.test(l))).toEqual(["Alice: three"]);
    r.s.setTalk(null);
    expect([guest.track.enabled, guest.peer.member.sharing]).toEqual([true, true]);
  });

  it("keeps the latest of a world's own values from someone who may not talk, and passes on that they hold it no more", () => {
    const r = room();
    const them = r.arrive(1);
    them.value("a");
    vi.advanceTimersByTime(1500);
    them.value("b");
    expect(r.heard).toEqual([]);
    them.show(1);
    expect(r.heard).toEqual(['home:sketch="b"']);
    r.inside.expire(Math.floor(Date.now() / 1000) + 7200);
    expect(them.track.enabled).toBe(false);
    vi.advanceTimersByTime(1500);
    them.value(null);
    expect(r.heard.at(-1)).toBe("home:sketch=null");
  });

  it("sends nothing of a guest's own, and says so", () => {
    const guest = room();
    expect([guest.s.mayTalk(), guest.s.say("hello"), guest.heard]).toEqual([false, "guests", []]);
    expect(room({ talk: null }).s.say("hello")).toBe("said");
  });
});
