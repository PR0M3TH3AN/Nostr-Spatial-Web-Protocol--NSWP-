// "What costs what": one press, four pages, and each part of the picture taken away in turn, to learn which of them is
// worth making cheaper. What is switched stands in cost-switches.ts; here are the steps, the limits and the answers.
import { changedSince, sizeSaves, type SizePart, type SizeStep } from "./size-test.js";

/** `sums`: the pixel programs' sums in 16 bits. `solid` and `cut`: a box before the heavy wall, without and with a `discard` that never runs. */
export type Switch = "usual" | "ground" | "plants" | "both" | "sums" | "leaves" | "sea" | "bed" | "hidden" | "wall" | "solid" | "cut";
export type CostStop = { place: string; steps: readonly Switch[] };
export type CostPage = { map: "bellwater640" | "palmbay640-2"; size: 1 | .75; stops: readonly CostStop[] };
/** There and back at every place, with the usual picture at both ends, so a headset that warms up touches all alike. */
export const costPages: readonly CostPage[] = [
  { map: "bellwater640", size: 1, stops: [{ place: "fires", steps: ["usual", "ground", "plants", "both", "sums", "usual", "sums", "both", "plants", "ground", "usual"] }] },
  { map: "bellwater640", size: .75, stops: [{ place: "fires", steps: ["usual"] }] },
  { map: "bellwater640", size: 1, stops: [{ place: "fires", steps: ["usual", "hidden", "wall", "solid", "cut", "cut", "solid", "wall"] }] },
  { map: "palmbay640-2", size: 1, stops: [
    { place: "clearing", steps: ["usual", "plants", "leaves", "sums", "usual", "sums", "leaves", "plants", "usual"] },
    { place: "surf", steps: ["usual", "sea", "bed", "bed", "sea", "usual"] },
  ] },
];
const boxes: readonly Switch[] = ["wall", "solid", "cut"];
/** Seconds counted in a step. */
export const costS = (what: Switch) => (boxes.includes(what) ? 6 : 10);

/** How many seconds of a page show nothing but one color to both eyes, each step with the second it settles. Somebody who isn't told takes the headset off. */
export const goneS = (page: CostPage) => page.stops.flatMap((s) => s.steps).filter((what) => what === "hidden" || boxes.includes(what)).reduce((n, what) => n + costS(what) + 1, 0);

/** `out`: the switch wasn't in place all the time, so the step says nothing. */
export type CostStep = SizeStep & { what: Switch; out?: true };
export type CostPart = Omit<SizePart, "steps"> & { shadows: boolean; steps: CostStep[] };

const planned = (page: CostPage) => page.stops.flatMap((s) => s.steps.map((what) => s.place + " " + what)).join();
/** The parts before this one, as the page before handed them over, or nothing where it isn't that. */
export function costsBefore(kept: unknown): CostPart[] {
  const parts = Array.isArray(kept) ? (kept as CostPart[]) : [];
  return parts.length < costPages.length && parts.every((p, i) => !!p?.drawn && !!p.visit && Array.isArray(p.steps) && p.steps.map((s) => s?.place + " " + s?.what).join() === planned(costPages[i]!)) ? parts : [];
}
/** What changed since the first part, in words. The last page is another map. */
export const costsChanged = (before: readonly CostPart[], now: CostPart) =>
  before[0] && before[0].shadows !== now.shadows ? "the sun's shadows changed" : changedSince(before as unknown as SizePart[], { ...now, map: costPages[before.length]?.map === costPages[0]!.map ? now.map : before[0]?.map ?? now.map } as SizePart);

/** Set before any run on a headset (Performance, 24 December), and not moved afterwards. Percent, or ms at `clock`. */
const clock = 545, usualsApart = 5, trianglesApart = 10, readings = 8, boxReadings = 5;
const needs = { ground: 15, plants: 12, clearing: 20, sums: 8, noSums: 4, bed: 1, hidden: 3, wall: 5, box: 50, alike: 10 } as const;

