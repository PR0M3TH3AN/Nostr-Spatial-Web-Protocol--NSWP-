// Only the X10 test page. No change to a saved world, device preference or report.
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { CloseStop } from "./close-room-stop.js";
import type { AtmosphereStop } from "./room-atmosphere-stop.js";
import { MeasuredRun, pace, type CostPage, type RunRoom } from "./room-costs.js";
import type { CostRoom } from "./room-costs-switches.js";
import type { CostTurn } from "./room-costs-plan.js";

export const originalShafts = 25, enhancedShafts = 55;
type Look = "A" | "B";
const names = { A: "A · Original", B: "B · Deeper walls and brighter rays" };

function reading(turns: CostTurn<Look>[], look: Look) {
  const sample = turns.filter(t => t.name === look);
  const fps = sample.reduce((n,t) => n+t.frames, 0) / sample.reduce((n,t) => n+t.seconds, 0);
  const gpu = sample.every(t => t.gpuMs !== null) ? sample.reduce((n,t) => n+t.gpuMs!, 0) / sample.length : undefined;
  return look + " · " + fps.toFixed(1) + " fps" + (gpu === undefined ? "" : " · " + gpu.toFixed(1) + " ms graphics");
}

/** The manual button changes just the two effects. The timed comparison borrows
 * the normal opening settings, holds the same pose and restores the visitor's
 * choices on every exit. Both looks use the same visibility optimizations. */
export class X10Looks {
  private run?: MeasuredRun<Look>;
  private result = "";
  get running() { return !!this.run?.running; }
  constructor(private controls: Pick<WorldKit["controls"], "say" | "add">,
    private close: Pick<CloseStop, "setup" | "held" | "on">,
    private mood: Pick<AtmosphereStop, "setup" | "held" | "on">,
    private room: Pick<CostRoom, "lend" | "ready" | "inPlace" | "away">,
    private page: CostPage, private busy: () => boolean) {}

  private get original() { return !this.close.setup.enhanced && this.mood.setup.shafts === originalShafts; }
  private flip() {
    if (this.running || this.busy()) return;
    if (!this.close.on || !this.mood.on) return this.controls.say("Turn on Close-up detail and Evening atmosphere first.");
    const next = this.original ? "B" : "A";
    this.close.setup.enhanced = next === "B";
    this.mood.setup.shafts = next === "B" ? enhancedShafts : originalShafts;
    this.controls.say(names[next]);
    this.controls.add();
  }
  private start() {
    if (this.running) return this.run!.stop();
    if (this.busy()) return;
    const { controls, close, mood, room, page } = this;
    const compare: RunRoom<Look> = {
      lend: on => room.lend(on), ready: () => room.ready(), inPlace: () => room.inPlace(),
      away: look => {
        room.away("full");
        if (look === "full") return;
        close.held = { ...close.setup, enhanced: look === "B" };
        mood.held = { ...mood.setup, shafts: look === "B" ? enhancedShafts : originalShafts };
        controls.say(names[look]);
      },
    };
    // Counterbalance warm-up and drift. No changes to render resolution or scene placement.
    const run = this.run = new MeasuredRun<Look>(compare, page, ["A","B","B","A"], () => controls.add(),
      { ...pace, settleMs: 2000 }, () => ["full"]);
    this.result = "";
    const leave = () => run.stop("Comparison stopped.");
    const timer = setInterval(() => run.watch(), 500);
    addEventListener("pagehide", leave);
    void run.done.then(({turns,why}) => {
      clearInterval(timer);
      removeEventListener("pagehide", leave);
      if (run !== this.run) return;
      if (!why) this.result = reading(turns,"A") + "   /   " + reading(turns,"B");
      controls.say(why || this.result);
      controls.add();
    });
    try { void run.start(); } catch (error) { leave(); throw error; }
    controls.add();
  }
  rows(): UiAction[] {
    const section = "travel", hidden = () => this.running || this.busy();
    return [
      { id:"fg-x10-look", section, hidden, careful:false, icon:"vr",
        label: () => this.original ? "Switch to B · Deeper walls and brighter rays" : "Switch to A · Original walls and rays",
        act: () => this.flip() },
      { id:"fg-x10-compare", section, hidden: () => !this.running && this.busy(),
        label: () => this.running ? "Stop comparing · " + (this.run!.at+1) + " of 4" : "Compare A and B here · 30 seconds",
        act: () => this.start() },
      { id:"fg-x10-compare-how", section, kind:"line", hidden, act() {},
        label:"Look at the broken wall or toward the window. Stay still for A, B, B, A. Results stay here." },
      { id:"fg-x10-compare-result", section, kind:"line", hidden: () => hidden() || !this.result, act() {}, label: () => this.result },
    ];
  }
}
