/**
 * Daily counts of our own levels (the Tour, the Arcade): whether people start, how far they get, whether they finish,
 * how smoothly it ran in a headset, and how long the arrival took (the kit's `onArrivalTimed`). Each is a name and at
 * most two words from fixed lists, added to a day's total. Nothing says who, where they stood, or that two counts belong together.
 *
 * BitPulse's own script (`usage-client.js` beside each world's main.ts) does the sending, and refuses any name or word
 * that isn't on its list. It sends nothing on another address, with Do Not Track or Global Privacy Control on, once
 * switched off, or before this visitor has been shown its words. A sentence of them stands on a small board by the
 * arrival, once, with the rest one press away; the switch is a row in the menu's View tab. Told once anywhere on
 * bitblocks.network is told here too (the script keeps it for all of its addresses). The board makes no sound, stands
 * in front of no door and nothing the level names, and goes by itself once it has been read.
 */
import * as THREE from "three";
import { onArrivalTimed } from "nswp-sdk/three";
import type { WorldKit } from "./world.js";

type Usage = { enabled(): boolean; setEnabled(on: boolean): void };
export interface UsageClient {
  install(o: { app: "worlds"; surface: string; eligible(): boolean }): Usage;
  count(name: string, a: string, b?: string): void;
  played(ms: number): string | undefined;
  /** A time from the page's start to a first picture, and long tasks added up, each as a step; nothing for what is no time. */
  arrived(ms: number): string | undefined;
  busy(ms: number): string | undefined;
  words: string;
  /** The same in a sentence or two, for a small notice with the whole text one press away. */
  shortWords: string;
  /** What to say beside the switch where the browser asks sites not to count. Else "". */
  switchWords(): string;
  needsNotice(): boolean;
  noticeShown(): void;
}

export interface LevelCounts {
  /** Once a frame, from the world's own `update`. */
  update(): void;
  /** A part of the level was reached, such as "tour.doors". Counted once a visit. */
  area(name: string): void;
  /** Finished: after this many milliseconds, or since they arrived where none is given. */
  finished(ms?: number): void;
  /** Started over. */
  again(): void;
  /** Through a door, to a world of ours by its name in sites.json. */
  next(to: string): void;
}

const NOTHING: LevelCounts = { update() {}, area() {}, finished() {}, again() {}, next() {} };

export const deviceWord = (agent: string): string =>
  // BitBrowser asked for the desktop site says neither "VR" nor "Mobile".
  /Quest 3S/i.test(agent) ? "quest-3s"
  : /BitBrowser|Wolvic|OculusBrowser|Quest|\bVR\b/i.test(agent) ? "unknown"
  : /Android|iPhone|iPad|\bMobile\b/i.test(agent) ? "phone"
  : "desktop";

/** For how long an arrival took, BitBrowser has a word of its own: "quest-3s" is the Quest's own browser there. */
export const arrivalDevice = (agent: string): string => (/BitBrowser|Wolvic/i.test(agent) ? "bitbrowser" : deviceWord(agent));

export const shareWord = (part: number): string => (part > 0.95 ? "over-95" : part >= 0.8 ? "80-95" : part >= 0.5 ? "50-80" : "under-50");

/** How many of a headset's pictures came in time, over the first half minute worn. */
export class Smoothness {
  private last: number | null = null;
  private seconds = 0;
  private shown = 0;
  private due = 0;
  /** The share in time once half a minute is in, and once only; null before that, after it, and where the rate is unknown. */
  frame(now: number, hz: number | undefined): number | null {
    const gap = this.last === null ? 0 : now - this.last;
    this.last = now;
    // A second without a picture is the headset taken off or its own menu up, not a slow picture.
    if (!hz || gap <= 0 || gap > 1000 || this.seconds >= 30) return null;
    this.seconds += gap / 1000;
    this.shown++;
    this.due += Math.max(1, Math.round((gap * hz) / 1000));
    return this.seconds >= 30 ? this.shown / this.due : null;
  }
  rest(): void {
    this.last = null;
  }
}

/** Something the board never stands in front of: where it is, half its width, and from how low to how high. Flat: a ring on the floor. */
export interface KeepClear {
  at: readonly [number, number];
  half: number;
  low?: number;
  high?: number;
  flat?: boolean;
  /** A sign: better read than covered, but covered before a door is. */
  light?: boolean;
}

/** How far away the board stands, and how wide it is, in metres. */
const AWAY = 1.9;
const WIDE = 0.8;
const RAD = Math.PI / 180;
/** What the kit hangs round a panel's picture, in shares of its width: the bar with its title above, the frame all round. */
const TRIM = { top: 0.112, edge: 0.015 };

