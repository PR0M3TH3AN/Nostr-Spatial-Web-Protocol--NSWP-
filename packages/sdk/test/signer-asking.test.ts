import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { changeFollows, finalizeEvent, getPublicKey, signerMessage, WORLD_TAG, type NostrEvent } from "@nswp/core";

/**
 * A post or a follow that the sign-in address puts to the person first (protocol/10-identity.md, `sign` and `follow`:
 * "asking", then the answer under the same id). BitLogin does so for a visitor signed in with no Allow (its
 * docs/no-allow.md NA2): the first post or follow in a world asks "are you sure?" on its own page. Before 2026-12-16
 * the kit took "asking" for no answer there, never showed the page, and the post or follow failed. And a visitor
 * signed in or out somewhere else is taken up here at once, from a `state` nobody asked for (NA8).
 *
 * The signer is a stand-in that keeps what it was sent and is made to answer. Nothing real is signed or sent.
 */
const SIGN_IN = "https://signin.example";
const WORLD = "https://world.example";
const key = (n: number) => sha256(utf8ToBytes(`nswp asking test key ${n}`));
const mine = key(1);
const me = getPublicKey(mine);
const them = getPublicKey(key(2));

type Signer = import("../src/signer.js").WorldSigner;
let hear: (e: { source: unknown; origin: string; data: unknown }) => void = () => {};
let frameWindow: { postMessage: ReturnType<typeof vi.fn> };
let opened: ReturnType<typeof vi.fn>;
let signer: Signer;
const sentTo = () => frameWindow.postMessage.mock.calls.map((c) => c[0] as { t: string; id: string; event?: { kind: number; content: string; tags: string[][] } });
const last = (t: string) => sentTo().filter((m) => m.t === t).at(-1)!;
const say = (reply: Parameters<typeof signerMessage>[0]) => hear({ source: frameWindow, origin: SIGN_IN, data: signerMessage(reply) });
/** The note the stand-in signs for the world, as a sign-in address does: what was asked, marked for this world. */
const signedAs = (asked: { kind: number; content: string; tags: string[][] }): NostrEvent =>
  finalizeEvent({ kind: asked.kind, content: asked.content, tags: [...asked.tags, [WORLD_TAG, WORLD]], created_at: Math.floor(Date.now() / 1000) }, mine);
