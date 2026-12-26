import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgentGuest, asideName, CANT_BUILD, guests, NO_ROOM, YES, type GuestPage } from "../src/agent-guest.js";
import type { UiAction } from "nswp-sdk/ui";
import { AgentWorkshop, type Memory } from "../src/workshop.js";
import { helper, now, Relay, settle, time } from "./seat-relay.js";
import { made } from "./workshop-page.js";

const text = (v: unknown) => (typeof v === "function" ? (v as () => string)() : (v as string));
function world(t = made(), shelf = new Map<string, string>(), relay = new Relay()) {
  const said: string[] = [], aside: string[] = [], spoken: string[] = [], held: boolean[] = [], at = { root: "r0", name: "Harbor", id: "w1" as string | null, busy: undefined as string | undefined, account: true, kept: "account" as "account" | "going" | "device" | "none", headset: false, back: true as boolean | "unkept" };
  let full = false, gone = 0, forgot = 0, ended = 0, undone = 0, step = 0, asks = 0, drawn = 0;
  const page: GuestPage = {
    store: { getItem: (k) => shelf.get(k) ?? null, setItem: (k, v) => void shelf.set(k, v), removeItem: (k) => void shelf.delete(k) },
    prefix: () => "forge:", root: () => at.root, world: () => ({ name: at.name, id: at.id }), busy: () => at.busy,
    keepAside: async (name) => { if (full) throw Error("full"); aside.push(name); },
    come(name, from?: { tag: string; memory: Memory }) {
      const workshop = from ? new AgentWorkshop(t.page, undefined, "Adam", from.memory) : t.w;
      const tag = from?.tag ?? workshop.author({ name, kind: "agent" });
      return { tag, workshop, run: (c, i) => workshop.run(tag, c, i), firmly: (work) => work(), hold: (on) => void held.push(on), speak: (w) => void spoken.push(w), gone: () => void gone++ };
    },
    saves: () => ({ account: at.account, kept: at.kept }), save() {}, signIn() {}, ask: () => void asks++, forget: () => void forgot++, headset: () => at.headset,
    steps: () => step, undo: async () => { step--; undone++; }, goBack: async () => { if (at.back === true) step++; return at.back; }, keepAfter: async () => void ended++, say: (s) => void said.push(s), refresh: () => void drawn++,
  };
  const guest = new AgentGuest(page, { socket: relay.socket, now }), rows: UiAction[] = [];
  guest.rows((r) => rows.push(r));
  return {
    t, shelf, relay, said, aside, spoken, held, at, guest, gone: () => gone, forgot: () => forgot, ended: () => ended, undone: () => undone, asks: () => asks, drawn: () => drawn, stepped: (by = 1) => void (step += by), fill: () => (full = true),
    shown: () => rows.filter((r) => !r.hidden?.()).map((r) => text(r.label)),
    bright: (label: string) => { const t = rows.find((x) => !x.hidden?.() && text(x.label) === label)?.tone as unknown; return (typeof t === "function" ? t() : t) === "primary"; },
    /** By a hand: never in the first moment after the rows have become others. */
    press: (label: string, wait = 600) => { if (wait) vi.advanceTimersByTime(wait); const r = rows.find((x) => !x.hidden?.() && text(x.label) === label); if (!r) throw Error("No row " + label); r.act(); },
  };
}
const spot = { x: 0, z: 0 }, room = { do: "place", kind: "room", set: { x: -10, z: 5, w: 6, d: 5, y: 6 } };
async function inside(w = world()) {
  w.guest.awaits("Claude", "c1");
  const i = (await w.guest.invite("Claude", spot)) as Exclude<Awaited<ReturnType<AgentGuest["invite"]>>, "busy" | undefined>;
  await settle();
  const h = helper(w.relay, i.page);
  await h.put({ seat: i.seat, name: "Claude", session: "House" });
  return { ...w, h, i };
}
let n = 0;
const build = async (g: Awaited<ReturnType<typeof inside>>, job = "hut") => {
  await g.h.put({ id: "b" + ++n, call: "build", input: { job, steps: [room] } });
  await settle();
  expect(g.h.last()).toMatchObject({ ok: true });
  g.at.root = "r" + n;
};

beforeEach(() => { vi.useFakeTimers(); time.now = 1_900_000_000; guests.open = true; });
afterEach(() => { vi.useRealTimers(); guests.open = false; });

/** As a clock says it here. */
const hour = (...at: [number, number?, number?, number?, number?]) => new Date(...(at as [number])).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(/\s/g, " ");
const ENDS = hour((1_900_000_000 + 3600) * 1000), OPEN = `Claude may build until ${ENDS}.`;

