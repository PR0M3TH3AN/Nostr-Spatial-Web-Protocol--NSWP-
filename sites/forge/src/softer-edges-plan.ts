// "Compare softer edges": in which order BitBrowser's strengths are shown, and what the figures say. No page in here.
import type { CostTurn } from "./room-costs-plan.js";

/** The strengths compared, as nswp.testSofterEdges takes them. */
export const levels = { off: 0, medium: 2, strong: 3 } as const;
export type Step = keyof typeof levels;
export type StepTurn = CostTurn<Step>;
/** There and back, so that a headset that warms up touches all three alike. */
export const steps: readonly Step[] = ["off", "medium", "strong", "strong", "medium", "off"];
export const names: Record<Step, string> = { off: "Off", medium: "Medium", strong: "Strong" };
const kinds = ["off", "medium", "strong"] as const, strengths = ["off", "low", "medium", "strong"];
/** Percent from which a strength came out differently there and back, and above which the headset changed its own speed. BitPulse has the same two. */
const unevenPct = 3, speedPct = 5;
const mean = (n: readonly number[]) => n.reduce((a, b) => a + b, 0) / n.length;
const apart = (n: readonly number[]) => (100 * (Math.max(...n) - Math.min(...n))) / mean(n);

/** The browser asked for this strength and the driver reported foveation enabled. That bit cannot prove how much detail changed. */
export function took(t: StepTurn): boolean | null {
  const { foveation: asked = null, foveationDriver: holds = null } = t.drawn?.drawing ?? {}, level = levels[t.name];
  if (asked === null) return null;
  if (asked !== level) return false;
  // Off, the driver has nothing to hold.
  return holds === null ? (level ? null : true) : holds === level;
}
export type StepSaid = { step: Step; /** Its turns, there and back. */ turns: readonly StepTurn[]; ms: number | null; fps: number; MHz: number | null; /** Against Off. Only where each of the two has both of its times, drawn as asked and alike. */ saves: number | null; percent: number | null; drawn: StepTurn["drawn"]; took: boolean | null };
export type Compared = { steps: StepSaid[]; /** The same strength came out differently there and back. */ uneven: boolean; /** The headset's own speed changed from turn to turn. */ speed: boolean; whole: boolean };

export function compare(turns: readonly StepTurn[]): Compared {
  const said = kinds.flatMap((step): StepSaid[] => {
    const own = turns.filter((t) => t.name === step);
    if (!own.length) return [];
    const ms = own.flatMap((t) => t.gpuMs ?? []), MHz = own.flatMap((t) => t.MHz ?? []), all = own.map(took);
    return [{
      step, turns: own, ms: ms.length === own.length ? mean(ms) : null, fps: mean(own.map((t) => t.frames / t.seconds)), MHz: MHz.length ? mean(MHz) : null, saves: null, percent: null,
      // Where one of the two wasn't drawn as asked, that is the one to read about.
      drawn: (own.find((t) => t.drawn && took(t) !== true) ?? own.find((t) => t.drawn))?.drawn, took: all.includes(false) ? false : all.includes(null) ? null : true,
    }];
  });
  const off = said.find((s) => s.step === "off"), uneven = (s: StepSaid) => { const ms = s.turns.flatMap((t) => t.gpuMs ?? []); return ms.length > 1 && apart(ms) >= unevenPct; };
  const sure = (s: StepSaid) => s.turns.length === 2 && s.ms !== null && !!s.took && !uneven(s);
  // A clock warning alone can leave a misleading saving on screen. Check each
  // pair against BOTH controls, even when the difference is below the warning.
  const matched = (a: StepSaid, b: StepSaid) => {
    const first = a.turns[0]!, { samples, resolve } = first.drawn ?? {};
    return !!samples && !!resolve && !!first.MHz && [...a.turns, ...b.turns].every((t) =>
      t.readings >= 2 && t.MHz === first.MHz && t.drawn?.samples === samples && t.drawn.resolve === resolve);
  };
  for (const s of said) if (s !== off && off?.ms && s.ms !== null && sure(s) && sure(off) && matched(off, s)) { s.saves = off.ms - s.ms; s.percent = (100 * s.saves) / off.ms; }
  const clocks = turns.flatMap((t) => t.MHz ?? []);
  return {
    steps: said, whole: turns.length === steps.length,
    uneven: said.some(uneven),
    speed: clocks.length > 1 && apart(clocks) > speedPct,
  };
}

