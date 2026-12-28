/** A comment straight to a session (`WorldSigner.commentLine`): the world's side of the talk with the signer, which is a stand-in here. */
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getPublicKey, signerMessage, type CommentBuild, type SpatialComment } from "@nswp/core";

const SIGN_IN = "https://signin.example";
const me = getPublicKey(sha256(utf8ToBytes("nswp comment line test key")));
const session = "0".repeat(31) + "1";
const id = "a1".repeat(12);
const comment: SpatialComment = {
  type: "spatial-comment", version: 1, id, created: 1_800_000_000, site: "https://world.example", world: { name: "Bellwater" }, frame: "world-mm-y-up", anchorMm: [0, 0, -2000],
  view: { positionMm: [0, 1600, 0], xyzw: [0, 0, 0, 1], projection: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, -1, 0, 0, -0.2, 0], scale: 1, xr: true },
  marks: [{ mode: "surface", pointsMm: [[0, 0, -2000]] }], color: "#ffbb32", weight: 1, text: "Taller, please.",
};
let hear: (e: { source: unknown; origin: string; data: unknown }) => void = () => {};
let frameWindow: { postMessage: ReturnType<typeof vi.fn> };
let opened: ReturnType<typeof vi.fn>;
let signer: import("../src/signer.js").WorldSigner;
const last = () => frameWindow.postMessage.mock.calls.at(-1)?.[0] as { t: string; id: string } & Record<string, unknown>;
const say = (reply: Parameters<typeof signerMessage>[0]) => hear({ source: frameWindow, origin: SIGN_IN, data: signerMessage(reply) });
const settled = () => vi.advanceTimersByTimeAsync(0);

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers();
  frameWindow = { postMessage: vi.fn() };
  opened = vi.fn(() => ({}));
  const frame = { contentWindow: frameWindow, style: {}, setAttribute: () => {}, addEventListener: () => {}, remove: () => {} };
  const self = { open: opened } as unknown as Window & { parent: unknown };
  self.parent = self;
  vi.stubGlobal("window", self);
  vi.stubGlobal("document", { createElement: () => frame, body: { append: () => {} } });
  vi.stubGlobal("location", { origin: "https://world.example", search: "", pathname: "/" });
  vi.stubGlobal("addEventListener", (type: string, fn: typeof hear) => void (type === "message" && (hear = fn)));
  const { createWorldSigner } = await import("../src/signer.js");
  signer = createWorldSigner({ at: { signer: `${SIGN_IN}/signer/`, window: `${SIGN_IN}/connect/` } } as Parameters<typeof createWorldSigner>[0]);
  await settled();
  say({ t: "ready" });
  say({ t: "state", unlocked: true, pubkey: me, agents: true });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("is there only where the signer says so, for an account and not a guest", () => {
  expect(signer.commentLine).not.toBeNull();
  say({ t: "state", unlocked: true, pubkey: me, agents: true, guest: true });
  expect(signer.commentLine).toBeNull();
  say({ t: "state", unlocked: true, pubkey: me });
  expect(signer.commentLine).toBeNull();
});

it("asks for the list, and gives a no its reason", async () => {
  const got = signer.commentLine!.sessions();
  say({ t: "agents", id: last().id, asOf: 9, computers: [{ name: "Desktop", heard: 8, sessions: [{ id: session, name: "Forge", kind: "claude", state: "idle", lastUsed: 7 }] }] });
  expect(await got).toMatchObject({ asOf: 9, computers: [{ name: "Desktop", sessions: [{ name: "Forge" }] }] });
  for (const why of ["not-allowed", "unread", "slow"] as const) {
    const no = signer.commentLine!.sessions();
    say({ t: "refused", id: last().id, why });
    expect(await no).toEqual({ refused: why });
  }
  const none = signer.commentLine!.sessions();
  await vi.advanceTimersByTimeAsync(15_001);
  expect(await none).toEqual({ refused: "unanswered" });
});

it("their yes is asked on the sign-in address's own page, opened once", async () => {
  const may = signer.commentLine!.allow();
  await settled();
  expect(last()).toMatchObject({ t: "agentsAllow" });
  expect(last()).not.toHaveProperty("start");
  const { id: ask } = last();
  say({ t: "asking", id: ask });
  say({ t: "asking", id: ask });
  expect(opened).toHaveBeenCalledTimes(1);
  say({ t: "agents-allowed", id: ask });
  expect(await may).toBe(true);
  const no = signer.commentLine!.allow();
  await settled();
  say({ t: "refused", id: last().id, why: "declined" });
  expect(await no).toBe(false);
});

it("that a new session may be started too is asked for in the same way, at the same press", async () => {
  const may = signer.commentLine!.allow({ start: true });
  // Within the press itself: a window opened later is held back.
  expect(last()).toMatchObject({ t: "agentsAllow", start: true });
  say({ t: "asking", id: last().id });
  expect(opened).toHaveBeenCalledTimes(1);
  say({ t: "agents-allowed", id: last().id });
  expect(await may).toBe(true);
});

it("a yes given before and read only after the question shuts the page just opened, and no other", async () => {
  const close = vi.fn();
  opened.mockReturnValue({ closed: false, close });
  const once = async (after: number) => {
    const may = signer.commentLine!.allow();
    await settled();
    const { id: ask } = last();
    say({ t: "asking", id: ask });
    await vi.advanceTimersByTimeAsync(after);
    say({ t: "agents-allowed", id: ask });
    expect(await may).toBe(true);
  };
  await once(1500);
  expect([opened.mock.calls.length, close.mock.calls.length]).toEqual([1, 1]);
  // They read it and said yes there: the page is the sign-in address's to close.
  await once(20_000);
  expect([opened.mock.calls.length, close.mock.calls.length]).toEqual([2, 1]);
});

