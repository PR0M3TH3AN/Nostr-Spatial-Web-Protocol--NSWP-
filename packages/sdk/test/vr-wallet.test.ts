import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VR_FILES_TAB, VR_WALLET_TAB } from "../src/ui/apps.js";
import { PAY_UNHEARD, type PayAnswer } from "../src/pay-answer.js";

/**
 * BitLogin's wallet and Files, drawn in the menu, the VR way (ui/vr-wallet.ts). The signer is a stand-in; the menu is
 * the kit's own model, so what is checked is what both menus, flat and headset, draw from.
 */
const fake = {
  state: "unlocked",
  vr: ["wallet", "files"] as string[],
  watchers: new Set<() => void>(),
  claims: 0,
  saved: [] as string[],
  onChange(fn: () => void) {
    this.watchers.add(fn);
    return () => this.watchers.delete(fn);
  },
  walletState: vi.fn(async () => ({ balance: 1200, mints: [{ mint: "https://mint.example", sats: 1200 }] })),
  walletReceive: vi.fn(async (sats: number) => ({ invoice: "lnbc1u1pexample", quote: "q1", sats })),
  walletClaim: vi.fn(async () => (++fake.claims >= 2 ? { balance: 1300, mints: [], claimed: true } : { balance: 1200, mints: [], claimed: false })),
  walletSendAnswer: vi.fn(async (): Promise<PayAnswer> => ({ is: "paid", preimage: null, proven: false })),
  walletTake: vi.fn(async () => ({ balance: 1500, mints: [] })),
  filesList: vi.fn(async () => [
    { id: "f1", name: "notes.txt", size: 11, type: "text/plain", private: true, folder: "Notes" },
    { id: "f2", name: "song.ogg", size: 4096, type: "audio/ogg", private: false, folder: "" },
  ]),
  fileOpen: vi.fn(async (id: string) => (id === "f1" ? { name: "notes.txt", type: "text/plain", bytes: new TextEncoder().encode("hello world") } : { name: "song.ogg", type: "audio/ogg", bytes: new Uint8Array(4) })),
  fileSave: vi.fn(async (f: { name: string }) => (fake.saved.push(f.name), { name: f.name, size: 1, private: true })),
};
const flush = async () => {
  for (let i = 0; i < 6; i++) await Promise.resolve();
};

