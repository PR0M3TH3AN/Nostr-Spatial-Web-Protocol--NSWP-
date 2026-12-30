import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { UiAction } from "nswp-sdk/ui";
import { EXACT_ROW, isExactRow, niceStep, numberIn, parts, showing, sliderRow, sliderText, typable, typedValue, withTypedRows } from "../src/slider-steps.js";

it("a step is about a twentieth of the range, rounded to 1, 2 or 5 of a power of ten", () => {
  expect(niceStep(100)).toBe(5);
  expect(niceStep(9500)).toBe(500);
  expect(niceStep(3500)).toBe(200);
  expect(niceStep(7)).toBe(1);
  expect(niceStep(0)).toBe(1);
});

it("reads the number that words begin with, and leaves the unit", () => {
  expect(["3 m", "-12%", "−4°", "1,5", "18:30", "Off", "2 / 5", "Calm", ""].map(numberIn)).toEqual([3, -12, -4, 1.5, 1110, 0, 2, NaN, NaN]);
  expect(["3.25 m", "40%", "18:30", "Off", "2 / 5"].map(parts)).toEqual([{ value: "3.25", unit: "m" }, { value: "40", unit: "%" }, { value: "18:30", unit: "" }, { value: "0", unit: "" }, { value: "2", unit: "/ 5" }]);
});

it("puts a typed number on the slider's nearest whole step, and keeps it within its ends", () => {
  const metres = (v: number) => (v + 2500) / 1000 + " m";
  expect(typedValue("3", metres, 0, 9500)).toBe(500);
  expect(typedValue("3.004", metres, 0, 9500)).toBe(504);
  expect(typedValue("99", metres, 0, 9500)).toBe(9500);
  expect(typedValue("0", metres, 0, 9500)).toBe(0);
  expect(typedValue("tall", metres, 0, 9500)).toBeUndefined();
  // A coarser step, one that grows downwards, and a time of day.
  expect(typedValue("52", (v) => v + "%", 0, 85, 5)).toBe(50);
  expect(typedValue("70", (v) => 100 - v + "%", 0, 100)).toBe(30);
  expect(typedValue("6:45", (v) => String(Math.floor(v / 60)).padStart(2, "0") + ":" + String(v % 60).padStart(2, "0"), 0, 1439)).toBe(405);
  expect(typable((v) => (v ? "High" : "Low"), 0, 1)).toBe(false);
  expect(typable(metres, 0, 0)).toBe(false);
});

it("knows what a slider without words of its own shows elsewhere on its track", () => {
  expect(showing("fg-none", { value: () => 5, max: () => 375, text: () => "30%" })(80)).toBe("105%");
  expect(showing("fg-none", { value: () => 600, max: () => 1439, text: () => "10:00" })(615)).toBe("10:15");
  sliderText.set("fg-own", (v) => v * 100 + " mm");
  expect(showing("fg-own", { value: () => 1, max: () => 9, text: () => "100 mm" })(4)).toBe("400 mm");
});

it("in a headset every slider has one row to type in, which shares its visibility", () => {
  let value = 50, shown = true, hidden = false;
  const sent: string[] = [];
  const slider: UiAction = { id: "fg-test", label: "Test", kind: "slider", hidden: () => hidden, slider: { value: () => value, max: () => 100, text: () => value + 25 + "%" }, act: (v) => { sent.push(v!); value = Number(v); } };
  const plain: UiAction = { id: "fg-plain", label: "Plain", act() {} };
  const rows = withTypedRows([plain, slider], () => shown), exact = rows[2]!;
  expect(rows.map((r) => r.id)).toEqual(["fg-plain", "fg-test", "fg-test" + EXACT_ROW]);
  expect(rows.filter((r) => isExactRow(r.id, r, (id) => rows.find((p) => p.id === id)))).toEqual([exact]);
  expect([exact.kind, exact.fits, (exact.holds as () => string)()]).toEqual(["field", "number", "75"]);
  exact.act("110"); expect(value).toBe(85);
  exact.act("500"); expect(value).toBe(100);
  exact.act("125"); exact.act("much"); exact.act(undefined);
  expect(sent).toEqual(["85", "100"]);
  hidden = true; expect(exact.hidden!()).toBe(true);
  hidden = false; shown = false; expect(exact.hidden!()).toBe(true);
});

/** As much of an element as a row uses. */
class Node {
  kids: (Node | string)[] = []; className = ""; type = ""; value = ""; defaultValue = ""; min = ""; max = ""; step = ""; disabled = false; textContent = ""; attrs: Record<string, string> = {};
  onchange?: () => void; onfocus?: () => void; onkeydown?: (e: any) => void; heard: Record<string, ((e: any) => void)[]> = {};
  get valueAsNumber() { return Number(this.value); }
  append(...of: (Node | string)[]) { this.kids.push(...of); }
  setAttribute(k: string, v: string) { this.attrs[k] = v; }
  addEventListener(k: string, f: (e: any) => void) { (this.heard[k] ??= []).push(f); }
  dispatchEvent(e: { type: string }) { (this.heard[e.type] ?? []).forEach((f) => f(e)); if (e.type === "change") this.onchange?.(); return true; }
  blur() {}
}
beforeEach(() => { vi.stubGlobal("document", { createElement: () => new Node() }); });
afterEach(() => { vi.unstubAllGlobals(); });

it("on a desk a slider has its name, a number to type and its track, and no button", () => {
  const range = new Node(), label = new Node(), did: number[] = [];
  Object.assign(range, { type: "range", min: "0", max: "9500", value: "500" });
  range.onchange = () => did.push(range.valueAsNumber);
  const { el } = sliderRow({ label: label as never, range: range as never, name: "Wall height", show: (v) => (v + 2500) / 1000 + " m", step: 500 }) as unknown as { el: Node };
  const [head, track] = el.kids as Node[], num = head!.kids[1] as Node, field = num.kids[0] as Node, unit = num.kids[1] as Node;
  expect([head!.kids[0], track]).toEqual([label, range]);
  expect([field.value, unit.textContent, range.attrs["aria-valuetext"], field.attrs["aria-label"]]).toEqual(["3", "m", "3 m", "Type wall height"]);
  field.value = "4.2"; field.onchange!();
  expect(did).toEqual([1700]);
  field.value = "x"; field.onchange!();
  expect([did.length, field.value]).toEqual([1, "4.2"]);
  // The arrow keys: a step, and with Shift the smallest one.
  const key = (code: string, shiftKey = false) => range.dispatchEvent({ type: "keydown", code, shiftKey, preventDefault() {} } as never);
  key("ArrowRight"); key("ArrowLeft", true);
  expect(did).toEqual([1700, 2200, 2199]);
  range.value = "9500"; key("ArrowUp");
  expect(did).toHaveLength(3);
});
it("a number past the end of the track goes to whoever takes it, and one within it moves the track", () => {
  const range = new Node(), did: number[] = [], more: number[] = [];
  Object.assign(range, { type: "range", min: "0", max: "256", value: "8" });
  range.onchange = () => did.push(range.valueAsNumber);
  const { el } = sliderRow({ label: new Node() as never, range: range as never, name: "Radius", show: (v) => v / 4 + " m", beyond: (n) => more.push(n) }) as unknown as { el: Node };
  const field = ((el.kids as Node[])[0]!.kids[1] as Node).kids[0] as Node;
  field.value = "320"; field.onchange!();
  field.value = "24"; field.onchange!();
  expect([more, did]).toEqual([[320], [96]]);
});
