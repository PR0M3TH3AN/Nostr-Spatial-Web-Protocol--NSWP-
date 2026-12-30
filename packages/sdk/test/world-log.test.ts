/**
 * The debug log every kit world keeps on the visitor's device (world-log.ts): what it notes, that the page after it can
 * show it, that "off" is off, and that it holds nothing but the listed words and numbers and can't send them.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { KIT_VERSION } from "@nswp/core";
import { checkReport, checkSchema } from "../src/debug-log.js";
import { createFrameGuard, partWord } from "../src/frame-guard.js";
import { noteWorld, takeNotes } from "../src/noted.js";
import { addLogControls, createWorldLog, logShown, WORLD_LOG_KEY, type WorldLog } from "../src/world-log.js";
import { worldEvents } from "../src/world-events.js";
import type { Controls, UiAction } from "../src/ui/model.js";

const source = (name: string) => readFileSync(fileURLToPath(new URL(`../src/${name}`, import.meta.url)), "utf8");
const store = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
class Loop extends EventTarget {
  waiting = new Map<number, (t: number) => void>();
  id = 0;
  requestAnimationFrame = (fn: (t: number) => void) => (this.waiting.set(++this.id, fn), this.id);
  cancelAnimationFrame = (id: number) => void this.waiting.delete(id);
  frame(t: number) {
    const now = [...this.waiting.values()];
    this.waiting.clear();
    for (const fn of now) fn(t);
  }
}
class Session extends Loop {
  visibilityState = "visible";
  frameRate = 72;
}
const setup = (o: { tab?: ReturnType<typeof store>; device?: ReturnType<typeof store>; agent?: string } = {}) => {
  const page = new Loop();
  const xr = Object.assign(new EventTarget(), {
    session: null as Session | null,
    isPresenting: false,
    getSession: () => xr.session,
    getBaseLayer: () => ({ framebufferWidth: 3360, framebufferHeight: 1760 }),
  });
  const renderer = { domElement: new EventTarget(), xr, info: { programs: [1], memory: { textures: 1, geometries: 1 }, render: { calls: 40, triangles: 123_456 } } };
  const tab = o.tab ?? store();
  const device = o.device ?? store();
  let at = 0;
  const me = createWorldLog(renderer as never, { page: page as never, agent: o.agent ?? "Quest 3S", device, tab, build: "ABCDEF0123456789", clock: () => at });
  open.push(me);
  return {
    me, page, xr, renderer, tab, device,
    now: (t: number) => void (at = t),
    /** Frames from `from`, `every` ms apart, `n` of them. */
    run: (loop: Loop, from: number, every: number, n: number) => {
      for (let i = 0; i < n; i++) loop.frame((at = from + i * every));
    },
  };
};
const open: WorldLog[] = [];
afterEach(() => {
  for (const me of open.splice(0)) me.dispose();
  vi.restoreAllMocks();
});

