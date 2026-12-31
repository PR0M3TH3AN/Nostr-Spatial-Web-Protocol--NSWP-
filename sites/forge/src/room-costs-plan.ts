declare const __x10Try: boolean;
// "What this room costs": in which order the parts of a room are taken away, and what the figures say. No page and no room in
// here (room-costs.ts runs it, room-costs-switches.ts takes the parts away).

import type { TurnDrawn } from "./drawn-by.js";

/** What can be away, by the names that BitPulse knows. It turns away a piece with any other name. */
export const parts = {
  plants: "Plants", land: "Land", water: "Water",
  grain: "Fine grain", joints: "Holes and brick joints", relief: "Relief shading", damage: "Wall damage", reflections: "Wet floor and glaze",
  "window-light": "Window light", "tube-light": "Tube light", spotlight: "Spotlight", dust: "Dust",
  marks: "Painted marks", "contact-shadows": "Contact shadows", furniture: "Furniture and the rifle, without their shadows", "small-pieces": "Pipes and other small pieces", outside: "Land, sky and plants",
  "close-up": "All close-up detail", evening: "All of the evening", nothing: "Everything drawn",
} as const;
if (typeof __x10Try !== "undefined" && __x10Try) Object.assign(parts,{plain:"Materials and lighting","side-pictures":"Other views","walls-once":"Visible walls"});
export type Part = keyof typeof parts | "plain" | "side-pictures" | "walls-once";
export type Away = Part | "full";
/** One turn: what was away, and what the page counted. `gpuMs` and `MHz` only where a browser tells them. */
export type CostTurn<N extends string = Away> = {
  name: N; frames: number; seconds: number; longestMs: number; gpuMs: number | null; MHz: number | null; readings: number;
  cpuMs: number | null; draws: number | null; triangles: number | null; programs: number | null;
  /** Per-turn picture diagnostics for Compare softer edges. */ drawn?: TurnDrawn;
};

/** Each part twice, there and back, so that a headset that warms up touches all alike. */
export const thereAndBack = (each: readonly Part[]): Part[] => [...each, ...[...each].reverse()];
const between = 4;
/**
 * The turns of a run: the full room first, after every four parts and last. Also between two turns alike, where the way back begins:
 * with nothing drawn, two in a row would be dark for so long that it looks like a crash. Nothing to measure is no run.
 */
export function turnsOf(sequence: readonly Part[]): Away[] {
  if (!sequence.length) return [];
  const all: Away[] = ["full"];
  let since = 0;
  sequence.forEach((part, i) => {
    all.push(part);
    if (++since === between || i === sequence.length - 1 || sequence[i + 1] === part) { all.push("full"); since = 0; }
  });
  return all;
}
/** How many of the first `n` turns stand between two full rooms: only those say something. */
export function closedAt(order: readonly Away[], n: number) {
  let at = Math.min(n, order.length);
  while (at > 0 && order[at - 1] !== "full") at--;
  return at > 1 ? at : 0;
}
/** The parts that are still to be measured after so many closed turns. */
export const leftAfter = (order: readonly Away[], closed: number) => order.slice(closed).filter((name): name is Part => name !== "full");

/** BitPulse's own measure: graphics time at the clock a Quest 3S runs at under load, so that runs of a faster and a slower headset compare. */
const clock = 545, unevenPct = 5;
const mean = (n: readonly number[]) => n.reduce((a, b) => a + b, 0) / n.length;
const frameMs = (t: CostTurn) => (1000 * t.seconds) / t.frames;
export type Measure = "graphics" | "frame";
const middle = (n: readonly number[]) => { const by = [...n].sort((a, b) => a - b), half = by.length >> 1; return by.length % 2 ? by[half] : (by[half - 1] + by[half]) / 2; };
type Of = (t: CostTurn) => number;
/**
 * Graphics work where every turn has it, else the time from picture to picture: one measure for each go. All its turns share the
 * middle of their clocks, as BitPulse counts it. A turn's own reading can jump while its graphics time stands still, and would bend the list.
 */
function measureOf(runs: readonly (readonly CostTurn[])[]): { by: Measure; of: Of[]; /** Each turn at its own clock instead. */ own?: Of[] } {
  const all = runs.flat();
  if (!all.length || all.some((t) => t.gpuMs === null)) return { by: "frame", of: runs.map(() => frameMs) };
  const clocks = runs.map((turns) => turns.flatMap((t) => t.MHz || [])), told = runs.every((turns, i) => !turns.length || clocks[i].length);
  return { by: "graphics", of: clocks.map((c) => { const at = told && c.length ? middle(c) / clock : 1; return (t) => t.gpuMs! * at; }),
    ...(all.every((t) => t.MHz) && { own: runs.map(() => (t: CostTurn) => (t.gpuMs! * t.MHz!) / clock) }) };
}
export type Cost = { part: Part; ms: number; percent: number };
export type Said = { by: Measure; costs: Cost[]; uneven: boolean; /** Uneven only because the headset itself ran faster and slower. */ speed: boolean; holds: "graphics" | "processor" | "nothing" };

