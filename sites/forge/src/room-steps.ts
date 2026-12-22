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
/**
 * What the browser needs for itself in a frame: past the limit, frame time less the work. Only where frame time grows
 * with the work. Where it jumps to two refreshes and stays, that difference says nothing: null.
 */
function fixedPart(done: readonly Done[], part: Part, rate: number) {
  const past = work.map((w) => only(done, part).filter((d) => d.work === w)).filter((two) => two.length === 2 && two.every((d) => !holds(d, rate)))
    .map((two) => ({ work: two[0]!.work, ms: (two[0]!.ms + two[1]!.ms) / 2 }));
  if (past.length < 2 || past.some((p, i) => i && p.ms - past[i - 1]!.ms < (p.work - past[i - 1]!.work) / 2)) return null;
  return past.reduce((s, p) => s + p.ms - p.work, 0) / past.length;
}

export type Result = {
  rate: number;
  rateSaid: boolean;
  a: Held;
  c: Held | null;
  /** Held in B, and whether every one tried held. */
  layers: number;
  allLayers: boolean;
  fixed: number | null;
  /** The same with half the layers on: near `fixed` where page work and graphics overlap, more by the layers' time where they take turns. */
  fixedOn: number | null;
  /** The small sum over all steps: its middle, lowest and highest. Over 10% apart, the processor's speed changed. */
  sum: { middle: number; low: number; high: number; steady: boolean };
};
export function read(done: readonly Done[], rate: number, rateSaid: boolean): Result {
  const sums = done.map((d) => d.sum).sort((x, y) => x - y), middle = sums[sums.length >> 1] ?? 0, low = sums[0] ?? 0, high = sums.at(-1) ?? 0;
  const held = layersHeld(done, rate);
  return {
    rate, rateSaid, a: heldIn(done, "A", rate), c: only(done, "C").length ? heldIn(done, "C", rate) : null,
    layers: held, allLayers: held === layers.at(-1), fixed: fixedPart(done, "A", rate), fixedOn: fixedPart(done, "C", rate),
    sum: { middle, low, high, steady: high - low <= middle * 0.1 },
  };
}

const two = (n: number) => n.toFixed(2), one = (n: number) => n.toFixed(1);
const known = (n: number | null) => (n === null ? "not known" : one(n) + " ms");
const ms = (w: number | null) => (w === null ? "none" : w + " ms" + (w === work.at(-1) ? " or more" : ""));
const heldWords = (h: Held) => (h.clear ? ms(h.held) : "not clear, " + ms(h.up) + " going up and " + ms(h.down) + " going down");
/** The two that matter most, in large type, to be read out. */
export const large = (r: Result) => [
  "Page work: " + heldWords(r.a),
  r.c ? "With half the layers: " + heldWords(r.c) : "With half the layers: not measured",
];
/** The rest, small, below them. */
export const rest = (r: Result) => [
  r.fixed === null && r.fixedOn === null ? "The browser's own part: not known, frame time didn't grow with the work"
    : "The browser's own part: " + known(r.fixed) + ", with half the layers " + known(r.fixedOn),
  "Layers: " + (r.layers ? r.layers + (r.allLayers ? " or more" : "") : "not even one"),
  "Processor check: " + two(r.sum.middle) + " ms" + (r.sum.steady ? ", steady" : ", from " + two(r.sum.low) + " to " + two(r.sum.high)),
  "Counted against " + r.rate + " pictures a second" + (r.rateSaid ? "" : ", this browser doesn't say its rate") + (r.rate === 72 ? "" : ". Not 72: don't compare it with a run at 72"),
];
/** "A up · 6 ms, no layers: 72.0 a second" */
export const stepWords = (d: Done, rate: number) => d.part + " " + d.way + " · " + d.work + " ms, " + (d.layers || "no") + (d.layers === 1 ? " layer: " : " layers: ") + one(d.fps) + " a second" + (holds(d, rate) ? "" : ", missed");