describe("letting an agent in", () => {
  it("only for a press: without one there is no invitation", async () => {
    const w = world();
    expect(await w.guest.invite("Claude", spot)).toBeUndefined();
    expect([w.aside, w.relay.lines.size]).toEqual([[], 0]);
  });
  it("keeps this version at the press, and invites once the comment is there", async () => {
    const w = world();
    expect(w.guest.awaits("Claude", "c1")).toBe(true);
    expect(w.shown()).toEqual(["Claude is let in as soon as it has your comment.", "Stop waiting"]);
    await settle();
    expect(w.aside).toEqual(["Claude"]);
    expect(w.relay.lines.size).toBe(0);
    const i = await w.guest.invite("Claude", spot);
    expect(i).toMatchObject({ v: 1, world: "Harbor", place: spot });
    expect(w.shown()).toEqual(["Claude is on its way. You can walk on.", "Stop waiting"]);
    time.now += 61;
    expect(w.shown()).toEqual(["Claude hasn't come yet. Is your computer on?", "Stop waiting"]);
    w.press("Stop waiting");
    expect([w.shown(), w.forgot(), w.guest.taken]).toEqual([[], 1, false]);
  });
  it("names what is kept, also twice a day, and what the yes means", () => {
    expect(asideName("Harbor", "Claude")).toBe("Harbor before Claude");
    expect(asideName("Harbor", "Claude", new Date(2026, 11, 25, 15, 40))).toBe("Harbor before Claude, " + hour(2026, 11, 25, 15, 40));
    // "Friday afternoon" may be another world in the same list.
    expect(asideName("Friday night, 25 December", "Claude")).toBe("Fri night, 25 Dec before Claude");
    expect(asideName("Friday afternoon, 25 December", "Claude")).toBe("Fri afternoon, 25 Dec before Claude");
    expect(asideName("Friday afternoon, 25 December", "Claude", new Date(2026, 11, 25, 15, 40))).toBe("Fri afternoon before Claude, " + hour(2026, 11, 25, 15, 40));
    expect(YES("Claude")).toMatch(/^In this world only, for one hour\. .* This world is kept as it is now, so you can go back\. /);
    for (const at of [undefined, new Date()]) expect(asideName("A very long name for a small world", "An agent with a name", at).length).toBeLessThanOrEqual(36);
    const w = world();
    expect(w.guest.yes("Claude")).toEqual(["In this world only, for one hour. It can also change or remove what's there. This world is kept as it is now, so you can go back. Claude can't publish. Your world is saved when it's done."]);
    w.at.headset = true;
    // A button there has one small line. The rest stands below it, in one piece.
    // A world called "Saturday morning" would make a time of it, so it never stands there by name.
    for (const name of ["Harbor", "Saturday morning"]) {
      w.at.name = name;
      expect(w.guest.yes("Claude")).toEqual(["In this world only, for one hour.", expect.stringMatching(/^It can also .* Claude can't publish\. Your world is saved when it's done\.$/)]);
    }
  });
  it("lets nobody in where this version can't be kept", async () => {
    const w = world();
    w.fill();
    w.guest.awaits("Claude", "c1");
    expect(await w.guest.invite("Claude", spot)).toBeUndefined();
    expect([w.said, w.relay.lines.size, w.guest.taken, w.forgot()]).toEqual([[NO_ROOM("Claude")], 0, false, 1]);
  });
  it("waits where the world changes under it or nobody can build just now, and is over in another world", async () => {
    const w = world();
    w.guest.awaits("Claude", "c1");
    await settle();
    w.at.busy = "One moment.";
    expect(await w.guest.invite("Claude", spot)).toBe("busy");
    w.at.busy = undefined;
    const going = w.guest.invite("Claude", spot);
    await Promise.resolve(); await Promise.resolve();
    w.at.root = "other";
    expect(await going).toBe("busy");
    w.guest.leaving();
    expect(await w.guest.invite("Claude", spot)).toBeUndefined();
    guests.open = false;
    expect(w.guest.awaits("Claude", "c1")).toBe(false);
  });
  it("goes by what their computer says of the leave to build", async () => {
    for (const [step, words] of [["given", CANT_BUILD], ["sent", "Your computer didn't answer, so Claude isn't let in."]] as const) {
      const w = world();
      w.guest.awaits("Claude", "c1");
      await w.guest.invite("Claude", spot);
      w.guest.leave("c1", "given", true);
      w.guest.leave("another", "given", false);
      expect(w.guest.taken).toBe(true);
      w.guest.leave("c1", step, false);
      expect([w.guest.taken, w.shown()]).toEqual([false, [words]]);
    }
  });
  it("nobody came in half an hour", async () => {
    const w = world();
    w.guest.awaits("Claude", "c1");
    await w.guest.invite("Claude", spot);
    time.now += 1801;
    w.guest.update();
    expect([w.guest.taken, w.shown(), w.forgot()]).toEqual([false, ["Claude didn't come. Send it again?"], 1]);
  });
  it("one at a time", async () => {
    const w = await inside();
    expect([w.guest.welcome, w.guest.awaits("Codex", "c2"), w.guest.name]).toEqual([false, false, "Claude"]);
  });
});

