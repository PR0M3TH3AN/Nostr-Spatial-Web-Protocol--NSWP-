import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { arrive, carriedForMs, type Test, type Walk } from "./carried-test.js";
import { testMaps, type TestMap } from "./test-maps.js";

// What a press on a test under My Worlds → Performance tests leads to. The page of its map opens, and the test begins by
// itself once they are in VR and the map is still. Nothing hangs in the world: what there is to read stands in the menu.
/** The map each walk stands on. */
const on = { speed: "bellwater640", order: "bellwater640", nature: "palmbay640" } as const satisfies Record<Walk, TestMap>;
const names = { speed: "speed test", order: "drawing order test", nature: "trees, land and sea test" } as const;
/** The menu's tab for the nine views' result (benchmark.ts), and the one for sculpting. */
export const result = "forge-compare", sculpt = "forge-sculpt-test";
/** To look ahead and put the hands down, and how long a map may take to be ready after that. */
const breathMs = 3000, patienceMs = 30_000;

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

/** How long the ground took to follow: while drawing, and once they let go. */
export function followed(r: { behind?: [number, number]; after?: [number, number] }) {
  const range = ([low, high]: [number, number]) => low === high ? low + " ms" : low + " to " + high + " ms";
  return [
    ...(r.behind ? ["Ground behind your hand: " + range(r.behind)] : []),
    ...(r.after ? ["Finished after letting go: " + range(r.after)] : []),
  ];
}

const steps = [
  "1. With this menu closed, hold the trigger and draw three strokes, each about a hand long.",
  "2. Hold A until the brush is about 8 cm wide. Draw three more.",
  "3. Open this menu again and press Done.",
];

export function questTests(kit: WorldKit, f: Forge, here?: TestMap) {
  const c = kit.controls;
  let waiting: Walk | undefined, since = 0, still = 0;
  let phase: "" | "opening" | "wait" | "fit" | "on" | "asked" | "done" = "", strokes = new Strokes(), felt = "", lines: string[] = [];
  const settled = () => f.inXR && f.ready && !f.transitioning && !kit.crossingActive?.();

  async function sculpting() {
    if (phase === "opening") return;
    phase = "opening";
    c.say("Opening Lantern Tarn…");
    const open = await f.openLantern?.();
    phase = open ? "wait" : "";
    if (open && !f.inXR) c.say("Press VR. The sculpting test starts when you're in.");
  }
  function done() {
    phase = "asked";
    lines = [strokes.line(), ...followed(f.strokeClock.reading())];
    c.add();
  }
  const line = (id: string, label: () => string, hidden: () => boolean) => ({ id: "fg-sculpt-" + id, section: sculpt, kind: "line" as const, label, hidden, act() {} });

  if (here) {
    // A test map's page has no editor. The Forge's own tile opens the test and its result there.
    if (!c.worldTile) c.worldMenu({ name: "Forge", icon: "raise", deskArch: true, tabs: [result] });
  } else {
    f.sculptTest = () => void sculpting();
    c.addSection({ id: sculpt, label: "Sculpting test", icon: "raise" });
    c.add(
      ...steps.map((step, i) => line("step-" + i, () => step, () => phase !== "on")),
      { id: "fg-sculpt-done", section: sculpt, tone: "primary", label: "Done", hidden: () => phase !== "on", act: done },
      line("asks", () => "How did the ground follow your hand?", () => phase !== "asked"),
      ...["Instant", "A beat behind", "Laggy"].map((label) => ({
        id: "fg-sculpt-" + label.toLowerCase().replaceAll(" ", "-"), section: sculpt, label, hidden: () => phase !== "asked",
        act() { felt = label.toLowerCase(); phase = "done"; c.add(); },
      })),
      line("felt", () => "Done · " + felt + ". This test sends nothing yet: a picture of this tab is all we need.", () => phase !== "done"),
      ...[0, 1, 2].map((i) => line("result-" + i, () => lines[i] ?? "", () => (phase !== "asked" && phase !== "done") || !lines[i])),
      { id: "fg-sculpt-back", section: sculpt, label: "Back to your world", hidden: () => !["on", "asked", "done"].includes(phase), act() { phase = ""; c.add(); f.leaveTest?.(); } },
    );
  }

  const next: Test | undefined = arrive();
  if (next && next !== "sculpting" && here === on[next]) {
    waiting = next;
    since = performance.now();
    if (!f.inXR) c.say("Press VR. The " + names[next] + " starts by itself when you're in.");
  }

  /** Each frame. Everything waits for VR and a settled map, so a press is never lost to loading. */
  return function update(now: number) {
    if (waiting) {
      if (!f.inXR && now - since > carriedForMs) return void (waiting = undefined);
      if (!settled() || kit.editingBlocked?.()) return void (still = 0);
      if (!still) {
        still = now || 1;
        return void c.say("Look straight ahead and touch nothing. The " + names[waiting] + " starts now. Opening the menu stops it.");
      }
      if (now - still < breathMs) return;
      if (f.startTest?.(waiting === "order")) waiting = undefined;
      else if (now - still > patienceMs) {
        waiting = undefined;
        c.say("The test couldn't start here. Open the Forge menu and press Run the speed test.");
      }
      return;
    }
    if (phase === "wait" && settled()) {
      phase = "fit";
      f.panel = "terrain";
      f.lowering = false;
      f.useShape();
      // Fitting keeps the brush that is already chosen.
      f.toggleView(true);
      if (kit.monitor && !kit.monitor.active) kit.monitor.toggle();
      kit.closeEditor?.();
      c.add();
    } else if (phase === "fit" && settled() && f.view.active) {
      phase = "on";
      strokes = new Strokes();
      f.strokeClock.clear();
      c.add();
      c.say("Draw three strokes, hold A for a wider brush, draw three more. Then open the menu: Sculpting test, Done.");
    } else if (phase === "on") strokes.read(f.busyDrawing, kit.monitor?.reading);
  };
}
