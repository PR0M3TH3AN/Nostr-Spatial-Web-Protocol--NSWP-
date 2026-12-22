import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildRoomPass, finalizeEvent, getPublicKey, signerMessage, WORLD_TAG } from "@nswp/core";

/**
 * A signer that says no only because this site asked for much in a short while: `refused` with `why: "slow"`
 * (protocol/10-identity.md, "Limits" and "A pass from the signer"). A pass is asked for again by itself, so somebody
 * signed in doesn't stay a guest until they load the page again. A note's no says that a moment is all it takes.
 *
 * The signer is a stand-in that keeps what it was sent and is made to answer. Nothing real is signed or sent.
 */
const SIGN_IN = "https://signin.example";
const WORLD = "https://world.example";
const MIN = 60_000;
const mine = sha256(utf8ToBytes("nswp slow test key"));
const me = getPublicKey(mine);

let hear: (e: { source: unknown; origin: string; data: unknown }) => void = () => {};
let frameWindow: { postMessage: ReturnType<typeof vi.fn> };
let signer: import("../src/signer.js").WorldSigner;
let identity: typeof import("../src/ui/identity.js");
let refused: typeof import("../src/refused.js");
type Sent = { t: string; id: string; session?: string; event?: { kind: number; content: string; tags: string[][] } };
const sent = (t: string) => frameWindow.postMessage.mock.calls.map((c) => c[0] as Sent).filter((m) => m.t === t);
const last = (t: string) => sent(t).at(-1)!;
const say = (reply: Parameters<typeof signerMessage>[0]) => hear({ source: frameWindow, origin: SIGN_IN, data: signerMessage(reply) });
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const signIn = () => say({ t: "state", unlocked: true, pubkey: me, name: "Test Person" });
const givePass = () => {
  const asked = last("pass");
  say({ t: "signed", id: asked.id, event: finalizeEvent(buildRoomPass({ session: asked.session!, origin: WORLD, name: "Test Person", createdAt: Math.floor(Date.now() / 1000) }), mine) });
};

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
  frameWindow = { postMessage: vi.fn() };
  const kept = new Map<string, string>();
  const frame = { contentWindow: frameWindow, style: {}, setAttribute: () => {}, addEventListener: () => {}, remove: () => {} };
  const self = {
    open: () => ({}),
    sessionStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) },
  } as unknown as Window & { parent: unknown };
  self.parent = self;
  vi.stubGlobal("window", self);
  vi.stubGlobal("document", { createElement: () => frame, body: { append: () => {} } });
  vi.stubGlobal("location", { origin: WORLD, hostname: "world.example", href: `${WORLD}/`, search: "", pathname: "/" });
  vi.stubGlobal("addEventListener", (type: string, fn: typeof hear) => {
    if (type === "message") hear = fn;
  });
  vi.stubGlobal("removeEventListener", () => {});
  const { configure } = await import("../src/index.js");
  configure({ defaultAirlock: "https://portal.example/go/", defaultSigner: `${SIGN_IN}/`, trustedClients: null });
  const { createWorldSigner } = await import("../src/signer.js");
  identity = await import("../src/ui/identity.js");
  refused = await import("../src/refused.js");
  signer = createWorldSigner({ at: { signer: `${SIGN_IN}/signer/`, window: `${SIGN_IN}/connect/` } } as Parameters<typeof createWorldSigner>[0]);
  identity.useWorldSigner(signer);
  await wait(0);
  say({ t: "ready" });
});
afterEach(() => {
  signer.dispose();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a room pass refused as slow", () => {
  it("is asked for again a minute later, and then they are known", async () => {
    const known = vi.fn();
    identity.onHereAs(known);
    signIn();
    await wait(0);
    expect(sent("pass")).toHaveLength(1);
    say({ t: "refused", id: last("pass").id, why: "slow" });
    await wait(0);
    expect(identity.hereAs()).toBeUndefined();
    // Nothing they did was refused, so nothing says so.
    expect(refused.refusedForNow()).toBe(false);
    // Not before the minute, whatever else happens here meanwhile.
    signIn();
    await identity.seekPass();
    await wait(MIN - 1);
    expect(sent("pass")).toHaveLength(1);
    await wait(1);
    expect(sent("pass")).toHaveLength(2);
    // A session key of its own each time.
    expect(sent("pass")[1]!.session).not.toBe(sent("pass")[0]!.session);
    givePass();
    await wait(0);
    expect(identity.hereAs()?.pubkey).toBe(me);
    expect(identity.identityWords()).toMatchObject({ signedIn: true, name: "Test Person" });
    expect(known).toHaveBeenCalledTimes(1);
    await wait(120 * MIN);
    expect(sent("pass")).toHaveLength(2);
  });

  it("is asked for a few times only, never twice in a minute, for a little over an hour", async () => {
    expect(identity.PASS_WAITS_MIN[0]).toBe(1);
    expect(Math.min(...identity.PASS_WAITS_MIN)).toBeGreaterThanOrEqual(1);
    const whole = identity.PASS_WAITS_MIN.reduce<number>((a, b) => a + b, 0);
    expect(whole).toBeGreaterThan(60);
    const at: number[] = [];
    const start = Date.now();
    signIn();
    await wait(0);
    for (let s = 0; s < 4 * 3600; s++) {
      if (sent("pass").length > at.length) {
        at.push(Math.round((Date.now() - start) / MIN));
        say({ t: "refused", id: last("pass").id, why: "slow" });
      }
      await wait(1000);
    }
    expect(at).toEqual([0, 1, 3, 8, 23, 63]);
  });

  it("is asked for again though the device's clock is set back during the wait", async () => {
    signIn();
    await wait(0);
    say({ t: "refused", id: last("pass").id, why: "slow" });
    await wait(0);
    vi.setSystemTime(Date.now() - 10_000);
    await wait(MIN);
    expect(sent("pass")).toHaveLength(2);
    // And the wait after it, the same way.
    say({ t: "refused", id: last("pass").id, why: "slow" });
    await wait(0);
    vi.setSystemTime(Date.now() - 10_000);
    await wait(2 * MIN);
    expect(sent("pass")).toHaveLength(3);
    givePass();
    await wait(0);
    expect(identity.hereAs()?.pubkey).toBe(me);
  });

  it("isn't asked for again after any other no", async () => {
    signIn();
    await wait(0);
    say({ t: "refused", id: last("pass").id });
    await wait(120 * MIN);
    expect(sent("pass")).toHaveLength(1);
    expect(identity.passWait()).toBeNull();
    // Signed out and in again: asked afresh.
    say({ t: "state", unlocked: false });
    signIn();
    await wait(0);
    expect(sent("pass")).toHaveLength(2);
  });

  it("is let go of when they sign out", async () => {
    signIn();
    await wait(0);
    say({ t: "refused", id: last("pass").id, why: "slow" });
    await wait(0);
    say({ t: "state", unlocked: false });
    await wait(120 * MIN);
    expect(sent("pass")).toHaveLength(1);
  });
});

