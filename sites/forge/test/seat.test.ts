import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { finalizeEvent, getConversationKey, getPublicKey, nip44Decrypt, nip44Encrypt, verifyEvent, type NostrEvent } from "@nswp/core";
import { AWAY_S, HOUR_S, offered, Seat, type KeptSeat, type SeatPage } from "../src/seat.js";
import { commands } from "../src/workshop.js";

const tag = (e: NostrEvent, k: string) => e.tags.find((t) => t[0] === k)?.[1];
let time = 1_900_000_000;
const now = () => time;
const settle = () => vi.advanceTimersByTimeAsync(50);

/** BitRelay's rules that matter here, in memory: a sign-in, an open inbox before a message is taken, all of it again after a reconnect. */
class Relay {
  events: NostrEvent[] = [];
  inboxes = new Map<string, number>();
  lines = new Set<Line>();
  refused: string[] = [];
  readonly socket = () => new Line(this) as unknown as WebSocket;
  drop() { for (const l of [...this.lines]) l.close(); }
}
class Line {
  readyState = 0;
  onopen?: () => void;
  onmessage?: (m: { data: string }) => void;
  onclose?: () => void;
  who = "";
  asked = false;
  readonly challenge = Math.random().toString(36);
  constructor(readonly relay: Relay) { setTimeout(() => { this.readyState = 1; relay.lines.add(this); this.onopen?.(); }, 1); }
  close() { if (this.readyState === 3) return; this.readyState = 3; this.relay.lines.delete(this); this.onclose?.(); }
  say(...m: unknown[]) { setTimeout(() => { if (this.readyState === 1) this.onmessage?.({ data: JSON.stringify(m) }); }, 1); }
  send(text: string) {
    const m = JSON.parse(text), { relay } = this, live = (e: NostrEvent) => Number(tag(e, "expiration")) > now();
    if (m[0] === "AUTH") { if (verifyEvent(m[1]) && tag(m[1], "challenge") === this.challenge) this.who = m[1].pubkey; return this.say("OK", m[1].id, !!this.who, ""); }
    if (m[0] === "REQ") {
      if (m[2]["#p"][0] !== this.who) { this.say("AUTH", this.challenge); return this.say("CLOSED", m[1], "auth-required: sign in"); }
      this.asked = true;
      for (const e of relay.events) if (live(e) && tag(e, "p") === this.who) this.say("EVENT", m[1], e);
      return;
    }
    const e = m[1] as NostrEvent, no = (why: string) => { relay.refused.push(why); this.say("OK", e.id, false, why); };
    if (!verifyEvent(e)) return no("invalid: signature");
    if (e.kind === 10050) relay.inboxes.set(e.pubkey, Number(tag(e, "expiration")));
    else if (e.kind === 5) relay.inboxes.delete(e.pubkey);
    else if (!((relay.inboxes.get(tag(e, "p")!) ?? 0) > now())) return no("blocked: the recipient has no open inbox");
    else if (!relay.events.some((x) => x.id === e.id)) {
      relay.events.push(e);
      for (const l of relay.lines) if (l.asked && l.who === tag(e, "p")) l.say("EVENT", "seat", e);
    }
    this.say("OK", e.id, true, "");
  }
}
/** An agent's program, straight on the relay. */
function helper(relay: Relay, page: string) {
  const sk = crypto.getRandomValues(new Uint8Array(32)), pk = getPublicKey(sk), key = getConversationKey(sk, page);
  relay.inboxes.set(pk, now() + HOUR_S * 2);
  const put = (o: object, at = now()) => {
    const e = finalizeEvent({ kind: 1059, created_at: at, tags: [["p", page], ["expiration", String(now() + 300)]], content: nip44Encrypt(JSON.stringify(o), key) }, sk);
    relay.events.push(e);
    for (const l of relay.lines) if (l.asked && l.who === page) l.say("EVENT", "seat", e);
    return settle();
  };
  const got = () => relay.events.filter((e) => tag(e, "p") === pk).map((e) => JSON.parse(nip44Decrypt(e.content, key)));
  return { put, got, last: () => got().at(-1), told: (event: string) => got().find((o) => o.event === event), pk };
}