describe("the world's debug log", () => {
  it("has a list of fixed words only, and no way to send anything", () => {
    expect(() => checkSchema(worldEvents)).not.toThrow();
    for (const file of ["debug-log.ts", "debug-frames.ts", "world-events.ts", "world-log.ts", "noted.ts", "log-lines.ts", "ui/client-log.ts"]) {
      const code = source(file).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      expect(code, file).not.toMatch(/fetch\(|WebSocket|XMLHttpRequest|sendBeacon|EventSource|RTCPeer|import\(|https?:/);
    }
  });

  it("notes once in a headset how many bits its picture keeps the distance in, when a picture is drawn there", () => {
    const { me, xr, renderer, run } = setup();
    let asked = 0;
    let to: object | null = null;
    Object.assign(renderer, { getRenderTarget: () => to, getContext: () => ({ DEPTH_BITS: 0x0d56, getParameter: (n: number) => (asked++, n === 0x0d56 ? 16 : null) }) });
    xr.session = new Session();
    xr.isPresenting = true;
    xr.dispatchEvent(new Event("sessionstart"));
    expect(me.text()).not.toMatch(/depth/);
    to = {};
    run(xr.session, 0, 14, 10);
    expect(asked).toBe(1);
    expect(me.text().match(/depth.{0,3}16/g)).toHaveLength(1);
  });

  it("notes a door, a room, a part that stopped and the graphics, in plain lines", () => {
    const { me, renderer, now } = setup();
    now(1000);
    noteWorld("open", { step: "entrance", result: "ok", ms: 900.4 });
    noteWorld("door", { how: "link", result: "unreachable", ms: 4000 });
    noteWorld("room", { state: "open", people: 3, ms: 700 });
    createFrameGuard("world frame", () => {})("the world's own update", () => {
      throw new Error("npub1secret at https://world.example");
    });
    renderer.domElement.dispatchEvent(new Event("webglcontextlost"));
    now(3000);
    const text = me.text();
    expect(text).toMatch(/^world · build abcdef01 · .* · Quest 3S · /);
    for (const line of ["2.0 s ago · open · step entrance · result ok · ms 900", "door · how link · result unreachable · ms 4000", "room · state open · people 3 · ms 700", "part · stopped world-code", "graphics · state lost"]) expect(text).toContain(line);
    expect(text).not.toMatch(/npub|https|example/);
    expect(checkReport(me.log.report(), worldEvents)).toBe(true);
  });

  it("keeps nothing that isn't on its list", () => {
    const { me } = setup();
    noteWorld("door", { result: "https://world.example" as never, ms: NaN });
    noteWorld("npub1someone" as never, {} as never);
    expect(me.log.report().events).toEqual([[0, 1, "door", null, null, null]]);
  });

  it("counts frames on a screen and in a headset, one at a time, and says a slow one with what it drew", () => {
    const { me, page, xr, renderer, run } = setup();
    run(page, 1000, 14, 80);
    expect(me.log.report().seconds).toHaveLength(1);
    const session = new Session();
    xr.session = session;
    xr.dispatchEvent(new Event("sessionstart"));
    // The page's own loop has let go: only the session's frames count.
    page.frame(2200);
    expect(page.waiting.size).toBe(0);
    run(session, 2214, 14, 20);
    renderer.info.programs = [1, 2];
    session.frame(2600);
    run(session, 2614, 14, 60);
    const rows = me.log.report().seconds;
    // Two late: the step into the headset, and the frame that made a shader.
    expect(rows[0]!.slice(2)).toEqual([2, expect.any(Number), ["new-shader"], null, 40, 120_000]);
    expect(me.text()).toContain("view · on headset · route base · width 1680 · height 1760 · hz 72");
    session.dispatchEvent(new Event("end"));
    xr.session = null;
    expect(page.waiting.size).toBe(1);
  });

  it("leaves the frames to a world that counts its own", () => {
    const { me, page, run } = setup();
    me.countFrames = false;
    run(page, 1000, 14, 200);
    expect(me.log.report().seconds).toHaveLength(0);
  });

  it("is there for the page after it, with the door that took them", () => {
    const a = setup();
    noteWorld("part", { stopped: "doors" });
    a.now(500);
    a.page.dispatchEvent(new Event("pagehide"));
    noteWorld("door", { how: "home", result: "went", ms: 300 });
    a.me.dispose();
    const b = setup({ tab: a.tab });
    expect(b.me.text()).toMatch(/The page before this one\n[\s\S]*part · stopped doors[\s\S]*door · how home · result went/);
    const shown = logShown(b.me.text());
    expect(shown.lines.slice(-3)).toEqual(["The page before this one:", expect.stringContaining("door · how home"), expect.stringContaining("part · stopped doors")]);
  });

  it("holds nothing once it is turned off, and stays off", () => {
    const a = setup();
    noteWorld("part", { stopped: "doors" });
    a.me.setOn(false);
    noteWorld("part", { stopped: "menu" });
    a.run(a.page, 1000, 14, 200);
    a.page.dispatchEvent(new Event("pagehide"));
    expect(a.me.log.report()).toMatchObject({ events: [], seconds: [] });
    expect([...a.tab.m.keys()]).toEqual([]);
    expect(a.device.m.get(WORLD_LOG_KEY)).toBe("0");
    const b = setup({ tab: a.tab, device: a.device });
    expect(b.me.on).toBe(false);
    b.me.setOn(true);
    expect(a.device.m.size).toBe(0);
  });

  it("never lets a failing log take anything with it", () => {
    takeNotes(() => {
      throw new Error("full");
    });
    expect(() => noteWorld("part", { stopped: "menu" })).not.toThrow();
    takeNotes(null);
  });

  it("says first which browser, version, build, device and kit it ran in", () => {
    const { me } = setup();
    expect(checkReport(me.log.report(), worldEvents)).toBe(true);
    expect(me.log.report().ran).toMatchObject({ device: "quest_3s", deviceFrom: "browser", kit: KIT_VERSION });
    const agent = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36 Mobile VR BitBrowser/1.5-2026-12-19u Wolvic/1.5-2026-12-19u";
    const b = setup({ agent });
    expect(b.me.text().split("\n")[0]).toMatch(/^world · build abcdef01 · BitBrowser 1\.5 \(2026-12-19u\) · engine 150 · Device not given · kit [\d.]+ · 20\d\d-\d\d-\d\d UTC$/);
    // Nothing of smooth seconds where none were drawn: "0 of 0" read like a fault.
    expect(b.me.text()).not.toContain("smooth");
  });

  it("keeps what a browser can't tell for the copy, not the menu's lines", () => {
    const { me } = setup({ agent: "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.2.0.12.53 Chrome/138.0.0.0 VR Safari/537.36" });
    noteWorld("part", { stopped: "doors" });
    const shown = logShown(me.text());
    expect(shown.copy).toContain("The Quest's own browser doesn't tell pages how hard the headset is working");
    expect(shown.lines).toEqual([expect.stringContaining("part · stopped doors")]);
  });

  it("has a word for every part of a kit world's frame", () => {
    const parts = [...readFileSync(fileURLToPath(new URL("../../../sites/shared/world.ts", import.meta.url)), "utf8").matchAll(/guard\("([^"]+)"/g)].map((m) => m[1]!);
    expect(parts.length).toBeGreaterThan(15);
    for (const part of parts) {
      expect(worldEvents.events.part.stopped).toContain(partWord(part));
      if (!/how they play|marks|meaning|pointed at|pointing$/.test(part)) expect(partWord(part), part).not.toBe("other");
    }
  });
});

describe("the log in the menu's Help", () => {
  let rows: Map<string, UiAction>;
  let said: string[];
  const text = (v: unknown) => (typeof v === "function" ? (v as () => string)() : v);
  const seen = () => [...rows.values()].filter((r) => !(typeof r.hidden === "function" ? r.hidden() : r.hidden)).map((r) => text(r.label));
  beforeEach(() => {
    rows = new Map();
    said = [];
  });
  const controls = () => ({ add: (...a: UiAction[]) => a.forEach((r) => rows.set(r.id, r)), say: (w: string) => said.push(w) }) as unknown as Controls;

  it("is two rows until it is read, then its newest lines and a Copy", () => {
    const { me } = setup();
    addLogControls(controls(), me);
    expect(seen()).toEqual(["Read the fault log", "Keep a fault log"]);
    noteWorld("part", { stopped: "doors" });
    void rows.get("log-read")!.act("" as never);
    expect(seen()).toEqual(["Close the fault log", "Copy the fault log", "0.0 s ago · part · stopped doors", "Clear the fault log", "Keep a fault log"]);
    expect(text(rows.get("log-copy")!.copy)).toBe(me.text());
    void rows.get("log-on")!.act("" as never);
    expect(seen()).toEqual(["Keep a fault log"]);
    expect(said).toEqual(["The fault log is off, and what it held is gone."]);
  });

  it("copies the newest whole lines of both pages where a client's menu carries only so much", () => {
    const part = (n: number, word: string) => ["head", ...Array.from({ length: n }, (_, i) => `${word} ${i}`)].join("\n");
    const { copy } = logShown(`${part(100, "now")}\n\nThe page before this one\n${part(100, "before")}`, 400);
    expect(copy.length).toBeLessThanOrEqual(400);
    expect(copy).toMatch(/^head\nnow \d+\n[\s\S]*now 99\n\nThe page before this one\n[\s\S]*before 99$/);
  });
});
