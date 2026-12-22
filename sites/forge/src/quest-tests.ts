import * as T from "three";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { openForgePage } from "./opening.js";

// "Quest tests": one short list, opened from the menu or from a button beside the opening map. A press sets the whole
// test up, so nothing is left to find in Settings. What to do, and the result, stand on a panel in the world. Nothing
// is sent from here: the speed test's own screen says what would go, and waits for its own press.
export const section = "forge-quest-tests";
export type Test = "speed" | "sculpting";

const carried = "forge:quest-test", carriedForMs = 180_000;
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const tab = (): Store | undefined => {
  try { return sessionStorage; } catch { return undefined; }
};
/** The speed test needs Bellwater's own page. This tab remembers the press, once, for a few minutes. */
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
  return (test === "speed" || test === "sculpting") && age >= 0 && age <= carriedForMs ? test : undefined;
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
    load: ours ? "BitBrowser doesn't give this page the headset's load yet." : quest ? "The Quest's own browser doesn't tell pages how hard the headset is working." : "",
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
export type Words = { title: string; lines: string[]; small?: string[]; buttons: Press[] };
const wide = 1024, high = 720, pad = 48, row = 92;
/** Where each button is on the panel, as shares of its picture. */
export function places(count: number) {
  const gap = 24, w = (wide - 2 * pad - gap * (count - 1)) / Math.max(1, count);
  return Array.from({ length: count }, (_, i) => ({ x: pad + i * (w + gap), y: high - pad - row, w, h: row }));
}
export function pressed(x: number, y: number, count: number) {
  return places(count).findIndex((b) => x * wide >= b.x && x * wide <= b.x + b.w && y * high >= b.y && y * high <= b.y + b.h);
}
function wrap(ctx: Pick<CanvasRenderingContext2D, "measureText">, text: string, most: number) {
  const out: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? line + " " + word : word;
    if (line && ctx.measureText(next).width > most) { out.push(line); line = word; }
    else line = next;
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
    const next = JSON.stringify([words.title, words.lines, words.small, words.buttons.map((b) => b.label)]);
    if (next === this.drawn) return;
    this.drawn = next;
    const g = this.canvas.getContext("2d")!;
    g.fillStyle = "#101719";
    g.fillRect(0, 0, wide, high);
    g.textBaseline = "top";
    g.fillStyle = "#9cf5e3";
    g.font = "600 56px system-ui, sans-serif";
    g.fillText(words.title, pad, pad, wide - 2 * pad);
    g.fillStyle = "#f3f7f6";
    g.font = "36px system-ui, sans-serif";
    let y = pad + 88;
    for (const line of words.lines) {
      for (const part of wrap(g, line, wide - 2 * pad)) { g.fillText(part, pad, y); y += 46; }
      y += 12;
    }
    g.fillStyle = "#b9c9c6";
    g.font = "28px system-ui, sans-serif";
    for (const line of words.small ?? []) for (const part of wrap(g, line, wide - 2 * pad)) { g.fillText(part, pad, y); y += 36; }
    g.textBaseline = "middle";
    g.textAlign = "center";
    g.font = "600 34px system-ui, sans-serif";
    places(words.buttons.length).forEach((b, i) => {
      g.fillStyle = "#9cf5e3";
      g.fillRect(b.x, b.y, b.w, b.h);
      g.fillStyle = "#101719";
      g.fillText(words.buttons[i].label, b.x + b.w / 2, b.y + b.h / 2, b.w - 20);
    });
    g.textAlign = "left";
    this.texture.needsUpdate = true;
  }
  /** Beside what the visitor looks at: `right`, `down` and `ahead` in metres from their head, turned to face them. */
  show(right: number, down: number, ahead: number, width: number) {
    this.hide();
    const xr = this.kit.editorXR?.(), forward = new T.Vector3(0, 0, -1);
    if (xr?.isPresenting) forward.transformDirection(xr.getCamera().matrixWorld);
    forward.setY(0);
    if (forward.lengthSq() < .01) forward.set(0, 0, -1);
    forward.normalize();
    const { head } = this.kit;
    const x = head.x + forward.x * ahead - forward.z * right, z = head.z + forward.z * ahead + forward.x * right;
    this.away = this.kit.panel({
      kind: "custom", title: "Quest tests", texture: this.texture, aspect: wide / high,
      onPress: (px, py) => this.words.buttons[pressed(px, py, this.words.buttons.length)]?.act(),
      onClose: () => { this.away = undefined; },
    }, { position: [x, head.y - down, z], yaw: Math.atan2(head.x - x, head.z - z) * 180 / Math.PI, pitch: 0, width });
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

const speedLabel = "Speed test · 4 minutes", sculptLabel = "Sculpting · 4 minutes";
/** The speed test's own result rows, in the order they are read out. */
const results = ["forge-route-verdict", "forge-route-worst", "forge-route-chip", "forge-route-status"];
const sendRow = "forge-route-share-send", sendHint = "To send it, turn your left wrist up, read what goes, and press Send to BitPulse.";

export function questTests(kit: WorldKit, f: Forge, o: { bellwater: boolean; start: boolean; where: () => ReturnType<typeof whereItRan> }) {
  const c = kit.controls, board = new Board(kit);
  /** Beside every step and result, before anything is sent. */
  const small = () => { const { ran, load } = o.where(); return load ? [ran, load] : [ran]; };
  let phase: "" | "speed-wait" | "speed-open" | "speed-run" | "speed-done" | "opening" | "sculpt-wait" | "sculpt-fit" | "sculpt-on" = "";
  let strokes = new Strokes(), offered = false, nextRead = 0, root = f.root;
  const back: Press = {
    label: "Back to Forge",
    act() {
      board.hide();
      phase = "";
      if (o.bellwater) openForgePage("/", f.inXR);
      else f.leaveTest?.();
    },
  };
  const list = () => { c.add(); c.signal("show:" + section); };

  function speed() {
    if (!o.bellwater) {
      carry("speed");
      board.hide();
      // My Worlds keeps the current edit, or says why it can't, before the page changes.
      if (!c.run("fg-test-stress640")) c.say("Finish what is open in My Worlds, then press Speed test again.");
      return;
    }
    phase = "speed-wait";
    if (!f.inXR) c.say("Press VR. The speed test opens when you're in.");
  }
  async function sculpting() {
    if (o.bellwater) {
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
  function finish() {
    phase = "";
    const say = (felt?: string) => board.say({
      title: felt ? "Done · " + felt : "How did the ground follow your hand?",
      lines: [strokes.line(), ...followed(f.strokeClock.reading()), ...(felt ? ["Nothing was sent. A picture of this panel is all we need."] : [])],
      small: small(),
      buttons: felt ? [back] : ["Instant", "A beat behind", "Laggy"].map((label) => ({ label, act: () => say(label.toLowerCase()) })),
    });
    say();
  }

  c.addSection({ id: section, label: "Quest tests", icon: "vr", note: () => o.where().name });
  c.add(
    { id: "fg-quest-speed", section, icon: "vr", tone: "primary", label: speedLabel, act: speed },
    { id: "fg-quest-speed-about", section, kind: "line", label: "Bellwater 640 m, nine views. You see what it sends before you press.", act() {} },
    { id: "fg-quest-sculpt", section, icon: "raise", tone: "primary", label: sculptLabel, act: () => void sculpting() },
    { id: "fg-quest-sculpt-about", section, kind: "line", label: "Lantern Tarn on the table, with Raise and the performance monitor on. Sends nothing.", act() {} },
    { id: "fg-quest-open", section: "travel", icon: "vr", label: "Quest tests", act: list },
  );
  if (!o.bellwater) c.add({ id: "fg-quest-open-forge", section: "my-worlds", icon: "vr", label: "Quest tests", hidden: () => !f.inXR, act: list });

  const next = arrive();
  if (next === "speed" && o.bellwater) speed();
  if (next === "sculpting" && !o.bellwater) void sculpting();

  /** Each frame. Everything waits for VR and a settled map, so a press is never lost to loading. */
  return function update(now: number) {
    const settled = f.inXR && f.ready && !f.transitioning && !kit.crossingActive?.();
    // The button beside the opening map, until they draw, open another map or put it away.
    if (o.start && !offered && settled && f.view.active && !phase) {
      offered = true;
      root = f.root;
      board.say({ title: "Quest tests", lines: ["Speed or sculpting, about four minutes each. One press sets it up."], buttons: [{ label: "Open", act: list }] });
      board.show(.42, .25, .85, .42);
    } else if (offered && !phase && o.start && board.up && (f.root !== root || f.busyDrawing)) {
      o.start = false;
      board.hide();
    }
    if (!phase) return;
    if (phase === "speed-wait" && settled) {
      phase = "speed-open";
      board.say({
        title: speedLabel,
        lines: ["1. Press Run & send on your wrist.", "2. Look straight ahead and touch nothing. It moves you between nine views.", "Opening the menu stops it. Your result comes up here."],
        small: small(),
        buttons: [back],
      });
      board.show(-.75, .1, 1.25, .8);
      f.displays.comparison?.();
    } else if (phase === "speed-open" && f.benchmarkFrame) {
      // Out of the picture while it measures.
      board.hide();
      phase = "speed-run";
    } else if (phase === "speed-run" && !f.benchmarkFrame && settled) {
      phase = "speed-done";
      nextRead = 0;
      board.show(0, .1, 1.25, .9);
    } else if (phase === "speed-done" && now >= nextRead) {
      nextRead = now + 500;
      const rows = c.view().sections.flatMap((s) => s.items);
      const lines = results.flatMap((id) => rows.find((r) => r.id === id)?.label || []);
      if (rows.some((r) => r.id === sendRow)) lines.push(sendHint);
      board.say({ title: "Speed test · your result", lines, small: small(), buttons: [back] });
      if (!board.up) phase = "";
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
      board.show(-.52, .15, .85, .5);
    } else if (phase === "sculpt-on") strokes.read(f.busyDrawing, kit.monitor?.reading);
  };
}
