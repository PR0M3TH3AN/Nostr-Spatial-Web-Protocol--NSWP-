/**
 * A short debug log for every kit world, kept on the visitor's device: the last ten minutes at most, of what loaded,
 * which frames were late, which door didn't open and which part of the world stopped. When something goes wrong they
 * can read it and copy it from the menu's Help, or turn it off there.
 *
 * It holds only fixed words and capped numbers (world-events.ts lists every one). Never which world, who is here, an
 * address or an error's own text, and nothing here can send it anywhere: it has no network code (tests hold it to both).
 *
 * `addViewControls` makes it, so every Three.js world has it. A world with a log of its own counts its own frames:
 * `worldLog()!.countFrames = false`, or every frame would be counted twice.
 */
import type * as THREE from "three";
import { MENU_LIMITS } from "@nswp/core";
import { DebugLog, type Device } from "./debug-log.js";
import { watchFrames } from "./debug-frames.js";
import { runningBuild } from "./fresh.js";
import { takeNotes } from "./noted.js";
import type { Controls } from "./ui/model.js";
import { worldEvents } from "./world-events.js";

/** Where a visitor's "off" is kept on their device. */
export const WORLD_LOG_KEY = "nswp:debug-log";
/** Lines shown in the menu. */
const LOG_LINES = 8;
/** Characters a client's menu carries in a row that copies. */
const LOG_COPY = MENU_LIMITS.copy;

export interface WorldLog {
  readonly log: DebugLog<(typeof worldEvents)["events"]>;
  /** Whether it records: the visitor's own switch, kept on their device. */
  readonly on: boolean;
  setOn(on: boolean): void;
  /** False where the world's own log counts the frames. */
  countFrames: boolean;
  /** All of it in plain lines, the page before this one after it. */
  text(): string;
  dispose(): void;
}

type LogPage = Pick<Window, "addEventListener" | "removeEventListener" | "requestAnimationFrame" | "cancelAnimationFrame">;
export interface WorldLogOptions {
  /** For tests: the browser's own pieces. */
  page?: LogPage;
  agent?: string;
  /** Where "off" is kept, and (`tab`) where the log is kept for the page after this one. */
  device?: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null;
  tab?: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null;
  build?: string;
  clock?: () => number;
}

/** The kind of device, from what its browser says; null where it is none of the three the log knows. */
export function logDevice(agent: string): Device | null {
  if (/Quest 3S/i.test(agent)) return "quest-3s";
  if (/Quest|OculusBrowser|Vision|Pico/i.test(agent)) return null;
  return /Android|iPhone|iPad|Mobile/i.test(agent) ? "phone" : "desktop";
}

const storeOf = (which: "localStorage" | "sessionStorage"): Storage | null => {
  try {
    return globalThis[which] ?? null;
  } catch {
    return null; // a private window: nothing is kept past this page
  }
};

type LogRenderer = Pick<THREE.WebGLRenderer, "domElement" | "info" | "xr">;

export function createWorldLog(renderer: LogRenderer, opts: WorldLogOptions = {}): WorldLog {
  const page = opts.page ?? window;
  const device = opts.device !== undefined ? opts.device : storeOf("localStorage");
  const tab = opts.tab !== undefined ? opts.tab : storeOf("sessionStorage");
  const build = opts.build ?? runningBuild() ?? "";
  const log = new DebugLog(worldEvents, { device: logDevice(opts.agent ?? navigator.userAgent), build: build.slice(0, 8).toLowerCase() }, opts.clock, tab ?? undefined);
  try {
    log.on = device?.getItem(WORLD_LOG_KEY) !== "0";
  } catch {
    /* on, as for anyone who has said nothing */
  }
  const watch = watchFrames(log, renderer.info);
  const me: WorldLog = {
    log,
    get on() {
      return log.on;
    },
    setOn(on) {
      log.on = on;
      // Off means gone, not only stopped: nothing recorded stays behind it.
      if (!on) log.clear();
      try {
        if (on) device?.removeItem(WORLD_LOG_KEY);
        else device?.setItem(WORLD_LOG_KEY, "0");
      } catch {
        /* for this page only */
      }
    },
    countFrames: true,
    text: () => log.text(),
    dispose() {
      over = true;
      page.cancelAnimationFrame(next);
      page.removeEventListener("pagehide", keep);
      page.removeEventListener("pageshow", back);
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      renderer.domElement.removeEventListener("webglcontextrestored", restored);
      renderer.xr.removeEventListener("sessionstart", started);
      takeNotes(null);
    },
  };

  // A frame's time is the browser's own for it, and three's counts are still the last picture's as it begins, so
  // nothing has to be called from a world's own drawing.
  let over = false;
  let next = 0;
  let session: XRSession | null = null;
  let shown = false;
  const count = (t: number) => {
    // The world's first picture, however they came in.
    if (!shown && renderer.info.render.calls > 0) {
      shown = true;
      log.add("open", { step: "ready", result: "ok", ms: performance.now() });
    }
    if (me.countFrames) watch(t, -1, renderer.info.render.calls, renderer.info.render.triangles);
  };
  const onScreen = (t: number) => {
    if (over || session) return;
    count(t);
    next = page.requestAnimationFrame(onScreen);
  };
  const started = () => {
    const s = renderer.xr.getSession();
    if (!s || s === session) return;
    session = s;
    const inHeadset = (t: number) => {
      if (over || session !== s) return;
      count(t);
      s.requestAnimationFrame(inHeadset);
    };
    const hz = s.frameRate ?? 0;
    log.setHz(hz || 72);
    log.add("headset", { state: "started" });
    const layer = renderer.xr.getBaseLayer() as { framebufferWidth?: number; framebufferHeight?: number; textureWidth?: number; textureHeight?: number } | null;
    // A layer of its own has one eye's size; the page's base layer holds both eyes side by side.
    const own = layer?.textureWidth !== undefined;
    log.add("view", {
      on: "headset",
      route: own ? "projection" : "base",
      width: own ? layer!.textureWidth! : (layer?.framebufferWidth ?? NaN) / 2,
      height: own ? layer!.textureHeight! : (layer?.framebufferHeight ?? NaN),
      ...(hz ? { hz } : {}),
    });
    const seen = () => {
      if (s.visibilityState === "visible" || s.visibilityState === "hidden") log.add("headset", { state: s.visibilityState });
    };
    s.addEventListener("visibilitychange", seen);
    s.addEventListener(
      "end",
      () => {
        s.removeEventListener("visibilitychange", seen);
        if (session !== s) return;
        session = null;
        log.setHz(72);
        log.add("headset", { state: "ended" });
        if (!over) next = page.requestAnimationFrame(onScreen);
      },
      { once: true },
    );
    s.requestAnimationFrame(inHeadset);
  };
  const lost = () => log.add("graphics", { state: "lost" });
  const restored = () => log.add("graphics", { state: "restored" });
  // Said in the tab as the page goes, so the page after it can show what went before: a reload doesn't lose the fault.
  // What is noted as it goes (the door that took them) is kept too, whoever heard of the going first.
  let going = false;
  const keep = () => {
    going = true;
    if (log.on) log.keep();
  };
  const back = () => void (going = false);
  page.addEventListener("pagehide", keep);
  renderer.domElement.addEventListener("webglcontextlost", lost);
  renderer.domElement.addEventListener("webglcontextrestored", restored);
  renderer.xr.addEventListener("sessionstart", started);
  page.addEventListener("pageshow", back);
  takeNotes((event, values) => {
    // Typed where it is noted (noted.ts); the log checks every word and number again.
    log.add(event, values as never);
    if (going) keep();
  });
  next = page.requestAnimationFrame(onScreen);
  if (renderer.xr.isPresenting) started();
  return me;
}