let w: typeof import("../src/ui/vr-wallet.js");
let save: typeof import("../src/save-file.js");
let createControls: typeof import("../src/ui/model.js").createControls;
beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  Object.assign(fake, { vr: ["wallet", "files"], watchers: new Set(), claims: 0, saved: [] });
  vi.doMock("../src/ui/identity.js", () => ({ worldSigner: () => fake }));
  w = await import("../src/ui/vr-wallet.js");
  save = await import("../src/save-file.js");
  ({ createControls } = await import("../src/ui/model.js"));
});
afterEach(() => {
  vi.doUnmock("../src/ui/identity.js");
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function menu() {
  const controls = createControls({ title: "A world" });
  const said: string[] = [];
  controls.onSay((t) => said.push(t));
  controls.addSection(w.vrWalletSection());
  controls.addSection(w.vrFilesSection());
  controls.add(...w.vrWalletActions(controls), ...w.vrFilesActions(controls));
  for (const fn of fake.watchers) fn();
  const tab = (id: string) => controls.view().sections.find((s) => s.id === id);
  const ids = (id: string) => tab(id)?.items.map((i) => i.id) ?? [];
  return { controls, said, tab, ids };
}

describe("the wallet, drawn in the menu", () => {
  it("shows what it holds, as BitLogin read it, with Receive, Pay and Take", async () => {
    const m = menu();
    await flush();
    expect(m.tab(VR_WALLET_TAB)!.card).toMatchObject({ title: "1,200 sats", tag: "BitLogin wallet", sub: "1,200 sats at mint.example" });
    expect(m.ids(VR_WALLET_TAB)).toEqual(["wallet-receive", "wallet-send", "wallet-take", "wallet-refresh"]);
  });

  it("receives: an invoice to scan, waiting for the payment, claimed, then back with what arrived", async () => {
    const m = menu();
    await flush();
    m.controls.run("wallet-receive", "100");
    await flush();
    expect(fake.walletReceive).toHaveBeenCalledWith(100);
    expect(m.tab(VR_WALLET_TAB)!.card).toMatchObject({ title: "Receive 100 sats", acts: ["wallet-copy-invoice", "wallet-back"] });
    expect(m.tab(VR_WALLET_TAB)!.items.find((i) => i.id === "wallet-copy-invoice")).toMatchObject({ kind: "copy", copy: "lnbc1u1pexample" });
    await vi.advanceTimersByTimeAsync(w.VR_RECEIVE.everyMs);
    expect(m.tab(VR_WALLET_TAB)!.card?.title).toBe("Receive 100 sats");
    await vi.advanceTimersByTimeAsync(w.VR_RECEIVE.everyMs);
    expect(m.said).toContain("100 sats arrived in your wallet.");
    expect(m.tab(VR_WALLET_TAB)!.card?.title).toBe("1,300 sats");
  });

  it("asks for a number before it makes an invoice, and pays and takes through the signer", async () => {
    const m = menu();
    await flush();
    m.controls.run("wallet-receive", "lots");
    await flush();
    expect(fake.walletReceive).not.toHaveBeenCalled();
    m.controls.run("wallet-send", "lnbc10n1pexample");
    await flush();
    expect(fake.walletSendAnswer).toHaveBeenCalledWith("lnbc10n1pexample");
    expect(m.said).toContain("Paid.");
    m.controls.run("wallet-take", "cashuAexampletokenexample");
    await flush();
    expect(m.said).toContain("Taken. Your wallet holds 1,500 sats.");
  });

  it("says a payment may have gone where nothing was heard, and nothing of money after a No or BitLogin's own words", async () => {
    const m = menu();
    await flush();
    const after = async (answer: PayAnswer) => {
      m.said.length = 0;
      fake.walletSendAnswer.mockResolvedValueOnce(answer);
      m.controls.run("wallet-send", "lnbc10n1pexample");
      await flush();
      return [...m.said];
    };
    expect(await after({ is: "unanswered" })).toEqual([PAY_UNHEARD]);
    expect(await after({ is: "refused", words: null })).toEqual([PAY_UNHEARD]);
    expect(await after({ is: "refused", words: "Add sats, then ask again." })).toEqual([]);
    expect(await after({ is: "declined" })).toEqual([]);
  });

  it("isn't there where the visitor didn't choose it", () => {
    fake.vr = [];
    const m = menu();
    expect(m.tab(VR_WALLET_TAB)).toBeUndefined();
    expect(m.tab(VR_FILES_TAB)).toBeUndefined();
  });
});

describe("Files, drawn in the menu", () => {
  it("lists them; one opened is on the card, words as words; Back returns", async () => {
    const m = menu();
    await flush();
    expect(m.tab(VR_FILES_TAB)!.items.filter((i) => i.id.startsWith("files-") && i.id !== "files-refresh").map((i) => i.label)).toEqual(["notes.txt · 11 bytes · Notes", "song.ogg · 4 KB"]);
    m.controls.run("files-0");
    await flush();
    expect(m.tab(VR_FILES_TAB)!.card).toMatchObject({ title: "notes.txt", text: "hello world", sub: "text/plain · 11 bytes · Notes · private", acts: ["files-back"] });
    m.controls.run("files-back");
    await flush();
    expect(m.tab(VR_FILES_TAB)!.card?.title).toBe("2 files");
    m.controls.run("files-1");
    await flush();
    expect(m.said).toContain("song.ogg can't be shown in VR. Its name and size are on the card.");
  });

  it("keeps a picture taken in a headset in their files, through the signer", async () => {
    menu();
    expect(save.keepsElsewhere()).toBe(true);
    expect(await save.keepElsewhere(new Blob([new Uint8Array([1])], { type: "image/png" }), "shot.png")).toBe(true);
    expect(fake.saved).toEqual(["shot.png"]);
    fake.vr = [];
    expect(save.keepsElsewhere()).toBe(false);
  });
});
