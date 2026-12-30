// "Compare softer edges": the guard quarters as they open, at one place, with BitBrowser's softer edges off, medium, strong and
// back. Only where the browser lets a page set that for a test (its docs/gpu-time.md). However a run ends, the browser is asked
// for the visitor's own choice again. The result stands on this device, and goes to BitPulse only from a build that sends it.
import { runningBuild } from "nswp-sdk/three";
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import { turnDrawn } from "./drawn-by.js";
import type { Forge } from "./forge.js";
import { soon } from "./headset-load.js";
import { goesByItself, heldBack, keep, ranAs, send, status, type Result } from "./outbox.js";
import { MeasuredRun, lasts, type CostEnd, type CostPage, type Pace, type RunRoom } from "./room-costs.js";
import type { CostRoom } from "./room-costs-switches.js";
import { goesWhere, sharing, told } from "./share-tests.js";
import { sendsSofter, softerEdges, softerMap, type SofterHead } from "./softer-edges-body.js";
import { compare, compareLines, doneSays, levels, names, steps, type Step, type StepTurn } from "./softer-edges-plan.js";
import { askGraphics, drawnNow, rateBefore, timesGraphics } from "./speed-report.js";
import { clock } from "./standing.js";
import { sessionOf } from "./test-readout.js";

const KEY = "forge:softer-edges";
/** Two seconds for the browser's own test picture and the headset to settle. Six turns are about two minutes. */
export const softerPace: Readonly<Pace> = { settleMs: 2000, countMs: 17_000, warmMs: 1000 };
type Browser = { can?(what: string): unknown; testSofterEdges?(level: 0 | 1 | 2 | 3 | null): unknown };
const browser = () => (globalThis as { nswp?: Browser }).nswp;
/** Whether this browser lets the page set softer edges for a test, and times graphics. */
export function comparesEdges() {
  try { return browser()?.can?.("testSofterEdges") === true && typeof browser()!.testSofterEdges === "function" && timesGraphics(); } catch { return false; }
}
/** `null` is the visitor's own again. True if it took. */
function soften(level: 0 | 2 | 3 | null) { try { return browser()?.testSofterEdges?.(level) === true; } catch { return false; } }

/** The room as it opens, all of it, while the browser's strength changes. */
export class EdgesRoom implements RunRoom<Step> {
  /** A reading that was still open when the strength changed: a turn that somebody left. */
  private before?: object;
  constructor(private readonly room: Pick<CostRoom, "away" | "ready" | "inPlace" | "lend">, private readonly refused: () => void, /** The browser's reading that is open now. It answers one at a time. */ private readonly open: () => object | undefined) {}
  away(what: Step | "full") {
    this.before = this.open();
    // Before anything that could fail.
    if (what === "full") soften(null);
    this.room.away("full");
    if (what !== "full" && !soften(levels[what])) this.refused();
  }
  ready() { return (!this.before || this.open() !== this.before) && this.room.ready(); }
  inPlace() { return this.room.inPlace(); }
  lend(on: boolean) { this.room.lend(on); }
}
/** Every strength once before anything is counted: the browser stands still for a moment at each new one. */
const states = (all: readonly Step[]) => [...new Set(all)];

type Last = { at: number; build: string | null; picture: string; why: string; turns: StepTurn[] };
function readLast(): Last | undefined {
  try {
    const l = JSON.parse(localStorage.getItem(KEY) ?? "null") as Last | null;
    return l && Number.isFinite(l.at) && Array.isArray(l.turns) && l.turns.every((t) => Object.hasOwn(levels, t?.name) && t.frames > 0 && t.seconds > 0) ? l : undefined;
  } catch { return undefined; }
}
const HOW = "Stand still and keep looking at the desk. The edges of your view get softer and sharper again. Your own setting comes back at the end.";
const EITHER = "The result stands here either way.";
const REFUSED = "BitBrowser didn't take the setting for the test. Leave VR, come back in and start again.";

