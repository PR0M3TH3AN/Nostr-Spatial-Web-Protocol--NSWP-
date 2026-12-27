/** Who can build in a world, and what is said of a comment: the rows, the hours and the reasons (comment-choice.ts). */
import { describe, expect, it } from "vitest";
import type { CommentComputer, CommentedWorld, CommentSession, CommentSessions, CommentStanding, SessionKind, SpatialComment } from "@nswp/core";
import { COMMENT_CHOICE_SAYS as W, commentBuilders, commentGoesOn, commentSpent, commentStandingSaid, commentWent, createCommentChoice, spentHour } from "../src/comment-choice.js";
import type { CommentSessionNo, CommentSessionsLine } from "../src/signer.js";

const handle = (n: number) => n.toString(16).padStart(32, "0");
const NOW = 1_800_000_000;
const harbor: CommentedWorld = { site: "https://forge.example", name: "Harbor" };
const tarn: CommentedWorld = { site: "https://forge.example", name: "Tarn" };
const here = (w: CommentedWorld) => w.name === "Harbor";
const chat = (n: number, kind: SessionKind, lastUsed: number, over: Partial<CommentSession> = {}): CommentSession => ({ id: handle(n), name: `S${n}`, kind, state: "idle", lastUsed, ...over });
const start = (n: number, kind: SessionKind, after?: SessionKind[]) => ({ id: handle(n), kind, ...(after ? { after } : {}) });
const computer = (name: string, over: Partial<CommentComputer> = {}): CommentComputer => ({ name, heard: NOW - 3, sessions: [], ...over });
const list = (...computers: CommentComputer[]): CommentSessions => ({ asOf: NOW, computers });
const ids = (rows: readonly { id: string }[]) => rows.map((r) => parseInt(r.id, 16));

describe("the rows of who can build", () => {
  const laptop = (over: Partial<CommentComputer> = {}) => computer("laptop", { starts: [start(90, "claude"), start(91, "codex")], ...over });
  const desktop = (over: Partial<CommentComputer> = {}) => computer("desktop", { starts: [start(80, "claude"), start(81, "codex")], ...over });

  it("is one for each agent, on the computer where it was used last, and the rest under the others", () => {
    const got = commentBuilders(list(laptop({ sessions: [chat(1, "claude", 5), chat(2, "codex", 9)] }), desktop({ sessions: [chat(3, "claude", 7), chat(4, "codex", 6)] })), here);
    expect(ids(got.top)).toEqual([91, 80]);
    expect(ids(got.others)).toEqual([90, 81]);
    expect(got.not).toEqual([]);
  });

  it("begins with the one who built here last, whose own chat is its row; else with who built anywhere last", () => {
    const built = commentBuilders(list(laptop({ sessions: [chat(1, "claude", 50), chat(2, "codex", 9, { buildsIn: harbor })] }), desktop()), here);
    expect(ids(built.top)).toEqual([2, 90]);
    expect(ids(built.others)).toEqual([80, 91, 81]);
    const elsewhere = commentBuilders(list(laptop({ sessions: [chat(1, "claude", 50), chat(2, "codex", 9, { buildsIn: tarn })] })), here);
    expect(ids(elsewhere.top)).toEqual([91, 90]);
    // A chat that can't build is no row, whatever world it was started for.
    expect(ids(commentBuilders(list(laptop({ sessions: [chat(2, "codex", 9, { buildsIn: harbor, builds: "no" })] })), here).top)).toEqual([91, 90]);
  });

  it("leaves out a computer that is off, and stands Claude first where neither was ever used", () => {
    expect(ids(commentBuilders(list(laptop({ heard: NOW - 500, sessions: [chat(1, "claude", 50)] }), desktop()), here).top)).toEqual([80, 81]);
    expect(commentBuilders(list(laptop({ heard: 0 })), here)).toEqual({ top: [], others: [], not: [] });
  });

  it("says of an agent with no row why it has none, and nothing where it can be started on another computer", () => {
    const only = [start(90, "claude")];
    const said = (why: "checking" | "not-proven" | "too-old" | "cannot-check" | "unknown") => commentBuilders(list(computer("laptop", { starts: only, startsNot: { codex: why } })), here).not;
    expect(said("checking")).toEqual([{ kind: "codex", computer: "laptop", why: "checking", said: "Codex was updated. We're checking first that it can touch only your world." }]);
    expect(said("not-proven")).toEqual([{ kind: "codex", computer: "laptop", why: "not-proven", said: "Codex on laptop can't build since its update. We couldn't make sure that it touches only your world. It can still answer.", again: true }]);
    expect(said("too-old")[0]!.said).toBe("Codex on laptop is too old to build here. Update it there.");
    for (const why of ["cannot-check", "unknown"] as const) expect(said(why)[0]!.said).toBe("Codex on laptop can't build yet. It can still answer.");
    const both = commentBuilders(list(computer("laptop", { starts: only, startsNot: { codex: "too-old" } }), desktop()), here);
    expect([ids(both.top), both.not]).toEqual([[90, 81], []]);
  });

  it("goes on from a chat only on its own computer, while that is on, and only where the list says so", () => {
    const at = list(laptop({ starts: [start(90, "claude", ["claude"]), start(91, "codex")], sessions: [chat(1, "claude", 5), chat(2, "codex", 9)] }), desktop({ starts: [start(80, "claude", ["claude", "codex"])] }));
    expect(ids(commentGoesOn(at, handle(1)))).toEqual([90]);
    // Nobody said that Claude may go on from what Codex was told.
    expect(commentGoesOn(at, handle(2))).toEqual([]);
    expect(commentGoesOn(at, handle(7))).toEqual([]);
    at.computers[0]!.heard = NOW - 500;
    expect(commentGoesOn(at, handle(1))).toEqual([]);
  });
});

