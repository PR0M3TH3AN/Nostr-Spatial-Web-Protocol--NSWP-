import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { finalizeEvent, getPublicKey, signerMessage, VR_CONFIRM } from "@nswp/core";

/**
 * BitLogin inside VR, "the VR way" (BitLogin's docs/vr-way.md; signer.ts, `vr`, `confirming`, `confirm`, `vrOff`).
 * The signer is a stand-in that keeps what it was sent and is made to answer: a careful ask comes back as a question
 * to draw, and the visitor's press goes back no sooner than 0.9 s and within a minute. Nothing real is signed.
 */
const SIGN_IN = "https://signin.example";
const WORLD = "https://world.example";
const key = (n: number) => sha256(utf8ToBytes(`nswp vr way test key ${n}`));
const me = getPublicKey(key(1));
const C1 = "ab".repeat(12);

type Signer = import("../src/signer.js").WorldSigner;
let hear: (e: { source: unknown; origin: string; data: unknown }) => void = () => {};
let frameWindow: { postMessage: ReturnType<typeof vi.fn> };
let opened: ReturnType<typeof vi.fn>;
let signer: Signer;
const sentTo = () => frameWindow.postMessage.mock.calls.map((c) => c[0] as Record<string, unknown> & { t: string; id: string });
const last = (t: string) => sentTo().filter((m) => m.t === t).at(-1)!;
const say = (reply: Record<string, unknown>) => hear({ source: frameWindow, origin: SIGN_IN, data: signerMessage(reply as Parameters<typeof signerMessage>[0]) });

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
  frameWindow = { postMessage: vi.fn() };
  opened = vi.fn(() => ({ closed: false }));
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
  say({ t: "state", unlocked: true, pubkey: me, name: "Test Person", vr: ["wallet", "files", "buy", "post", "lists", "other"] });
  frameWindow.postMessage.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the VR way", () => {
  it("knows the parts the visitor chose, and nothing else named", () => {
    expect(signer.vr).toEqual(["wallet", "files", "buy", "post", "lists"]);
  });

  it("draws a careful ask as BitLogin's question, and answers it only after 0.9 s, with no page opened", async () => {
    const saved = signer.saveFile({ name: "notes.txt", type: "text/plain", bytes: new Uint8Array([1, 2, 3]) } as never);
    const ask = last("file-save");
    say({ t: "confirm", id: ask.id, confirm: C1, what: "save", name: "notes.txt", size: 3, private: true });
    expect(signer.confirming).toMatchObject({ confirm: C1, what: "save", name: "notes.txt", size: 3, private: true });
    expect(opened).not.toHaveBeenCalled();
    // Too soon: nothing is sent.
    vi.advanceTimersByTime(VR_CONFIRM.guardMs - 100);
    expect(signer.confirm(true)).toBe(false);
    expect(sentTo().filter((m) => m.t === "confirmed")).toEqual([]);
    vi.advanceTimersByTime(200);
    expect(signer.confirm(true)).toBe(true);
    const press = last("confirmed");
    expect(press).toMatchObject({ confirm: C1, yes: true });
    expect(press.id).not.toBe(ask.id);
    expect(signer.confirming).toBeNull();
    // What the press did is the answer to what was asked.
    say({ t: "file-saved", id: press.id, name: "notes.txt", size: 3, private: true });
    expect(await saved).toMatchObject({ name: "notes.txt", size: 3, private: true });
  });

  it("takes a no at once, and lets the question go after a minute", async () => {
    const saved = signer.saveFile({ name: "a.txt", type: "text/plain", bytes: new Uint8Array([1]) } as never);
    say({ t: "confirm", id: last("file-save").id, confirm: C1, what: "save" });
    expect(signer.confirm(false)).toBe(true);
    expect(last("confirmed")).toMatchObject({ confirm: C1, yes: false });
    say({ t: "refused", id: last("confirmed").id, words: "Nothing was done." });
    expect(await saved).toBeNull();
    const late = signer.saveFile({ name: "b.txt", type: "text/plain", bytes: new Uint8Array([1]) } as never);
    say({ t: "confirm", id: last("file-save").id, confirm: "cd".repeat(12), what: "save" });
    await vi.advanceTimersByTimeAsync(VR_CONFIRM.withinMs + 1);
    expect(signer.confirming).toBeNull();
    expect(signer.confirm(true)).toBe(false);
    expect(await late).toBeNull();
  });

  it("answers a pick with one of the files it offered, and no other", async () => {
    const picked = signer.pickFile();
    say({ t: "confirm", id: last("file-pick").id, confirm: C1, what: "pick", files: [{ id: "f1", name: "a.png", size: 10, type: "image/png", private: true, folder: "" }] });
    vi.advanceTimersByTime(VR_CONFIRM.guardMs);
    expect(signer.confirm(true, "not-offered")).toBe(false);
    expect(signer.confirm(true, "f1")).toBe(true);
    expect(last("confirmed")).toMatchObject({ confirm: C1, yes: true, file: "f1" });
    say({ t: "file", id: last("confirmed").id, name: "a.png", type: "image/png", bytes: new Uint8Array([9]) });
    expect(await picked).toMatchObject({ name: "a.png", type: "image/png" });
  });

  it("passes on BitLogin's words where it said no, and finishes the ask with nothing", async () => {
    const heard: string[] = [];
    signer.onRefusedWords((w) => heard.push(w));
    const proposed = signer.propose({ kind: 0, content: "{}" });
    say({ t: "refused", id: last("propose").id, words: "Do this on BitLogin's own page." });
    expect(await proposed).toBeNull();
    expect(heard).toEqual(["Do this on BitLogin's own page."]);
  });

  it("checks what a press brings back as anything is checked: a note signed by them, as asked, for this world", async () => {
    const proposed = signer.propose({ kind: 0, content: '{"name":"Ada"}' });
    say({ t: "confirm", id: last("propose").id, confirm: C1, what: "sign", title: "Change your profile", words: ["Name: Ada"] });
    vi.advanceTimersByTime(VR_CONFIRM.guardMs);
    signer.confirm(true);
    // Signed by someone else: not believed.
    const wrong = finalizeEvent({ kind: 0, created_at: Math.floor(Date.now() / 1000), tags: [["nswp:world", WORLD]], content: '{"name":"Ada"}' }, key(9));
    say({ t: "signed", id: last("confirmed").id, event: wrong });
    expect(await proposed).toBeNull();
  });

  it("turns off at once from the visitor's press, and tells the signer", () => {
    signer.vrOff();
    expect(signer.vr).toEqual([]);
    expect(last("vrOff")).toBeTruthy();
  });

  it("opens the phone's page to make the guest an account, only for a guest", () => {
    expect(signer.createFromPhone().opened).toBe(false);
    say({ t: "state", unlocked: true, pubkey: me, guest: true });
    const made = signer.createFromPhone();
    expect(made.opened).toBe(true);
    expect(opened).toHaveBeenCalledWith(`${SIGN_IN}/headset/#create`, "bitlogin-headset", "popup");
  });
});