describe("a room pass that isn't answered", () => {
  it("is asked for again when the signer isn't there at all, at the same times, and then they are known", async () => {
    signIn();
    await wait(0);
    await wait(7999);
    expect(identity.passWait()).toBeNull();
    await wait(1);
    expect(identity.passWait()).toMatchObject({ why: "silent", over: false });
    await wait(MIN);
    expect(sent("pass")).toHaveLength(2);
    givePass();
    await wait(0);
    expect(identity.passWait()).toBeNull();
    expect(identity.hereAs()?.pubkey).toBe(me);
  });

  it("isn't asked for again of a signer that is there and makes none: it says nothing to that, and answers for its state", async () => {
    signIn();
    await wait(0);
    const states = sent("state").length;
    await wait(5000);
    expect(sent("state")).toHaveLength(states + 1);
    say({ t: "state", id: last("state").id, unlocked: true, pubkey: me, name: "Test Person" });
    await wait(120 * MIN);
    expect(sent("pass")).toHaveLength(1);
    expect(identity.passWait()).toBeNull();
  });

  it("counts as no answer from a signer that has given or refused one before, though it is there", async () => {
    signIn();
    await wait(0);
    say({ t: "refused", id: last("pass").id, why: "slow" });
    await wait(MIN);
    expect(sent("pass")).toHaveLength(2);
    await wait(5000);
    say({ t: "state", id: last("state").id, unlocked: true, pubkey: me, name: "Test Person" });
    await wait(3000);
    expect(identity.passWait()).toMatchObject({ why: "silent" });
  });
});

