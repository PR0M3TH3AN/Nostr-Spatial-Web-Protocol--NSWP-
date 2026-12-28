import { sha256 } from "@noble/hashes/sha2.js";
import { bech32 } from "@scure/base";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getPublicKey, signerMessage, VR_CONFIRM } from "@nswp/core";

/**
 * A payment being answered is kept open (signer.ts, `paymentFirst`): nothing else is put to the visitor meanwhile, no
 * other page of the sign-in address is opened, and it lets go by itself. The signer is a stand-in that keeps what it
 * was sent and is made to answer. Nothing real is signed or paid.
 */
const SIGN_IN = "https://signin.example";
const FIRST = "Finish the payment that's open first.";
const me = getPublicKey(sha256(utf8ToBytes("nswp payment first test key")));
const someone = getPublicKey(sha256(utf8ToBytes("nswp payment first someone else")));
const LISTING = `30402:${"a".repeat(64)}:lantern`;
const LISTING_SOLD = `30078:${"a".repeat(64)}:lantern`;
const INVOICE = bech32.encode("lnbc400n", new Array<number>(170).fill(3), 2000);

type Signer = import("../src/signer.js").WorldSigner;
type PayAnswer = import("../src/pay-answer.js").PayAnswer;
type Sent = { t: string; id: string };
let heard: ((e: { source: unknown; origin: string; data: unknown }) => void)[] = [];
let frameWindow: { postMessage: ReturnType<typeof vi.fn> };
let win: { closed: boolean; focus: ReturnType<typeof vi.fn> };
let opened: ReturnType<typeof vi.fn>;
let signer: Signer;
let refusedWords: (otherwise: string) => string;
let lines: string[];
const sent = (t: string) => frameWindow.postMessage.mock.calls.map((c) => c[0] as Sent).filter((m) => m.t === t);
const last = (t: string) => sent(t).at(-1)!;
const from = (source: unknown, origin: string, data: unknown) => heard.forEach((fn) => fn({ source, origin, data }));
const say = (reply: Record<string, unknown>) => from(frameWindow, SIGN_IN, signerMessage(reply as Parameters<typeof signerMessage>[0]));
const unlocked = (more: Record<string, unknown> = {}) => say({ t: "state", unlocked: true, pubkey: me, name: "Test Person", ...more });

const start = async (framed?: { postMessage: () => void }) => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
  heard = [];
  lines = [];
  frameWindow = { postMessage: vi.fn() };
  opened = vi.fn(() => (win = { closed: false, focus: vi.fn() }));
  const frame = { contentWindow: frameWindow, style: {}, setAttribute: () => {}, addEventListener: () => {}, remove: () => {} };
  const self = { open: opened } as unknown as Window & { parent: unknown };
  self.parent = framed ?? self;
  vi.stubGlobal("window", self);
  vi.stubGlobal("document", { createElement: () => frame, body: { append: () => {} } });
  vi.stubGlobal("location", { origin: "https://world.example", search: "", pathname: "/" });
  vi.stubGlobal("addEventListener", (type: string, fn: (typeof heard)[number]) => void (type === "message" && heard.push(fn)));
  if (framed) {
    (await import("../src/client-frame.js")).meetClient();
    from(framed, "https://client.example", { nswp: "screen", holds: true, signIn: SIGN_IN });
  }
  ({ refusedWords } = await import("../src/refused.js"));
  const { createWorldSigner } = await import("../src/signer.js");
  signer = createWorldSigner({ at: { signer: `${SIGN_IN}/signer/`, window: `${SIGN_IN}/connect/` } } as Parameters<typeof createWorldSigner>[0]);
  signer.onRefusedWords((words) => lines.push(words));
  await vi.advanceTimersByTimeAsync(0);
  say({ t: "ready" });
  unlocked();
  frameWindow.postMessage.mockClear();
};
beforeEach(() => start());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** A tip whose page is up. */
const tipping = () => {
  const answer = signer.tipAnswer({ sats: 21 });
  const { id } = last("tip");
  say({ t: "asking", id });
  return { answer, id };
};
const drawn = (id: string, what: string) => say({ t: "confirm", id, confirm: "ab".repeat(12), what, sats: 21, title: "A lantern" });

