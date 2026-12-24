import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createControls } from "../src/ui/model.js";
import { ownAppAction } from "../src/ui/app-tabs.js";
import { accountAction, libraryAction, OWN_PAGE_WINDOWS, useWorldSigner } from "../src/ui/identity.js";
import { hostVrAside } from "../src/ui/vr-aside.js";
import type { WorldSigner } from "../src/signer.js";

/**
 * The visitor's Files, Wallet, Purchases and account from a headset, in a browser that shows a page's window there
 * (BitBrowser): their sign-in address's own page, over the world (docs/plans/files-money-and-agents-everywhere.md).
 */
const PAGE = "https://signin.example/connect/";
let presenting = true;
let windows = true;
let payment = false;
const opened = vi.fn((..._a: unknown[]) => null);

const signer = (with_: Partial<WorldSigner> = {}): WorldSigner =>
  ({ state: "unlocked", guest: false, pubkey: "ab".repeat(32), host: "signin.example", page: PAGE, panel: false, vr: [], more: [], offers: null, asking: false, unanswered: false, confirming: null, paymentFirst: () => payment, want: () => true, onChange: () => () => {}, onRefusedWords: () => () => {}, dispose() {}, ...with_ }) as unknown as WorldSigner;

const filesAction: typeof accountAction = (controls, opts) => ownAppAction(controls, "files", opts);
const walletAction: typeof accountAction = (controls, opts) => ownAppAction(controls, "wallet", opts);
const ROWS = [
  ["account", accountAction, PAGE],
  ["files", filesAction, `${PAGE}?in=menu#files`],
  ["library", libraryAction, `${PAGE}#purchases`],
  ["wallet", walletAction, `${PAGE}?in=menu#wallet`],
] as const;

const setUp = (make: (typeof ROWS)[number][1], with_: Partial<WorldSigner> = {}) => {
  useWorldSigner(signer(with_));
  const controls = createControls({ title: "A world" });
  const end = vi.fn(async () => {});
  hostVrAside(controls, { presenting: () => presenting, end, back: vi.fn(), openFromHere: vi.fn() });
  return { row: make(controls, { presenting: () => presenting }), said: vi.spyOn(controls, "say"), signal: vi.spyOn(controls, "signal"), end };
};

beforeEach(() => {
  presenting = windows = true;
  payment = false;
  opened.mockClear();
  vi.stubGlobal("nswp", { can: (name: string) => name === "windows" && windows });
  vi.stubGlobal("window", { open: opened, addEventListener: () => {}, removeEventListener: () => {} });
});
afterEach(() => vi.unstubAllGlobals());

describe("their own pages over the world, where the browser shows a page's window in the headset", () => {
  for (const [which, make, address] of ROWS) {
    it(`${which}: offered without a panel, opened at its address with no handle, the session kept`, () => {
      const { row, said, end } = setUp(make);
      expect(row.hidden?.()).toBe(false);
      void row.act();
      expect(opened.mock.calls).toEqual([[address, "_blank", "noopener"]]);
      expect(said.mock.calls.map((c) => c[0])).toEqual([OWN_PAGE_WINDOWS[which].says]);
      expect(end).not.toHaveBeenCalled();
    });

    it(`${which}: that window rather than the client's panel, which can't be seen in a headset`, () => {
      const { row } = setUp(make, { panel: true });
      void row.act();
      expect(opened).toHaveBeenCalledTimes(1);
    });

    it(`${which}: no such window for a guest, or from a signer that has no page to give`, () => {
      for (const with_ of [{ guest: true }, { page: null }, { page: undefined }] as Partial<WorldSigner>[]) {
        const { row } = setUp(make, with_);
        expect(row.hidden?.()).toBe(true);
        void row.act();
        expect(opened).not.toHaveBeenCalled();
      }
      expect(setUp(make, { state: "locked" }).row.hidden?.()).toBe(true);
    });

    it(`${which}: nothing opens while a payment is open`, () => {
      payment = true;
      const { row, said } = setUp(make);
      void row.act();
      expect(opened).not.toHaveBeenCalled();
      expect(said).not.toHaveBeenCalled();
    });
  }

  // Files and Wallet open elsewhere too, each from its own tab: app-tabs.test.ts.
  for (const [which, make] of [ROWS[0], ROWS[2]])
    it(`${which}: no such window at a desk, or in another browser`, () => {
      for (const [inHeadset, shows] of [[false, true], [true, false]] as const) {
        [presenting, windows] = [inHeadset, shows];
        const { row } = setUp(make);
        expect(row.hidden?.()).toBe(true);
        void row.act();
        expect(opened).not.toHaveBeenCalled();
      }
    });
});
