import {activeQuality} from "./quality-trials.js";
import {qualityTable} from "./quality-table.js";
import {reportEffects} from "./effect-report.js";
import {meterFor} from "./frame-meter.js";
import {qualityControls,qualityLine} from "./quality-controls.js";
declare const __x10Try: boolean;
// "What this room costs" in Travel: one press, and each part of the room goes away in turn and comes back. The list stands in a
// tab of its own afterwards, and in a headset the figures go to BitPulse in pieces while it runs. Any tour stop can offer it
// with a room of its own (CostRoom); the guard quarters do (quest-stops.ts).
import { openForgePage } from "./opening.js";
import { profileLine, profiles, questPace, type QuestPace } from "./quest-budget.js";
import {EffectsTest} from "./x10-effects-test.js";
import {x10Tests,graphics} from "./x10-menu.js";
import { pageAddress,x10Menu } from "./address.js";
import { runningBuild } from "nswp-sdk/three";
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import { vrOf } from "./added-load.js";
import type { CloseStop } from "./close-room-stop.js";
import type { Forge } from "./forge.js";
import { HeadsetLoad, tellsLoad } from "./headset-load.js";
import { goesByItself, has, heldBack, keep, kept, ranAs, send, sendAlone, type Result } from "./outbox.js";
import type { AtmosphereStop } from "./room-atmosphere-stop.js";
import { CostRun, lasts, pace, type CostEnd, type CostPage, type Pace } from "./room-costs.js";
import { visit } from "./x10-visit.js";
import { X10Bench } from "./x10-bench.js";
import { X10Looks } from "./x10-looks.js";
import { X10Tour, tourSection } from "./x10-speed-tour.js";
import { shortOrder, type CostSpot, type X10Map } from "./x10-spots.js";
import { freshHex, roomCosts, tellsTour, tellsChanges, type RunHead } from "./room-costs-body.js";
import { closedAt, costLines, doneSays, leftAfter, parts as names, thereAndBack, turnsOf, whatItCosts, type CostTurn, type Part } from "./room-costs-plan.js";
import { wallsRead } from "./pixel-work.js";
import { GuardCosts, type CostRoom } from "./room-costs-switches.js";
import { roomGraphics } from "./x10-graphics.js";
import { effectGraphics } from "./graphics-effects.js";
import { guardOpening, type Switch } from "./room-opening.js";
import { SofterEdges, softerPace } from "./softer-edges.js";
import { goesWhere, shareSwitch, sharing, told } from "./share-tests.js";
import { drawnNow, pictureAndEdges, rateBefore } from "./speed-report.js";
import { clock } from "./standing.js";
import { sessionOf } from "./test-readout.js";

const KEY = "forge:room-costs", DAY = 86_400_000;
/** The last run on this device. `left`: what it had still to measure, so that a stopped one can go on. `turns`: a list for each run that went into it. */
type Last = { at: number; map: string; build: string | null; choices: string; /** Which kind of session, how large a picture and how fast: figures of another don't mix with these. */ session: string; picture: string; hz: number | null; left: Part[]; turns: CostTurn[][]; why: string };
const known = (p: unknown): p is Part => typeof p === "string" && Object.hasOwn(names, p);
function readLast(map: string): Last | undefined {
  try {
    const l = JSON.parse(localStorage.getItem(KEY) ?? "null") as Last | null;
    if (!l || l.map !== map || !Number.isFinite(l.at) || !Array.isArray(l.left) || !l.left.every(known) || !Array.isArray(l.turns)) return;
    return l.turns.every((run) => Array.isArray(run) && run.every((t) => (t?.name === "full" || known(t?.name)) && t.frames > 0 && t.seconds > 0)) ? l : undefined;
  } catch { return undefined; }
}
const minutes = (ms: number) => { const n = Math.max(1, Math.round(ms / 60_000)); return "about " + n + (n === 1 ? " minute" : " minutes"); };