export class SofterEdges {
  run?: MeasuredRun<Step>;
  last?: Last;
  private open?: object;
  /** This run's report, once it has ended in a build that sends it. */
  private sent?: Result;
  constructor(private readonly kit: WorldKit, private readonly forge: Forge, private readonly room: CostRoom, private readonly page: CostPage, private readonly busy: () => boolean, private readonly p: () => Pace = () => softerPace, /** When the tab's other list was measured. The newer one stands first. */ private readonly other: () => number = () => 0, private readonly allowsReports = sendsSofter) { this.last = readLast(); }
  private get sends() { return this.allowsReports && softerMap(this.room.map); }
  get running() { return !!this.run?.running; }
  get takes() { const n = Math.max(1, Math.round(lasts(steps.length, 3, this.p()) / 60_000)); return "about " + n + (n === 1 ? " minute" : " minutes"); }
  /** The page as the costs see it, but each turn asks the browser how it drew this one. */
  private asked(): CostPage {
    const { page } = this, seconds = Math.min(30, Math.max(1, Math.floor(this.p().countMs / 1000) - 1));
    return { ...page, /** Only the browser's own figures: another clock's don't compare with them. */ graphics: () => { page.graphics(); return null; }, load: () => {
      const reading = (this.open = {}), said = askGraphics(seconds).finally(() => { if (this.open === reading) this.open = undefined; }), all = soon(said, seconds * 1000 + 3000);
      return { end: async () => {
        const a = await all, n = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x > 0 ? x : null), ms = n(a?.gpuMs), MHz = n(a?.gpuMHz);
        return { load: ms === null ? null : { gpuMs: [ms, ms], gpuMHz: MHz === null ? null : [MHz, MHz], seconds: n(a?.seconds) }, overlap: null, drawn: turnDrawn(a) };
      } };
    } };
  }
  start(): Promise<CostEnd<Step>> | undefined {
    const c = this.kit.controls, { forge } = this;
    if (this.running) return this.run!.done;
    if (!comparesEdges()) return;
    if (!forge.inXR) { c.say("Go into VR first. Softer edges are only drawn there."); return; }
    if (!forge.ready || forge.transitioning || forge.sceneFrame || forge.benchmarkFrame || !forge.group.visible || this.busy()) { c.say("Wait until the room is open, and stop any other test first."); return; }
    // What the room is, before anything is switched for the test.
    const head = this.sends ? this.head() : undefined, sends = !!head && goesByItself();
    if (sends) told.now();
    let refused = false;
    this.sent = undefined;
    const run: MeasuredRun<Step> = (this.run = new MeasuredRun<Step>(new EdgesRoom(this.room, () => { refused = true; run.stop(REFUSED); }, () => this.open), this.asked(), [...steps], () => c.add(), this.p(), states));
    const picture = this.page.picture(), left = () => run.stop("The page was left."), timer = setInterval(() => run.watch(), 500);
    addEventListener("pagehide", left);
    const done = run.done.then((end) => { clearInterval(timer); removeEventListener("pagehide", left); this.end(end, picture); if (head) this.report(head, end, refused); return end; });
    c.say("Comparing softer edges, " + this.takes + ". " + HOW + (sends ? " The result goes to BitPulse." : ""));
    try { void run.start(); } catch (e) { run.stop("It couldn't begin."); throw e; }
    c.add();
    return done;
  }
  stop() { this.run?.stop(); }
  private head(): SofterHead | undefined {
    const { room } = this, xr = this.kit.editorXR?.(), session = sessionOf(true);
    return session === "xr" || session === "xr-emulated" ? { map: room.map, whole: room.whole(), changed: room.changed?.() ?? [], lamps: room.lamps(), picture: drawnNow(xr), ran: ranAs(session), session, ...rateBefore(xr, session) } : undefined;
  }
  /** A run that was stopped is told too, with the steps it closed. */
  private report(head: SofterHead, { turns, why }: CostEnd<Step>, refused: boolean) {
    const body = softerEdges(head, turns, refused ? "refused" : why ? "stopped" : "finished");
    if (!body) return;
    const result: Result = (this.sent = { own: true, body, load: null, state: sharing.on ? "unconfirmed" : "off" });
    keep(result);
    if (result.state === "unconfirmed") void send(result, () => this.kit.controls.add());
    this.kit.controls.add();
  }
  /** Before the start: where the result goes, or that it doesn't, and why. */
  private goes() {
    if (!this.sends) return "The result stays on this page.";
    if (!sharing.on) return "Sharing test results is off, so nothing is sent. " + EITHER;
    if (heldBack()) return heldBack() + " " + EITHER;
    return goesWhere + " This test includes the edge setting requested at each step, the driver's reply and any missing room detail. Your saved setting stays private.";
  }
  private end({ turns, why }: CostEnd<Step>, picture: string) {
    const c = this.kit.controls;
    // Without one strength to hold against Off it says nothing, and what stood here before stays.
    if (turns.length > 1) {
      this.last = { at: Date.now(), build: runningBuild() ?? null, picture, why, turns: [...turns] };
      try { localStorage.setItem(KEY, JSON.stringify(this.last)); } catch { /* Then it stands on this page only. */ }
    }
    c.add();
    c.say(why || doneSays(compare(turns)));
    if (!why) c.signal("show:" + SHOWS);
  }
  private get lines() {
    const l = this.last;
    if (!l) return [];
    const { list, drawn, ends } = compareLines(compare(l.turns)), [width, height] = l.picture.split(",");
    return ["Softer edges, compared at " + clock(l.at) + (Number(width) && Number(height) ? ` · ${width} × ${height} an eye` : "") + " · graphics work, there and back" + (l.why ? " · not finished: " + l.why.replace(/\.$/, "").toLowerCase() : ""), ...list, ...drawn, ...ends];
  }
  rows(): UiAction[] {
    const none = () => !comparesEdges(), going = () => this.running;
    const row = (id: string, section: string): UiAction[] => [
      { id: "fg-softer-how" + id, section, kind: "line", label: () => HOW + (this.sends ? "" : " " + this.goes()), hidden: () => none() || going() || this.busy(), act() {} },
      ...(this.sends ? [{ id: "fg-softer-goes" + id, section, kind: "line", label: () => this.goes(), hidden: () => none() || going() || this.busy(), act() {} } satisfies UiAction] : []),
      { id: "fg-softer" + id, section, label: () => (going() ? `Stop comparing · ${names[this.run!.order[this.run!.at] ?? "off"]} · ${Math.min(steps.length, this.run!.at + 1)} of ${steps.length}` : "Compare softer edges · " + this.takes),
        hidden: () => none() || (this.busy() && !going()), act: () => { if (going()) this.stop(); else void this.start(); } },
    ];
    return [...row("", "travel"), ...row("-here", SHOWS), ...this.result("line", () => !this.newer)];
  }
  private get newer() { return !!this.last && this.last.at > this.other(); }
  /** The result once more, for the head of the tab: whoever just stood still for it shouldn't have to look for it. */
  first() { return this.result("first", () => this.newer); }
  private result(id: string, here: () => boolean) {
    const all = () => [...this.lines, ...(this.sent ? [status(this.sent)] : [])];
    return Array.from({ length: 10 }, (_, i): UiAction => ({ id: `fg-softer-${id}-${i}`, section: SHOWS, kind: "line", label: () => all()[i] ?? "", hidden: () => this.running || !here() || !all()[i], act() {} }));
  }
}
/** The tab of "What this room costs": both speak of the same room. */
const SHOWS = "room-costs";