/** What each part costs, the dearest first: every one against the nearest full room before it and the one after. A run that went on after a stop is another list of turns. */
export function whatItCosts(runs: readonly (readonly CostTurn[])[], hz: number | null): Said {
  const all = runs.flat(), { by, of, own } = measureOf(runs), { costs, uneven } = sums(runs, of);
  return { by, costs, uneven, speed: uneven && !!own && !sums(runs, own).uneven, holds: whatHolds(all, all.filter((t) => t.name === "full"), hz) };
}
function sums(runs: readonly (readonly CostTurn[])[], measures: readonly Of[]) {
  const each = new Map<Part, { ms: number; base: number; apart: number }[]>();
  runs.forEach((turns, run) => turns.forEach((turn, i) => {
    const of = measures[run];
    if (turn.name === "full") return;
    const beside = [turns.slice(0, i).reverse(), turns.slice(i + 1)].flatMap((side) => side.find((t) => t.name === "full") ?? []);
    if (!beside.length) return;
    const around = beside.map(of), base = mean(around);
    each.set(turn.name, [...(each.get(turn.name) ?? []), { ms: base - of(turn), base, apart: (100 * (Math.max(...around) - Math.min(...around))) / base }]);
  }));
  const costs = [...each].map(([part, found]): Cost => ({ part, ms: mean(found.map((f) => f.ms)), percent: (100 * mean(found.map((f) => f.ms))) / mean(found.map((f) => f.base)) }));
  costs.sort((a, b) => b.ms - a.ms);
  // A headset that warms up slows every turn alike, and each part is held against the full rooms beside it. What counts is
  // whether the dearest came out the same there and back; measured once, whether the full rooms beside it did.
  const unsure = (part: Part) => {
    const found = each.get(part)!, shares = found.map((f) => (100 * f.ms) / f.base);
    return (found.length > 1 ? Math.max(...shares) - Math.min(...shares) : found[0].apart) > unevenPct;
  };
  return { costs, uneven: costs.filter((c) => c.part !== "nothing").slice(0, 3).some((c) => unsure(c.part)) };
}
function whatHolds(all: readonly CostTurn[], full: readonly CostTurn[], hz: number | null): Said["holds"] {
  const due = 1000 / (hz || 60);
  if (!full.length || mean(full.map(frameMs)) <= due * 1.03) return "nothing";
  const cpu = full.flatMap((t) => t.cpuMs ?? []), gpu = full.flatMap((t) => t.gpuMs ?? []);
  if (cpu.length && gpu.length) return mean(gpu) >= mean(cpu) ? "graphics" : "processor";
  // Late with nothing to draw, it isn't the drawing.
  const empty = all.filter((t) => t.name === "nothing");
  return empty.length && mean(empty.map(frameMs)) > due * 1.1 ? "processor" : "graphics";
}
const holds: Record<Said["holds"], string> = {
  graphics: "The graphics chip is what's slow here.", processor: "The processor is what's slow here.", nothing: "Nothing is slow here: it keeps up with the screen.",
};
/** What stands in the menu: a line for each part, and one sentence on what holds it back. */
export function costLines(said: Said) {
  return {
    list: said.costs.map((c) => `${(parts as Record<Part,string>)[c.part]} · ${Math.max(0, c.ms).toFixed(1)} ms · ${Math.max(0, Math.round(c.percent))}%`),
    ends: [holds[said.holds], ...(said.uneven ? [UNEVEN] : []), ...(said.speed ? ["The headset's speed may have changed during the run."] : []), ...(said.by === "frame" ? ["This browser doesn't tell graphics time, so this is the time from one picture to the next. A screen's own rate can hide small costs."] : [])],
  };
}

const UNEVEN = "This run was uneven, please try it once more.";
/** The one line at the end of a run. An uneven run names no dearest part: the same picture took very different times. */
export const doneSays = (list: string[], ends: string[], nothing: string) => {
  if (ends.includes(UNEVEN)) return "Done. " + UNEVEN;
  const dearest = list.find((l) => !l.startsWith(nothing)) ?? list[0];
  return "Done. " + (dearest ? "Dearest here: " + dearest + ". " : "") + ends[0];
};
