import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signerMessage } from "@nswp/core";

/**
 * Follow pressed signed out, and the sign-in's window closed without a yes: what they pressed is let go, however soon
 * they closed it, so signing in later for something else follows nobody. The kit's own signer (signer.ts), its look at
 * the window (window-gone.ts) and the kept press (ui/sign-in-here.ts) are real; the sign-in address and window are stand-ins.
 */
const SIGN_IN = "https://signin.example";
const ME = "a".repeat(64);
let hear: ((e: { source: unknown; origin: string; data: unknown }) => void)[] = [];
let frameWindow: { postMessage: ReturnType<typeof vi.fn> };
let win: { closed: boolean; focus: () => void };
const say = (reply: Record<string, unknown>) => hear.forEach((fn) => fn({ source: frameWindow, origin: SIGN_IN, data: signerMessage(reply as Parameters<typeof signerMessage>[0]) }));

/** Follow pressed, with a sign-in window that says `closed` as `reads` has it, in milliseconds since it was opened. */
const pressed = async (reads: (ms: number) => boolean) => {
  const { createWorldSigner } = await import("../src/signer.js");
  const { useWorldSigner, signerAction } = await import("../src/ui/identity.js");
  const { signInFirst } = await import("../src/ui/sign-in-here.js");
  const { createControls } = await import("../src/ui/model.js");
  let from = 0;
  vi.stubGlobal("window", Object.assign(window, { open: () => ((from = Date.now()), (win = { get closed() { return reads(Date.now() - from); }, focus: () => {} })) }));
  const signer = createWorldSigner({ at: { signer: `${SIGN_IN}/signer/`, window: `${SIGN_IN}/connect/` } } as Parameters<typeof createWorldSigner>[0]);
  useWorldSigner(signer);
  const c = createControls({ title: "A world" });
  c.add(signerAction(c));
  await vi.advanceTimersByTimeAsync(0);
  say({ t: "ready" });
  say({ t: "state", unlocked: false });
  const follow = vi.fn(() => "You follow Ada.");
  signInFirst(c, "Sign in to follow people.", { more: "follows", then: follow });
  return { follow, signer };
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
  for (const at of [100, 1500])
    it(`closed after ${at} ms: signing in five seconds later follows nobody`, async () => {
      const { follow, signer } = await pressed((ms) => ms >= at);
      expect(signer.signingIn).toBe(true);
      await vi.advanceTimersByTimeAsync(at + 5000);
      await signsIn();
      expect(signer.state).toBe("unlocked");
      expect(follow).not.toHaveBeenCalled();
    });

  it("left open, a yes follows", async () => {
    const { follow } = await pressed(() => false);
    await vi.advanceTimersByTimeAsync(6000);
    await signsIn();
    expect(follow).toHaveBeenCalledTimes(1);
  });

  it("a window that reads closed from the start is up all the same: a yes there follows", async () => {
    const { follow } = await pressed(() => true);
    await vi.advanceTimersByTimeAsync(6000);
    await signsIn();
    expect(follow).toHaveBeenCalledTimes(1);
  });
});
