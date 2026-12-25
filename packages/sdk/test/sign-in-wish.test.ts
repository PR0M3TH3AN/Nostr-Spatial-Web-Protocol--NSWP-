import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * What somebody pressed before they were signed in is done by itself once they are (`signInFirst` with a wish): once,
 * within five minutes, on this page, and only as an account. The signer is a stand-in that is told who is signed in.
 */
type State = { state: "locked" | "unlocked"; pubkey: string | null; guest: boolean | null; more: string[]; name: string | null };
const heard = new Set<() => void>();
const fake = {
  state: "locked" as State["state"], pubkey: null as string | null, guest: null as boolean | null, more: [] as string[], name: null as string | null,
  asking: false, unanswered: false, signingIn: false, host: "signin.example", panel: false, remembered: true, vr: [] as string[], offers: ["follows", "messages"],
  want: vi.fn((_more: string[]) => true), unlock: vi.fn(() => true), lock: vi.fn(), secureInWindow: vi.fn(() => true),
  /** The phone's page: done a moment after they are signed in here, as BitLogin's is. */
  signInFromPhone: vi.fn(() => ({ opened: true, done: new Promise<boolean>((ok) => heard.add(() => fake.state === "unlocked" && setTimeout(() => ok(true), 1500))) })), paymentFirst: () => false,
  retry: () => true, copy: null, passWithGrant: async () => null, onChange: (fn: () => void) => (heard.add(fn), () => void heard.delete(fn)),
};
vi.mock("../src/signer.js", async (original) => ({ ...(await original<typeof import("../src/signer.js")>()), createWorldSigner: () => fake }));
const { createControls } = await import("../src/ui/model.js");
const { signInFirst, signInHere, SIGN_IN_WISH_MS } = await import("../src/ui/sign-in-here.js");
const { otherSignInAction, signerAction } = await import("../src/ui/identity.js");
const { addFollowingControls } = await import("../src/following.js");
const { addMessagingControls } = await import("../src/messaging.js");
const { addScoreControls } = await import("../src/scoring.js");
const { askWorldSigner } = await import("../src/signer-ask.js");
const { addGateControls } = await import("../src/front-room.js");

const ME = "a".repeat(64);
const ADA = "b".repeat(64);
const GUEST = "c".repeat(64);
const is = (next: Partial<State & { signingIn: boolean }>) => {
  Object.assign(fake, next);
  for (const fn of [...heard]) fn();
};
const signIn = (more: string[] = []) => is({ state: "unlocked", pubkey: ME, guest: false, more, name: "Test Person" });
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
let left: () => void = () => {};

const world = () => {
  const c = createControls({ title: "A world" });
  c.add(signerAction(c));
  const said: string[] = [];
  c.onSay((t) => said.push(t));
  return { c, said };
};
const following = (c: ReturnType<typeof createControls>) => {
  const follow = vi.fn(async (_key: string, name = "") => ({ ok: true, said: `You follow ${name}. Anyone can see who you follow.` }));
  const ask = vi.fn((_then: () => void) => "This world needs your say.");
  const tab = addFollowingControls(c, {
    follows: { people: { follow, unfollow: follow, follows: () => [], load: async () => [], isFollowing: () => false, onChange: () => () => {} }, pubkey: () => (fake.state === "unlocked" ? fake.pubkey : null), allowed: () => fake.more.includes("follows"), ask } as never,
    profiles: { get: () => null, fetch: async () => {}, onChange: () => () => {} } as never,
  });
  return { tab, follow, ask };
};

vi.stubGlobal("addEventListener", (type: string, fn: () => void) => void (type === "pagehide" && (left = fn)));
beforeEach(() => {
  vi.useFakeTimers();
  // The page keeps one signer, and the kit listens to it once: it is signed out between tests, never made again.
  is({ state: "locked", pubkey: null, guest: null, more: [], name: null, signingIn: false });
  vi.clearAllMocks();
});
afterEach(() => vi.useRealTimers());