describe("a payment being answered is kept open", () => {
  it("each of the four is kept, and is answered in its own time", async () => {
    unlocked({ vr: ["wallet", "buy"] });
    const four: [string, () => Promise<{ is: string }>][] = [
      ["pay", () => signer.payAnswer(INVOICE)],
      ["tip", () => signer.tipAnswer({ sats: 21 })],
      ["walletSend", () => signer.walletSendAnswer(INVOICE)],
      ["buy", () => signer.buyAnswer(LISTING)],
    ];
    for (const [t, ask] of four) {
      expect(signer.paymentFirst(), t).toBe(false);
      const answer = ask();
      const { id } = last(t);
      say({ t: "asking", id });
      expect(signer.paymentFirst(), t).toBe(true);
      expect(await signer.propose({ kind: 5, content: "", tags: [] }), t).toBeNull();
      say(t === "buy" ? { t: "unconfirmed", id } : { t: "paid", id });
      expect((await answer).is, t).toBe(t === "buy" ? "unconfirmed" : "paid");
      expect(signer.paymentFirst(), t).toBe(false);
    }
  });

  it("asks nothing else meanwhile: nothing is sent, the window comes to the front, and one line is said", async () => {
    const tip = tipping();
    frameWindow.postMessage.mockClear();
    const words = { is: "refused", words: FIRST };
    expect(await signer.tipAnswer({ sats: 100 })).toEqual(words);
    expect(await signer.payAnswer(INVOICE)).toEqual(words);
    expect(await signer.buyAnswer(LISTING)).toEqual(words);
    expect(await signer.wallet()).toBeNull();
    expect(refusedWords("Your sign-in said no.")).toBe(FIRST);
    expect(await signer.pickFile()).toBeNull();
    expect(await signer.saveFile({ name: "a.txt", bytes: new Uint8Array([1]) })).toBeNull();
    expect(await signer.look({ color: "#336699" } as never)).toMatchObject({ refused: null });
    expect(frameWindow.postMessage).not.toHaveBeenCalled();
    expect(opened).toHaveBeenCalledTimes(1);
    expect(win.focus).toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(0);
    expect(lines).toEqual([FIRST]);
    say({ t: "paid", id: tip.id });
    expect(await tip.answer).toMatchObject({ is: "paid" });
    // The next ask is its own: nothing is left over of the line.
    void signer.wallet();
    expect(refusedWords("Your sign-in said no.")).toBe("Your sign-in said no.");
  });

  it("opens no other page of the sign-in address: signing in, from the phone, or securing a guest", async () => {
    unlocked({ guest: true });
    const tip = tipping();
    expect(signer.unlock()).toBe(false);
    expect(signer.secureInWindow()).toBe(false);
    expect(signer.signInFromPhone().opened).toBe(false);
    expect(signer.createFromPhone().opened).toBe(false);
    expect(signer.signingIn).toBe(false);
    expect(opened).toHaveBeenCalledTimes(1);
    say({ t: "refused", id: tip.id, why: "declined" });
    expect(await tip.answer).toEqual({ is: "declined" });
    expect(signer.secureInWindow()).toBe(true);
  });

  it("a post the sign-in address wants to ask about first opens nothing over it either", async () => {
    const tip = tipping();
    const post = signer.sign({ kind: 1, content: "hello" });
    say({ t: "asking", id: last("sign").id });
    expect(await post).toBeNull();
    expect(refusedWords("Your sign-in said no.")).toBe(FIRST);
    expect(opened).toHaveBeenCalledTimes(1);
    say({ t: "paid", id: tip.id });
    expect(await tip.answer).toMatchObject({ is: "paid" });
  });

  it("once they said yes in VR there is nothing to finish: it says that a payment is on its way, until it is answered", async () => {
    unlocked({ vr: ["wallet", "buy"] });
    const ON_ITS_WAY = "A payment is still on its way. Try again in a moment.";
    const paying = signer.walletSendAnswer(INVOICE);
    const { id } = last("walletSend");
    drawn(id, "pay");
    expect(await signer.tipAnswer({ sats: 21 })).toEqual({ is: "refused", words: FIRST });
    await vi.advanceTimersByTimeAsync(1000);
    expect(signer.confirm(true)).toBe(true);
    lines.length = 0;
    expect(await signer.tipAnswer({ sats: 21 })).toEqual({ is: "refused", words: ON_ITS_WAY });
    expect(await signer.buyAnswer(LISTING)).toEqual({ is: "refused", words: ON_ITS_WAY });
    expect(refusedWords("Your sign-in said no.")).toBe(ON_ITS_WAY);
    await vi.advanceTimersByTimeAsync(0);
    expect(lines).toEqual([ON_ITS_WAY]);
    say({ t: "paid", id });
    expect((await paying).is).toBe("paid");
    expect(signer.paymentFirst()).toBe(false);
  });

  it("is free as soon as the window is closed, and still hears of the payment", async () => {
    const tip = tipping();
    win.closed = true;
    expect(signer.paymentFirst()).toBe(false);
    const wallet = signer.wallet();
    say({ t: "asking", id: last("wallet").id });
    expect(opened).toHaveBeenCalledTimes(2);
    say({ t: "paid", id: tip.id });
    expect(await tip.answer).toMatchObject({ is: "paid" });
    say({ t: "refused", id: last("wallet").id });
    expect(await wallet).toBeNull();
    // A plain no after something else was asked is read as nothing heard.
    const next = tipping();
    win.closed = true;
    void signer.wallet();
    say({ t: "refused", id: next.id });
    expect(await next.answer).toEqual({ is: "unanswered" });
  });

  it("is free when the time has run out, asked or not", async () => {
    const tip = tipping();
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(await tip.answer).toEqual({ is: "unanswered" });
    expect(signer.paymentFirst()).toBe(false);
    const silent = signer.tipAnswer({ sats: 21 });
    expect(signer.paymentFirst()).toBe(true);
    await vi.advanceTimersByTimeAsync(8000);
    expect(await silent).toEqual({ is: "unanswered" });
    expect(signer.paymentFirst()).toBe(false);
  });

  it("is free when the frame is new, when they are signed out, and when it is another account", () => {
    for (const [what, happens] of [
      ["new frame", () => say({ t: "ready" })],
      ["signed out", () => say({ t: "state", unlocked: false })],
      ["another account", () => unlocked({ pubkey: someone })],
    ] as const) {
      unlocked();
      tipping();
      // The same account said again changes nothing.
      unlocked();
      expect(signer.paymentFirst(), what).toBe(true);
      happens();
      expect(signer.paymentFirst(), what).toBe(false);
    }
  });

  it("is free where its page couldn't be shown", async () => {
    opened.mockReturnValueOnce(null);
    const tip = tipping();
    expect(await tip.answer).toEqual({ is: "declined" });
    expect(signer.paymentFirst()).toBe(false);
  });

  it("signing out is never held back", () => {
    tipping();
    signer.lock();
    expect(sent("lock")).toHaveLength(1);
  });
});

