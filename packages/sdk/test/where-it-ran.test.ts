/** Which browser and device (core's where-it-ran.ts), on real texts, each held to the debug log's own check. */
import { describe, expect, it } from "vitest";
import { browserName, whereItRan, whichBitBrowser } from "@nswp/core";
import { checkRan } from "../src/debug-log.js";
import { headsetBrowser } from "../src/headset-browser.js";

const WEBKIT = "AppleWebKit/537.36 (KHTML, like Gecko)";
const now = Date.UTC(2026, 11, 22, 23, 59);
const read = (agent: string, o: { brave?: boolean; touches?: number } = {}) => {
  const ran = whereItRan({ agent, kit: "0.173.1", now, ...o });
  expect(checkRan(ran), agent).toBe(true);
  return ran;
};
const quest = (which: string, version = "41.2.0.12.53") => `Mozilla/5.0 (X11; Linux x86_64; ${which}) ${WEBKIT} OculusBrowser/${version} Chrome/138.0.0.0 VR Safari/537.36`;
const BITBROWSER = `Mozilla/5.0 (Linux; Android 10; K) ${WEBKIT} Chrome/150.0.0.0 Safari/537.36 Mobile VR BitBrowser/1.5-2026-12-19u Wolvic/1.5-2026-12-19u`;
const BITBROWSER_DESKTOP_SITE = `Mozilla/5.0 (X11; Linux x86_64) ${WEBKIT} Chrome/150.0.0.0 Safari/537.36 BitBrowser/1.5-2026-12-19u Wolvic/1.5-2026-12-19u`;
const CHROME = `Mozilla/5.0 (X11; Linux x86_64) ${WEBKIT} Chrome/143.0.0.0 Safari/537.36`;

describe("where it ran", () => {
  it("reads the Quest's own browser, and which Quest", () => {
    expect(read(quest("Quest 3S"))).toEqual({
      browser: "quest-browser", browserVersion: "41.2.0.12", engineVersion: 138, browserBuild: null,
      device: "quest_3s", deviceFrom: "browser", os: null, kit: "0.173.1", day: "2026-12-22",
    });
    expect(["Quest 3", "Quest Pro", "Quest 2"].map((q) => read(quest(q)).device)).toEqual(["quest_3", "quest_pro", "quest_2"]);
    // One the list doesn't have is a headset all the same, and a long last number is left off.
    expect(read(quest("Quest 9", "41.2.491130260"))).toMatchObject({ browserVersion: "41.2", device: "unspecified", deviceFrom: null });
  });

  it("reads BitBrowser first, with its build, and never calls it a computer or a phone", () => {
    for (const agent of [BITBROWSER, BITBROWSER_DESKTOP_SITE])
      expect(read(agent)).toMatchObject({ browser: "bitbrowser", browserVersion: "1.5", browserBuild: "2026-12-19u", engineVersion: 150, device: "unspecified", deviceFrom: null });
    expect(read(BITBROWSER.replaceAll("2026-12-19u", "2026-12-21-engine")).browserBuild).toBe("2026-12-21-engine");
    expect(read(BITBROWSER.replaceAll("-2026-12-19u", ""))).toMatchObject({ browserVersion: "1.5", browserBuild: null });
    // A build named some other way is left out, not cut to look like one.
    expect(read(BITBROWSER.replaceAll("2026-12-19u", "2026-12-19-engine2")).browserBuild).toBeNull();
    expect(read(BITBROWSER.replace("Android 10; K", "Android 14; Quest 3S"))).toMatchObject({ device: "quest_3s", deviceFrom: "browser" });
  });

  it("knows Brave by its own mark, as its text is Chrome's", () => {
    expect(read(CHROME)).toMatchObject({ browser: "chrome", browserVersion: "143.0.0.0", engineVersion: 143, device: "desktop", deviceFrom: "browser" });
    expect(read(CHROME, { brave: true })).toMatchObject({ browser: "brave", browserVersion: null, engineVersion: 143, device: "desktop" });
    expect(read(BITBROWSER, { brave: true }).browser).toBe("bitbrowser");
  });

  it("reads the others, on a computer and on a phone", () => {
    const at = (agent: string, touches = 0) => {
      const r = read(agent, { touches });
      return [r.browser, r.browserVersion, r.engineVersion, r.device];
    };
    expect(at(`${CHROME} Edg/143.0.0.0`)).toEqual(["edge", "143.0.0.0", 143, "desktop"]);
    expect(at("Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0")).toEqual(["firefox", "146.0", 146, "desktop"]);
    const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15";
    expect(at(mac)).toEqual(["safari", "26.1", 605, "desktop"]);
    expect(at(mac, 5)).toEqual(["safari", "26.1", 605, "unspecified"]); // an iPad
    expect(at("Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0.7499.92 Mobile/15E148 Safari/604.1")).toEqual(["chrome", "143.0.7499.92", 605, "phone"]);
    expect(at(`Mozilla/5.0 (Linux; Android 10; K) ${WEBKIT} Chrome/143.0.0.0 Mobile Safari/537.36`)).toEqual(["chrome", "143.0.0.0", 143, "phone"]);
    expect(at(`Mozilla/5.0 (Linux; Android 10; K) ${WEBKIT} Chrome/143.0.0.0 Safari/537.36`)).toEqual(["chrome", "143.0.0.0", 143, "unspecified"]); // a tablet
    expect(at(`${CHROME} OPR/125.0.0.0`)).toEqual(["other", null, 143, "desktop"]);
    expect(at(CHROME.replace("Chrome/", "HeadlessChrome/"))).toEqual(["chrome", "143.0.0.0", 143, "desktop"]); // a test's own
    expect(at("")).toEqual(["other", null, null, "unspecified"]);
  });

  it("gives the meter the names it has always used", () => {
    expect([BITBROWSER, "Chrome/138 Mobile Safari/537.36 Wolvic/1.8", quest("Quest 3"), CHROME, `${CHROME} Edg/143.0.0.0`, "nothing"].map(browserName)).toEqual(["BitBrowser", "BitBrowser", "Quest Browser", "Chrome", "Edge", "other"]);
  });

  it("tells BitBrowser on a computer from BitBrowser in a headset, by the Wolvic only a headset's says", () => {
    const windows = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${WEBKIT} Chrome/162.0.0.0 Safari/537.36 BitBrowser/2.0-2027-03-01`;
    const linux = windows.replace("Windows NT 10.0; Win64; x64", "X11; Linux x86_64");
    expect([BITBROWSER, BITBROWSER_DESKTOP_SITE, windows, linux, CHROME, quest("Quest 3")].map(whichBitBrowser)).toEqual(["headset", "headset", "computer", "computer", null, null]);
    for (const agent of [windows, linux]) {
      expect(read(agent)).toMatchObject({ browser: "bitbrowser", browserVersion: "2.0", engineVersion: 162, browserBuild: "2027-03-01", device: "desktop", deviceFrom: "browser" });
      expect([headsetBrowser(agent), browserName(agent)]).toEqual([false, "BitBrowser"]);
    }
    expect([BITBROWSER, BITBROWSER_DESKTOP_SITE].map((a) => [read(a).device, headsetBrowser(a), browserName(a)])).toEqual([["unspecified", true, "BitBrowser"], ["unspecified", true, "BitBrowser"]]);
  });

  it("is the same list of headsets the press on VR goes by", () => {
    expect([BITBROWSER, BITBROWSER_DESKTOP_SITE, quest("Quest 2")].every((a) => headsetBrowser(a))).toBe(true);
    expect(headsetBrowser(CHROME)).toBe(false);
  });
});
