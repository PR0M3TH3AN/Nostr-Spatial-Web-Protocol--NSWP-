import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fileHash, getPublicKey, signerMessage } from "@nswp/core";
import { allowOwnFilesWords, OWN_FILES_WAIT } from "../src/own-files.js";

/** A site's own folder (`WorldSigner.own`), against a stand-in for the signer: a frame that keeps what it was sent, and is made to answer. */
const SIGN_IN = "https://signin.example";
const [me, other] = ["one", "two"].map((w) => getPublicKey(sha256(utf8ToBytes(`nswp own files test key ${w}`)))) as [string, string];
type Sent = { t: string; id: string; more?: string[]; file?: string; bytes?: Uint8Array; base?: string; uses?: string[] };
let hear: (e: { source: unknown; origin: string; data: unknown }) => void = () => {};
let frameWindow: { postMessage: ReturnType<typeof vi.fn> };
let win: { closed: boolean; focus(): void };
let opened: ReturnType<typeof vi.fn>;
let signer: import("../src/signer.js").WorldSigner;
let inVr: typeof import("../src/in-vr.js");
const sent = (t: string) => frameWindow.postMessage.mock.calls.map((c) => c[0] as Sent).filter((m) => m.t === t);
const say = (reply: Parameters<typeof signerMessage>[0]) => hear({ source: frameWindow, origin: SIGN_IN, data: signerMessage(reply) });
const pass = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
const bytesOf = (text: string) => new TextEncoder().encode(text);
const OFFERS = ["follows", "own-files"] as const;
const state = (more: object = {}) => say({ t: "state", unlocked: true, pubkey: me, offers: [...OFFERS], more: ["own-files"], ...more });
const saved = (id: string, bytes: Uint8Array, more: object = {}) => say({ t: "own-saved", id, file: "v1", sha256: fileHash(bytes), size: bytes.length, at: 9, listed: true, servers: ["files.example"], ...more });
const world = (bytes: Uint8Array | Promise<Uint8Array>, more: object = {}) => ({ key: "10a1b2c3d4e5f60718293a4b", name: "Palm Bay", bytes, type: "application/gzip", ...more });

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers();
  frameWindow = { postMessage: vi.fn() };
  win = { closed: false, focus() {} };
  opened = vi.fn(() => win);
  const frame = { contentWindow: frameWindow, style: {}, setAttribute: () => {}, addEventListener: () => {}, remove: () => {} };
  const self = { open: opened } as unknown as Window & { parent: unknown };
  self.parent = self;
  vi.stubGlobal("window", self);
  vi.stubGlobal("document", { createElement: () => frame, body: { append: () => {} } });
  vi.stubGlobal("location", { origin: "https://world.example", search: "", pathname: "/" });
  vi.stubGlobal("addEventListener", (type: string, fn: typeof hear) => void (type === "message" && (hear = fn)));
  vi.stubGlobal("removeEventListener", () => {});
  inVr = await import("../src/in-vr.js");
  const { createWorldSigner } = await import("../src/signer.js");
  signer = createWorldSigner({ at: { signer: `${SIGN_IN}/signer/`, window: `${SIGN_IN}/connect/` } } as Parameters<typeof createWorldSigner>[0]);
  await pass();
  say({ t: "ready" });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("whether it is here", () => {
  it("only where the signer says so, and never for a guest or a headset's own key", () => {
    state();
    expect([!!signer.own, signer.own!.allowed]).toEqual([true, true]);
    state({ more: [] });
    expect(signer.own!.allowed).toBe(false);
    state({ guest: true });
    expect(signer.own).toBeNull();
    state({ device: true });
    expect(signer.own).toBeNull();
    state({ offers: ["follows"] });
    expect(signer.own).toBeNull();
  });

  it("a site says once that it uses one, before the sign-in, and only to a signer that has the line", () => {
    const asks = () => sent("want").filter((m) => m.more);
    signer.useOwnFiles({ name: "the Forge" });
    expect(signer.want(["own-files"])).toBe(false);
    say({ t: "state", unlocked: false });
    say({ t: "state", unlocked: false, offers: ["follows"] });
    expect(asks()).toEqual([]);
    say({ t: "state", unlocked: false, offers: [...OFFERS] });
    say({ t: "state", unlocked: false, offers: [...OFFERS] });
    expect(asks().map((m) => m.more)).toEqual([["own-files"]]);
    expect(opened).not.toHaveBeenCalled();
  });
});

