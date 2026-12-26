import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Out of VR for a moment (ui/vr-aside.ts), kept rare. The owner, 2026-11-25: "the only thing that should force us
 * out of VR is the initial phone pairing and the browsers immurrsive VR site to site limitation". So this reads the
 * kit's own source: nothing still tells a visitor to leave the headset by hand, every way out is `outOfVr` for one of
 * the few reasons, and the places that do it are exactly these. A new one fails here until it is added on purpose.
 */
const src = join(dirname(fileURLToPath(import.meta.url)), "..", "src");
const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : f.endsWith(".ts") ? [join(dir, f)] : []));
const sources = files(src).map((f) => ({ file: relative(src, f).replaceAll("\\", "/"), text: readFileSync(f, "utf8") }));

/**
 * Every place the kit goes out of VR, and why. Signing in from a phone is the one the owner means to stay, and making
 * a guest an account from the phone (ui/vr-way.ts) goes with it: the pairing. A `vrOrAside` place goes out only where
 * the visitor didn't choose BitLogin inside VR for that part, and counts here as a way out. ui/vr-way.ts's "Open
 * BitLogin's own page" takes the way out its question's part would (`vrAsideFor`, typed to `VrAsideWhy`).
 */
const PLACES = [
  // Their one yes to sending comments to their own agent sessions, on BitLogin's page and never on a card of the world's.
  ["comment-tool.ts", "allow"],
  ["front-room.ts", "buy"],
  ["menu-press.ts", "file"],
  ["room-controls.ts", "allow"],
  ["room-controls.ts", "buy"],
  ["signer-ask.ts", "allow"],
  // The You tab (docs/backlog/you-menu-overhaul.md): its things in the client's panel (files; account, purchases and
  // wallet as "wallet"); signing in from the phone, and a guest kept as an account from it, the pairing ("phone");
  // a guest kept in BitLogin's window, and You's older Secure for other tabs ("secure"); the other ways, switching
  // account, and the older Sign in where BitBrowser shows windows ("sign-in"). ui/vr-way.ts has none of its own now.
  ["ui/identity.ts", "files"],
  ["ui/identity.ts", "phone"],
  ["ui/identity.ts", "phone"],
  ["ui/identity.ts", "phone"],
  ["ui/identity.ts", "secure"],
  ["ui/identity.ts", "secure"],
  ["ui/identity.ts", "sign-in"],
  ["ui/identity.ts", "sign-in"],
  ["ui/identity.ts", "sign-in"],
  ["ui/identity.ts", "wallet"],
  ["ui/identity.ts", "wallet"],
  ["ui/identity.ts", "wallet"],
];

describe("going out of VR, kept to a few", () => {
  it("is never left to the visitor: no line tells them to leave the headset themselves", () => {
    for (const { file, text } of sources) for (const words of ["Leave the headset view", "leave the headset view", "can't be seen from inside a headset", "Step out of the headset", "can't be seen from in here"]) expect(text.includes(words), `${file}: "${words}"`).toBe(false);
  });

  it("is only ever outOfVr, for one of the few reasons, at exactly these places", async () => {
    const { VR_ASIDE } = await import("../src/ui/vr-aside.js");
    const found: string[][] = [];
    for (const { file, text } of sources) {
      if (file === "ui/vr-aside.ts") continue;
      // The reason is outOfVr's last argument: a string after a comma, then the call's close.
      for (const m of text.matchAll(/(?:outOfVr|vrOrAside)\([\s\S]*?,\s*"([a-z-]+)",?\s*\)(?=\s*[.;)])/g)) found.push([file, m[1]!]);
    }
    for (const [, why] of found) expect(VR_ASIDE as readonly string[], why).toContain(why);
    expect(found.sort()).toEqual([...PLACES].sort());
    expect([...VR_ASIDE]).toEqual(["sign-in", "phone", "secure", "wallet", "files", "buy", "allow", "file"]);
  });

  it("is not reached by what needs no screen of BitLogin's: the family's sign-in, a guest, notes, reactions, the bag", () => {
    // These never open a BitLogin screen, so they have no way out of VR to take: asked of the signer, answered by it.
    for (const file of ["signer.ts", "bag.ts", "bagging.ts", "people.ts", "following.ts", "messaging.ts", "achieving.ts", "scoring.ts"]) {
      const text = sources.find((s) => s.file === file)?.text ?? "";
      expect(text.includes("outOfVr("), file).toBe(false);
    }
  });
});