describe("while it builds", () => {
  it("only Stop first; the others after it", async () => {
    const w = await inside();
    expect(w.said).toEqual(["Claude is here."]);
    expect(w.shown()).toEqual([OPEN, "Stop"]);
    await build(w);
    expect(w.shown()).toEqual([OPEN, "Stop"]);
    w.press("Stop");
    // The builder itself is stopped too: what it was preparing doesn't go up.
    expect(w.held).toEqual([true]);
    await settle();
    expect(w.h.told("paused")).toBeTruthy();
    expect(w.shown()).toEqual(["Claude has stopped. What it built stays.", "Go on", "Take back what Claude built", "Send Claude away"]);
    // Its turn ends because it was stopped: that isn't "done", and Go on begins it again.
    await w.h.put({ event: "asleep" });
    expect(w.shown()[0]).toBe("Claude has stopped. What it built stays.");
    w.press("Go on");
    expect(w.held).toEqual([true, false]);
    expect(w.shown()).toEqual([OPEN, "Stop"]);
  });
  it("says when it is thinking, and when it has gone quiet", async () => {
    const w = await inside();
    time.now += 61;
    expect(w.shown()[0]).toBe("Claude is thinking.");
    time.now += 120;
    expect(w.shown()[0]).toBe("Claude has gone quiet. What it built stays.");
    await w.h.put({ id: "s1", call: "say", input: { text: "I'm making the walls." } });
    expect(w.shown()[0]).toBe(OPEN);
  });
  it("a computer that went off: the page finds out by itself, says so in every panel, and the hour ends it", async () => {
    const w = await inside();
    await build(w);
    expect(w.guest.atWork).toBe("Claude is building");
    // Not a word comes any more. Whatever shows the rows is told to draw them again all the while.
    const pass = async (s: number) => { const before = w.drawn(); for (let i = 0; i < s; i += 30) { time.now += 30; await vi.advanceTimersByTimeAsync(1000); } expect(w.drawn() - before).toBeGreaterThanOrEqual(s / 60); };
    await pass(180);
    expect([w.shown()[0], w.guest.atWork]).toEqual(["Claude has gone quiet. What it built stays.", "Claude has gone quiet"]);
    expect(w.shown()).toContain("Stop");
    await pass(3300);
    expect(w.shown()[0]).toBe(`Claude has until ${ENDS}. Give it another hour?`);
    await pass(180);
    expect([w.shown()[0], w.guest.atWork, w.ended()]).toEqual(["Claude has left. What it built stays.", "", 1]);
    expect(w.shown()).toContain("Take back what Claude built");
  });
  it("its turn is over, and a comment wakes it: the page follows both", async () => {
    const w = await inside();
    await build(w);
    await w.h.put({ event: "asleep" });
    await settle();
    expect([w.shown()[0], w.guest.building, w.guest.atWork]).toEqual(["Claude is done. Kept in your account as Harbor.", false, "Claude waits for you"]);
    // News only until they have looked.
    w.guest.look();
    expect(w.guest.atWork).toBe("");
    await w.h.put({ event: "working" });
    expect([w.shown()[0], w.guest.building, w.guest.atWork]).toEqual([OPEN, true, "Claude is building"]);
    // A word the page doesn't know changes nothing.
    await w.h.put({ event: "resting" });
    expect(w.shown()[0]).toBe(OPEN);
  });
  it("words at a spot reach it by one press, and it says it heard them", async () => {
    const w = await inside();
    expect(w.guest.hears).toBe(true);
    w.guest.tell("c1", "Make the door wider.", spot);
    w.guest.tell("c1", "Make the door wider.", spot);
    await settle();
    expect(w.guest.saidOf("c1")).toBe("Told Claude.");
    const told = w.h.got().filter((o) => o.event === "words");
    expect(told).toHaveLength(1);
    await w.h.put({ event: "heard", id: told[0].id });
    expect(w.guest.saidOf("c1")).toBe("Claude has heard it.");
  });
  it("its own words stand beside it for a while", async () => {
    const w = await inside();
    await w.h.put({ id: "s1", call: "say", input: { text: "The door is wider." } });
    expect(w.shown()).toContain("Claude: The door is wider.");
    w.guest.update(performance.now() + 16_000);
    expect(w.shown()).not.toContain("Claude: The door is wider.");
    expect(w.spoken).toEqual(["The door is wider.", ""]);
  });
  it("done: whoever ended with a word is done, and whoever said nothing waits for them", async () => {
    const say = (w: Awaited<ReturnType<typeof inside>>, text: string) => w.h.put({ id: "s" + ++n, call: "say", input: { text } });
    const w = await inside();
    await say(w, "I will build a small hut.");
    await build(w);
    await w.h.put({ event: "asleep", how: "finished" });
    await settle();
    // What it said before it began is no word about what stands there now.
    expect([w.guest.atWork, w.shown().some((s) => s.includes("I will build"))]).toEqual(["Claude waits for you", false]);
    // Its turn was over: this comment goes to its chat, which begins the next one.
    w.guest.wished("c2");
    await w.h.put({ event: "working" });
    await build(w, "tower");
    await say(w, "The tower stands.");
    await w.h.put({ event: "asleep", how: "finished" });
    await settle();
    expect([w.guest.atWork, w.shown().includes("Claude: The tower stands.")]).toEqual(["Claude is done", true]);
  });
  it("under each comment stands whether its wish was built, or only heard", async () => {
    const w = await inside(), first = w.guest.comment;
    expect(first).toBeTruthy();
    expect(w.guest.saidOf(first)).toBe("");
    await build(w);
    const end = async () => { await w.h.put({ event: "asleep", how: "finished" }); await settle(); };
    await end();
    expect(w.guest.saidOf(first)).toBe("Claude has done this.");
    w.guest.wished("c2");
    expect(w.guest.saidOf("c2")).toBe("");
    await w.h.put({ event: "working" });
    await end();
    expect([w.guest.saidOf(first), w.guest.saidOf("c2")]).toEqual(["Claude has done this.", "Claude has heard it."]);
    w.guest.wished("c3");
    await w.h.put({ event: "working" });
    w.guest.tell("c4", "Is it dry?");
    w.guest.tell("c5", "Make it wider.");
    await settle();
    const [c4, c5] = w.h.got().filter((m: { event?: string }) => m.event === "words").slice(-2);
    await w.h.put({ event: "heard", id: c5.id });
    expect(w.guest.saidOf("c5")).toBe("Claude has heard it.");
    await build(w, "wider");
    await end();
    // c4 it never heard: nothing is said of it but that it was told.
    expect(["c2", "c3", "c4", "c5"].map((c) => w.guest.saidOf(c))).toEqual(["Claude has heard it.", "Claude has heard it.", "Told Claude.", "Claude has done this."]);
    expect(c4.text).toBe("Is it dry?");
    // Taken back it doesn't stand any more.
    w.press("Take back what Claude built");
    await settle();
    expect([w.guest.saidOf(first), w.guest.saidOf("c5")]).toEqual(["Claude has heard it.", "Claude has heard it."]);
  });
  it("a question stands until it is answered, with Answer as the bright row", async () => {
    const ask = async (w: Awaited<ReturnType<typeof inside>>, text = "Shall the door be wider?") => { await w.h.put({ id: "q" + ++n, call: "say", input: { text } }); };
    const w = await inside();
    await build(w);
    await ask(w);
    w.guest.update(performance.now() + 60_000);
    expect(w.shown()).toEqual(["Claude asks:", "Shall the door be wider?", "Answer", "Stop"]);
    expect([w.bright("Answer"), w.bright("Stop")]).toEqual([true, false]);
    w.press("Answer");
    expect(w.asks()).toBe(1);
    // Not yet said: it still asks.
    expect(w.shown()).toContain("Answer");
    w.guest.tell("c2", "Yes, much wider.", spot);
    expect(w.shown()).toEqual([OPEN, "Stop"]);
    expect([w.bright("Stop"), w.spoken.at(-1)]).toEqual([true, ""]);
    await w.h.put({ event: "asleep" });
    await settle();
    expect(w.shown().join()).not.toMatch(/door|asks/);

    // It builds on without an answer: it doesn't wait any more.
    const b = await inside();
    await ask(b);
    await build(b);
    b.guest.update(performance.now());
    expect(b.shown()).not.toContain("Answer");
    // Its turn ends with the question: that is still there to be answered, beside where the work is kept.
    const c = await inside();
    await build(c);
    await ask(c);
    await c.h.put({ event: "asleep" });
    await settle();
    expect(c.shown()).toEqual(["Claude is done. Kept in your account as Harbor.", "Claude asks: Shall the door be wider?", "Answer", "Take back what Claude built", "Send Claude away"]);
    // Nothing else is waited for, so that is the bright one.
    expect([c.bright("Answer"), c.bright("Take back what Claude built"), c.guest.asks]).toEqual([true, false, true]);

    // Work that stands on this device alone comes before it.
    const e = world();
    e.at.account = false;
    e.at.kept = "device";
    const d = await inside(e);
    await build(d);
    await ask(d);
    await d.h.put({ event: "asleep" });
    await settle();
    expect([d.bright("Sign in"), d.bright("Answer")]).toEqual([true, false]);

    // The question needn't be the last sentence. A mark inside a word is none.
    for (const [text, stands] of [["Shall the door be wider? I'd make it 1.2 m.", true], ["“Wider?” is what I'd ask.", true], ["The door is wider.", false], ["See it at ?open=1 now.", false]] as const) {
      const q = await inside();
      await build(q);
      await ask(q, text);
      q.guest.update(performance.now() + 60_000);
      expect([text, q.shown().includes("Answer")]).toEqual([text, stands]);
    }
  });
  it("long words stand on the wrist in one piece", async () => {
    const w = world();
    w.at.headset = true;
    const g = await inside(w), long = "I would put a hut here with two windows to the sea and a wide porch for the evening sun, and then a path of flat stones down to the water where a small boat could lie. Would you like the roof in dark wood or in light straw, and shall I leave the old tree beside it?";
    await g.h.put({ id: "l1", call: "say", input: { text: long } });
    const rows = g.shown();
    expect(rows.slice(0, 3)).toEqual(["Claude asks:", long, "Answer"]);
  });
  it("asks shortly before the hour is over, and only while it is at work", async () => {
    const w = await inside();
    time.now += 3600 - 170;
    expect(w.shown()).toEqual([`Claude has until ${ENDS}. Give it another hour?`, "Stop", "Yes, one more hour", `No, end at ${ENDS}`]);
    expect(w.guest.atWork).toBe("Claude's hour is almost over");
    w.press(`No, end at ${ENDS}`);
    // It works on until then.
    expect([w.shown(), w.guest.atWork, w.guest.building]).toEqual([["Claude has gone quiet. What it built stays.", "Stop"], "Claude has gone quiet", true]);
    const b = await inside();
    time.now += 3600 - 170;
    b.press("Yes, one more hour");
    expect(b.shown()).not.toContain("Yes, one more hour");
    const c = await inside();
    await c.h.put({ event: "asleep" });
    time.now += 3600 - 170;
    expect(c.shown()).not.toContain("Yes, one more hour");
  });
});

