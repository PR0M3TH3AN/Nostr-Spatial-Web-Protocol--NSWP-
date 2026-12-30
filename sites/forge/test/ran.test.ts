import { KIT_VERSION } from "@nswp/core";
import { expect, it } from "vitest";
import { inBitBrowser, loadLine, ranLine, whatRan, type Quest } from "../src/ran.js";

// The first two as the headset's own browsers sent them.
const quest = "Mozilla/5.0 (X11; Linux x86_64; Quest 3) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/158.0.0.43.14.1137530722 Chrome/158.0.8127.107 VR Safari/537.36";
const bit = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36 Mobile VR BitBrowser/1.5-2026-12-21-engine Wolvic/1.5-2026-12-21-engine";
const linux = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36";
const now = new Date("2026-12-22T03:40:00Z");
const ran = (agent: string, person: Quest | null = null, more: object = {}, emulated = false, headset = false) =>
  whatRan({ emulated, person, headset, now }, { agent, bitBrowser: false, brave: false, ...more });

it("reads the Quest's own browser and BitBrowser from what they really say, in BitPulse's order", () => {
  expect(ran(quest)).toEqual({
    browser: "quest-browser", browserVersion: "158.0.0.43", engineVersion: 158, browserBuild: null,
    device: "quest_3", deviceFrom: "browser", os: null, kit: KIT_VERSION, day: "2026-12-22",
  });
  expect(Object.keys(ran(quest)).join()).toBe("browser,browserVersion,engineVersion,browserBuild,device,deviceFrom,os,kit,day");
  // BitBrowser names no Quest, and "Android 10" is every Chromium's, so neither is passed on.
  expect(ran(bit)).toMatchObject({ browser: "bitbrowser", browserVersion: "1.5", engineVersion: 150, browserBuild: "2026-12-21-engine", device: "unspecified", deviceFrom: null, os: null });
  expect(ran(bit.replace("2026-12-21-engine Wolvic", "2026-12-18w Wolvic")).browserBuild).toBe("2026-12-18w");
  expect(ran(bit.replace("1.5-2026-12-21-engine Wolvic", "1.5 Wolvic"))).toMatchObject({ browserVersion: "1.5", browserBuild: null });
});

it("never calls BitBrowser in a headset another browser or a computer, whatever its text looks like", () => {
  expect(ran(linux, null, { bitBrowser: true })).toMatchObject({ browser: "bitbrowser", browserVersion: null, browserBuild: null, device: "unspecified", deviceFrom: null });
  expect(ran(linux + " BitBrowser/1.5-2026-12-21-vrstart Wolvic/1.5-2026-12-21-vrstart")).toMatchObject({ browser: "bitbrowser", browserVersion: "1.5", browserBuild: "2026-12-21-vrstart", device: "unspecified" });
});

it("reads BitBrowser on a computer as a computer's browser, which isn't asked how hard a headset worked", () => {
  const page = { agent: linux.replace("X11; Linux x86_64", "Windows NT 10.0; Win64; x64") + " BitBrowser/2.0-2027-03-01", brave: false };
  for (const bitBrowser of [false, true]) {
    expect(inBitBrowser({ ...page, bitBrowser })).toBe(false);
    const r = ran(page.agent, null, { bitBrowser });
    expect(r).toMatchObject({ browser: "bitbrowser", browserVersion: "2.0", browserBuild: "2027-03-01", device: "desktop", deviceFrom: "browser" });
    expect(loadLine(r)).toBe("");
  }
  expect([inBitBrowser({ agent: bit, bitBrowser: false, brave: false }), inBitBrowser({ agent: linux, bitBrowser: true, brave: false })]).toEqual([true, true]);
  expect(loadLine(ran(bit))).toContain("BitBrowser didn't give");
});

