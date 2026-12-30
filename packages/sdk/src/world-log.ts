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
import { KIT_VERSION, MENU_LIMITS, whereItRan } from "@nswp/core";
import { DebugLog } from "./debug-log.js";
import { watchFrames } from "./debug-frames.js";
import { askClientForLog, onClientLogClear, sayToClient } from "./client-frame.js";
import { runningBuild } from "./fresh.js";
import { clientBelieved } from "./index.js";
import { checkedParts, CLIENT_LOG_LINES, clientLogShown, newestLines } from "./log-lines.js";
import { takeNotes } from "./noted.js";
import { arrivedSettings, reportSettings } from "./settings.js";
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
  /** The switch as it came with the visitor, or from their client: for this visit, and not kept here. */
  take(on: boolean): void;
  /** Whether the visitor is in a headset, where this page draws the menu itself. */
  readonly inHeadset: boolean;
  /** Called as a headset session begins and as it ends: another page draws the menu from then on. */
  onHeadset: (() => void) | null;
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

const storeOf = (which: "localStorage" | "sessionStorage"): Storage | null => {
  try {
    return globalThis[which] ?? null;
  } catch {
    return null; // a private window: nothing is kept past this page
  }
};

type LogRenderer = Pick<THREE.WebGLRenderer, "domElement" | "info" | "xr"> & Partial<Pick<THREE.WebGLRenderer, "getContext" | "getRenderTarget">>;

