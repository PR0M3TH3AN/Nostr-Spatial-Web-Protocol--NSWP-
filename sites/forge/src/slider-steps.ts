import { precision, worldTransform } from "./ux-precision.js";
import type { StudioSlider } from "./studio-controls.js";
import { uxFixes } from "./ux-fixes.js";
// Every slider in the Forge's menus is dragged for a rough value and typed for an exact one. The arrows that stood at both ends are
// gone (the owner, 27 December 2026: "never show these kinds of tedious and pointless buttons in any menu that can be easily replaced
// by a movement or some other type of widget tool"). On a desk the number stands beside the slider's name and is typed into. In a
// headset a small box after the track opens the number keys (arm-workspace.ts, worlds-sheet.ts).
import type { UiAction } from "nswp-sdk/ui";

export const EXACT_ROW = "-exact";
type Partner = {kind?:string; slider?:unknown};
/** Only collapse a number when this same view offers its slider. */
export function isExactRow(id:string, item?: Partner, lookup?: (parent:string)=>Partner|undefined) {
  if (!id.endsWith(EXACT_ROW)) return false;
  if (!uxFixes.open) return true;
  if (item?.kind !== "field") return false;
  const parent = lookup?.(id.slice(0,-EXACT_ROW.length));
  return parent?.kind === "slider" && !!parent.slider;
}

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
 * dragged so the number beside the label stays in the row's own units, and a typed number is looked up with it.
 */
export const sliderText = new Map<string, (value: number) => string>();

/** A slider whose arrow keys move it by a set number of its own units rather than a twentieth of its range. */
export const sliderStep = new Map<string, number>();

type Slider = { value(): number; max(): number; text?(): string };
const NUMBER = /^\s*([−-]?\d+(?:[.,]\d+)?)/;

/** The number that words begin with, minutes for a time of day, 0 for "Off"; NaN where there is none. */
export function numberIn(words: string): number {
  const clock = /^\s*(\d{1,2}):(\d{2})/.exec(words);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  if (/^\s*(off|none)\b/i.test(words)) return 0;
  const n = NUMBER.exec(words);
  return n ? Number(n[1]!.replace("−", "-").replace(",", ".")) : NaN;
}
/** The words cut in two: what is typed, and the unit after it. */
export function parts(words: string): { value: string; unit: string } {
  const value = /^\s*\d{1,2}:\d{2}/.exec(words)?.[0] ?? NUMBER.exec(words)?.[0];
  return value === undefined ? { value: Number.isNaN(numberIn(words)) ? words : "0", unit: "" } : { value: value.trim(), unit: words.slice(value.length).trim() };
}

/** What the slider would show at each value. Without words of its own in `sliderText`, one unit of the slider is one of what it shows. */
export function showing(id: string, s: Slider): (value: number) => string {
  const own = sliderText.get(id);
  if (own) return own;
  const words = s.text?.() ?? String(s.value()), off = numberIn(words) - s.value(), { unit } = parts(words), clock = /^\s*\d{1,2}:\d{2}/.test(words);
  if (Number.isNaN(off)) return (value) => (value === s.value() ? words : String(value));
  return (value) => {
    const n = Number((value + off).toFixed(4));
    return clock ? String(Math.floor(n / 60)).padStart(2, "0") + ":" + String(n % 60).padStart(2, "0") : n + (/^[a-z\/]/i.test(unit) ? " " : "") + unit;
  };
}
/** Whether a number can be typed: the slider's words begin with one, and it grows or falls along the track. */
export const typable = (show: (value: number) => string, min: number, max: number) => max > min && numberIn(show(min)) !== numberIn(show(max)) && !Number.isNaN(numberIn(show(min)) + numberIn(show(max)));

/** Where on the slider the typed number is: the whole step of the slider that shows the nearest one, or undefined where nothing was typed that is a number. */
export function typedValue(typed: string, show: (value: number) => string, min: number, max: number, step = 1): number | undefined {
  const want = numberIn(typed);
  if (Number.isNaN(want)) return;
  const at = (i: number) => Math.min(max, min + i * step), shown = (i: number) => numberIn(show(at(i)));
  let lo = 0, hi = Math.max(0, Math.ceil((max - min) / step - 1e-9));
  const up = shown(hi) >= shown(lo);
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (up ? shown(mid) <= want : shown(mid) >= want) lo = mid; else hi = mid;
  }
  return at(Math.abs(shown(lo) - want) <= Math.abs(shown(hi) - want) ? lo : hi);
}

const read = (v: string | (() => string)) => (typeof v === "function" ? v() : v);

/**
 * Adds a row to type in after each slider row. It shares the slider's visibility, shown only where `shown` says (a headset;
 * the desk sheet has the number beside the name), and hands the slider the value that shows what was typed.
 */
