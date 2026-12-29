/**
 * What is placed in a world and does something when it is played: one Director for all of it, and the same for everybody there.
 *
 * One page decides, the one that also moves the crates (mechanics.ts). It counts how often each thing has begun in this round and says
 * so once a second. The others ask, with the count they knew: they ask again until they see it move, and asking twice begins it once.
 * Whoever decides next goes on from those counts, so nothing begins again because somebody left.
 */
import { playable, type Scene } from "./story-data.js";
import type { Studio } from "./voxel/studio.js";
import { WorldDirector } from "./world-director.js";

export type Point = { x: number; y: number; z: number };
export interface Cue {
  id: string;
  when: Scene["when"];
  channel?: number;
  /** Where it is now, at its feet. "with": it goes along with each visitor. Left out: not here. */
  at(): Point | "with" | undefined;
  /** Metres. */
  reach?: number;
  /** It may go along with one visitor, and only their page knows where it is. */
  goes?: boolean;
  /** It begins the round again, in place of anything of its own. */
  restarts?: boolean;
}
/** `runs`, from the one who decides: how often each has begun. `asks`, from the others: which, and the count they know. */
export type PlayState = { round: number; runs?: number[]; asks?: [number, number][] } & StageState;
/** `now`: which, how far, for how long (ms), and whether it waits. `still`: how long characters have stood for it (ms). */
export type StageState = { now?: [number, number, number, number][]; still?: [number, number][] };
/** Where what has begun is played. */
export interface Stage {
  /** Whether it could begin now: nobody in it is busy. */
  free(i: number): boolean;
  begin(i: number): void;
  clear?(): void;
  step?(dt: number, eye: Point): void;
  state?(): StageState;
  adopt?(state: StageState): void;
}

export const nearReach = 4, pressReach = 6;
const most = 32, slack = 0.5, patience = 5, turn = 60, remembered = 3, restartRest = 3;
const row = (v: unknown, most: readonly number[]) => Array.isArray(v) && v.length === most.length && v.every((n, i) => whole(n, most[i]!));
const rows = (v: unknown, most: readonly number[]) => v === undefined || (Array.isArray(v) && v.length <= 32 && Array.from(v).every((r) => row(r, most)));
const whole = (v: unknown, max: number) => Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) <= max;
export function validPlay(p: PlayState): boolean {
  return !!p && whole(p.round, 0x7fffffff) &&
    (p.runs === undefined || (Array.isArray(p.runs) && p.runs.length <= most && Array.from(p.runs).every((n) => whole(n, 255)))) &&
    rows(p.asks, [most - 1, 255]) && rows(p.still, [2147483647, 2147483647]) &&
    // -1: not a word yet.
    rows(p.now?.map?.((r) => (Array.isArray(r) ? r.map((n, i) => (i === 1 ? n + 1 : n)) : r)) ?? p.now, [most - 1, 255, 600000, 600000]);
}
/** Feet at `at`, eyes at `eye`: on the same floor, and no farther than this. */
const within = (at: Point | "with" | undefined, eye: Point, reach: number) =>
  at === "with" || (!!at && eye.y > at.y - 0.5 && eye.y < at.y + 3.5 && Math.hypot(at.x - eye.x, at.z - eye.z) <= reach);