/** Graphics work, as ms at the clock a Quest 3S runs at under load: with less to do a headset slows its chip, and time alone hides that. */
const work = (s: CostStep) => (s.gpuMs! * s.MHz!) / clock;
/** Percent of `whole`, without the last digits that would miss a limit met exactly. */
const share = (part: number, whole: number) => Math.round((part * 1e8) / whole) / 1e6;
const mean = (n: readonly number[]) => n.reduce((a, b) => a + b, 0) / n.length;
const spread = (n: readonly number[]) => share(Math.max(...n) - Math.min(...n), Math.max(...n));
const at = (part: CostPart, place: string, what: Switch) => part.steps.filter((s) => s.place === place && s.what === what);

/** What spoils a place, in words, or nothing. */
function spoiled(part: CostPart, place: string) {
  const { drawn: d } = part, here = part.steps.filter((s) => s.place === place), usual = at(part, place, "usual");
  // A figure that changed during a page comes as "not known".
  if (d.width === null || d.height === null) return "the picture's size changed or isn't known";
  if (d.samples === null) return "the edge smoothing changed or isn't known";
  if (d.route === null) return "the way to the screen changed or isn't known";
  if (here.some((s) => s.out)) return "a switch wasn't in place all the time";
  if (here.some((s) => s.gpuMs === null || !s.MHz)) return "the graphics time or clock isn't known";
  if (here.some((s) => (s.seconds ?? 0) < (boxes.includes(s.what) ? boxReadings : readings))) return "too few readings";
  if (spread(usual.map(work)) > usualsApart) return "the usual pictures differ by " + Math.round(spread(usual.map(work))) + "%";
  return spread(usual.map((s) => s.triangles)) > trianglesApart ? "the usual pictures don't show the same" : "";
}
export type Saved = { each: number[]; ms: number; percent: number };
/** What a switch saves at a place against the middle of its usual steps, or why it can't be told. `each` is percent. */
export function costSaves(part: CostPart | undefined, place: string, what: Switch): Saved | string {
  if (!part) return "it wasn't measured";
  const why = spoiled(part, place), usual = mean(at(part, place, "usual").map(work)), steps = at(part, place, what).map(work);
  return why || { each: steps.map((w) => share(usual - w, usual)), ms: usual - mean(steps), percent: share(usual - mean(steps), usual) };
}

export type Answer = { says: "yes" | "no" | "later" | "none"; line: string };
const no = (what: string, why: string): Answer => ({ says: "none", line: what + ": no answer, " + why });
/** Yes only if both steps reach it, no if both miss it. */
const both = (n: readonly number[], reached: (x: number) => boolean) => (n.every(reached) ? "yes" : n.some(reached) ? "none" : "no");
const amount = (s: Saved) => s.ms.toFixed(1) + " ms, " + s.percent.toFixed(0) + "%";
const divided = " · its two steps disagree, so no answer";

function plain(what: string, saved: Saved | string, reached: (x: number) => boolean): Answer {
  if (typeof saved === "string") return no(what, saved);
  const says = both(saved.each, reached);
  return { says, line: what + ": " + amount(saved) + (says === "yes" ? " · worth it" : says === "no" ? " · too little" : divided) };
}
/** Percent of the wall that each box hides from the graphics chip. */
export function boxSaves(part: CostPart | undefined): { wall: number; solid: number[]; cut: number[] } | string {
  if (!part) return "it wasn't measured";
  const why = spoiled(part, "fires");
  if (why) return why;
  const [empty] = at(part, "fires", "hidden").map(work), walls = at(part, "fires", "wall").map(work), wall = mean(walls) - empty!;
  if (wall < needs.wall) return "the wall took only " + wall.toFixed(1) + " ms";
  if (spread(walls) > usualsApart) return "the two walls differ by " + Math.round(spread(walls)) + "%";
  const hides = (what: Switch) => at(part, "fires", what).map((s) => share(mean(walls) - work(s), wall));
  return { wall, solid: hides("solid"), cut: hides("cut") };
}

