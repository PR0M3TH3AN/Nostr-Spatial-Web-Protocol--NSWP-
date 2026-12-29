// One run of "What this room costs": it takes a part away, waits until the picture has settled, counts five seconds and puts the
// part back. Whoever starts it can stop it, and wait for its end. What a page is and how a room is switched it is told.
import type { Load } from "./headset-load.js";
import { closedAt, turnsOf, type Away, type CostTurn, type Part } from "./room-costs-plan.js";
import type { CostRoom } from "./room-costs-switches.js";
import type { TurnDrawn } from "./drawn-by.js";
import type { Drawn } from "./speed-report.js";

/** What a run needs of the page. */
export interface CostPage {
  inXR(): boolean;
  /** The picture's size and way to the screen, in one word. */ picture(): string;
  /** Goes up whenever a headset was taken off, showed its own menu, or VR ended or began. */ interruptions(): number;
  /** Whether somebody is looking now. */ seen(): boolean;
  /** Shader programs held now. */ programs(): number | null;
  /** Every main picture from here on, by when its frame began: draws, triangles and the page's own work in ms. */ listen(frame?: (now: number, draws: number, triangles: number, work: number) => void): void;
  /** A headset under strain gives up nothing by itself in between. */ hold(on: boolean): void;
  /** The page's own reading of the graphics chip since the last one, ms. */ graphics(): number | null;
  /** Our own browser's reading of the headset, where it has one. `words`: ask it about the picture too, as a turn goes by. */ load(words: boolean): { end(): Promise<{ load: Load | null; overlap: boolean | null; told?: Partial<Drawn> | null; /** What it said of the picture in this very turn, where a run asks for that. */ drawn?: TurnDrawn | null }> } | undefined;
}
/** What a run needs of a room: another run may switch something else in it. "full" is the room, and the headset, as they were. */
export type RunRoom<N extends string = Away> = Pick<CostRoom, "ready" | "inPlace" | "lend"> & { away(what: N | "full"): void };
/** The turns of a run, and what is shown once before the first of these is counted. */
export type RunPlan<N extends string> = { order(sequence: readonly N[]): N[]; states(names: readonly N[]): (N | "full")[] };
/** What has to be shown once. Nothing is made for a picture of nothing, and it would only go dark once more. */
const costPlan: RunPlan<Away> = {
  order: (sequence) => turnsOf(sequence as readonly Part[]),
  states: (names) => ["full", ...new Set(names.filter((n) => n !== "full" && n !== "nothing")), "full"],
};
export type Pace = { settleMs: number; countMs: number; warmMs: number };
export const pace: Readonly<Pace> = { settleMs: 1000, countMs: 5000, warmMs: 350 };
/** A turn that a picture still on its way spoils is begun again this often. */
const tries = 4, patienceMs = 90_000, awayMs = 300_000, longestMs = 5000;
/** How long all of it takes, ms: BitBrowser needs about 0.4 seconds to say how a turn went. */
export const lasts = (planned: number, kinds: number, p: Pace = pace) => planned * (p.settleMs + p.countMs + 400) + kinds * p.warmMs;

export type CostEnd<N extends string = Away> = { turns: CostTurn<N>[]; /** The whole order, in turns. */ order: N[]; /** Why it ended early, in words, or nothing. */ why: string; /** Parts for which other shaders had to be made: all of them were, before the first turn. */ made: N[]; overlap: boolean | null };
type Counting = { from: number; last: number; frames: number; longest: number; work: number; worked: number; draws: number; triangles: number; programs: number | null; load: ReturnType<CostPage["load"]> };