export function withTypedRows(rows: UiAction[], shown: () => boolean): UiAction[] {
  return rows.flatMap((row) => {
    let s = row.kind === "slider" ? row.slider : undefined;
    if (!s) return [row];
    if(worldTransform(row.id)){
      const raw=s, unit=/-turn$|-yaw$/.test(row.id)?"°":row.id==="fg-skin-scale"?"%":" mm";
      const spec={
        get min(){
          const words=raw.text!();
          const n=numberIn(words);
          return Math.round(/ m$/.test(words)?n*1000:n)-raw.value();
        },
        unit, pending:undefined as number|undefined
      };
      const adapted:StudioSlider={...raw,studio:spec,text:()=>(spec.pending ?? (raw.value()+spec.min))+unit};
      s=adapted;
      row={...row,slider:adapted};
    }
    const slider=s;
    const show = () => worldTransform(row.id)
      ? (v:number)=>v+(slider as StudioSlider).studio!.min+(slider as StudioSlider).studio!.unit
      : showing(row.id, slider);
    const words = () => slider.text?.() ?? show()(slider.value());
    // The readout can show meters, but the number pad edits whole millimeters.
    const mm = precision.enabled && (slider as StudioSlider).studio?.unit.trim()==="mm";
    return [row, {
      id: row.id + EXACT_ROW, section: row.section, kind: "field", holds: () => parts(words()).value, label: () => read(row.label) + (mm ? " (mm)" : ""), short: "123",
      hidden: () => !shown() || !!row.hidden?.() || !typable(show(), 0, slider.max()),
      // The number keys have no colon.
      get fits() { return words().includes(":") ? "plain" as const : "number" as const; },
      act(typed) {
        const next = typed === undefined ? undefined : typedValue(typed, show(), 0, slider.max());
        if (next !== undefined && next !== slider.value()) return row.act(String(next));
      },
    } satisfies UiAction];
  });
}

export const sliderStyle = `
 .slider-row{display:block;margin:2px 0 8px;min-width:0}
 .slider-row .head{display:flex;align-items:center;gap:8px;min-height:28px;padding:0 4px}
 .slider-row .head>label{flex:1;min-width:0;margin:0;font-size:13px;line-height:1.3;color:#e6e6e6}
 .slider-row .num{display:flex;flex:none;align-items:center;gap:4px;font-size:12px;color:#a9a9a9;white-space:nowrap;font-variant-numeric:tabular-nums}
 .slider-row .num input[type=text]{flex:none;box-sizing:border-box;width:58px;min-width:0;min-height:26px;height:26px;margin:0;padding:0 7px;border-radius:6px;border:1px solid transparent;background:#161616;color:#f4f4f4;font:inherit;font-size:13px;text-align:right;font-variant-numeric:tabular-nums;cursor:text}
 .slider-row .num input[type=text]:hover{border-color:#555}
 .slider-row .num input[type=text]:disabled{opacity:.5}
 .slider-row>input[type=range]{display:block;box-sizing:border-box;width:calc(100% - 8px);min-width:0;margin:2px 4px 0}
 @media(pointer:coarse){.slider-row .num input[type=text]{height:40px;width:70px;font-size:16px}.slider-row>input[type=range]{min-height:32px}}`;

/**
 * A slider with its name at the left and its number at the right, to type in. What is typed goes through the slider's own `input` and
 * `change`, so its handlers do the rest. The arrow keys move it by its step, with Shift by the smallest. `draw` after a change from elsewhere.
 * `beyond` takes a typed number that is more than the track goes to.
 */
export function sliderRow(o: { label: HTMLElement; range: HTMLInputElement; name: string; show(value: number): string; step?: number; beyond?(typed: number): void }) {
  const { range, name, show } = o, el = document.createElement("div"), head = document.createElement("div"), num = document.createElement("span");
  const min = () => Number(range.min || 0), max = () => Number(range.max || 100), own = () => Number(range.step) > 0 ? Number(range.step) : 1;
  el.className = "slider-row";
  head.className = "head";
  num.className = "num";
  const field = typable(show, min(), max()) ? document.createElement("input") : undefined, unit = document.createElement("span");
  const draw = () => {
    const words = show(range.valueAsNumber), cut = parts(words);
    if (field) { field.value = field.defaultValue = cut.value; unit.textContent = cut.unit; } else unit.textContent = words;
    range.setAttribute("aria-valuetext", words);
  };
  const send = (value: number) => {
    range.value = String(value);
    range.dispatchEvent(new Event("input", { bubbles: true }));
    range.dispatchEvent(new Event("change", { bubbles: true }));
  };
  if (field) {
    field.type = "text";
    field.inputMode = "decimal";
    field.autocomplete = "off";
    field.disabled = range.disabled;
    field.setAttribute("aria-label", "Type " + name.charAt(0).toLowerCase() + name.slice(1));
    field.onfocus = () => field.select();
    field.onchange = () => {
      const typed = numberIn(field.value);
      if (o.beyond && typed > numberIn(show(max()))) return o.beyond(typed);
      const next = typedValue(field.value, show, min(), max(), own());
      if (next === undefined || next === range.valueAsNumber) draw(); else send(next);
    };
    field.onkeydown = (e) => {
      if (e.code === "Enter" || e.code === "NumpadEnter") field.blur();
      else if (e.code === "Escape") { draw(); field.blur(); e.stopPropagation(); }
    };
    num.append(field);
  }
  range.addEventListener("input", draw);
  range.addEventListener("keydown", (e) => {
    const way = e.code === "ArrowRight" || e.code === "ArrowUp" ? 1 : e.code === "ArrowLeft" || e.code === "ArrowDown" ? -1 : 0;
    if (!way) return;
    e.preventDefault();
    const next = Math.max(min(), Math.min(max(), range.valueAsNumber + way * (e.shiftKey ? own() : o.step ?? (own() > 1 ? own() : niceStep(max() - min())))));
    if (next !== range.valueAsNumber) send(next);
  });
  num.append(unit);
  head.append(o.label, num);
  el.append(head, range);
  draw();
  return { el, draw };
}
