import {frameReadings,frameRecord,type FrameRecord} from "./frame-meter.js";
declare const __x10Try: boolean;
// One run of "What this room costs": it takes a part away, waits until the picture has settled, counts five seconds and puts the
// part back. Whoever starts it can stop it, and wait for its end. What a page is and how a room is switched it is told.
import { x10Try } from "./address.js";
import type { Load } from "./headset-load.js";
import { closedAt, thereAndBack, turnsOf, whatItCosts, type Away, type CostTurn, type Part } from "./room-costs-plan.js";
import type { CostRoom } from "./room-costs-switches.js";
import type { Drawing, TurnDrawn } from "./drawn-by.js";
import type { Drawn } from "./speed-report.js";

/** What a run needs of the page. */
export interface CostPage {
  capture?(record:FrameRecord,gap:number):void;
  inXR(): boolean;
  /** The picture's size and way to the screen, in one word. */ picture(): string;
  /** Goes up whenever a headset was taken off, showed its own menu, or VR ended or began. */ interruptions(): number;
  /** Whether somebody is looking now. */ seen(): boolean;
  /** Shader programs held now. */ programs(): number | null;
  /** Every main picture from here on, by when its frame began: draws, triangles and the page's own work in ms. */ listen(frame?: (now: number, draws: number, triangles: number, work: number) => void): void;
  /** A headset under strain gives up nothing by itself in between. */ hold(on: boolean): void;
  /** The page's own reading of the graphics chip since the last one, ms. */ graphics(): number | null;
  /** Our own browser's reading of the headset, where it has one. `words`: ask it about the picture too, as a turn goes by. */ load(words: boolean): { end(): Promise<{ load: Pick<Load, "gpuMs" | "gpuMHz" | "seconds"> | null; overlap: boolean | null; told?: Partial<Drawn> | null; drawing?: Drawing | null; drawn?: TurnDrawn | null }> } | undefined;
}
export type Pace = { settleMs: number; countMs: number; warmMs: number };
export const pace: Readonly<Pace> = { settleMs: 1000, countMs: 5000, warmMs: 350 };
/** A turn that a picture still on its way spoils is begun again this often. */
const tries = 4, patienceMs = 90_000, awayMs = 300_000, longestMs = 5000;
const tourPatience = 25_000;
/** One clock across the whole XR tour, including the dark moves. Timers can
 * detect sleep but only a matching, visible frame can restart the clock. */
export class HeadsetClock {
  elapsed = 0;
  paused = false;
  private last = performance.now();
  private interruptions: number;
  constructor(readonly page: CostPage, private readonly changed: (paused: boolean) => void, private readonly limit = Infinity) {
    this.interruptions = page.interruptions();
  }
  get expired() { return this.elapsed >= this.limit; }
  check(now: number, frame = false, picture?: string) {
    const interruptions = this.page.interruptions(), gap = now - this.last;
    const gone = interruptions !== this.interruptions || !this.page.inXR() || !this.page.seen() ||
      (picture !== undefined && this.page.picture() !== picture) || (!this.paused && gap > longestMs);
    this.interruptions = interruptions;
    if (frame) this.last = now;
    if (gone || (this.paused && !frame)) {
      if (!this.paused) { this.paused = true; this.changed(true); }
      return false;
    }
    if (this.paused) { this.paused = false; this.changed(false); }
    else if (frame) this.elapsed += Math.max(0, gap);
    return !this.expired;
  }
}
/** How long all of it takes, ms: BitBrowser needs about 0.4 seconds to say how a turn went. */
export const lasts = (planned: number, kinds: number, p: Pace = pace) => planned * (p.settleMs + p.countMs + 400) + kinds * p.warmMs;

export type CostEnd<N extends string = Away> = { turns: CostTurn<N>[]; /** The whole order, in turns. */ order: N[]; /** Why it ended early, in words, or nothing. */ why: string; /** Local only, never a field in a report. */ stillChanging?: string; /** Parts for which other shaders had to be made: all of them were, before the first turn. */ made: N[]; overlap: boolean | null };
import { recordIntervals } from "./frame-profile.js";
type Counting = { record?:FrameRecord; gaps?: number[]; from: number; last: number; frames: number; longest: number; work: number; worked: number; draws: number; triangles: number; programs: number | null; load: ReturnType<CostPage["load"]> };

