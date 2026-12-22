import { beforeEach, describe, expect, it, vi } from "vitest";
import { createControls } from "../src/ui/model.js";
import { accountAction, filesAction, keepGuestAction, libraryAction, otherSignInAction, signerAction, switchAccountAction, useWorldSigner, walletAction } from "../src/ui/identity.js";
import { vrWayActions } from "../src/ui/vr-way.js";
import { askWorldSigner } from "../src/signer-ask.js";
import type { WorldSigner } from "../src/signer.js";

/**
 * While a payment is open (`WorldSigner.paymentFirst`), no row of the You tab opens another of the sign-in address's
 * pages, and none says a window was refused: the kit's one line is said by the signer. The signer is a stand-in.
 */
const pages = { unlock: vi.fn(() => true), secureInWindow: vi.fn(() => true), signInFromPhone: vi.fn(() => ({ opened: true, done: Promise.resolve(false) })), createFromPhone: vi.fn(() => ({ opened: true, done: Promise.resolve(false) })) };
let open = true;
const signer = (state: "locked" | "unlocked", guest: boolean): WorldSigner =>
  ({ ...pages, state, guest, pubkey: "ab".repeat(32), host: "signin.example", panel: false, vr: [], more: [], offers: null, asking: false, unanswered: false, confirming: null, paymentFirst: () => open, want: () => true, onChange: () => () => {}, onRefusedWords: () => () => {}, dispose() {} }) as unknown as WorldSigner;
const calls = () => Object.values(pages).reduce((sum, fn) => sum + fn.mock.calls.length, 0);

beforeEach(() => {
  open = true;
  for (const fn of Object.values(pages)) fn.mockClear();
});

describe("the You tab while a payment is open", () => {
  const rows = [
    ["sign in", "locked", false, signerAction],
    ["other ways to sign in", "locked", false, otherSignInAction],
    ["keep this guest", "unlocked", true, keepGuestAction],
    ["switch account", "unlocked", false, switchAccountAction],
  ] as const;
  for (const [what, state, guest, make] of rows)
    it(`${what}: opens nothing and says nothing of its own, and opens once the payment is over`, () => {
      useWorldSigner(signer(state, guest));
      const controls = createControls({ title: "A world" });
      const said = vi.spyOn(controls, "say");
      const row = make(controls);
      void row.act();
      expect(calls()).toBe(0);
      expect(said).not.toHaveBeenCalled();
      open = false;
      void row.act();
      expect(calls()).toBe(1);
    });

  it("account, files, library and wallet say nothing of a page that couldn't be shown", () => {
    useWorldSigner(signer("unlocked", false));
    const controls = createControls({ title: "A world" });
    const said = vi.spyOn(controls, "say");
    for (const make of [accountAction, filesAction, libraryAction, walletAction]) void make(controls).act();
    expect(said).not.toHaveBeenCalled();
  });

  it("asking for more says to finish the payment first, and opens nothing", () => {
    useWorldSigner(signer("unlocked", false));
    const ask = askWorldSigner(createControls({ title: "A world" }), { presenting: () => false });
    expect(ask("follows", "follow people", () => {})).toBe("Finish the payment that's open first.");
    expect(calls()).toBe(0);
  });

  it("a payment drawn in VR comes back up as the line is said", () => {
    let words: (w: string) => void = () => {};
    const s = { ...signer("unlocked", false), vr: ["buy"], confirming: { confirm: "ab".repeat(12), what: "buy", shown: 0 }, onRefusedWords: (fn: typeof words) => ((words = fn), () => {}) } as unknown as WorldSigner;
    useWorldSigner(s);
    const controls = createControls({ title: "A world" });
    vrWayActions(controls);
    const signal = vi.spyOn(controls, "signal");
    const said = vi.spyOn(controls, "say");
    words("Finish the payment that's open first.");
    expect(said).toHaveBeenCalledWith("Finish the payment that's open first.");
    expect(signal.mock.calls.flat().some((x) => String(x).startsWith("show:"))).toBe(true);
  });
});