describe("what a visitor is told of it", () => {
  const menu = async () => {
    const { createControls } = await import("../src/ui/model.js");
    const controls = createControls({ title: "Shed" });
    const said: string[] = [];
    controls.onSay((t) => void said.push(t));
    identity.signerAction(controls);
    return { said, you: () => (identity.identitySection().note as () => string)() };
  };
  const BUSY = "The room sees you as a guest for a moment. signin.example is busy, trying again.";
  const SILENT = "The room sees you as a guest for a moment. signin.example isn't answering, trying again.";

  it("busy: one line at once, the same in You, said once however often it is asked, and gone with the pass", async () => {
    const m = await menu();
    signIn();
    await wait(0);
    say({ t: "refused", id: last("pass").id, why: "slow" });
    await wait(0);
    expect(m.said).toEqual([BUSY]);
    expect(m.you()).toBe(BUSY);
    await wait(MIN);
    say({ t: "refused", id: last("pass").id, why: "slow" });
    await wait(4000);
    expect(m.said).toEqual([BUSY]);
    await wait(2 * MIN);
    givePass();
    await wait(0);
    expect(m.said).toEqual([BUSY]);
    expect(m.you()).toContain("Your things are kept by signin.example");
  });

  it("no answer: that they are signed in, then the line, and after the last try that it is over", async () => {
    const m = await menu();
    signIn();
    await wait(4000);
    expect(m.said).toEqual(["You are signed in here as Test Person, and can send out posts."]);
    await wait(4000);
    expect(m.said.slice(1)).toEqual([SILENT]);
    await wait(70 * MIN);
    expect(m.said).toHaveLength(2);
    expect(m.you()).toBe("The room sees you as a guest. signin.example isn't answering. Load this page again later to be named.");
    await wait(120 * MIN);
    expect(sent("pass")).toHaveLength(1 + identity.PASS_WAITS_MIN.length);
  });

  it("a signer that makes no passes: as before, that it gave none, and nothing about a wait", async () => {
    const m = await menu();
    signIn();
    await wait(5000);
    say({ t: "state", id: last("state").id, unlocked: true, pubkey: me, name: "Test Person" });
    await wait(10 * MIN);
    expect(m.said).toEqual(["You are signed in here as Test Person, and can send out posts.", "In a room you are still a guest: signin.example gave no pass with your name on it."]);
  });

  it("nothing about it to a guest account, nor after signing out", async () => {
    const m = await menu();
    say({ t: "state", unlocked: true, pubkey: me, name: "Guest", guest: true });
    await wait(0);
    say({ t: "refused", id: last("pass").id, why: "slow" });
    await wait(0);
    expect(m.said.some((t) => /for a moment/.test(t))).toBe(false);
    expect(identity.passWait()).toBeNull();
    say({ t: "state", unlocked: false });
    signIn();
    await wait(0);
    say({ t: "refused", id: last("pass").id, why: "slow" });
    await wait(0);
    expect(m.said.at(-1)).toBe(BUSY);
    say({ t: "state", unlocked: false });
    expect(identity.passWait()).toBeNull();
  });
});

describe("a note refused as slow", () => {
  it("says that a moment is all it takes, and only of that note", async () => {
    signIn();
    const first = signer.sign({ kind: 7, content: "+" });
    say({ t: "refused", id: last("sign").id, why: "slow" });
    expect(await first).toBeNull();
    expect(refused.refusedWords("Your sign-in said no.")).toBe("One moment, then try again.");
    // A plain no to the next: the page's own words again.
    const second = signer.sign({ kind: 1, content: "hello" });
    say({ t: "refused", id: last("sign").id });
    expect(await second).toBeNull();
    expect(refused.refusedWords("Your sign-in said no.")).toBe("Your sign-in said no.");
    // And one that is signed.
    const third = signer.sign({ kind: 1, content: "hello" });
    const asked = last("sign");
    say({ t: "signed", id: asked.id, event: finalizeEvent({ ...asked.event!, tags: [...asked.event!.tags, [WORLD_TAG, WORLD]], created_at: Math.floor(Date.now() / 1000) }, mine) });
    expect((await third)?.content).toBe("hello");
  });

  it("isn't said of a note by a pass the page asked for itself", async () => {
    signIn();
    await wait(0);
    const note = signer.sign({ kind: 1, content: "hello" });
    say({ t: "refused", id: last("pass").id, why: "slow" });
    await wait(8000);
    expect(await note).toBeNull();
    expect(refused.refusedForNow()).toBe(false);
  });
});
