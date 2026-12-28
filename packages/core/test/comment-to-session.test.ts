/** A comment straight to a session (comment-to-session.ts): the words between a world and the signer, read strictly, and a comment that fits. */
import { expect, it } from "vitest";
import { COMMENT_BUILD, COMMENT_TO_SESSION, COMMENT_WHYS, commentForSession, readCommentBuild, readCommentSessions, readCommentStanding, readSignerReply, readSignerRequest, signerMessage, writeSpatialComment, type SignerReply, type SpatialComment } from "../src/index.js";

const handle = (n: number) => n.toString(16).padStart(32, "0");
const id = "a1".repeat(12);
const comment = (over: Partial<SpatialComment> = {}): SpatialComment => ({
  type: "spatial-comment", version: 1, id, created: 1_800_000_000, site: "https://world.example", world: { name: "Bellwater" }, frame: "world-mm-y-up", anchorMm: [0, 0, -2000],
  view: { positionMm: [0, 1600, 0], xyzw: [0, 0, 0, 1], projection: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, -1, 0, 0, -0.2, 0], scale: 1, xr: true },
  marks: [{ mode: "surface", pointsMm: [[0, 0, -2000]] }], color: "#ffbb32", weight: 1, text: "Taller, please.", ...over,
});
const session = (n: number, lastUsed: number, over = {}) => ({ id: handle(n), name: `S${n}`, kind: "claude", state: "idle", lastUsed, ...over });

it("reads the list as names and handles, the last used first, and drops what it doesn't know", () => {
  const got = readCommentSessions({ asOf: 9, computers: [{ name: "Desk\u202etop\n", heard: 5, key: "secret", sessions: [session(1, 3), session(2, 8, { folder: "/home" }), session(2, 9), session(3, 1, { state: "asks" }), { ...session(4, 1), id: "../x" }, session(5, 0, { name: "" })] }, 7] })!;
  expect(got.computers).toHaveLength(1);
  expect(got.computers[0]).toEqual({ name: "Desk top", heard: 5, sessions: [
    { id: handle(2), name: "S2", kind: "claude", state: "idle", lastUsed: 8 }, { id: handle(1), name: "S1", kind: "claude", state: "idle", lastUsed: 3 }, { id: handle(5), name: "Untitled thread", kind: "claude", state: "idle", lastUsed: 0 },
  ] });
  expect(readCommentSessions({ computers: "none" })).toBeNull();
});

it("says of a session whether it can build only where the list does, in its two words", () => {
  const got = readCommentSessions({ computers: [{ name: "Desk", sessions: [session(1, 4, { builds: "yes" }), session(2, 3, { builds: "no" }), session(3, 2), session(4, 1, { builds: true })] }] })!;
  expect(got.computers[0]!.sessions.map((s) => s.builds)).toEqual(["yes", "no", undefined, undefined]);
  expect(got.computers[0]!.sessions[3]).not.toHaveProperty("builds");
});

it("says for which world a session was started, read as a comment's own world is, or not at all", () => {
  const world = { site: "https://forge.example", name: "Harbor", id: "harbor-1", address: "37300:ab:harbor" };
  const got = readCommentSessions({ computers: [{ name: "Desk", sessions: [
    session(1, 5, { builds: "yes", buildsIn: { ...world, folder: "/home/someone" } }), session(2, 4, { buildsIn: { site: world.site, name: "Harbor" } }),
    session(3, 3, { buildsIn: { ...world, site: "https://forge.example/path" } }), session(4, 2, { buildsIn: { site: world.site } }), session(5, 1, { buildsIn: "Harbor" }),
  ] }] })!;
  expect(got.computers[0]!.sessions.map((s) => s.buildsIn)).toEqual([world, { site: world.site, name: "Harbor" }, undefined, undefined, undefined]);
  expect(got.computers[0]!.sessions[4]).not.toHaveProperty("buildsIn");
});

it("reads the new sessions a computer can start, each handle once, and only of a kind it knows", () => {
  const start = (n: number, over = {}) => ({ id: handle(n), kind: "claude", ...over });
  const got = readCommentSessions({ computers: [
    { name: "Desk", sessions: [session(1, 4)], starts: [start(9, { path: "/home" }), start(1), start(9), start(8, { kind: "other" }), start(7, { id: "new" })] },
    { name: "Lap", sessions: [], starts: "yes" }, { name: "Old", sessions: [] },
  ] })!;
  expect(got.computers[0]!.starts).toEqual([{ id: handle(9), kind: "claude" }]);
  for (const c of got.computers.slice(1)) expect(c).not.toHaveProperty("starts");
  // That they are still to be asked is said by `true` alone.
  const asks = (ask: unknown) => readCommentSessions({ computers: [{ name: "Desk", sessions: [], starts: [start(9, { ask })] }] })!.computers[0]!.starts;
  expect(asks(true)).toEqual([{ id: handle(9), kind: "claude", ask: true }]);
  for (const ask of [false, "true", 1, null, {}]) expect(asks(ask)).toEqual([{ id: handle(9), kind: "claude" }]);
  // The comment's answer names the one it started, by a handle and nothing else.
  expect(readCommentStanding({ id, step: "given", session: handle(5) })).toEqual({ id, step: "given", session: handle(5) });
  expect(readCommentStanding({ id, step: "given", session: "new" })).toEqual({ id, step: "given" });
  // Why none was started: two words, and only where that is the step.
  expect(readCommentStanding({ id, step: "limited", why: "building" })).toEqual({ id, step: "limited", why: "building" });
  expect(readCommentStanding({ id, step: "limited", why: "seat" })).toEqual({ id, step: "limited", why: "seat" });
  expect(readCommentStanding({ id, step: "limited", why: "full" })).toEqual({ id, step: "limited" });
  expect(readCommentStanding({ id, step: "given", why: "many" })).toEqual({ id, step: "given" });
});

