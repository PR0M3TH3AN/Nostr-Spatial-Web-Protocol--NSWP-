// "Sun shadows": what do they cost on this headset? One press, two pages. At three places the test switches the sun's shadows off
// and on by itself, and draws them again once a second as a walk does (atmosphere.ts, `follow`). The switch that somebody
// chose for this device stands again afterwards.
import { changedSince, type SizePart, type SizeStep } from "./size-test.js";

/** `redrawn`: on, and the shadows' own picture is made again once a second. On a walk that comes about every 12 metres. */
export type Shade = "off" | "on" | "redrawn";
/** There and back, with the picture without shadows at both ends, so a headset that warms up touches all alike. */
export const shadeSteps = ["off", "on", "redrawn", "redrawn", "on", "off"] as const satisfies readonly Shade[];
export const shadowPages = [
  { map: "bellwater640", places: ["fires", "forest"] },
  { map: "palmbay640-2", places: ["jungle"] },
] as const;
/** Seconds counted in a step. */
export const shadowS = 10;

/** `late`: pictures that took more than three and a half refreshes to come. `out`: the shadows weren't as asked all the time. */
export type ShadowStep = SizeStep & { shade: Shade; late: number; longestMs: number; out?: true };
export type ShadowPart = Omit<SizePart, "steps"> & { hz: number | null; steps: ShadowStep[] };

const planned = (page: (typeof shadowPages)[number]) => page.places.flatMap((p) => shadeSteps.map((s) => p + " " + s)).join();
/** The parts before this one, as the page before handed them over, or nothing where it isn't that. */
export function shadowsBefore(kept: unknown): ShadowPart[] {
  const parts = Array.isArray(kept) ? (kept as ShadowPart[]) : [];
  return parts.length < shadowPages.length && parts.every((p, i) => !!p?.drawn && !!p.visit && Array.isArray(p.steps) && p.steps.map((s) => s?.place + " " + s?.shade).join() === planned(shadowPages[i]!)) ? parts : [];
}
/** What changed since the first part, in words. The second page is another map. */
export const shadowsChanged = (before: readonly ShadowPart[], now: ShadowPart) =>
  before[0] && before[0].hz !== now.hz ? "the headset's refresh rate changed" : changedSince(before as unknown as SizePart[], { ...now, map: before[0]?.map ?? now.map } as unknown as SizePart);

/** How many pictures came late, and the longest wait for one, of a step's waits in ms. These places draw about 48 a second as they are, so a wait of two or three refreshes says nothing. */
export function lateness(gaps: readonly number[], hz: number | null) {
  const refresh = 1000 / (hz || 72);
  return { late: gaps.filter((g) => g > refresh * 3.5).length, longestMs: gaps.length ? Math.round(gaps.reduce((a, b) => Math.max(a, b), 0) * 10) / 10 : 0 };
}

/**
 * Set before any run on a headset, and not moved afterwards. The question is what the shadows cost, not whether the place is
 * smooth: without them these places are too heavy for 72 pictures a second already. Graphics work in ms at `clock`, more than
 * without: up to `cheap` in both steps, or `dear` and over in both. A walk hitches where each redrawn step has `hitches` more
 * late pictures than the "on" step of the same half, and doesn't where each has at most `stray` more: one long wait may come by
 * itself. `apart` and `triangles`: percent between the two pictures without. (Performance, 24 December)
 */
export const shadowLimits = { cheap: 1, dear: 2, hitches: 5, stray: 1, apart: 5, triangles: 10, readings: 8, clock: 545 } as const;
const { cheap, dear, hitches, stray, apart, triangles, readings, clock } = shadowLimits;

export type ShadowAnswer = { place: string; says: "cheap" | "between" | "dear" | "none"; hitch: "yes" | "nearly" | "no" | "none"; ms: number | null; line: string };
const list = (n: readonly string[]) => (n.length > 1 ? n.slice(0, -1).join(", ") + " and " : "") + (n.at(-1) ?? "");
const mean = (n: readonly number[]) => n.reduce((a, b) => a + b, 0) / n.length;
/** With less to do a headset slows its chip, and time alone hides that. */
const work = (s: ShadowStep) => (s.gpuMs! * s.MHz!) / clock;