describe("\"Not now\" on the row that waits", () => {
  const rows = async () => {
    const { createRowsNow, rowsAsked } = await import("../src/ui/row-now.js");
    const made = createRowsNow(() => {});
    rowsAsked(made);
    return made;
  };
  const labels = (r: Awaited<ReturnType<typeof rows>>) => r.of("tip")?.buttons.map((b) => b.label);
  const press = async (r: Awaited<ReturnType<typeof rows>>, n: number) => {
    await vi.advanceTimersByTimeAsync(1000);
    r.press("tip", n);
  };
  it("asks the sign-in address, and never closes its window: the answer comes under the question's own id", async () => {
    const r = await rows();
    const tip = r.running("tip", null, () => {}, () => "Tip", tipping);
    expect(labels(r)).toEqual(["Don't pay", "Show it"]);
    await press(r, 0);
    expect([sent("notNow").length, labels(r)]).toEqual([1, []]);
    say({ t: "refused", id: tip.id, why: "declined" });
    say({ t: "putAway", id: last("notNow").id, how: "closed" });
    expect(await tip.answer).toEqual({ is: "declined" });
    await vi.advanceTimersByTimeAsync(700);
    expect([r.of("tip"), win.focus.mock.calls.length]).toEqual([null, 0]);
  });
  it("once a payment may have begun, it stays and is waited for", async () => {
    const r = await rows();
    const tip = r.running("tip", null, () => {}, () => "Tip", tipping);
    await press(r, 0);
    say({ t: "putAway", id: last("notNow").id, how: "paying" });
    await vi.advanceTimersByTimeAsync(60_000);
    expect([r.of("tip")?.words, labels(r)]).toEqual(["Still being checked.", ["Show it"]]);
    say({ t: "paid", id: tip.id });
    expect(await tip.answer).toMatchObject({ is: "paid" });
  });
  it("where nothing was put away, or nothing is heard, its window comes forward to be answered there", async () => {
    for (const how of ["none", null]) {
      const r = await rows();
      const tip = r.running("tip", null, () => {}, () => "Tip", tipping);
      await press(r, 0);
      if (how) say({ t: "putAway", id: last("notNow").id, how });
      await vi.advanceTimersByTimeAsync(2500);
      expect([win.focus.mock.calls.length, labels(r)]).toEqual([1, ["Show it"]]);
      say({ t: "refused", id: tip.id, why: "declined" });
      await tip.answer;
    }
  });
  it("isn't there while they sign in: nothing is asked that could be put away", async () => {
    say({ t: "state", unlocked: false });
    const r = await rows();
    r.running("tip", null, () => {}, () => "Sign in", () => signer.unlock());
    expect(labels(r)).toEqual(["Show it"]);
  });
  it("a payment is never said to have come to nothing: that isn't known", async () => {
    const tip = tipping();
    say({ t: "refused", id: tip.id, why: "failed" });
    expect(await tip.answer).toEqual({ is: "unanswered" });
  });
});