describe("Follow, pressed signed out", () => {
  it("follows by itself once they are signed in, and says so in one line that stays", async () => {
    const { c, said } = world();
    const f = following(c);
    f.tab.press(ADA, "Ada", true);
    // What following needs their say for is named before the window opens: one page, not two.
    expect(fake.want).toHaveBeenCalledExactlyOnceWith(["follows"]);
    expect(fake.want.mock.invocationCallOrder[0]).toBeLessThan(fake.unlock.mock.invocationCallOrder[0]!);
    expect(f.follow).not.toHaveBeenCalled();
    signIn(["follows"]);
    expect(said.at(-1)).toBe("Signed in.");
    await pass(10);
    expect(f.follow).toHaveBeenCalledExactlyOnceWith(ADA, "Ada");
    expect(fake.unlock).toHaveBeenCalledTimes(1);
    await pass(8000);
    expect(said.at(-1)).toBe("Signed in. You follow Ada. Anyone can see who you follow.");
    // Once: signing out and in again follows nobody.
    is({ state: "locked", pubkey: null });
    signIn(["follows"]);
    await pass(10);
    expect(f.follow).toHaveBeenCalledTimes(1);
  });

  it("says on the row that was pressed that it is being done, that it is done, or why not", async () => {
    const { c, said } = world();
    const f = following(c);
    signIn(["follows"]);
    c.add({ id: "person-follow", section: "people", label: "Follow Ada", act: () => f.tab.press(ADA, "Ada", true) });
    c.rowsNow!.seenBy((id) => id === "person-follow");
    const row = () => c.view().sections.flatMap((s) => s.items).find((i) => i.id === "person-follow")!;
    const press = async () => (c.run("person-follow"), await pass(0));
    let end: (o: { ok: boolean; why?: string; said: string }) => void = () => {};
    f.follow.mockImplementation(() => new Promise((ok) => (end = ok as never)) as never);
    await pass(6000);
    said.length = 0;
    await press();
    expect(row().now).toMatchObject({ is: "working", words: "Following Ada…" });
    end({ ok: true, said: "You follow Ada. Anyone can see who you follow." });
    await pass(0);
    expect([row().now, said]).toMatchObject([{ is: "done", words: "You follow Ada." }, []]);
    await pass(5000);
    for (const [why, is, small] of [["unreachable", "failed", "Nothing was changed."], ["not-sent", "unknown", "Look before you try again."]] as const) {
      await press();
      end({ ok: false, why, said: "No relay could be reached." });
      await pass(1000);
      expect(row().now, why).toMatchObject({ is, small });
      c.rowsNow!.press("person-follow", 0);
    }
    // They said no: which no isn't told, so the row is as it was and the line says it.
    await press();
    end({ ok: false, why: "refused", said: "Nothing was changed: it wasn't allowed." });
    await pass(0);
    expect([row().now, said.at(-1)]).toEqual([undefined, "Nothing was changed: it wasn't allowed."]);
  });

  it("takes a no to that part, given as they signed in, for a no", async () => {
    const { c, said } = world();
    const f = following(c);
    f.tab.press(ADA, "Ada", true);
    signIn([]);
    await pass(10);
    expect(f.follow).not.toHaveBeenCalled();
    expect(f.ask).not.toHaveBeenCalled();
    expect(said.at(-1)).toBe("Signed in. This place may not change who you follow, so nothing was changed. Follow asks you again.");
  });

  it("is forgotten after five minutes, and as the page is left", async () => {
    const { c, said } = world();
    const f = following(c);
    f.tab.press(ADA, "Ada", true);
    await pass(SIGN_IN_WISH_MS);
    signIn(["follows"]);
    await pass(5000);
    expect(f.follow).not.toHaveBeenCalled();
    expect(said.at(-1)).toMatch(/^You are signed in here as Test Person/);

    is({ state: "locked", pubkey: null });
    f.tab.press(ADA, "Ada", true);
    left();
    signIn(["follows"]);
    await pass(5000);
    expect(f.follow).not.toHaveBeenCalled();
  });

  it("is let go by a plain press on a Sign in row, which is for something else", async () => {
    for (const row of ["signer", "sign-in-other", "sign-in-scores"]) {
      is({ state: "locked", pubkey: null });
      const { c } = world();
      c.add(otherSignInAction(c), signInHere(c, "scores"));
      const f = following(c);
      f.tab.press(ADA, "Ada", true);
      c.run(row);
      await pass(0);
      signIn(["follows"]);
      await pass(5000);
      expect(f.follow, row).not.toHaveBeenCalled();
    }
  });

  it("ends with the sign-in closed without a yes, and not where a second press begins it afresh", async () => {
    const { c } = world();
    const f = following(c);
    f.tab.press(ADA, "Ada", true);
    is({ signingIn: true });
    is({ signingIn: false });
    await pass(0);
    signIn(["follows"]);
    await pass(5000);
    expect(f.follow).not.toHaveBeenCalled();

    is({ state: "locked", pubkey: null });
    is({ signingIn: true });
    // The signer ends the sign-in that was open and begins the new press's in the same moment.
    fake.unlock.mockImplementationOnce(() => (is({ signingIn: false }), is({ signingIn: true }), true));
    f.tab.press(ADA, "Ada", true);
    await pass(0);
    is({ signingIn: false, state: "unlocked", pubkey: ME, guest: false, more: ["follows"] });
    await pass(5000);
    expect(f.follow).toHaveBeenCalledTimes(1);
  });

  it("does nothing for whoever takes the account's place before it has begun", async () => {
    const { c } = world();
    const f = following(c);
    f.tab.press(ADA, "Ada", true);
    signIn(["follows"]);
    is({ pubkey: "d".repeat(64) });
    await pass(5000);
    expect(f.follow).not.toHaveBeenCalled();
  });
});

