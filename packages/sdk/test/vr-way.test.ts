import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VR_CONFIRM, type VrConfirm } from "@nswp/core";

/**
 * BitLogin's questions drawn in the menu, the VR way (ui/vr-way.ts). The signer is a stand-in holding the question;
 * the menu is the kit's own model, so what is checked is what both menus, flat and headset, draw from.
 */
type Shown = VrConfirm & { shown: number };
const fake = {
  state: "unlocked" as string,
  guest: null as boolean | null,
  host: "bitlogin.network",
  panel: false,
  vr: ["wallet", "files", "buy", "post", "lists"] as string[],
  confirming: null as Shown | null,
  presses: [] as [boolean, string | undefined, number?][],
  watchers: new Set<() => void>(),
  words: new Set<(w: string) => void>(),
  onChange(fn: () => void) {
    this.watchers.add(fn);
    return () => this.watchers.delete(fn);
  },
  onRefusedWords(fn: (w: string) => void) {
    this.words.add(fn);
    return () => this.words.delete(fn);
  },
  confirm(yes: boolean, file?: string, account?: number) {
    if (!this.confirming || (yes && Date.now() - this.confirming.shown < VR_CONFIRM.guardMs)) return false;
    this.presses.push(account === undefined ? [yes, file] : [yes, file, account]);
    this.confirming = null;
    return true;
  },
  vrOff() {
    this.vr = [];
  },
  unlocks: 0,
  unlock() {
    this.unlocks++;
    return true;
  },
  createFromPhone() {
    this.phoneCreates++;
    return { opened: true, done: Promise.resolve(true) };
  },
  phoneCreates: 0,
  secures: 0,
  secureInWindow() {
    this.secures++;
    return true;
  },
  name: "Test Person" as string | null,
  phoneSignIns: 0,
  signInFromPhone() {
    this.phoneSignIns++;
    return { opened: true, done: Promise.resolve(true) };
  },
};
const ask = (c: VrConfirm) => {
  fake.confirming = { ...c, shown: Date.now() };
  for (const fn of fake.watchers) fn();
};