/** Parts of a flat screen the page itself draws over, from -1 to 1 both ways. */
export type ScreenPart = readonly [left: number, right: number, low: number, high: number];

/** The page's own things on a flat screen this big: its name and buttons along the top, the bar at the foot. */
export const pageParts = (wide: number, high: number): ScreenPart[] => [
  [-1, 1, 1 - (2 * 76) / high, 1],
  [-(2 * 164) / wide, (2 * 164) / wide, -1, -1 + (2 * 122) / high],
];
/** Where the menu stands in a headset: low, straight ahead. It is open as somebody first arrives, with how they want to move. */
export const MENU_PART: ScreenPart = [-0.5, 0.5, -1, -0.1];

/**
 * Where the board stands for eyes at `eye` facing -Z: all of it in view, and clear of all of `keep` as seen from there.
 * Low and to the right where that is free; else the nearest place to it that is, and never straight ahead unless the
 * screen is too narrow for anywhere else. Where nothing is free, what covers least: a sign before a door. On a flat
 * screen, never under what the page draws there itself, nor in a headset where its menu opens (`over`).
 */
export function boardPlace(eye: { x: number; y: number; z: number }, screen: number, aspect: number, keep: readonly KeepClear[] = [], over: readonly ScreenPart[] = []): { position: [number, number, number]; yaw: number; pitch: number; width: number } {
  const up = Math.tan(35 * RAD);
  type Rect = [left: number, right: number, low: number, high: number];
  const both = (a: readonly number[], b: readonly number[]) => [Math.min(a[1]!, b[1]!) - Math.max(a[0]!, b[0]!), Math.min(a[3]!, b[3]!) - Math.max(a[2]!, b[2]!)] as const;
  // As the kit's camera draws it (70 degrees high), in halves of the screen. Null with any of it behind the eyes.
  const seen = (points: number[][]): Rect | null => {
    const r: Rect = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [x, y, z] of points as [number, number, number][]) {
      const ahead = eye.z - z;
      if (ahead < 0.1) return null;
      const across = (x - eye.x) / ahead / (up * screen);
      const above = (y - eye.y) / ahead / up;
      r[0] = Math.min(r[0], across);
      r[1] = Math.max(r[1], across);
      r[2] = Math.min(r[2], above);
      r[3] = Math.max(r[3], above);
    }
    return r;
  };
  const things = keep.flatMap((k) => {
    const [x, z] = k.at;
    const far = Math.hypot(x - eye.x, z - eye.z) || 1;
    // Across the way it is looked at.
    const ax = ((eye.z - z) / far) * k.half;
    const az = ((x - eye.x) / far) * k.half;
    const r = seen(
      k.flat
        ? Array.from({ length: 12 }, (_, i) => [x + Math.sin((i * Math.PI) / 6) * k.half, 0, z + Math.cos((i * Math.PI) / 6) * k.half])
        : [-1, 1].flatMap((side) => [k.low ?? 0, k.high ?? 2].map((y) => [x + ax * side, y, z + az * side])),
    );
    return r ? [{ r, weight: k.light ? 200 : 2000 }] : [];
  });
  const high = WIDE / aspect;
  let best: { cost: number; aside: number; lift: number } | null = null;
  for (let lift = -26; lift <= 26; lift += 2)
    for (let aside = -44; aside <= 44; aside += 2) {
      const [ca, sa, cl, sl] = [Math.cos(aside * RAD), Math.sin(aside * RAD), Math.cos(lift * RAD), Math.sin(lift * RAD)];
      const r = seen(
        [-1, 1].flatMap((a) =>
          [-1, 1].map((b) => {
            const [across, above] = [a * (0.5 + TRIM.edge) * WIDE, b * (high / 2) + (b > 0 ? TRIM.top : -TRIM.edge) * WIDE];
            const out = cl * AWAY - sl * above;
            return [eye.x + sa * out + ca * across, eye.y + sl * AWAY + cl * above, eye.z - ca * out + sa * across];
          }),
        ),
      )!;
      if (!r || r[0] < -0.96 || r[1] > 0.96 || r[2] < -0.96 || r[3] > 0.96) continue;
      if (over.some((o) => both(r, o).every((n) => n > 0))) continue;
      let cost = Math.abs(lift + 18) + Math.abs(aside - 30) * 0.5;
      // Across the middle of the view: only where a narrow screen leaves nothing else.
      if (r[0] < 0.12 && r[1] > -0.12) cost += 100;
      if (r[0] < 0.1 && r[1] > -0.1 && r[2] < 0.06 && r[3] > -0.06) cost += 1000;
      for (const { r: t, weight } of things) {
        const [w, h] = both(r, t);
        if (w > 0 && h > 0) cost += weight * (0.2 + (w * h) / ((r[1] - r[0]) * (r[3] - r[2])));
      }
      if (!best || cost < best.cost) best = { cost, aside, lift };
    }
  const { aside, lift } = best ?? { aside: 0, lift: -8 };
  return {
    position: [eye.x + Math.sin(aside * RAD) * Math.cos(lift * RAD) * AWAY, eye.y + Math.sin(lift * RAD) * AWAY, eye.z - Math.cos(aside * RAD) * Math.cos(lift * RAD) * AWAY],
    yaw: -aside || 0,
    pitch: lift,
    width: WIDE,
  };
}

