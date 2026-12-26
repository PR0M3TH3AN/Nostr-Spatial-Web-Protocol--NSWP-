// The panel's way straight to a session, against a made-up sign-in address with a made-up computer. Nothing leaves this file.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as T from "three";
import { readCommentBuild, readSpatialComment, type CommentBuild, type CommentSessions, type CommentStanding, type SpatialComment } from "@nswp/core";
import { COMMENT_CHOICE_SAYS as SAYS } from "nswp-sdk/three";
import type { UiAction } from "nswp-sdk/ui";
import { AgentGuest, CANT_BUILD, guests, NOT_COME, NO_ROOM } from "../src/agent-guest.js";
import { CommentPen } from "../src/comment-pen.js";
import { NO_NEW, straight, visitedCard, type StraightWay } from "../src/comment-straight.js";
import type { Forge } from "../src/forge.js";
import { memory } from "./device-memory.js";

const root = "a".repeat(64), world = "b".repeat(24), NOW = 1_766_600_000;
type Session = [name: string, lastUsed: number];
const handle = (name: string) => Buffer.from(name.padEnd(16, ".")).toString("hex").slice(0, 32);
const list = (sessions: Session[], heard = NOW - 3): CommentSessions => ({ asOf: NOW, computers: [{ name: "Desktop", heard,
  sessions: sessions.map(([name, lastUsed]) => ({ id: handle(name), name, kind: "claude" as const, state: "idle" as const, lastUsed })) }] });
/** The same list, where the computer can start a chat that builds; and what it knows of those it has. */
const able = (got: CommentSessions, more: { builds?: Record<string, "yes" | "no">; buildsIn?: Record<string, { site: string; name: string; id?: string }>; heard?: number; ask?: true } = {}): CommentSessions => ({ ...got, computers: got.computers.map((c) => ({ ...c, heard: more.heard ?? c.heard,
  sessions: c.sessions.map((s) => ({ ...s, ...(more.builds?.[s.name] ? { builds: more.builds[s.name] } : {}), ...(more.buildsIn?.[s.name] ? { buildsIn: more.buildsIn[s.name] } : {}) })), starts: [{ id: handle("new on " + c.name), kind: "claude" as const, ...(more.ask ? { ask: true as const } : {}) }] })) });
const TWO = list([["Forge", 9], ["Worlds", 5]]);

/** BitLogin and a computer, made up: who may be asked, what it answers, and all it was given. */
function made(got: CommentSessions | { refused: string } = TWO) {
  const hears = new Set<() => void>(), signs = new Set<() => void>();
  const l = {
    got, here: true, who: "ab".repeat(32), window: true, yes: false,
    answer: "sent" as CommentStanding["step"] | { refused: string }, allows: 0, asks: [] as string[], /** So long they read the window (ms). */ reads: 0,
    /** What went along with each: leave to build, or nothing. `leave`: what its computer says of it. */
    builds: [] as (CommentBuild | undefined)[], leave: true,
    /** Of a comment to a new chat: the one that was started, and why none was. */
    session: undefined as string | undefined, why: undefined as CommentStanding["why"],
    sent: [] as [string, SpatialComment][], stands: new Map<string, CommentStanding["step"]>(), asked: [] as string[][],
    change() { for (const f of [...hears]) f(); },
    signer() { for (const f of [...signs]) f(); },
  };
  const line = {
    sessions: async () => l.got as CommentSessions,
    allow: async (o?: { start?: true }) => {
      l.allows++; l.asks.push(o?.start ? "new chats" : "comments");
      if (l.reads) await new Promise((r) => setTimeout(r, l.reads));
      if (l.yes) l.got = o?.start ? able(TWO) : TWO;
      return l.yes;
    },
    async send(to: string, c: SpatialComment, build?: CommentBuild) {
      l.sent.push([to, c]);
      l.builds.push(build);
      // As the sign-in address does it, with the same reader: one wrong part, and nothing goes.
      if (build && !readCommentBuild(JSON.parse(JSON.stringify(build)))) return { id: c.id, step: null, refused: "build" } as never;
      if (typeof l.answer !== "string") return l.answer as never;
      l.stands.set(c.id, l.answer);
      return { id: c.id, step: l.answer, ...(build ? { build: l.leave } : {}), ...(l.session ? { session: l.session } : {}), ...(l.why ? { why: l.why } : {}) };
    },
    standing: async (ids: readonly string[]) => { l.asked.push([...ids]); return ids.flatMap((id) => (l.stands.has(id) ? [{ id, step: l.stands.get(id)!, ...(l.builds[l.sent.findIndex(([, c]) => c.id === id)] ? { build: l.leave } : {}), ...(l.session ? { session: l.session } : {}), ...(l.why ? { why: l.why } : {}) }] : [])); },
    onChange: (f: () => void) => { hears.add(f); return () => void hears.delete(f); },
  };
  const way: StraightWay = {
    line: () => (l.here ? line : null), who: () => l.who, onSigner: (f) => { signs.add(f); return () => void signs.delete(f); },
    noWindow: (xr) => xr && !l.window, allow: (_c, ask) => ask(),
  };
  return Object.assign(l, { way });
}
const settled = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const later = async (ms = 600) => { await vi.advanceTimersByTimeAsync(ms); await settled(); };
const is = (v: unknown) => (typeof v === "function" ? v() : v);