/** The page as a run needs it. */
export function costPage(kit: WorldKit, forge: Forge): CostPage {
  const meter=x10Menu?meterFor(kit):undefined;
  let interruptions = 0, session: XRSession | null | undefined;
  const away = () => { interruptions++; };
  /** A session that ended or began is an interruption too. Its events are heard only while a run listens. */
  const heard = (on: boolean) => {
    const now = on ? kit.editorXR?.()?.getSession() ?? null : null;
    if (now === (session ?? null)) return;
    if (session !== undefined && on) interruptions++;
    for (const what of ["visibilitychange", "end"] as const) { session?.removeEventListener(what, away); now?.addEventListener(what, away); }
    session = now;
  };
  return {
    inXR: () => forge.inXR,
    picture: () => { const { width, height, route } = drawnNow(kit.editorXR?.()); return [width, height, route].join(); },
    interruptions: () => { if (session !== undefined) heard(true); return interruptions; },
    seen: () => { if (!forge.group.visible || forge.transitioning) return false; const s = kit.editorXR?.()?.getSession(); return s ? s.visibilityState === "visible" : !document.hidden; },
    programs: () => kit.drawnWith?.renderer.info.programs?.length ?? null,
    capture:meter?.capture,
    listen(frame) {
      meter?.listen(!!frame);
      forge.sceneFrame = frame;
      if (frame) { session = undefined; heard(true); session ??= null; document.addEventListener("visibilitychange", away); return; }
      heard(false); session = undefined;
      document.removeEventListener("visibilitychange", away);
      forge.testClock.gpu.stop();
    },
    hold: (on) => { if (on) forge.frameBudget.hold(); else forge.frameBudget.release(); },
    graphics: () => forge.testClock.gpu.take(),
    load(words) {
      if (!forge.inXR || !tellsLoad()) return undefined;
      const load = new HeadsetLoad();
      load.start();
      const said = words ? pictureAndEdges() : null;
      return { end: async () => ({ load: await load.end(), overlap: vrOf(load.vr)?.overlapFrames ?? null, ...(await said) }) };
    },
  };
}