describe("an allowance that is used up", () => {
  const noon = new Date(2027, 0, 13, 12, 0).getTime() / 1000;
  const time = (s: number) => new Date(s * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(/\s/g, " ");

  it("has its hour in the person's own time, with the day where that isn't today", () => {
    const later = noon + 6.5 * 3600;
    expect(spentHour(later, noon)).toEqual({ until: time(later), at: `at ${time(later)}` });
    expect(spentHour(noon + 86_400, noon).until).toBe(`tomorrow at ${time(noon)}`);
    expect(spentHour(noon + 3 * 86_400, noon)).toEqual({ until: `Saturday at ${time(noon)}`, at: `on Saturday at ${time(noon)}` });
    // Passed, not known, or further off than any allowance: no hour.
    for (const until of [noon, noon - 1, 0, undefined, noon + 9 * 86_400, noon * 1000]) expect(spentHour(until, noon)).toEqual({ until: "", at: "" });
  });

  it("makes a row wait only where the hour is known and still to come", () => {
    const later = noon + 3600;
    expect(commentSpent({ kind: "codex", spent: later }, noon)).toEqual({ said: `Codex can build again at ${time(later)}`, wait: true });
    expect(commentSpent({ kind: "codex", spent: 0 }, noon)).toEqual({ said: "Codex has used up its allowance.", wait: false });
    for (const spent of [undefined, noon - 1]) expect(commentSpent({ kind: "codex", spent }, noon)).toEqual({ said: "", wait: false });
    // The row carries it, that of the chat which built here too.
    const got = commentBuilders(list(computer("laptop", { starts: [start(90, "claude"), start(91, "codex")], spent: { codex: 0, claude: later }, sessions: [chat(2, "codex", 9, { buildsIn: harbor })] })), here);
    expect(got.top.map((t) => t.spent)).toEqual([0, later]);
  });
});

describe("what is said of a comment", () => {
  const codex = { name: "Boathouse", kind: "codex" as const, computer: "laptop" };
  const claude = { name: "Boathouse", kind: "claude" as const, computer: "laptop" };

  it("names the reason, the agent and the computer", () => {
    expect(commentStandingSaid("waiting", codex, false, "chatgpt")).toBe("Codex gets this when you open the chat in ChatGPT on laptop.");
    expect(commentStandingSaid("waiting", { ...codex, computer: "A computer" }, false, "chatgpt")).toBe("Codex gets this when you open the chat in ChatGPT on a computer.");
    expect(commentStandingSaid("waiting", codex, false, "turn")).toBe(W.waiting("Boathouse"));
    expect(commentStandingSaid("gone", codex, false, "taken-back")).toBe("Taken back. It wasn't sent.");
    expect(commentStandingSaid("gone", { ...claude, starts: true }, false, "after")).toBe("It can't go on from that chat, so no new one was started.");
    expect(commentStandingSaid("limited", { ...codex, starts: true }, false, "too-old")).toBe("Codex on laptop is too old to build here. Update it there.");
    expect(commentStandingSaid("gone", codex, false, "not-proven")).toMatch(/^Codex on laptop can't build since its update\./);
  });

  it("says that it is in the chat only where that is known, and the hour only while it is ahead", () => {
    const until = Math.floor(Date.now() / 1000) + 600;
    const hour = spentHour(until).until;
    expect(commentStandingSaid("unsure", claude, false, { why: "allowance", until, kept: true })).toBe(`Claude can't answer until ${hour}. Your comment is in the chat.`);
    expect(commentStandingSaid("unsure", claude, false, { why: "allowance", until })).toBe(`Claude can't answer until ${hour}. Look at the chat before you send it again.`);
    for (const past of [{}, { until: until - 6000 }]) expect(commentStandingSaid("unsure", claude, false, { why: "allowance", kept: true, ...past })).toBe("Claude has used up its allowance. Your comment is in the chat.");
  });

  it("falls back to the step's own words: for one written down earlier, and never to a reason nobody gave", () => {
    const old = { name: "Boathouse" };
    for (const [step, why] of [["waiting", "chatgpt"], ["unsure", "allowance"], ["gone", "too-old"]] as const) expect(commentStandingSaid(step, old, false, why)).toBe(commentStandingSaid(step, old));
    // "Too many" is said only where that is the reason.
    expect(commentStandingSaid("limited", old, false, "many")).toBe(W.limited);
    for (const why of [undefined, "list"] as const) {
      expect(commentStandingSaid("limited", old, false, why)).toBe("Your computer can't take it just now. Try again in a minute.");
      expect(commentStandingSaid("limited", { ...old, starts: true }, false, why)).toBe("No chat was started just now. Try again in a minute.");
    }
  });
});

describe("the choice", () => {
  const comment = { id: "a1".repeat(12) } as SpatialComment;
  const at = () => list(computer("laptop", { starts: [start(90, "claude", ["claude"]), start(91, "codex")], sessions: [chat(1, "claude", 9), chat(2, "codex", 5)] }));
  const made = (reply: Partial<CommentStanding> | CommentSessionNo = {}) => {
    const sent: unknown[][] = [];
    const looks: unknown[][] = [];
    const line: CommentSessionsLine = {
      sessions: async (...o) => (looks.push(o), at()),
      allow: async () => true,
      send: async (...args) => (sent.push(args), "refused" in reply ? reply : { id: comment.id, step: "sent", ...reply }),
      standing: async () => [],
      onChange: () => () => {},
    };
    return { sent, looks, c: createCommentChoice({ line: () => line, who: () => "a" }) };
  };

  it("goes on from a chat only where the list says that this one can, and sends nothing else", async () => {
    const { c, sent } = made();
    expect(c.goesOn(handle(1))).toEqual([]);
    await c.look();
    expect(ids(c.goesOn(handle(1)))).toEqual([90]);
    c.choose(handle(91));
    expect(await c.send(comment, undefined, { after: handle(1) })).toEqual({ went: false, step: null, said: W.cantGoOn, refused: "after" });
    expect(sent).toEqual([]);
    c.choose(handle(90));
    expect(await c.send(comment, undefined, { after: handle(1) })).toMatchObject({ went: true, step: "sent" });
    expect(sent).toEqual([[handle(90), comment, undefined, { after: handle(1) }]]);
    c.dispose();
  });

  it("keeps the chat they chose where it was taken back or can't be gone on from, and lets go of one that is gone", async () => {
    for (const [reply, stays] of [[{ step: "gone", why: "taken-back" }, true], [{ step: "gone", why: "after" }, true], [{ refused: "after" }, true], [{ step: "gone" }, false], [{ step: "gone", why: "too-old" }, false]] as const) {
      const { c } = made(reply);
      await c.look();
      const got = await c.send(comment);
      expect([got.went, !!c.chosen]).toEqual([false, stays]);
      c.dispose();
    }
  });

  it("hands on why a comment stands there, and asks for another look at an agent only when told to", async () => {
    const { c, looks } = made({ step: "unsure", why: "allowance", until: 1, kept: true });
    await c.look();
    expect(await c.send(comment)).toEqual({ went: true, step: "unsure", said: "Claude has used up its allowance. Your comment is in the chat.", why: "allowance", until: 1, kept: true });
    await c.look(true, { check: "codex" });
    expect(looks).toEqual([[], [{ check: "codex" }]]);
    expect(commentWent(c.starts[1]!)).toEqual({ name: W.newChat, kind: "codex", computer: "laptop", starts: true });
    expect(ids(c.builders(here).top)).toEqual([90, 91]);
    c.dispose();
  });
});