it("tells the panels what changes only because time goes by, and nothing in between", async () => {
  const w = await inside();
  let at = performance.now();
  const later = (s: number) => { time.now += s; const was = w.drawn(); w.guest.update(at += 1000); w.guest.update(at += 1000); return w.drawn() - was; };
  later(0);
  expect(later(10)).toBe(0);
  expect([later(60), w.shown()[0]]).toEqual([1, "Claude is thinking."]);
  expect(later(5)).toBe(0);
  expect([later(120), w.guest.atWork]).toEqual([1, "Claude has gone quiet"]);
  expect([later(3600 - 195 - 170), w.guest.atWork, w.shown()[0]]).toEqual([1, "Claude's hour is almost over", `Claude has until ${ENDS}. Give it another hour?`]);
});

describe("the end", () => {
  const done = async (set: Partial<Awaited<ReturnType<typeof inside>>["at"]> = {}) => {
    const w = await inside();
    await build(w);
    Object.assign(w.at, set);
    await w.h.put({ event: "asleep" });
    await settle();
    return w;
  };
  it("keeps a version by itself and says where, with the one press that fits", async () => {
    const w = await done();
    expect([w.ended(), w.guest.hears]).toEqual([1, false]);
    expect(w.shown()).toEqual(["Claude is done. Kept in your account as Harbor.", "Ask for more", "Take back what Claude built", "Send Claude away"]);
    expect(w.said.at(-1)).toBe("Claude is done. Kept in your account as Harbor.");
    for (const [set, words, press] of [
      [{ kept: "device" }, "Claude is done. Kept on this device, not in your account yet.", "Try again"],
      [{ kept: "device", account: false }, "Claude is done. Kept in this browser only. Sign in to keep it everywhere.", "Sign in"],
      [{ kept: "none" }, "This device is full. What Claude built isn't kept yet. Save it before you close this page.", "Save"],
    ] as const) expect((await done(set)).shown().slice(0, 2)).toEqual([words, press]);
    expect((await done({ kept: "none", headset: true })).shown()[0]).toBe("This headset is full. What Claude built isn't kept yet. Save it before you take the headset off.");
  });
  it("a turn that broke off is never called done, and what it built is kept all the same", async () => {
    const broken = async (how: string, at: object = {}) => {
      const e = world();
      Object.assign(e.at, at);
      const w = await inside(e);
      await build(w);
      await w.h.put({ event: "asleep", how });
      await settle();
      return w;
    };
    for (const [how, words] of [["allowance", "Claude's allowance is used up."], ["signed-out", "Claude is signed out on your computer. Sign it in there to go on."], ["cut-off", "Claude had to stop."], ["crashed", "Claude had to stop."], ["a word of a later helper", "Claude had to stop."]] as const) {
      const w = await broken(how);
      expect([w.ended(), w.shown()[0], w.said.at(-1)]).toEqual([1, words + " What it built stays.", words + " What it built stays."]);
      expect(w.shown()).toContain("Take back what Claude built");
      // The person can still see that it isn't in their account.
      expect((await broken(how, { kept: "device" })).shown().slice(0, 2)).toEqual([words + " Kept on this device, not in your account yet.", "Try again"]);
      expect((await broken(how, { kept: "none" })).shown()[0]).toBe("This device is full. What Claude built isn't kept yet. Save it before you close this page.");
      // It has built nothing: that it broke off is said, and nothing about what stays.
      const none = await inside();
      await none.h.put({ event: "asleep", how });
      await settle();
      expect([none.ended(), none.shown()[0], none.said.at(-1)]).toEqual([0, words, words]);
    }
    expect((await broken("finished")).shown()[0]).toBe("Claude is done. Kept in your account as Harbor.");
    // The next turn wakes it, and its own end counts.
    const w = await broken("allowance");
    await w.h.put({ event: "working" });
    expect(w.shown()[0]).toBe(OPEN);
    await w.h.put({ event: "asleep" });
    await settle();
    expect(w.shown()[0]).toBe("Claude is done. Kept in your account as Harbor.");
  });
  it("Stop, and then its turn breaks off: Go on doesn't say that it builds", async () => {
    for (const [how, words] of [["allowance", "Claude's allowance is used up."], ["signed-out", "Claude is signed out on your computer. Sign it in there to go on."], ["crashed", "Claude had to stop."]] as const) {
      const w = await inside();
      await build(w);
      w.press("Stop");
      await w.h.put({ event: "asleep", how });
      expect(w.shown()[0]).toBe("Claude has stopped. What it built stays.");
      w.press("Go on");
      await settle();
      expect(w.shown()[0]).toBe(words + " What it built stays.");
    }
    // Ended by the Stop itself: Go on begins it again, as before.
    const w = await inside();
    await build(w);
    w.press("Stop");
    await w.h.put({ event: "asleep", how: "cut-off" });
    w.press("Go on");
    expect(w.shown()).toEqual([OPEN, "Stop"]);
  });
  it("nothing was built: nothing is kept", async () => {
    const w = await inside();
    await w.h.put({ event: "asleep" });
    await settle();
    expect([w.ended(), w.shown()[0]]).toEqual([0, "Claude is done."]);
  });
  it("sent away: it goes at once, a version is kept, and its work can still be taken back", async () => {
    const w = await inside();
    await build(w);
    w.press("Stop");
    w.press("Send Claude away");
    await settle();
    expect([w.gone(), w.ended()]).toEqual([1, 1]);
    expect(w.h.told("sent-away")).toBeTruthy();
    expect(w.shown()).toEqual(["Claude has left. What it built stays.", "Take back what Claude built"]);
    w.press("Take back what Claude built");
    await settle();
    expect(w.t.state().blocks).toHaveLength(0);
  });
  it("another world: the seat ends with this one", async () => {
    const w = await inside();
    w.guest.leaving();
    await settle();
    expect(w.h.told("closed")).toBeTruthy();
    expect([w.shelf.size, w.shown()]).toEqual([0, []]);
  });
});

