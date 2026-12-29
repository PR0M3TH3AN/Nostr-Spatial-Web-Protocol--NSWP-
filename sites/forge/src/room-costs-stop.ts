// "What this room costs" in Travel: one press, and each part of the room goes away in turn and comes back. The list stands in a
// tab of its own afterwards, and in a headset the figures go to BitPulse in pieces while it runs. Any tour stop can offer it
// with a room of its own (CostRoom); the guard quarters do (quest-stops.ts).
import { runningBuild } from "nswp-sdk/three";
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import { vrOf } from "./added-load.js";
import type { CloseStop } from "./close-room-stop.js";
import type { Forge } from "./forge.js";
import { HeadsetLoad, tellsLoad } from "./headset-load.js";
import { canSend, keep, kept, send, type Result } from "./outbox.js";
import type { AtmosphereStop } from "./room-atmosphere-stop.js";
import { CostRun, lasts, pace, type CostEnd, type CostPage, type Pace } from "./room-costs.js";
import { freshHex, ranHere, roomCosts, type RunHead } from "./room-costs-body.js";
import { closedAt, costLines, leftAfter, parts as names, thereAndBack, turnsOf, whatItCosts, type CostTurn, type Part } from "./room-costs-plan.js";
import { GuardCosts, type CostRoom } from "./room-costs-switches.js";
import { asksNotToBeTracked, shareSwitch, sharing } from "./share-tests.js";
import { drawnNow, pictureNow, type Drawn } from "./speed-report.js";
import { clock } from "./standing.js";
import { sessionOf } from "./test-readout.js";

const KEY = "forge:room-costs", DAY = 86_400_000;
/** The last run on this device. `left`: what it had still to measure, so that a stopped one can go on. `turns`: a list for each run that went into it. */
type Last = { at: number; map: string; build: string | null; choices: string; hz: number | null; left: Part[]; turns: CostTurn[][]; why: string };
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
    listen(frame) {
      forge.sceneFrame = frame;
      if (frame) { session = undefined; heard(true); session ??= null; document.addEventListener("visibilitychange", away); return; }
      heard(false); session = undefined;
      document.removeEventListener("visibilitychange", away);
      forge.testClock.gpu.stop();
    },
    hold: (on) => { if (on) forge.frameBudget.hold(); else forge.frameBudget.release(); },
    graphics: () => forge.testClock.gpu.take(),
    load() {
      if (!forge.inXR || !tellsLoad()) return undefined;
      const load = new HeadsetLoad();
      load.start();
      return { end: async () => ({ load: await load.end(), overlap: vrOf(load.vr)?.overlapFrames ?? null }) };
    },
  };
}

