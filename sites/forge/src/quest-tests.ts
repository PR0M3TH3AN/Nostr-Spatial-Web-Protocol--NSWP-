import * as T from "three";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { openForgePage } from "./opening.js";
import { tellsLoad } from "./headset-load.js";
import { whichQuest } from "./ran.js";
import { testMaps, type TestMap } from "./test-maps.js";

// "Quest tests": one short list, opened from the menu or from a button beside the opening map. A press sets the whole
// test up, so nothing is left to find in Settings. What to do, and the result, stand on a panel in the world. Nothing
// is sent by a test: the result says what would go, and Send is a press of its own, here or on the wrist.
export const section = "forge-quest-tests";
export type Test = "speed" | "sculpting" | "order" | "nature";
/** The map a test stands on, where it needs a page of its own. */
const on = { speed: "bellwater640", order: "bellwater640", nature: "palmbay640" } as const satisfies Partial<Record<Test, TestMap>>;
type Walk = keyof typeof on;

const carried = "forge:quest-test", carriedForMs = 180_000;
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const tab = (): Store | undefined => {
  try { return sessionStorage; } catch { return undefined; }
};
const used = "forge:quest-tests-used";
const lasting = (): Storage | undefined => {
  try { return localStorage; } catch { return undefined; }
};
/**
 * Whether the panel may come up by itself: only on a device where somebody has used these tests. Everyone else finds
 * them under Travel and Worlds. The first visit since this rule settles it for a device that came before it: one with
 * a saved world or a sent speed test counts as having used them. After that only a press of a test does.
 */
export function usedBefore(store = lasting()) {
  try {
    if (!store) return false;
    const kept = store.getItem(used);
    if (kept) return kept === "1";
    let known = store.getItem("forge:speed-quest") !== null;
    for (let i = 0; i < store.length && !known; i++) known = /^forge:(user:[^:]+:)?last$/.test(store.key(i) ?? "");
    store.setItem(used, known ? "1" : "0");
    return known;
  } catch { return false; }
}
const nowUsed = (store = lasting()) => {
  try { store?.setItem(used, "1"); } catch { /* the rows in the menu are still there */ }
};
/** A speed test needs its map's own page. This tab remembers the press, once, for a few minutes. */
export function carry(test: Test, store = tab(), now = Date.now()) {
  try { store?.setItem(carried, test + " " + now); } catch { /* the list is on the next page too */ }
}
export function arrive(store = tab(), now = Date.now()): Test | undefined {
  let kept: string | null = null;
  try {
    kept = store?.getItem(carried) ?? null;
    store?.removeItem(carried);
  } catch { return; }
  const [test, at] = (kept ?? "").split(" "), age = now - Number(at);
  return (test === "speed" || test === "sculpting" || test === "order" || test === "nature") && age >= 0 && age <= carriedForMs ? test : undefined;
}

/**
 * Where a test ran, as the browser itself says it: two runs are only compared with this beside them. Shown, not sent.
 * The kit is getting one reader of this for every app, which takes this one's place.
 */
export function whereItRan(agent: string, build: string, now = new Date(), bitBrowser = typeof (globalThis as { nswp?: { can?: unknown } }).nswp?.can === "function") {
  const said = (pattern: RegExp) => pattern.exec(agent)?.[1];
  const bit = said(/BitBrowser\/(?:[\d.]+-)?(\d{4}-\d\d-\d\d(?:[a-z]{1,2}|-[a-z]{1,12})?)(?![\w-])/), quest = said(/OculusBrowser\/(\d+(?:\.\d+){0,3})/);
  const chromium = said(/Chrom(?:e|ium)\/(\d+)/), model = said(/\bQuest (3S|3|Pro|2)\b/), ours = bitBrowser || /BitBrowser\//.test(agent);
  const name = ours ? "BitBrowser" + (bit ? " " + bit : "") : quest ? "Quest Browser " + quest : chromium ? "Chromium " + chromium : "Browser not named";
  return {
    name,
    ran: [name, (ours || quest) && chromium && "Chromium " + chromium, model && "Quest " + model, now.toISOString().slice(0, 10), "Forge " + build.slice(0, 8)].filter(Boolean).join(" · "),
    // Only the headset knows its load, and only BitBrowser can pass it on. Never a guess.
    load: ours ? tellsLoad() ? "" : "This BitBrowser doesn't give this page the headset's load yet." : quest ? "The Quest's own browser doesn't tell pages how hard the headset is working." : "",
  };
}