it("takes the person's word for the headset over a browser's, and says whose it was", () => {
  expect(ran(bit, "quest_3s")).toMatchObject({ device: "quest_3s", deviceFrom: "person" });
  expect(ran(quest, "quest_3s")).toMatchObject({ device: "quest_3s", deviceFrom: "person" });
  expect(ran(quest, "quest_3")).toMatchObject({ device: "quest_3", deviceFrom: "browser" });
  expect(ran(quest.replace("Quest 3", "Quest 3S"))).toMatchObject({ device: "quest_3s", deviceFrom: "browser" });
  // A made-up headset is a computer, whatever it calls itself.
  const brands = [{ brand: "Not.A/Brand", version: "8" }, { brand: "Chromium", version: "146" }, { brand: "HeadlessChrome", version: "146" }];
  expect(ran(quest, "quest_3s", { brands }, true)).toMatchObject({ browser: "chrome", browserVersion: "146", engineVersion: 146, browserBuild: null, device: "desktop", deviceFrom: "browser" });
  expect(ran(quest, null, {}, true)).toMatchObject({ browser: "other", browserVersion: null, engineVersion: null, device: "desktop" });
});

it("takes a headset in BitBrowser for a Quest 3S where nobody says, and nothing else for one", () => {
  const inside = (agent: string, person: Quest | null = null, more = {}, emulated = false) => { const r = ran(agent, person, more, emulated, true); return [r.device, r.deviceFrom]; };
  for (const agent of [bit, linux + " BitBrowser/1.5-2026-12-22-overlap Wolvic/1.5-2026-12-22-overlap"]) expect(inside(agent)).toEqual(["quest_3s", null]);
  expect(ranLine(ran(bit, null, {}, false, true))).toContain(" · Quest 3S, assumed · ");
  // What a person or the browser says counts first.
  expect(inside(bit, "quest_2")).toEqual(["quest_2", "person"]);
  expect(inside(bit.replace("Android 10; K", "Android 14; Quest 3"))).toEqual(["quest_3", "browser"]);
  // Not a computer, a made-up headset, another browser or a page nobody wears a headset for.
  expect(inside("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/150.0.0.0 BitBrowser/1.5-2026-12-22-overlap Safari/537.36")).toEqual(["desktop", "browser"]);
  expect(inside(bit, null, {}, true)[0]).not.toBe("quest_3s");
  expect(inside(linux)).toEqual(["desktop", "browser"]);
  expect(inside("")).toEqual(["unspecified", null]);
  expect(ran(bit).device).toBe("unspecified");
});

it("names other browsers, and guesses at none", () => {
  const is = (agent: string, more = {}) => { const r = ran(agent, null, more); return [r.browser, r.browserVersion, r.engineVersion, r.device]; };
  expect(is(linux)).toEqual(["chrome", "146.0.0.0", 146, "desktop"]);
  expect(is(linux.replace("Chrome", "HeadlessChrome"))).toEqual(["chrome", "146.0.0.0", 146, "desktop"]);
  expect(is(linux, { brave: true })).toEqual(["brave", "146.0.0.0", 146, "desktop"]);
  expect(is(linux + " Edg/146.0.1.2")).toEqual(["edge", "146.0.1.2", 146, "desktop"]);
  expect(is(linux + " OPR/120.0")).toEqual(["other", null, 146, "desktop"]);
  expect(is("Mozilla/5.0 (Windows NT 10.0; rv:150.0) Gecko/20100101 Firefox/150.0")).toEqual(["firefox", "150.0", 150, "desktop"]);
  expect(is("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Safari/605.1.15")).toEqual(["safari", "19.1", 605, "desktop"]);
  expect(is("")).toEqual(["other", null, null, "unspecified"]);
});

it("says it in plain words", () => {
  expect(ranLine(ran(bit, "quest_3s"))).toBe("BitBrowser 1.5 (2026-12-21-engine) · engine 150 · Quest 3S, as you said · kit " + KIT_VERSION + " · 2026-12-22");
  // A headset that hides the browser's version: said once, at the end, and nothing else that isn't known is named.
  expect(ranLine({ ...ran(bit, "quest_3s"), browserVersion: null, browserBuild: null })).toBe("BitBrowser · engine 150 · Quest 3S, as you said · kit " + KIT_VERSION + " · 2026-12-22 · BitBrowser didn't give its version");
  expect(ranLine(ran(quest))).toContain("Quest Browser 158.0.0.43 · engine 158 · Quest 3, as the browser says");
  expect([loadLine(ran(quest)), loadLine(ran(linux))]).toEqual(["The Quest's own browser doesn't tell pages how hard the headset is working.", ""]);
});