const W = 1024;
const PAD = 52;
/** The board's three buttons, in the picture's own pixels from its foot. */
const BUTTON = { h: 92, gap: 24, foot: 40 };
export type BoardPress = "ok" | "off" | "more";

/** The board's buttons as they are drawn, in shares of its picture from its top left: the kit lights the one pointed at. */
export function boardButtons(aspect: number): { id: BoardPress; x: number; y: number; w: number; h: number; careful?: boolean }[] {
  const high = W / aspect;
  const wide = (W - PAD * 2 - BUTTON.gap * 2) / 3;
  return (["ok", "off", "more"] as const).map((id, i) => ({
    id,
    x: (PAD + i * (wide + BUTTON.gap)) / W,
    y: (high - BUTTON.foot - BUTTON.h) / high,
    w: wide / W,
    h: BUTTON.h / high,
    // Turning the page is taken back by the same press, so a press just beside it may count too.
    ...(id === "more" ? { careful: false } : {}),
  }));
}

/** What a press at (x, y) on the board means: x from its left, y from its top, both 0 to 1. "more" turns its page. */
export function boardPress(x: number, y: number, aspect: number): BoardPress | null {
  const up = (1 - y) * (W / aspect);
  if (up < BUTTON.foot - 10 || up > BUTTON.foot + BUTTON.h + 10) return null;
  // Between two of them, the nearer one.
  const [ok, off] = boardButtons(aspect).map((b) => b.x + b.w + BUTTON.gap / 2 / W);
  return x < ok! ? "ok" : x < off! ? "off" : "more";
}

/** The board's picture: a page with the sentence, and one of the same size with every word. */
function boardPicture(short: string, all: string, accent: string): { texture: THREE.CanvasTexture; aspect: number; show(whole: boolean): void } {
  const canvas = document.createElement("canvas");
  const g = canvas.getContext("2d")!;
  const size = (whole: boolean) => (whole ? 28 : 42);
  const font = (whole: boolean) => `${size(whole)}px system-ui, sans-serif`;
  const lay = (whole: boolean): string[] => {
    g.font = font(whole);
    const lines: string[] = [];
    let line = "";
    for (const word of (whole ? all : `${short} You can change this in the menu, under View.`).split(" ")) {
      const longer = line ? `${line} ${word}` : word;
      if (line && g.measureText(longer).width > W - PAD * 2) {
        lines.push(line);
        line = word;
      } else line = longer;
    }
    return [...lines, line];
  };
  const step = (whole: boolean) => Math.round(size(whole) * 1.36);
  const pages = { short: lay(false), whole: lay(true) };
  canvas.width = W;
  canvas.height = PAD + 66 + Math.max(pages.short.length * step(false), pages.whole.length * step(true)) + 30 + BUTTON.h + BUTTON.foot;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const show = (whole: boolean) => {
    g.fillStyle = "#0a1018";
    g.fillRect(0, 0, W, canvas.height);
    g.textAlign = "left";
    g.textBaseline = "top";
    g.fillStyle = accent;
    g.font = "bold 44px system-ui, sans-serif";
    g.fillText("Daily counts", PAD, PAD - 6);
    g.fillStyle = "#e8edf4";
    g.font = font(whole);
    (whole ? pages.whole : pages.short).forEach((text, i) => g.fillText(text, PAD, PAD + 66 + i * step(whole)));
    const wide = (W - PAD * 2 - BUTTON.gap * 2) / 3;
    const top = canvas.height - BUTTON.foot - BUTTON.h;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = "bold 36px system-ui, sans-serif";
    for (const [i, text] of ["OK", "Turn off", whole ? "Back" : "Read it all"].entries()) {
      const x = PAD + i * (wide + BUTTON.gap);
      g.beginPath();
      g.roundRect(x, top, wide, BUTTON.h, 20);
      g.fillStyle = i ? "#1b2735" : accent;
      g.fill();
      g.fillStyle = i ? "#e8edf4" : "#0a1018";
      g.fillText(text, x + wide / 2, top + BUTTON.h / 2 + 2);
    }
    texture.needsUpdate = true;
  };
  show(false);
  return { texture, aspect: W / canvas.height, show };
}

