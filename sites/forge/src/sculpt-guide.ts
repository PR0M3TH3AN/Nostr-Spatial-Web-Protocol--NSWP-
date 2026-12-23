import type { StrokeClock } from "./stroke-clock.js";

// The sculpting test, one short step at a time. It sees by itself when a step is done, and it reads the figures while
// they draw. Nothing here draws, opens or sends anything.

/** Brushes up to this radius belong to the first three lines; wider ones to the last three. In tenths of a metre. */
const small = 80;
/** On the table a brush this wide is about 8 cm across. In metres. */
export const wideM = 10;
/** A shorter line holds no whole second to read a frame rate from. */
const lines = 3, tooShortMs = 1100;
/** How long nothing happens before the step is said again in other words, how often then, and how long the last line may take to finish. */
const quietMs = 12_000, againMs = 20_000, finishMs = 10_000;
const tenths = (metres: number) => Math.round(metres * 10);

type Stroke = { id: number; radius: number; began: number; released: number; lowest?: number; held: number; after: number };
type Now = { now: number; drawing: boolean; radiusM: number };
const middle = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!;
const both = (values: number[]) => values.length ? [Math.round(middle(values)), Math.round(Math.max(...values))] as [number, number] : null;

/** The figures of one group of lines, by the brush each was really made with. Without lines, everything else is null. */
export type Group = {
  strokes: number;
  /** The middle radius, in tenths of a metre. */
  radius: number | null;
  /** The fewest pictures in any whole second of a line, in tenths; null where no line lasted a second. */
  lowestRate: number | null;
  /** The longest frame while drawing, and from letting go until the finished ground was in the picture, in hundredths of a millisecond. */
  longestHeld: number | null;
  longestAfter: number | null;
  /** Middle and longest, in milliseconds. */
  behindMs: [number, number] | null;
  finishMs: [number, number] | null;
};

/** Reads each line's own frames. A line counts once the ground took it. */
export class StrokeFigures {
  readonly strokes: Stroke[] = [];
  private last = 0;
  private open?: Omit<Stroke, "id" | "began" | "released">;
  private frames: number[] = [];
  private seen = 0;
  constructor(private readonly clock: Pick<StrokeClock, "batches" | "ends">) {}
  /** Whether the finished ground of every line has been in the picture. */
  get finished() { return this.clock.ends.every((e) => e.shown !== undefined); }
  rest() { this.last = 0; }
  /** Each frame. The line that has just ended, or nothing. */
  read({ now, drawing, radiusM }: Now) {
    const took = this.last ? now - this.last : 0;
    this.last = now;
    let ended: Stroke | undefined;
    if (drawing) {
      if (!this.open) { this.open = { radius: tenths(radiusM), held: 0, after: 0 }; this.frames = []; }
      else this.open.held = Math.max(this.open.held, took);
      this.frames.push(now);
      // Every frame of the last second, but the first, is one picture. Only whole seconds count.
      if (now - this.frames[0]! >= 1000) {
        while (now - this.frames[1]! >= 1000) this.frames.shift();
        const rate = (this.frames.length - 1) * 1000 / (now - this.frames[0]!);
        this.open.lowest = Math.min(this.open.lowest ?? Infinity, rate);
      }
    } else if (this.open) {
      const open = this.open, end = this.clock.ends.at(-1);
      this.open = undefined;
      if (end && this.clock.ends.length > this.seen) this.strokes.push(ended = { ...open, id: end.id, began: end.began, released: end.released });
    }
    this.seen = this.clock.ends.length;
    // The frame that shows the finished ground is part of the wait, and it is the one after which the clock says so.
    const newest = this.strokes.at(-1);
    if (!drawing && newest && this.waits(newest)) newest.after = Math.max(newest.after, took);
    return ended;
  }
  private ready = new Set<number>();
  private waits(s: Stroke) {
    if (this.ready.has(s.id)) return false;
    if (this.clock.ends.find((e) => e.id === s.id)?.shown !== undefined) this.ready.add(s.id);
    return true;
  }
  group(large: boolean): Group {
    const own = this.strokes.filter((s) => s.radius > small === large);
    if (!own.length) return { strokes: 0, radius: null, lowestRate: null, longestHeld: null, longestAfter: null, behindMs: null, finishMs: null };
    const rates = own.flatMap((s) => s.lowest === undefined ? [] : s.lowest);
    const held = Math.max(...own.map((s) => s.held)), after = Math.max(...own.map((s) => s.after));
    return {
      strokes: own.length,
      radius: middle(own.map((s) => s.radius)),
      lowestRate: rates.length ? Math.round(Math.min(...rates) * 10) : null,
      longestHeld: held ? Math.round(held * 100) : null,
      longestAfter: after ? Math.round(after * 100) : null,
      behindMs: both(this.clock.batches.flatMap((b) => b.shown !== undefined && own.some((s) => b.asked >= s.began && b.asked <= s.released) ? b.shown - b.asked : [])),
      finishMs: both(this.clock.ends.flatMap((e) => e.shown !== undefined && own.some((s) => s.id === e.id) ? e.shown - e.released : [])),
    };
  }
}