let mod: typeof import("../src/ui/vr-way.js");
let createControls: typeof import("../src/ui/model.js").createControls;
beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  Object.assign(fake, { state: "unlocked", guest: null, phoneSignIns: 0, unlocks: 0, phoneCreates: 0, secures: 0, vr: ["wallet", "files", "buy", "post", "lists"], confirming: null, presses: [], watchers: new Set(), words: new Set() });
  vi.doMock("../src/ui/identity.js", () => ({ worldSigner: () => fake }));
  mod = await import("../src/ui/vr-way.js");
  ({ createControls } = await import("../src/ui/model.js"));
});
afterEach(() => {
  vi.doUnmock("../src/ui/identity.js");
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function menu(presenting = false) {
  const controls = createControls({ title: "A world" });
  const signals: string[] = [];
  controls.onSignal((s) => signals.push(s));
  controls.addSection({ id: "you", label: "You" });
  controls.addSection(mod.vrWaySection());
  controls.add(...mod.vrWayActions(controls, { presenting: () => presenting }));
  const tab = () => controls.view().sections.find((s) => s.id === mod.VR_ASKS_TAB);
  const ids = () => tab()?.items.map((i) => i.id) ?? [];
  return { controls, signals, tab, ids, you: () => controls.view().sections.find((s) => s.id === "you")?.items.map((i) => i.id) ?? [] };
}

describe("BitLogin's question, drawn in the menu", () => {
  it("isn't there without a question", () => {
    expect(menu().tab()).toBeUndefined();
  });

  it("comes up on its own tab, in BitLogin's words and amounts, with the yes only after 0.9 s", async () => {
    const m = menu();
    ask({ confirm: "ab".repeat(12), what: "buy", title: "A hat", seller: "A seller", sats: 600, total: 600, fee: 3, service: "api.bitunlock.network", lines: [{ role: "seller", sats: 600, paid: false, label: "A seller" }] });
    expect(m.signals).toContain(`show:${mod.VR_ASKS_TAB}`);
    const card = m.tab()!.card!;
    expect(card).toMatchObject({ title: "A hat", tag: "BitLogin asks", proven: false });
    expect(card.sub).toBe("600 sats · at most 3 sats for routing · from A seller · through api.bitunlock.network");
    expect(m.ids()).toEqual(["bitlogin-asks-no", "bitlogin-asks-line-0"]);
    expect(m.tab()!.items.find((i) => i.id === "bitlogin-asks-line-0")).toMatchObject({ kind: "line", label: "A seller: 600 sats" });
    expect(m.tab()!.items.find((i) => i.id === "bitlogin-asks-no")?.label).toBe("Don't pay");
    // Pressed too soon, by its id: not there, so nothing happens.
    expect(m.controls.run("bitlogin-asks-yes")).toBe(false);
    vi.advanceTimersByTime(VR_CONFIRM.guardMs);
    expect(m.ids()).toContain("bitlogin-asks-yes");
    expect(m.tab()!.items.find((i) => i.id === "bitlogin-asks-yes")?.label).toBe("Buy for 600 sats");
    expect(m.controls.run("bitlogin-asks-yes")).toBe(true);
    await Promise.resolve();
    expect(fake.presses).toEqual([[true, undefined]]);
  });

  it("draws a proposed note's words as BitLogin wrote them, and a no answers at once", async () => {
    const m = menu();
    ask({ confirm: "cd".repeat(12), what: "sign", title: "Change your profile", warning: "This world asks to change your profile.", words: ["Name: Ada", "About: hello"] });
    expect(m.tab()!.items.filter((i) => i.kind === "line").map((i) => i.label)).toEqual(["This world asks to change your profile.", "Name: Ada", "About: hello"]);
    expect(m.controls.run("bitlogin-asks-no")).toBe(true);
    await Promise.resolve();
    expect(fake.presses).toEqual([[false, undefined]]);
  });

  it("offers a pick's files, each its own press, and no yes", async () => {
    const m = menu();
    ask({ confirm: "ef".repeat(12), what: "pick", files: [{ id: "f1", name: "a.png", size: 2048, type: "image/png", private: true, folder: "Pictures" }] });
    vi.advanceTimersByTime(VR_CONFIRM.guardMs);
    expect(m.ids()).not.toContain("bitlogin-asks-yes");
    expect(m.tab()!.items.find((i) => i.id === "bitlogin-asks-file-0")?.label).toBe("a.png · 2 KB · Pictures");
    m.controls.run("bitlogin-asks-file-0");
    await Promise.resolve();
    expect(fake.presses).toEqual([[true, "f1"]]);
  });

  it("draws an Allow: BitLogin's headings, the sensitive marked, a choice of account, and Allow and Not now alike", async () => {
    const m = menu();
    ask({ confirm: "aa".repeat(12), what: "allow", site: "https://museum.example", siteName: "The Museum", lasts: 2592000, more: "Paying is allowed on BitLogin's own page.",
      allows: [{ group: "Read", words: "Read your profile", sensitive: false }, { group: "Read", words: "Read your follows", sensitive: false }, { group: "Private", words: "Read your private messages", sensitive: true }],
      accounts: [{ n: 1, name: "Ada", short: "npub1ada…", color: "#aabbcc" }, { n: 2, name: "Ada at work", short: "npub1wrk…" }], chosen: 1 });
    const card = m.tab()!.card!;
    expect(card).toMatchObject({ title: "Allow The Museum?", sub: "https://museum.example · for 30 days", text: "As Ada · npub1ada…", color: "#aabbcc" });
    const lines = m.tab()!.items.filter((i) => i.kind === "line");
    expect(lines.map((i) => i.label)).toEqual(["Read", "Read your profile", "Read your follows", "Private", "Sensitive: Read your private messages", "Paying is allowed on BitLogin's own page."]);
    expect(lines.filter((i) => i.tone === "warn").map((i) => i.label)).toEqual(["Private", "Sensitive: Read your private messages"]);
    expect(m.tab()!.items.find((i) => i.id === "bitlogin-asks-no")?.label).toBe("Not now");
    // The other account, pressed: the card and the answer are it.
    expect(m.tab()!.items.filter((i) => i.id.startsWith("bitlogin-asks-as-")).map((i) => [i.label, i.on])).toEqual([["As Ada · npub1ada…", true], ["As Ada at work · npub1wrk…", false]]);
    m.controls.run("bitlogin-asks-as-1");
    await Promise.resolve();
    expect(m.tab()!.card!.text).toBe("As Ada at work · npub1wrk…");
    vi.advanceTimersByTime(VR_CONFIRM.guardMs);
    const yes = m.tab()!.items.find((i) => i.id === "bitlogin-asks-yes")!;
    expect([yes.label, yes.tone]).toEqual(["Allow", "normal"]);
    m.controls.run("bitlogin-asks-yes");
    await Promise.resolve();
    expect(fake.presses).toEqual([[true, undefined, 2]]);
  });

  it("offers BitLogin's own page for a minute where it said that is where it is done", () => {
    const m = menu();
    expect(m.you()).not.toContain("bitlogin-own-page");
    for (const fn of fake.words) fn(mod.OWN_PAGE_WORDS);
    expect(m.you()).toContain("bitlogin-own-page");
    vi.advanceTimersByTime(VR_CONFIRM.withinMs + 1);
    expect(m.you()).not.toContain("bitlogin-own-page");
  });

  it("says BitLogin inside VR is on, and turns it off from a press", async () => {
    const m = menu();
    expect(m.you()).toContain("vr-way");
    m.controls.run("vr-way");
    await Promise.resolve();
    expect(fake.vr).toEqual([]);
    expect(m.you()).not.toContain("vr-way");
  });

  it("offers Create an account using Phone to a guest in a headset only", () => {
    expect(menu(true).you()).not.toContain("create-from-phone");
    fake.guest = true;
    expect(menu(false).you()).not.toContain("create-from-phone");
    expect(menu(true).you()).toContain("create-from-phone");
  });

  it("offers a guest in a headset Sign In using Phone too, for their real account, and says who they are once in", async () => {
    expect(menu(true).you()).not.toContain("sign-in-from-phone");
    fake.guest = true;
    expect(menu(false).you()).not.toContain("sign-in-from-phone");
    const m = menu(true);
    expect(m.you()).toContain("sign-in-from-phone");
    const said: string[] = [];
    m.controls.onSay((w) => said.push(w));
    m.controls.run("sign-in-from-phone");
    await vi.advanceTimersByTimeAsync(0);
    expect(fake.phoneSignIns).toBe(1);
    expect(said).toContain("You are signed in as Test Person.");
  });

  it("where the browser shows windows in VR, the guest's Sign In opens BitLogin's own window, not the phone's page", async () => {
    vi.stubGlobal("nswp", { can: (name: string) => name === "windows" });
    fake.guest = true;
    const m = menu(true);
    const row = () => m.controls.view().sections.find((s) => s.id === "you")?.items.find((i) => i.id === "sign-in-from-phone");
    expect(row()?.label).toBe("Sign In");
    m.controls.run("sign-in-from-phone");
    await vi.advanceTimersByTimeAsync(0);
    expect(fake.unlocks).toBe(1);
    expect(fake.phoneSignIns).toBe(0);
  });

  it("where the browser shows windows in VR, the guest's Create an account opens BitLogin's own window securing this guest (BitLogin 170), not the phone's page", async () => {
    vi.stubGlobal("nswp", { can: (name: string) => name === "windows" });
    fake.guest = true;
    const m = menu(true);
    const row = () => m.controls.view().sections.find((s) => s.id === "you")?.items.find((i) => i.id === "create-from-phone");
    expect(row()?.label).toBe("Create an account");
    m.controls.run("create-from-phone");
    await vi.advanceTimersByTimeAsync(0);
    expect(fake.secures).toBe(1);
    expect(fake.phoneCreates).toBe(0);
  });

  it("where the browser doesn't say it shows windows (the Quest's own browser), the guest's row stays Sign In using Phone", () => {
    vi.stubGlobal("nswp", { can: () => false });
    fake.guest = true;
    const m = menu(true);
    expect(m.controls.view().sections.find((s) => s.id === "you")?.items.find((i) => i.id === "sign-in-from-phone")?.label).toBe("Sign In using Phone");
  });

  it("where it doesn't, the guest's Create an account stays the phone's page", async () => {
    vi.stubGlobal("nswp", { can: () => false });
    fake.guest = true;
    const m = menu(true);
    expect(m.controls.view().sections.find((s) => s.id === "you")?.items.find((i) => i.id === "create-from-phone")?.label).toBe("Create an account using Phone");
    m.controls.run("create-from-phone");
    await vi.advanceTimersByTimeAsync(0);
    expect(fake.phoneCreates).toBe(1);
    expect(fake.secures).toBe(0);
  });
});