export class RoomCosts {
  run?: CostRun;
  tour?: X10Tour;
  attachTour(room: GuardCosts) {
    const { kit, forge, page } = this, c = kit.controls;
    let trip: ReturnType<typeof visit> | undefined;
    this.tour = new X10Tour({
      page, say: message => c.say(message),
      busy: () => this.running || this.busy() || !forge.ready || forge.transitioning || !forge.group.visible ||
        !!forge.sceneFrame || !!forge.benchmarkFrame || !!forge.standingTest || !!kit.crossingActive?.() || !kit.drawnWith?.camera.parent,
      begin: () => {
        trip = visit(kit, forge);
        page.hold(true);
        room.lend(true);
        if (typeof __x10Try !== "undefined" && __x10Try && this.tour?.bare) return c.say("The room turns gray for a few seconds at a time. That is the test. " + this.tourSharing());
        c.say("Measuring all of X10. " + this.tourSharing());
      },
      move: (s, clock) => trip!.move(s, clock),
      measure: s => { room.spot = s; return this.measure(false, s); },
      stop: () => {
        const closed = this.run?.running ? this.run.closed : undefined;
        this.stop();
        return closed;
      },
      restore: () => {
        trip?.restore(); trip = undefined;
        room.away("full"); room.spot = undefined;
        room.lend(false); page.hold(false);
        this.sequence = undefined;
      },
      refresh: () => c.add(),
      finish: why => {
        c.add();
        if (why) c.say(why);
        else { c.say(this.tour!.slowest); c.signal("show:" + tourSection); }
      },
      sharing: () => this.tourSharing(),
    });
    return this.tour;
  }
  private tourSharing() {
    return tellsTour && this.forge.inXR && goesByItself() ? "Results go to BitPulse while the tour runs." : "Tour results stay here.";
  }
  /** The last run's lines, or none. */
  list: string[] = [];
  private ends: string[] = [];
  private last?: Last;
  /** The run on its way. It takes the last one's place, here and in this browser, once it has measured something. */
  private fresh?: Last;
  private head?: RunHead;
  private sentTurns = 0;
  /** This run's pieces, the oldest first. */
  private results: Result[] = [];
  /** Those of them that this browser couldn't store. */
  private unstored: Result[] = [];
  constructor(private readonly kit: WorldKit, private readonly forge: Forge, private readonly room: CostRoom, private readonly busy: () => boolean = () => false, private readonly page = costPage(kit, forge), private readonly p: () => Pace = () => pace) {
    this.last = readLast(room.map);
    this.read();
  }
  get running() { return !!this.run?.running; }
  get measured() { return this.last?.at ?? 0; }
  private get rate() { return rateBefore(this.kit.editorXR?.(), sessionOf(this.forge.inXR)); }
  private get hz() { return this.rate.hz; }
  /** What a stopped run left, if the same room of the same build is still there to go on with, seen the same way. */
  get left(): readonly Part[] {
    const l = this.last;
    return l && !this.running && l.left.length && l.build === (runningBuild() ?? null) && l.choices === this.room.choices() && Date.now() - l.at < DAY &&
      l.session === sessionOf(this.forge.inXR) && l.picture === this.page.picture() && l.hz === this.hz ? l.left : [];
  }
  private sequence?: { of: string; at: number; parts: Part[] };
  /** What a whole run would measure. A menu asks often, and what stands in a room comes in bit by bit. */
  private get all() {
    const of = this.room.choices();
    if (this.sequence?.of !== of || performance.now() - this.sequence.at > 3000) this.sequence = { of, at: performance.now(), parts: thereAndBack(this.room.parts()) };
    return this.sequence.parts;
  }
  /** "about 5 minutes" */
  takes(sequence: readonly Part[] = this.all) { return minutes(lasts(turnsOf(sequence).length, new Set(sequence).size + 2, this.p())); }
  /** Begins, and answers how it ended. `goOn`: only what a stopped run left, with the full rooms around it. */
  start(goOn = false): Promise<CostEnd> | undefined {
    if (!this.tour?.running) return this.measure(goOn);
    return;
  }
  private measure(goOn: boolean, spot?: CostSpot): Promise<CostEnd> | undefined {
    const c = this.kit.controls, { forge } = this;
    if (this.running) return this.run!.done;
    if (!forge.ready || forge.transitioning || forge.sceneFrame || forge.benchmarkFrame || !forge.group.visible || this.busy()) { c.say("Wait until the room is open, and stop any other test first."); return; }
    this.sequence = undefined;
    const sequence = spot ? thereAndBack(this.room.parts()) : goOn ? [...this.left] : this.all, earlier = goOn ? this.last?.turns ?? [] : [];
    if (!sequence.length && !spot) return;
    const xr = this.kit.editorXR?.(), session = sessionOf(forge.inXR), run = (this.run = new CostRun(this.room, this.page, sequence, () => this.turn(run, spot), this.p(), !!spot, spot && shortOrder(spot), spot && this.tour?.clock));
    const prior = { results: this.results, unstored: this.unstored };
    this.results = []; this.unstored = []; this.sentTurns = 0; this.head = undefined;
    if (!spot) { this.list = []; this.ends = []; }
    const fresh: Last = (this.fresh = { at: Date.now(), map: this.room.map, build: runningBuild() ?? null, choices: this.room.choices(), session, picture: this.page.picture(), hz: this.hz, left: sequence, turns: [...earlier, []], why: "" });
    if ((!spot || tellsTour) && forge.inXR && (session === "xr" || session === "xr-emulated")) {
      this.head = { run: freshHex(), planned: run.order.length, map: spot ? ("x10-" + spot.id) as X10Map : this.room.map, whole: this.room.whole(), changed: this.room.changed?.(), lamps: this.room.lamps(), picture: drawnNow(xr), overlap: null, ran: ranAs(session), session, ...this.rate };
    }
    const timer = setInterval(() => run.watch(), 500), done = run.start();
    if (spot) {
      return done.then(end => {
        clearInterval(timer);
        if (this.run === run) {
          if(x10Menu && tellsTour && !end.why){
            const table=qualityTable(spot.id,run.turns);
            if(table)reportEffects(this.kit,this.page.inXR(),table);
          }
          void sendAlone([...this.results].reverse(), () => c.add(), this.unstored);
          this.results = prior.results; this.unstored = prior.unstored;
        }
        return end;
      });
    }
    void done.then((end) => { clearInterval(timer); return this.end(run, end); });
    c.add();
    c.say("Measuring this room as it opens, " + this.takes(sequence) + ". " + HOW + (this.head && goesByItself() ? " Its result goes to BitPulse." : ""));
    return done;
  }
  stop() { this.run?.stop(); }
  /** Another turn is closed. With a full room at its end, what came since the last piece goes. */
  private turn(run: CostRun, spot?: CostSpot) {
    this.kit.controls.add();
    const closed = closedAt(run.order, run.at);
    if (closed !== run.at) return;
    if (!spot) {
      const last = (this.last = this.fresh!);
      last.turns[last.turns.length - 1] = [...run.closed];
      last.left = leftAfter(run.order, closed);
      this.write();
    }
    const { head } = this;
    if (!head || (x10Menu && activeQuality!=="reference")) return;
    if (spot) {
      head.lamps = this.room.lamps();
      // The first piece fixes the plan, even if a later pass ends early.
      if (!this.sentTurns) head.planned = run.order.length;
    }
    if (!this.results.length) { head.overlap = run.overlap; head.picture = { ...head.picture, ...run.told }; head.drawing = run.drawing; }
    // Something left as the person has it stays said for the rest of the run.
    if (head.settings !== "partly") head.settings = this.room.settings?.();
    const body = roomCosts(head, this.sentTurns, run.turns.slice(this.sentTurns, closed));
    if (!body) { this.head = undefined; return; }
    this.sentTurns = closed;
    const result: Result = { own: true, body, load: null, state: sharing.on ? "unconfirmed" : "off" };
    this.results.push(result);
    if (!keep(result)) this.unstored.push(result);
    if (result.state === "unconfirmed") void send(result, () => this.kit.controls.add());
  }
  private async end(run: CostRun, { why }: CostEnd) {
    if (run !== this.run) return;
    const { last } = this, measured = last === this.fresh;
    // Nothing between two full rooms was measured: what stood here before stays as it is.
    if (last && measured) { last.at = Date.now(); last.why = why; this.write(); }
    this.read();
    const c = this.kit.controls;
    c.add();
    if (why) c.say(why + (!measured && this.list.length ? " The last list still stands here." : measured && this.left.length ? " You can go on where it stopped." : ""));
    else { c.say(doneSays(this.list, this.ends, names.nothing)); c.signal("show:" + SECTION); }
    // A piece that didn't arrive on the way gets one more try.
    await sendAlone([...this.results].reverse(), () => c.add(), this.unstored);
  }
  private write() { try { localStorage.setItem(KEY, JSON.stringify(this.last)); } catch { /* Then it stands on this page only. */ } }
  private read() {
    const l = this.last, said = l && l.turns.some((t) => t.length) ? costLines(whatItCosts(l.turns, l.hz)) : undefined;
    this.list = said?.list ?? []; this.ends = said?.ends ?? [];
  }
  /** Before the start: where the figures go, or that they don't, and why. */
  goes() {
    const only = "The list stands here either way.";
    if (!sharing.on) return "Sharing test results is off, so nothing is sent. " + only;
    if (heldBack()) return heldBack() + " " + only;
    if (!this.forge.inXR) return "On a screen the results only stand here. In a headset they go to BitPulse while it runs.";
    return goesWhere + (x10Menu?" Includes engine settings, frame times, geometry and upload counts.":"") + (tellsChanges ? " It also says which part of the room your headset couldn't make." : "");
  }
  /** In a headset the figures go, and nobody here has seen that yet: it stands beside every start but the bar's. */
  private get untold() { return this.forge.inXR && goesByItself() && !told.before; }
  /** A press on a start. `bar`: it may have been the bar's, where nothing stands beside it. */
  private press(bar: boolean, goOn = false) {
    const { untold } = this;
    if (untold) told.now();
    if (this.tour?.running) return;
    if (!untold || !bar) return void this.start(goOn);
    this.kit.controls.signal("show:" + SECTION);
    this.kit.controls.say("Read first what is sent and where. Then press Start.");
  }
  /** What became of the pieces. */
  private sent() {
    const all = this.results, there = all.filter(has).length;
    if (!all.length) return "";
    if (there === all.length) return "BitPulse has all of it so far · " + (all[0]!.body as { run: string }).run.slice(0, 10);
    return `BitPulse has ${there} of ${all.length} pieces.` + (kept().some((r) => r.body.v === 16) ? " The rest is kept here." : "");
  }
  private when() {
    const l = this.last!, runs = l.turns.length;
    return "Measured at " + clock(l.at) + (l.left.length ? " · not finished: " + l.why.replace(/\.$/, "").toLowerCase() : "") + (l.left.length && l.session?.startsWith("xr") && !this.forge.inXR ? " · go on in VR" : "") + (runs > 1 ? " · in " + runs + " goes" : "");
  }
  progress() { return `${this.run!.at + 1} of ${this.run!.order.length}`; }
  /** `arrived`: they came by the address that is for this, so the button is at hand at once. */
  rows(arrived = false): UiAction[] {
    const going = () => this.running && !this.tour?.running, busy = () => !!this.tour?.running || going() || this.busy(), press = (bar: boolean) => () => { if (going()) this.stop(); else this.press(bar); }, begin = press(false);
    const line = (id: string, label: () => string, hidden: () => boolean): UiAction => ({ id: "fg-costs-" + id, section: SECTION, kind: "line", label, hidden, act() {} });
    const none = () => going() || !this.list.length, start = () => (going() ? "Stop measuring · " + this.progress() : "What this room costs · " + this.takes());
    const goOn = (id: string, section: string): UiAction => ({ id: "fg-costs-" + id, section, label: () => "Go on where it stopped · " + this.takes(this.left), hidden: () => busy() || !this.left.length, act: () => this.press(false, true) });
    return [
      { id: "fg-costs-how", section: "travel", kind: "line", label: HOW, hidden: busy, act() {} },
      { id: "fg-costs-goes", section: "travel", kind: "line", label: () => this.goes(), hidden: busy, act() {} },
      { id: "fg-costs", section: "travel", label: start, hidden: () => busy() && !going(), act: begin },
      goOn("go-on", "travel"),
      { id: "fg-costs-see", section: "travel", label: "See what this room costs", careful: false, hidden: none, act: () => this.kit.controls.signal("show:" + SECTION) },
      ...(arrived ? [{ id: "fg-costs-now", section: SECTION, hotbar: true, lead: true, icon: "vr", short: () => (going() ? "Stop" : "Start"), label: start, hidden: () => busy() && !going(), act: press(true) } satisfies UiAction] : []),
      ...(arrived ? [] : [{ id: "fg-costs-again", section: SECTION, label: () => (going() || !this.list.length ? start() : "Measure again · " + this.takes()), hidden: () => busy() && !going(), act: begin } satisfies UiAction]),
      line("how-here", () => HOW, busy),
      line("goes-here", () => this.goes(), busy),
      shareSwitch(this.kit, "fg-costs-share", SECTION, busy),
      goOn("go-on-here", SECTION),
      line("when", () => (this.last ? this.when() : ""), none),
      ...Array.from({ length: Object.keys(names).length }, (_, i) => line("line-" + i, () => this.list[i] ?? "", () => none() || !this.list[i])),
      ...Array.from({ length: 3 }, (_, i) => line("end-" + i, () => this.ends[i] ?? "", () => none() || !this.ends[i])),
      // Of this device, and it stands here only: BitPulse isn't told.
      line("walls", wallsRead, none),
      line("sent", () => this.sent(), () => !this.sent()),
    ];
  }
}
export const SECTION = "room-costs";
const HOW = "Stand still and keep looking at the desk. Parts of the room go away and come back. Twice the whole room goes dark for a few seconds: that belongs to it.";