async function panel(l: ReturnType<typeof made>, { xr = true, store = memory(), prefix = "forge:" } = {}) {
  vi.stubGlobal("localStorage", store.store);
  const said: string[] = [], opened = vi.fn(), group = new T.Group();
  const f = {
    ready: true, root, playing: false, prefix, panel: "comments", inXR: xr, group, wrist: { open: opened },
    reviewWorld: () => world, reviewAbout: () => ({ name: "Bellwater", versions: [] }), displays: { hit: "" }, blockout: { hover: null }, setMode() {}, penColour() {},
  };
  const pen = new CommentPen(f as unknown as Forge, () => {}, (s) => { if (s) said.push(s); }, l.way);
  const rows: UiAction[] = [];
  pen.actions((r) => rows.push(r), () => {}, () => false, () => undefined, () => false);
  pen.open();
  await later();
  const leave = vi.spyOn(pen.sends, "send").mockResolvedValue();
  const row = (id: string) => { const r = rows.find((r) => r.id === "fg-comment-" + id); return r && !is(r.hidden) ? { label: is(r.label) as string, detail: is(r.detail) as string, on: is(r.on) as boolean } : undefined; };
  return {
    f, pen, said, opened, store, rows, row, leave,
    async press(id: string) { rows.find((r) => r.id === "fg-comment-" + id)!.act(); await settled(); },
    /** A drawing of two strokes, and its words. */
    async write(text: string) {
      const camera = new T.PerspectiveCamera();
      for (const x of [1, 4]) { pen.begin(new T.Vector3(x, 2, 3), 1, camera); pen.move(new T.Vector3(x + 1, 2, 3)); pen.end(); }
      if (xr) { pen.finish(); rows.find((r) => r.id === "fg-comment-step-type")!.act(text); } else rows.find((r) => r.id === "fg-comment-save")!.act(text);
      await settled();
    },
  };
}
beforeEach(() => { straight.agentCard = true; vi.useFakeTimers(); vi.stubGlobal("location", { origin: "https://forge.bitblocks.network" }); });
afterEach(() => { straight.agentCard = true; vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("in a headset one press sends it to the session it names, with its drawing, and says what became of it", async () => {
  const l = made(), t = await panel(l);
  await t.write("Make the porch wider.");
  expect(t.row("step-send")).toMatchObject({ label: "Send to: Forge", detail: "Desktop · idle" });
  expect(t.row("step-other")).toMatchObject({ label: "Another agent", detail: "1 other" });
  expect(l.sent).toEqual([]);
  await t.press("step-send");
  expect(l.sent.map(([to]) => to)).toEqual([handle("Forge")]);
  const [, c] = l.sent[0];
  expect(readSpatialComment(JSON.parse(JSON.stringify(c)))).toEqual(c);
  expect([c.id, c.text, c.marks.map((m) => m.pointsMm.length), c.site, c.world.id]).toEqual([t.pen.selected!.id, "Make the porch wider.", [2, 2], location.origin, world]);
  // It stays in the list, and no press is offered that would send it twice.
  expect([t.row("to-agent"), t.row("other"), t.row("sent")?.label, t.said.at(-1)]).toEqual([undefined, undefined, "On its way to Forge.", "On its way to Forge."]);
  await t.press("to-agent");
  expect([t.pen.sendable, l.sent.length, t.leave.mock.calls.length]).toEqual([false, 1, 0]);
  for (const [step, words] of [["waiting", "Waiting its turn in Forge."], ["given", "Sent to Forge."]] as const) {
    l.stands.set(c.id, step); l.change(); await settled();
    expect([t.row("sent")?.label, t.said.at(-1)]).toEqual([words, words]);
  }
  expect(t.pen.book!.saved).toHaveLength(1);
  // After a reload it is known, and isn't asked about any more.
  l.asked.length = 0;
  const again = await panel(l, { store: t.store });
  expect([again.row("sent")?.label, again.row("to-agent"), l.asked, again.said]).toEqual(["Sent to Forge.", undefined, [], []]);
});

it("a comment goes only at a press: not when it is written, chosen for, or the list comes in", async () => {
  const l = made(), t = await panel(l);
  await t.write("Make the porch wider.");
  await t.press("step-other");
  expect([t.row("who")?.label, t.row("who-1"), t.row("who-2")?.label, t.row("step-send"), t.row("step-save")]).toEqual(["Who gets it?", { label: "Forge", detail: "Desktop · idle", on: true }, "Worlds", undefined, undefined]);
  await later();
  await t.press("who-2");
  expect(t.row("step-send")?.label).toBe("Send to: Worlds");
  // The second half of a double press finds Send there now.
  await t.press("step-save");
  await t.press("to-agent");
  expect(l.sent).toEqual([]);
  l.change(); l.signer(); await later(20000);
  expect([l.sent.length, t.leave.mock.calls.length]).toEqual([0, 0]);
  await t.press("to-agent");
  expect(l.sent.map(([to]) => to)).toEqual([handle("Worlds")]);
});

it("a drawing that is saved for the first time stays open with its comment", async () => {
  const l = made(), t = await panel(l), off = vi.spyOn(t.f, "setMode");
  // Begun in a drawing nobody saved.
  t.f.reviewWorld = (() => null) as never;
  t.pen.close();
  t.pen.open();
  await later();
  await t.write("Make the porch wider.");
  await t.press("step-save");
  await t.write("And a lamp.");
  await t.press("step-save");
  const shown = t.pen.selected!.id;
  t.f.reviewWorld = () => world;
  t.pen.update();
  expect([off.mock.calls.length, t.pen.enabled, t.pen.selected?.id, t.pen.book!.world, t.pen.book!.saved.length]).toEqual([0, true, shown, world, 2]);
  await t.press("to-agent");
  expect(l.sent[0]![1]).toMatchObject({ id: shown, text: "And a lamp." });
  // Another world: that closes it, as ever.
  t.f.reviewWorld = () => "c".repeat(24);
  t.pen.update();
  expect(off).toHaveBeenCalledWith("off");
});

it("B sends only to the one it named", async () => {
  const l = made(), t = await panel(l);
  await t.write("Make the porch wider.");
  await t.press("step-save");
  expect(t.said.at(-1)).toBe("Comment saved. B sends it to Forge.");
  // The session it named is gone meanwhile: B shows who there is, and sends nothing.
  l.got = list([["Worlds", 5]]); l.change(); await later();
  expect([t.row("to-agent")?.label, t.row("other")?.detail, t.pen.finish(), l.sent.length]).toEqual(["Choose who gets it", "or leave it in BitAgents", true, 0]);
  await t.press("to-agent"); await later(); await t.press("who-1"); await later();
  expect([t.pen.finish(), t.said.at(-1), l.sent.length]).toEqual([false, "B sends it to Worlds.", 0]);
  t.pen.finish(); await settled();
  expect(l.sent.map(([to]) => to)).toEqual([handle("Worlds")]);
});

it("not allowed yet, in a headset with no window: the phone is named, BitLogin isn't asked, and the next press sends", async () => {
  const l = made({ refused: "not-allowed" }); l.window = false;
  const t = await panel(l);
  await t.write("Make the porch wider.");
  expect(t.row("step-send")).toMatchObject({ label: "Send to an agent", detail: SAYS.notAllowed });
  await t.press("step-send");
  expect([l.allows, l.sent.length, t.row("sent")?.label, t.row("other")?.label]).toEqual([0, 0, SAYS.onPhone("the Forge"), "Leave VR to allow it"]);
  expect(t.pen.book!.saved).toHaveLength(1);
  // Allowed on the phone meanwhile: the press finds it, and sends nothing yet, since nobody has read who gets it.
  l.got = TWO; await later();
  await t.press("to-agent");
  expect([t.row("sent"), t.row("to-agent")?.label, l.sent.length]).toEqual([undefined, "Send to: Forge", 0]);
  await later(); await t.press("to-agent");
  expect([l.sent.length, l.allows]).toEqual([1, 0]);
});

it("not allowed yet, where a window can open: a press asks, a no sends nothing, a yes shows who gets it", async () => {
  for (const xr of [false, true]) {
    const l = made({ refused: "not-allowed" }), t = await panel(l, { xr });
    await t.write("Make the porch wider.");
    expect(l.allows).toBe(0);
    await t.press(xr ? "step-send" : "to-agent");
    expect([l.allows, l.sent.length, t.row("sent")?.label]).toEqual([1, 0, SAYS.notYes]);
    l.yes = true; await later();
    await t.press("to-agent");
    expect([l.allows, l.sent.length, t.row("to-agent")?.label, t.row("sent")]).toEqual([2, 0, "Send to: Forge", undefined]);
    await later(); await t.press("to-agent");
    expect(l.sent).toHaveLength(1);
  }
});

it("no computers is said at their press and not before, and BitAgents still takes it", async () => {
  const l = made({ asOf: NOW, computers: [] }), t = await panel(l, { xr: false });
  await t.write("Make the porch wider.");
  expect([t.row("to-agent"), t.row("sent")]).toEqual([{ label: "Send to an agent", detail: "Press to look for your computers.", on: undefined }, undefined]);
  await t.press("to-agent");
  expect(t.row("sent")?.label).toBe(SAYS.noComputer);
  await later(); await t.press("other");
  expect([t.row("who-why")?.label, t.row("who-1"), t.row("who-leave")?.label]).toEqual([SAYS.noComputer, undefined, "Leave it in BitAgents"]);
  await later(); await t.press("who-leave");
  expect([t.leave.mock.calls.length, l.sent.length, t.row("to-agent")?.label]).toEqual([1, 0, "Send to an agent"]);
});

it("a computer that is off: said so, sent once, and found again days later", async () => {
  const l = made(list([["Forge", 9]], NOW - 3 * 86400)), t = await panel(l);
  await t.write("Make the porch wider.");
  expect(t.row("step-send")?.detail).toBe("Desktop · last heard 3 days ago");
  await t.press("step-send");
  await later(20000);
  expect([t.row("sent")?.label, t.said.at(-1), t.row("to-agent")]).toEqual([SAYS.off, SAYS.off, undefined]);
  const next = await panel(l, { store: t.store });
  expect([next.row("sent")?.label, next.row("to-agent"), next.said]).toEqual([SAYS.off, undefined, []]);
  l.stands.set(l.sent[0][1].id, "given"); l.change(); await settled();
  expect([next.said, l.sent.length]).toEqual([["Sent to Forge."], 1]);
  // Seven days went by with nobody there: it can be sent again, under the same id.
  await next.write("And a lamp."); await next.press("step-send");
  const { id } = l.sent[1][1];
  l.stands.set(id, "late"); l.change(); await later();
  expect([next.row("sent")?.label, next.row("to-agent")?.label]).toEqual([SAYS.late, "Send to: Forge"]);
  await next.press("to-agent");
  expect(l.sent.map(([, c]) => c.id).slice(1)).toEqual([id, id]);
});

it("no word from a computer that is on is said once", async () => {
  const l = made(), t = await panel(l);
  await t.write("Make the porch wider."); await t.press("step-send");
  await later(9000);
  expect([t.row("sent")?.label, t.said.filter((s) => s === SAYS.quiet).length]).toEqual([SAYS.quiet, 1]);
});

it("a session that is gone, too many at once, and no answer: nothing went, the words stay, and another press sends", async () => {
  for (const [answer, words] of [["gone", SAYS.gone], [{ refused: "no-session" }, SAYS.gone], [{ refused: "slow" }, SAYS.limited], [{ refused: "unanswered" }, SAYS.unanswered], ["old", SAYS.old]] as const) {
    const l = made(), t = await panel(l);
    await t.write("Make the porch wider.");
    l.answer = answer as never;
    if (words === SAYS.gone) l.got = list([["Worlds", 5]]);
    await t.press("step-send"); await later();
    expect([t.row("sent")?.label, t.pen.selected?.text, t.pen.sendable]).toEqual([words, "Make the porch wider.", true]);
    expect(t.row("to-agent")?.label).toBe(words === SAYS.gone ? "Choose who gets it" : "Send to: Forge");
    l.answer = "given";
    if (words === SAYS.gone) { await t.press("to-agent"); await later(); await t.press("who-1"); await later(); }
    await t.press("to-agent");
    expect([l.sent.length, new Set(l.sent.map(([, c]) => c.id)).size, t.row("sent")?.label]).toEqual([2, 1, words === SAYS.gone ? "Sent to Worlds." : "Sent to Forge."]);
  }
});

it("unsure: a new id only after Send again, and even then only at Send", async () => {
  const l = made(), t = await panel(l);
  await t.write("Make the porch wider."); await t.press("step-send");
  const { id } = l.sent[0][1];
  expect(t.row("again")).toBeUndefined();
  l.stands.set(id, "unsure"); l.change(); await settled();
  expect([t.row("sent")?.label, t.row("to-agent"), t.row("again")?.label]).toEqual([SAYS.unsure, undefined, "Send again"]);
  await t.press("again"); await t.press("to-agent");
  expect(l.sent).toHaveLength(1);
  await later(); await t.press("to-agent");
  expect(l.sent).toHaveLength(2);
  const second = l.sent[1][1].id;
  expect([second === id, /^[0-9a-f]{24}$/.test(second), t.pen.selected!.id]).toEqual([false, true, id]);
  // Known by its new id after a reload too.
  const next = await panel(l, { store: t.store });
  l.stands.set(second, "given"); l.change(); await settled();
  expect(next.row("sent")?.label).toBe("Sent to Forge.");
});

it("eight sessions stand on two pages", async () => {
  const l = made(list(Array.from({ length: 8 }, (_, i): Session => ["S" + (i + 1), 100 - i]))), t = await panel(l, { xr: false });
  await t.write("Make the porch wider."); await t.press("other"); await later();
  const names = () => [1, 2, 3, 4, 5, 6].flatMap((i) => t.row("who-" + i)?.label ?? []);
  expect([names(), t.row("who-next")?.label]).toEqual([["S1", "S2", "S3", "S4", "S5", "S6"], "More (1 of 2)"]);
  await t.press("who-next");
  expect(names()).toEqual(["S7", "S8"]);
  await t.press("who-2"); await later(); await t.press("to-agent");
  expect(l.sent[0][0]).toBe(handle("S8"));
});

it("where it isn't offered, or while the card is shut, everything is as it was", async () => {
  const away = made(); away.here = false;
  const t = await panel(away);
  await t.write("Make the porch wider.");
  expect([t.row("step-send")?.label, t.row("step-other")]).toEqual(["Send to an agent", undefined]);
  await t.press("step-send");
  expect([t.leave.mock.calls.length, away.sent.length]).toEqual([1, 0]);
  straight.agentCard = false;
  const l = made(), shut = await panel(l);
  await shut.write("Make the porch wider.");
  await shut.press("step-send");
  expect([shut.leave.mock.calls.length, l.sent.length, l.asked.length, shut.rows.some((r) => /who|other|again/.test(r.id))]).toEqual([1, 0, 0, false]);
});

it("another account sees nothing of it, and no two rows have one id", async () => {
  const l = made(), t = await panel(l);
  await t.write("Make the porch wider."); await t.press("step-send");
  const ids = t.rows.map((r) => r.id);
  expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  l.who = "cd".repeat(32); l.asked.length = 0;
  await panel(l, { store: t.store, prefix: "forge:user:" + l.who + ":" });
  expect(l.asked).toEqual([]);
});

it("the kit's own card in a published world opens with this panel, and not before", () => {
  expect(visitedCard()).toEqual({ siteName: "the Forge" });
  straight.agentCard = false;
  expect(visitedCard()).toEqual({ siteName: "the Forge", toSession: false });
});

// ---- "Let … build here": an invitation goes out only after that row's own press.
class Quiet { readyState = 0; close() {} send() {} }
function letsIn(p: Awaited<ReturnType<typeof panel>>) {
  guests.open = true;
  const aside: string[] = [], it = { root, full: false, slow: 0, busy: undefined as string | undefined };
  const guest = new AgentGuest({
    store: { getItem: () => null, setItem() {}, removeItem() {} }, prefix: () => "forge:", root: () => it.root, world: () => ({ name: "Bellwater", id: world }), busy: () => it.busy,
    async keepAside(who) { if (it.slow) await new Promise((r) => setTimeout(r, it.slow)); if (it.full) throw Error("full"); aside.push(who); },
    headset: () => true, goBack: async () => false, keepAfter: async () => {}, signIn() {}, steps: () => 0, undo: async () => {}, ask() {}, forget: () => p.pen.straight.forget(),
    come: () => { throw Error("nobody comes here"); }, saves: () => ({ account: true, kept: "account" }), save() {}, say: (s) => void p.said.push(s), refresh() {},
  }, { socket: () => new Quiet() as unknown as WebSocket });
  (p.f as unknown as { guest: AgentGuest }).guest = guest;
  return { guest, aside, it };
}
/** A plain comment on its way, half a second later. */
async function went(l = made(), store = memory()) {
  const p = await panel(l, { store }), g = letsIn(p);
  await p.write("Build a hut here.");
  await p.press("step-send");
  await later();
  const { id } = l.sent[0]![1];
  return { l, p, ...g, id, arrives: async (step: CommentStanding["step"] = "given") => { l.stands.set(id, step); l.change(); await later(); } };
}
afterEach(() => { guests.open = false; });

it("one Send; what it doesn't do is said, and where Send stood they can let it build", async () => {
  const l = made(), p = await panel(l);
  letsIn(p);
  await p.write("Build a hut here.");
  expect(p.rows.filter((r) => !is(r.hidden) && /build here/i.test(String(is(r.label))))).toEqual([]);
  await p.press("step-send");
  // The second half of a double press on Send lets nobody in.
  await p.press("let-in");
  await later();
  expect(l.builds).toEqual([undefined]);
  expect([p.row("sent-only")?.label, p.row("let-in")]).toMatchObject(["It can answer, but not build.", { label: "Let Forge build here", detail: "Forge goes on here." }]);
  const lines = [1, 2, 3, 4, 5].flatMap((n) => p.row("let-in-" + n)?.label ?? []);
  expect(lines.join(" ")).toBe("In Bellwater only, for one hour. It can also change or remove what's there. Bellwater is kept as it is now, so you can go back. Forge can't save or publish.");
  expect(Math.max(...lines.map((s) => s.length))).toBeLessThanOrEqual(47);
});
it("no other press lets anybody in: not Send, not B, not opening or leaving", async () => {
  const { l, p, guest, aside, arrives } = await went();
  p.pen.finish(); p.pen.finish();
  await arrives();
  p.pen.finish(); p.pen.finish();
  await later();
  await p.write("And this.");
  p.pen.finish(); await later(); p.pen.finish(); p.pen.finish(); await later();
  for (const r of p.rows) if (!is(r.hidden) && r.id !== "fg-comment-let-in" && !/delete|remove/.test(r.id)) { await r.act(); await later(); }
  p.pen.close(); p.pen.open();
  await later(120_000);
  expect(l.builds.length).toBeGreaterThan(0);
  expect(l.builds.every((b) => b === undefined)).toBe(true);
  expect([aside, guest.taken]).toEqual([[], false]);
});
it("the comment arrives late: the press counts at once, and the invitation goes by itself, once, and names that comment", async () => {
  const { l, p, guest, aside, id, arrives } = await went();
  void p.press("let-in"); void p.press("let-in");
  await later();
  expect([p.said.at(-1), guest.taken, aside, p.row("let-in")]).toEqual(["Forge is let in as soon as it has your comment.", true, ["Forge"], undefined]);
  await later(200_000);
  await arrives("waiting");
  expect(l.sent).toHaveLength(1);
  // It is asked about once a minute, or the sign-in address stops listening.
  l.asked.length = 0;
  await later(180_000);
  expect(l.asked.length).toBeGreaterThanOrEqual(3);
  const pressed = Date.now();
  await arrives();
  expect(l.sent).toHaveLength(2);
  expect(l.sent[1]).toMatchObject([handle("Forge"), { text: "Build a hut here." }]);
  expect(l.sent[1]![1].id).not.toBe(id);
  expect(l.builds[1]).toMatchObject({ v: 1, world: "Bellwater", place: { x: 1, z: 3 }, of: id, relays: ["wss://relay.bitblocks.network"] });
  expect(Object.keys(l.builds[1]!.place)).toEqual(["x", "z"]);
  // Made when it went, not at the press.
  expect(l.builds[1]!.until).toBeGreaterThanOrEqual(Math.floor(pressed / 1000) + 3600);
  await later(300_000);
  expect([l.sent.length, guest.state()]).toEqual([2, "Forge hasn't come yet. Is your computer on?"]);
});
it("while it is let in, every comment calls the world what the invitation called it, also after another name", async () => {
  const { l, p, guest, arrives } = await went();
  await p.press("let-in");
  await arrives();
  const name = l.builds[1]!.world;
  p.f.reviewAbout = () => ({ name: "Harbor", versions: [] });
  await p.write("And a roof.");
  await p.press("step-send");
  await later();
  expect([name, ...l.sent.slice(1).map(([, c]) => [c.text, c.world.name])]).toEqual(["Bellwater", ["Build a hut here.", "Bellwater"], ["And a roof.", "Bellwater"]]);
  expect(l.builds[2]).toBeUndefined();
  // Once nobody is let in any more, it goes by its new name.
  guest.noMore();
  await p.write("Look here.");
  await p.press("step-send");
  await later();
  expect(l.sent.at(-1)![1].world.name).toBe("Harbor");
});
it("the id it names is the one the comment really went under", async () => {
  const { l, p, arrives, id } = await went();
  await arrives("unsure");
  await p.press("again"); await later(); await p.press("to-agent"); await later();
  const second = l.sent[1]![1].id;
  await p.press("let-in");
  l.stands.set(second, "given"); l.change(); await later();
  expect([second === id, l.builds[2]?.of]).toEqual([false, second]);
});
it("nobody can say whether it arrived: that lets it in as well", async () => {
  const { l, p, id, arrives } = await went();
  await p.press("let-in");
  await arrives("unsure");
  expect(l.builds[1]?.of).toBe(id);
});
it("they give up first: nothing goes, also when the comment arrives after that", async () => {
  const { l, p, guest, arrives } = await went();
  await p.press("let-in");
  await later();
  p.pen.straight.forget(); guest.noMore();
  await arrives();
  await later(120_000);
  expect([l.sent.length, guest.taken]).toEqual([1, false]);
  // They may press again.
  await p.press("let-in"); await later();
  expect(l.sent).toHaveLength(2);
});
it("leaving the world, signing out, the yes taken back, or a comment that never arrives end the press", async () => {
  for (const how of ["leave", "out", "taken back", "late"] as const) {
    const { l, p, guest, arrives } = await went();
    await p.press("let-in");
    await later();
    if (how === "leave") guest.leaving();
    if (how === "out") l.here = false, l.signer();
    if (how === "taken back") { l.got = { refused: "not-allowed" }; l.change(); }
    if (how === "late") await arrives("late");
    await later(61_000);
    expect([how, guest.taken]).toEqual([how, false]);
    l.here = true; l.got = TWO; l.signer();
    await arrives();
    await later(120_000);
    expect([how, l.builds.filter(Boolean).length]).toEqual([how, 0]);
  }
});
it("after half an hour it counts no more, and the card says so", async () => {
  const { l, p, guest, arrives } = await went();
  await p.press("let-in");
  await later(31 * 60_000);
  expect([guest.taken, guest.state(), p.said.at(-1)]).toEqual([false, NOT_COME("Forge"), NOT_COME("Forge")]);
  await arrives();
  expect(l.sent).toHaveLength(1);
});
it("too many at once, or no answer: the same comment and the same invitation again a minute later", async () => {
  for (const refused of ["slow", "unanswered"]) {
    const { l, p, guest, arrives } = await went();
    await arrives();
    l.answer = { refused };
    await p.press("let-in"); await later();
    expect([l.sent.length, guest.taken]).toEqual([2, true]);
    await later(30_000);
    expect(l.sent).toHaveLength(2);
    l.answer = "given";
    await later(40_000);
    expect(l.sent).toHaveLength(3);
    expect([l.sent[2]![1].id, l.builds[2]]).toEqual([l.sent[1]![1].id, l.builds[1]]);
    await later(120_000);
    expect(l.sent).toHaveLength(3);
  }
});
it("it goes to the one who has the comment, whoever is chosen for the next", async () => {
  const { l, p, arrives } = await went();
  await p.press("let-in");
  p.pen.straight.open(); await later(); await p.press("who-2"); await later();
  await arrives();
  expect(l.sent.map(([to]) => to)).toEqual([handle("Forge"), handle("Forge")]);
  await p.write("And a lamp.");
  expect(p.row("step-send")?.label).toBe("Send to: Worlds");
});
it("nobody is let in where this version can't be kept, or a chat has no tools for it", async () => {
  const a = await went();
  await a.arrives();
  a.it.full = true;
  await a.p.press("let-in"); await later(5000);
  expect([a.l.sent.length, a.guest.taken, a.p.said.at(-1)]).toEqual([1, false, NO_ROOM("Forge")]);
  const l = made(), b = await went(l);
  l.leave = false;
  await b.arrives();
  l.answer = "given";
  await b.p.press("let-in"); await later();
  expect([l.sent.length, b.guest.taken, b.guest.state()]).toEqual([2, false, CANT_BUILD]);
});
it("busy with a change of their own: a moment later", async () => {
  const { l, p, it: w, arrives } = await went();
  await p.press("let-in");
  w.busy = "One moment.";
  await arrives();
  expect(l.sent).toHaveLength(1);
  w.busy = undefined;
  await later(3000);
  expect(l.sent).toHaveLength(2);
});
it("what an agent that builds here has heard isn't offered again, also after a reload", async () => {
  const l = made(), store = memory(), p = await panel(l, { store });
  await p.write("Make the door wider.");
  await p.press("step-save");
  await later();
  expect(p.row("to-agent")).toBeTruthy();
  p.pen.straight.arrived(p.pen.selected!.id, "Claude");
  expect([p.row("to-agent"), p.pen.sendable, p.row("sent")?.label]).toEqual([undefined, false, "Sent to Claude."]);
  const after = await panel(l, { store });
  expect([after.row("to-agent"), after.row("sent")?.label]).toEqual([undefined, "Sent to Claude."]);
  await after.press("to-agent");
  await later();
  expect(l.sent).toEqual([]);
});

// ---- "Build here with a new Claude".
const NEW = handle("new on Desktop"), HOUSE = handle("House");
const build = (p: { rows: UiAction[] }) => p.rows.filter((r) => !is(r.hidden) && /build here|New chat/i.test(String(is(r.label)))).map((r) => r.id.replace("fg-comment-", ""));
/** A comment is written and kept, and the list of who can get it stands open. */
async function chooses(l: ReturnType<typeof made>, xr = true) {
  const p = await panel(l, { xr }), g = letsIn(p);
  await p.write("Build a hut here.");
  if (xr) await p.press("step-other"); else await p.press("other");
  await later();
  return { l, p, ...g };
}

it("the first row builds with a new Claude: choosing it sends nothing, and Send then says what it does", async () => {
  const { l, p, guest } = await chooses(made(able(TWO)));
  expect(p.row("who-new")).toEqual({ label: "Build here with a new Claude", detail: "On Desktop. Knows this world, not your other chats.", on: false });
  expect(p.rows.filter((r) => /comment-who/.test(r.id) && !is(r.hidden)).map((r) => is(r.label))).toEqual(["Who gets it?", "Build here with a new Claude", "Forge", "Worlds", "Leave it in BitAgents", "Back"].map((s, i) => (i === 0 || i === 4 ? expect.any(String) : s)));
  await p.press("who-new");
  await later();
  expect([l.sent, guest.taken]).toEqual([[], false]);
  expect(p.row("step-send")).toMatchObject({ label: "Send, and let Claude build here", detail: "On Desktop. Knows this world, not your other chats." });
  expect([1, 2, 3, 4, 5].flatMap((n) => p.row("step-yes-" + n)?.label ?? []).join(" ")).toBe("In Bellwater only, for one hour. It can also change or remove what's there. Bellwater is kept as it is now, so you can go back. Claude can't save or publish.");
  // Another one after all: Send is a plain one again.
  await p.press("step-other"); await later(); await p.press("who-1"); await later();
  expect([p.row("step-send")!.label, p.row("step-yes-1")]).toEqual(["Send to: Forge", undefined]);
});

it("one press: this version is kept, and the comment and the leave go together, once", async () => {
  const l = made(able(TWO)), { p, guest, aside } = await chooses(l);
  l.session = HOUSE;
  await p.press("who-new"); await later(); await p.press("step-send");
  await later();
  expect([l.sent.map(([to]) => to), aside.length > 0, guest.taken]).toEqual([[NEW], true, true]);
  expect([l.sent[0]![1].text, l.builds[0]]).toMatchObject(["Build a hut here.", { v: 1, world: "Bellwater" }]);
  expect(l.builds[0]!.of).toBeUndefined();
  await later(120_000);
  await p.press("to-agent"); await p.press("let-in"); await later();
  expect([l.sent.length, build(p)]).toEqual([1, []]);
  expect(p.row("sent")!.label).not.toMatch(/New chat that can build/);
  // The chat that was started stands in the list: the next comment goes there, and starts none.
  l.got = able(list([["House", 20], ["Forge", 9]]));
  l.change(); await later();
  expect(p.pen.straight.send().label).toBe("Send to: House");
});

it("a press that stood for something else, B, opening and leaving start nobody", async () => {
  const l = made(able(TWO)), { p, guest } = await chooses(l);
  // The second half of a double press on the row.
  p.rows.find((r) => r.id === "fg-comment-who-new")!.act();
  p.rows.find((r) => r.id === "fg-comment-step-send")!.act();
  await settled();
  expect([l.sent, guest.taken]).toEqual([[], false]);
  await later();
  const before = p.opened.mock.calls.length;
  expect([p.said.at(-1), p.pen.finish(), p.opened.mock.calls.length - before, l.sent.length]).toEqual([expect.stringContaining("B opens your wrist to send it."), true, 1, 0]);
  p.pen.open(); await later(120_000);
  expect([l.sent.length, guest.taken]).toEqual([0, false]);
});

it("a world that was built with a Claude: the same chat, not another new one", async () => {
  const at = { site: "https://forge.bitblocks.network", name: "Bellwater" };
  const l = made(able(list([["Forge", 9], ["House", 5]]), { builds: { House: "yes" }, buildsIn: { House: { ...at, id: world } } })), { p } = await chooses(l);
  expect(p.row("who-new")).toMatchObject({ label: "Claude · builds in Bellwater", detail: "On Desktop. Knows what you built together." });
  // A new one stands under it, at the end.
  expect(p.row("who-new-2")!.label).toBe("Build here with a new Claude");
  await p.press("who-new"); await later(); await p.press("step-send"); await later();
  expect([l.sent.map(([to]) => to), !!l.builds[0]]).toEqual([[HOUSE], true]);
  for (const not of [{ ...at, id: "c".repeat(24) }, { ...at, site: "https://elsewhere.example", id: world }]) {
    const other = await chooses(made(able(TWO, { buildsIn: { Forge: not } })));
    expect(other.p.row("who-new")!.label).toBe("Build here with a new Claude");
  }
});

it("offered only where somebody can be let in and a computer that is on can start one", async () => {
  for (const [l, open] of [[made(TWO), true], [made(able(TWO)), false], [made(able(TWO, { heard: NOW - 86_400 })), true]] as const) {
    const { p } = await chooses(l);
    guests.open = open;
    expect(p.row("who-new")).toBeUndefined();
  }
  // Chosen, and then the switch goes, or the computer: a plain Send never starts one.
  const l = made(able(TWO)), { p } = await chooses(l);
  await p.press("who-new"); await later();
  guests.open = false;
  expect(p.row("step-send")!.label).not.toMatch(/build|new chat/i);
  await p.press("step-send"); await later();
  expect(l.sent).toEqual([]);
});

it("the chat has no tools for it: a new Claude goes on with what they said, by one press", async () => {
  const { l, p, id, guest } = await went(made(able(TWO, { builds: { Forge: "no" } })));
  expect(p.row("let-in")).toMatchObject({ label: "Let Claude build here", detail: "A new Claude does it. It gets what you just said." });
  await p.press("let-in"); await later();
  // Whether the first chat has the comment by now doesn't matter: this one gets it along.
  expect(l.sent.map(([to]) => to)).toEqual([handle("Forge"), NEW]);
  expect([l.sent[1]![1].text, l.sent[1]![1].id === id, l.builds[1]!.of, guest.taken]).toEqual(["Build a hut here.", false, id, true]);
});

it("no computer can build: said, and where one is only off, what to do", async () => {
  for (const [heard, words] of [[undefined, "No computer of yours can build here yet."], [NOW - 86_400, "Desktop can build here, but it's off. Switch it on first."]] as const) {
    const got = able(TWO, { builds: { Forge: "no" }, ...(heard ? { heard } : {}) });
    const { p } = await went(made(heard ? got : { ...got, computers: got.computers.map(({ starts: _, ...c }) => c) }));
    expect([p.row("let-in"), [1, 2, 3, 4, 5].flatMap((n) => p.row("let-in-" + n)?.label ?? []).join(" ")]).toEqual([undefined, words]);
  }
});

it("it hasn't come after a minute: the first leave ends, and only then does a new Claude get one", async () => {
  const { l, p, id, guest, arrives } = await went(made(able(TWO)));
  await p.press("let-in"); await arrives();
  expect([l.sent.length, p.row("let-new")]).toEqual([2, undefined]);
  await later(62_000);
  expect(p.row("let-new")).toMatchObject({ label: "Let a new Claude build here", detail: "It hasn't come." });
  const order: string[] = [], end = guest.noMore.bind(guest), invite = guest.invite.bind(guest);
  vi.spyOn(guest, "noMore").mockImplementation((w) => { end(w); order.push("ended " + guest.taken); });
  vi.spyOn(guest, "invite").mockImplementation((...a) => { order.push("next, after " + l.sent.length); return invite(...a); });
  await p.press("let-new"); await later();
  expect(order).toEqual(["ended false", "next, after 2"]);
  expect([l.sent.map(([to]) => to), l.builds[2]!.of]).toEqual([[handle("Forge"), handle("Forge"), NEW], id]);
  expect(l.builds[2]!.page).not.toBe(l.builds[1]!.page);
  // Once: it is that new one who is awaited now.
  await later(62_000);
  expect([p.row("let-new"), l.sent.length]).toEqual([undefined, 3]);
});

it("their computer has two at work, or many were started: no chat, it says why, and another press may try again", async () => {
  for (const [why, words] of [["building", SAYS.enoughBuild], ["many", SAYS.manyChats]] as const) {
    const l = made(able(TWO)), { p, guest } = await chooses(l);
    l.answer = "limited"; l.why = why;
    await p.press("who-new"); await later(); await p.press("step-send"); await later();
    expect([l.sent.length, guest.taken, guest.state(), p.row("sent")!.label]).toEqual([1, false, "", words]);
    expect(p.said.filter((s) => s === words).length).toBe(1);
    await later(180_000);
    expect(l.sent.length).toBe(1);
    // The same comment under the same id: it never starts a second.
    l.answer = "sent"; l.why = undefined;
    expect(p.row("to-agent")!.label).toBe("Send, and let Claude build here");
    await p.press("to-agent"); await later();
    expect([l.sent.length, l.sent[1]![1].id === l.sent[0]![1].id, guest.taken]).toEqual([2, true, true]);
  }
});

it("the leave before still stands on that computer: the same again half a minute later", async () => {
  const l = made(able(TWO)), { p, guest } = await chooses(l);
  l.answer = "limited"; l.why = "seat";
  await p.press("who-new"); await later(); await p.press("step-send"); await later();
  expect([l.sent.length, guest.taken]).toEqual([1, true]);
  l.answer = "sent"; l.why = undefined;
  await later(31_000);
  expect([l.sent.length, l.sent[1]![1].id === l.sent[0]![1].id, l.builds[1]]).toEqual([2, true, l.builds[0]]);
});

it("it went off, and the computer says later that no chat was started: nobody is awaited any more", async () => {
  const l = made(able(TWO)), { p, guest } = await chooses(l);
  await p.press("who-new"); await later(); await p.press("step-send"); await later();
  expect(guest.taken).toBe(true);
  l.why = "building"; l.stands.set(l.sent[0]![1].id, "limited"); l.change(); await later();
  expect([guest.taken, guest.state(), p.row("sent")!.label, l.sent.length]).toEqual([false, "", SAYS.enoughBuild, 1]);
  expect(p.said.filter((s) => s === SAYS.enoughBuild).length).toBe(1);
});

it("there is no room to keep this version: no chat is started", async () => {
  const l = made(able(TWO)), { p, guest, it: at } = await chooses(l);
  at.full = true;
  await p.press("who-new"); await later(); await p.press("step-send"); await later(120_000);
  expect([l.sent, guest.taken, guest.state()]).toEqual([[], false, NO_ROOM("Claude")]);
});

// ---- Somebody who allowed comments before new chats could be started: BitLogin asks about that once.
const ASKS = () => able(TWO, { ask: true });

it("an older yes: the window opens straight from the press, and after the yes everything goes by itself, once", async () => {
  const l = made(ASKS()), { p, guest, aside } = await chooses(l);
  [l.yes, l.reads] = [true, 90_000];
  await p.press("who-new"); await later();
  expect(l.asks).toEqual([]);
  p.rows.find((r) => r.id === "fg-comment-step-send")!.act();
  // At once, in the press itself: a browser opens no window later.
  expect(l.asks).toEqual(["new chats"]);
  await later(60_000);
  // While they read, nothing is kept, made or sent, and the hour doesn't run.
  expect([l.sent, aside, guest.taken, p.row("sent")!.label, p.row("to-agent")]).toMatchObject([[], [], false, SAYS.asking, { label: "Send, and let Claude build here" }]);
  await p.press("to-agent"); await later(29_000);
  expect(l.asks.length).toBe(1);
  const since = Math.floor(Date.now() / 1000);
  await later(3000);
  expect([l.sent.map(([to]) => to), aside.length > 0, guest.taken]).toEqual([[NEW], true, true]);
  expect(l.builds[0]!.until - since).toBeGreaterThanOrEqual(3600);
  await later(120_000);
  expect([l.sent.length, l.asks.length]).toEqual([1, 1]);
});

it("an older yes, and no: nothing goes, one quiet line, and an ordinary chat can still have it without a window", async () => {
  const l = made(ASKS()), { p, guest, aside } = await chooses(l);
  await p.press("who-new"); await later();
  const before = p.said.length;
  await p.press("step-send"); await later();
  expect([l.asks, l.sent, aside, guest.taken, p.row("sent")!.label]).toEqual([["new chats"], [], [], false, NO_NEW]);
  expect(p.said.slice(before).filter((s) => !s.startsWith("Comment saved."))).toEqual([]);
  await p.press("other"); await later(); await p.press("who-1"); await later(); await p.press("to-agent"); await later();
  expect([l.sent.map(([to]) => to), l.builds, l.asks.length]).toEqual([[handle("Forge")], [undefined], 1]);
});

it("no window in the headset: the comment waits, 'Leave VR to allow it' stands there, and back in VR one press sends", async () => {
  const l = made(ASKS()), { p, guest } = await chooses(l);
  l.window = false;
  await p.press("who-new"); await later(); await p.press("step-send"); await later();
  expect([l.asks, l.sent, guest.taken, p.row("sent")!.label]).toEqual([[], [], false, SAYS.onPhone("the Forge")]);
  expect(p.row("other")!.label).toBe("Leave VR to allow it");
  l.yes = true;
  await p.press("other"); await later();
  expect([l.asks, l.sent]).toEqual([["new chats"], []]);
  await p.press("to-agent"); await later();
  expect(l.sent.map(([to]) => to)).toEqual([NEW]);
});

it("no window, but allowed on the phone meanwhile: the press simply counts", async () => {
  const l = made(ASKS()), { p } = await chooses(l);
  l.window = false;
  await p.press("who-new"); await later();
  l.got = able(TWO);
  await p.press("step-send"); await later();
  expect([l.asks, l.sent.map(([to]) => to)]).toEqual([[], [NEW]]);
});

it("another one instead, and no to the window: the first leave stays; with a yes it ends first", async () => {
  const { l, p, guest, arrives } = await went(made(ASKS()));
  await p.press("let-in"); await arrives();
  expect(l.asks).toEqual([]);
  await later(62_000);
  await p.press("let-new"); await later();
  expect([l.asks, l.sent.length, guest.taken, p.row("sent")!.label]).toEqual([["new chats"], 2, true, NO_NEW]);
  l.yes = true;
  await p.press("let-new"); await later();
  expect([l.sent.length, l.sent[2]![0], l.builds[2]!.page === l.builds[1]!.page, guest.taken]).toEqual([3, NEW, false, true]);
  // The first chat gets its comment after all, without leave: that says nothing of the new one.
  l.stands.set(l.sent[1]![1].id, "given"); l.leave = false; l.stands.delete(l.sent[2]![1].id); l.change(); await later();
  expect(guest.taken).toBe(true);
});

it("they leave the world while the window is open: a yes after that sends nothing", async () => {
  const l = made(ASKS()), { p, guest } = await chooses(l);
  [l.yes, l.reads] = [true, 5000];
  await p.press("who-new"); await later(); await p.press("step-send"); await later();
  guest.leaving();
  await later(60_000);
  expect([l.asks.length, l.sent, guest.taken]).toEqual([1, [], false]);
});

it("the yes to new chats was taken back: nothing goes, and the next press asks", async () => {
  const l = made(able(TWO)), { p, guest } = await chooses(l);
  await p.press("who-new"); await later();
  l.answer = { refused: "not-allowed" };
  l.got = ASKS();
  await p.press("step-send"); await later();
  expect([l.asks, guest.taken, p.row("sent")!.label]).toEqual([[], false, NO_NEW]);
  l.answer = "sent"; l.yes = true;
  expect(p.row("to-agent")!.label).toBe("Send, and let Claude build here");
  await p.press("to-agent"); await later();
  expect([l.asks, l.sent.at(-1)![0], guest.taken]).toEqual([["new chats"], NEW, true]);
});

it("pressed twice while the window is up: asked once, let in once", async () => {
  const l = made(able(TWO, { ask: true, builds: { Forge: "no" } })), { p, guest } = await went(l);
  expect(p.row("let-in")!.label).toBe("Let Claude build here");
  [l.yes, l.reads] = [true, 60_000];
  void p.press("let-in"); void p.press("let-in"); await later(5000);
  await p.press("let-in"); await later(5000);
  expect([l.asks, l.sent.length, guest.taken]).toEqual([["new chats"], 1, false]);
  await later(120_000);
  expect([l.asks, l.sent.slice(1).map(([to]) => to), l.builds.filter(Boolean).length, guest.taken]).toEqual([["new chats"], [NEW], 1, true]);
});
