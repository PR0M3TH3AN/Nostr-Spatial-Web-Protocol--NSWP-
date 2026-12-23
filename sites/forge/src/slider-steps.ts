// Every slider in the Forge's menus has a step arrow at each end, so a value can be nudged by a click or a
// controller press instead of a drag. On a desk the sheet draws them as buttons beside the track. In a headset
// the wrist draws two companion rows as arrow boxes at the track's ends (arm-workspace.ts).
import type { UiAction } from "nswp-sdk/ui";

export const STEP_DOWN = "-step-down";
export const STEP_UP = "-step-up";
export const isStepRow = (id: string) => id.endsWith(STEP_DOWN) || id.endsWith(STEP_UP);

/** About a twentieth of a slider's range, rounded to 1, 2 or 5 of a power of ten, and never below one unit. */
export function niceStep(range: number): number {
  if (!(range > 0)) return 1;
  const raw = range / 20;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return Math.max(1, Math.round((m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p));
}

/**
 * What a slider row shows for a value it hasn't taken yet, by row id: the sheet reads it while the track is
 * dragged so the number beside the label stays in the row's own units.
 */
export const sliderText = new Map<string, (value: number) => string>();

/** A slider whose arrows move it by a set number of its own units rather than a twentieth of its range. */
export const sliderStep = new Map<string, number>();

const read = (v: string | (() => string)) => (typeof v === "function" ? v() : v);

/**
 * Insert a step down and a step up after each slider row. They share the slider's visibility, shown only where
 * `shown` says (a headset; the desk sheet draws its own arrows), and pass the slider a value one step away.
 */
export function withStepRows(rows: UiAction[], shown: () => boolean): UiAction[] {
  return rows.flatMap((row) => {
    const s = row.kind === "slider" ? row.slider : undefined;
    if (!s) return [row];
    const nudge = (dir: -1 | 1) => {
      const max = s.max(), value = s.value();
      const next = Math.max(0, Math.min(max, Math.round(value) + dir * (sliderStep.get(row.id) ?? niceStep(max))));
      if (next !== value) return row.act(String(next));
    };
    const step = (dir: -1 | 1): UiAction => ({
      id: row.id + (dir < 0 ? STEP_DOWN : STEP_UP),
      section: row.section,
      label: () => (dir < 0 ? "Decrease " : "Increase ") + read(row.label),
      short: dir < 0 ? "‹" : "›",
      hidden: () => !shown() || !!row.hidden?.(),
      act: () => nudge(dir),
    });
    return [row, step(-1), step(1)];
  });
}

/**
 * Put a range input between two step buttons. A press moves it one step (its own `step`, or a twentieth of its
 * range) and fires `input` then `change`, so the input's own handlers do the rest.
 */
export function stepped(range: HTMLInputElement, name: string, by?: number): HTMLElement {
  const box = document.createElement("div");
  box.className = "slider-steps";
  box.style.cssText = "display:flex;align-items:center;gap:6px;width:100%;min-width:0";
  range.style.flex = "1";
  range.style.minWidth = "0";
  const button = (dir: -1 | 1) => {
    const el = document.createElement("button");
    el.type = "button";
    el.textContent = dir < 0 ? "‹" : "›";
    el.setAttribute("aria-label", (dir < 0 ? "Decrease " : "Increase ") + name);
    el.title = el.getAttribute("aria-label")!;
    el.style.cssText =
      "flex:none;width:32px;height:32px;margin:0;padding:0;text-align:center;border-radius:6px;border:1px solid #555;" +
      "background:#2b2b2b;color:#eee;font:600 18px/1 system-ui,sans-serif;cursor:pointer";
    el.onclick = (e) => {
      e.preventDefault();
      const min = Number(range.min || 0), max = Number(range.max || 100);
      const own = Number(range.step);
      const step = by ?? (own > 0 ? own : niceStep(max - min));
      const before = range.valueAsNumber;
      const next = Math.max(min, Math.min(max, before + dir * step));
      if (next === before) return;
      range.value = String(next);
      range.dispatchEvent(new Event("input", { bubbles: true }));
      range.dispatchEvent(new Event("change", { bubbles: true }));
    };
    return el;
  };
  box.append(button(-1), range, button(1));
  return box;
}