describe("a guest account", () => {
  it("keeps the wish while they are a guest, and does it as they make the account their own", async () => {
    const { c, said } = world();
    const f = following(c);
    is({ state: "unlocked", pubkey: GUEST, guest: true });
    f.tab.press(ADA, "Ada", true);
    expect(fake.secureInWindow).toHaveBeenCalledTimes(1);
    expect(said).toContain("A window from signin.example has opened, to secure this account.");
    is({});
    await pass(10);
    expect(f.follow).not.toHaveBeenCalled();
    is({ guest: false, more: ["follows"] });
    await pass(10);
    expect(f.follow).toHaveBeenCalledTimes(1);
    expect(said.at(-1)).toBe("This is your own account now. You follow Ada. Anyone can see who you follow.");
  });

  it("asks for the say it still needs, since securing an account asked for none", async () => {
    const { c, said } = world();
    const f = following(c);
    is({ state: "unlocked", pubkey: GUEST, guest: true });
    f.tab.press(ADA, "Ada", true);
    is({ guest: false });
    await pass(10);
    expect(f.ask).toHaveBeenCalledTimes(1);
    expect(said.at(-1)).toBe("This is your own account now. This world needs your say.");
  });
});

describe("the other presses", () => {
  it("only the newest is done", async () => {
    const { c } = world();
    const [first, second] = [vi.fn(), vi.fn()];
    signInFirst(c, "Sign in to do one thing.", { then: first });
    signInFirst(c, "Sign in to do another.", { then: second });
    signIn();
    await pass(10);
    expect([first.mock.calls.length, second.mock.calls.length]).toEqual([0, 1]);
  });

  it("Write opens the conversation, and leaves the line about having signed in as it was", async () => {
    const { c, said } = world();
    const opened: string[] = [];
    c.onSignal((name) => opened.push(name));
    const m = addMessagingControls(c, {
      hand: { messages: { load: async () => {}, state: () => "ready", conversations: () => [], thread: () => [], seen: () => {}, onChange: () => () => {}, onNew: () => () => {} }, pubkey: () => (fake.state === "unlocked" ? fake.pubkey : null), allowed: () => fake.more.includes("messages"), ask: () => "" } as never,
      profiles: { get: () => null, fetch: async () => {}, onChange: () => () => {} } as never,
      everyMs: 0,
    });
    m.write(ADA);
    expect(fake.want).toHaveBeenCalledWith(["messages"]);
    signIn(["messages"]);
    await pass(5000);
    expect(opened).toContain("open:letters");
    expect(said.at(-1)).toMatch(/^You are signed in here as Test Person/);
  });

  it("a score is posted, and a failure is said by the world", async () => {
    const { c, said } = world();
    const post = vi.fn(async () => ({ ok: false, said: "No relay took it. Your best is still kept on this device: try again in a moment." }));
    addScoreControls(c, { scores: { boards: [{ id: "laps", title: "Laps" }], best: () => 12, posted: () => null, words: (_: string, n: number) => `${n} laps`, standings: () => new Promise<never>(() => {}), post, onChange: () => () => {} } as never, signedIn: () => fake.state === "unlocked" });
    c.run("scores-post-laps");
    await pass(0);
    expect(post).not.toHaveBeenCalled();
    signIn();
    await pass(10);
    expect(post).toHaveBeenCalledExactlyOnceWith("laps");
    expect(said.at(-1)).toBe("Signed in. No relay took it. Your best is still kept on this device: try again in a moment.");
  });
});