export class RoomCosts {
  run?: CostRun;
  /** The last run's lines, or none. */
  list: string[] = [];
  private ends: string[] = [];
  private last?: Last;
  private head?: RunHead;
  private sentTurns = 0;
  /** This run's pieces, the oldest first. */
  private results: Result[] = [];
  private timer?: ReturnType<typeof setInterval>;
  constructor(private readonly kit: WorldKit, private readonly forge: Forge, private readonly room: CostRoom, private readonly busy: () => boolean = () => false, private readonly page = costPage(kit, forge), private readonly p: () => Pace = () => pace) {
    this.last = readLast(room.map);
    this.read();
  }
  get running() { return !!this.run?.running; }
  /** What a stopped run left, if the same room of the same build is still there to go on with. */
  get left(): readonly Part[] {
    const l = this.last;
    return l && !this.running && l.left.length && l.turns.some((t) => t.length) && l.build === (runningBuild() ?? null) && l.choices === this.room.choices() && Date.now() - l.at < DAY ? l.left : [];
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
    const c = this.kit.controls, { forge } = this;
    if (this.running) return this.run!.done;
    if (!forge.ready || forge.transitioning || forge.sceneFrame || forge.benchmarkFrame || !forge.group.visible || this.busy()) { c.say("Wait until the room is open, and stop any other test first."); return; }
    this.sequence = undefined;
    const sequence = goOn ? [...this.left] : this.all, earlier = goOn ? this.last!.turns : [];
    if (!sequence.length) return;
    const xr = this.kit.editorXR?.(), session = sessionOf(forge.inXR), run = (this.run = new CostRun(this.room, this.page, sequence, () => this.turn(run), this.p()));
    this.results = []; this.sentTurns = 0; this.head = undefined; this.list = []; this.ends = [];
    this.last = { at: Date.now(), map: this.room.map, build: runningBuild() ?? null, choices: this.room.choices(), hz: xr?.getSession()?.frameRate || null, left: sequence, turns: [...earlier, []], why: "" };
    if (forge.inXR && (session === "xr" || session === "xr-emulated")) {
      const head: RunHead = (this.head = { run: freshHex(), planned: run.order.length, map: this.room.map, whole: this.room.whole(), lamps: this.room.lamps(), picture: drawnNow(xr), overlap: null, ran: ranHere(session), session, hz: this.last.hz });
      // How our own browser smooths edges: known long before the first piece goes.
      void pictureNow(xr).then((said: Drawn) => { if (!this.results.length) head.picture = said; });
    }
    this.write();
    this.timer = setInterval(() => run.watch(), 500);
    const done = run.start();
    void done.then((end) => this.end(run, end));
    c.add();
    c.say("Measuring this room, " + this.takes(sequence) + ". " + HOW);
    return done;
  }
  stop() { this.run?.stop(); }
  /** Another turn is closed. With a full room at its end, what came since the last piece goes. */
  private turn(run: CostRun) {
    this.kit.controls.add();
    const closed = closedAt(run.order, run.at);
    if (closed !== run.at) return;
    this.last!.turns[this.last!.turns.length - 1] = [...run.closed];
    this.last!.left = leftAfter(run.order, closed);
    this.write();
    const { head } = this;
    if (!head) return;
    if (!this.results.length) head.overlap = run.overlap;
    const body = roomCosts(head, this.sentTurns, run.turns.slice(this.sentTurns, closed));
    if (!body) { this.head = undefined; return; }
    this.sentTurns = closed;
    const result: Result = { own: true, body, load: null, state: sharing.on ? "unconfirmed" : "off" };
    this.results.push(result);
    keep(result);
    if (result.state === "unconfirmed") void this.deliver([result]);
  }
  private async deliver(results: readonly Result[]) {
    for (const r of results) if (!["sent", "unconfirmed"].includes(await send(r, () => this.kit.controls.add()))) break;
  }
  private async end(run: CostRun, { why }: CostEnd) {
    clearInterval(this.timer);
    if (run !== this.run) return;
    const last = this.last!;
    last.at = Date.now(); last.why = why;
    // Nothing between two full rooms was measured: what stood here before is no worse.
    last.turns = last.turns.filter((t) => t.length);
    this.write(); this.read();
    const c = this.kit.controls;
    c.add();
    if (why) c.say(why + (this.left.length ? " You can go on where it stopped." : ""));
    else { c.say("Done. " + (this.list[0] ? "Dearest here: " + (this.list.find((l) => !l.startsWith(names.nothing)) ?? this.list[0]) + ". " : "") + this.ends[0]); c.signal("show:" + SECTION); }
    // A piece that didn't arrive on the way gets one more try.
    const open = this.results.filter((r) => r.state !== "sent" && canSend(r));
    if (sharing.on && open.length) { await this.deliver(open); c.add(); }
  }
  private write() { try { localStorage.setItem(KEY, JSON.stringify(this.last)); } catch { /* Then it stands on this page only. */ } }
  private read() {
    const l = this.last, said = l && l.turns.some((t) => t.length) ? costLines(whatItCosts(l.turns, l.hz)) : undefined;
    this.list = said?.list ?? []; this.ends = said?.ends ?? [];
  }
  /** Before the start: where the figures go, or that they don't, and why. */
  goes() {
    const only = "The list stands here either way.";
    if (asksNotToBeTracked()) return "Your browser asks not to be tracked, so nothing is sent. " + only;
    if (!sharing.on) return "Sharing test results is off, so nothing is sent. " + only;
    // The outbox knows whether anything may leave this page.
    if (!canSend({ state: "unconfirmed", body: { nonce: "" } } as Result)) return "Nothing can be sent from here to BitPulse" + (globalThis.window?.top !== globalThis.window ? ", because the Forge is open inside another page. " : ". ") + only;
    if (!this.forge.inXR) return "On a screen the results only stand here. In a headset they go to BitPulse while it runs.";
    return "While it runs, the results go to BitPulse in pieces: the speed figures, your browser, your headset, how wide it draws the picture, and the day. No name, no account.";
  }
  /** What became of the pieces. */
  private sent() {
    const all = this.results, there = all.filter((r) => r.state === "sent").length;
    if (!all.length) return "";
    if (there === all.length) return "BitPulse has all of it so far · " + (all[0]!.body as { run: string }).run.slice(0, 10);
    return `BitPulse has ${there} of ${all.length} pieces.` + (kept().some((r) => r.body.v === 16) ? " The rest is kept here." : "");
  }
  private when() {
    const l = this.last!, runs = l.turns.length;
    return "Measured at " + clock(l.at) + (l.left.length ? " · not finished: " + l.why.replace(/\.$/, "").toLowerCase() : "") + (runs > 1 ? " · in " + runs + " goes" : "");
  }
  progress() { return `${this.run!.at + 1} of ${this.run!.order.length}`; }
  /** `arrived`: they came by the address that is for this, so the button is at hand at once. */
  rows(arrived = false): UiAction[] {
    const going = () => this.running, busy = () => going() || this.busy(), begin = () => { if (going()) this.stop(); else void this.start(); };
    const line = (id: string, label: () => string, hidden: () => boolean): UiAction => ({ id: "fg-costs-" + id, section: SECTION, kind: "line", label, hidden, act() {} });
    const none = () => going() || !this.list.length, start = () => (going() ? "Stop measuring · " + this.progress() : "What this room costs · " + this.takes());
    const goOn = (id: string, section: string): UiAction => ({ id: "fg-costs-" + id, section, label: () => "Go on where it stopped · " + this.takes(this.left), hidden: () => busy() || !this.left.length, act: () => void this.start(true) });
    return [
      { id: "fg-costs-how", section: "travel", kind: "line", label: HOW, hidden: busy, act() {} },
      { id: "fg-costs-goes", section: "travel", kind: "line", label: () => this.goes(), hidden: busy, act() {} },
      { id: "fg-costs", section: "travel", label: start, hidden: () => this.busy() && !going(), act: begin },
      goOn("go-on", "travel"),
      { id: "fg-costs-see", section: "travel", label: "See what this room costs", careful: false, hidden: none, act: () => this.kit.controls.signal("show:" + SECTION) },
      ...(arrived ? [{ id: "fg-costs-now", section: SECTION, hotbar: true, lead: true, icon: "vr", short: () => (going() ? "Stop" : "Start"), label: start, hidden: () => this.busy() && !going(), act: begin } satisfies UiAction] : []),
      ...(arrived ? [] : [{ id: "fg-costs-again", section: SECTION, label: () => (going() || !this.list.length ? start() : "Measure again · " + this.takes()), hidden: () => this.busy() && !going(), act: begin } satisfies UiAction]),
      line("how-here", () => HOW, busy),
      line("goes-here", () => this.goes(), busy),
      shareSwitch(this.kit, "fg-costs-share", SECTION, busy),
      goOn("go-on-here", SECTION),
      line("when", () => (this.last ? this.when() : ""), none),
      ...Array.from({ length: Object.keys(names).length }, (_, i) => line("line-" + i, () => this.list[i] ?? "", () => none() || !this.list[i])),
      ...Array.from({ length: 3 }, (_, i) => line("end-" + i, () => this.ends[i] ?? "", () => none() || !this.ends[i])),
      line("sent", () => this.sent(), () => !this.sent()),
    ];
  }
}
export const SECTION = "room-costs";
const HOW = "Stand still and keep looking at the desk. Parts of the room go away and come back. Twice the whole room goes dark for a few seconds: that belongs to it.";

/** Ours alone: turns of a second for a trial, never in a real headset, whose figures count. */
const short: Pace = { settleMs: 300, countMs: 1100, warmMs: 350 };
export function guardCosts(kit: WorldKit, forge: Forge, mood: AtmosphereStop, close: CloseStop, search = location.search) {
  const quick = search === "?tour=guard&costs=short", costs = new RoomCosts(kit, forge, new GuardCosts(forge, kit.scene, mood, close), () => mood.timing || close.timing, undefined,
    () => (quick && !(forge.inXR && sessionOf(true) === "xr") ? short : pace));
  kit.controls.addSection?.({ id: SECTION, label: "What this room costs", icon: "vr" });
  kit.controls.add(...costs.rows(/&costs=/.test(search)));
  // Where a trial and a list of tests that start by themselves find it: start(), stop(), and a promise for the end.
  forge.group.userData.costs = costs;
  return costs;
}
