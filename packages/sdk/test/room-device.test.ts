import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildDeviceGrant, buildRoomPass, finalizeEvent, getPublicKey, type NostrEvent } from "@nswp/core";

/**
 * A pass made by a headset's own key, in a room (protocol/10-identity.md, "A device's own key"; protocol/06-rooms.md,
 * `device:`). The headset says the grant from the phone just before its pass; the room checks the pass with it, and
 * then the member is the identity. The channel keeps no order, so a grant that comes after the pass still counts. As
 * in room-rules.test.ts, the other members' connections are stand-ins, handed what a member's channel would.
 */
const WORLD = "https://world.example/";
const key = (n: number) => sha256(utf8ToBytes(`nswp room device test key ${n}`));
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
type Session = import("../src/room.js").RoomSession;
type Member = import("../src/room.js").Member;

let RoomSession: typeof import("../src/room.js").RoomSession;
let NAMED_WAIT_MS: number;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
  vi.stubGlobal("location", { origin: "https://world.example", pathname: "/" });
  vi.stubGlobal("RTCPeerConnection", class {
    connectionState = "connected";
    signalingState = "stable";
    ontrack: ((e: unknown) => void) | null = null;
    onconnectionstatechange: (() => void) | null = null;
    close() {}
    getTransceivers() { return []; }
  });
  ({ RoomSession, NAMED_WAIT_MS } = await import("../src/room.js"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const now = () => Math.floor(Date.now() / 1000);
/** The identity `id`, on its phone, grants the device key `device` passes for `origin`. */
const grantFor = (id: number, device: number, origin = WORLD) => finalizeEvent(buildDeviceGrant({ device: getPublicKey(key(device)), origin, createdAt: now() - 60 }), key(id));
/** A pass for `session`, made by the key `by`. */
const passBy = (by: number, session: string) => finalizeEvent(buildRoomPass({ session, origin: WORLD, name: "On my headset", createdAt: now() }), key(by));

function room(opts: { invited?: string[]; namedOnly?: boolean; devicesOut?: import("../src/devices-out.js").DevicesOut } = {}) {
  const s = new RoomSession({ world: WORLD, relays: [], ...opts }) as Session & Record<string, unknown>;
  const identities: Member[] = [];
  s.on("identity", (m: Member) => identities.push({ ...m }));
  const internals = s as unknown as { createPeer(pubkey: string): { member: Member }; wirePoseChannel(peer: unknown, ch: unknown): void; sweep(): void; turnedAway: Set<string> };
  const arrive = (n: number) => {
    const pubkey = getPublicKey(key(100 + n));
    const peer = internals.createPeer(pubkey);
    const ch: Record<string, unknown> = { readyState: "open", send() {} };
    internals.wirePoseChannel(peer, ch);
    (ch.onopen as () => void)();
    const say = (text: string) => (ch.onmessage as (e: { data: string }) => void)({ data: text });
    return { pubkey, member: peer.member, say, pass: (e: NostrEvent) => say(`id:${JSON.stringify(e)}`), grant: (e: NostrEvent) => say(`device:${JSON.stringify(e)}`) };
  };
  return { s, internals, arrive, identities, members: () => s.members.map((m) => m.pubkey) };
}

const ID = 1;
const HEADSET = 2;

describe("a member whose headset made their pass", () => {
  it("is the identity, once the pass checks out with the grant they said first, and shows which device", () => {
    const r = room();
    const them = r.arrive(1);
    them.grant(grantFor(ID, HEADSET));
    them.pass(passBy(HEADSET, them.pubkey));
    expect(them.member).toMatchObject({ guest: false, identity: getPublicKey(key(ID)), device: getPublicKey(key(HEADSET)), name: "On my headset" });
  });

  it("is the device key, a stranger, with no grant; and the identity once the grant comes, though after the pass", () => {
    const r = room();
    const them = r.arrive(2);
    them.pass(passBy(HEADSET, them.pubkey));
    expect(them.member.identity).toBe(getPublicKey(key(HEADSET)));
    expect(them.member.device).toBeUndefined();
    them.grant(grantFor(ID, HEADSET));
    expect(them.member).toMatchObject({ identity: getPublicKey(key(ID)), device: getPublicKey(key(HEADSET)) });
    expect(r.identities.map((m) => m.identity)).toEqual([getPublicKey(key(HEADSET)), getPublicKey(key(ID))]);
  });

  it("isn't believed on a grant for another site, or another device", () => {
    for (const grant of [grantFor(ID, HEADSET, "https://elsewhere.example"), grantFor(ID, 3)]) {
      const r = room();
      const them = r.arrive(3);
      them.grant(grant);
      them.pass(passBy(HEADSET, them.pubkey));
      expect(them.member.guest).toBe(true);
      expect(them.member.identity).toBeUndefined();
    }
  });

  it("takes no grant that isn't one, or is too long", () => {
    const r = room();
    const them = r.arrive(4);
    them.say("device:not json");
    them.say(`device:${JSON.stringify(passBy(ID, them.pubkey))}`);
    them.say(`device:${"x".repeat(2001)}`);
    them.pass(passBy(HEADSET, them.pubkey));
    expect(them.member.identity).toBe(getPublicKey(key(HEADSET)));
  });
});

describe("a headset's pass in a world by invitation", () => {
  it("is let in as the identity invited, whichever comes first, the pass or the grant", () => {
    const r = room({ invited: [getPublicKey(key(ID))] });
    const first = r.arrive(5);
    first.pass(passBy(HEADSET, first.pubkey));
    expect(r.internals.turnedAway.has(first.pubkey)).toBe(false);
    first.grant(grantFor(ID, HEADSET));
    const second = r.arrive(6);
    second.grant(grantFor(ID, HEADSET));
    second.pass(passBy(HEADSET, second.pubkey));
    expect(r.members()).toEqual([first.pubkey, second.pubkey]);
  });

  it("is let go without the grant, once the wait for a name is over: that world sees a stranger", () => {
    const r = room({ invited: [getPublicKey(key(ID))] });
    const them = r.arrive(7);
    them.pass(passBy(HEADSET, them.pubkey));
    expect(r.members()).toEqual([]);
    vi.advanceTimersByTime(NAMED_WAIT_MS + 1);
    r.internals.sweep();
    expect(r.internals.turnedAway.has(them.pubkey)).toBe(true);
  });
});

describe("going by a headset's pass", () => {
  it("is the identity here, and says the grant just before the pass each time", () => {
    const session = key(200);
    const sessionPub = getPublicKey(session);
    const pass = passBy(HEADSET, sessionPub);
    const device = grantFor(ID, HEADSET);
    const s = new RoomSession({ world: WORLD, relays: [], identity: { pass, sessionKey: hex(session), device } }) as Session & Record<string, unknown>;
    expect(s.self).toMatchObject({ guest: false, identity: getPublicKey(key(ID)), pubkey: sessionPub });
    const sent: string[] = [];
    const ch = { readyState: "open", send: (t: string) => sent.push(t) };
    (s as unknown as { introduce(ch: unknown): void }).introduce(ch);
    expect(sent.filter((t) => /^(device|id):/.test(t)).map((t) => t.split(":")[0])).toEqual(["device", "id"]);
    expect(sent.find((t) => t.startsWith("device:"))).toBe(`device:${JSON.stringify(device)}`);
  });

  it("is a guest where the grant doesn't hold here", () => {
    const session = key(201);
    const pass = passBy(HEADSET, getPublicKey(session));
    const s = new RoomSession({ world: WORLD, relays: [], identity: { pass, sessionKey: hex(session), device: grantFor(ID, HEADSET, "https://elsewhere.example") } });
    expect(s.self.guest).toBe(true);
  });
});

describe("a headset signed out from the phone", () => {
  const signedOut = (before: number) => {
    const asked: string[] = [];
    const list = new Map([[getPublicKey(key(HEADSET)), before]]);
    let answer: (m: ReadonlyMap<string, number>) => void = () => {};
    return {
      asked,
      reader: { known: () => undefined, ask: (id: string) => (asked.push(id), new Promise<ReadonlyMap<string, number>>((done) => (answer = done))) },
      answer: () => answer(list),
    };
  };

  it("is the identity until its list comes, then a guest, and its pass isn't read again", async () => {
    const out = signedOut(now() + 10);
    const r = room({ devicesOut: out.reader });
    const them = r.arrive(8);
    them.grant(grantFor(ID, HEADSET));
    them.pass(passBy(HEADSET, them.pubkey));
    expect(them.member.identity).toBe(getPublicKey(key(ID)));
    expect(out.asked).toEqual([getPublicKey(key(ID))]);
    out.answer();
    await Promise.resolve();
    await Promise.resolve();
    expect(them.member).toMatchObject({ guest: true });
    expect(them.member.identity).toBeUndefined();
    expect(them.member.device).toBeUndefined();
  });

  it("is let go in a room that shows only named people", async () => {
    const out = signedOut(now() + 10);
    const r = room({ namedOnly: true, devicesOut: out.reader });
    const them = r.arrive(9);
    them.grant(grantFor(ID, HEADSET));
    them.pass(passBy(HEADSET, them.pubkey));
    expect(r.members()).toEqual([them.pubkey]);
    out.answer();
    await Promise.resolve();
    await Promise.resolve();
    expect(r.internals.turnedAway.has(them.pubkey)).toBe(true);
  });

  it("stays the identity where its grant was made after it was signed out: paired again", async () => {
    const out = signedOut(now() - 3600);
    const r = room({ devicesOut: out.reader });
    const them = r.arrive(10);
    them.grant(grantFor(ID, HEADSET));
    them.pass(passBy(HEADSET, them.pubkey));
    out.answer();
    await Promise.resolve();
    await Promise.resolve();
    expect(them.member.identity).toBe(getPublicKey(key(ID)));
  });

  it("is refused at once where its list is already known", () => {
    const list = new Map([[getPublicKey(key(HEADSET)), now() + 10]]);
    const r = room({ devicesOut: { known: () => list, ask: async () => list } });
    const them = r.arrive(11);
    them.grant(grantFor(ID, HEADSET));
    them.pass(passBy(HEADSET, them.pubkey));
    expect(them.member.guest).toBe(true);
  });
});
