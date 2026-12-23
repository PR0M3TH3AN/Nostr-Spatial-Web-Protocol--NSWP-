import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createControls } from "../src/ui/model.js";
import { accountAction, filesAction, libraryAction, OWN_PAGE_WINDOWS, useWorldSigner, walletAction } from "../src/ui/identity.js";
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

    it(`${which}: no such window at a desk, in another browser, for a guest, or from a signer that has no page to give`, () => {
      const never = (with_: Partial<WorldSigner> = {}) => {
        const { row } = setUp(make, with_);
        expect(row.hidden?.()).toBe(true);
        void row.act();
        expect(opened).not.toHaveBeenCalled();
      };
      presenting = false;
      never();
      presenting = true;
      windows = false;
      never();
      windows = true;
      never({ guest: true });
      never({ page: null });
      never({ page: undefined });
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

  for (const [which, make, tab] of [["files", filesAction, "show:bl-files"], ["wallet", walletAction, "show:bl-wallet"]] as const)
    it(`${which}: with "Use BitLogin inside VR" chosen, the window here, and the menu's own tab in any other browser`, () => {
      const here = setUp(make, { vr: [which] });
      void here.row.act();
      expect(opened).toHaveBeenCalledTimes(1);
      expect(here.signal).not.toHaveBeenCalledWith(tab);
      windows = false;
      const elsewhere = setUp(make, { vr: [which] });
      void elsewhere.row.act();
      expect(opened).toHaveBeenCalledTimes(1);
      expect(elsewhere.signal).toHaveBeenCalledWith(tab);
    });
});
