// Only the X10 test page. No change to a saved world, device preference or report.
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { CloseSetup, CloseStop } from "./close-room-stop.js";
import type { AtmosphereStop } from "./room-atmosphere-stop.js";
import { MeasuredRun, pace, type CostPage, type RunRoom } from "./room-costs.js";
import type { CostRoom } from "./room-costs-switches.js";
import type { CostTurn } from "./room-costs-plan.js";

export const originalShafts = 25, enhancedShafts = 55;
type Look = "A" | "B";
type Choice = { enhanced: NonNullable<CloseSetup["enhanced"]>; shafts: number };
const depths = [false, true, 2, 3] as const, rays = [originalShafts, enhancedShafts, 80, 100] as const;
const modes = ["Both effects", "Wall depth only", "Light shafts only"] as const;
const depth = ({enhanced}: Choice) => (enhanced === true ? 1.4 : enhanced || 1) + "×";
const title = (choice: Choice) => depth(choice) + " walls · " + choice.shafts + "% shafts";
const next = <T>(options: readonly T[], current: T) => options[(options.indexOf(current) + 1) % options.length]!;
const original: Choice = { enhanced:false, shafts:originalShafts };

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
  private mode: typeof modes[number] = modes[0];
  private chosen: Choice = { enhanced:true, shafts:enhancedShafts };
  get running() { return !!this.run?.running; }
  constructor(private controls: Pick<WorldKit["controls"], "say" | "add">,
    private close: Pick<CloseStop, "setup" | "held" | "on">,
    private mood: Pick<AtmosphereStop, "setup" | "held" | "on">,
    private room: Pick<CostRoom, "lend" | "ready" | "inPlace" | "away">,
    private page: CostPage, private busy: () => boolean) {}

  private get current(): Choice { return { enhanced:this.close.setup.enhanced ?? false, shafts:this.mood.setup.shafts }; }
  private get original() { return !this.close.setup.enhanced && this.mood.setup.shafts === originalShafts; }
  private get candidate() { return this.original ? this.chosen : this.current; }
  private set(choice: Choice,comparison=true) {
    if (this.running || this.busy()) return;
    if (!this.close.on || !this.mood.on) return this.controls.say("Turn on Close-up detail and Evening atmosphere first.");
    if (!this.original) this.chosen = this.current;
    this.close.setup.enhanced = choice.enhanced;
    this.mood.setup.shafts = choice.shafts;
    this.controls.say((comparison ? (this.original ? "A · " : "B · ") : "") + title(choice));
    this.controls.add();
  }
  // Snapshot before lending the room. Lending restores opening settings, which
  // would otherwise replace the two choices the visitor meant to measure.
  private pair() {
    const A = {...original}, B = {...this.candidate};
    if (this.mode === "Wall depth only") A.shafts = B.shafts = this.current.shafts;
    if (this.mode === "Light shafts only") A.enhanced = B.enhanced = this.current.enhanced;
    return { A, B };
  }
  private start() {
    if (this.running) return this.run!.stop();
    if (this.busy()) return;
    const { controls, close, mood, room, page } = this, pair = this.pair();
    if (pair.A.enhanced === pair.B.enhanced && pair.A.shafts === pair.B.shafts)
      return controls.say("Both looks are the same. Choose a different depth or light strength first.");
    const compare: RunRoom<Look> = {
      lend: on => room.lend(on), ready: () => room.ready(), inPlace: () => room.inPlace(),
      away: look => {
        room.away("full");
        if (look === "full") return;
        close.held = { ...close.setup, enhanced: pair[look].enhanced };
        mood.held = { ...mood.setup, shafts: pair[look].shafts };
        controls.say(look + " · " + title(pair[look]));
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
      if (!why) this.result = (["A", "B"] as const).map(k => reading(turns,k) + " (" + title(pair[k]) + ")").join("   /   ");
      controls.say(why || this.result);
      controls.add();
    });
    try { void run.start(); } catch (error) { leave(); throw error; }
    controls.add();
  }
  graphics(section:string):UiAction[]{
    const hidden=()=>this.busy();
    return [
      {id:"fg-x10-depth",section,hidden,careful:false,
       label:()=>"Parallax depth · "+depth(this.current),
       act:()=>this.set({...this.current,enhanced:next(depths,this.current.enhanced)},false)},
      {id:"fg-x10-shafts",section,hidden,careful:false,
       label:()=>"Light shafts · "+this.current.shafts+"%",
       act:()=>this.set({...this.current,shafts:next([...rays,0],this.current.shafts)},false)},
    ];
  }
  rows(): UiAction[] {
    const section = "travel", hidden = () => this.running || this.busy();
    return [
      { id:"fg-x10-look", section, hidden, careful:false, icon:"vr",
        label: () => this.original ? "Switch to B · " + title(this.chosen) : "Switch to A · Original walls and rays",
        act: () => this.set(this.original ? this.chosen : original) },
      { id:"fg-x10-depth", section, hidden, careful:false,
        label: () => "Wall depth · " + depth(this.current) + " → " + depth({...this.current, enhanced:next(depths,this.current.enhanced)}),
        act: () => this.set({...this.current, enhanced:next(depths,this.current.enhanced)}) },
      { id:"fg-x10-shafts", section, hidden, careful:false,
        label: () => "Light shafts · " + this.current.shafts + "% → " + next(rays,this.current.shafts) + "%",
        act: () => this.set({...this.current, shafts:next(rays,this.current.shafts)}) },
      { id:"fg-x10-effects", section, hidden, careful:false,
        label: () => "Compare · " + this.mode,
        act: () => { if (!hidden()) { this.mode = next(modes,this.mode); this.controls.add(); } } },
      { id:"fg-x10-compare", section, hidden: () => !this.running && this.busy(),
        label: () => this.running ? "Stop comparing · " + (this.run!.at+1) + " of 4" : "Compare A and B here · 30 seconds",
        act: () => this.start() },
      { id:"fg-x10-compare-how", section, kind:"line", hidden, act() {},
        label: () => {
          const {A,B} = this.pair();
          return "A · " + title(A) + "    B · " + title(B) + ". Stay still for A, B, B, A.";
        } },
      { id:"fg-x10-compare-result", section, kind:"line", hidden: () => hidden() || !this.result, act() {}, label: () => this.result },
    ];
  }
}