describe("keeping a version", () => {
  it("is asked with what it came from, tells its steps, and hands on what the signer says", async () => {
    state();
    const bytes = bytesOf("a world");
    const steps: string[] = [];
    const done = signer.own!.put(world(bytes, { uses: ["v0"], base: "v0", onStep: (s: string) => steps.push(s) }));
    await pass();
    const [m] = sent("own-put");
    expect(m).toMatchObject({ key: "10a1b2c3d4e5f60718293a4b", name: "Palm Bay", uses: ["v0"], base: "v0", bytes });
    expect(Object.keys(m!)).not.toContain("onStep");
    // A slow line: as long as a word comes now and then, it is waited for.
    for (const step of ["sending", "checking", "sending", "checking", "listing"] as const) {
      say({ t: "own-saving", id: m!.id, step });
      await pass(100_000);
    }
    saved(m!.id, bytes, { today: { used: 3, of: 60 }, listed: false });
    expect(await done).toEqual({ is: "saved", file: "v1", sha256: fileHash(bytes), size: 7, at: 9, listed: false, servers: ["files.example"], today: { used: 3, of: 60 } });
    // Back to "sending": the next server on their list.
    expect(steps).toEqual(["sending", "checking", "sending", "checking", "listing"]);
    expect(opened).not.toHaveBeenCalled();
  });

  it("what isn't known is never said to be a no: silence, a stop halfway, `unclear`, a new frame, other bytes", async () => {
    state();
    const bytes = bytesOf("a world");
    const one = async (then: (id: string) => unknown) => {
      const done = signer.own!.put(world(bytes));
      await pass();
      await then(sent("own-put").at(-1)!.id);
      return done;
    };
    const unknown = { is: "unknown" };
    expect(await one(() => pass(OWN_FILES_WAIT.firstMs + 1))).toEqual(unknown);
    expect(await one(async (id) => (say({ t: "own-saving", id, step: "sending" }), await pass(OWN_FILES_WAIT.wordMs + 1)))).toEqual(unknown);
    expect(await one((id) => say({ t: "refused", id, why: "unclear" }))).toEqual(unknown);
    expect(await one((id) => saved(id, bytesOf("another")))).toEqual(unknown);
    expect(await one(() => say({ t: "ready" }))).toEqual(unknown);
  });

  it("a no comes with its reason, and `newer` is handed on and never answered by the kit", async () => {
    state();
    for (const [why, more] of [["newer", { files: ["v9"] }], ["missing", { files: ["v0"] }], ["full", { room: { used: 25, of: 25 } }], ["too-many-today", { after: 60 }]] as const) {
      const done = signer.own!.put(world(bytesOf("w"), { base: "v0" }));
      await pass();
      say({ t: "refused", id: sent("own-put").at(-1)!.id, why, ...more } as never);
      expect(await done).toEqual({ is: "refused", why, ...more });
    }
    expect(sent("own-put")).toHaveLength(4);
    expect(await signer.own!.put(world(bytesOf("w"), { uses: ["not an id"] }))).toEqual({ is: "refused", why: "not-sound" });
    expect(await signer.own!.put(world(Promise.reject(new Error("packing failed"))))).toEqual({ is: "refused", why: "not-sound" });
  });

  it("one at a time, and never into another person's folder", async () => {
    state();
    const first = signer.own!.put(world(bytesOf("1")));
    const second = signer.own!.put(world(bytesOf("2")));
    const third = signer.own!.put(world(bytesOf("3")));
    await pass();
    expect(sent("own-put")).toHaveLength(1);
    saved(sent("own-put")[0]!.id, bytesOf("1"));
    // The next one's fingerprint is made outside the page's clock, and takes as long as it takes on a busy machine.
    await vi.waitFor(() => expect(sent("own-put")).toHaveLength(2), { timeout: 4000 });
    state({ pubkey: other });
    expect([(await first).is, await second, await third]).toEqual(["saved", { is: "unknown" }, { is: "refused", why: "signed-out" }]);
    expect(sent("own-put")).toHaveLength(2);
  });
});

