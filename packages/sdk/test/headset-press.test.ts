/**
 * A press on VR in a headset's own browser, on its flat page (the owner's Quest 3S in BitBrowser, 2026-12-21): the
 * browser is known for a headset's by its name, whatever it calls its pointer, and the bar stays a moment when a world
 * takes the screen, so a press on its way still finds it.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { headsetBrowser } from "../src/headset-browser.js";
import { hasMouse, startsIntense } from "../src/fps.js";
import { BAR_STAYS, createBarStays, createNearing, createVrMay } from "../src/ui/bar-stays.js";

const HEADSETS = {
  "BitBrowser (a Quest 3S's log)": "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36 Mobile VR BitBrowser/1.5-2026-12-19u Wolvic/1.5-2026-12-19u",
  "BitBrowser asking for the desktop site": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36 BitBrowser/1.5-2026-12-19u Wolvic/1.5-2026-12-19u",
  "the Quest's own": "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.2.0.12.53 Chrome/138.0.0.0 VR Safari/537.36",
  "the Pico's own": "Mozilla/5.0 (X11; Linux x86_64; PICO 4 OS5.4.0) AppleWebKit/537.36 (KHTML, like Gecko) PicoBrowser/3.3.32 Chrome/105.0.5195.68 VR Safari/537.36",
};
const DESKS = {
  "Chrome on Windows": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36",
  "BitBrowser on Windows": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/162.0.0.0 Safari/537.36 BitBrowser/2.0-2027-03-01",
  "Firefox on Linux": "Mozilla/5.0 (X11; Linux x86_64; rv:150.0) Gecko/20100101 Firefox/150.0",
  "Safari on a Mac": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
  "Chrome on Android": "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Mobile Safari/537.36",
};
afterEach(() => vi.unstubAllGlobals());
const at = (userAgent: string, saved: string | null = null) => {
  vi.stubGlobal("navigator", { userAgent, maxTouchPoints: 0 });
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.stubGlobal("localStorage", { getItem: () => saved });
};

describe("a headset's own browser", () => {
  for (const [name, agent] of Object.entries(HEADSETS))
    it(`${name}: is one, and never a desk with a mouse, though it says its pointer is fine and intense was chosen`, () => {
      expect(headsetBrowser(agent)).toBe(true);
      for (const saved of [null, "0", "1"]) {
        at(agent, saved);
        expect(hasMouse()).toBe(false);
        expect([startsIntense(false), startsIntense(true)]).toEqual([false, false]);
      }
    });
  for (const [name, agent] of Object.entries(DESKS))
    it(`${name}: isn't one, and a desk starts as it did`, () => {
      expect(headsetBrowser(agent)).toBe(false);
      at(agent);
      expect([hasMouse(), startsIntense(false)]).toEqual([true, true]);
      at(agent, "0");
      expect(startsIntense(true)).toBe(false);
    });
  it("says no where there is nothing to read", () => {
    vi.stubGlobal("navigator", undefined);
    expect(headsetBrowser()).toBe(false);
  });
});

describe("the bar, as a world takes the screen", () => {
  const LONG = 60_000;
  const taken = (sincePress = LONG) => {
    const b = createBarStays();
    expect(b.drawn(true, LONG, true)).toBe(true);
    return { b, shown: b.drawn(false, sincePress, true) };
  };
  it("stays a moment, and then goes", () => {
    const { b, shown } = taken();
    expect([shown, b.staying]).toEqual([true, true]);
    let ms = 0;
    while (!b.frame(16, false)) ms += 16;
    expect(ms).toBeGreaterThan(BAR_STAYS.ms - 40);
    expect(ms).toBeLessThan(BAR_STAYS.ms + 40);
    expect(b.drawn(false, LONG, true)).toBe(false);
  });
  it("goes at once where VR can't be entered: a desk has nothing on it to press for", () => {
    const b = createBarStays();
    expect(b.drawn(true, LONG, false)).toBe(true);
    expect([b.drawn(false, LONG, false), b.staying]).toEqual([false, false]);
  });
  it("goes as soon as the answer is no", () => {
    const { b } = taken();
    expect([b.drawn(false, LONG, false), b.staying]).toEqual([false, false]);
  });
  it("goes at once where their own press began it", () => expect(taken(200).shown).toBe(false));
  it("waits for a pointer that is on it, and not for ever", () => {
    const { b } = taken();
    let ms = 0;
    while (!b.frame(50, true)) ms += 50;
    expect(ms).toBeGreaterThan(BAR_STAYS.ms * 3);
    expect(ms).toBeLessThanOrEqual(BAR_STAYS.most);
  });
  it("is still there after a page's stall, which counts as one short frame", () => {
    const { b } = taken();
    expect(b.frame(6000, false)).toBe(false);
    expect(b.drawn(false, LONG, true)).toBe(true);
  });
  it("waits for a pointer on its way to it, however slowly the page is drawn, and not for one that turns back", () => {
    const box = { left: 400, right: 700, top: 600, bottom: 690 };
    for (const [to, held] of [[1, true], [-1, false]] as const) {
      const { b } = taken();
      const nearing = createNearing();
      let over = false;
      for (let i = 0; i < 12; i++) over = b.frame(1200, nearing({ x: 500, y: 300 + to * i * 20 }, box)) || over;
      expect(over, held ? "coming" : "going").toBe(!held);
    }
    const still = createNearing();
    expect([still(null, box), still({ x: 1, y: 1 }, box), still({ x: 1, y: 1 }, box), still({ x: 1, y: 2 }, box)]).toEqual([false, false, false, true]);
  });
  it("goes as they press the world", () => {
    const { b } = taken();
    expect(b.pressedWorld()).toBe(true);
    expect(b.drawn(false, 0, true)).toBe(false);
    expect(b.pressedWorld()).toBe(false);
  });
  it("never comes for a world that had none", () => expect(createBarStays().drawn(false, LONG, true)).toBe(false));
});

describe("whether VR can be entered here", () => {
  const asks = () => {
    let say!: (yes: boolean) => void;
    let fail!: (e: Error) => void;
    const xr = { isSessionSupported: vi.fn(() => new Promise<boolean>((ok, no) => ([say, fail] = [ok, no]))) };
    return { xr, say: async (yes: boolean) => (say(yes), await new Promise((r) => setTimeout(r))), fail: async () => (fail(new Error("not here")), await new Promise((r) => setTimeout(r))) };
  };
  const settle = () => new Promise((r) => setTimeout(r));
  it("a headset's browser may until it has answered no, so the bar is there when the key comes a moment late", async () => {
    const a = asks();
    const may = createVrMay(true, a.xr);
    const b = createBarStays();
    b.drawn(true, 60_000, may(false));
    expect(b.drawn(false, 60_000, may(false))).toBe(true);
    await settle();
    await a.say(true);
    expect(b.drawn(false, 60_000, may(true))).toBe(true);
    for (const end of ["say", "fail"] as const) {
      const other = asks();
      const mayNot = createVrMay(true, other.xr);
      await settle();
      await (end === "say" ? other.say(false) : other.fail());
      expect(mayNot(false), end).toBe(false);
    }
    expect(createVrMay(true, undefined)(false)).toBe(false);
  });
  it("a computer may only where the key is on the bar: a headset is plugged in", () => {
    const a = asks();
    const may = createVrMay(false, a.xr);
    expect([may(false), may(true)]).toEqual([false, true]);
    expect(a.xr.isSessionSupported).not.toHaveBeenCalled();
  });
});