function made(relay = new Relay(), from?: KeptSeat) {
  const ran: [string, Record<string, unknown>][] = [], said: unknown[] = [], heard: string[] = [];
  let kept: KeptSeat | undefined, answer: () => Promise<any> = async () => ({ ok: true, pieces: ["a-1"] });
  const page: SeatPage = { run: (c, i) => { ran.push([c, i as Record<string, unknown>]); return answer(); }, said: (...s) => said.push(s), heard: (id) => heard.push(id), changed() {}, keep: (s) => (kept = s) };
  const seat = new Seat(page, from ?? { world: "Harbor", place: { x: 1, z: 2 }, root: "ab" }, { socket: relay.socket, now });
  return { relay, seat, ran, said, heard, kept: () => kept, answers: (f: typeof answer) => (answer = f) };
}
async function seated() {
  const t = made();
  await settle();
  const h = helper(t.relay, t.seat.invitation.page);
  await h.put({ seat: t.seat.invitation.seat, name: "Claude", session: "House" });
  return { ...t, h };
}
const build = { job: "hut", steps: [{ do: "place" }] };

beforeEach(() => { vi.useFakeTimers(); time = 1_900_000_000; });
afterEach(() => vi.useRealTimers());

describe("the invitation", () => {
  it("is what the agent's program reads, under 1,000 characters, for an hour", () => {
    const { seat } = made(), i = seat.invitation;
    expect(i).toMatchObject({ v: 1, relays: ["wss://relay.bitblocks.network"], world: "Harbor", place: { x: 1, z: 2 }, until: time + HOUR_S });
    expect(i.page).toMatch(/^[0-9a-f]{64}$/);
    expect(i.seat).toMatch(/^[0-9a-f]{32}$/);
    expect(JSON.stringify(i).length).toBeLessThan(1000);
    expect(seat.state).toBe("waiting");
  });
  it("offers what the page can do and nothing that saves, publishes, deletes or opens", () => {
    expect(offered.map((c) => c.name)).toEqual([...commands.map((c) => c.name), "say"]);
    expect(offered.map((c) => c.name).join(" ")).not.toMatch(/save|publish|delete|open/);
    // The message has an id of its own.
    for (const c of offered) { expect(c.input.properties).not.toHaveProperty("id"); expect(c.input.required ?? []).not.toContain("id"); }
  });
});

describe("the seat", () => {
  it("goes to the first who shows the secret, and nobody else is heard", async () => {
    const { seat, h, relay, ran } = await seated();
    expect(seat).toMatchObject({ state: "open", name: "Claude", session: "House" });
    expect(h.last()).toMatchObject({ ok: true, world: "Harbor", until: seat.until });
    expect(h.last().commands).toHaveLength(offered.length);
    const two = helper(relay, seat.invitation.page);
    await two.put({ seat: seat.invitation.seat, name: "Codex" });
    expect(two.last()).toMatchObject({ ok: false, error: "taken" });
    await two.put({ id: "1", call: "build", input: build });
    expect(ran).toEqual([]);
    expect(two.got()).toHaveLength(1);
    const wrong = helper(relay, seat.invitation.page);
    await wrong.put({ seat: "00", name: "X" });
    expect(wrong.last()).toMatchObject({ ok: false, error: "no-seat" });
  });
  it("carries out a command once, however often it comes", async () => {
    const { h, ran, relay } = await seated(), one = { id: "1", call: "build", input: build };
    await h.put(one);
    expect(h.last()).toEqual({ id: "1", ok: true, result: { pieces: ["a-1"] } });
    expect(ran).toEqual([["build", { ...build, id: "1" }]]);
    await h.put(one);
    relay.drop();
    await vi.advanceTimersByTimeAsync(1100);
    expect(ran).toHaveLength(1);
    expect(h.got().filter((o) => o.id === "1")).toHaveLength(2);
    await h.put({ ...one, input: { ...build, job: "tower" } });
    expect(h.last()).toMatchObject({ id: "1", ok: false, error: "again" });
  });
  it("says why something wasn't done", async () => {
    const { h, answers, ran } = await seated();
    await h.put({ id: "1", call: "publish", input: {} });
    expect(h.last()).toMatchObject({ ok: false, error: "unknown" });
    expect(ran).toEqual([]);
    answers(async () => ({ ok: false, error: "A wall needs a length." }));
    await h.put({ id: "2", call: "build", input: build });
    expect(h.last()).toEqual({ id: "2", ok: false, error: "refused", words: "A wall needs a length." });
    // Busy: nothing was tried, so the same id is carried out later.
    answers(async () => ({ ok: false, busy: true, error: "The person is drawing." }));
    await h.put({ id: "3", call: "build", input: build });
    expect(h.last()).toMatchObject({ error: "busy" });
    answers(async () => ({ ok: true }));
    await h.put({ id: "3", call: "build", input: build });
    expect(h.last()).toMatchObject({ id: "3", ok: true });
  });
  it("takes nothing that is older than a message may be", async () => {
    const { h, ran } = await seated();
    await h.put({ id: "1", call: "build", input: build }, time - 400);
    expect(ran).toEqual([]);
  });
  it("speaks in the world, on one line", async () => {
    const { h, said, ran } = await seated();
    await h.put({ id: "1", call: "say", input: { text: "The door\nis wider\u202e now.", x: 3, z: 4 } });
    expect(said).toEqual([["The door is wider now.", { x: 3, z: 4 }]]);
    expect(ran).toEqual([]);
    expect(h.last()).toMatchObject({ id: "1", ok: true });
  });
});

