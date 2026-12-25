/** A comment straight to a session (`WorldSigner.commentLine`): the world's side of the talk with the signer, which is a stand-in here. */
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getPublicKey, signerMessage, type SpatialComment } from "@nswp/core";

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
  // Leave to build goes along, and a no to it is told as one.
  const build = { v: 1 as const, page: "c".repeat(64), relays: ["wss://relay.example"], seat: "d".repeat(32), place: { x: 1, z: 2 }, world: "Bellwater", until: 1_800_003_600 };
  const invited = signer.commentLine!.send(session, comment, build);
  await settled();
  expect(last()).toMatchObject({ t: "agentsSend", build });
  say({ t: "refused", id: last().id, why: "build" });
  expect(await invited).toEqual({ refused: "build" });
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
