import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgentGuest, asideName, guests, NO_ROOM, type GuestPage } from "../src/agent-guest.js";
import type { UiAction } from "nswp-sdk/ui";
import { AgentWorkshop, type Memory } from "../src/workshop.js";
import { helper, now, Relay, settle, time } from "./seat-relay.js";
import { made } from "./workshop-page.js";

const text = (v: unknown) => (typeof v === "function" ? (v as () => string)() : (v as string));
function world(t = made(), shelf = new Map<string, string>(), relay = new Relay()) {
  const said: string[] = [], aside: string[] = [], spoken: string[] = [], at = { root: "r0", name: "Harbor", id: "w1" as string | null, busy: undefined as string | undefined, account: true };
  let full = false, gone = 0;
  const page: GuestPage = {
    store: { getItem: (k) => shelf.get(k) ?? null, setItem: (k, v) => void shelf.set(k, v), removeItem: (k) => void shelf.delete(k) },
    prefix: () => "forge:", root: () => at.root, world: () => ({ name: at.name, id: at.id }), busy: () => at.busy,
    keepAside: async (name) => { if (full) throw Error("full"); aside.push(name); },
    come(name, from?: { tag: string; memory: Memory }) {
      const workshop = from ? new AgentWorkshop(t.page, undefined, "Adam", from.memory) : t.w;
      const tag = from?.tag ?? workshop.author({ name, kind: "agent" });
      return { tag, workshop, run: (c, i) => workshop.run(tag, c, i), speak: (w) => void spoken.push(w), gone: () => void gone++ };
    },
    saves: () => ({ account: at.account, needed: true }), save() {}, say: (s) => void said.push(s), refresh() {},
  };
  const guest = new AgentGuest(page, { socket: relay.socket, now }), rows: UiAction[] = [];
  guest.rows((r) => rows.push(r));
  return {
    t, shelf, relay, said, aside, spoken, at, guest, gone: () => gone, fill: () => (full = true),
    shown: () => rows.filter((r) => !r.hidden?.()).map((r) => text(r.label)),
    press: (label: string) => { const r = rows.find((x) => !x.hidden?.() && text(x.label) === label); if (!r) throw Error("No row " + label); r.act(); },
  };
}
const spot = { x: 0, z: 0 }, room = { do: "place", kind: "room", set: { x: -10, z: 5, w: 6, d: 5, y: 6 } };
async function inside(w = world()) {
  const i = (await w.guest.invite("Claude", spot))!;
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

describe("letting an agent in", () => {
  it("keeps this version first, then invites", async () => {
    const w = world(), going = w.guest.invite("Claude", spot);
    expect(w.shown()).toEqual(["Keeping this version…"]);
    const i = await going;
    expect(w.aside).toEqual(["Claude"]);
    expect(asideName("Harbor", "Claude")).toBe("Harbor before Claude");
    expect(asideName("A very long name for a small world", "An agent with a name").length).toBeLessThanOrEqual(36);
    expect([w.guest.rules, w.guest.never("Claude")]).toEqual(["One hour, in Harbor only. This version is kept first.", "Claude can't save, publish or delete."]);
    expect(i).toMatchObject({ v: 1, world: "Harbor", place: spot });
    expect(w.shown()).toEqual(["On its way to Claude.", "Stop waiting"]);
    time.now += 61;
    expect(w.shown()).toEqual(["Claude hasn't come yet.", "Stop waiting"]);
    w.press("Stop waiting");
    expect(w.shown()).toEqual([]);
  });
  it("lets nobody in where this version can't be kept", async () => {
    const w = world();
    w.fill();
    expect(await w.guest.invite("Claude", spot)).toBeUndefined();
    expect(w.said).toEqual([NO_ROOM("Claude")]);
    expect(w.relay.lines.size).toBe(0);
    expect(w.guest.taken).toBe(false);
  });
  it("lets nobody in where the world changed while it was kept, where nobody can build, or while it is shut", async () => {
    const w = world(), going = w.guest.invite("Claude", spot);
    w.at.root = "other";
    expect(await going).toBeUndefined();
    w.at.busy = "This is somebody's published world.";
    expect(w.guest.welcome).toBe(false);
    expect(await w.guest.invite("Claude", spot)).toBeUndefined();
    w.at.busy = undefined;
    guests.open = false;
    expect(await w.guest.invite("Claude", spot)).toBeUndefined();
    expect(w.aside).toHaveLength(1);
  });
  it("goes by what their computer says of the leave to build", async () => {
    const w = world();
    w.guest.comment = "c1";
    await w.guest.invite("Claude", spot);
    w.guest.leave("c1", "given", true);
    expect(w.shown()[0]).toBe("Claude has it and may build.");
    w.guest.leave("another", "given", false);
    expect(w.guest.taken).toBe(true);
    w.guest.leave("c1", "sent", false);
    expect(w.shown()).toEqual(["Sent, but it can't build: your computer didn't answer."]);
    expect(w.guest.taken).toBe(false);
    await w.guest.invite("Claude", spot);
    w.guest.leave("c1", "given", false);
    expect(w.shown()).toEqual(["Claude has the comment, but can't build yet."]);
  });
  it("one at a time", async () => {
    const w = await inside();
    expect(w.guest.welcome).toBe(false);
    expect(await w.guest.invite("Codex", spot)).toBeUndefined();
    expect(w.guest.name).toBe("Claude");
  });
});

describe("while it builds", () => {
  it("shows who builds, and pause, send away and undo", async () => {
    const w = await inside();
    expect(w.said).toEqual(["Claude is building."]);
    expect(w.shown()).toEqual(["Claude is building.", "Pause", "Send away"]);
    await build(w);
    expect(w.shown()).toContain("Undo all of Claude's work");
    w.press("Pause");
    expect(w.shown()).toEqual(["Claude is paused.", "Let Claude go on", "Send away", "Undo all of Claude's work"]);
    w.press("Let Claude go on");
    expect(w.shown()[0]).toBe("Claude is building.");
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
  it("done: says how to keep it, and an ordinary comment starts the next turn", async () => {
    const w = await inside();
    await w.h.put({ event: "asleep" });
    expect(w.shown()).toContain("Claude is done. Save to keep it in your account.");
    expect(w.shown()).toContain("Save");
    expect(w.guest.hears).toBe(false);
    w.at.account = false;
    expect(w.shown()[0]).toBe("Claude is done. Only in this browser. Clearing its site data deletes it.");
    expect(w.shown()).not.toContain("Save");
  });
  it("undo takes all its jobs back and leaves what the person changed", async () => {
    const w = await inside();
    await build(w);
    await w.h.put({ id: "far", call: "build", input: { job: "tower", steps: [{ ...room, set: { ...room.set, x: 10 } }] } });
    await settle();
    expect(w.t.state().blocks).toHaveLength(2);
    w.t.adam((s) => { s.blocks[0]!.h += 500; });
    w.press("Undo all of Claude's work");
    await settle();
    expect(w.t.state().blocks).toHaveLength(1);
    expect(w.said.at(-1)).toBe("Claude's work is gone. One piece stays, because it was changed since.");
  });
  it("sent away: it goes at once, and its work can still be undone", async () => {
    const w = await inside();
    await build(w);
    w.press("Send away");
    await settle();
    expect(w.gone()).toBe(1);
    expect(w.h.told("sent-away")).toBeTruthy();
    expect(w.shown()).toEqual(["Claude has left. What it built stays.", "Undo all of Claude's work"]);
    w.press("Undo all of Claude's work");
    await settle();
    expect(w.t.state().blocks).toHaveLength(0);
  });
  it("another world: the seat ends with this one", async () => {
    const w = await inside();
    w.guest.leaving();
    await settle();
    expect(w.h.told("closed")).toBeTruthy();
    expect(w.shelf.size).toBe(0);
    expect(w.shown()).toEqual([]);
  });
  it("asks before the hour is over", async () => {
    const w = await inside();
    time.now += 3600 - 300;
    expect(w.shown()).toContain("Claude can stay 5 more minutes.");
    w.press("One more hour");
    expect(w.shown()).not.toContain("One more hour");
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
  it("goes on by a press, with the same builder, whose work can still be undone", async () => {
    const w = await again();
    w.guest.opened();
    expect(w.shown()).toEqual(["Claude is still here. Go on?", "Let Claude go on", "Send it away"]);
    w.press("Let Claude go on");
    await settle();
    expect(w.h.told("back")).toBeTruthy();
    expect(w.shown()).toContain("Undo all of Claude's work");
    w.press("Undo all of Claude's work");
    await settle();
    expect(w.t.state().blocks).toHaveLength(0);
  });
  it("or is sent away, and hears it", async () => {
    const w = await again();
    w.guest.opened();
    w.press("Send it away");
    await vi.advanceTimersByTimeAsync(500);
    expect(w.h.told("sent-away")).toBeTruthy();
    expect(w.shelf.size).toBe(0);
  });
  it("isn't offered in another world, nor when its time is over", async () => {
    const w = await again();
    w.at.root = "elsewhere"; w.at.id = "w2";
    w.guest.opened();
    expect(w.shown()).toEqual([]);
    expect(w.shelf.size).toBe(1);
    time.now += 3600;
    w.guest.opened();
    expect(w.shelf.size).toBe(0);
  });
});
