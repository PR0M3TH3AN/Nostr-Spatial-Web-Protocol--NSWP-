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

  it("tells whoever drew it how a question they said yes to ended: done, not done, or nothing heard", async () => {
    const how: unknown[] = [];
    signer.onAnswered!((a) => how.push(a));
    const asks = (what: string) => {
      const done = what === "take" ? signer.walletTake(`cashuB${"a".repeat(40)}`) : signer.saveFile({ name: "a.txt", type: "text/plain", bytes: new Uint8Array([1]) } as never);
      const asked = last(what === "take" ? "walletTake" : "file-save");
      say({ t: "confirm", id: asked.id, confirm: C1, what, sats: 21 });
      vi.advanceTimersByTime(VR_CONFIRM.guardMs);
      expect(signer.confirm(true)).toBe(true);
      return { done, id: last("confirmed").id };
    };
    say({ t: "file-saved", id: asks("save").id, name: "a.txt", size: 1, private: true });
    say({ t: "refused", id: asks("save").id, words: "Your files are full." });
    say({ t: "refused", id: asks("take").id });
    say({ t: "refused", id: asks("take").id, words: "That token was taken already." });
    asks("save");
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(how).toEqual([["done", ""], ["refused", "Your files are full."], ["unheard", ""], ["refused", "That token was taken already."], ["unheard", ""]].map(([is, words]) => ({ confirm: C1, is, words })));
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

  it("answers an Allow as one of the accounts it offered, by number, and a no without one", () => {
    void signer.saveFile({ name: "a.txt", type: "text/plain", bytes: new Uint8Array([1]) } as never);
    say({ t: "confirm", id: last("file-save").id, confirm: C1, what: "allow", site: "https://museum.example", lines: [{ group: "Read", words: "Read your profile" }], accounts: [{ n: 3, name: "Ada", short: "npub1ada…" }] });
    expect(signer.confirming).toMatchObject({ what: "allow", allows: [{ group: "Read", words: "Read your profile", sensitive: false }], chosen: 3 });
    vi.advanceTimersByTime(VR_CONFIRM.guardMs);
    expect(signer.confirm(true)).toBe(false);
    expect(signer.confirm(true, undefined, 4)).toBe(false);
    expect(signer.confirm(true, undefined, 3)).toBe(true);
    expect(last("confirmed")).toMatchObject({ confirm: C1, yes: true, answer: "allow", account: 3 });
    void signer.saveFile({ name: "b.txt", type: "text/plain", bytes: new Uint8Array([1]) } as never);
    say({ t: "confirm", id: last("file-save").id, confirm: "cd".repeat(12), what: "allow", site: "https://museum.example", accounts: [{ n: 3, name: "Ada" }] });
    expect(signer.confirm(false, undefined, 3)).toBe(true);
    expect(last("confirmed")).toMatchObject({ yes: false, answer: "no", account: 3 });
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

  it("opens BitLogin's own window to secure the guest that opened it (#secure), only for a guest", () => {
    expect(signer.secureInWindow()).toBe(false);
    expect(opened).not.toHaveBeenCalled();
    say({ t: "state", unlocked: true, pubkey: getPublicKey(key(2)), guest: true });
    expect(signer.secureInWindow()).toBe(true);
    expect(opened).toHaveBeenCalledWith(`${SIGN_IN}/connect/#secure`, "nswp-connect", "popup,width=460,height=660");
  });

  describe("signing in counts as busy (signingIn; docs/backlog/phone-sign-in-reliable.md)", () => {
    const windowOpened = () => opened.mock.results.at(-1)?.value as { closed: boolean };

    it("from the phone: from the press until they are signed in as an account, and marked for the page", async () => {
      const { signingIn } = await import("../src/signing-in.js");
      say({ t: "state", unlocked: false });
      expect([signer.signingIn, signingIn()]).toEqual([false, false]);
      expect(signer.signInFromPhone().opened).toBe(true);
      expect([signer.signingIn, signingIn()]).toEqual([true, true]);
      // A minute on the phone, the window still open: still signing in.
      await vi.advanceTimersByTimeAsync(60_000);
      expect(signer.signingIn).toBe(true);
      say({ t: "state", unlocked: true, pubkey: me, name: "Test Person", guest: false });
      expect([signer.signingIn, signingIn()]).toEqual([false, false]);
    });

    it("in the sign-in window: ends a few seconds after it is shut without signing in, and not sooner", async () => {
      const { signingIn } = await import("../src/signing-in.js");
      say({ t: "state", unlocked: false });
      expect(signer.unlock()).toBe(true);
      expect(signingIn()).toBe(true);
      await vi.advanceTimersByTimeAsync(1000);
      windowOpened().closed = true;
      await vi.advanceTimersByTimeAsync(400 + 2500);
      expect(signer.signingIn).toBe(true);
      await vi.advanceTimersByTimeAsync(600);
      expect([signer.signingIn, signingIn()]).toEqual([false, false]);
    });

    it("a guest securing their account: still a guest is still signing in; five minutes at the most", async () => {
      say({ t: "state", unlocked: true, pubkey: getPublicKey(key(2)), guest: true });
      expect(signer.secureInWindow()).toBe(true);
      say({ t: "state", unlocked: true, pubkey: getPublicKey(key(2)), guest: true });
      expect(signer.signingIn).toBe(true);
      await vi.advanceTimersByTimeAsync(5 * 60_000);
      expect(signer.signingIn).toBe(false);
    });

    it("a press that opened nothing is no signing in; nor is a signer let go", async () => {
      const { signingIn } = await import("../src/signing-in.js");
      say({ t: "state", unlocked: false });
      opened.mockReturnValueOnce(null);
      expect(signer.unlock()).toBe(false);
      expect(signer.signingIn).toBe(false);
      expect(signer.signInFromPhone().opened).toBe(true);
      vi.stubGlobal("removeEventListener", () => {});
      signer.dispose();
      expect([signer.signingIn, signingIn()]).toEqual([false, false]);
    });
  });

  describe("signing in from the phone (signInFromPhone)", () => {
    /** Its window, closed by the visitor after pairing (or not), and the signer's answer to "how do you stand?". */
    const closeAfter = async (win: { closed: boolean }, answer: Record<string, unknown>) => {
      win.closed = true;
      await vi.advanceTimersByTimeAsync(400);
      expect(last("state")).toBeTruthy();
      say({ t: "state", ...answer });
      await vi.advanceTimersByTimeAsync(1500);
    };
    const windowOpened = () => opened.mock.results.at(-1)?.value as { closed: boolean };

    it("opens nothing where no signer has answered yet", async () => {
      const { createWorldSigner } = await import("../src/signer.js");
      const fresh = createWorldSigner({ at: { signer: `${SIGN_IN}/signer/`, window: `${SIGN_IN}/connect/` } } as Parameters<typeof createWorldSigner>[0]);
      expect(fresh.state).toBe("none");
      const phone = fresh.signInFromPhone();
      expect(phone.opened).toBe(false);
      expect(await phone.done).toBe(false);
      expect(opened).not.toHaveBeenCalled();
    });

    it("opens nothing for someone signed in already as an account", async () => {
      const phone = signer.signInFromPhone();
      expect([phone.opened, await phone.done]).toEqual([false, false]);
      expect(opened).not.toHaveBeenCalled();
    });

    it("opens the phone's page for someone signed out, and is done once they are signed in", async () => {
      say({ t: "state", unlocked: false });
      expect(signer.state).toBe("locked");
      const phone = signer.signInFromPhone();
      expect(phone.opened).toBe(true);
      expect(opened).toHaveBeenCalledWith(`${SIGN_IN}/headset/`, "bitlogin-headset", "popup");
      await closeAfter(windowOpened(), { unlocked: true, pubkey: me, name: "Test Person" });
      expect(await phone.done).toBe(true);
    });

    it("opens it for a guest too, and is done only once their real account has taken the guest's place", async () => {
      const guestKey = getPublicKey(key(2));
      say({ t: "state", unlocked: true, pubkey: guestKey, guest: true });
      const first = signer.signInFromPhone();
      expect(first.opened).toBe(true);
      expect(opened).toHaveBeenCalledWith(`${SIGN_IN}/headset/`, "bitlogin-headset", "popup");
      // Closed without pairing: still the guest, so not signed in as an account.
      await closeAfter(windowOpened(), { unlocked: true, pubkey: guestKey, guest: true });
      expect(await first.done).toBe(false);
      // Paired: the real account.
      const second = signer.signInFromPhone();
      expect(second.opened).toBe(true);
      await closeAfter(windowOpened(), { unlocked: true, pubkey: me, name: "Test Person", guest: false });
      expect(await second.done).toBe(true);
      expect([signer.pubkey, signer.guest]).toEqual([me, false]);
    });
  });

  it("reads the wallet, makes an invoice and claims it, and pays and takes only after BitLogin's question", async () => {
    const state = signer.walletState();
    say({ t: "wallet-state", id: last("walletState").id, balance: 1200, mints: [{ mint: "https://mint.example", sats: 1200 }] });
    expect(await state).toEqual({ balance: 1200, mints: [{ mint: "https://mint.example", sats: 1200 }] });
    const invoice = signer.walletReceive(100);
    expect(last("walletReceive")).toMatchObject({ sats: 100 });
    say({ t: "invoice", id: last("walletReceive").id, invoice: "lnbc1u1pexample", quote: "q1", sats: 100 });
    expect(await invoice).toEqual({ invoice: "lnbc1u1pexample", quote: "q1", sats: 100 });
    const claimed = signer.walletClaim("q1");
    say({ t: "wallet-state", id: last("walletClaim").id, balance: 1300, mints: [], claimed: true });
    expect(await claimed).toMatchObject({ balance: 1300, claimed: true });
    // Paying: a question first, and the payment only at the press.
    const paid = signer.walletSend("lightning:LNBC10N1PEXAMPLE");
    expect(last("walletSend")).toMatchObject({ invoice: "lnbc10n1pexample" });
    say({ t: "confirm", id: last("walletSend").id, confirm: C1, what: "pay", sats: 1, fee: 1 });
    expect(signer.confirming).toMatchObject({ what: "pay", sats: 1 });
    vi.advanceTimersByTime(VR_CONFIRM.guardMs);
    signer.confirm(true);
    say({ t: "paid", id: last("confirmed").id, preimage: "ab".repeat(32) });
    expect(await paid).toEqual({ preimage: "ab".repeat(32) });
    // Nothing was paid for certain: a No, or the question let go by. Ended by their signer without saying why, it isn't.
    const put = () => {
      const answer = signer.walletSendAnswer("lnbc10n1pexample");
      say({ t: "confirm", id: last("walletSend").id, confirm: C1, what: "pay", sats: 1, fee: 1 });
      vi.advanceTimersByTime(VR_CONFIRM.guardMs);
      return answer;
    };
    const no = put();
    signer.confirm(false);
    say({ t: "refused", id: last("confirmed").id });
    expect(await no).toEqual({ is: "declined" });
    const byOurs = put();
    vi.advanceTimersByTime(VR_CONFIRM.withinMs);
    expect(await byOurs).toEqual({ is: "declined" });
    const byTheirs = put();
    say({ t: "refused", id: last("walletSend").id });
    expect(await byTheirs).toEqual({ is: "refused", words: null });
    // Pressed yes, and nothing heard: it may have been paid.
    const unheard = put();
    signer.confirm(true);
    vi.advanceTimersByTime(5 * 60_000);
    expect(await unheard).toEqual({ is: "unanswered" });
    // A token that isn't one is never sent.
    expect(await signer.walletTake("not a token")).toBeNull();
    expect(sentTo().filter((m) => m.t === "walletTake")).toEqual([]);
  });

  it("lists the files, opens one, and saves one only after BitLogin's question", async () => {
    const listed = signer.filesList();
    say({ t: "files", id: last("filesList").id, files: [{ id: "f1", name: "a.txt", size: 5, type: "text/plain", private: true, folder: "" }, { id: "../bad", name: "x", size: 1 }] });
    expect(await listed).toEqual([{ id: "f1", name: "a.txt", size: 5, type: "text/plain", private: true, folder: "" }]);
    const opened = signer.fileOpen("f1");
    say({ t: "file", id: last("fileOpen").id, name: "a.txt", type: "text/plain", bytes: new TextEncoder().encode("hello") });
    expect(await opened).toMatchObject({ name: "a.txt", type: "text/plain" });
    expect(await signer.fileOpen("../etc")).toBeNull();
    const saved = signer.fileSave({ name: "shot.png", type: "image/png", bytes: new Uint8Array([1, 2]) });
    say({ t: "confirm", id: last("fileSave").id, confirm: C1, what: "save", name: "shot.png", size: 2, private: true });
    vi.advanceTimersByTime(VR_CONFIRM.guardMs);
    signer.confirm(true);
    say({ t: "file-saved", id: last("confirmed").id, name: "shot.png", size: 2, private: true });
    expect(await saved).toEqual({ name: "shot.png", size: 2, private: true });
  });

  it("asks nothing of the wallet or files where the visitor didn't choose them", async () => {
    say({ t: "state", unlocked: true, pubkey: me, vr: ["buy"] });
    frameWindow.postMessage.mockClear();
    expect(await signer.walletState()).toBeNull();
    expect(await signer.filesList()).toBeNull();
    expect(sentTo()).toEqual([]);
  });
});