describe("a window closed with nothing said", () => {
  it("a tip: known within a second, as not known; and what is heard after all still counts", async () => {
    const tip = tipping();
    let answer: PayAnswer | null = null;
    void tip.answer.then((a) => (answer = a));
    await vi.advanceTimersByTimeAsync(20_000);
    expect(answer).toBeNull();
    win.closed = true;
    await vi.advanceTimersByTimeAsync(1000);
    expect(answer).toMatchObject({ is: "unanswered" });
    const { later } = answer as unknown as { later: Promise<PayAnswer> };
    let after: PayAnswer | null = null;
    void later.then((a) => (after = a));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(after).toBeNull();
    say({ t: "paid", id: tip.id });
    await vi.advanceTimersByTimeAsync(0);
    expect(after).toMatchObject({ is: "paid" });
  });
  it("a tip nothing more is heard of is never called unpaid", async () => {
    const tip = tipping();
    await vi.advanceTimersByTimeAsync(1200);
    win.closed = true;
    const { later } = (await Promise.all([tip.answer, vi.advanceTimersByTimeAsync(1000)]))[0] as { later: Promise<PayAnswer> };
    const [after] = await Promise.all([later, vi.advanceTimersByTimeAsync(5 * 60_000)]);
    expect(after).toEqual({ is: "unanswered" });
  });
  it("an answer on its way as the window closes is the answer", async () => {
    const tip = tipping();
    await vi.advanceTimersByTimeAsync(2000);
    win.closed = true;
    await vi.advanceTimersByTimeAsync(500);
    say({ t: "refused", id: tip.id, why: "declined" });
    expect(await tip.answer).toEqual({ is: "declined" });
  });
  it("a purchase: the same, with the money that went said by what comes later", async () => {
    const answer = signer.buyAnswer(LISTING_SOLD);
    const { id } = last("buy");
    say({ t: "asking", id });
    await vi.advanceTimersByTimeAsync(3000);
    win.closed = true;
    const [now] = await Promise.all([answer, vi.advanceTimersByTimeAsync(1000)]);
    expect(now).toMatchObject({ is: "unanswered" });
    say({ t: "unconfirmed", id, order: "order_test_0000000001" });
    expect(await (now as { later: Promise<unknown> }).later).toMatchObject({ is: "unconfirmed" });
  });
  it("a window that reads closed from the start is taken to be up, some other way", async () => {
    opened.mockImplementationOnce(() => (win = { closed: true, focus: vi.fn() }));
    const tip = tipping();
    let over = false;
    void tip.answer.then(() => (over = true));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(over).toBe(false);
    say({ t: "paid", id: tip.id });
    expect((await tip.answer).is).toBe("paid");
  });
  it("is not believed in the first second", async () => {
    const tip = tipping();
    let over = false;
    void tip.answer.then(() => (over = true));
    await vi.advanceTimersByTimeAsync(500);
    win.closed = true;
    await vi.advanceTimersByTimeAsync(450);
    win.closed = false;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(over).toBe(false);
  });
  it("anything else asked of them is over at once, with nothing done", async () => {
    const wallet = signer.wallet();
    say({ t: "asking", id: last("wallet").id });
    await vi.advanceTimersByTimeAsync(2000);
    win.closed = true;
    expect((await Promise.all([wallet, vi.advanceTimersByTimeAsync(1000)]))[0]).toBeNull();

    const note = signer.sign({ kind: 1, content: "Hello." });
    say({ t: "asking", id: last("sign").id });
    await vi.advanceTimersByTimeAsync(2000);
    win.closed = true;
    expect((await Promise.all([note, vi.advanceTimersByTimeAsync(1000)]))[0]).toBeNull();
  });
  it("the client's panel closed is the same", async () => {
    const client = { postMessage: vi.fn() };
    await start(client);
    const panel = (open: boolean) => from(client, "https://client.example", { nswp: "sign-in", open });
    const tip = tipping();
    panel(true);
    await vi.advanceTimersByTimeAsync(30_000);
    panel(false);
    expect((await Promise.all([tip.answer, vi.advanceTimersByTimeAsync(1000)]))[0]).toMatchObject({ is: "unanswered", later: expect.any(Promise) });
    expect(opened).not.toHaveBeenCalled();
  });
});