/** Ours alone: turns of a second for a trial, never in a real headset, whose figures count. */
const short: Pace = { settleMs: 300, countMs: 1100, warmMs: 350 };
export function guardCosts(kit: WorldKit, forge: Forge, mood: AtmosphereStop, close: CloseStop, search = pageAddress()!.search) {
  const effects:Switch[]=[];
  const room = new GuardCosts(forge, kit.scene, mood, close, guardOpening(kit, forge, () => mood, () => close, effects));
  let bench:X10Bench|undefined,comparison:EffectsTest|undefined;
  const page = costPage(kit, forge), quick = /^\?tour=guard&costs=short\b/.test(search);
  const hurry = () => quick && !(forge.inXR && sessionOf(true) === "xr"), timing = () => mood.timing || close.timing || !!bench?.running || !!comparison?.running;
  let looks: X10Looks | undefined;
  const costs: RoomCosts = new RoomCosts(kit, forge, room, () => timing() || !!looks?.running || softer.running, page, () => hurry() ? short : pace);
  // The tour owns the rig even between rooms, when no CostRun is listening.
  const softer: SofterEdges = new SofterEdges(kit, forge, room, page, () => timing() || !!looks?.running || costs.running || !!costs.tour?.running,
    () => hurry() ? { ...short, countMs: 3000 } : softerPace, () => costs.measured);
  if(!x10Menu)kit.controls.addSection?.({ id: SECTION, label: "What this room costs", icon: "vr" });
  const tour = costs.attachTour(room);
  if(!x10Menu)kit.controls.addSection?.({ id: tourSection, label: "X10 speed test", icon: "vr" });
  if(x10Menu){
    const busy=()=>timing()||costs.running||tour.running||!forge.ready||forge.transitioning||!forge.group.visible||
      !!forge.sceneFrame||!!forge.benchmarkFrame||!!forge.standingTest||!!kit.crossingActive?.();
    const settings=new X10Looks(kit.controls,close,mood,room,page,busy);
    const shared=effectGraphics(forge,graphics,busy,true);
    effects.push(...shared.switches);
    comparison=new EffectsTest(kit,forge,room,page,busy);
    kit.controls.add(...qualityControls(kit,graphics,busy,()=>forge.inXR),...settings.graphics(graphics),...roomGraphics(close,mood,graphics,busy),...shared.rows,...x10Tests(kit,tour,()=>{
      const d=drawnNow(kit.editorXR?.());
      return profileLine(questPace,d.width,d.height)+" · "+qualityLine();
    },()=>costs.goes(),busy),...comparison.rows());
    forge.group.userData.x10Tour=tour;
    forge.group.userData.costs=costs;
    return costs;
  }
  const rows = costs.rows(/&costs=/.test(search));
  rows.splice(rows.findIndex(r => r.section === SECTION), 0, ...softer.first());
  if (typeof __x10Try !== "undefined" && __x10Try) {
    bench = new X10Bench(kit,forge,room,page,()=>mood.timing || close.timing || !!looks?.running || costs.running || tour.running || softer.running ||
      !forge.ready || forge.transitioning || !forge.group.visible || !!forge.sceneFrame || !!forge.benchmarkFrame || !!forge.standingTest || !!kit.crossingActive?.(),()=>hurry()?short:pace);
    forge.group.userData.x10Bench=bench;
    const hidden=()=>timing()||!!looks?.running||costs.running||tour.running||softer.running||
      !!forge.standingTest||!!forge.sceneFrame||!!forge.benchmarkFrame||forge.transitioning||!!kit.crossingActive?.();
    // A fresh session is necessary for a different layer size. Always
    // disclose the reset, particularly when a visitor just timed a stop.
    let choice:QuestPace=questPace==="full"?"72":"full";
    const order:QuestPace[]=["72","fast","half","stress","native","full"];
    // Clarity probes can be selected explicitly, never recommended during play.
    const scales=[profiles.native.scale,profiles["72"].scale,profiles.fast.scale];
    const advice=()=>forge.frameBudget.eyeAdvice(profiles[questPace].scale,scales);
    const title=()=>profiles[choice].name+" · "+Math.round(100*profiles[choice].scale)+"%";
    rows.unshift(
      {id:"fg-x10-profile",section:"travel",kind:"line",hidden,label:()=>{
        const d=drawnNow(kit.editorXR?.());return profileLine(questPace,d.width,d.height);
      },act(){}},
      {id:"fg-x10-profile-tip",section:"travel",kind:"line",hidden:()=>hidden()||!forge.inXR||!advice(),label:advice,act(){}},
      {id:"fg-x10-choice",section:"travel",hidden,label:()=>"Next profile · "+title(),act:()=>{
        do{choice=order[(order.indexOf(choice)+1)%order.length];}while(choice===questPace);
        kit.controls.add();
      }},
      {id:"fg-x10-restart",section:"travel",hidden,label:()=>"Restart X10 with "+title()+" · clears local readings",
        act:()=>{if(!hidden())openForgePage(`/x10/?pace=${choice}`,forge.inXR);}},
    );
    looks = new X10Looks(kit.controls, close, mood, room, page, () => timing() || costs.running || tour.running || softer.running ||
      !forge.ready || forge.transitioning || !forge.group.visible || !!forge.sceneFrame || !!forge.benchmarkFrame || !!forge.standingTest || !!kit.crossingActive?.());
  }
  kit.controls.add(...(looks?.rows() ?? []), ...rows, ...tour.rows(), ...softer.rows(), ...(bench?.rows() ?? []));
  forge.group.userData.softer = softer;
  forge.group.userData.x10Tour = tour;
  // Where a trial and a list of tests that start by themselves find it: start(), stop(), and a promise for the end.
  forge.group.userData.costs = costs;
  return costs;
}
