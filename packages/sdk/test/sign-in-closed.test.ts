import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signerMessage } from "@nswp/core";

/**
 * Follow pressed signed out, and the sign-in's window closed without a yes: what they pressed is let go, however soon
 * they closed it, so signing in later for something else follows nobody. The kit's own signer (signer.ts), its look at
 * the window (window-gone.ts) and the kept press (ui/sign-in-here.ts) are real; the sign-in address, its window and the client are stand-ins.
 */
const SIGN_IN = "https://signin.example";
const ME = "a".repeat(64);
const GUEST = "c".repeat(64);
let hear: ((e: { source: unknown; origin: string; data: unknown }) => void)[] = [];
let frameWindow: { postMessage: ReturnType<typeof vi.fn> };
let win: { closed: boolean; focus: () => void };
const say = (reply: Record<string, unknown>) => hear.forEach((fn) => fn({ source: frameWindow, origin: SIGN_IN, data: signerMessage(reply as Parameters<typeof signerMessage>[0]) }));

/**
 * Follow pressed, with a sign-in window that says `closed` as `reads` has it, in milliseconds since it was opened; with
 * null, inside a client that draws the sign-in address's panel over the world instead.
 */
const pressed = async (reads: ((ms: number) => boolean) | null, { guest = false } = {}) => {
  const client = { postMessage: () => {} };
  const told = (data: unknown) => hear.forEach((fn) => fn({ source: client, origin: "https://client.example", data }));
  if (!reads) {
    Object.assign(window, { parent: client });
    (await import("../src/client-frame.js")).meetClient();
    told({ nswp: "screen", holds: true, signIn: SIGN_IN });
  }
  const { createWorldSigner } = await import("../src/signer.js");
  const { useWorldSigner, signerAction } = await import("../src/ui/identity.js");
  const { signInFirst } = await import("../src/ui/sign-in-here.js");
  const { createControls } = await import("../src/ui/model.js");
  let from = 0;
  vi.stubGlobal("window", Object.assign(window, { open: () => ((from = Date.now()), (win = { get closed() { return !!reads?.(Date.now() - from); }, focus: () => {} })) }));
  const signer = createWorldSigner({ at: { signer: `${SIGN_IN}/signer/`, window: `${SIGN_IN}/connect/` } } as Parameters<typeof createWorldSigner>[0]);
  useWorldSigner(signer);
  const c = createControls({ title: "A world" });
  c.add(signerAction(c));
  await vi.advanceTimersByTimeAsync(0);
  say({ t: "ready" });
  say(guest ? { t: "state", unlocked: true, pubkey: GUEST, name: "Guest", guest: true } : { t: "state", unlocked: false });
  const follow = vi.fn(() => "You follow Ada.");
  const again = () => signInFirst(c, "Sign in to follow people.", { more: "follows", then: follow });
  again();
  const panel = (open: boolean, more: { allowed?: boolean } = {}) => told({ nswp: "sign-in", open, ...more });
  return { follow, signer, again, panel };
};
const signsIn = async () => {
  say({ t: "state", unlocked: true, pubkey: ME, name: "Dan", more: ["follows"] });
  await vi.advanceTimersByTimeAsync(50);
};

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  hear = [];
  frameWindow = { postMessage: vi.fn() };
  const frame = { contentWindow: frameWindow, style: {}, setAttribute: () => {}, addEventListener: () => {}, remove: () => {} };
  const self = {} as Window & { parent: unknown };
  self.parent = self;
  vi.stubGlobal("window", self);
  vi.stubGlobal("document", { createElement: () => frame, body: { append: () => {} } });
  vi.stubGlobal("location", { origin: "https://world.example", search: "", pathname: "/" });
  vi.stubGlobal("addEventListener", (type: string, fn: (typeof hear)[number]) => void (type === "message" && hear.push(fn)));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Follow pressed signed out, and the sign-in window closed without a yes", () => {
  for (const at of [100, 300, 1500])
    it(`closed after ${at} ms: signing in five seconds later follows nobody`, async () => {
      const { follow, signer } = await pressed((ms) => ms >= at);
      expect(signer.signingIn).toBe(true);
      await vi.advanceTimersByTimeAsync(at + 5000);
      await signsIn();
      expect(signer.state).toBe("unlocked");
      expect(follow).not.toHaveBeenCalled();
    });

  it("closed while the page was busy for a second, so that every look came late: the same", async () => {
    const { follow } = await pressed((ms) => ms >= 200);
    // The clock goes on, and nothing the page set runs meanwhile.
    vi.setSystemTime(Date.now() + 1000);
    await vi.advanceTimersByTimeAsync(5000);
    await signsIn();
    expect(follow).not.toHaveBeenCalled();
  });

  it("left open, a yes follows", async () => {
    const { follow } = await pressed(() => false);
    await vi.advanceTimersByTimeAsync(120_000);
    await signsIn();
    expect(follow).toHaveBeenCalledTimes(1);
  });

  it("a yes that comes as the window goes still follows", async () => {
    const { follow } = await pressed((ms) => ms >= 4000);
    await vi.advanceTimersByTimeAsync(5500);
    await signsIn();
    expect(follow).toHaveBeenCalledTimes(1);
  });

  it("a window that reads closed from the start is up all the same: a yes there follows", async () => {
    const { follow } = await pressed(() => true);
    await vi.advanceTimersByTimeAsync(45_000);
    await signsIn();
    expect(follow).toHaveBeenCalledTimes(1);
  });

  it("nobody can tell when that window was closed: a minute later the press is let go", async () => {
    const { follow } = await pressed(() => true);
    await vi.advanceTimersByTimeAsync(61_000);
    await signsIn();
    expect(follow).not.toHaveBeenCalled();
  });
});

describe("the same in the panel a client draws", () => {
  it("closed without a yes, signing in later follows nobody", async () => {
    const { follow, panel } = await pressed(null);
    panel(true);
    await vi.advanceTimersByTimeAsync(300);
    panel(false);
    await vi.advanceTimersByTimeAsync(5000);
    await signsIn();
    expect(follow).not.toHaveBeenCalled();
  });

  it("closed by their yes, it follows, however long the signer takes to say so", async () => {
    const { follow, panel } = await pressed(null);
    panel(true);
    await vi.advanceTimersByTimeAsync(20_000);
    panel(false, { allowed: true });
    await vi.advanceTimersByTimeAsync(6000);
    await signsIn();
    expect(follow).toHaveBeenCalledTimes(1);
  });

  it("pressed again right after closing it, the second press is the one that counts", async () => {
    const { follow, again, panel } = await pressed(null);
    panel(true);
    panel(false);
    await vi.advanceTimersByTimeAsync(1000);
    again();
    panel(true);
    await vi.advanceTimersByTimeAsync(10_000);
    await signsIn();
    expect(follow).toHaveBeenCalledTimes(1);
  });

  it("a guest asked to secure their account closes it: securing it later follows nobody", async () => {
    const { follow, panel } = await pressed(null, { guest: true });
    panel(true);
    await vi.advanceTimersByTimeAsync(2000);
    panel(false);
    await vi.advanceTimersByTimeAsync(5000);
    await signsIn();
    expect(follow).not.toHaveBeenCalled();
  });
});