export function createWorldLog(renderer: LogRenderer, opts: WorldLogOptions = {}): WorldLog {
  const page = opts.page ?? window;
  const device = opts.device !== undefined ? opts.device : storeOf("localStorage");
  const tab = opts.tab !== undefined ? opts.tab : storeOf("sessionStorage");
  const build = opts.build ?? runningBuild() ?? "";
  const log = new DebugLog(worldEvents, { ran: whereItRan({ agent: opts.agent, kit: KIT_VERSION }), build: build.slice(0, 8).toLowerCase() }, opts.clock, tab ?? undefined);
  try {
    log.on = device?.getItem(WORLD_LOG_KEY) !== "0";
  } catch {
    /* on, as for anyone who has said nothing */
  }
  const watch = watchFrames(log, renderer.info);
  const take = (on: boolean) => {
    log.on = on;
    // Off means gone, not only stopped: nothing recorded stays behind it.
    if (!on) log.clear();
  };
  const me: WorldLog = {
    log,
    take,
    get inHeadset() {
      return session !== null;
    },
    onHeadset: null,
    get on() {
      return log.on;
    },
    setOn(on) {
      take(on);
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
    me.onHeadset?.();
    let frames = 0;
    const inHeadset = (t: number) => {
      if (over || session !== s) return;
      count(t);
      // Once, when a picture has been drawn there: what is drawn to is then the headset's own.
      if (++frames === 3) noteDepth();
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
        me.onHeadset?.();
        log.setHz(72);
        log.add("headset", { state: "ended" });
        if (!over) next = page.requestAnimationFrame(onScreen);
      },
      { once: true },
    );
    s.requestAnimationFrame(inHeadset);
  };
  /** How many bits the headset's picture keeps each point's distance in: the browser chooses, and only it can say. */
  const noteDepth = () => {
    const gl = renderer.getRenderTarget?.() ? renderer.getContext?.() : null;
    if (!gl) return;
    const bits = gl.getParameter(gl.DEPTH_BITS) as unknown;
    if (typeof bits === "number") log.add("view", { on: "headset", depth: bits });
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
  const lines = before ? [...newestLines(now, 4), "The page before this one:", ...newestLines(before.split("\n").slice(1).join("\n"), 3)] : newestLines(now, LOG_LINES);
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

/**
 * Help's rows: read the log, copy it, clear it and turn it off. Its words are made only when it is asked for.
 *
 * It is one log with the client's own, where a client is above (protocol/02-doors.md, "The fault log"). At a desk and
 * on a phone the client draws these rows itself. In a headset this page does, so it asks the client for its part, and
 * shows it only from a client this page names, and only the reports that are in the log's own fixed words.
 */
export function addLogControls(controls: Controls, me: WorldLog): void {
  let read: { text: string; lines: string[] } | null = null;
  /** The client's part, while it is read in a headset. */
  let above: { lines: string[]; copy: string } | null = null;
  // A client's page that draws this world's menu is sent no more than its own limit; this page's own menu takes it all.
  const framed = typeof window !== "undefined" && window.parent !== window;
  const theirs = () => (me.inHeadset ? above : null);
  const lines = () => (read ? [...(read.lines.length ? read.lines : [NOTHING]), ...(theirs()?.lines ?? [])] : []);
  const readNow = () => {
    const text = me.text();
    return { text, lines: logShown(text).lines };
  };
  const close = () => {
    read = above = null;
    controls.add();
  };
  // Read again there: a log left open would have only half of it, and be as old as when it was opened.
  me.onHeadset = () => void (read && close());
  const askAbove = async () => {
    const asked = read;
    const said = await askClientForLog();
    if (!said || read !== asked || !me.inHeadset || !clientBelieved(said.origin)) return;
    const parts = checkedParts(said.parts);
    if (!parts.length) return;
    // Whose it is by the browser's word, never by a name the page gives itself.
    const host = new URL(said.origin).host;
    const shown = clientLogShown(host, parts);
    above = { lines: [`From ${host}:`, ...shown.lines], copy: shown.copy };
    controls.add();
  };
  // Said on only by someone who chose it: a world that was never asked says nothing of it to the next.
  let chose = false;
  reportSettings(
    "fault-log",
    () => (!me.on ? { faultLog: false } : chose ? { faultLog: true } : {}),
    ({ faultLog }) => {
      if (faultLog === undefined || faultLog === me.on) return;
      me.take(faultLog);
      close();
    },
  );
  const came = arrivedSettings().faultLog;
  if (came !== undefined && came !== me.on) me.take(came);
  onClientLogClear((origin) => {
    if (!clientBelieved(origin)) return;
    me.log.clear();
    // Left open if it was: the client closes it with a press of its own, which would open one closed here.
    if (read) read = readNow();
    controls.add();
  });
  controls.add(
    {
      id: "log-read",
      section: "help",
      label: () => (read ? "Close the fault log" : "Read the fault log"),
      hidden: () => !me.on,
      act: () => {
        if (read) return close();
        read = readNow();
        if (me.inHeadset) void askAbove();
        controls.add();
      },
    },
    { id: "log-copy", section: "help", kind: "copy", label: "Copy the fault log", copy: () => [read && logShown(read.text, framed && !me.inHeadset ? LOG_COPY : Infinity).copy, theirs()?.copy].filter(Boolean).join("\n\n"), hidden: () => !read, act: () => {} },
    ...Array.from({ length: LOG_LINES + 1 + CLIENT_LOG_LINES }, (_, i) => ({
      id: `log-line-${i}`,
      section: "help",
      kind: "line" as const,
      label: () => lines()[i]?.slice(0, 120) ?? "",
      hidden: () => !lines()[i],
      act: () => {},
    })),
    {
      id: "log-clear",
      section: "help",
      label: "Clear the fault log",
      hidden: () => !read,
      act: () => {
        me.log.clear();
        // The client's own goes too: it takes this from a headset, and from a world on a site of its own.
        if (me.inHeadset) sayToClient({ log: "clear" });
        close();
        controls.say("The fault log is empty now.");
      },
    },
    {
      id: "log-on",
      section: "help",
      label: "Keep a fault log",
      on: () => me.on,
      act: () => {
        chose = true;
        me.setOn(!me.on);
        close();
        controls.say(me.on ? "What loads, what is late and what fails is noted on this device. Nothing is sent." : "The fault log is off, and what it held is gone.");
      },
    },
  );
}
const NOTHING = "Nothing has been noted yet.";