/** Every question of the test, each with its answer in a line. */
export function costAnswers(parts: readonly CostPart[]) {
  const [first, small, third, bay] = parts, percent = (least: number) => (x: number) => x >= least;
  const answers: Record<"size" | "ground" | "plants" | "clearing" | "leaves" | "sums" | "bed" | "hidden" | "box", Answer> & { both?: Answer; sea?: Answer } = {} as never;
  // The picture's size has a test of its own, and its rules hold here too: the last usual picture of page one, and pages two and three.
  const page = (p: CostPart | undefined): SizePart => ({ ...p!, steps: p ? at(p, "fires", "usual").slice(-1) : [] });
  // A switch that wasn't in place spoils its place here as everywhere, on any of the three pages.
  const out = [first, small, third].some((p) => p?.steps.some((s) => s.place === "fires" && s.out));
  const saved = out ? "a switch wasn't in place all the time" : first && small && third ? sizeSaves([page(first), page(small), page(third)], "fires") : "it wasn't measured";
  answers.size = typeof saved === "string" ? no("Smaller picture, fires", saved)
    : { says: saved >= 25 ? "yes" : saved < 10 ? "no" : "later", line: "Smaller picture, fires: " + saved.toFixed(0) + "% · " + (saved >= 25 ? "mostly pixels" : saved < 10 ? "not the pixels" : "partly pixels") };
  answers.ground = plain("Ground's finish, fires", costSaves(first, "fires", "ground"), percent(needs.ground));
  answers.plants = plain("Plants, fires", costSaves(first, "fires", "plants"), percent(needs.plants));
  const left = costSaves(first, "fires", "both");
  answers.both = typeof left === "string" ? no("Without either, fires", left) : { says: "none", line: "Without either, fires: " + amount(left) + " less" };
  const plants = costSaves(bay, "clearing", "plants"), leaves = costSaves(bay, "clearing", "leaves");
  answers.clearing = plain("Plants, clearing", plants, percent(needs.clearing));
  answers.leaves = typeof leaves === "string" || typeof plants === "string" ? no("Light on leaves, clearing", String(typeof leaves === "string" ? leaves : plants))
    // Half of next to nothing is no measure.
    : plants.percent <= usualsApart ? no("Light on leaves, clearing", "the plants cost too little there")
    : plain("Light on leaves, clearing", leaves, (x) => x > plants.percent / 2);
  const sums = [costSaves(first, "fires", "sums"), costSaves(bay, "clearing", "sums")], told = sums.filter((s): s is Saved => typeof s !== "string");
  const yes = told.some((s) => s.each.every(percent(needs.sums))), never = told.length === 2 && told.every((s) => s.each.every((x) => x < needs.noSums));
  answers.sums = !yes && told.length < 2 ? no("16-bit sums", String(sums.find((s) => typeof s === "string")))
    : { says: yes ? "yes" : never ? "no" : "later", line: "16-bit sums: " + ["fires", "clearing"].map((p, i) => p + " " + (typeof sums[i] === "string" ? "not known" : amount(sums[i] as Saved))).join(" · ") + (yes ? " · worth it" : never ? " · too little" : " · not now") };
  const bed = costSaves(bay, "surf", "bed"), sea = costSaves(bay, "surf", "sea");
  answers.bed = typeof bed === "string" ? no("Ground under the sea, surf", bed)
    : plain("Ground under the sea, surf", bed, (x) => share((x * bed.ms) / bed.percent, 100) >= needs.bed);
  answers.sea = typeof sea === "string" ? no("Sea, surf", sea) : { says: "none", line: "Sea, surf: " + amount(sea) };
  const why = third ? spoiled(third, "fires") : "it wasn't measured";
  if (why) answers.hidden = no("Nothing drawn", why);
  else {
    const left = work(at(third!, "fires", "hidden")[0]!);
    answers.hidden = { says: left >= needs.hidden ? "yes" : "no", line: "Nothing drawn: " + left.toFixed(1) + " ms left" + (left >= needs.hidden ? " · worth finding" : " · little") };
  }
  const box = boxSaves(third);
  if (typeof box === "string") answers.box = no("Box before a wall", box);
  else {
    const [solid, cut] = [mean(box.solid), mean(box.cut)];
    const says = box.solid.every(percent(needs.box)) && box.cut.every((x) => x <= solid / 2) ? "yes" : Math.abs(solid - cut) <= needs.alike ? "no" : "none";
    answers.box = { says, line: "Box before a wall: hides " + solid.toFixed(0) + "%, with holes possible " + cut.toFixed(0) + "%" + (says === "yes" ? " · discard is dear" : says === "no" ? " · discard is free" : " · no clear answer") };
  }
  return answers;
}
const order = ["size", "ground", "plants", "both", "clearing", "leaves", "sums", "sea", "bed", "hidden", "box"] as const;
export const costLines = (parts: readonly CostPart[]) => { const all = costAnswers(parts); return order.map((k) => all[k]!.line); };
/** How far apart, in percent of the graphics work, the usual pictures of a place may lie before the run is called uneven. */
const uneven = 3;
/** The usual picture is the control: where it doesn't stay the same, the run is worth another try. */
export function costUneven(parts: readonly CostPart[]) {
  const places = [[parts[0], "fires"], [parts[3], "clearing"], [parts[3], "surf"]] as const;
  return places.some(([p, place]) => { const all = p ? at(p, place, "usual") : []; return all.length > 1 && all.every((s) => s.gpuMs !== null && !!s.MHz) && spread(all.map(work)) > uneven; })
    ? "This run was uneven, please try it once more." : "";
}
/** The answer in one line. */
export function costVerdict(parts: readonly CostPart[]) {
  const all = costAnswers(parts), names = { ground: "the ground's finish", plants: "plants at Bellwater", clearing: "plants in Palm Bay", leaves: "light on leaves", sums: "16-bit sums", bed: "the ground under the sea", hidden: "a fixed cost", box: "discard" } as const;
  const keys = Object.keys(names) as (keyof typeof names)[], worth = keys.filter((k) => all[k].says === "yes"), open = keys.filter((k) => all[k].says === "none");
  return (costUneven(parts) && costUneven(parts) + " ") + (worth.length ? "Worth making cheaper: " + worth.map((k) => names[k]).join(", ") + "." : "Nothing reached its limit.") + (open.length ? " No answer for " + open.map((k) => names[k]).join(", ") + "." : "");
}
/** As it would be sent: each page's picture, then every step in the order above. Nothing where a step is missing or no graphics were timed. */
export function costSent(parts: readonly CostPart[]) {
  if (parts.length !== costPages.length || parts.some((p) => !p.timed)) return null;
  const steps = parts.flatMap((p) => p.steps);
  if (steps.length !== 35 || steps.some((s) => s.frames < 20 || s.frames > 500 * costS(s.what) || s.calls < 0 || s.triangles < 0) || steps.every((s) => s.gpuMs === null)) return null;
  return {
    costPages: parts.map(({ drawn: d, overlap, shadows }) => [d.width, d.height, d.samples, d.route, d.resolve ?? null, overlap, shadows] as const),
    costSteps: steps.map((s) => [s.frames, s.gpuMs === null || !s.seconds ? null : Math.round(s.gpuMs * 100), s.MHz === null ? null : Math.round(s.MHz), Math.min(costS(s.what), s.seconds ?? 0), s.calls, s.triangles, s.out ? 0 : 1] as const),
  };
}