/** The sculpting test's own figures, read from the monitor the visitor sees: only while a stroke is being made. */
export class Strokes {
  count = 0;
  private low = Infinity;
  private peak = 0;
  private drawing = false;
  read(drawing: boolean, reading?: { fps: number; peakMs: number }) {
    if (this.drawing && !drawing) this.count++;
    this.drawing = drawing;
    if (!drawing || !reading) return;
    if (reading.fps > 0) this.low = Math.min(this.low, reading.fps);
    if (reading.peakMs > 0) this.peak = Math.max(this.peak, reading.peakMs);
  }
  line() {
    const made = this.count + (this.count === 1 ? " stroke" : " strokes");
    return Number.isFinite(this.low)
      ? made + " · lowest " + Math.round(this.low) + " frames a second · longest frame " + Math.round(this.peak) + " ms"
      : made + " · no frames read";
  }
}

export type Press = { label: string; act(): void };
/** `stacked`: each button the whole width, one above the other. */
export type Words = { title: string; lines: string[]; small?: string[]; buttons: Press[]; stacked?: boolean };
const wide = 1024, high = 720, pad = 48;
/** Where each button is on the panel, in its picture's pixels: side by side, two by two when there are four, or stacked. */
export function places(count: number, stacked = false) {
  const across = stacked ? 1 : count === 4 ? 2 : Math.max(1, count), rows = Math.ceil(count / across), gap = rows > 4 ? 16 : 24, row = rows > 4 ? 92 : 112, w = (wide - 2 * pad - gap * (across - 1)) / across;
  return Array.from({ length: count }, (_, i) => ({
    x: pad + (i % across) * (w + gap), y: high - pad - row - (rows - 1 - Math.floor(i / across)) * (row + gap), w, h: row,
  }));
}
export function pressed(x: number, y: number, count: number, stacked = false) {
  return places(count, stacked).findIndex((b) => x * wide >= b.x && x * wide <= b.x + b.w && y * high >= b.y && y * high <= b.y + b.h);
}
/** Lines that don't fit one page in large words, as pages. About 46 letters go on a line, and eight lines on a page. */
export function pages(lines: string[]) {
  const out: string[][] = [[]];
  let left = 8;
  for (const line of lines) {
    const tall = Math.ceil(line.length / 46);
    if (tall > left && out[out.length - 1].length) { out.push([]); left = 8; }
    out[out.length - 1].push(line);
    left -= tall;
  }
  return out;
}
/** A long row of figures as short lines, each figure whole: its heading first, then as many to a line as fit in large words. */
export function listed(row: string) {
  const [head, rest] = row.split(/: (.*)/s), out = [head + ":"];
  if (!rest) return [row];
  let line = "";
  for (const part of rest.split(" · ")) {
    const next = line ? line + " · " + part : part;
    if (line && next.length > 46) { out.push(line); line = part; }
    else line = next;
  }
  return [...out, line];
}
export function wrap(ctx: Pick<CanvasRenderingContext2D, "measureText">, text: string, most: number) {
  const out: string[] = [], fits = (line: string) => ctx.measureText(line).width <= most;
  let line = "";
  // A dot stands between two things on one line, so none begins or ends a line. A thing that fits a line isn't broken.
  for (const part of text.split(" · ")) {
    if (line && fits(line + " · " + part)) { line += " · " + part; continue; }
    if (line) out.push(line);
    line = "";
    for (const word of part.split(" ")) {
      const next = line ? line + " " + word : word;
      if (line && !fits(next)) { out.push(line); line = word; }
      else line = next;
    }
  }
  return line ? [...out, line] : out;
}