describe("their yes", () => {
  it("a save by itself never asks: nothing is sent, and no window opens", async () => {
    state({ more: [] });
    expect(await signer.own!.put(world(bytesOf("w")))).toEqual({ is: "refused", why: "not-allowed" });
    say({ t: "state", unlocked: false, offers: [...OFFERS] });
    expect(await signer.own!.put(world(bytesOf("w")))).toEqual({ is: "refused", why: "signed-out" });
    expect([opened.mock.calls.length, sent("own-put").length]).toEqual([0, 0]);
  });

  it("a press on Save asks in the press itself, and the save goes on by itself after the yes", async () => {
    state({ more: [] });
    const bytes = bytesOf("w");
    let packed = (_: Uint8Array) => {};
    const done = signer.own!.put(world(new Promise<Uint8Array>((ok) => (packed = ok)), { ask: true }));
    expect(opened).toHaveBeenCalledTimes(1);
    expect(sent("want").at(-1)!.more).toEqual(["own-files"]);
    state();
    packed(bytes);
    await pass();
    saved(sent("own-put")[0]!.id, bytes);
    expect((await done).is).toBe("saved");
    expect(opened).toHaveBeenCalledTimes(1);
  });

  it("a no is said at once, also as its window goes, and later saves don't ask again; a button does", async () => {
    state({ more: [] });
    const done = signer.own!.put(world(bytesOf("w"), { ask: true }));
    win.closed = true;
    say({ t: "refused", id: sent("want").at(-1)!.id, why: "declined" });
    await pass();
    expect(await done).toEqual({ is: "refused", why: "not-allowed" });
    expect(await signer.own!.put(world(bytesOf("w"), { ask: true }))).toEqual({ is: "refused", why: "not-allowed" });
    expect(opened).toHaveBeenCalledTimes(1);
    win.closed = false;
    const again = signer.own!.ask();
    expect(opened).toHaveBeenCalledTimes(2);
    win.closed = true;
    await pass(1700);
    // The signer says it a moment after its page has gone.
    state();
    expect(await again).toEqual({ is: "done" });
    opened.mockReturnValue(null as never);
    state({ more: [] });
    expect(await signer.own!.ask()).toEqual({ is: "refused", why: "no-window" });
  });

  it("a window that goes with no word of theirs is nobody's no: nothing was sent, and the next save asks again", async () => {
    state({ more: [] });
    const save = () => signer.own!.put(world(bytesOf("w"), { ask: true }));
    const ends = [
      async () => ((win.closed = true), pass(1600 + OWN_FILES_WAIT.graceMs + 1)),
      // Its time ran out there, or their yes couldn't be kept.
      async () => (say({ t: "refused", id: sent("want").at(-1)!.id }), pass()),
      async () => pass(OWN_FILES_WAIT.yesMs + 1),
    ];
    for (const [i, end] of ends.entries()) {
      win.closed = false;
      const done = save();
      expect(opened).toHaveBeenCalledTimes(i + 1);
      await end();
      expect(await done).toEqual({ is: "refused", why: "unanswered" });
    }
    // A save by itself never asks, after that neither.
    expect(await signer.own!.put(world(bytesOf("w")))).toEqual({ is: "refused", why: "not-allowed" });
    expect(opened).toHaveBeenCalledTimes(ends.length);
    // Nor is it one that the browser let no window open.
    const shows = opened.getMockImplementation()!;
    opened.mockImplementation(() => null as never);
    expect(await save()).toEqual({ is: "refused", why: "no-window" });
    opened.mockImplementation(shows);
    expect(sent("own-put")).toEqual([]);
    win.closed = false;
    const last = save();
    expect(opened).toHaveBeenCalledTimes(ends.length + 2);
    state();
    await pass();
    saved(sent("own-put")[0]!.id, bytesOf("w"));
    expect((await last).is).toBe("saved");
  });

  it("the signer keeps a question after its window went, under its first id: how that one ends is how the next asking ends", async () => {
    state({ more: [] });
    const save = () => signer.own!.put(world(bytesOf("w"), { ask: true }));
    const unanswered = async () => {
      win.closed = false;
      const done = save();
      const { id } = sent("want").at(-1)!;
      win.closed = true;
      await pass(1600 + OWN_FILES_WAIT.graceMs + 1);
      expect(await done).toEqual({ is: "refused", why: "unanswered" });
      win.closed = false;
      return id;
    };
    // Its time is over there while it is on screen again.
    let first = await unanswered();
    let again = save();
    say({ t: "refused", id: first });
    expect(await again).toEqual({ is: "refused", why: "unanswered" });
    // Not put to them this time: the one before still stands there.
    first = await unanswered();
    again = save();
    say({ t: "refused", id: sent("want").at(-1)!.id, why: "slow" });
    expect(await again).toEqual({ is: "refused", why: "slow" });
    // Their no to it.
    again = save();
    say({ t: "refused", id: first, why: "declined" });
    expect(await again).toEqual({ is: "refused", why: "not-allowed" });
    const windows = opened.mock.calls.length;
    expect(await save()).toEqual({ is: "refused", why: "not-allowed" });
    expect(opened).toHaveBeenCalledTimes(windows);
  });

  it("a no that comes when nobody waits for it any more counts for this visit too; one to something else doesn't", async () => {
    state({ more: [] });
    const save = () => signer.own!.put(world(bytesOf("w"), { ask: true }));
    const done = save();
    const { id } = sent("want").at(-1)!;
    win.closed = true;
    await pass(1600 + OWN_FILES_WAIT.graceMs + 1);
    expect(await done).toEqual({ is: "refused", why: "unanswered" });
    say({ t: "refused", id: "another", why: "declined" });
    say({ t: "refused", id, why: "declined" });
    expect(await save()).toEqual({ is: "refused", why: "not-allowed" });
    expect(opened).toHaveBeenCalledTimes(1);
  });

  it("a window that says from the start that it is closed may be drawn by the browser: the question stands, and their yes counts", async () => {
    state({ more: [] });
    opened.mockImplementation(() => (win = { closed: true, focus() {} }));
    let said: unknown = null;
    const asked = signer.own!.ask().then((how) => (said = how));
    await pass(30_000);
    expect(said).toBeNull();
    state();
    await asked;
    expect(said).toEqual({ is: "done" });
  });

  it("a yes given with the sign-in, or in a window that has gone, may come late: it is looked for, for a minute and no longer", async () => {
    const looks = () => sent("state").length;
    const whole = OWN_FILES_WAIT.looksMs.at(-1)! + 1000;
    // A visitor who comes back signed in was asked nothing just now, and neither was one whose site uses no folder.
    state({ more: [] });
    let before = looks();
    await pass(whole);
    expect(looks()).toBe(before);
    signer.useOwnFiles({ name: "the Forge" });
    say({ t: "state", unlocked: false, offers: [...OFFERS] });
    state({ guest: true, more: [] });
    before = looks();
    await pass(whole);
    expect(looks()).toBe(before);
    // As themselves, from a phone or a window: each look is answered with how it stands so far.
    state({ guest: false, more: [] });
    await pass(OWN_FILES_WAIT.looksMs[1]!);
    expect(looks()).toBe(before + 2);
    state({ more: [] });
    await pass(whole);
    expect(looks()).toBe(before + OWN_FILES_WAIT.looksMs.length);
    // Once it is there, and once they have signed out, nothing more is asked.
    for (const end of [() => state(), () => say({ t: "state", unlocked: false, offers: [...OFFERS] })]) {
      say({ t: "state", unlocked: false, offers: [...OFFERS] });
      state({ more: [] });
      end();
      before = looks();
      await pass(whole);
      expect(looks()).toBe(before);
    }
    // The window has gone, and the site was told that nobody answered: the yes is still heard when it comes.
    state({ more: [] });
    await pass(whole);
    const done = signer.own!.ask();
    win.closed = true;
    await pass(1600 + OWN_FILES_WAIT.graceMs + 1);
    expect(await done).toEqual({ is: "refused", why: "unanswered" });
    before = looks();
    await pass(whole);
    expect(looks()).toBe(before + OWN_FILES_WAIT.looksMs.length);
  });

  it("a question that wasn't put is waited for by nobody: another one stands there, or it was asked too often", async () => {
    state({ more: [] });
    for (const [why, words] of [["open", "Finish the payment that's open first."], ["slow", ""]] as const) {
      const done = signer.own!.ask();
      const { id } = sent("want").at(-1)!;
      say({ t: "refused", id, why, ...(words ? { words } : {}) });
      state({ more: [], id });
      await pass();
      expect(await done).toEqual({ is: "refused", why, ...(words ? { words } : {}) });
    }
    // The next press asks again.
    const again = signer.own!.ask();
    expect(opened).toHaveBeenCalledTimes(3);
    state();
    expect(await again).toEqual({ is: "done" });
  });

  it("while another question stands on the page, that one comes to the front, and the page isn't loaded again", async () => {
    state({ more: [] });
    const focus = vi.fn();
    opened.mockImplementation(() => (win = { closed: false, focus }));
    let [shown, asked] = [0, sent("want").length];
    const held = async (t: string) => {
      await pass();
      const { id } = sent(t).at(-1)!;
      say({ t: "asking", id });
      focus.mockClear();
      expect(await signer.own!.ask()).toEqual({ is: "refused", why: "open", words: "Answer the question that's open first." });
      expect([opened.mock.calls.length, sent("want").length, focus.mock.calls.length]).toEqual([++shown, asked, 1]);
      return id;
    };
    // Its page closed: nothing stands there.
    void signer.propose({ kind: 0, tags: [], content: "{}" });
    await held("propose");
    win.closed = true;
    const first = signer.own!.ask();
    expect([opened.mock.calls.length, sent("want").length]).toEqual([++shown, ++asked]);
    win.closed = true;
    await pass(1600 + OWN_FILES_WAIT.graceMs + 1);
    expect(await first).toEqual({ is: "refused", why: "unanswered" });
    // A note of theirs, and answered.
    void signer.sign({ kind: 1, tags: [], content: "Hello", created_at: 1 } as never);
    say({ t: "refused", id: await held("sign") });
    void signer.own!.ask();
    expect([opened.mock.calls.length, sent("want").length]).toEqual([++shown, ++asked]);
  });

  it("in VR it asks nothing where no window can be seen, says the way once, and asks where one can", async () => {
    signer.useOwnFiles({ name: "the Forge", saves: "worlds" });
    state({ more: [] });
    inVr.sayWhetherInVr(() => true);
    const words = allowOwnFilesWords("the Forge", "worlds");
    expect(words).toBe("Allow the Forge to save worlds in your files, on your phone or outside VR. It sees only the files it made.");
    expect(allowOwnFilesWords("")).toBe("Allow this world to save its work in your files, on your phone or outside VR. It sees only the files it made.");
    expect(signer.own!.canAsk).toBe(false);
    // A press looks first whether they have allowed it since, on their phone say: a moment, and then the way is said.
    // The first is told soon. After that they may come from the phone, and a signer keeps a no for a few seconds: it is asked twice.
    const pressed = async (press: () => Promise<unknown>, first = false) => {
      const before = sent("state").length;
      const said = press();
      expect(sent("state").length).toBe(before + 1);
      await pass((first ? OWN_FILES_WAIT.graceMs : OWN_FILES_WAIT.phoneMs) + 1);
      expect(sent("state").length).toBe(before + (first ? 1 : 2));
      return said;
    };
    expect(await pressed(() => signer.own!.put(world(bytesOf("w"), { ask: true })), true)).toEqual({ is: "refused", why: "in-headset", words });
    expect(await pressed(() => signer.own!.put(world(bytesOf("w"), { ask: true })))).toEqual({ is: "refused", why: "in-headset" });
    expect(await pressed(() => signer.own!.ask())).toEqual({ is: "refused", why: "in-headset", words });
    // They were told the way, and may be on it: looked for by itself for a while.
    const before = sent("state").length;
    await pass(OWN_FILES_WAIT.looksMs.at(-1)! + 1);
    expect(sent("state").length).toBe(before + OWN_FILES_WAIT.looksMs.length);
    // Allowed on the phone after that: the next press on Save finds it, and is the one that saves.
    const found = signer.own!.put(world(bytesOf("v"), { ask: true }));
    state();
    await pass();
    saved(sent("own-put")[0]!.id, bytesOf("v"));
    expect((await found).is).toBe("saved");
    state({ more: [] });
    expect(opened).not.toHaveBeenCalled();
    // Allowed on the phone: a save in VR, and no question.
    state();
    const done = signer.own!.put(world(bytesOf("w"), { ask: true }));
    await pass();
    saved(sent("own-put")[1]!.id, bytesOf("w"));
    expect((await done).is).toBe("saved");
    state({ more: [] });
    vi.stubGlobal("nswp", { can: (what: string) => what === "windows" });
    expect(signer.own!.canAsk).toBe(true);
    void signer.own!.ask();
    expect(opened).toHaveBeenCalledTimes(1);
  });

  it("taken back while the page is open: told, and the next save is a no", async () => {
    state();
    const told = vi.fn();
    signer.onChange(told);
    const done = signer.own!.put(world(bytesOf("w")));
    await pass();
    const { id } = sent("own-put")[0]!;
    frameWindow.postMessage.mockClear();
    say({ t: "refused", id, why: "not-allowed" });
    expect(await done).toEqual({ is: "refused", why: "not-allowed" });
    expect(sent("state")).toHaveLength(1);
    state({ more: [] });
    expect(told).toHaveBeenCalled();
    expect(signer.own!.allowed).toBe(false);
  });
});