/** For the visitor: what each group came to, in words. */
export function told(name: string, g: Group) {
  if (!g.strokes) return name + ": no lines";
  const ms = ([mid, most]: [number, number]) => mid === most ? mid + " ms" : mid + " ms, at most " + most;
  return [
    name + ": " + g.strokes + (g.strokes === 1 ? " line" : " lines"),
    ...(g.behindMs ? ["ground behind your hand " + ms(g.behindMs)] : []),
    ...(g.finishMs ? ["finished after letting go " + ms(g.finishMs)] : []),
    ...(g.lowestRate !== null ? ["lowest " + Math.round(g.lowestRate / 10) + " frames a second"] : []),
    ...(g.longestHeld !== null ? ["longest frame " + Math.round(g.longestHeld / 100) + " ms"] : []),
  ].join(" · ");
}

type Step = "narrow" | "widen" | "wide" | "finish";
/** Three lines on the board of a said line hold about 130 letters: each of these is shorter. */
const asks: Record<Step, string> = {
  narrow: "Hold the trigger and slowly draw a line on the ground, about a hand long. Three times.",
  widen: "Good. Now hold A until I say stop. It makes the brush wider.",
  wide: "Stop, that's wide enough. Slowly draw three more lines.",
  finish: "Good. One moment.",
};
const helps: Record<Step, string> = {
  narrow: "Point at the map. Pull the trigger with your index finger, and hold it while you move your hand.",
  widen: "A is the lower round button on your right controller. Point at the map and hold it down.",
  wide: "Point at the map, and hold the trigger while you move your hand, as before.",
  finish: "The ground is still being finished.",
};

/** Says one step at a time, and the next as soon as it's done. */
export class SculptGuide {
  step: Step = "narrow";
  made = 0;
  private since = 0;
  private helped = false;
  constructor(private readonly figures: StrokeFigures, private readonly say: (text: string) => void) {}
  /** For the menu: the step they are on. */
  get line() {
    const n = this.step === "narrow" ? 1 : this.step === "widen" ? 2 : 3;
    return this.step === "finish" ? "Reading the last line…" :
      "Step " + n + " of 3 · " + (n === 2 ? "Hold A to make the brush wider." : "Draw three lines" + (n === 3 ? " with the wider brush" : "") + " · " + this.made + " of " + lines);
  }
  begin(now: number) { this.since = now; this.say(asks[this.step]); }
  private go(step: Step, now: number) {
    this.step = step;
    this.made = 0;
    this.helped = false;
    this.begin(now);
  }
  /** While their menu is open nobody waits for a line, and its frames are nobody's. */
  rest(now: number) { this.since = now; this.figures.rest(); }
  /** Each frame. True once the last line's ground is finished, or has had long enough. */
  update(at: Now) {
    const { now, drawing, radiusM } = at, ended = this.figures.read(at), wide = tenths(radiusM) > small;
    if (this.step === "finish") return this.figures.finished || now - this.since > finishMs;
    if (this.step === "widen") {
      if (radiusM >= wideM && !drawing) this.go("wide", now);
    } else if (ended) {
      this.since = now;
      this.helped = false;
      if (ended.released - ended.began < tooShortMs) this.say("That was quick. Take about two seconds for a line.");
      // A brush of the other size is still a true line: it counts there, not here.
      else if (ended.radius > small !== (this.step === "wide")) this.say(this.step === "wide" ? "The brush is too narrow. Hold A to make it wider." : "The brush is too wide. Hold X, on your left controller, to make it narrower.");
      else if (++this.made === lines) this.go(this.step === "wide" ? "finish" : wide ? "wide" : "widen", now);
      else this.say(this.made + " of " + lines + ".");
    }
    if (drawing) this.since = now;
    else if (now - this.since > (this.helped ? againMs : quietMs)) {
      this.say(this.helped ? asks[this.step] : helps[this.step]);
      this.helped = !this.helped;
      this.since = now;
    }
    return false;
  }
}