export type RunRoom<N extends string> = Pick<CostRoom, "ready" | "waitingFor" | "inPlace" | "lend"> & { away(what: N | "full"): void;
  /** A scripted event creates its own shaders during counting. Include their
   * cost and high-water count instead of discarding the event as a warm-up. */
  measuringEvent?(name:N):boolean;
};

/** Both tests use the same frame clock, interruption handling and cleanup.
 * "full" gives back every switch, including any temporary headset override. */
export class MeasuredRun<N extends string> {
  readonly turns: CostTurn<N>[] = [];
  readonly made: N[] = [];
  /** Kept for whoever waits for the end, however it comes. */
  readonly done: Promise<CostEnd<N>>;
  overlap: boolean | null = null;
  /** What our own browser said of the picture, with the first turn it answered in. */
  told: Partial<Drawn> | null = null;
  /** And how sharp it draws the edges of the view. */
  drawing: Drawing | null = null;
  private over = false;
  private finished!: (end: CostEnd<N>) => void;
  private phase: "warm" | "settle" | "count" | "read" | "away" = "warm";
  protected readonly warm: (N | "full")[];
  protected since?: number;
  protected waited?: number;
  private count?: Counting;
  private programs: number | null = null;
  private begun = 0;
  private turnStart?: number;
  private delay = 0;
  protected stillChanging?: string;
  /** The turn that was already begun again because somebody left. */
  private repeated = -1;
  private leftAt = 0;
  private readonly xr: boolean;
  private readonly picture: string;
  private interruptions: number;
  constructor(
    private readonly room: RunRoom<N>, private readonly page: CostPage, readonly order: N[],
    /** A turn is closed. */ private readonly heard: (turns: readonly CostTurn<N>[]) => void,
    protected p: Pace, private readonly states: (sequence: readonly N[]) => (N | "full")[],
    protected readonly alreadyHeld = false, private readonly clock?: HeadsetClock,
  ) {
    this.warm = this.states(order);
    this.done = new Promise((finished) => { this.finished = finished; });
    this.xr = page.inXR(); this.picture = page.picture(); this.interruptions = page.interruptions();
  }
  get countingFrames() { return this.phase==="count" && this.running; }
  get at() { return this.turns.length; }
  get running() { return !this.over; }
  start() {
    if (!this.alreadyHeld) { this.room.lend(true); this.page.hold(true); }
    this.room.away("full");
    this.page.listen((...frame) => { try { this.frame(...frame); } catch (e) { this.broke(e); } });
    return this.done;
  }
  private broke(e: unknown) { console.error(e); this.stop("Something went wrong in the middle of it."); }
  stop(why = "Stopped.") {
    if (this.over) return;
    this.over = true;
    void this.count?.load?.end();
    this.count = undefined;
    this.page.listen();
    this.room.away("full");
    if (!this.alreadyHeld) { this.room.lend(false); this.page.hold(false); }
    this.finished({ turns: this.turns, order: this.order, why, made: this.made, overlap: this.overlap, ...(this.stillChanging && { stillChanging: this.stillChanging }) });
  }
  /** Somebody left, or the picture is another one: this turn says nothing. */
  private broken() {
    return this.page.interruptions() !== this.interruptions || this.page.inXR() !== this.xr || !this.page.seen() || this.page.picture() !== this.picture;
  }
  private spoil(now: number) {
    void this.count?.load?.end();
    this.count = undefined;
    // Replaying the stable portion of a turn after sleep isn't time spent
    // waiting for the room to finish loading. Keep earlier real waits.
    if (this.clock && this.phase !== "warm" && this.turnStart !== undefined && this.since !== undefined) {
      this.turnStart += this.clock.elapsed - this.since;
    }
    if (!this.clock && this.phase !== "warm" && this.repeated === this.at) return this.stop("It was interrupted twice in the same place.");
    if (this.phase !== "warm") this.repeated = this.at;
    this.phase = "away";
    this.leftAt = now;
    this.room.away("full");
  }
  /** Also while no picture comes. Only standalone runs and desktop visits time out while away. */
  watch(now = performance.now()) {
    if (this.over) return;
    const gone = this.clock ? !this.clock.check(now, false, this.picture) : this.broken();
    if (this.phase !== "away" && gone) this.spoil(now);
    else if (!this.clock && this.phase === "away" && now - this.leftAt > awayMs) this.stop("Nobody came back to it.");
  }
  private frame(now: number, draws: number, triangles: number, work: number) {
    if (this.over) return;
    if (this.clock) {
      if (!this.clock.check(now, true, this.picture)) {
        if (!this.clock.paused) return this.stop("Twelve minutes are up.");
        if (this.phase !== "away") this.spoil(now);
        return;
      }
      now = this.clock.elapsed;
    }
    if (this.phase === "read" && (this.clock || !this.broken())) return;
    if (this.phase === "away") {
      if (this.clock) {
        // Repeat only the unfinished warm state or turn. Keep all completed
        // readings, the order, retry count and patience spent while worn.
        this.since = undefined;
        if (this.warm.length) this.phase = "warm";
        else this.next();
        return;
      }
      if (now - this.leftAt > awayMs) return this.stop("Nobody came back to it.");
      if (this.page.inXR() !== this.xr || !this.page.seen() || this.page.picture() !== this.picture) return;
      // Back, with the same picture. A new visit may have made new programs, so it warms up again.
      this.interruptions = this.page.interruptions();
      this.warm.length = 0;
      this.warm.push(...this.states(this.order.slice(this.at)));
      this.phase = "warm"; this.since = this.waited = this.turnStart = undefined; this.begun = 0;
      return;
    }
    if (!this.clock && this.broken()) return this.spoil(now);
    this.turnStart ??= now;
    if (this.phase === "warm") return this.warming(now);
    // A retry would hide a compile after warming. Discard this comparison
    // rather than silently accepting a second try with a different program set.
    if (typeof __x10Try !== "undefined" && __x10Try && this.order.some(n=>n==="plain") &&
        (this.page.programs() ?? 0) > (this.programs ?? 0)) return this.stop("The room was still loading. Please try again.");
    if (this.phase === "settle") return this.settling(now);
    this.counting(now, draws, triangles, work);
  }
  // Only the tour borrows the room across visits. Retries and warm states
  // share one clock. Don't spend the entire allowance again at every switch.
  protected expired(now: number) {
    return this.alreadyHeld && !this.stillChanging && now - this.turnStart! + this.delay >= tourPatience;
  }
  protected shorten(reason: string) { this.stop(reason); }
  protected afterTurn() {}
  /** Shows every state once, so that whatever it needs is made before anything is counted. No faster than three changes a second. */
  protected warming(now: number) {
    if (this.since === undefined) {
      this.programs = this.page.programs();
      this.room.away(this.warm[0]!);
      this.since = now; this.waited ??= now;
      return;
    }
    if (!this.stillChanging && !this.room.ready()) {
      if (this.expired(now)) return this.shorten(this.room.waitingFor || "the room wasn't ready");
      if (now - this.waited! > patienceMs) this.stop("The room wasn't ready in time.");
      return;
    }
    if (now - this.since < this.p.warmMs) return;
    const name = this.warm.shift()!;
    if (name !== "full" && (this.page.programs() ?? 0) > (this.programs ?? 0) && !this.made.includes(name)) this.made.push(name);
    this.since = undefined;
    this.waited = undefined;
    if (this.warm.length) return;
    if (typeof __x10Try !== "undefined" && __x10Try && this.order.some(n=>n==="plain")) this.programs=this.page.programs();
    this.next();
  }
  protected next() {
    if (this.at === this.order.length) return this.stop("");
    this.phase = "settle"; this.since = this.waited = undefined;
    this.room.away(this.order[this.at]!);
  }
  /** Retiring an unused shader lowers the renderer-wide count without compiling one. */
  private newPrograms(programs: number | null) {
    const before = this.programs;
    this.programs = programs;
    return programs !== before && (!this.alreadyHeld || before === null || programs === null || programs > before);
  }
  private settling(now: number) {
    const programs = this.page.programs();
    this.waited ??= now;
    if (!this.stillChanging) {
      const changed = this.newPrograms(programs), ready = this.room.ready();
      if (!ready || changed) this.since = undefined;
      if (this.expired(now)) return this.shorten(!ready ? this.room.waitingFor || "the room wasn't ready" : "the picture kept changing");
    }
    this.since ??= now;
    if (now - this.waited > patienceMs) return this.stop("The room wasn't ready in time.");
    if (now - this.since < this.p.settleMs) return;
    if (!this.room.inPlace()) {
      if (!this.stillChanging) return this.again(now, "objects kept changing");
      this.room.away(this.order[this.at]!);
    }
    this.phase = "count";
    this.page.graphics();
    this.count = { from: now, last: now, frames: 0, longest: 0, work: 0, worked: 0, draws: 0, triangles: 0, programs, load: this.page.load(!this.told) };
  }
  /** Something came or went in between. */
  private again(now: number, reason: string) {
    void this.count?.load?.end();
    this.count = undefined;
    if (++this.begun >= tries || this.expired(now)) {
      if (this.alreadyHeld) return this.shorten(reason);
      return this.stop("The room kept changing by itself.");
    }
    this.next();
  }
  private counting(now: number, draws: number, triangles: number, work: number) {
    const c = this.count!, gap = now - c.last;
    // As good as gone for a while: BitPulse takes no such turn either.
    if (gap > longestMs) return this.spoil(now);
    if (typeof __x10Try !== "undefined" && __x10Try) (c.gaps ??= []).push(gap);
    this.page.capture?.(c.record??=frameRecord(),gap);
    c.last = now; c.frames++; c.longest = Math.max(c.longest, gap); c.draws += draws; c.triangles += triangles;
    if (Number.isFinite(work)) { c.work += work; c.worked++; }
    if (!this.stillChanging) {
      if (!this.room.ready()) return this.again(now, this.room.waitingFor || "the room wasn't ready");
      const programs=this.page.programs();
      if(this.room.measuringEvent?.(this.order[this.at]!)){
        if(programs!==null)c.programs=Math.max(c.programs??0,programs);
      } else if (this.newPrograms(programs)) return this.again(now, "new shaders were loading");
    }
    if (now - c.from < this.p.countMs) return;
    if (!this.stillChanging && !this.room.inPlace()) return this.again(now, "objects kept changing");
    this.phase = "read";
    void this.close(c, this.page.graphics()).catch(e => this.broke(e));
  }
  private async close(c: Counting, page: number | null) {
    const said = await c.load?.end().catch(() => null);
    if (this.over || this.count !== c) return;
    this.count = undefined;
    if (this.clock ? !this.clock.check(performance.now(), false, this.picture) : this.broken()) return this.spoil(c.last);
    const load = said?.load, own = load?.gpuMs ? load.gpuMs[0] / 100 : null;
    this.overlap ??= said?.overlap ?? null;
    this.told ??= said?.told ?? null;
    this.drawing ??= said?.drawing ?? null;
    this.turns.push({
      name: this.order[this.at]!, frames: c.frames, seconds: (c.last - c.from) / 1000, longestMs: c.longest,
      gpuMs: own ?? page, MHz: own === null ? null : load!.gpuMHz?.[1] ?? null, readings: own === null ? 0 : load!.seconds ?? 0,
      cpuMs: c.worked ? c.work / c.worked : null, draws: c.draws / c.frames, triangles: c.triangles / c.frames, programs: c.programs,
      ...(said?.drawn && { drawn: said.drawn }),
    });
    if(c.record)frameReadings.set(this.turns[this.turns.length-1]!,c.record);
    if (c.gaps) recordIntervals(this.turns[this.turns.length-1]!, c.gaps);
    this.afterTurn();
    if (this.alreadyHeld) this.delay += Math.max(0, c.from - this.turnStart! - this.p.settleMs - 250);
    this.turnStart = undefined;
    this.begun = 0;
    this.heard(this.turns);
    if (!this.over) this.next();
  }
}