it("reads both agents, which chats a new one can go on from, and why one can't be started", () => {
  const read = (over: object) => readCommentSessions({ computers: [{ name: "Desk", sessions: [], ...over }] })!.computers[0]!;
  const start = (n: number, kind: string, over = {}) => ({ id: handle(n), kind, ...over });
  expect(read({ starts: [start(9, "claude", { after: ["claude", "other", "claude"] }), start(8, "codex", { after: true }), start(7, "codex", { after: [] })] }).starts).toEqual([
    { id: handle(9), kind: "claude", after: ["claude"] }, { id: handle(8), kind: "codex" }, { id: handle(7), kind: "codex" },
  ]);
  // A reason it doesn't know is still a no; one that stands in the list needs none.
  expect(read({ startsNot: { codex: "checking", other: "too-old" } }).startsNot).toEqual({ codex: "checking" });
  expect(read({ startsNot: { codex: "on-holiday" } }).startsNot).toEqual({ codex: "unknown" });
  expect(read({ starts: [start(8, "codex")], startsNot: { codex: "checking" } })).not.toHaveProperty("startsNot");
  // 0 is an hour nobody knows, and not the same as nothing.
  expect(read({ spent: { claude: 1_800_000_000.5, codex: 0 } }).spent).toEqual({ claude: 1_800_000_000, codex: 0 });
  for (const spent of [{ claude: -1, codex: "0" }, { claude: null }, 0, [0], "soon"]) expect(read({ spent })).not.toHaveProperty("spent");
  for (const startsNot of [{ codex: true }, "codex", null]) expect(read({ startsNot })).not.toHaveProperty("startsNot");
});

it("reads why a comment stands where it does only from that step's own reasons", () => {
  const reads = (over: object) => { const { id: _id, ...rest } = readCommentStanding({ id, ...over })!; return rest; };
  for (const [step, whys] of Object.entries(COMMENT_WHYS)) for (const why of whys) expect(reads({ step, why })).toEqual({ step, why });
  expect(reads({ step: "waiting", why: "allowance", until: 5 })).toEqual({ step: "waiting" });
  expect(reads({ step: "gone", why: "bored" })).toEqual({ step: "gone" });
  // A step it doesn't know is unsure, and not for a reason of another's.
  expect(reads({ step: "paused", why: "allowance", until: 5 })).toEqual({ step: "unsure" });
  expect(reads({ step: "constructor", why: "allowance" })).toEqual({ step: "unsure" });
  expect(reads({ step: "unsure", why: "allowance", until: 1_800_000_000, kept: true })).toEqual({ step: "unsure", why: "allowance", until: 1_800_000_000, kept: true });
  expect(reads({ step: "unsure", why: "allowance", until: 0, kept: "yes" })).toEqual({ step: "unsure", why: "allowance" });
  expect(reads({ step: "unsure", until: 1_800_000_000, kept: true })).toEqual({ step: "unsure" });
});

it("never reads a step it doesn't know as sent, nor as not sent", () => {
  expect(readCommentStanding({ id, step: "given", again: true, text: "x" })).toEqual({ id, step: "given", again: true });
  expect(readCommentStanding({ id, step: "delivered" })).toEqual({ id, step: "unsure" });
  expect(readCommentStanding({ id: "x", step: "given" })).toBeNull();
});

