import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readCommentBuild } from "@nswp/core";
import { AWAY_S, HOUR_S, offered, Seat, type KeptSeat, type SeatPage } from "../src/seat.js";
import { commands } from "../src/workshop.js";
import { helper, now, Relay, settle, time } from "./seat-relay.js";

function made(relay = new Relay(), from?: KeptSeat, place: KeptSeat["place"] = { x: 1, z: 2 }) {
  const ran: [string, Record<string, unknown>][] = [], said: unknown[] = [], heard: string[] = [];
  let kept: KeptSeat | undefined, answer: () => Promise<any> = async () => ({ ok: true, pieces: ["a-1"] });
  const page: SeatPage = { run: (c, i) => { ran.push([c, i as Record<string, unknown>]); return answer(); }, said: (...s) => said.push(s), heard: (id) => heard.push(id), changed() {}, keep: (s) => (kept = s) };
  const seat = new Seat(page, from ?? { world: "Harbor", place, root: "ab" }, { socket: relay.socket, now });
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

beforeEach(() => { vi.useFakeTimers(); time.now = 1_900_000_000; });
afterEach(() => vi.useRealTimers());

describe("the invitation", () => {
  it("is what the agent's program reads, under 1,000 characters, for an hour", () => {
    const { seat } = made(), i = seat.invitation;
    expect(i).toMatchObject({ v: 1, relays: ["wss://relay.bitblocks.network"], world: "Harbor", place: { x: 1, z: 2 }, until: time.now + HOUR_S });
    expect(i.page).toMatch(/^[0-9a-f]{64}$/);
    expect(i.seat).toMatch(/^[0-9a-f]{32}$/);
    expect(JSON.stringify(i).length).toBeLessThan(1000);
    expect(seat.state).toBe("waiting");
  });
  it("is taken by the kit's own reader as it is, whatever the world is called and wherever it was said", () => {
    const page: SeatPage = { run: async () => ({ ok: true }), said() {}, heard() {}, changed() {}, keep() {} };
    for (const world of ["Harbor", "", "Two\nlines\u2028and\ta tab", "🏝️".repeat(60), "x".repeat(200)])
      for (const place of [{ x: 1, z: 2 }, { x: -12.25, y: 7.5, z: 1e5 }]) {
        const seat = new Seat(page, { world, place, root: "ab" }, { socket: new Relay().socket, now }), i = seat.invitation;
        expect(readCommentBuild(JSON.parse(JSON.stringify(i)), time.now)).toEqual(i);
        // With the name of the comment it belongs to, as it goes.
        const goes = { ...i, of: "c".repeat(24) };
        expect(readCommentBuild(goes, time.now)).toEqual(goes);
        seat.end("closed");
      }
  });
  it("leaves the height out, and tells it to the one who came: upstairs stays upstairs", async () => {
    const t = made(new Relay(), undefined, { x: 1, y: 7.5, z: 2 });
    await settle();
    const { invitation } = t.seat, h = helper(t.relay, invitation.page);
    expect(invitation.place).toEqual({ x: 1, z: 2 });
    await h.put({ seat: invitation.seat, name: "Claude", session: "House" });
    await settle();
    expect(h.got().find((o) => o.commands)?.place).toEqual({ x: 1, y: 7.5, z: 2 });
  });
  it("an answer too long for one message is a no in words, and never silence", async () => {
    const t = await seated(), long = { ok: true, pieces: Array.from({ length: 3000 }, (_, n) => ({ piece: "0a1b2c3d-" + n, text: "Ä".repeat(20) })) };
    t.answers(async () => long);
    await t.h.put({ id: "l1", call: "look", input: { x: 0, z: 0, within: 500 } });
    await settle();
    expect(t.h.last()).toEqual({ id: "l1", ok: false, error: "too-much", words: "That is too much for one look. Look at a smaller place." });
    // Built is built: it isn't told that nothing was done, and the same id builds nothing twice.
    await t.h.put({ id: "l2", call: "build", input: build });
    await settle();
    expect(t.h.last()).toMatchObject({ id: "l2", ok: true, result: { done: true } });
    const n = t.ran.length;
    await t.h.put({ id: "l2", call: "build", input: build });
    await settle();
    expect(t.ran).toHaveLength(n);
    // As much as just fits goes out whole.
    t.answers(async () => ({ ok: true, text: "x".repeat(64_900) }));
    await t.h.put({ id: "l3", call: "look", input: { x: 0, z: 0 } });
    await settle();
    expect(t.h.last()).toMatchObject({ id: "l3", ok: true });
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
    await h.put({ id: "1", call: "build", input: build }, time.now - 400);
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
  it("a command that Stop reached while it was prepared is answered as paused, and may come again under its id", async () => {
    const { seat, h, ran, answers } = await seated();
    let done!: (a: object) => void;
    answers(() => new Promise((r) => (done = r)));
    await h.put({ id: "1", call: "build", input: build });
    expect(ran).toHaveLength(1);
    seat.pause();
    done({ ok: false, busy: true, error: "The person pressed Stop." });
    await settle();
    expect(h.last()).toMatchObject({ id: "1", ok: false, error: "paused" });
    answers(async () => ({ ok: true }));
    seat.resume();
    await settle();
    await h.put({ id: "1", call: "build", input: build });
    expect(ran).toHaveLength(2);
    expect(h.last()).toMatchObject({ id: "1", ok: true });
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
    time.now += HOUR_S - 600;
    // A page that was in front all the time.
    (seat as unknown as { kept: KeptSeat }).kept.seen = time.now;
    seat.longer();
    await settle();
    expect(seat.until).toBe(time.now + HOUR_S);
    expect(h.told("until")).toEqual({ event: "until", until: seat.until });
    expect(relay.inboxes.get(seat.invitation.page)).toBe(seat.until);
    for (let i = 0; i < HOUR_S / 1000 + 1; i++) { time.now += 1000; await vi.advanceTimersByTimeAsync(1000); }
    expect(seat).toMatchObject({ state: "over", ending: "over" });
  });
  it("goes on after the headset was off for a while, and not after more than half an hour", async () => {
    const { seat, h } = await seated();
    time.now += 600;
    expect(seat.back()).toBe(true);
    await settle();
    expect(h.told("back")).toEqual({ event: "back", until: seat.until });
    time.now += AWAY_S + 60;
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
  it("a page opened again after Stop and Go on doesn't build what the relay sends once more, nor say it twice", async () => {
    const first = await seated(), { h, relay, kept } = first;
    await h.put({ id: "s", call: "say", input: { text: "I'm making a street." } });
    first.seat.pause();
    await h.put({ id: "1", call: "build", input: build });
    expect(h.last()).toMatchObject({ id: "1", error: "paused" });
    first.seat.resume();
    // It has sent it anew under another id.
    await h.put({ id: "2", call: "build", input: build });
    expect(first.ran).toHaveLength(1);
    const second = made(relay, kept());
    await settle();
    expect([second.ran, second.said]).toEqual([[], []]);
    // The helper itself may still ask for the first one again: that is a new message.
    await h.put({ id: "1", call: "build", input: build });
    expect(second.ran).toHaveLength(1);
    // Nothing is remembered for longer than the relay may send it.
    time.now += 400;
    await h.put({ id: "s2", call: "say", input: { text: "Done." } });
    expect(second.kept()!.dealt).toHaveLength(1);
  });
  it("a page opened again knows that its turn had ended, whatever order the relay sends things in", async () => {
    const { h, relay, kept } = await seated();
    await h.put({ event: "working" });
    await h.put({ id: "g", call: "ground", input: { x: 0, z: 0 } });
    await h.put({ event: "asleep", how: "allowance" });
    relay.events.reverse();
    const second = made(relay, kept());
    await settle();
    // Any command wakes it, so the look before the end mustn't come again either.
    expect(second.seat).toMatchObject({ asleep: true, how: "allowance" });
    await h.put({ event: "working" });
    expect(second.seat.asleep).toBe(false);
    expect(second.kept()!.rest).toBeUndefined();
  });
});