describe("taking back", () => {
  it("one press takes all of it, leaves what the person changed, and can be brought back", async () => {
    const w = await inside();
    await build(w);
    await w.h.put({ id: "far", call: "build", input: { job: "tower", steps: [{ ...room, set: { ...room.set, x: 10 } }] } });
    await settle();
    w.t.adam((s) => { s.blocks[0]!.h += 500; });
    w.press("Stop");
    const run = w.t.w.run.bind(w.t.w);
    vi.spyOn(w.t.w, "run").mockImplementation(async (...a) => { const r = await run(...a); if (a[1] === "take_back" && r.ok) w.stepped(); return r; });
    w.press("Take back what Claude built");
    await settle();
    expect(w.t.state().blocks).toHaveLength(1);
    expect(w.shown()).toEqual(["Taken back. One piece you changed stayed.", "Ask for more", "Bring it back", "Send Claude away"]);
    w.press("Bring it back");
    await settle();
    expect([w.undone() > 0, w.said.at(-1)]).toEqual([true, "It's back."]);
  });
  it("a change after it: it can't be brought back over that", async () => {
    const w = await inside();
    await build(w);
    w.press("Stop");
    w.stepped(0);
    w.press("Take back what Claude built");
    await settle();
    w.at.root = "mine";
    w.guest.update();
    expect(w.shown()).not.toContain("Bring it back");
    // Nothing of it stands, and it never begins the same again by itself.
    expect(w.shown()).toEqual(["Claude has stopped.", "Ask for more", "Send Claude away"]);
  });
  it("stopped and taken back: what they ask for next lets it go on, with no second press", async () => {
    for (const how of ["", "cut-off"]) {
      const w = await inside();
      await build(w);
      w.press("Stop");
      if (how) await w.h.put({ event: "asleep", how });
      expect(w.guest.restarts).toBe(false);
      w.press("Take back what Claude built");
      await settle();
      expect([w.guest.restarts, w.guest.hears, w.shown()]).toEqual([true, true, ["Taken back.", "Ask for more", "Send Claude away"]]);
      const before = w.h.got().length;
      w.guest.tell("c2", "A tower instead.");
      await settle();
      // The words are there before it is let go on: it doesn't begin with the old wish.
      expect(w.h.got().slice(before).map((m: { event?: string }) => m.event).filter(Boolean)).toEqual(["words", "resumed"]);
      expect([w.guest.building, w.held.at(-1), w.guest.saidOf("c2")]).toEqual([true, false, "Told Claude."]);
      // Before it has built anything: no word of what was taken back, and Stop alone.
      expect(w.shown()).toEqual([OPEN, "Stop"]);
      await build(w, "tower");
      w.guest.update();
      w.press("Stop");
      // It has built something since: now Go on means that.
      expect(w.shown().slice(0, 3)).toEqual(["Claude has stopped. What it built stays.", "Go on", "Take back what Claude built"]);
    }
  });
  it("stopped, its allowance used up, and taken back: Go on stays, and says why it can't", async () => {
    const w = await inside();
    await build(w);
    w.press("Stop");
    await w.h.put({ event: "asleep", how: "allowance" });
    w.press("Take back what Claude built");
    await settle();
    expect([w.guest.restarts, w.guest.hears, w.shown()]).toEqual([false, false, ["Taken back.", "Go on", "Send Claude away"]]);
  });
  it("taken back and brought back: kept by itself, and where that didn't get to the account it says so", async () => {
    const w = await inside();
    await build(w);
    await w.h.put({ event: "asleep", how: "finished" });
    await settle();
    const kept = w.ended(), run = w.t.w.run.bind(w.t.w);
    vi.spyOn(w.t.w, "run").mockImplementation(async (...a) => { const r = await run(...a); if (a[1] === "take_back" && r.ok) w.stepped(); return r; });
    w.press("Take back what Claude built");
    await settle();
    expect([w.ended(), w.shown()]).toEqual([kept + 1, ["Taken back.", "Ask for more", "Bring it back", "Send Claude away"]]);
    w.at.kept = "going";
    expect(w.shown()[0]).toBe("Taken back.");
    w.at.kept = "device";
    expect(w.shown()).toEqual(["Taken back. So far only here. Save it, so your other devices have it too.", "Save", "Ask for more", "Bring it back", "Send Claude away"]);
    expect([w.bright("Save"), w.guest.asks]).toEqual([true, true]);
    // Without an account there are no other devices.
    w.at.account = false;
    expect(w.shown()[0]).toBe("Taken back.");
    w.at.kept = "none";
    expect(w.shown().slice(0, 2)).toEqual(["Taken back. That isn't kept yet. Save it before you close this page.", "Save"]);
    Object.assign(w.at, { account: true, kept: "account" });
    w.press("Bring it back");
    await settle();
    expect(w.ended()).toBe(kept + 2);
  });
  it("taken back before anything of it went to the account: nothing is sent, and nothing asks for a save", async () => {
    const w = await inside();
    await build(w);
    const run = w.t.w.run.bind(w.t.w);
    vi.spyOn(w.t.w, "run").mockImplementation(async (...a) => { const r = await run(...a); if (a[1] === "take_back" && r.ok) w.stepped(); return r; });
    w.at.kept = "device";
    w.press("Stop");
    await w.h.put({ event: "asleep", how: "cut-off" });
    await settle();
    for (const label of ["Take back what Claude built", "Bring it back"]) {
      w.press(label);
      await settle();
      expect([w.ended(), w.shown().includes("Save"), w.shown()[0]!.includes("far only here")]).toEqual([0, false, false]);
    }
  });
  it("a second press right after Stop starts nothing: it stays stopped, wherever the hand is", async () => {
    for (const headset of [false, true]) {
      const w = await inside();
      w.at.headset = headset;
      await build(w);
      w.press("Stop");
      const [line, ...rows] = w.shown();
      expect(line).toBe("Claude has stopped. What it built stays.");
      expect(rows[0]).toBe(headset ? "Stopped\nNothing more goes up.\n" : "Go on");
      for (const label of rows) w.press(label, 0);
      vi.advanceTimersByTime(400);
      for (const label of rows) w.press(label, 0);
      await settle();
      expect([w.guest.halted, w.shown(), w.t.state().blocks.length]).toEqual([true, [line, ...rows], 1]);
      w.press("Go on");
      expect(w.guest.building).toBe(true);
      // Stop itself always counts, also right after Go on.
      w.press("Stop", 0);
      expect(w.guest.halted).toBe(true);
    }
  });
  it("a long job: asks whether to go back to before", async () => {
    for (const ok of [true, false, "unkept", "busy"] as const) {
      const w = await inside();
      await build(w);
      vi.spyOn(w.t.w, "partly").mockReturnValue(true);
      w.at.back = ok;
      w.press("Stop");
      w.press("Take back what Claude built");
      await settle();
      expect(w.shown()).toEqual(["Not all of it can be taken back. Go back to before Claude came? What you built since goes too.", "Go back", "No"]);
      w.press("Go back");
      await settle();
      expect(w.said.at(-1)).toBe(ok === true ? "It's as it was before Claude came." : ok === "busy" ? "Try again in a moment." : ok ? "There's no room to keep what's here now, so it stays as it is." : 'That version can\'t be opened here. Look for "before Claude" in My Worlds.');
      expect(w.shown().includes("Bring it back")).toBe(ok === true);
      // Where it only couldn't be done just now, the question still stands.
      expect(w.shown().includes("Go back")).toBe(ok === "unkept" || ok === "busy");
    }
  });
});