export class CostRun<N extends string = Away> {
  readonly order: N[];
  readonly turns: CostTurn<N>[] = [];
  readonly made: N[] = [];
  /** Kept for whoever waits for the end, however it comes. */
  readonly done: Promise<CostEnd<N>>;
  overlap: boolean | null = null;
  /** What our own browser said of the picture, with the first turn it answered in. */
  told: Partial<Drawn> | null = null;
  private over = false;
  private finished!: (end: CostEnd<N>) => void;
  private phase: "warm" | "settle" | "count" | "read" | "away" = "warm";
  private readonly warm: (N | "full")[];
  private since?: number;
  private waited?: number;
  private count?: Counting;
  private programs: number | null = null;
  private begun = 0;
  /** The turn that was already begun again because somebody left. */
  private repeated = -1;
  private leftAt = 0;
  private readonly xr: boolean;
  private readonly picture: string;
  private interruptions: number;
  constructor(private readonly room: RunRoom<N>, private readonly page: CostPage, sequence: readonly N[], /** A turn is closed. */ private readonly heard: (turns: readonly CostTurn<N>[]) => void, private readonly p: Pace = pace, private readonly plan = costPlan as unknown as RunPlan<N>) {
    this.order = plan.order(sequence);
    this.warm = plan.states(sequence);
    this.done = new Promise((finished) => { this.finished = finished; });
    this.xr = page.inXR(); this.picture = page.picture(); this.interruptions = page.interruptions();
  }
  get at() { return this.turns.length; }
  get running() { return !this.over; }
  start() {
    this.room.lend(true);
    this.page.hold(true);
    this.room.away("full");
    // Whatever breaks off in the middle, the room is put back.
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
    this.room.lend(false);
    this.page.hold(false);
    this.finished({ turns: this.turns, order: this.order, why, made: this.made, overlap: this.overlap });
  }
  /** Somebody left, or the picture is another one: this turn says nothing. */
  private broken() {
    return this.page.interruptions() !== this.interruptions || this.page.inXR() !== this.xr || !this.page.seen() || this.page.picture() !== this.picture;
  }
  private spoil(now: number) {
    void this.count?.load?.end();
    this.count = undefined;
    if (this.phase !== "warm" && this.repeated === this.at) return this.stop("It was interrupted twice in the same place.");
    if (this.phase !== "warm") this.repeated = this.at;
    this.phase = "away";
    this.leftAt = now;
    this.room.away("full");
  }
  /** Also while no picture comes: called now and then, so that a run nobody comes back to ends. */
  watch(now = performance.now()) {
    if (this.over) return;
    if (this.phase !== "away" && this.broken()) this.spoil(now);
    else if (this.phase === "away" && now - this.leftAt > awayMs) this.stop("Nobody came back to it.");
  }
  private frame(now: number, draws: number, triangles: number, work: number) {
    if (this.over || this.phase === "read" && !this.broken()) return;
    if (this.phase === "away") {
      if (now - this.leftAt > awayMs) return this.stop("Nobody came back to it.");
      if (this.page.inXR() !== this.xr || !this.page.seen() || this.page.picture() !== this.picture) return;
      // Back, with the same picture. A new visit may have made new programs, so it warms up again.
      this.interruptions = this.page.interruptions();
      this.warm.length = 0;
      this.warm.push(...this.plan.states(this.order.slice(this.at)));
      this.phase = "warm"; this.since = this.waited = undefined; this.begun = 0;
      return;
    }
    if (this.broken()) return this.spoil(now);
    if (this.phase === "warm") return this.warming(now);
    if (this.phase === "settle") return this.settling(now);
    this.counting(now, draws, triangles, work);
  }
  /** Shows every state once, so that whatever it needs is made before anything is counted. No faster than three changes a second. */
  private warming(now: number) {
    if (this.since === undefined) {
      this.programs = this.page.programs();
      this.room.away(this.warm[0]!);
      this.since = now; this.waited ??= now;
      return;
    }
    if (!this.room.ready()) return now - this.waited! > patienceMs ? this.stop("The room wasn't ready in time.") : undefined;
    if (now - this.since < this.p.warmMs) return;
    const name = this.warm.shift()!;
    if (name !== "full" && (this.page.programs() ?? 0) > (this.programs ?? 0) && !this.made.includes(name)) this.made.push(name);
    this.since = undefined;
    this.waited = undefined;
    if (this.warm.length) return;
    this.next();
  }
  private next() {
    if (this.at === this.order.length) return this.stop("");
    this.phase = "settle"; this.since = this.waited = undefined;
    this.room.away(this.order[this.at]!);
  }
  private settling(now: number) {
    const programs = this.page.programs();
    this.waited ??= now;
    if (!this.room.ready() || programs !== this.programs) { this.programs = programs; this.since = undefined; }
    this.since ??= now;
    if (now - this.waited > patienceMs) return this.stop("The room wasn't ready in time.");
    if (now - this.since < this.p.settleMs) return;
    if (!this.room.inPlace()) return this.again();
    this.phase = "count";
    this.page.graphics();
    this.count = { from: now, last: now, frames: 0, longest: 0, work: 0, worked: 0, draws: 0, triangles: 0, programs, load: this.page.load(!this.told) };
  }
  /** Something came or went in between. */
  private again() {
    void this.count?.load?.end();
    this.count = undefined;
    if (++this.begun >= tries) return this.stop("The room kept changing by itself.");
    this.next();
  }
  private counting(now: number, draws: number, triangles: number, work: number) {
    const c = this.count!, gap = now - c.last;
    // As good as gone for a while: BitPulse takes no such turn either.
    if (gap > longestMs) return this.spoil(now);
    c.last = now; c.frames++; c.longest = Math.max(c.longest, gap); c.draws += draws; c.triangles += triangles;
    if (Number.isFinite(work)) { c.work += work; c.worked++; }
    if (!this.room.ready() || this.page.programs() !== c.programs) return this.again();
    if (now - c.from < this.p.countMs) return;
    if (!this.room.inPlace()) return this.again();
    this.phase = "read";
    void this.close(c, this.page.graphics()).catch((e) => this.broke(e));
  }
  private async close(c: Counting, page: number | null) {
    const said = await c.load?.end().catch(() => null);
    if (this.over || this.count !== c) return;
    this.count = undefined;
    if (this.broken()) return this.spoil(c.last);
    const load = said?.load, own = load?.gpuMs ? load.gpuMs[0] / 100 : null;
    this.overlap ??= said?.overlap ?? null;
    this.told ??= said?.told ?? null;
    this.turns.push({
      name: this.order[this.at]!, frames: c.frames, seconds: (c.last - c.from) / 1000, longestMs: c.longest,
      gpuMs: own ?? page, MHz: own === null ? null : load!.gpuMHz?.[1] ?? null, readings: own === null ? 0 : load!.seconds ?? 0,
      cpuMs: c.worked ? c.work / c.worked : null, draws: c.draws / c.frames, triangles: c.triangles / c.frames, programs: c.programs, ...(said?.drawn && { drawn: said.drawn }),
    });
    this.begun = 0;
    this.heard(this.turns);
    if (!this.over) this.next();
  }
  /** The turns that say something: up to the last full room. */
  get closed() { return this.turns.slice(0, closedAt(this.order as readonly string[] as readonly Away[], this.at)); }
}
