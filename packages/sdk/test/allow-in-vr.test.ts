import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getPublicKey, readSignerReply, readSignerRequest, signerMessage } from "@nswp/core";

/**
 * BitLogin's Allow answered in VR (docs/backlog/allow-in-vr.md; NSWP-10, "The VR way"): where the signer's state
 * says `allowInVr` and the visitor is in a headset, the press that needs a say sends `want` and then `allow`, and
 * the signer's `confirm` is drawn on the "BitLogin asks" card. A `refused` (or silence) opens its window as before.
 * The signer is a stand-in frame that keeps what it was sent and is made to answer.
 */
const SIGN_IN = "https://signin.example";
const WORLD = "https://world.example";
const me = getPublicKey(sha256(utf8ToBytes("nswp allow-in-vr test key")));
const C1 = "ab".repeat(12);

type Signer = import("../src/signer.js").WorldSigner;
let hear: (e: { source: unknown; origin: string; data: unknown }) => void = () => {};
let frameWindow: { postMessage: ReturnType<typeof vi.fn> };
let opened: ReturnType<typeof vi.fn>;
let signer: Signer;

const sent = () => frameWindow.postMessage.mock.calls.map((c) => c[0] as { t: string; id: string; [k: string]: unknown });
const last = (t: string) => sent().filter((m) => m.t === t).at(-1)!;
const say = (reply: Parameters<typeof signerMessage>[0]) => hear({ source: frameWindow, origin: SIGN_IN, data: signerMessage(reply) });
const allowCard = (id: string) => say({ t: "confirm", id, confirm: C1, what: "allow", site: WORLD, lines: [{ group: "People", words: "Follow and unfollow people" }], accounts: [{ n: 3, name: "Ada", short: "npub1ada…" }] });

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers();
  frameWindow = { postMessage: vi.fn() };
  opened = vi.fn(() => ({}));
  const frame = { contentWindow: frameWindow, style: {}, setAttribute: () => {}, addEventListener: () => {}, remove: () => {} };
  const self = { open: opened } as unknown as Window & { parent: unknown };
  self.parent = self;
  const store = new Map<string, string>();
  vi.stubGlobal("window", self);
  vi.stubGlobal("document", { createElement: () => frame, body: { append: () => {} } });
  vi.stubGlobal("location", { origin: WORLD, search: "", pathname: "/" });
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  vi.stubGlobal("addEventListener", (type: string, fn: typeof hear) => {
    if (type === "message") hear = fn;
  });
  const { createWorldSigner } = await import("../src/signer.js");
  signer = createWorldSigner({ at: { signer: `${SIGN_IN}/signer/`, window: `${SIGN_IN}/connect/` } } as Parameters<typeof createWorldSigner>[0]);
  await vi.advanceTimersByTimeAsync(0);
  say({ t: "ready" });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** A world's controls in a headset (or not), with this signer, and the asking that the room and the Bag use. */
const world = async (o: { presenting: boolean; allowInVr?: boolean }) => {
  say({ t: "state", unlocked: true, pubkey: me, name: "Ada", ...(o.allowInVr ? { allowInVr: true } : {}) });
  frameWindow.postMessage.mockClear();
  const { createControls } = await import("../src/ui/model.js");
  const { useWorldSigner } = await import("../src/ui/identity.js");
  const { hostVrAside } = await import("../src/ui/vr-aside.js");
  const { askWorldSigner } = await import("../src/signer-ask.js");
  const { vrWaySection } = await import("../src/ui/vr-way.js");
  useWorldSigner(signer);
  const c = createControls({ title: "A world" });
  const said: string[] = [];
  c.onSay((t) => said.push(t));
  const host = { presenting: () => o.presenting, end: vi.fn(async () => {}), back: vi.fn(), openFromHere: vi.fn() };
  hostVrAside(c, host);
  const ask = askWorldSigner(c, { presenting: () => o.presenting });
  const done = vi.fn();
  return { c, said, host, ask, done, card: () => vrWaySection().card?.() ?? null };
};

describe("the words", () => {
  it("reads allow from a world, and allowInVr from the signer, only when it is true", () => {
    expect(readSignerRequest(signerMessage({ t: "allow", id: "al1" }))).toEqual({ t: "allow", id: "al1" });
    expect(readSignerReply(signerMessage({ t: "state", unlocked: false, allowInVr: true }))).toEqual({ t: "state", unlocked: false, allowInVr: true });
    expect(readSignerReply({ ...signerMessage({ t: "state", unlocked: false }), allowInVr: "yes" })).toEqual({ t: "state", unlocked: false });
  });
});

