// What a speed test ran in: the browser, the headset, the kit and the day, in BitPulse's names and order. The kit is
// getting one reader of this for every app (0.173.1), which takes this one's place. Only what the browser says of
// itself or the person answers: a value nobody gave is null. The one thing assumed is the headset, and it says so.
import { KIT_VERSION, whichBitBrowser } from "@nswp/core";
import { loadFigures, type Load } from "./headset-load.js";

export const quests = { quest_3s: "Quest 3S", quest_3: "Quest 3", quest_2: "Quest 2", quest_pro: "Quest Pro" };
export type Quest = keyof typeof quests;
const browsers = {
  "quest-browser": "Quest Browser", bitbrowser: "BitBrowser", chrome: "Chrome", brave: "Brave", edge: "Edge", firefox: "Firefox", safari: "Safari", other: "Another browser",
};
export type Ran = {
  browser: keyof typeof browsers;
  browserVersion: string | null;
  engineVersion: number | null;
  /** BitBrowser's own build, by its day and tag. */
  browserBuild: string | null;
  device: Quest | "desktop" | "unspecified";
  /** Who said which device. Null with a Quest: nobody did, and it is taken for the one most people have (assumed). */
  deviceFrom: "browser" | "person" | null;
  /** The headset's software version. No browser gives a page this yet: "Android 10" is what every Chromium says. */
  os: string | null;
  kit: string | null;
  /** The day it ran, UTC. */
  day: string;
};
type Page = { agent: string; bitBrowser: boolean; brave: boolean; brands?: readonly { brand: string; version: string }[] };
export const here = (): Page => {
  const nav = globalThis.navigator as (Navigator & { brave?: unknown; userAgentData?: { brands?: Page["brands"] } }) | undefined;
  return {
    agent: nav?.userAgent ?? "", brave: !!nav?.brave, brands: nav?.userAgentData?.brands,
    bitBrowser: typeof (globalThis as { nswp?: { can?: unknown } }).nswp?.can === "function",
  };
};
/**
 * In BitBrowser on a headset: the one that times graphics, reads how hard the headset works and names no Quest. On a
 * computer it is a computer's browser. Its own call says it where its text doesn't name it.
 */
export const inBitBrowser = ({ agent, bitBrowser } = here()) => (whichBitBrowser(agent) ?? (bitBrowser ? "headset" : null)) === "headset";

/** Up to four numbers with dots, of up to five digits each, after `name`; a longer version is cut there. */
const version = (agent: string, name: string) =>
  new RegExp("\\b" + name + "/(\\d{1,5}(?!\\d)(?:\\.\\d{1,5}(?!\\d)){0,3})").exec(agent)?.[1] ?? null;
const major = (v: string | null) => (v && +v.split(".")[0] > 0 && +v.split(".")[0] <= 999 ? +v.split(".")[0] : null);

