// "Smaller picture": how much of the graphics work is spent on pixels? Three heavy views of Bellwater, at full size, at
// three quarters of the width and height (44% fewer pixels), and at full size again. A headset can't change its picture's
// size while it runs, so each part is a page of its own and hands its figures to the next (carried-test.ts).
import type { Drawn, Visit } from "./speed-report.js";

/** Of the speed test's nine: the views whose graphics take longest in BitBrowser. The fires decide. */
export const sizeViews = ["fires", "falls", "return"] as const;
/** Each part's share of the full width and height. There and back, so a headset that warms up touches both alike. */
export const sizes = [1, .75, 1] as const;
/** Seconds counted in a view. */
export const sizeS = 10;
/** Set before any run on a headset (Performance, 23 December), and not moved afterwards. */
const mostly = 25, hardly = 10, fullsApart = 5, trianglesApart = 10, readings = 8, full = [1680, 1760] as const, sizeOff = 1;

export type SizeStep = {
  place: string; frames: number;
  /** What the middle frame drew. It moves a little with the wearer's head. */
  calls: number; triangles: number;
  gpuMs: number | null; MHz: number | null;
  /** One-second readings the browser's figures come from. */
  seconds: number | null;
};
/** One page's share of the test, and what must be the same on all three. */
export type SizePart = {
  build: string; map: string; session: string; level: number; reach: number | null;
  timed: boolean; drawn: Drawn; visit: Visit;
  /** The browser's switch for overlapped frames. Null is "not known", never "off". */
  overlap: boolean | null;
  steps: SizeStep[];
};
/** The parts before this one, as the page before handed them over, or nothing where it isn't that. */
export function partsBefore(kept: unknown): SizePart[] {
  const parts = Array.isArray(kept) ? (kept as SizePart[]) : [];
  return parts.length < sizes.length && parts.every((p) => p?.steps?.length === sizeViews.length && !!p.drawn && !!p.visit) ? parts : [];
}
/** What changed since the first part, in words, or nothing. Then the three can't be compared, and the test ends. */
export function changedSince([first]: readonly SizePart[], now: SizePart) {
  if (!first) return "";
  return first.build !== now.build ? "Forge was updated" : first.map !== now.map ? "the map changed" : first.session !== now.session ? "the headset changed"
    : first.level !== now.level || first.reach !== now.reach ? "the detail changed"
    : first.visit.foveationAsked !== now.visit.foveationAsked ? "the softer edges of view changed" : first.visit.tileSmoothing !== now.visit.tileSmoothing ? "the quick edge smoothing changed"
    // Not known in one part is no change.
    : first.drawn.backend && now.drawn.backend && first.drawn.backend !== now.drawn.backend ? "the way the browser draws changed" : "";
}

type XR = { isPresenting: boolean; setFramebufferScaleFactor(by: number): void; addEventListener(what: "sessionend", then: () => void): void };
let small: XR | undefined, ending = false;
/** Whether this page draws the smaller picture, or will as VR starts. No other test may run on it. */
export const drawsSmall = () => !!small;
/** For part two's page, before VR starts. */
export function drawSmall(xr: XR) {
  small = xr;
  ending = false;
  xr.setFramebufferScaleFactor(sizes[1]);
}
/** Every ending comes here. A running headset keeps its size, so there the full one waits until VR ends. */
export function drawFull() {
  const xr = small;
  if (!xr || ending) return;
  const back = () => { xr.setFramebufferScaleFactor(1); small = undefined; ending = false; };
  if (!xr.isPresenting) return back();
  ending = true;
  xr.addEventListener("sessionend", () => { if (ending) back(); });
}

const hundredths = (s: SizeStep) => (s.gpuMs === null || !s.seconds ? null : Math.round(s.gpuMs * 100));
/** For the report: nine steps, the three views of each part, or nothing where one is missing or no graphics were timed. */
export function sizeSent(parts: readonly SizePart[]) {
  if (parts.length !== sizes.length || parts.some((p) => !p.timed || changedSince(parts, p))) return null;
  const steps = parts.flatMap((p) => p.steps);
  if (steps.length !== 9 || steps.some((s) => s.frames < 20 || s.frames > 500 * sizeS || s.calls < 1 || s.triangles < 1) || steps.every((s) => hundredths(s) === null)) return null;
  return {
    parts: parts.map(({ drawn: d, overlap }): [number | null, number | null, 1 | 2 | 4 | null, Drawn["route"], boolean | null] => [d.width, d.height, d.samples, d.route, overlap]),
    sizeSteps: steps.map((s): [number, number | null, number | null, number, number, number] => [s.frames, hundredths(s), s.MHz, Math.min(sizeS, s.seconds ?? 0), s.calls, s.triangles]),
  };
}

