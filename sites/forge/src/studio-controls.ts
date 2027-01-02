import { precision } from "./ux-precision.js";
// The kit keeps the same UiSlider object on the action and the inspector's
// item. Keep physical units and desk-only display hints local to Studio.
import type { UiAction } from "nswp-sdk/ui";

type Slider = NonNullable<UiAction["slider"]>;
export type StudioSlider = Slider & {
  studio?: {
    min: number;
    unit: string;
    /** Integer steps in one displayed unit, e.g. 100 for hundredths of a millimetre. */
    stepsPerUnit?: number;
    reset?: () => number;
    choices?: () => readonly string[];
    segments?: boolean;
    preview?: (value: number | null) => void;
    relative?: boolean;
    pending?: number;
    // A relative delta reads the same neutral number after a new pick.
    target?: () => string;
  };
};
type Control = Pick<UiAction, "id" | "label" | "hidden">;

export function studioNumber(
  row: Control, min: number, max: number, unit: string, read: () => number, put: (n: number) => void,
  hints: Omit<NonNullable<StudioSlider["studio"]>, "min" | "unit"> = {},
): UiAction {
  const slider: StudioSlider = {
    studio: { min, unit, ...hints },
    max: () => max - min,
    value: () => read() - min,
    text: () => hints.choices ? hints.choices()[read()] ?? MIXED : (slider.studio?.pending ?? read()) + unit,
  };
  return {
    ...row, kind: "slider", slider,
    act(value) {
      if (!value?.trim() || row.hidden?.()) return;
      const next = Number(value) + min;
      if (Number.isSafeInteger(next) && next >= min && next <= max && next !== read()) put(next);
    },
  };
}

/** What a list says while the chosen parts differ. It is no choice of its own. */
export const MIXED = "Mixed";
/** For how many parts a finish is chosen. */
export const finishTitle = (parts: number) => parts > 1 ? "Finish of " + parts + " parts" : "Finish";

// Direct selection for the inspector. The wrist keeps its familiar cycle or
// step actions, which are also used by older clients and local trials.
export function studioChoice(
  row: Control, choices: readonly string[], read: () => number, put: (n: number) => void, segments = false,
) {
  return studioNumber(row, 0, choices.length - 1, "", read, put, { choices: () => choices, segments });
}

// Apply sensitivity to new travel only. Preserve sub-step travel, but
// discard overshoot at either bound so reversing direction works at once.
export function scrubNumber(x: number, value: number, min: number, max: number) {
  return (next: number, fine: boolean) => {
    const step = precision.enabled ? (fine ? 10 : 1) : fine || max - min < 30 ? 8 : 2;
    value = Math.max(min, Math.min(max, value + (next - x) / step));
    x = next;
    return Math.round(value);
  };
}

// A range and a scrub handle edit the same pending number. Only finish can
// write, even when change, pointerup and lostpointercapture arrive together.
export function numberGesture(slider: StudioSlider, commit: (raw: string) => void) {
  const start = slider.value();
  const target = slider.studio?.target?.();
  const min = slider.studio?.min ?? 0;
  const max = min + slider.max();
  let active = false;
  let current = start + min;
  return {
    min, max,
    get value() { return current; },
    get active() { return active; },
    move(value: number) {
      if (!Number.isFinite(value)) return;
      active = true;
      current = Math.max(min, Math.min(max, Math.round(value)));
    },
    finish(cancel = false) {
      if (!active) return;
      active = false;
      const raw = current - min;
      current = start + min;
      if (!cancel && raw !== start && target === slider.studio?.target?.() && slider.value() === start) commit(String(raw));
    },
  };
}

// Existing layer and placement controls also expose zero-based integer
// tracks. Infer the offset once, without changing their action contract.
export function studioSlider(id: string, slider: StudioSlider): StudioSlider {
  if (slider.studio) return slider;
  // The clay brush sends 0..48 for 2..50 percent of the longest side.
  // Its wrist readout in mm is a measurement, not a fixed track offset.
  if (id === "fg-studio-mesh-bench-size") return {...slider, studio:{min:2,unit:"%"}};
  const label = slider.text?.() ?? "";
  const match = /^(-?\d+)(.*)$/.exec(label);
  const min = match ? Number(match[1]) - slider.value() : 0;
  const defaults: Record<string,number> = {
    zoom:100, orbit:28, scale:100, turn:0,
    "group-repeat-copies":1, "group-repeat-gap":0,
  };
  const reset = defaults[id.slice(10)];
  return {...slider, studio:{min, unit:match?.[2] ?? "", reset:reset === undefined ? undefined : () => reset}};
}
