/**
 * Which browser and device a page is running in, read from what the browser says about itself: the one reader for the
 * debug log's first line, the meter and a world's own tests. Names and numbers from short lists only, never the
 * browser's whole text. What a browser doesn't say is null or "unspecified", never a guess.
 */

/**
 * Names only a headset's browser has. BitBrowser's own isn't one: it runs on computers too, and its text in a headset
 * always says Wolvic as well (`whichBitBrowser`). It names no Quest.
 */
export const HEADSET_BROWSERS = /\b(?:OculusBrowser|Wolvic|PicoBrowser|Quest|Mobile VR)\b/i;

/**
 * Which BitBrowser a browser's text names: one in a headset, whose text says Wolvic too (also when it asks for the
 * desktop site and calls itself Linux, so the platform's word decides nothing), or one on a computer. Null for none.
 */
export function whichBitBrowser(agent: string): "headset" | "computer" | null {
  return /\bBitBrowser\b/i.test(agent) ? (/\bWolvic\b/i.test(agent) ? "headset" : "computer") : null;
}

export type RanBrowser = "quest-browser" | "bitbrowser" | "chrome" | "brave" | "edge" | "firefox" | "safari" | "other";
export type RanDevice = "quest_3s" | "quest_3" | "quest_pro" | "quest_2" | "phone" | "desktop" | "unspecified";

/** What a test or a log ran in: these nine, in this order. */
export interface WhereItRan {
  browser: RanBrowser;
  /** One to four numbers with dots. */
  browserVersion: string | null;
  /** The main number of Chromium, Gecko or WebKit. */
  engineVersion: number | null;
  /** BitBrowser only: its build as its feed names it, "2026-12-19u". */
  browserBuild: string | null;
  device: RanDevice;
  deviceFrom: "browser" | "person" | null;
  /** The headset's own software version. No browser tells a page. */
  os: string | null;
  kit: string | null;
  /** The day, UTC. Never a time. */
  day: string;
}

export interface WhereItRanOptions {
  /** The browser's text about itself. Left out: this browser's. */
  agent?: string;
  /** Brave's text is Chrome's, word for word. Left out: whether this browser has Brave's own mark. */
  brave?: boolean;
  /** How many fingers the screen takes. An iPad says it is a Mac, which takes none. Left out: this device's. */
  touches?: number;
  /** The kit's version. */
  kit?: string;
  /** The time now, in milliseconds. */
  now?: number;
}

/** A version as the lists take it: its first four numbers, up to the first that is no number of five digits or fewer. */
function numbers(said: string | undefined): string | null {
  const parts: string[] = [];
  for (const p of (said ?? "").split(".").slice(0, 4)) {
    if (!/^\d{1,5}$/.test(p)) break;
    parts.push(p);
  }
  return parts.join(".") || null;
}

/** Which browser, and the pattern of its own version. The order matters: most of them say Chrome and Safari too. */
const NAMED: readonly [RanBrowser, RegExp, RegExp | null][] = [
  ["bitbrowser", /\bBitBrowser\b/i, /\bBitBrowser\/([\d.]+)/i],
  ["quest-browser", /\bOculusBrowser\b/i, /\bOculusBrowser\/([\d.]+)/i],
  ["other", /\b(?:Wolvic|PicoBrowser|OPR|OPiOS|Opera|SamsungBrowser|Vivaldi|YaBrowser|DuckDuckGo|Ddg)\b/i, null],
  ["edge", /\bEdg(?:A|iOS)?\//, /\bEdg(?:A|iOS)?\/([\d.]+)/],
  ["firefox", /\b(?:Firefox|FxiOS)\//, /\b(?:Firefox|FxiOS)\/([\d.]+)/],
  // A test's browser with no window says HeadlessChrome.
  ["chrome", /(?:Chrome|\bCriOS)\//, /(?:Chrome|\bCriOS)\/([\d.]+)/],
  ["safari", /\bSafari\//, /\bVersion\/([\d.]+)/],
];

function deviceOf(agent: string, touches: number): RanDevice {
  if (/\bQuest 3S\b/i.test(agent)) return "quest_3s";
  if (/\bQuest 3\b/i.test(agent)) return "quest_3";
  if (/\bQuest Pro\b/i.test(agent)) return "quest_pro";
  if (/\bQuest 2\b/i.test(agent)) return "quest_2";
  // Some other headset, or one that doesn't say which: never a computer, whatever else its text says.
  if (HEADSET_BROWSERS.test(agent) || /\b(?:Pico|Vision)/i.test(agent)) return "unspecified";
  if (/\biP(?:hone|od)\b/.test(agent) || (/\bAndroid\b/.test(agent) && /\bMobile\b/.test(agent))) return "phone";
  // A tablet is on no list, and an iPad's text is a Mac's.
  if (/\b(?:iPad|Android)\b/.test(agent) || (/\bMacintosh\b/.test(agent) && touches > 1)) return "unspecified";
  return /\b(?:Windows NT|Macintosh|X11|CrOS|Linux)\b/.test(agent) ? "desktop" : "unspecified";
}

export function whereItRan(o: WhereItRanOptions = {}): WhereItRan {
  const nav = (globalThis as { navigator?: { userAgent?: string; brave?: unknown; maxTouchPoints?: number } }).navigator;
  const agent = o.agent ?? nav?.userAgent ?? "";
  const [said, , version] = NAMED.find(([, name]) => name.test(agent)) ?? (["other", null, null] as const);
  const brave = said === "chrome" && (o.brave ?? (o.agent === undefined && !!nav?.brave));
  const engine = /(?:Chrome|\bFirefox)\/(\d{1,3})\b/.exec(agent) ?? /\bAppleWebKit\/(\d{1,3})\b/.exec(agent);
  const device = deviceOf(agent, o.touches ?? (o.agent === undefined ? (nav?.maxTouchPoints ?? 0) : 0));
  return {
    browser: brave ? "brave" : said,
    // Brave gives Chrome's number and not its own.
    browserVersion: brave || !version ? null : numbers(version.exec(agent)?.[1]),
    engineVersion: Number(engine?.[1]) || null,
    // "BitBrowser/1.5-2026-12-19u": 1.5 is its version and the rest is its build.
    browserBuild: /\bBitBrowser\/[\d.]+-(20\d\d-\d\d-\d\d(?:[a-z]{1,2}|-[a-z]{1,12})?)(?![\w-])/i.exec(agent)?.[1] ?? null,
    device,
    deviceFrom: device === "unspecified" ? null : "browser",
    os: null,
    kit: numbers(o.kit),
    day: new Date(o.now ?? Date.now()).toISOString().slice(0, 10),
  };
}