/** One panel of words and buttons, hung in the world. The kit's own panels can be pressed while the map is edited. */
class Board {
  private canvas = document.createElement("canvas");
  private texture: T.CanvasTexture;
  private away?: () => void;
  private words: Words = { title: "", lines: [], buttons: [] };
  private drawn = "";
  constructor(private kit: WorldKit) {
    this.canvas.width = wide;
    this.canvas.height = high;
    this.texture = new T.CanvasTexture(this.canvas);
    this.texture.colorSpace = T.SRGBColorSpace;
  }
  get up() { return !!this.away; }
  say(words: Words) {
    this.words = words;
    const next = JSON.stringify([words.title, words.lines, words.small, words.stacked, words.buttons.map((b) => b.label)]);
    if (next === this.drawn) return;
    this.drawn = next;
    const g = this.canvas.getContext("2d")!, most = wide - 2 * pad, buttons = places(words.buttons.length, words.stacked), top = pad + 84;
    g.fillStyle = "#101719";
    g.fillRect(0, 0, wide, high);
    g.textBaseline = "top";
    g.fillStyle = "#9cf5e3";
    g.font = "600 56px system-ui, sans-serif";
    g.fillText(words.title, pad, pad, most);
    // As large as fits above the buttons.
    for (const size of [38, 34, 30, 27, 24]) {
      const put: [string, string, string, number][] = [];
      let y = top;
      for (const [lines, colour, px] of [[words.lines, "#f3f7f6", size], [words.small ?? [], "#b9c9c6", Math.min(size, 28)]] as const) {
        const font = px + "px system-ui, sans-serif";
        g.font = font;
        for (const line of lines) {
          for (const part of wrap(g, line, most)) { put.push([part, colour, font, y]); y += px * 1.25; }
          y += px / 3;
        }
      }
      if (size > 24 && y > (buttons[0]?.y ?? high) - 8) continue;
      for (const [part, colour, font, at] of put) { g.fillStyle = colour; g.font = font; g.fillText(part, pad, at); }
      break;
    }
    g.textBaseline = "middle";
    g.textAlign = "center";
    buttons.forEach((b, i) => {
      g.fillStyle = "#9cf5e3";
      g.fillRect(b.x, b.y, b.w, b.h);
      g.fillStyle = "#101719";
      g.font = "600 " + (words.stacked ? 48 : 38) + "px system-ui, sans-serif";
      const parts = wrap(g, words.buttons[i].label, b.w - 28);
      parts.forEach((part, k) => g.fillText(part, b.x + b.w / 2, b.y + b.h / 2 + (k - (parts.length - 1) / 2) * 42, b.w - 20));
    });
    g.textAlign = "left";
    this.texture.needsUpdate = true;
  }
  private put?: [right: number, down: number, ahead: number, width: number];
  private aside?: number;
  /** Which way they look, on the level. */
  private looking() {
    const xr = this.kit.editorXR?.(), forward = new T.Vector3(0, 0, -1);
    if (xr?.isPresenting) forward.transformDirection(xr.getCamera().matrixWorld);
    forward.setY(0);
    return forward.lengthSq() < .01 ? forward.set(0, 0, -1) : forward.normalize();
  }
  /** Where they look now: `right`, `down` and `ahead` in metres from their head, turned to face them. */
  show(right: number, down: number, ahead: number, width: number) {
    this.hide();
    this.put = [right, down, ahead, width];
    const forward = this.looking(), { head } = this.kit;
    const x = head.x + forward.x * ahead - forward.z * right, z = head.z + forward.z * ahead + forward.x * right;
    this.at.set(x, 0, z);
    this.away = this.kit.panel({
      kind: "custom", title: "Quest tests", texture: this.texture, aspect: wide / high,
      onPress: (px, py) => this.words.buttons[pressed(px, py, this.words.buttons.length, this.words.stacked)]?.act(),
      onClose: () => { this.away = undefined; },
    }, { position: [x, head.y - down, z], yaw: Math.atan2(head.x - x, head.z - z) * 180 / Math.PI, pitch: 0, width });
  }
  private readonly at = new T.Vector3();
  /** They look at it, not past it: within 18 degrees of its middle, where the frame-rate box would cover its corner. */
  get faced() { return !!this.away && this.looking().angleTo(this.at.clone().sub(this.kit.head).setY(0)) < Math.PI / 10; }
  /** Each frame it should stay in front of them: brought round once they have looked well away from it for a moment. */
  follow(now: number) {
    if (!this.away || !this.put) return;
    const to = this.at.clone().sub(this.kit.head).setY(0), far = to.length(), turned = Math.atan2(this.put[0], this.put[2]);
    const angle = Math.abs(this.looking().angleTo(to) - Math.abs(turned));
    if (angle < Math.PI / 5 && far < 2.5) this.aside = undefined;
    else if (now - (this.aside ??= now) > 600) {
      this.aside = undefined;
      this.show(...this.put);
    }
  }
  hide() {
    const away = this.away;
    this.away = undefined;
    away?.();
  }
}