describe("Buy, at the way in to a paid world", () => {
  const LISTING = `30402:${ADA}:hour`;
  const OFFER = { listing: LISTING, name: "An hour here", sats: 500, term: 3600, words: "500 sats, for 1 hour" };
  /** A gate that looks for what they hold a moment after they sign in, as the real one does. */
  const gateThat = (holds: boolean) => {
    const told = new Set<() => void>();
    const buy = vi.fn(async () => true);
    const g = {
      state: "shut", reason: "signed-out", why: "Past here is for people who have bought it.", offers: [OFFER], read: true, until: null, buying: false, host: "signin.example", keeper: null, lists: null, invites: null, byInvitation: false, open: false,
      get signedIn() { return fake.state === "unlocked"; },
      buy, check: async () => {}, onChange: (fn: () => void) => (told.add(fn), () => void told.delete(fn)),
    };
    const looked = () => {
      Object.assign(g, holds ? { state: "open", reason: "", open: true } : { reason: "nothing-held" });
      for (const fn of [...told]) fn();
    };
    return { g, buy, looked };
  };
  const at = async (holds: boolean) => {
    const { c, said } = world();
    const opened: string[] = [];
    c.onSignal((name) => opened.push(name));
    const gate = gateThat(holds);
    addGateControls(c, gate.g as never);
    c.run("gate-buy");
    await pass(0);
    // This row signs in from their phone, whose own page says so again a moment later: not over what came of the press.
    expect(fake.signInFromPhone).toHaveBeenCalledTimes(1);
    return { c, said, opened, ...gate };
  };

  it("puts the price before them once they are signed in, and buys nothing", async () => {
    const { said, opened, buy, looked } = await at(false);
    signIn();
    await pass(500);
    // What they hold is still being looked for: nothing about buying yet.
    expect(opened).not.toContain("show:travel");
    looked();
    await pass(6000);
    expect(opened).toContain("show:travel");
    expect(said.at(-1)).toBe("Signed in. An hour here is 500 sats, for 1 hour. Buy is here, in the menu, and nothing is paid before you say yes.");
    expect(buy).not.toHaveBeenCalled();
  });

  it("says the way is open where they hold it already", async () => {
    const { said, opened, buy, looked } = await at(true);
    signIn();
    looked();
    await pass(6000);
    expect(said.at(-1)).toBe("Signed in. The way is open.");
    expect(opened).not.toContain("show:travel");
    expect(buy).not.toHaveBeenCalled();
  });
});

describe("asked for a say while signed in (askWorldSigner)", () => {
  it("does what they pressed on their own yes, and never on another account's", async () => {
    const { c } = world();
    signIn();
    const ask = askWorldSigner(c, { presenting: () => false });
    const [mine, others] = [vi.fn(), vi.fn()];
    ask("follows", "change who you follow", mine);
    is({ more: ["follows"] });
    expect(mine).toHaveBeenCalledTimes(1);
    ask("messages", "send messages", others);
    is({ pubkey: "d".repeat(64), more: ["follows", "messages"] });
    expect(others).not.toHaveBeenCalled();
  });
});
