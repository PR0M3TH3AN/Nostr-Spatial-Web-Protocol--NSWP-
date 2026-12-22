// "Empty room": how much two browsers can carry beside an almost empty page before they fall below the headset's own
// rate. The steps, and what may be read from them. No page and no headset in here.

/** A: page work alone. B: see-through layers alone. C: page work again, on top of half the layers B held. */
export type Part = "A" | "B" | "C";
export type Step = { part: Part; way: "up" | "down"; /** ms of page work in every frame */ work: number; layers: number };
/** `ms`: a frame, on average over the counted time. `sum`: the small fixed sum, on average. */
export type Done = Step & { fps: number; ms: number; sum: number };

export const work = [0, 3, 6, 9, 12, 15, 18] as const;
/** What a layer costs isn't known on a headset yet, so the steps widen: they reach the limit whatever it is, no more than a quarter apart from four on. */
export const layers = [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 16, 20, 24, 28, 32, 40, 48, 60, 72] as const;
export const settleMs = 1000, countMs = 2000;
/** The share of the headset's rate that counts as holding it: 70 of 72. */
export const share = 0.97;

export const holds = (d: Pick<Done, "fps">, rate: number) => d.fps >= rate * share;
const upDown = (part: Part, on: number): Step[] => [
  ...work.map((w) => ({ part, way: "up" as const, work: w, layers: on })),
  ...[...work].reverse().map((w) => ({ part, way: "down" as const, work: w, layers: on })),
];
const only = (done: readonly Done[], part: Part) => done.filter((d) => d.part === part);
/** The most layers that held, 0 for none. */
export const layersHeld = (done: readonly Done[], rate: number) => Math.max(0, ...only(done, "B").filter((d) => holds(d, rate)).map((d) => d.layers));

/** The next step, by what has come out so far. Null at the end. */
export function nextStep(done: readonly Done[], rate: number): Step | null {
  const a = only(done, "A").length, b = only(done, "B"), c = only(done, "C").length;
  if (a < work.length * 2) return upDown("A", 0)[a]!;
  const missed = b.length >= 2 && b.slice(-2).every((d) => !holds(d, rate));
  if (!c && !missed && b.length < layers.length) return { part: "B", way: "up", work: 0, layers: layers[b.length]! };
  const held = layersHeld(done, rate);
  // Without one layer held there is no half of them, and C would only be A again.
  return held && c < work.length * 2 ? upDown("C", Math.max(1, Math.round(held / 2)))[c]! : null;
}

/** The rate to count against: the session's own, unless pictures plainly come faster. `said`: the browser gave it. */
export function rateOf(said: number | null | undefined, measured: number) {
  if (said && measured <= said * 1.05) return { rate: Math.round(said), said: true };
  const rate = [72, 80, 90, 120].find((r) => measured <= r * 1.05) ?? Math.round(measured);
  return { rate, said: false };
}

/** Page work held: `held` both ways; clear when up and down are at most one step apart. Null: not even with nothing added. */
export type Held = { held: number | null; up: number | null; down: number | null; clear: boolean };
function heldIn(done: readonly Done[], part: Part, rate: number): Held {
  const ok = only(done, part).filter((d) => holds(d, rate)), most = (ds: number[]) => (ds.length ? Math.max(...ds) : null);
  const up = ok.filter((d) => d.way === "up").map((d) => d.work), down = ok.filter((d) => d.way === "down").map((d) => d.work);
  const place = (w: number | null) => (w === null ? -1 : work.indexOf(w as (typeof work)[number]));
  return { held: most(up.filter((w) => down.includes(w))), up: most(up), down: most(down), clear: Math.abs(place(most(up)) - place(most(down))) <= 1 };
}
/** What the browser needs for itself in a frame, and the small sum in the steps that says so. */
type Own = { ms: number | null; sum: number };
/**
 * Past the limit, frame time less the work. Only where frame time grows with the work, by at least half as much from the
 * first missed step to the last. Where it jumps to two refreshes and stays, that difference says nothing: null.
 */
function ownPart(done: readonly Done[], part: Part, rate: number): Own {
  const mine = only(done, part), missed = work.flatMap((w) => {
    const two = mine.filter((d) => d.work === w);
    return two.length === 2 && two.every((d) => !holds(d, rate)) ? [{ work: w, ms: mean(two.map((d) => d.ms)), sum: mean(two.map((d) => d.sum)) }] : [];
  });
  const first = missed[0], last = missed.at(-1);
  if (!first || !last || first === last || last.ms - first.ms < (last.work - first.work) / 2) return { ms: null, sum: mean(mine.map((d) => d.sum)) };
  return { ms: mean(missed.map((p) => p.ms - p.work)), sum: mean(missed.map((p) => p.sum)) };
}
const mean = (n: number[]) => (n.length ? n.reduce((a, b) => a + b, 0) / n.length : 0);