export class WorldPlay {
  private director!: WorldDirector;
  private round = 0;
  private runs: number[];
  private readonly asks = new Map<number, { runs: number; until: number }>();
  /** For whom it is a new contact only once they have been away from it. */
  private readonly left = new Set<number>();
  private readonly high = new Set<number>();
  /** When each of the others was last seen close enough to each. */
  private readonly seen = new Map<string, number[]>();
  private following = false;
  private waiting = 0;
  private time = 0;
  private restarted = -Infinity;
  private look = 0;
  constructor(
    readonly cues: readonly Cue[],
    private readonly stage: Stage,
    private readonly active: (channel: number) => boolean = () => false,
    /** Everybody else, and where their eyes are, as this page sees them. */
    private readonly others: () => Iterable<readonly [string, Point]> = () => [],
  ) {
    this.runs = cues.map(() => 0);
    this.fresh();
    this.note();
  }
  private fresh() {
    this.director = new WorldDirector({
      id: "placed",
      rules: this.cues.flatMap((c, i) => {
        const rule = (id: string, when: string) => ({ id, when, if: [{ value: { is: i } }], do: [{ call: "begin", with: { i } }] });
        return c.when === "press" ? [rule(c.id, "press")] : [rule(c.id, c.when), rule(c.id + "-pressed", "press")];
      }),
    }, { agents: () => [], calls: { begin: (a) => this.begin(Number(a.i)) } });
    this.director.begin();
  }
  /** What the Director did, and why. */
  get log() { return this.director.log; }
  count(i: number) { return this.runs[i] ?? 0; }
  private begin(i: number) {
    if (this.cues[i]!.restarts) return this.restart();
    this.runs[i] = (this.runs[i]! % 255) + 1;
    this.stage.begin(i);
  }
  private restart() {
    this.newRound((this.round + 1) & 0x7fffffff, this.cues.map(() => 0));
  }
  private newRound(round: number, runs: number[]) {
    this.round = round;
    this.runs = runs;
    this.restarted = this.time;
    this.asks.clear();
    this.seen.clear();
    this.stage.clear?.();
    this.cues.forEach((c, i) => { if (c.restarts) this.left.add(i); });
    this.note();
    this.fresh();
  }
  /** What is on already doesn't turn on. */
  private note() {
    this.high.clear();
    this.cues.forEach((c, i) => { if (c.channel && this.active(c.channel)) this.high.add(i); });
  }
  private can(i: number) {
    return this.cues[i]!.restarts ? this.time - this.restarted >= restartRest : this.stage.free(i);
  }
  private ask(i: number, seconds: number) {
    this.asks.set(i, { runs: this.runs[i]!, until: this.time + seconds });
  }
  /** Whether pressing it does anything now. One that begins by itself can be pressed once it has been. */
  pressable(i: number): boolean {
    const c = this.cues[i];
    return !!c && !this.asks.has(i) && this.can(i) && (c.when === "press" || c.when === "near" || !!this.runs[i]);
  }
  /** Somebody pressed it here. False: nothing comes of it. */
  press(i: number): boolean {
    if (!this.pressable(i)) return false;
    this.ask(i, patience);
    return true;
  }
  /** This page's visitor turned a channel on. Only a follower has to say so: whoever decides sees it. */
  switched(channel: number) {
    if (this.following) this.cues.forEach((c, i) => { if (c.when === "signal" && c.channel === channel) this.ask(i, patience); });
  }
  /** Another room. Somebody in it may be about to say how far it has come. */
  meet(seconds: number) {
    this.waiting = seconds;
    this.seen.clear();
  }
  role(following: boolean) {
    if (following === this.following) return;
    this.following = following;
    this.seen.clear();
    this.note();
  }
  step(dt: number, eye: Point) {
    this.time += dt;
    this.waiting = Math.max(0, this.waiting - dt);
    this.director.step(dt);
    const deciding = !this.following && !this.waiting;
    if (deciding) this.watch(dt);
    this.cues.forEach((c, i) => {
      if (c.when === "near" && !this.runs[i]) {
        const here = within(c.at(), eye, c.reach ?? nearReach);
        if (!here) this.left.delete(i);
        else if (!this.left.has(i)) this.ask(i, patience);
      } else if (c.when === "start" && deciding && !this.runs[i]) this.ask(i, patience);
      else if (c.when === "signal") {
        const on = this.active(c.channel!);
        if (on && !this.high.has(i) && deciding) this.ask(i, turn);
        if (on) this.high.add(i); else this.high.delete(i);
      }
    });
    for (const [i, a] of [...this.asks]) {
      if (this.asks.get(i) !== a) continue;
      if (a.runs !== this.runs[i] || this.time > a.until) this.asks.delete(i);
      else if (deciding) this.fire(i);
    }
    this.stage.step?.(dt, eye);
  }
  private fire(i: number) {
    if (!this.can(i)) return;
    this.asks.delete(i);
    const c = this.cues[i]!;
    this.director.happen({ name: this.runs[i] && c.when !== "signal" ? "press" : c.when, value: i });
  }
  private watch(dt: number) {
    this.look -= dt;
    if (this.look > 0) return;
    this.look = 0.25;
    for (const [who, eye] of this.others()) {
      let times = this.seen.get(who);
      if (!times) this.seen.set(who, (times = this.cues.map(() => -Infinity)));
      this.cues.forEach((c, i) => { if (within(c.at(), eye, (c.reach ?? pressReach) + slack)) times[i] = this.time; });
    }
  }
  snapshot(): PlayState | undefined {
    if (!this.following) return this.waiting ? undefined : { round: this.round, runs: [...this.runs], ...this.stage.state?.() };
    return this.asks.size ? { round: this.round, asks: [...this.asks].map(([i, a]): [number, number] => [i, a.runs]) } : undefined;
  }
  /** One of the others asks. It counts where this page saw them there itself. */
  request(who: string, p: PlayState) {
    if (this.following || this.waiting) return;
    for (const [i, runs] of p.asks ?? []) {
      const c = this.cues[i];
      if (!c || p.round !== this.round || runs !== this.runs[i] || (c.when === "start" && !runs)) continue;
      if (c.when !== "signal" && !c.goes && !(this.time - (this.seen.get(who)?.[i] ?? -Infinity) <= remembered)) continue;
      if (c.when === "signal") this.ask(i, turn);
      else this.fire(i);
    }
  }
  gone(who: string) { this.seen.delete(who); }
  /** What the one who decides says. */
  adopt(p: PlayState) {
    if (!this.following || p.runs?.length !== this.cues.length) return;
    this.waiting = 0;
    if (p.round !== this.round) this.newRound(p.round, [...p.runs]);
    else this.runs = [...p.runs];
    this.stage.adopt?.({ now: p.now, still: p.still });
    for (const [i, a] of this.asks) if (a.runs !== this.runs[i]) this.asks.delete(i);
  }
}

/** The world's scenes as cues, in the order they are saved in. `at`: where a character is now. */
export const sceneCues = (studio: Pick<Studio, "scenes" | "cast">, at: (id: number) => ReturnType<Cue["at"]>): Cue[] =>
  playable(studio).map((s) => ({ id: "scene-" + s.id, when: s.when, ...(s.channel ? { channel: s.channel } : {}), at: () => at(s.at),
    ...(studio.cast?.find((c) => c.id === s.at)?.mode === "follow" ? { goes: true } : {}) }));
