import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addRoomControls } from "../src/room-controls.js";
import { CHECKING_PAID, CLOSED_WORD_MS, type PayAnswer } from "../src/pay-answer.js";
import type { Presence } from "../src/presence.js";
import { createControls } from "../src/ui/model.js";

/**
 * A tip whose window was closed with nothing said (room-controls.ts, `unsureTips`): their sign-in address has a few
 * seconds to say how it ended. With no word nobody knows whether it went, so the row says that and offers "Look again", and no amount is offered for them until they have been to look, or it is
 * heard after all. The sign-in address and the room are stand-ins; nothing is paid.
 */
const settle = async () => {
  for (let i = 0; i < 6; i++) await Promise.resolve();
};
/** A room nobody is in: what isn't named does nothing. */
const quiet = new Proxy({ session: null, people: () => [], blocked: () => [], blockedElsewhere: () => [], presenting: false, onPerson: () => () => {} } as Record<string, unknown>, {
  get: (o, k: string) => (k in o ? o[k] : () => null),
}) as unknown as Presence;

let answer: PayAnswer;
const tip = vi.fn(async (_o: { to?: string; sats: number }) => answer);
/** Who they follow: nobody. What isn't named answers with nothing. */
const none = (o: Record<string, unknown>) => new Proxy({ onChange: () => () => {}, ...o }, { get: (t, k: string) => (k in t ? (t as Record<string, unknown>)[k] : () => null) });
const follows = none({ pubkey: () => "ab".repeat(32), people: none({ list: [], ready: () => true }) });
const world = () => {
  const c = createControls({ title: "A world" });
  const said: string[] = [];
  c.onSay((t) => said.push(t));
  const back: string[] = [];
  c.onUnsay((t) => back.push(t));
  addRoomControls(c, quiet, { arrive: "offline", tip, tipsWorld: true, follows: follows as never });
  const row = (id: string) => c.view().sections.flatMap((s) => s.items).find((i) => i.id === id);
  const press = async (id: string) => (c.run(id), settle());
  return { c, said, back, row, press };
};
vi.stubGlobal("location", { origin: "https://world.example", href: "https://world.example/", search: "", pathname: "/", hash: "", hostname: "world.example" });
vi.stubGlobal("addEventListener", () => {});
vi.stubGlobal("fetch", undefined);
beforeEach(() => {
  tip.mockClear();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
});
afterEach(() => vi.useRealTimers());
afterAll(() => vi.unstubAllGlobals());

describe("a tip whose window was closed with nothing said", () => {
  const UNKNOWN = "We don't know yet. Your 21 sats may have gone. Look again";
  const checking = async (later: Promise<PayAnswer>) => {
    answer = { is: "unanswered", later };
    const w = world();
    await w.press("world-tip");
    await w.press("world-tip-21");
    expect([w.said.at(-1), w.row("world-tip")!.label, w.row("world-tip-21")]).toEqual([CHECKING_PAID, CHECKING_PAID, undefined]);
    return w;
  };
  const closed = async (later: Promise<PayAnswer>) => {
    const w = await checking(later);
    await vi.advanceTimersByTimeAsync(CLOSED_WORD_MS);
    expect(w.said.at(-1)).toMatch(/^We don't know yet\. If you pressed Pay, your 21 sats may have gone\./);
    expect(w.row("world-tip")!.label).toBe(UNKNOWN);
    expect(w.row("world-tip-21")).toBeUndefined();
    return w;
  };

  it("says Not paid only by their sign-in address's word, and is then as it was", async () => {
    let hear: (a: PayAnswer) => void = () => {};
    const w = await checking(new Promise((ok) => (hear = ok)));
    await w.press("world-tip");
    expect([w.said.at(-1), tip.mock.calls.length]).toEqual([CHECKING_PAID, 1]);
    hear({ is: "declined" });
    await settle();
    expect([w.said.at(-1), w.row("world-tip")!.now]).toMatchObject(["Not paid.", { is: "no", words: "Not paid.", small: "21 sats to this world" }]);
    await vi.advanceTimersByTimeAsync(CLOSED_WORD_MS);
    await vi.advanceTimersByTimeAsync(1100);
    expect([w.said.at(-1), w.row("world-tip")!.label]).toEqual(["Not paid.", "Tip this world"]);
  });

  it("a plain no is no word: it stays unknown", async () => {
    let hear: (a: PayAnswer) => void = () => {};
    const w = await checking(new Promise((ok) => (hear = ok)));
    hear({ is: "refused", words: null });
    await settle();
    expect(w.row("world-tip")!.label).toBe(UNKNOWN);
  });

  it("offers Look again, which opens their wallet, and only then an amount", async () => {
    const w = await closed(new Promise(() => {}));
    // A button that has just come up under a finger takes no press for 0.9 s.
    await w.press("world-tip");
    expect(w.row("world-tip")!.label).toBe(UNKNOWN);
    await vi.advanceTimersByTimeAsync(900);
    const wallet = vi.fn();
    w.c.add({ id: "wallet", section: "you", label: "Wallet", act: wallet });
    await w.press("world-tip");
    expect(wallet).toHaveBeenCalledTimes(1);
    expect(tip).toHaveBeenCalledTimes(1);
    expect(w.row("world-tip")!.label).toBe("Tip this world");
    await w.press("world-tip");
    expect(w.row("world-tip-21")).toBeDefined();
  });

  it("says where to look where this page can't show their wallet", async () => {
    const w = await closed(new Promise(() => {}));
    // A button that has just come up under a finger takes no press for 0.9 s.
    await w.press("world-tip");
    expect(w.row("world-tip")!.label).toBe(UNKNOWN);
    await vi.advanceTimersByTimeAsync(900);
    await w.press("world-tip");
    expect(w.said.at(-1)).toMatch(/^Look in your wallet at .+: it shows whether the tip went\.$/);
  });

  const looked = async (later: Promise<PayAnswer>) => {
    const w = await closed(later);
    await vi.advanceTimersByTimeAsync(900);
    await w.press("world-tip");
    expect(w.back).toEqual([]);
    return { w, line: w.said.at(-1)! };
  };

  it("takes that line back as they tip again: it says nothing of the new one", async () => {
    const { w, line } = await looked(new Promise(() => {}));
    answer = { is: "declined" };
    await w.press("world-tip");
    expect(w.back).toEqual([]);
    await w.press("world-tip-21");
    expect(w.back).toEqual([line]);
    expect(w.row("world-tip")!.now).toMatchObject({ is: "no", words: "Not paid." });
    await vi.advanceTimersByTimeAsync(5000);
    await w.press("world-tip");
    await w.press("world-tip-21");
    expect(w.back).toEqual([line]);
  });

  it("takes it back where the first one is heard of after all", async () => {
    let hear: (a: PayAnswer) => void = () => {};
    const { w, line } = await looked(new Promise((ok) => (hear = ok)));
    hear({ is: "declined" });
    await settle();
    expect([w.back, w.said.at(-1)]).toEqual([[line], "Not paid."]);
  });

  it("says it once it is heard after all, and nothing is left to look for", async () => {
    let hear: (a: PayAnswer) => void = () => {};
    const w = await closed(new Promise((ok) => (hear = ok)));
    hear({ is: "paid", preimage: null, proven: false });
    await settle();
    expect([w.said.at(-1), w.row("world-tip")!.now?.is]).toEqual(["21 sats went to this world.", "done"]);
    await vi.advanceTimersByTimeAsync(4000);
    expect(w.row("world-tip")!.label).toBe("Tip this world");
  });
});