let pageLog: WorldLog | null = null;
/** This page's log, or null before the world's view has been set up. */
export const worldLog = (): WorldLog | null => pageLog;

/** The page's one log, with its rows in the menu's Help. Null where the browser won't have it: the world goes on. */
export function startWorldLog(renderer: LogRenderer, controls: Controls): WorldLog | null {
  if (pageLog) return pageLog;
  try {
    pageLog = createWorldLog(renderer);
    addLogControls(controls, pageLog);
  } catch (error) {
    console.warn("[nswp] no debug log for this visit:", error);
  }
  return pageLog;
}

/** What the menu shows of the log, newest first, and what its Copy takes: this page, then the one before it. */
export function logShown(text: string, copyMost = Infinity): { lines: string[]; copy: string } {
  const [now = "", before] = text.split("\n\n");
  // A line on the menu leaves out what was drawn: that is for whoever is sent the copy.
  const newest = (part: string, most: number) =>
    part.split("\n").slice(1).reverse().slice(0, most).map((l) => l.replace(/ · \d+ draws( · \d+ triangles)?$/, ""));
  const lines = before ? [...newest(now, 4), "The page before this one:", ...newest(before.split("\n").slice(1).join("\n"), 3)] : newest(now, LOG_LINES);
  // The newest of each that fits, whole lines only, under the line that says the build and the device.
  const fit = (part: string, most: number) => {
    const [head = "", ...rest] = part.split("\n");
    let size = head.length;
    let from = rest.length;
    while (from > 0 && size + rest[from - 1]!.length + 1 <= most) size += rest[--from]!.length + 1;
    return [head, ...rest.slice(from)].join("\n");
  };
  if (text.length <= copyMost) return { lines, copy: text };
  return { lines, copy: before ? `${fit(now, copyMost / 2 - 1)}\n\n${fit(before, copyMost / 2 - 1)}` : fit(now, copyMost) };
}

/** Help's rows: read the log, copy it, and turn it off. Its words are made only when it is asked for. */
export function addLogControls(controls: Controls, me: WorldLog): void {
  let read: { lines: string[]; copy: string } | null = null;
  // A client's page that draws this world's menu is sent no more than its own limit; this page's own menu takes it all.
  const framed = typeof window !== "undefined" && window.parent !== window;
  controls.add(
    {
      id: "log-read",
      section: "help",
      label: () => (read ? "Close the fault log" : "Read the fault log"),
      hidden: () => !me.on,
      act: () => {
        read = read ? null : logShown(me.text(), framed ? LOG_COPY : Infinity);
        controls.add();
      },
    },
    { id: "log-copy", section: "help", kind: "copy", label: "Copy the fault log", copy: () => read?.copy ?? "", hidden: () => !read, act: () => {} },
    ...Array.from({ length: LOG_LINES }, (_, i) => ({
      id: `log-line-${i}`,
      section: "help",
      kind: "line" as const,
      label: () => read?.lines[i]?.slice(0, 120) || "Nothing has been noted yet.",
      hidden: () => !read || (i > 0 && !read.lines[i]),
      act: () => {},
    })),
    {
      id: "log-on",
      section: "help",
      label: "Keep a fault log",
      on: () => me.on,
      act: () => {
        me.setOn(!me.on);
        read = null;
        controls.add();
        controls.say(me.on ? "What loads, what is late and what fails is noted on this device. Nothing is sent." : "The fault log is off, and what it held is gone.");
      },
    },
  );
}