const followed = (): NostrEvent => {
  const now = Math.floor(Date.now() / 1000);
  const want = changeFollows(null, { add: them, now, fromNothing: true })!;
  return finalizeEvent({ kind: want.kind, content: want.content, tags: want.tags, created_at: now }, mine);
};

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
  frameWindow = { postMessage: vi.fn() };
  opened = vi.fn(() => ({}));
  const frame = { contentWindow: frameWindow, style: {}, setAttribute: () => {}, addEventListener: () => {}, remove: () => {} };
  const self = { open: opened } as unknown as Window & { parent: unknown };
  self.parent = self;
  vi.stubGlobal("window", self);
  vi.stubGlobal("document", { createElement: () => frame, body: { append: () => {} } });
  vi.stubGlobal("location", { origin: WORLD, search: "", pathname: "/" });
  vi.stubGlobal("addEventListener", (type: string, fn: typeof hear) => {
    if (type === "message") hear = fn;
  });
  const { createWorldSigner } = await import("../src/signer.js");
  signer = createWorldSigner({ at: { signer: `${SIGN_IN}/signer/`, window: `${SIGN_IN}/connect/` } } as Parameters<typeof createWorldSigner>[0]);
  await vi.advanceTimersByTimeAsync(0);
  say({ t: "ready" });
  // Signed in with no Allow: the whole of a world's scope, as BitLogin's visitor session holds it (NA6).
  say({ t: "state", unlocked: true, pubkey: me, name: "Test Person", more: ["follows", "messages", "items"] });
  frameWindow.postMessage.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a post the sign-in address asks the person about first", () => {
  it("shows its page at 'asking', waits past the usual 8 seconds, and takes the note signed at their yes", async () => {
    const got = signer.sign({ kind: 1, content: "hello from the world" });
    const asked = last("sign");
    expect(opened).not.toHaveBeenCalled();
    say({ t: "asking", id: asked.id });
    expect(opened).toHaveBeenCalledTimes(1);
    expect(String(opened.mock.calls[0]![0])).toContain(`${SIGN_IN}/connect/`);
    // They read it and press: well past the 8 seconds a plain signature is given.
    await vi.advanceTimersByTimeAsync(60_000);
    const note = signedAs(asked.event!);
    say({ t: "signed", id: asked.id, event: note });
    await expect(got).resolves.toEqual(note);
  });

  it("is null at their No, and null once the question has run out, with the page shown once however often it is said", async () => {
    const refused = signer.sign({ kind: 1, content: "no thanks" });
    const first = last("sign");
    say({ t: "asking", id: first.id });
    say({ t: "asking", id: first.id });
    expect(opened).toHaveBeenCalledTimes(1);
    say({ t: "refused", id: first.id });
    await expect(refused).resolves.toBeNull();

    const forgotten = signer.sign({ kind: 1, content: "left there" });
    say({ t: "asking", id: last("sign").id });
    await vi.advanceTimersByTimeAsync(5 * 60_000 + 1);
    await expect(forgotten).resolves.toBeNull();
  });

  it("a yes that came to nothing is known as that, until the next ask", async () => {
    const { cameToNothing } = await import("../src/refused.js");
    for (const [why, nothing] of [["failed", true], ["declined", false]] as const) {
      const got = signer.sign({ kind: 1, content: "hello" });
      expect(cameToNothing()).toBe(false);
      const { id } = last("sign");
      say({ t: "asking", id });
      say({ t: "refused", id, why });
      await expect(got).resolves.toBeNull();
      expect(cameToNothing()).toBe(nothing);
    }
  });

  it("a note signed at the yes is still checked: one that isn't what was asked is refused", async () => {
    const got = signer.sign({ kind: 1, content: "what I wrote" });
    const asked = last("sign");
    say({ t: "asking", id: asked.id });
    say({ t: "signed", id: asked.id, event: signedAs({ ...asked.event!, content: "something else" }) });
    await expect(got).resolves.toBeNull();
  });

  it("is null at once where the page can't be shown (the window refused)", async () => {
    opened.mockImplementation(() => null);
    const got = signer.sign({ kind: 1, content: "nowhere to ask" });
    say({ t: "asking", id: last("sign").id });
    await expect(got).resolves.toBeNull();
  });

  it("a signer that signs at once, with no question, still answers as before", async () => {
    const got = signer.sign({ kind: 1, content: "straight through" });
    const asked = last("sign");
    const note = signedAs(asked.event!);
    say({ t: "signed", id: asked.id, event: note });
    await expect(got).resolves.toEqual(note);
    expect(opened).not.toHaveBeenCalled();
  });
});

describe("a follow the sign-in address asks the person about first", () => {
  it("shows its page at 'asking' and takes their new list, checked, at their yes", async () => {
    const got = signer.follow(null, { add: them });
    const asked = last("follow");
    say({ t: "asking", id: asked.id });
    expect(opened).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(30_000);
    const list = followed();
    say({ t: "signed", id: asked.id, event: list });
    await expect(got).resolves.toEqual(list);
  });

  it("is null at their No", async () => {
    const got = signer.follow(null, { add: them });
    const asked = last("follow");
    say({ t: "asking", id: asked.id });
    say({ t: "refused", id: asked.id });
    await expect(got).resolves.toBeNull();
  });
});

describe("signed in or out somewhere else (BitLogin's NA8)", () => {
  it("a state nobody asked for is taken up at once: another account, then nobody", () => {
    let told = 0;
    signer.onChange(() => told++);
    const other = getPublicKey(key(3));
    say({ t: "state", unlocked: true, pubkey: other, name: "Another Account", more: ["follows", "messages", "items"] });
    expect(signer.state).toBe("unlocked");
    expect(signer.pubkey).toBe(other);
    expect(signer.name).toBe("Another Account");
    expect(told).toBeGreaterThan(0);
    const before = told;
    say({ t: "state", unlocked: false });
    expect(signer.state).toBe("locked");
    expect(signer.pubkey).toBeNull();
    expect(told).toBeGreaterThan(before);
  });
});
