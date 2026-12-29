// "Compare softer edges": in which order BitBrowser's strengths are shown, and what the figures say. No page in here.
import type { CostTurn } from "./room-costs-plan.js";

/** The strengths compared, as nswp.testSofterEdges takes them. */
export const levels = { off: 0, medium: 2, strong: 3 } as const;
export type Step = keyof typeof levels;
export type StepTurn = CostTurn<Step>;
/** There and back, so that a headset that warms up touches all three alike. */
export const steps: readonly Step[] = ["off", "medium", "strong", "strong", "medium", "off"];
export const names: Record<Step, string> = { off: "Off", medium: "Medium", strong: "Strong" };
const kinds = ["off", "medium", "strong"] as const, strengths = ["off", "low", "medium", "strong"], unevenPct = 5;
const mean = (n: readonly number[]) => n.reduce((a, b) => a + b, 0) / n.length;
const apart = (n: readonly number[]) => (100 * (Math.max(...n) - Math.min(...n))) / mean(n);

/** Whether the browser drew a turn as strong as it was asked to. Null: it didn't say. */
export function took(t: StepTurn): boolean | null {
  const f = t.drawn?.drawing.foveation ?? null;
  return f === null ? null : f === levels[t.name];
}
export type StepSaid = { step: Step; ms: number | null; fps: number; MHz: number | null; /** Against Off. Only where the browser said that both were drawn as asked. */ saves: number | null; percent: number | null; drawn: StepTurn["drawn"]; took: boolean | null };
export type Compared = { steps: StepSaid[]; /** The same strength came out differently there and back. */ uneven: boolean; /** The headset's own speed changed from turn to turn. */ speed: boolean; whole: boolean };

export function compare(turns: readonly StepTurn[]): Compared {
  const said = kinds.flatMap((step): StepSaid[] => {
    const own = turns.filter((t) => t.name === step);
    if (!own.length) return [];
    const ms = own.flatMap((t) => t.gpuMs ?? []), MHz = own.flatMap((t) => t.MHz ?? []), all = own.map(took);
    return [{
      step, ms: ms.length === own.length ? mean(ms) : null, fps: mean(own.map((t) => t.frames / t.seconds)), MHz: MHz.length ? mean(MHz) : null, saves: null, percent: null,
      drawn: own.find((t) => t.drawn)?.drawn, took: all.includes(false) ? false : all.includes(null) ? null : true,
    }];
  });
  const off = said.find((s) => s.step === "off");
  for (const s of said) if (s !== off && off?.ms && s.ms !== null && s.took && off.took) { s.saves = off.ms - s.ms; s.percent = (100 * s.saves) / off.ms; }
  const clocks = turns.flatMap((t) => t.MHz ?? []);
  return {
    steps: said, whole: turns.length === steps.length,
    uneven: kinds.some((step) => { const ms = turns.filter((t) => t.name === step).flatMap((t) => t.gpuMs ?? []); return ms.length > 1 && apart(ms) > unevenPct; }),
    speed: clocks.length > 1 && apart(clocks) > unevenPct,
  };
}

/** What the browser says of its picture, in a line. */
function drawnWords({ step, drawn, took }: StepSaid) {
  if (!drawn) return names[step] + ": the browser didn't say how it drew this.";
  const { drawing: d, samples, resolve } = drawn;
  return names[step] + ": " + [
    d.foveation === "refused" ? "the headset refused it" : d.foveation === null ? "strength not known" : took ? "drawn as asked" : "drawn " + strengths[d.foveation] + " instead",
    d.foveationDriver === null ? "" : "the driver holds " + strengths[d.foveationDriver],
    d.foveationTest === null ? "" : d.foveationTest + "% of fine detail left at the edge",
    samples === null ? "" : samples === 1 ? "edges of shapes not smoothed" : samples + " samples",
    resolve === "inPlace" ? "smoothed inside the graphics chip" : resolve === "copy" ? "smoothed with an extra copy of the picture" : "",
  ].filter(Boolean).join(" · ");
}
export const UNEVEN = "This run was uneven, please try it once more.";
/** What stands in the menu. */
export function compareLines(c: Compared) {
  const list = c.steps.map((s) => [
    names[s.step], s.ms === null ? "graphics time not known" : s.ms.toFixed(1) + " ms of graphics work",
    s.saves === null ? "" : s.saves < 0 ? `${(-s.saves).toFixed(1)} ms more (${Math.round(-s.percent!)}%)` : `${s.saves.toFixed(1)} ms less (${Math.round(s.percent!)}%)`,
    Math.round(s.fps) + " pictures a second", s.MHz === null ? "" : Math.round(s.MHz) + " MHz",
  ].filter(Boolean).join(" · "));
  return { list, drawn: c.steps.map(drawnWords), ends: [...(c.uneven ? [UNEVEN] : []), ...(c.speed ? ["The headset's speed changed during the run, so the times don't quite compare."] : [])] };
}
export function doneSays(c: Compared) {
  if (c.uneven) return "Done. " + UNEVEN;
  const saves = c.steps.filter((s) => s.saves !== null).map((s) => names[s.step] + " saves " + Math.max(0, s.saves!).toFixed(1) + " ms");
  return "Done. " + (saves.length ? saves.join(", ") + "." : "The figures stand in the list.");
}