const near = (a: number | null, b: number) => a !== null && Math.abs(a - b) * 100 <= sizeOff * b;
/** What spoils all three views alike, in words. */
function spoiled(parts: readonly SizePart[]) {
  const [first, middle, last] = parts.map((p) => p.drawn), all = [first, middle, last];
  if ([first, last].some((d) => d.width !== full[0] || d.height !== full[1])) return "a full picture wasn't " + full.join(" × ");
  if (!near(middle.width, full[0] * sizes[1]) || !near(middle.height, full[1] * sizes[1])) return "the middle picture wasn't three quarters of the full one";
  for (const [what, key] of [["edge smoothing", "samples"], ["way to the screen", "route"]] as const) {
    if (all.some((d) => d[key] === null)) return "the " + what + " isn't known";
    if (all.some((d) => d[key] !== first[key])) return "the " + what + " changed";
  }
  return parts.some((p) => p.overlap !== parts[0].overlap) ? "overlapped frames changed, or weren't known in every part" : "";
}
/** Percent of the graphics work the smaller picture saves in a view, or why it can't be told. Work is time by clock: with less to do, a headset slows its chip. */
export function sizeSaves(parts: readonly SizePart[], place: string): number | string {
  const why = spoiled(parts), s = parts.map((p) => p.steps.find((x) => x.place === place));
  if (why) return why;
  if (s.some((x) => !x || hundredths(x) === null || !x.MHz)) return "the graphics time or clock isn't known";
  const [a, b, c] = s.map((x) => hundredths(x!)! * x!.MHz!), fulls = (a + c) / 2, triangles = s.map((x) => x!.triangles);
  if (s.some((x) => x!.seconds! < readings)) return "too few readings";
  if ((Math.max(...triangles) - Math.min(...triangles)) * 100 > trianglesApart * Math.max(...triangles)) return "more than the picture's size changed";
  if (Math.abs(a - c) * 100 > fullsApart * fulls) return "the two full pictures differ by " + Math.round((Math.abs(a - c) * 100) / fulls) + "%";
  return 100 - (b * 100) / fulls;
}
const words = (saved: number) => Math.abs(saved).toFixed(0) + "% " + (saved < 0 ? "more" : "less") + " graphics work";
/** The answer in one line. The fires decide; the other two stand beside it. */
export function sizeVerdict(parts: readonly SizePart[]) {
  const saved = sizeSaves(parts, sizeViews[0]);
  if (typeof saved === "string") return "No answer: at the " + sizeViews[0] + ", " + saved + ".";
  return (saved >= mostly ? "Mostly pixels: " : saved < hardly ? "Not the pixels: " : "Partly pixels: ") +
    "44% fewer of them take " + words(saved) + " at the fires." + (parts[0].overlap === null ? " Overlapped frames not known." : "");
}
const list = (n: (string | number)[]) => n.slice(0, -1).join(", ") + " and " + n.at(-1);
/** "Fires: 25.9, 17.2 and 26.1 ms at 545, 492 and 545 MHz · 40% less graphics work", and the three pictures. */
export const sizeLines = (parts: readonly SizePart[]) => [
  ...sizeViews.map((place) => {
    const s = parts.map((p) => p.steps.find((x) => x.place === place)!), saved = sizeSaves(parts, place);
    return place[0].toUpperCase() + place.slice(1) + ": " + list(s.map((x) => (x.gpuMs === null ? "?" : x.gpuMs.toFixed(1)))) + " ms at " + list(s.map((x) => x.MHz ?? "?")) + " MHz · " +
      (typeof saved === "string" ? "no answer: " + saved : words(saved));
  }),
  "Pictures: " + list(parts.map(({ drawn: d }) => (d.width ? d.width + " × " + d.height : "size not known"))),
];