/** How long the ground took to follow: while drawing, and once they let go. */
export function followed(r: { behind?: [number, number]; after?: [number, number] }) {
  const range = ([low, high]: [number, number]) => low === high ? low + " ms" : low + " to " + high + " ms";
  return [
    ...(r.behind ? ["Ground behind your hand: " + range(r.behind)] : []),
    ...(r.after ? ["Finished after letting go: " + range(r.after)] : []),
  ];
}

const natureLabel = "Trees, land and sea · 4 minutes", speedLabel = "Speed test · 4 minutes", sculptLabel = "Sculpting · 4 minutes", orderLabel = "Drawing order · 2 minutes", roomLabel = "Empty room · 2 minutes";
/** What the speed test's own rows say, by the end of their names: one report, one set of words, here and on the wrist. */
const resultRows = ["verdict", "order-0", "order-1", "order-2", "status", "share-status"], sentRows = ["share-ran", "share-load", "share-new", "share-what", "share-names", "share-worked", "share-when", "worst", "chip"];
const sendShort = "Send gives BitPulse's operator these numbers, your browser, your headset and the day. No name, no account.";
/** The result's own words for the "share-new" row, which stands in full under "What is sent". */
const newShort = "Marked as a test: a real run, kept out of the averages.";
/** Straight ahead, a little under the eyes, between the hands and above where they rest. */
const ahead = [0, .1, 1.2, .95] as const;