describe("outOfVr", () => {
  let store: Map<string, string>;
  beforeEach(() => {
    vi.useFakeTimers();
    store = new Map();
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const setUp = async (presenting: boolean) => {
    const { createControls } = await import("../src/ui/model.js");
    const { hostVrAside, outOfVr, VR_ASIDE_SAYS, VR_WINDOW_SAYS, VR_ASIDE_HOLD } = await import("../src/ui/vr-aside.js");
    const c = createControls({ title: "A world" });
    const said: string[] = [];
    c.onSay((t) => said.push(t));
    const order: string[] = [];
    let inVr = presenting;
    const host = { presenting: () => inVr, end: vi.fn(async () => void (order.push("end"), (inVr = false))), back: vi.fn(() => void order.push("back")), openFromHere: vi.fn(() => void order.push("open from here")) };
    hostVrAside(c, host);
    return { c, said, order, host, outOfVr, VR_ASIDE_SAYS, VR_WINDOW_SAYS, VR_ASIDE_HOLD, setInVr: (on: boolean) => void (inVr = on) };
  };

  it("just opens, out of a headset, saying nothing", async () => {
    const k = await setUp(false);
    const open = vi.fn(() => ({ shown: true, gone: Promise.resolve() }));
    k.outOfVr(k.c, open, "files");
    expect(open).toHaveBeenCalledTimes(1);
    expect([k.said, k.host.end.mock.calls.length]).toEqual([[], 0]);
  });

  it("says each reason's own line, saying what to do out there and that Back into VR brings them back", async () => {
    const k = await setUp(true);
    const { VR_ASIDE } = await import("../src/ui/vr-aside.js");
    expect(Object.keys(k.VR_ASIDE_SAYS).sort()).toEqual([...VR_ASIDE].sort());
    for (const why of VR_ASIDE) {
      const line = k.VR_ASIDE_SAYS[why];
      expect(line, why).toMatch(/^Taking you out of VR to /);
      expect(line, why).toContain("Back into VR");
      expect(line.length, why).toBeLessThanOrEqual(110);
    }
    // Only pairing a phone is finished on the phone; BitLogin's sign-in (a world's own Sign in, BitPortal's) is finished
    // with BitLogin, and says so (BitPortal, 2026-12-10). Its panel over the world or its window: the line names
    // neither, only what the visitor sees (2026-12-16).
    expect(k.VR_ASIDE_SAYS.phone).toContain("finish on your phone. You'll come back signed in");
    for (const why of VR_ASIDE) if (why !== "phone") expect(k.VR_ASIDE_SAYS[why], why).not.toMatch(/phone/i);
    expect(k.VR_ASIDE_SAYS["sign-in"]).toContain("to sign in with BitLogin");
    expect(k.VR_ASIDE_SAYS["sign-in"]).not.toMatch(/window|panel/i);
    expect(k.VR_WINDOW_SAYS["sign-in"]).not.toMatch(/window|panel/i);
  });

  it("in one: says why first and holds it 2.5 s; then opens, still in the press, ends the session and puts up Back into VR", async () => {
    const k = await setUp(true);
    const gone = Promise.resolve();
    const open = vi.fn(() => (k.order.push("open"), { shown: true, gone }));
    const going = k.outOfVr(k.c, open, "sign-in");
    expect(going.shown).toBe(true);
    // Whatever the press itself says goes first: the line why comes after it, and stays.
    k.c.say("Something the press said.");
    await vi.advanceTimersByTimeAsync(0);
    expect(k.said).toEqual(["Something the press said.", k.VR_ASIDE_SAYS["sign-in"]]);
    await vi.advanceTimersByTimeAsync(k.VR_ASIDE_HOLD.firstMs - 10);
    expect([open.mock.calls.length, k.host.end.mock.calls.length]).toEqual([0, 0]);
    await vi.advanceTimersByTimeAsync(20);
    expect(k.order).toEqual(["open", "end", "back"]);
    expect(k.host.back).toHaveBeenCalledWith(gone);
    await going.gone;
    expect(store.get("nswp:vr-aside-told")).toBe("1");
  });

  it("goes out the same through a wrapper of the controls, as the headset's menu presses with (a file row, 2026-12-11)", async () => {
    // The headset console shows the controls through a Proxy with its own `view` (console.ts): the host is still found,
    // so the session ends and Back into VR comes. Missed, the chooser opened with the visitor left in VR (56ee554c).
    const k = await setUp(true);
    const wrapped = new Proxy(k.c, { get: (t, key) => (key === "view" ? () => t.view() : Reflect.get(t, key, t)) });
    const open = vi.fn(() => (k.order.push("open"), { shown: true, gone: Promise.resolve() }));
    k.outOfVr(wrapped, open, "file");
    await vi.advanceTimersByTimeAsync(0);
    expect(k.said).toEqual([k.VR_ASIDE_SAYS.file]);
    // A second press through the controls themselves, in the hold, goes with the first.
    k.outOfVr(k.c, open, "file");
    await vi.advanceTimersByTimeAsync(k.VR_ASIDE_HOLD.firstMs + 10);
    expect(k.order).toEqual(["open", "end", "back"]);
  });

  it("after the first time on this device: still said every time, held 1.5 s", async () => {
    const k = await setUp(true);
    store.set("nswp:vr-aside-told", "1");
    const open = vi.fn(() => ({ shown: true, gone: Promise.resolve() }));
    k.outOfVr(k.c, open, "wallet");
    await vi.advanceTimersByTimeAsync(0);
    expect(k.said).toEqual([k.VR_ASIDE_SAYS.wallet]);
    await vi.advanceTimersByTimeAsync(k.VR_ASIDE_HOLD.laterMs - 10);
    expect(open).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(20);
    expect(open).toHaveBeenCalledTimes(1);
    expect(k.VR_ASIDE_HOLD.laterMs).toBeLessThan(k.VR_ASIDE_HOLD.firstMs);
    // Both inside the few seconds a browser lets a press open a window (5 s in Chromium).
    expect(k.VR_ASIDE_HOLD.firstMs).toBeLessThan(4000);
  });

  it("a second press in the hold goes with the first: one line, one opening", async () => {
    const k = await setUp(true);
    const open = vi.fn(() => ({ shown: true, gone: Promise.resolve() }));
    const first = k.outOfVr(k.c, open, "buy");
    expect(k.outOfVr(k.c, open, "buy")).toBe(first);
    await vi.advanceTimersByTimeAsync(3000);
    expect([open.mock.calls.length, k.said.length]).toEqual([1, 1]);
  });

  it("where the browser refused the window from inside VR, offers one press on the flat page instead", async () => {
    const k = await setUp(true);
    k.outOfVr(k.c, () => ({ shown: false, gone: Promise.resolve() }), "sign-in");
    await vi.advanceTimersByTimeAsync(3000);
    expect(k.order).toEqual(["end", "open from here"]);
  });

  it("a session that ended by itself in the hold: opened all the same, and nothing to end", async () => {
    const k = await setUp(true);
    const open = vi.fn(() => (k.order.push("open"), { shown: true, gone: Promise.resolve() }));
    k.outOfVr(k.c, open, "files");
    await k.host.end();
    k.order.length = 0;
    await vi.advanceTimersByTimeAsync(3000);
    expect(k.order).toEqual(["open", "back"]);
  });

  // A browser that shows a page's window where the visitor is, a headset included (browser/spec.md, `windows`):
  // BitBrowser's headset log, 2026-12-09, the session ended 2 ms after the sign-in window opened, and the panel went.
  it("where the browser shows windows in the headset: opens at the press, says the window's own line, and keeps the session", async () => {
    vi.stubGlobal("nswp", { can: (name: string) => name === "windows" });
    const k = await setUp(true);
    const { VR_WINDOW_SAYS } = await import("../src/ui/vr-aside.js");
    const opened = { shown: true, gone: Promise.resolve() };
    const open = vi.fn(() => (k.order.push("open"), opened));
    const whys = ["sign-in", "phone", "secure", "wallet", "files", "buy", "allow"] as const;
    for (const why of whys) {
      k.order.length = 0;
      expect(k.outOfVr(k.c, open, why), why).toBe(opened);
      await vi.advanceTimersByTimeAsync(3000);
      expect(k.order, why).toEqual(["open"]);
    }
    expect([k.said, k.host.end.mock.calls.length, k.host.back.mock.calls.length]).toEqual([whys.map((w) => VR_WINDOW_SAYS[w]), 0, 0]);
    // Nothing about leaving VR, and only the phone's says to finish on the phone.
    for (const why of whys) {
      expect(VR_WINDOW_SAYS[why], why).toMatch(/here in VR/);
      expect(VR_WINDOW_SAYS[why], why).not.toMatch(/out of VR/);
      expect(/phone/i.test(VR_WINDOW_SAYS[why]), why).toBe(why === "phone");
      expect(VR_WINDOW_SAYS[why].length, why).toBeLessThanOrEqual(110);
    }
  });

  it("there, VR ended by the headset while the window is up: Back into VR at once, pressable when the window has gone", async () => {
    vi.stubGlobal("nswp", { can: (name: string) => name === "windows" });
    const k = await setUp(true);
    const { OUTSIDE_END_LOOK_MS } = await import("../src/ui/vr-aside.js");
    let close = (): void => {};
    const gone = new Promise<void>((done) => (close = done));
    k.outOfVr(k.c, () => ({ shown: true, gone }), "sign-in");
    // Signing in, in the window over the world: nothing offered while VR goes on.
    await vi.advanceTimersByTimeAsync(5 * OUTSIDE_END_LOOK_MS);
    expect(k.host.back).not.toHaveBeenCalled();
    // The headset paused the page: the session ended, not by the kit.
    k.setInVr(false);
    await vi.advanceTimersByTimeAsync(OUTSIDE_END_LOOK_MS);
    expect(k.host.back.mock.calls).toEqual([[gone]]);
    expect(k.host.end).not.toHaveBeenCalled();
    // The window closes: nothing more is put up.
    close();
    await vi.advanceTimersByTimeAsync(5 * OUTSIDE_END_LOOK_MS);
    expect(k.host.back).toHaveBeenCalledTimes(1);
  });

  it("there, VR ended just as the window closed: Back into VR then; and none where VR went on, or came back", async () => {
    vi.stubGlobal("nswp", { can: (name: string) => name === "windows" });
    const k = await setUp(true);
    let close = (): void => {};
    const gone = new Promise<void>((done) => (close = done));
    k.outOfVr(k.c, () => ({ shown: true, gone }), "phone");
    k.setInVr(false);
    close();
    await vi.advanceTimersByTimeAsync(0);
    expect(k.host.back.mock.calls).toEqual([[gone]]);
    // A window closed with VR still on: nothing, and nothing later.
    const kept = await setUp(true);
    let shut = (): void => {};
    kept.outOfVr(kept.c, () => ({ shown: true, gone: new Promise<void>((done) => (shut = done)) }), "sign-in");
    shut();
    await vi.advanceTimersByTimeAsync(0);
    kept.setInVr(false);
    await vi.advanceTimersByTimeAsync(5000);
    expect(kept.host.back).not.toHaveBeenCalled();
  });

  it("there, a window it refused all the same: says why, goes out, and offers the one press on the flat page", async () => {
    vi.stubGlobal("nswp", { can: (name: string) => name === "windows" });
    const k = await setUp(true);
    k.outOfVr(k.c, () => (k.order.push("open"), { shown: false, gone: Promise.resolve() }), "sign-in");
    await vi.advanceTimersByTimeAsync(10);
    expect(k.order).toEqual(["open", "end", "open from here"]);
    expect(k.said).toEqual([k.VR_ASIDE_SAYS["sign-in"]]);
  });

  it("there, a file from the device is still no window: it goes out as anywhere", async () => {
    vi.stubGlobal("nswp", { can: (name: string) => name === "windows" });
    const k = await setUp(true);
    const open = vi.fn(() => (k.order.push("open"), { shown: true, gone: Promise.resolve() }));
    k.outOfVr(k.c, open, "file");
    await vi.advanceTimersByTimeAsync(3000);
    expect(k.order).toEqual(["open", "end", "back"]);
  });

  it("a browser that doesn't say windows, or whose can() throws, is taken not to show them", async () => {
    const { windowsShownInVr } = await import("../src/ui/vr-aside.js");
    expect(windowsShownInVr()).toBe(false);
    vi.stubGlobal("nswp", { can: (name: string) => name === "navigate" });
    expect(windowsShownInVr()).toBe(false);
    vi.stubGlobal("nswp", { can: () => { throw new Error("no"); } });
    expect(windowsShownInVr()).toBe(false);
    vi.stubGlobal("nswp", { can: () => "yes" });
    expect(windowsShownInVr()).toBe(false);
  });

  it("refuses a reason that isn't one of the few", async () => {
    const k = await setUp(true);
    expect(() => k.outOfVr(k.c, () => ({ shown: true, gone: Promise.resolve() }), "anything" as never)).toThrow(/not one of VR_ASIDE/);
  });
});