/** In view this long, its words have been shown; and this much later the board goes by itself. */
const SHOWN_MS = 10_000;
const GOES_MS = 10_000;
/** This long after putting a headset on or taking it off, the board takes its place anew. */
const SETTLED_MS = 500;
/** What a board that takes its place anew carries over. */
type Standing = { whole: boolean; told: boolean; seen: number; since: number };

/** The doors and signs standing now, as what the board keeps clear of. */
function standing(kit: WorldKit): KeepClear[] {
  const now = kit.standing?.();
  if (!now) return [];
  const at = (o: THREE.Object3D) => {
    const p = o.getWorldPosition(new THREE.Vector3());
    return { p, at: [p.x, p.z] as const };
  };
  return [
    ...now.doors.map(({ group, main }) => ({ at: at(group).at, half: main ? 1.28 : 1.01, low: 0, high: main ? 4 : 3.1 })),
    ...now.signs.filter((s) => s.visible && s.parent).map((s) => {
      const { p, at: spot } = at(s);
      return { at: spot, half: s.scale.x / 2, low: p.y - s.scale.y / 2, high: p.y + s.scale.y / 2, light: true };
    }),
  ];
}

/** `keep`: what of the level the board never stands in front of, besides its doors: a guide, the first thing to walk to. */
export function countLevel(kit: WorldKit, level: "tour" | "arcade", keep: readonly KeepClear[] = []): LevelCounts {
  try {
    const client = (window as Window & { BitPulseUsage?: UsageClient }).BitPulseUsage;
    // No words: not our address, or framed by somebody else's page. A browser driven by a script, or one set aside for
    // our own looks at the live site, is no visitor.
    if (!client?.words || navigator.webdriver || localStorage.getItem("nswp:unseen") === "1") return NOTHING;
    const xr = kit.editorXR?.();
    const inPlace = () => document.visibilityState === "visible" && !kit.crossingActive?.();
    const usage = client.install({ app: "worlds", surface: level, eligible: () => !kit.crossingActive?.() });
    /** The board while it stands. */
    let up: { tick(now: number): void } | null = null;
    let last: number | null = null;
    let started = false;
    let counted = false;
    /** The start, once a visit: as they arrive, or as they switch counting on later. */
    const start = () => {
      if (counted || !started || !usage.enabled()) return;
      counted = true;
      client.count("level-start", level, deviceWord(navigator.userAgent));
    };
    kit.controls.add({
      id: "daily-counts",
      section: "view",
      label: () => (client.switchWords() ? "Daily counts on this site" : "Daily counts across bitblocks.network"),
      detail: () => client.switchWords(),
      short: "Daily counts",
      careful: false,
      on: usage.enabled,
      act() {
        const on = !usage.enabled();
        usage.setEnabled(on);
        kit.controls.add();
        // Against the browser's wish the script takes only a press in this page, and a menu drawn by a client's page above
        // isn't one.
        if (on && !usage.enabled()) return kit.controls.say("Daily counts are still off", "Open this world in a tab of its own to turn them on.");
        kit.controls.say(on ? "Daily counts on" : "Daily counts off");
        start();
        // Switched on by somebody who was never told: told now, as on a first visit. Nothing goes before that.
        if (client.needsNotice() && !up) stand();
      },
    });

    // Both worlds are whole before their first picture (`build` waits for nothing), so none asks for `arrivalWaits`.
    onArrivalTimed((figure, ms) => {
      const step = figure === "busy" ? client.busy(ms) : client.arrived(ms);
      if (step) client.count(`world-${figure}`, step, arrivalDevice(navigator.userAgent));
    });

    /**
     * Stands until it is answered, or until it has been read: ten seconds in view and ten more, and later while the whole
     * text is open. Going by itself is neither a yes nor a no: counting stays as it was. Not seen that long, it stays
     * where it is for this visit, nothing is counted, and the next visit finds it again.
     */
    const stand = (before?: Standing) => {
      const { texture, aspect, show } = boardPicture(client.shortWords || client.words, client.words, `#${kit.accent.getHexString()}`);
      // In a headset, well inside what both eyes see.
      const worn = !!xr?.isPresenting;
      const place = boardPlace(kit.head, worn ? 1.2 : innerWidth / innerHeight, aspect, [...keep, ...standing(kit)], worn ? [MENU_PART] : pageParts(innerWidth, innerHeight));
      const stoodAt = kit.head.clone();
      // Drawn only while it is in view, which is how the page knows that it is.
      const eye = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.1), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
      eye.position.set(...place.position);
      let gone = false;
      let whole = before?.whole ?? false;
      let told = before?.told ?? false;
      if (whole) show(true);
      const close = kit.panel({
        kind: "custom",
        title: "Daily counts",
        texture,
        aspect,
        buttons: () => boardButtons(aspect),
        onPress(x, y) {
          const what = boardPress(x, y, aspect);
          if (!what) return;
          kit.sound("press");
          if (what === "more") return show((whole = !whole));
          if (what === "off") {
            usage.setEnabled(false);
            kit.controls.add();
            kit.controls.say("Daily counts off", "The switch is in the menu, under View.");
          }
          close();
        },
        // Closed by OK, by Turn off, or by the panel's own X: the kit closes no panel of a world's by itself, and leaving
        // the page closes nothing.
        onClose() {
          if (gone) return;
          gone = true;
          up = null;
          kit.scene.remove(eye);
          eye.geometry.dispose();
          eye.material.dispose();
          texture.dispose();
          if (moving) return stand({ whole, told, seen: mine.seen, since: mine.since });
          if (usage.enabled()) client.noticeShown();
        },
      }, place);
      const mine = { seen: before?.seen ?? 0, looked: null as number | null, since: before?.since ?? 0, last: null as number | null };
      let moving = false;
      let changed = 0;
      up = {
        tick(now) {
          const gap = mine.last === null ? 0 : Math.min(250, now - mine.last);
          mine.last = now;
          // Into a headset, or out of one, while it stands: it takes its place anew for how they see now, once their
          // head has settled. Not once they have walked on, nor for a moment's change.
          changed = !!xr?.isPresenting === worn ? 0 : changed + gap;
          if (changed >= SETTLED_MS && Math.hypot(kit.head.x - stoodAt.x, kit.head.z - stoodAt.z) < 1.5) {
            moving = true;
            return close();
          }
          // Only once it has been shown, and never while its whole text is being read beside it.
          if (mine.seen < SHOWN_MS || (whole && Math.hypot(kit.head.x - place.position[0], kit.head.z - place.position[2]) < 3)) return;
          if ((mine.since += gap) >= GOES_MS) close();
        },
      };
      eye.onBeforeRender = (_renderer, _scene, camera) => {
        const now = performance.now();
        // Read as the renderer set it. Asked for its world position, a headset's camera (which has no parent) works it out
        // again without where the visitor stands in the world, and all drawn after this in the frame lands elsewhere.
        const from = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
        const near = from.distanceTo(kit.head) < 0.4 && from.distanceTo(eye.position) < 3;
        const covered = !xr?.isPresenting && !!kit.editorCovered?.();
        if (!near || covered || !inPlace()) return void (mine.looked = null);
        if (mine.looked !== null) mine.seen += Math.min(250, now - mine.looked);
        mine.looked = now;
        if (mine.seen < SHOWN_MS || told) return;
        told = true;
        client.noticeShown();
      };
      kit.scene.add(eye);
    };

    let here = 0;
    const smooth = new Smoothness();
    return {
      update() {
        const now = performance.now();
        if (!inPlace()) {
          last = null;
          smooth.rest();
          return;
        }
        if (!started) {
          started = true;
          start();
          if (client.needsNotice()) stand();
        }
        up?.tick(now);
        if (last !== null) here += Math.min(1000, now - last);
        last = now;
        const session = xr?.isPresenting ? xr.getSession() : null;
        if (!session || session.visibilityState !== "visible") return smooth.rest();
        const share = smooth.frame(now, session.frameRate);
        if (share !== null) client.count("level-rate", level, shareWord(share));
      },
      area: (name) => client.count("level-area", name),
      finished(ms = here) {
        client.count("level-end", level, "finished");
        const time = client.played(ms);
        if (time) client.count("level-time", level, time);
      },
      again: () => client.count("level-again", level),
      next: (to) => client.count("level-next", level, to === "gallery" || to === "arcade" ? to : "other"),
    };
  } catch {
    // Storage, blockers or a fault in the counting never stop a world.
    return NOTHING;
  }
}