describe("the sign-in address's own word that something is open, or that it doesn't know", () => {
  const WORDS = "Finish what's open in BitLogin first.";
  it.each([WORDS, "A payment is still on its way. Try again in a moment.", "Words of another day."])("the new question is answered with its words, whatever they are, and the earlier one is still answered under its own id: %s", async (WORDS) => {
    const first = tipping();
    // The kit doesn't take the payment to be open any more; the sign-in address still does.
    win.closed = true;
    const second = signer.payAnswer(INVOICE);
    say({ t: "refused", id: last("pay").id, why: "open", words: WORDS });
    expect(await second).toEqual({ is: "refused", words: WORDS });
    expect(opened).toHaveBeenCalledTimes(1);
    say({ t: "paid", id: first.id });
    expect((await first.answer).is).toBe("paid");
  });
  it("a question that isn't a payment is kept too, until the new one is taken up", async () => {
    const saved = signer.saveFile({ name: "a.txt", type: "text/plain", bytes: new Uint8Array([1]) });
    const { id } = last("file-save");
    say({ t: "asking", id });
    const tip = signer.tipAnswer({ sats: 21 });
    say({ t: "refused", id: last("tip").id, why: "open", words: WORDS });
    expect(await tip).toEqual({ is: "refused", words: WORDS });
    expect(refusedWords("It wasn't saved.")).toBe(WORDS);
    let over = false;
    void saved.then(() => (over = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(over).toBe(false);
    // The next one is taken up: only then is the file's question over.
    void signer.tipAnswer({ sats: 21 });
    await vi.advanceTimersByTimeAsync(0);
    expect(over).toBe(false);
    say({ t: "asking", id: last("tip").id });
    await vi.advanceTimersByTimeAsync(0);
    expect(over).toBe(true);
    expect(await saved).toBeNull();
  });
  it("one it doesn't know the end of is never a no, for any of the four, though No was pressed here", async () => {
    unlocked({ vr: ["wallet", "buy"] });
    const words = "This may have been paid. Check your wallet before you try again.";
    const four: [string, () => Promise<{ is: string }>][] = [
      ["pay", () => signer.payAnswer(INVOICE)],
      ["tip", () => signer.tipAnswer({ sats: 21 })],
      ["walletSend", () => signer.walletSendAnswer(INVOICE)],
      ["buy", () => signer.buyAnswer(LISTING)],
    ];
    for (const [t, ask] of four) {
      const answer = ask();
      const { id } = last(t);
      say({ t: "asking", id });
      say({ t: "refused", id, why: "unclear", ...(t === "walletSend" ? {} : { words }) });
      expect(await answer, t).toEqual({ is: "unanswered" });
    }
    const sent = signer.walletSendAnswer(INVOICE);
    drawn(last("walletSend").id, "pay");
    expect(signer.confirm(false)).toBe(true);
    say({ t: "refused", id: last("confirmed").id, why: "unclear" });
    expect(await sent).toEqual({ is: "unanswered" });
    // An answer the kit can't place is still what it was: not certain.
    const plain = signer.tipAnswer({ sats: 21 });
    say({ t: "asking", id: last("tip").id });
    say({ t: "refused", id: last("tip").id, why: "something new", words } as never);
    expect(await plain).toEqual({ is: "refused", words });
  });
});

describe("a refusal of a payment that doesn't say why", () => {
  const four: [string, string, () => Promise<{ is: string }>][] = [
    ["pay", "pay", () => signer.payAnswer(INVOICE)],
    ["tip", "pay", () => signer.tipAnswer({ sats: 21 })],
    ["walletSend", "pay", () => signer.walletSendAnswer(INVOICE)],
    ["buy", "buy", () => signer.buyAnswer(LISTING)],
  ];
  /** Where the question stands as the refusal comes, and the id it comes under. */
  const when: [string, (id: string, what: string) => Promise<string>][] = [
    ["before anything was said of it", async (id) => id],
    ["with its page up", async (id) => (say({ t: "asking", id }), id)],
    ["drawn here, and not pressed", async (id, what) => (drawn(id, what), id)],
    ["after a yes pressed here", async (id, what) => {
      drawn(id, what);
      await vi.advanceTimersByTimeAsync(VR_CONFIRM.guardMs);
      expect(signer.confirm(true)).toBe(true);
      return last("confirmed").id;
    }],
  ];
  it.each(when)("%s: never a certain no, with the word left out or one the kit doesn't know", async (_, put) => {
    unlocked({ vr: ["wallet", "buy"] });
    for (const [t, what, ask] of four) {
      for (const why of [undefined, "something new"]) {
        const answer = ask();
        const id = await put(last(t).id, what);
        say({ t: "refused", id, ...(why ? { why } : {}) } as never);
        const got = await answer;
        expect(["refused", "unanswered"], `${t} ${why}`).toContain(got.is);
        expect((got as { words?: string | null }).words ?? null).toBeNull();
      }
      // The one word that is certain, at the same moment.
      const answer = ask();
      const id = await put(last(t).id, what);
      say({ t: "refused", id, why: "declined" });
      expect(await answer, t).toEqual({ is: "declined" });
    }
  });
});

describe("a payment drawn in VR", () => {
  beforeEach(() => unlocked({ vr: ["wallet", "buy"] }));

  it("stays up while something else is asked, and its own No is the way out", async () => {
    const buy = signer.buyAnswer(LISTING);
    drawn(last("buy").id, "buy");
    expect(await signer.walletTake(`cashuB${"a".repeat(40)}`)).toBeNull();
    expect(signer.unlock()).toBe(false);
    expect(signer.confirming).toMatchObject({ what: "buy" });
    expect(signer.confirm(false)).toBe(true);
    // Free at the press, before anything comes back.
    expect(signer.paymentFirst()).toBe(false);
    say({ t: "refused", id: last("confirmed").id });
    expect(await buy).toEqual({ is: "declined" });
  });

  it("is certain that nothing was paid only where yes was never pressed", async () => {
    const left = signer.walletSendAnswer(INVOICE);
    drawn(last("walletSend").id, "pay");
    await vi.advanceTimersByTimeAsync(VR_CONFIRM.withinMs);
    expect(await left).toEqual({ is: "declined" });

    const pressed = signer.walletSendAnswer(INVOICE);
    drawn(last("walletSend").id, "pay");
    await vi.advanceTimersByTimeAsync(VR_CONFIRM.guardMs);
    expect(signer.confirm(true)).toBe(true);
    expect(signer.paymentFirst()).toBe(true);
    // Heard nothing for longer than a payment takes: new questions go, and this one is never called a no.
    await vi.advanceTimersByTimeAsync(100_000);
    expect(signer.paymentFirst()).toBe(false);
    void signer.walletTake(`cashuB${"a".repeat(40)}`);
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(await pressed).toEqual({ is: "unanswered" });
  });

  it("once yes was pressed, a refusal that doesn't say why is never a certain no: its words are given, or nothing was heard", async () => {
    const words = "Your mint didn't say whether this was paid. Check your wallet in a few minutes before you pay it again.";
    const three: [string, string, () => Promise<{ is: string }>][] = [
      ["pay", "pay", () => signer.payAnswer(INVOICE)],
      ["walletSend", "pay", () => signer.walletSendAnswer(INVOICE)],
      ["buy", "buy", () => signer.buyAnswer(LISTING)],
    ];
    for (const [t, what, ask] of three) {
      for (const said of [words, undefined]) {
        lines = [];
        const answer = ask();
        drawn(last(t).id, what);
        await vi.advanceTimersByTimeAsync(VR_CONFIRM.guardMs);
        expect(signer.confirm(true)).toBe(true);
        say({ t: "refused", id: last("confirmed").id, ...(said ? { words: said } : {}) });
        const got = await answer;
        expect(got.is, t).not.toBe("declined");
        if (said) {
          expect(got, t).toEqual({ is: "refused", words: said });
          expect(lines, t).toEqual([said]);
        } else expect((got as { words?: string | null }).words ?? null, t).toBeNull();
      }
    }
    // Before yes, one with words keeps them too: it may be about something paid earlier.
    const earlier = signer.buyAnswer(LISTING);
    say({ t: "refused", id: last("buy").id, words: "A lantern was withdrawn by its seller." });
    expect(await earlier).toEqual({ is: "refused", words: "A lantern was withdrawn by its seller." });
  });

  it("once yes was pressed, an end with no answer is never called a no", async () => {
    const answer = signer.walletSendAnswer(INVOICE);
    const { id } = last("walletSend");
    drawn(id, "pay");
    await vi.advanceTimersByTimeAsync(VR_CONFIRM.guardMs);
    signer.confirm(true);
    drawn(id, "pay");
    await vi.advanceTimersByTimeAsync(VR_CONFIRM.withinMs);
    expect(await answer).toEqual({ is: "unanswered" });
  });
});

describe("a payment in the client's own panel", () => {
  const above = { postMessage: vi.fn() };
  const panel = (open: boolean, more = {}) => from(above, "https://client.example", { nswp: "sign-in", open, ...more });
  beforeEach(async () => {
    above.postMessage.mockClear();
    await start(above);
  });
  const asks = () => above.postMessage.mock.calls.filter((c) => (c[0] as { nswp: string }).nswp === "sign-in").length;

  it("is kept until the panel goes, and the panel isn't asked for again", () => {
    tipping();
    expect(opened).not.toHaveBeenCalled();
    panel(true);
    expect(signer.unlock()).toBe(false);
    expect(asks()).toBe(1);
    panel(false);
    expect(signer.unlock()).toBe(true);
    expect(asks()).toBe(2);
  });

  it("is free where the panel never came up, whether the client says so or not", async () => {
    tipping();
    panel(false, { failed: true });
    expect(signer.paymentFirst()).toBe(false);
    await start(above);
    tipping();
    expect(signer.paymentFirst()).toBe(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(signer.paymentFirst()).toBe(false);
  });
});