/** Whether page work and graphics overlap or take turns. `share`: of the time that turns would add, how much came. */
export type Kind = { kind: "overlap" | "turns" | "unclear" | "light" | "full"; share: number | null };
export type Result = {
  rate: number;
  rateSaid: boolean;
  a: Held;
  c: Held | null;
  /** Held in B, whether every one tried held, and how many C had. */
  layers: number;
  allLayers: boolean;
  layersOn: number;
  own: Own;
  /** With C's layers on: near `own` where page work and graphics overlap, more by the layers' time where they take turns. */
  ownOn: Own | null;
  /** The small sum is alike in the steps both own parts come from: the processor ran at one speed. */
  steady: boolean;
  kind: Kind;
};
/** Set before any run on a headset (Performance, 22 December). */
const overlap = 0.3, turns = 0.7, uneven = 1.2;
function kindOf(r: Omit<Result, "kind">): Kind {
  const unclear: Kind = { kind: "unclear", share: null };
  // Where every layer tried held, half of them needn't fill half a frame, and nothing can be read from what they add.
  if (r.allLayers) return { kind: "light", share: null };
  if (!r.c || !r.ownOn || !r.steady) return unclear;
  if (r.own.ms !== null && r.ownOn.ms !== null) {
    // In turns, C's layers take their share of what the browser had free. Under 1 ms of that is lost in the unevenness.
    const due = (r.layersOn / r.layers) * (1000 / r.rate - r.own.ms);
    if (due < 1) return { kind: "full", share: null };
    const share = (r.ownOn.ms - r.own.ms) / due;
    return { kind: share <= overlap ? "overlap" : share >= turns ? "turns" : "unclear", share };
  }
  // Only the steps are left. One step down can be either.
  if (!r.a.clear || !r.c.clear || r.a.held === null) return unclear;
  const drop = work.indexOf(r.a.held as (typeof work)[number]) - (r.c.held === null ? -1 : work.indexOf(r.c.held as (typeof work)[number]));
  return { kind: drop <= 0 ? "overlap" : drop >= 2 ? "turns" : "unclear", share: null };
}
export function read(done: readonly Done[], rate: number, rateSaid: boolean): Result {
  const held = layersHeld(done, rate), c = only(done, "C"), own = ownPart(done, "A", rate), ownOn = c.length ? ownPart(done, "C", rate) : null;
  const r = {
    rate, rateSaid, a: heldIn(done, "A", rate), c: c.length ? heldIn(done, "C", rate) : null,
    layers: held, allLayers: held === layers.at(-1), layersOn: c[0]?.layers ?? 0, own, ownOn,
    steady: !ownOn || Math.max(own.sum, ownOn.sum) <= Math.min(own.sum, ownOn.sum) * uneven,
  };
  return { ...r, kind: kindOf(r) };
}

const two = (n: number) => n.toFixed(2), one = (n: number) => n.toFixed(1);
const known = (n: number | null | undefined, unit = "") => (n == null ? "not known" : one(n) + unit);
const ms = (w: number | null, unit = "") => (w === null ? "none" : w + unit + (w === work.at(-1) ? " or more" : ""));
const heldWords = (h: Held | null, unit = "") => (!h ? "not measured" : h.clear ? ms(h.held, unit) : "not clear (" + ms(h.up) + " going up, " + ms(h.down) + " going down)");
/** The two that matter most, in large type, to be read out. What decides comes first. */
export function large(r: Result) {
  const held = "Page work held: " + heldWords(r.a, " ms") + ", with layers " + heldWords(r.c), on = r.ownOn?.ms ?? null;
  if (r.own.ms === null && on === null) return [held, "Own part: not known"];
  const own = "Own part: " + known(r.own.ms, " ms") + ", with layers " + (r.ownOn ? known(on) : "not measured");
  return r.own.ms !== null && on !== null ? [own, held] : [held, own];
}
const kinds = { overlap: "Page work and graphics overlap", turns: "Page work and graphics take turns", unclear: "Not clear whether page work and graphics overlap",
  // Another run would say the same of these two.
  light: "The layers were too light to tell whether page work and graphics overlap.", full: "This browser had too little time left to tell whether page work and graphics overlap.",
};
/** The rest, small, below them. */
export const rest = (r: Result) => [
  kinds[r.kind.kind] + (r.kind.share === null ? "" : " (share " + two(r.kind.share) + ")") + (r.kind.kind === "unclear" ? ". Run it again." : ""),
  "Layers: " + (r.layers ? r.layers + (r.allLayers ? " or more" : "") + " held, " + r.layersOn + " used with page work" : "not even one held"),
  "Processor check: " + two(r.own.sum) + " ms" + (r.ownOn ? ", with layers " + two(r.ownOn.sum) : "") + (r.steady ? "" : ". Too far apart: its speed changed"),
  "Counted against " + r.rate + " pictures a second" + (r.rateSaid ? "" : ", this browser doesn't say its rate") + (r.rate === 72 ? "" : ". Not 72: don't compare it with a run at 72"),
];
/** "A up · 6 ms, no layers: 72.0 a second" */
export const stepWords = (d: Done, rate: number) => d.part + " " + d.way + " · " + d.work + " ms, " + (d.layers || "no") + (d.layers === 1 ? " layer: " : " layers: ") + one(d.fps) + " a second" + (holds(d, rate) ? "" : ", missed");