/** What the shadows cost at one place. */
export function shadowAnswer(part: ShadowPart, place: string): ShadowAnswer {
  const name = place[0]!.toUpperCase() + place.slice(1), here = part.steps.filter((s) => s.place === place), at = (shade: Shade) => here.filter((s) => s.shade === shade);
  const [bare, on, redrawn] = [at("off"), at("on"), at("redrawn")];
  const pictures = (all: readonly ShadowStep[]) => (mean(all.map((s) => s.frames)) / shadowS).toFixed(0), figures = pictures(bare) + " pictures a second without, " + pictures(on) + " with";
  const none = (why: string): ShadowAnswer => ({ place, says: "none", hitch: "none", ms: null, line: name + ": no answer, " + why + (here.length === shadeSteps.length ? " · " + figures : "") });
  if (here.length !== shadeSteps.length) return none("a step is missing");
  // A figure that changed during a page comes as "not known".
  const { drawn: d } = part;
  if (d.width === null || d.height === null) return none("the picture's size changed or isn't known");
  if (d.samples === null) return none("the edge smoothing changed or isn't known");
  if (d.route === null) return none("the way to the screen changed or isn't known");
  if (here.some((s) => s.out)) return none("the shadows weren't as asked all the time");
  if (here.some((s) => s.gpuMs === null || !s.MHz)) return none("the graphics time or clock isn't known");
  if (here.some((s) => (s.seconds ?? 0) < readings)) return none("too few readings");
  const [first, last] = bare.map(work), between = (Math.abs(first! - last!) * 100) / Math.max(first!, last!);
  if (between > apart) return none("the two without shadows differ by " + Math.round(between) + "%");
  const shown = bare.map((s) => s.triangles);
  if ((Math.max(...shown) - Math.min(...shown)) * 100 > triangles * Math.max(...shown)) return none("the two without shadows don't show the same");
  const usual = mean([first!, last!]), more = on.map((s) => Math.round((work(s) - usual) * 1000) / 1000), ms = mean(more);
  // Each half with its own: the first two of the way there, the last two of the way back.
  const later = redrawn.map((s, i) => s.late - on[i]!.late), hitch = later.every((n) => n >= hitches) ? "yes" : later.every((n) => n <= stray) ? "no" : "nearly";
  const says = more.every((m) => m <= cheap) ? "cheap" : more.every((m) => m >= dear) ? "dear" : "between";
  return { place, says, hitch, ms, line: name + ": " + Math.abs(ms).toFixed(1) + " ms " + (ms < 0 ? "less" : "more") + ", " + Math.abs((ms * 100) / usual).toFixed(0) + "% · " + figures + " · late pictures " + list(on.map((s) => String(s.late))) + ", redrawn " + list(redrawn.map((s) => String(s.late))) };
}
export const shadowAnswers = (parts: readonly ShadowPart[]) => parts.flatMap((p, i) => shadowPages[i]!.places.map((place) => shadowAnswer(p, place)));
export const shadowLines = (parts: readonly ShadowPart[]) => shadowAnswers(parts).map((a) => a.line);
/** The answer in one line. One place where they cost too much decides. */
export function shadowVerdict(parts: readonly ShadowPart[]) {
  const all = shadowAnswers(parts), named = (which: (a: ShadowAnswer) => boolean) => list(all.filter(which).map((a) => a.place));
  const too = named((a) => a.says === "dear"), silent = named((a) => a.says === "none"), some = named((a) => a.says === "between"), hitch = named((a) => a.hitch === "yes"), nearly = named((a) => a.hitch === "nearly");
  return (too ? "Sun shadows cost too much for now, at the " + too + "." : silent ? "No full answer: nothing can be said about the " + silent + "." : some ? "Sun shadows cost a little, at the " + some + "." : "Sun shadows are cheap on this headset.") +
    (hitch ? " Redrawing them holds a picture up, so a walk would hitch at the " + hitch + "." : nearly ? " A walk might hitch at the " + nearly + "." : "");
}
/** As it would be sent: each page's picture, then every step in the order above. Nothing where a step is missing or no graphics were timed. */
export function shadowsSent(parts: readonly ShadowPart[]) {
  if (parts.length !== shadowPages.length || parts.some((p) => !p.timed)) return null;
  const steps = parts.flatMap((p) => p.steps);
  if (steps.length !== 18 || steps.some((s) => s.frames < 20 || s.frames > 500 * shadowS || s.calls < 1 || s.triangles < 1) || steps.every((s) => s.gpuMs === null)) return null;
  return {
    shadowPages: parts.map(({ drawn: d, overlap }) => [d.width, d.height, d.samples, d.route, d.resolve ?? null, overlap] as const),
    shadowSteps: steps.map((s) => [s.frames, s.gpuMs === null || !s.seconds ? null : Math.round(s.gpuMs * 100), s.MHz === null ? null : Math.round(s.MHz), Math.min(shadowS, s.seconds ?? 0),
      s.calls, s.triangles, Math.min(s.late, s.frames), Math.min(10000, Math.round(s.longestMs)), s.out ? 0 : 1] as const),
  };
}