describe("the person's presses", () => {
  it("pause holds at once, and goes on with the same id", async () => {
    const { seat, h, ran } = await seated();
    seat.pause();
    await settle();
    expect(h.told("paused")).toBeTruthy();
    await h.put({ id: "1", call: "build", input: build });
    expect(h.last()).toMatchObject({ id: "1", error: "paused" });
    expect(ran).toEqual([]);
    seat.resume();
    await settle();
    expect(h.told("resumed")).toBeTruthy();
    await h.put({ id: "1", call: "build", input: build });
    expect(ran).toHaveLength(1);
  });
  it("send away ends it: told, the inbox shut, nothing left on the device", async () => {
    const { seat, h, ran, kept, relay } = await seated();
    expect(kept()).toBeTruthy();
    seat.end("sent-away");
    expect(kept()).toBeUndefined();
    await h.put({ id: "1", call: "build", input: build });
    expect(ran).toEqual([]);
    expect(h.told("sent-away")).toBeTruthy();
    await vi.advanceTimersByTimeAsync(1000);
    expect(relay.inboxes.has(seat.invitation.page)).toBe(false);
    expect(relay.lines.size).toBe(0);
  });
  it("words reach the agent, and it says so", async () => {
    const { seat, h, heard } = await seated(), id = seat.words("Make the door wider.", { x: 1, z: 2 });
    await settle();
    expect(h.told("words")).toEqual({ event: "words", id, text: "Make the door wider.", place: { x: 1, z: 2 } });
    await h.put({ event: "heard", id });
    expect(heard).toEqual([id]);
  });
});

describe("how long it waits", () => {
  it("ends with the hour, and a press gives another from then", async () => {
    const { seat, h, relay } = await seated();
    time += HOUR_S - 600;
    // A page that was in front all the time.
    (seat as unknown as { kept: KeptSeat }).kept.seen = time;
    seat.longer();
    await settle();
    expect(seat.until).toBe(time + HOUR_S);
    expect(h.told("until")).toEqual({ event: "until", until: seat.until });
    expect(relay.inboxes.get(seat.invitation.page)).toBe(seat.until);
    for (let i = 0; i < HOUR_S / 1000 + 1; i++) { time += 1000; await vi.advanceTimersByTimeAsync(1000); }
    expect(seat).toMatchObject({ state: "over", ending: "over" });
  });
  it("goes on after the headset was off for a while, and not after more than half an hour", async () => {
    const { seat, h } = await seated();
    time += 600;
    expect(seat.back()).toBe(true);
    await settle();
    expect(h.told("back")).toEqual({ event: "back", until: seat.until });
    time += AWAY_S + 60;
    expect(seat.back()).toBe(false);
    expect(seat).toMatchObject({ state: "over", ending: "gone" });
  });
  it("a page opened again keeps the seat and builds nothing twice", async () => {
    const first = await seated(), { h, relay, kept } = first;
    // It closes in the middle of a command.
    first.answers(() => new Promise(() => {}));
    await h.put({ id: "1", call: "build", input: build });
    const second = made(relay, kept());
    await settle();
    expect(second.seat).toMatchObject({ state: "open", name: "Claude", session: "House" });
    expect(second.seat.invitation).toEqual(first.seat.invitation);
    expect(h.told("back")).toBeTruthy();
    await h.put({ id: "1", call: "build", input: build });
    expect(second.ran).toEqual([]);
    expect(h.last()).toMatchObject({ id: "1", error: "unsure" });
    await h.put({ id: "2", call: "build", input: build });
    expect(second.ran).toHaveLength(1);
  });
});