it("goes there and back through the signer's own readers", () => {
  const c = comment();
  for (const ask of [{ t: "agents", id: "g1" }, { t: "agents", id: "g1", check: "codex" }, { t: "agentsSend", id: "g3", to: handle(1), comment: c, after: handle(2) }, { t: "agentsAllow", id: "g2" }, { t: "agentsAllow", id: "g2", start: true }, { t: "agentsSend", id: "g3", to: handle(1), comment: c, points: 900 }, { t: "agentsComments", id: "g4", ids: [id] }] as const) expect(readSignerRequest(signerMessage(ask as never))).toEqual(ask);
  for (const start of [false, "yes", 1]) expect(readSignerRequest(signerMessage({ t: "agentsAllow", id: "g2", start } as never))).toEqual({ t: "agentsAllow", id: "g2" });
  expect(readSignerRequest(signerMessage({ t: "agentsSend", id: "g3", to: "me", comment: c }))).toBeNull();
  // One that can't be read is never dropped alone: the comment would go without what was promised.
  for (const after of ["me", "", null, 7]) expect(readSignerRequest(signerMessage({ t: "agentsSend", id: "g3", to: handle(1), comment: c, after } as never))).toBeNull();
  expect(readSignerRequest(signerMessage({ t: "agents", id: "g1", check: "other" } as never))).toEqual({ t: "agents", id: "g1" });
  expect(readSignerRequest(signerMessage({ t: "agentsComments", id: "g4", ids: Array(21).fill(id) }))).toBeNull();
  const replies: SignerReply[] = [
    { t: "agents-changed" }, { t: "agents-allowed", id: "g2" }, { t: "agents-sent", id: "g3", comment: { id, step: "sent" } }, { t: "agents-comments", id: "g4", comments: [{ id, step: "waiting" }] },
    { t: "agents", id: "g1", asOf: 4, computers: [] }, { t: "refused", id: "g1", why: "not-allowed" }, { t: "refused", id: "g1", why: "no-session" }, { t: "refused", id: "g1", why: "slow" }, { t: "refused", id: "g1", why: "after" },
  ];
  for (const r of replies) expect(readSignerReply(signerMessage(r))).toEqual(r);
  const pubkey = "b".repeat(64);
  expect(readSignerReply(signerMessage({ t: "state", unlocked: true, pubkey, agents: true }))).toMatchObject({ agents: true });
  expect(readSignerReply(signerMessage({ t: "state", unlocked: false, agents: true }))).not.toHaveProperty("agents");
});

it("reads leave to build whole and never mended, and passes it to the signer as it came", () => {
  const now = 1_800_000_000;
  const leave = (over: Record<string, unknown> = {}) => ({ v: 1, page: "a".repeat(64), relays: ["wss://relay.example.org"], seat: "b".repeat(32), place: { x: 1.5, z: -2 }, world: "Our house", until: now + 3600, ...over });
  for (const good of [leave(), leave({ of: id }), leave({ until: now + COMMENT_BUILD.aheadS }), leave({ world: "\u6c34".repeat(80) })]) expect(readCommentBuild(good, now)).toEqual(good);
  const bad: unknown[] = [
    null, "yes", [], {}, leave({ v: 2 }), leave({ until: now }), leave({ until: now + COMMENT_BUILD.aheadS + 1 }), leave({ until: String(now + 60) }), leave({ page: "a" }), leave({ seat: "B".repeat(32) }),
    leave({ relays: [] }), leave({ relays: Array(4).fill("wss://relay.example.org") }), leave({ relays: ["ws://relay.example.org"] }), leave({ relays: ["wss://desk.local"] }), leave({ place: { x: 1 } }), leave({ place: { x: 1, y: 0, z: 1 } }),
    leave({ place: { x: Infinity, z: 1 } }), leave({ world: "w".repeat(81) }), leave({ world: "a\nb" }), leave({ of: "x" }), leave({ note: "do this too" }), leave({ world: "\"".repeat(80), relays: Array(3).fill(`wss://relay.example.org/${"\"".repeat(170)}`) }),
  ];
  for (const b of bad) expect(readCommentBuild(b, now), JSON.stringify(b)).toBeNull();
  // The signer reads it whole and says no to a wrong one: it is never dropped on the way.
  for (const build of [leave(), { v: 2 }]) expect(readSignerRequest(signerMessage({ t: "agentsSend", id: "g3", to: handle(1), comment: comment(), build }))).toMatchObject({ build });
  expect(readSignerReply(signerMessage({ t: "refused", id: "g3", why: "build" }))).toEqual({ t: "refused", id: "g3", why: "build" });
});

it("says whether the leave went along only where the signer did, and never that it did where nothing went", () => {
  expect(readCommentStanding({ id, step: "sent", build: true })).toEqual({ id, step: "sent", build: true });
  expect(readCommentStanding({ id, step: "given", build: false })).toEqual({ id, step: "given", build: false });
  expect(readCommentStanding({ id, step: "gone", build: true })).toEqual({ id, step: "gone", build: false });
  expect(readCommentStanding({ id, step: "given", build: "yes" })).toEqual({ id, step: "given" });
});

it("fits any comment in the most bytes one may have, words with many bytes too, and says how many points it had", async () => {
  expect(await commentForSession(comment())).toEqual({ comment: comment() });
  const marks = Array.from({ length: 12 }, (_, i) => ({ mode: "tip" as const, pointsMm: Array.from({ length: 384 }, (_, j) => [j * 137_001, Math.round(9e6 * Math.sin(j + i)), -2_000_000 - j] as [number, number, number]) }));
  for (const text of ["Lower.", "\u6c34".repeat(500)]) {
    const got = (await commentForSession(comment({ marks, anchorMm: marks[0]!.pointsMm[0]!, text })))!;
    const size = new TextEncoder().encode(writeSpatialComment(got.comment)).length;
    expect(size).toBeLessThanOrEqual(COMMENT_TO_SESSION.bytes);
    expect(size).toBeGreaterThan(COMMENT_TO_SESSION.bytes * 0.8);
    expect([got.points, got.comment.text, got.comment.id]).toEqual([12 * 384, text, id]);
  }
  expect(await commentForSession({ type: "x" })).toBeNull();
});