function browserOf(page: Page): Pick<Ran, "browser" | "browserVersion" | "engineVersion"> {
  const { agent } = page, is = (name: string) => new RegExp("\\b" + name + "/").test(agent);
  // Our own trials' Chrome has no window and says so in its name.
  const chrome = "(?:Headless)?Chrome", chromium = major(version(agent, chrome));
  const said = (browser: Ran["browser"], name: string, engineVersion = chromium) => ({ browser, browserVersion: version(agent, name), engineVersion });
  if (inBitBrowser(page) || whichBitBrowser(agent)) return said("bitbrowser", "BitBrowser");
  if (is("OculusBrowser")) return said("quest-browser", "OculusBrowser");
  if (is("Firefox")) return said("firefox", "Firefox", major(version(agent, "Firefox")));
  if (is("Edg")) return said("edge", "Edg");
  if (/\b(OPR|SamsungBrowser|Vivaldi|YaBrowser|Wolvic|PicoBrowser)\//.test(agent)) return { browser: "other", browserVersion: null, engineVersion: chromium };
  if (is(chrome)) return said(page.brave ? "brave" : "chrome", chrome);
  if (is("Safari") && is("Version")) return said("safari", "Version", major(version(agent, "AppleWebKit")));
  return { browser: "other", browserVersion: null, engineVersion: null };
}

/** A made-up headset puts a Quest's words in place of the browser's own. Its list of brands stays true. */
function behind({ brands = [] }: Page): Pick<Ran, "browser" | "browserVersion" | "engineVersion"> {
  const of = (...names: string[]) => brands.find((b) => names.includes(b.brand))?.version ?? null;
  const chromium = major(of("Chromium")), chrome = of("Google Chrome", "HeadlessChrome"), edge = of("Microsoft Edge"), brave = of("Brave");
  return { browser: brave ? "brave" : edge ? "edge" : chrome ? "chrome" : "other", browserVersion: version("v/" + (brave ?? edge ?? chrome ?? ""), "v"), engineVersion: chromium };
}

/** The Quest the browser itself names, if it does. */
export function namedQuest(agent = here().agent): Quest | null {
  const model = /\bQuest (3S|3|2|Pro)\b/.exec(agent)?.[1];
  return model ? (("quest_" + model.toLowerCase()) as Quest) : null;
}

/** What a headset in BitBrowser is taken for, where neither the browser nor the person says. */
export const assumed: Quest = "quest_3s";
/** `headset`: it ran in a real headset's session. */
export function whatRan(o: { emulated: boolean; person: Quest | null; headset?: boolean; now?: Date }, page = here()): Ran {
  const { agent } = page, named = namedQuest(agent), what = o.emulated ? behind(page) : browserOf(page);
  const build = what.browser === "bitbrowser" ? /\bBitBrowser\/[\d.]+-(20\d\d-\d\d-\d\d(?:[a-z]{1,2}|-[a-z]{1,12})?)(?![\w-])/.exec(agent)?.[1] ?? null : null;
  // A made-up headset is the computer it is made up on. The Quest's own browser runs on headsets only.
  const computer = !inBitBrowser(page) && what.browser !== "quest-browser" && /\b(Windows NT|Macintosh|X11|CrOS)\b/.test(agent);
  const [device, deviceFrom] = o.emulated ? (["desktop", "browser"] as const)
    : o.person ? ([o.person, o.person === named ? "browser" : "person"] as const)
    : named ? ([named, "browser"] as const)
    : computer ? (["desktop", "browser"] as const)
    // A computer's BitBrowser has no such session, and a headset on Windows is no Quest by itself.
    : o.headset && what.browser === "bitbrowser" && !/\b(Windows NT|Macintosh|CrOS)\b/.test(agent) ? ([assumed, null] as const)
    : (["unspecified", null] as const);
  return { ...what, browserBuild: build, device, deviceFrom, os: null, kit: KIT_VERSION, day: (o.now ?? new Date()).toISOString().slice(0, 10) };
}

/** "BitBrowser 1.5 (2026-12-19u) · engine 150 · Quest 3S, as you said · kit 0.173.1 · 2026-12-22": only what is known. */
export function ranLine(r: Ran) {
  return [
    browsers[r.browser] + (r.browserVersion ? " " + r.browserVersion : "") + (r.browserBuild ? " (" + r.browserBuild + ")" : ""),
    r.engineVersion === null ? "" : "engine " + r.engineVersion,
    r.device === "unspecified" ? "headset not named" : r.device === "desktop" ? "a computer" : quests[r.device] + (r.deviceFrom === "person" ? ", as you said" : r.deviceFrom === null ? ", assumed" : ", as the browser says"),
    r.os ? "headset software " + r.os : "",
    r.kit ? "kit " + r.kit : "",
    r.day,
    r.browserVersion || r.browser === "other" ? "" : browsers[r.browser] + " didn't give its version",
  ].filter(Boolean).join(" · ");
}
/** Only BitBrowser, in a headset, can pass on how hard the headset worked. */
export const loadLine = (r: Ran, load?: Load | null) => r.browser === "bitbrowser" && r.device !== "desktop" ? (load && loadFigures(load)) || "BitBrowser didn't give how hard the headset worked over the whole test."
  : r.browser === "quest-browser" ? "The Quest's own browser doesn't tell pages how hard the headset is working." : "";