/** Warm the full view and each part, without an extra blackout. */
const costStates = (names: readonly Away[]): Away[] => ["full", ...new Set(names.filter(n => n !== "full" && n !== "nothing")), "full"];

/** Only a tour spot can shorten the plan or insert an empty-view control. */
export class CostRun extends MeasuredRun<Away> {
  constructor(
    private readonly costRoom: CostRoom, page: CostPage, sequence: readonly Part[],
    heard: (turns: readonly CostTurn[]) => void, p: Pace = pace, alreadyHeld = false, private readonly preferred: readonly Part[] = [],
    clock?: HeadsetClock,
  ) {
    super(costRoom, page, turnsOf(sequence), heard, p, costStates, alreadyHeld, clock);
    if (typeof __x10Try !== "undefined" && __x10Try && sequence[0]==="plain") {
      // One closed pair. No extra full turn between the two wall turns.
      this.order.splice(0,this.order.length,"full",...sequence,"full");
      if(p===pace)this.p={...p,countMs:6000,warmMs:2000};
    }
  }
  protected override shorten(reason: string) {
    if (typeof __x10Try !== "undefined" && __x10Try && this.order.includes("plain")) return this.stop(reason);
    this.stillChanging = reason;
    const closed = closedAt(this.order, this.at);
    // Already sent a full pass. Finish early with exactly that evidence.
    if (this.turns.slice(0, closed).some(t => t.name !== "full" && t.name !== "nothing")) {
      this.turns.length = closed;
      return this.stop("");
    }
    // An unfinished pass can guide selection, but cannot be reported. Keep
    // any closed dark control and use its last full view as the next baseline.
    const costs = new Map(whatItCosts([this.turns], null).costs.map(c => [c.part, c.ms]));
    const parts = this.preferred.length ? this.preferred.filter(p => !this.order.length || this.order.includes(p)) :
      [...new Set(this.order.filter((n): n is Part => n !== "full" && n !== "nothing"))];
    parts.sort((a, b) => (costs.get(b) ?? 0) - (costs.get(a) ?? 0));
    this.turns.length = closed;
    this.order.splice(closed, this.order.length, ...(!closed ? ["full" as const] : []), ...parts.slice(0, 2), "full");
    this.warm.length = 0;
    this.next();
  }
  protected override warming(now: number) {
    // At low frame rates the 200 ms move can end before the first mesh
    // swap. Recheck at warm-up cadence, never traverse the room every frame.
    if (!this.order.length && this.preferred.length) {
      this.waited ??= now;
      if (this.expired(now)) return this.shorten("separate parts weren't visible");
      if (this.since !== undefined && now - this.since < this.p.warmMs) return;
      this.since = now;
      const sequence = thereAndBack(this.costRoom.parts());
      if (!sequence.length) return;
      this.order.push(...turnsOf(sequence));
      this.warm.splice(0, this.warm.length, ...costStates(sequence));
      this.since = undefined;
    }
    super.warming(now);
  }
  protected override afterTurn() {
    if (typeof __x10Try !== "undefined" && __x10Try && this.order.includes("plain")) return;
    // Use the first complete, settled reading, never a startup hitch. Close the
    // diagnostic pair before measuring individual parts, even if the page later stops.
    if (x10Try && this.alreadyHeld && !this.stillChanging && this.at === 1 && this.turns[0]!.frames <= 10 * this.turns[0]!.seconds) {
      this.order.splice(1, 0, "nothing", "full");
    }
  }
  /** The turns that say something: up to the last full room. */
  get closed() { return this.turns.slice(0, closedAt(this.order, this.at)); }
}