describe("what is there", () => {
  it("a browser that can't work out a hash aside works it out all the same", async () => {
    state();
    vi.stubGlobal("crypto", {});
    const done = signer.own!.put(world(bytesOf("w")));
    await pass();
    saved(sent("own-put")[0]!.id, bytesOf("w"));
    expect(await done).toMatchObject({ is: "saved", sha256: fileHash(bytesOf("w")) });
  });

  const listed = { file: "v1", sha256: fileHash(bytesOf("w")), size: 1, at: 9, listed: true, base: "v0" };
  it("worlds, one world's versions, and a file held to what the list said of it", async () => {
    state();
    const own = signer.own!;
    const worlds = own.list();
    say({ t: "own-worlds", id: sent("own-list")[0]!.id, worlds: [{ key: "10a1b2c3d4e5f60718293a4b", name: "Palm Bay", versions: 1, size: 1, at: 9 }] });
    expect(await worlds).toEqual({ is: "done", worlds: [{ key: "10a1b2c3d4e5f60718293a4b", name: "Palm Bay", versions: 1, size: 1, at: 9 }] });
    const versions = own.list("10a1b2c3d4e5f60718293a4b");
    say({ t: "own-versions", id: sent("own-list")[1]!.id, key: "10a1b2c3d4e5f60718293a4b", name: "Palm Bay", versions: [listed], newest: "v1", today: { used: 1, of: 60 } });
    expect(await versions).toEqual({ is: "done", key: "10a1b2c3d4e5f60718293a4b", name: "Palm Bay", versions: [listed], newest: "v1", today: { used: 1, of: 60 } });
    for (const [text, is] of [["w", "done"], ["x", "refused"]] as const) {
      const got = own.get("v1");
      await pass();
      say({ t: "file", id: sent("own-get").at(-1)!.id, name: "Palm Bay", type: "application/gzip", bytes: bytesOf(text) });
      expect(await got).toMatchObject(is === "done" ? { is, bytes: bytesOf("w") } : { is, why: "not-these-bytes" });
    }
  });

  it("fetches six files at once, and the rest as those come in", async () => {
    state();
    const all = Array.from({ length: 9 }, (_, i) => signer.own!.get(`f${i}`));
    await pass();
    expect(sent("own-get")).toHaveLength(6);
    say({ t: "refused", id: sent("own-get")[0]!.id, why: "not-found" });
    await pass();
    expect(sent("own-get")).toHaveLength(7);
    for (let i = 1; i < 9; i++) {
      say({ t: "file", id: sent("own-get")[i]!.id, name: "f", type: "a/b", bytes: bytesOf("w") });
      await pass();
    }
    expect((await Promise.all(all)).map((r) => r.is)).toEqual(["refused", ...Array.from({ length: 8 }, () => "done")]);
  });

  it("a name, no name, and the bin", async () => {
    state();
    const own = signer.own!;
    const named = own.rename("v1", "Before the flood");
    say({ t: "own-done", id: sent("own-name")[0]!.id, file: "v1" });
    expect(await named).toEqual({ is: "done", file: "v1" });
    void own.rename("v1", "");
    expect(sent("own-name")[1]).toMatchObject({ name: "" });
    const gone = own.remove("v1");
    say({ t: "own-done", id: sent("own-remove")[0]!.id, file: "v2" });
    expect(await gone).toEqual({ is: "unknown" });
    const slow = own.remove("v1");
    await pass(59_000);
    say({ t: "own-done", id: sent("own-remove")[1]!.id, file: "v1" });
    expect(await slow).toEqual({ is: "done", file: "v1" });
    expect(await own.remove("a b")).toEqual({ is: "refused", why: "not-sound" });
  });
});