describe("an Allow from a press in a headset", () => {
  it("without allowInVr: today's path, the window, and nothing called allow", async () => {
    const w = await world({ presenting: true });
    w.ask("follows", "follow people", w.done);
    expect(sent().map((m) => m.t)).toEqual(["want"]);
    // Out of VR after its line has been up (ui/vr-aside.ts, VR_ASIDE_HOLD).
    await vi.advanceTimersByTimeAsync(2600);
    expect(opened).toHaveBeenCalledTimes(1);
    expect(w.host.end).toHaveBeenCalledTimes(1);
  });

  it("with allowInVr out of a headset: the window, as today", async () => {
    const w = await world({ presenting: false, allowInVr: true });
    w.ask("follows", "follow people", w.done);
    expect(sent().map((m) => m.t)).toEqual(["want"]);
    expect(opened).toHaveBeenCalledTimes(1);
  });

  it("sends nothing before the press, then want and allow, and stays in VR", async () => {
    const w = await world({ presenting: true, allowInVr: true });
    await vi.advanceTimersByTimeAsync(5000);
    expect(sent()).toEqual([]);
    const words = w.ask("follows", "follow people", w.done);
    expect(sent().map((m) => [m.t, m.more ?? null])).toEqual([
      ["want", ["follows"]],
      ["allow", null],
    ]);
    expect(words).toContain("here, in VR");
    expect([opened.mock.calls.length, w.host.end.mock.calls.length]).toEqual([0, 0]);
  });

  it("refused: the window at once, out of VR as today", async () => {
    const w = await world({ presenting: true, allowInVr: true });
    w.ask("follows", "follow people", w.done);
    say({ t: "refused", id: last("allow").id });
    await vi.advanceTimersByTimeAsync(0);
    expect(w.said.some((t) => t.includes("outside VR for a moment"))).toBe(true);
    await vi.advanceTimersByTimeAsync(2600);
    expect(opened).toHaveBeenCalledTimes(1);
    expect(w.host.end).toHaveBeenCalledTimes(1);
    expect(w.said.some((t) => t.includes("outside VR for a moment"))).toBe(true);
    expect(w.card()).toBeNull();
  });

  it("a signer that says nothing in 3 seconds: the window", async () => {
    const w = await world({ presenting: true, allowInVr: true });
    w.ask("follows", "follow people", w.done);
    await vi.advanceTimersByTimeAsync(2900);
    expect(opened).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200 + 2600);
    expect(opened).toHaveBeenCalledTimes(1);
  });

  it("confirm: the card once; the press goes back with the account; the state that answers it is taken", async () => {
    const w = await world({ presenting: true, allowInVr: true });
    w.ask("follows", "follow people", w.done);
    allowCard(last("allow").id);
    expect(w.card()).toMatchObject({ tag: "BitLogin asks", text: "As Ada · npub1ada…" });
    expect(signer.confirming).toMatchObject({ what: "allow", confirm: C1 });
    // A state in between, with no VR way chosen, leaves the Allow up: allowInVr still says it may be drawn.
    say({ t: "state", unlocked: true, pubkey: me, allowInVr: true });
    expect(signer.confirming).not.toBeNull();
    await vi.advanceTimersByTimeAsync(1000);
    expect(signer.confirm(true, undefined, 3)).toBe(true);
    expect(last("confirmed")).toMatchObject({ confirm: C1, yes: true, answer: "allow", account: 3 });
    expect(w.card()).toBeNull();
    say({ t: "state", id: last("confirmed").id, unlocked: true, pubkey: me, more: ["follows"], allowInVr: true });
    expect(w.done).toHaveBeenCalledTimes(1);
    expect(w.card()).toBeNull();
    // Never out of VR, never the window, and asked once.
    await vi.advanceTimersByTimeAsync(10_000);
    expect([opened.mock.calls.length, w.host.end.mock.calls.length, sent().filter((m) => m.t === "allow").length]).toEqual([0, 0, 1]);
  });

  it("Not now on the card: nothing granted, and no window", async () => {
    const w = await world({ presenting: true, allowInVr: true });
    w.ask("follows", "follow people", w.done);
    allowCard(last("allow").id);
    expect(signer.confirm(false)).toBe(true);
    expect(last("confirmed")).toMatchObject({ yes: false, answer: "no" });
    say({ t: "state", id: last("confirmed").id, unlocked: true, pubkey: me, allowInVr: true });
    await vi.advanceTimersByTimeAsync(5000);
    expect([w.done.mock.calls.length, opened.mock.calls.length]).toEqual([0, 0]);
  });

  it("an allowInVr that went away before the card was answered takes the card down", async () => {
    const w = await world({ presenting: true, allowInVr: true });
    w.ask("follows", "follow people", w.done);
    allowCard(last("allow").id);
    say({ t: "state", unlocked: true, pubkey: me });
    expect(w.card()).toBeNull();
  });
});