it("hands over the whole comment, takes only that comment's step, and tells of changes", async () => {
  const sent = signer.commentLine!.send(session, comment);
  await settled();
  expect(last()).toMatchObject({ t: "agentsSend", to: session, comment });
  expect(last()).not.toHaveProperty("points");
  say({ t: "agents-sent", id: last().id, comment: { id, step: "waiting" } });
  expect(await sent).toEqual({ id, step: "waiting" });
  const other = signer.commentLine!.send(session, comment);
  await settled();
  say({ t: "agents-sent", id: last().id, comment: { id: "b2".repeat(12), step: "given" } });
  expect(await other).toEqual({ refused: "unanswered" });
  expect(await signer.commentLine!.send("me", comment)).toEqual({ refused: "unreadable" });
  const told = vi.fn();
  const stop = signer.commentLine!.onChange(told);
  say({ t: "agents-changed" });
  stop();
  say({ t: "agents-changed" });
  expect(told).toHaveBeenCalledTimes(1);
  const stands = signer.commentLine!.standing([id, "x"]);
  await settled();
  expect(last()).toMatchObject({ t: "agentsComments", ids: [id] });
  say({ t: "agents-comments", id: last().id, comments: [{ id, step: "given" }] });
  expect(await stands).toEqual([{ id, step: "given" }]);
});

const leave = (over: Partial<CommentBuild> = {}): CommentBuild => ({ v: 1, page: "a".repeat(64), relays: ["wss://relay.example.org"], seat: "b".repeat(32), place: { x: 1.5, z: -2 }, world: "Bellwater", until: Math.floor(Date.now() / 1000) + 3600, ...over });

it("takes leave to build along with a comment, and always says whether it went", async () => {
  const build = leave();
  // What the signer says of it: yes, no, and nothing at all, as one that knows nothing of it. Never an error.
  for (const [said, got] of [[{ build: true }, true], [{ build: false }, false], [{}, false]] as const) {
    const sent = signer.commentLine!.send(session, comment, build);
    await settled();
    expect(last()).toMatchObject({ t: "agentsSend", to: session, comment, build });
    say({ t: "agents-sent", id: last().id, comment: { id, step: "sent", ...said } });
    expect(await sent).toEqual({ id, step: "sent", build: got });
  }
  // Without it, nothing is asked or said of one.
  const plain = signer.commentLine!.send(session, comment);
  await settled();
  expect(last()).not.toHaveProperty("build");
  say({ t: "agents-sent", id: last().id, comment: { id, step: "sent" } });
  expect(await plain).toEqual({ id, step: "sent" });
  // It may turn into a no later.
  const stands = signer.commentLine!.standing([id]);
  await settled();
  say({ t: "agents-comments", id: last().id, comments: [{ id, step: "given", build: false }] });
  expect(await stands).toEqual([{ id, step: "given", build: false }]);
});

it("a leave that is wrong or over is refused as that, here or by the signer, and the comment doesn't go", async () => {
  const before = frameWindow.postMessage.mock.calls.length;
  for (const build of [leave({ until: Math.floor(Date.now() / 1000) }), leave({ seat: "short" }), { ...leave(), place: { x: 1, y: 0, z: 1 } }]) expect(await signer.commentLine!.send(session, comment, build)).toEqual({ refused: "build" });
  await settled();
  expect(frameWindow.postMessage.mock.calls.length).toBe(before);
  const sent = signer.commentLine!.send(session, comment, leave());
  await settled();
  say({ t: "refused", id: last().id, why: "build" });
  expect(await sent).toEqual({ refused: "build" });
});

it("names the chat a new one goes on from, and the agent to look at again, only where it was told to", async () => {
  const from = "0".repeat(31) + "2";
  const sent = signer.commentLine!.send(session, comment, undefined, { after: from });
  await settled();
  expect(last()).toMatchObject({ t: "agentsSend", to: session, after: from });
  say({ t: "refused", id: last().id, why: "after" });
  expect(await sent).toEqual({ refused: "after" });
  const before = frameWindow.postMessage.mock.calls.length;
  expect(await signer.commentLine!.send(session, comment, undefined, { after: "that one" })).toEqual({ refused: "after" });
  expect(frameWindow.postMessage.mock.calls.length).toBe(before);
  void signer.commentLine!.sessions({ check: "codex" });
  expect(last()).toMatchObject({ t: "agents", check: "codex" });
  void signer.commentLine!.sessions();
  expect(last()).not.toHaveProperty("check");
});

it("waits longer for a comment with leave to build: the signer first asks whether its computer is there", async () => {
  const late = async (build: CommentBuild | undefined, after: number) => {
    const sent = signer.commentLine!.send(session, comment, build);
    await settled();
    const { id: ask } = last();
    await vi.advanceTimersByTimeAsync(after);
    say({ t: "agents-sent", id: ask, comment: { id, step: "sent", ...(build ? { build: true } : {}) } });
    return sent;
  };
  expect(await late(undefined, 24_900)).toEqual({ id, step: "sent" });
  expect(await late(undefined, 25_100)).toEqual({ refused: "unanswered" });
  expect(await late(leave(), 27_600)).toEqual({ id, step: "sent", build: true });
  expect(await late(leave(), 30_100)).toEqual({ refused: "unanswered" });
});