export function questTests(kit: WorldKit, f: Forge, o: { here?: TestMap; start: boolean; where: () => ReturnType<typeof whereItRan> }) {
  const c = kit.controls, board = new Board(kit), before = usedBefore();
  /** Beside every step and result, before anything is sent. */
  const small = () => { const { ran, load } = o.where(); return load ? [ran, load] : [ran]; };
  let phase: "" | "speed-wait" | "speed-open" | "speed-run" | "speed-done" | "opening" | "sculpt-wait" | "sculpt-fit" | "sculpt-on" = "";
  /** Which walk the panel is on: nine views of one of the two maps, or Bellwater's three drawing orders. */
  let walk: Walk = "speed";
  const names = { speed: ["Speed test", speedLabel], order: ["Drawing order", orderLabel], nature: ["Trees, land and sea", natureLabel] } as const;
  let strokes = new Strokes(), offered = 0, nextRead = 0, root = f.root, page = 0, tidied = false;
  const rowsNow = () => {
    const all = c.view().sections.flatMap((s) => s.items);
    return (id: string) => all.find((r) => r.id === "forge-route-" + id)?.label || "";
  };
  const press = (id: string) => () => { c.run("forge-route-" + id); nextRead = 0; };
  const back: Press = {
    label: "Back to Forge",
    act() {
      board.hide();
      phase = "";
      if (o.here) openForgePage("/", f.inXR);
      else f.leaveTest?.();
    },
  };
  const list = () => { c.add(); c.signal("show:" + section); };
  function ready(status = "") {
    board.say({
      title: names[walk][1],
      lines: walk === "order" ? [...(status ? [status] : []), "Press Start, look straight ahead and touch nothing.", "It stands you at two places and draws each in three orders. Opening the menu stops it.", "In BitBrowser only. Nothing is sent."]
        : [...(status ? [status] : []), "Press Start, look straight ahead and touch nothing.", "It moves you between nine views for about 90 seconds. Opening the menu stops it.", "Nothing is sent. You see the result first, and choose."],
      small: small(),
      buttons: [{ label: "Start", act: begin }, back],
    });
  }
  /** The same Start as on the wrist: this opens its question and answers it, and the test shuts the menu itself. */
  function begin() {
    phase = "speed-open";
    f.displays.comparison?.(walk === "order");
    c.run("forge-route-start");
    nextRead = 0;
  }
  /** The result, and everything Send would give, before the press. The rows are the wrist's own. */
  function result() {
    const says = rowsNow(), send = says("share-send"), quest = says("share-quest"), goes = says("share-what");
    const turn = (to: number) => () => { page = to; nextRead = 0; result(); };
    const more = goes ? pages(sentRows.flatMap((id) => (id === "share-load" ? listed(says(id)) : says(id))).filter(Boolean)) : [];
    if (page > more.length) page = 0;
    if (page) return board.say({
      title: "What Send gives · " + page + " of " + more.length,
      lines: more[page - 1],
      buttons: [...(page < more.length ? [{ label: "More", act: turn(page + 1) }] : []), { label: "Back to the result", act: turn(0) }],
    });
    board.say({
      title: names[walk][0] + " · your result",
      lines: [...resultRows.map(says).filter(Boolean), ...(walk === "order" && says("verdict") ? ["Nothing was sent. A picture of this panel is all we need."] : []), ...(goes ? [sendShort, ...(says("share-new") ? [newShort] : [])] : [])],
      small: [o.where().name],
      buttons: [
        // Until they say which Quest it is, that is the first press, and Send comes after it.
        ...(send && quest !== whichQuest ? [{ label: send, act: press("share-send") }] : []),
        ...(quest ? [{ label: quest === whichQuest ? "Which Quest is this?" : quest.replace("Headset: ", "").replace(" · press to change", " · change"), act: press("share-quest") }] : []),
        ...(goes ? [{ label: "What is sent", act: turn(1) }] : []),
        // Stopped before it had an answer.
        ...(says("verdict") ? [] : [{ label: "Start again", act: begin }]),
        back,
      ],
    });
  }

  /** The nine views of either map, and Bellwater's three drawing orders. */
  function speed(test: Walk = "speed") {
    const [name] = names[test];
    o.start = false;
    nowUsed();
    if (o.here !== on[test]) {
      carry(test);
      board.hide();
      const { example } = testMaps[on[test]];
      // My Worlds keeps the current edit, or says why it can't, before the page changes. A test map has none to keep.
      if (o.here) openForgePage(`/?example=${example}`, f.inXR);
      else if (!c.run("fg-test-" + example)) c.say("Finish what is open in My Worlds, then press " + name + " again.");
      return;
    }
    // One result at a time: the other test's stays until they have done with it.
    if (test !== walk && rowsNow()("verdict")) return void c.say("Clear the last test's result first, then press " + name + " again.");
    walk = test;
    phase = "speed-wait";
    if (!f.inXR) c.say("Press VR. The " + name.toLowerCase() + (test === "speed" ? "" : " test") + " opens when you're in.");
  }
  async function sculpting() {
    o.start = false;
    nowUsed();
    if (o.here) {
      carry("sculpting");
      return openForgePage("/", f.inXR);
    }
    if (phase === "opening") return;
    board.hide();
    phase = "opening";
    c.say("Opening Lantern Tarn…");
    const open = await f.openLantern?.();
    phase = open ? "sculpt-wait" : "";
    if (open && !f.inXR) c.say("Press VR. The sculpting test starts when you're in.");
  }
  /** A page of its own, with none of Forge in it: how much this browser can carry beside one cube. */
  function room() {
    o.start = false;
    nowUsed();
    board.hide();
    if (o.here) openForgePage("/empty-room/", f.inXR);
    else if (!c.run("fg-test-room")) c.say("Finish what is open in My Worlds, then press Empty room again.");
  }
  function finish() {
    phase = "";
    const say = (felt?: string) => board.say({
      title: felt ? "Done · " + felt : "How did the ground follow your hand?",
      lines: [strokes.line(), ...followed(f.strokeClock.reading()), ...(felt ? ["Nothing was sent. A picture of this panel is all we need."] : [])],
      small: small(),
      buttons: felt ? [back] : ["Instant", "A beat behind", "Laggy"].map((label) => ({ label, act: () => say(label.toLowerCase()) })),
    });
    say();
    board.show(...ahead);
  }

  c.addSection({ id: section, label: "Quest tests", icon: "vr", note: () => o.where().name });
  c.add(
    { id: "fg-quest-nature", section, icon: "vr", tone: "primary", label: natureLabel, act: () => speed("nature") },
    { id: "fg-quest-nature-about", section, kind: "line", label: "Palm Bay 640 m, nine views: surf, palms, jungle and mountain. You see what it sends before you press.", act() {} },
    { id: "fg-quest-speed", section, icon: "vr", tone: "primary", label: speedLabel, act: () => speed() },
    { id: "fg-quest-speed-about", section, kind: "line", label: "Bellwater 640 m, nine views. You see what it sends before you press.", act() {} },
    { id: "fg-quest-order", section, icon: "vr", tone: "primary", label: orderLabel, act: () => speed("order") },
    { id: "fg-quest-order-about", section, kind: "line", label: "Is it quicker to draw the ground last? Two places on Bellwater, in BitBrowser. Sends nothing.", act() {} },
    { id: "fg-quest-sculpt", section, icon: "raise", tone: "primary", label: sculptLabel, act: () => void sculpting() },
    { id: "fg-quest-sculpt-about", section, kind: "line", label: "Lantern Tarn on the table, with Raise and the performance monitor on. Sends nothing.", act() {} },
    { id: "fg-quest-room", section, icon: "vr", tone: "primary", label: roomLabel, act: room },
    { id: "fg-quest-room-about", section, kind: "line", label: "One cube and a growing load, to compare two browsers. Sends nothing.", act() {} },
    { id: "fg-quest-open", section: "travel", icon: "vr", label: "Quest tests", act: list },
  );
  if (!o.here) c.add({ id: "fg-quest-open-forge", section: "my-worlds", icon: "vr", label: "Quest tests", hidden: () => !f.inXR, act: list });

  f.resultPanel = () => f.inXR && (phase === "speed-run" || phase === "speed-done");
  // The frame-rate box hangs across the top left of the view, over a panel that stands ahead. Only sculpting needs it, and not while they read the panel.
  const box = kit.monitor?.options, blocked = box?.blocked;
  if (box) box.blocked = () => (blocked?.() ?? false) || (phase === "sculpt-on" ? board.faced : board.up);

  const next = arrive();
  if (next && next !== "sculpting" && o.here === on[next]) speed(next);
  if (next === "sculpting" && !o.here) void sculpting();

  /** Each frame. Everything waits for VR and a settled map, so a press is never lost to loading. */
  return function update(now: number) {
    const settled = f.inXR && f.ready && !f.transitioning && !kit.crossingActive?.();
    // The button beside the opening map, where these tests have been used before, until they choose a test, draw, open another map or put it away.
    if (o.start && before && !offered && settled && f.view.active && !phase) {
      offered = now || 1;
      root = f.root;
      board.say({
        // Five buttons leave no room for a line of words.
        title: "Quest tests · one press each", stacked: true, lines: [],
        buttons: [{ label: natureLabel, act: () => speed("nature") }, { label: speedLabel, act: () => speed() }, { label: orderLabel, act: () => speed("order") }, { label: sculptLabel, act: () => void sculpting() }, { label: roomLabel, act: room }],
      });
      board.show(...ahead);
    } else if (offered && !phase && o.start && board.up) {
      if (f.root !== root || f.busyDrawing) {
        o.start = false;
        board.hide();
        // The first look round as VR begins; after that it stays where it is, out of the way of the map.
      } else if (now - offered < 8000) board.follow(now);
    }
    if (!phase) return;
    if (phase === "speed-wait" && settled) {
      phase = "speed-open";
      ready();
      board.show(...ahead);
    } else if (phase === "speed-open" && f.benchmarkFrame) {
      // Out of the picture while it measures.
      board.hide();
      phase = "speed-run";
    } else if (phase === "speed-open") {
      if (!board.up) return void (phase = "");
      board.follow(now);
      if (now < nextRead) return;
      nextRead = now + 500;
      // Why it didn't start, if it didn't.
      ready(rowsNow()("status"));
    } else if (phase === "speed-run" && !f.benchmarkFrame && settled) {
      phase = "speed-done";
      nextRead = page = 0;
      tidied = false;
      result();
      board.show(...ahead);
    } else if (phase === "speed-done") {
      if (!board.up) return void (phase = "");
      board.follow(now);
      if (now < nextRead) return;
      nextRead = now + 500;
      result();
      // The test ends by opening the same result on the wrist, across this one. It stays a press away in the menu.
      if (!tidied && rowsNow()("verdict")) {
        tidied = true;
        kit.closeEditor?.();
      }
    } else if (phase === "sculpt-wait" && settled) {
      phase = "sculpt-fit";
      f.panel = "terrain";
      f.lowering = false;
      f.useShape();
      // Fitting keeps the brush that is already chosen.
      f.toggleView(true);
      if (kit.monitor && !kit.monitor.active) kit.monitor.toggle();
      kit.closeEditor?.();
      c.add();
    } else if (phase === "sculpt-fit" && settled && f.view.active) {
      phase = "sculpt-on";
      strokes = new Strokes();
      f.strokeClock.clear();
      board.say({
        title: sculptLabel,
        lines: ["1. Hold the trigger and draw three strokes, each about a hand long.", "2. Hold A until the brush is about 8 cm wide. Draw three more.", "3. Press Done."],
        small: small(),
        buttons: [{ label: "Done", act: finish }, back],
      });
      // Beside the table on the right: the menu's hand and the frame-rate box have the left.
      board.show(.62, -.1, 1.1, .7);
    } else if (phase === "sculpt-on") strokes.read(f.busyDrawing, kit.monitor?.reading);
  };
}