/** A single value when both agree, otherwise show the outward and return readings in order. */
const pair = (values: (string | number)[]) => new Set(values).size === 1 ? values[0] : values.join(" / ");
function drawnWords({ step, turns }: StepSaid) {
  const drawings = turns.map((t) => t.drawn?.drawing);
  const asked = drawings.map((d) => d?.foveation === "refused" ? "the headset refused it"
    : "asked " + (d?.foveation == null ? "unknown" : strengths[d.foveation]));
  const driver = drawings.map((d) => d?.foveationDriver == null ? (d?.foveation === 0 ? "—" : "unknown")
    : !d.foveationDriver ? "unconfirmed" : d.foveationDriver === d.foveation ? "on" : "mismatch");
  return [
    names[step], pair(asked), "driver " + pair(driver),
    drawings.some((d) => d?.foveationTest != null) ? "detail " + pair(drawings.map((d) => d?.foveationTest == null ? "unknown" : d.foveationTest + "%")) : "",
    pair(turns.map(({ drawn: d }) => d?.samples ? d.samples + (d.samples === 1 ? " sample" : " samples") : "samples unknown")),
    pair(turns.map(({ drawn: d }) => d?.resolve === "inPlace" ? "no separate smoothing copy" : d?.resolve === "copy" ? "extra smoothing copy" : "smoothing unknown")),
  ].filter(Boolean).join(" · ");
}
export const UNEVEN = "This run was uneven, please try it once more.";
/** The same there and back is said once, so that a line stays short. */
const both = (n: readonly (number | string)[], of: string) => (n.length > 1 && new Set(n).size === 1 ? `${n[0]} ${of} each` : n.join(" and ") + " " + of);
/** What stands in the menu, all of it in one picture of it. */
export function compareLines(c: Compared) {
  const list = c.steps.map((s) => [
    // Both times, there and back: how far they lie apart says how much a saving is worth.
    names[s.step], s.turns.every((t) => t.gpuMs === null) ? "graphics time not known" : s.turns.map((t) => t.gpuMs?.toFixed(1) ?? "not known").join(" and ") + " ms",
    s.saves === null ? "" : s.saves < 0 ? `${(-s.saves).toFixed(1)} ms more (${Math.round(-s.percent!)}%)` : `${s.saves.toFixed(1)} ms less (${Math.round(s.percent!)}%)`,
    Math.round(s.fps) + " pictures a second", pair(s.turns.map((t) => t.MHz ?? "unknown")) + " MHz",
    both(s.turns.map((t) => Math.round(t.readings)), "readings"), s.turns.some((t) => t.triangles === null) ? "" : both(s.turns.map((t) => Math.round(t.triangles! / 1000) + "k"), "triangles"),
  ].filter(Boolean).join(" · "));
  return { list, drawn: c.steps.map(drawnWords), ends: [...(c.uneven ? [UNEVEN] : []), ...(c.speed ? ["The headset's speed changed during the run, so the times don't quite compare."] : [])] };
}
export function doneSays(c: Compared) {
  if (c.uneven) return "Done. " + UNEVEN;
  const saves = c.steps.filter((s) => s.saves !== null).map((s) => names[s.step] + " saves " + Math.max(0, s.saves!).toFixed(1) + " ms");
  return "Done. " + (saves.length ? saves.join(", ") + "." : "The figures stand in the list.");
}