describe("a page that was closed", () => {
  const again = async () => {
    const w = await inside();
    await build(w);
    w.guest.update(0);
    w.guest.update(2000);
    const next = world(w.t, w.shelf, w.relay);
    next.at.root = w.at.root;
    return { ...next, h: w.h, old: w };
  };
  it("goes on by a press, with the same builder, whose work can still be taken back", async () => {
    const w = await again();
    expect([w.guest.waitsIn(w.at.root, "other"), w.guest.waitsIn("other", "w1"), w.guest.waitsIn("other", "w2")]).toEqual([true, true, false]);
    w.guest.opened();
    expect(w.shown()).toEqual(["What Claude built is here. Let it go on?", "Yes, go on", "Leave it as it is"]);
    // Every panel says so in its line, not only the comments.
    expect([w.guest.atWork, w.guest.standing]).toEqual(["Let Claude go on?", "left"]);
    w.press("Yes, go on");
    await settle();
    expect(w.h.told("back")).toBeTruthy();
    w.press("Stop");
    w.press("Take back what Claude built");
    await settle();
    expect(w.t.state().blocks).toHaveLength(0);
  });
  it("the world changed since its last note: only going back to before is offered", async () => {
    const w = await again();
    w.at.root = "later";
    w.guest.opened();
    w.press("Yes, go on");
    await settle();
    w.press("Stop");
    w.press("Take back what Claude built");
    await settle();
    expect(w.shown()).toContain("Go back");
  });
  it("or is sent away, and hears it", async () => {
    const w = await again();
    w.guest.opened();
    w.press("Leave it as it is");
    await vi.advanceTimersByTimeAsync(500);
    expect(w.h.told("sent-away")).toBeTruthy();
    expect(w.shelf.size).toBe(0);
  });
  it("isn't offered in another world, nor when its time is over", async () => {
    const w = await again();
    w.at.root = "elsewhere"; w.at.id = "w2";
    w.guest.opened();
    expect([w.shown(), w.shelf.size]).toEqual([[], 1]);
    time.now += 3600;
    w.guest.opened();
    expect(w.shelf.size).toBe(0);
  });
  it("the headset was off for a while: nothing is lost, and it says that it goes on", async () => {
    const w = await inside();
    await build(w);
    w.guest.update(1000);
    await vi.advanceTimersByTimeAsync(60_000);
    w.guest.update(61_000);
    await settle();
    expect(w.h.told("back")).toBeTruthy();
    expect(w.said.at(-1)).toBe("Claude is going on where it was.");
    expect(w.t.state().blocks).toHaveLength(1);
  });
});
