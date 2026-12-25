import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VR_CONFIRM, type VrConfirm } from "@nswp/core";
import { boxAt, laySheet } from "../src/menu-drawing.js";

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
  answered: new Set<(how: { confirm: string; is: "done" | "refused" | "unheard"; words: string }) => void>(),
  onAnswered(fn: (how: { confirm: string; is: "done" | "refused" | "unheard"; words: string }) => void) {
    this.answered.add(fn);
    return () => void this.answered.delete(fn);
  },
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
  Object.assign(fake, { state: "unlocked", guest: null, phoneSignIns: 0, unlocks: 0, phoneCreates: 0, secures: 0, vr: ["wallet", "files", "buy", "post", "lists"], confirming: null, presses: [], watchers: new Set(), words: new Set(), answered: new Set() });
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

  it("comes up on its own tab, in BitLogin's words and amounts, with the yes taken only after 0.9 s", async () => {
    const m = menu();
    ask({ confirm: "ab".repeat(12), what: "buy", title: "A hat", seller: "A seller", sats: 600, total: 600, fee: 3, service: "api.bitunlock.network", lines: [{ role: "seller", sats: 600, paid: false, label: "A seller" }] });
    expect(m.signals).toContain(`show:${mod.VR_ASKS_TAB}`);
    const card = m.tab()!.card!;
    expect(card).toMatchObject({ title: "A hat", tag: "BitLogin asks", proven: false });
    expect(card.sub).toBe("600 sats · at most 3 sats for routing · from A seller · through api.bitunlock.network");
    expect(m.ids()).toEqual(["bitlogin-asks-no", "bitlogin-asks-yes", "bitlogin-asks-line-0"]);
    expect(m.tab()!.items.find((i) => i.id === "bitlogin-asks-line-0")).toMatchObject({ kind: "line", label: "A seller: 600 sats" });
    expect(m.tab()!.items.find((i) => i.id === "bitlogin-asks-no")?.label).toBe("Don't pay");
    // Pressed too soon: nothing is answered, and the menu says to press again.
    m.controls.run("bitlogin-asks-yes");
    await Promise.resolve();
    expect(fake.presses).toEqual([]);
    vi.advanceTimersByTime(VR_CONFIRM.guardMs);
    expect(m.ids()).toContain("bitlogin-asks-yes");
    expect(m.tab()!.items.find((i) => i.id === "bitlogin-asks-yes")?.label).toBe("Buy for 600 sats");
    expect(m.controls.run("bitlogin-asks-yes")).toBe(true);
    await Promise.resolve();
    expect(fake.presses).toEqual([[true, undefined]]);
  });

  it("moves neither answer once the yes can be pressed: a press meant for the no never finds the yes there", () => {
    const m = menu();
    const measure = (text: string, font: string) => text.length * 0.55 * Number(/ ([\d.]+)px /.exec(font)![1]);
    const where = () => {
      const L = laySheet(m.controls.view(), mod.VR_ASKS_TAB, { measure, width: 780 });
      return ["bitlogin-asks-yes", "bitlogin-asks-no"].map((id) => {
        const b = boxAt(L, `act:${id}`, 0);
        return b && [b.x, b.y, b.w, b.h];
      });
    };
    const buy: VrConfirm = { confirm: "ab".repeat(12), what: "buy", title: "A hat", sats: 600, total: 600 };
    const allow: VrConfirm = { confirm: "aa".repeat(12), what: "allow", site: "https://museum.example", accounts: [{ n: 1, name: "Ada" }, { n: 2, name: "Ada at work" }] as never, chosen: 1 };
    for (const c of [buy, allow]) {
      ask(c);
      const first = where();
      expect(first.every(Boolean), c.what).toBe(true);
      vi.advanceTimersByTime(VR_CONFIRM.guardMs + 50);
      expect(where(), c.what).toEqual(first);
    }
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

  const PAY: VrConfirm = { confirm: "ba".repeat(12), what: "pay", title: "Tip Ada 21 sats?", sats: 21, fee: 2 };
  const ALLOW: VrConfirm = { confirm: "bb".repeat(12), what: "allow", site: "https://gallery.example", siteName: "the Gallery", accounts: [{ n: 1, name: "Ben" }] as never, chosen: 1 };
  const hears = (is: "done" | "refused" | "unheard", c: VrConfirm, words = "") => {
    for (const fn of fake.answered) fn({ confirm: c.confirm, is, words });
  };
  /** Pressed, and answered: what stands in its place, with its buttons. */
  const answered = async (c: VrConfirm, is?: "done" | "refused" | "unheard", words = "") => {
    const m = menu();
    const said: string[] = [];
    m.controls.onSay((t) => said.push(t));
    ask(c);
    vi.advanceTimersByTime(VR_CONFIRM.guardMs);
    m.controls.run("bitlogin-asks-yes");
    await Promise.resolve();
    if (is) hears(is, c, words);
    const card = () => m.tab()?.card;
    return { ...m, said, card, press: async (id: string) => (m.controls.run(id), await Promise.resolve()) };
  };

  it("fades what takes no press yet, and tells once more as it does", async () => {
    const m = menu();
    ask(ALLOW);
    const yes = () => m.tab()!.items.find((i) => i.id === "bitlogin-asks-yes")!;
    expect([yes().waits, m.tab()!.items.find((i) => i.id === "bitlogin-asks-no")!.waits]).toEqual([true, undefined]);
    const before = m.signals.length;
    vi.advanceTimersByTime(VR_CONFIRM.guardMs + 20);
    expect(yes().waits).toBeUndefined();
    expect(m.signals.length).toBeGreaterThan(before);
    // Come into sight again, at a wrist turned up for it: its moment begins again.
    m.controls.signal("menuOpen");
    m.controls.run("bitlogin-asks-yes");
    await Promise.resolve();
    expect([yes().waits, fake.presses]).toEqual([true, []]);
  });

  it("answers a yes at once, says that it is done, and goes back by itself: two seconds, three for a payment", async () => {
    for (const [c, doing, done, ms] of [[ALLOW, "Allowing…", "Allowed", 2000], [PAY, "Paying…", "Paid", 3000]] as const) {
      const m = await answered(c);
      expect(m.card()).toMatchObject({ title: doing, tag: "BitLogin", sign: "working" });
      expect(m.ids()).toEqual(["bitlogin-asks-close"]);
      hears("done", c);
      expect(m.card()).toMatchObject({ title: done, sign: "done" });
      vi.advanceTimersByTime(ms - 1);
      expect(m.signals).not.toContain(`away:${mod.VR_ASKS_TAB}`);
      vi.advanceTimersByTime(1);
      expect(m.signals).toContain(`away:${mod.VR_ASKS_TAB}`);
      expect(m.tab()).toBeUndefined();
    }
  });

  it("keeps a failure until they press, and never says one of money", async () => {
    const m = await answered(ALLOW, "unheard");
    vi.advanceTimersByTime(60_000);
    expect(m.card()).toMatchObject({ title: "That didn't work", text: "BitLogin didn't answer. Nothing was allowed.", sign: "failed" });
    await m.press("bitlogin-asks-close");
    expect(m.tab()).toBeUndefined();

    const p = await answered(PAY, "unheard");
    vi.advanceTimersByTime(60_000);
    expect(p.card()).toMatchObject({ title: "We don't know yet", text: "Your 21 sats may have gone. Look before you try again.", sign: "unknown" });
    expect(p.tab()!.items.map((i) => i.label)).toEqual(["Close", "Look again"]);
    await p.press("bitlogin-asks-again");
    expect([p.tab(), fake.presses.filter(([yes]) => yes).length]).toEqual([undefined, 2]);
  });

  it("shows BitLogin's own words where it didn't do it, whole", async () => {
    const m = await answered(PAY, "refused", "Add sats, then ask again.");
    expect(m.card()).toMatchObject({ title: "BitLogin's answer", text: "Add sats, then ask again." });
    expect(m.tab()!.items.map((i) => i.label)).toEqual(["Close"]);
  });

  it("says an Allow failed after twenty seconds of nothing, and a yes that comes later still counts", async () => {
    const m = await answered(ALLOW);
    vi.advanceTimersByTime(20_000);
    expect(m.card()!.title).toBe("That didn't work");
    hears("done", ALLOW);
    expect(m.card()!.title).toBe("Allowed");
  });

  it("offers Try again where it knows what they pressed, and that is pressed once more", async () => {
    const m = menu();
    const pressed = vi.fn(() => ask(ALLOW));
    m.controls.add({ id: "follow", section: "you", label: "Follow Ada", act: pressed });
    m.controls.run("follow");
    await Promise.resolve();
    vi.advanceTimersByTime(VR_CONFIRM.guardMs);
    m.controls.run("bitlogin-asks-yes");
    await Promise.resolve();
    hears("unheard", ALLOW);
    expect(m.tab()!.items.map((i) => i.label)).toEqual(["Close", "Try again"]);
    m.controls.run("bitlogin-asks-again");
    await Promise.resolve();
    expect(pressed).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(VR_CONFIRM.guardMs);
    m.controls.run("bitlogin-asks-again");
    await Promise.resolve();
    vi.advanceTimersByTime(0);
    await Promise.resolve();
    expect(pressed).toHaveBeenCalledTimes(2);
  });

  it("takes the menu closed on a question for a no, and after a yes only puts it away", async () => {
    const m = menu();
    ask(ALLOW);
    m.controls.signal(`closed:${mod.VR_ASKS_TAB}`);
    expect([fake.presses, m.tab()]).toEqual([[[false, undefined, 1]], undefined]);
    const p = await answered(PAY);
    p.controls.signal(`closed:${mod.VR_ASKS_TAB}`);
    expect([p.tab(), fake.presses.at(-1)]).toEqual([undefined, [true, undefined]]);
  });

  it("shows a long Allow in part, with what is sensitive always in sight and the rest a press away", async () => {
    const m = menu();
    const read = Array.from({ length: 8 }, (_, i) => ({ group: "Read", words: `Read thing ${i + 1}`, sensitive: false }));
    ask({ ...ALLOW, allows: [...read, { group: "Private", words: "Read your private messages", sensitive: true }] });
    const lines = () => m.tab()!.items.filter((i) => i.kind === "line").map((i) => i.label);
    expect(lines()).toEqual(["Read", "Read thing 1", "Read thing 2", "Read thing 3", "Private", "Sensitive: Read your private messages"]);
    expect(m.tab()!.items.find((i) => i.id === "bitlogin-asks-more")).toMatchObject({ label: "More info", detail: "And 5 more it could do" });
    m.controls.run("bitlogin-asks-more");
    await Promise.resolve();
    expect(lines()).toHaveLength(11);
  });

  it("adds no sign-in rows of its own: the You tab's own rows sign in from a phone and keep a guest, in every mode", () => {
    fake.guest = true;
    expect(menu(true).you()).not.toContain("sign-in-from-phone");
    expect(menu(true).you()).not.toContain("create-from-phone");
  });
});
