import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { heldPress, tapStays } from "../src/held-press.js";

const from = (type: string, target: object) => {
  const e = new Event(type);
  Object.defineProperty(e, "target", { value: target });
  Object.defineProperty(e, "composedPath", { value: () => [target] });
  return e;
};
const kind = (name: string) => { const it = { closest: (what: string) => (what.split(",").includes(name) ? it : null) }; return it; };
const button = kind("button"), slider = kind("input[type=range]"), field = { closest: () => null };
let panel: EventTarget, page: EventTarget, held: () => boolean;
const redraw = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  redraw.mockClear();
  panel = new EventTarget(); page = new EventTarget();
  held = heldPress(panel, page, redraw);
});
afterEach(() => vi.useRealTimers());

test("a button is held until its click", async () => {
  panel.dispatchEvent(from("pointerdown", button));
  await vi.advanceTimersByTimeAsync(5000);
  expect([held(), redraw.mock.calls.length]).toEqual([true, 0]);
  page.dispatchEvent(from("pointerup", button));
  panel.dispatchEvent(from("click", button));
  await vi.advanceTimersByTimeAsync(500);
  expect([held(), redraw.mock.calls.length]).toEqual([false, 1]);
});

test("a slider is held for as long as it is dragged, and the panel is drawn once it is let go", async () => {
  panel.dispatchEvent(from("pointerdown", slider));
  page.dispatchEvent(from("blur", field));
  await vi.advanceTimersByTimeAsync(5000);
  expect([held(), redraw.mock.calls.length]).toEqual([true, 0]);
  page.dispatchEvent(from("pointerup", slider));
  await vi.advanceTimersByTimeAsync(500);
  expect([held(), redraw.mock.calls.length]).toEqual([false, 1]);
});

test("a field that blurs under the press lets nothing go, the page's own blur does", async () => {
  panel.dispatchEvent(from("pointerdown", button));
  page.dispatchEvent(from("blur", field));
  await vi.advanceTimersByTimeAsync(500);
  expect([held(), redraw.mock.calls.length]).toEqual([true, 0]);
  page.dispatchEvent(new Event("blur"));
  await vi.advanceTimersByTimeAsync(500);
  expect([held(), redraw.mock.calls.length]).toEqual([false, 1]);
});

test("let go elsewhere, and a second press right after the first", async () => {
  panel.dispatchEvent(from("pointerdown", button));
  page.dispatchEvent(from("pointerup", field));
  await vi.advanceTimersByTimeAsync(50);
  panel.dispatchEvent(from("pointerdown", button));
  await vi.advanceTimersByTimeAsync(500);
  expect(held()).toBe(true);
  page.dispatchEvent(from("pointercancel", button));
  await vi.advanceTimersByTimeAsync(500);
  expect(held()).toBe(false);
});

test("what isn't a button holds nothing", () => {
  panel.dispatchEvent(from("pointerdown", field));
  expect(held()).toBe(false);
});

test("a finger's click stays with the canvas when its tap opened a sheet there", () => {
  const canvas = {}, sheet = {}, pressed = vi.fn(), win = new EventTarget();
  tapStays(win, () => canvas as EventTarget);
  win.addEventListener("click", (e) => pressed(e.target));
  const press = (down: object, click: object, pointerType = "touch", detail = 1) => {
    pressed.mockClear();
    win.dispatchEvent(Object.assign(from("pointerdown", down), { pointerType }));
    win.dispatchEvent(Object.assign(from("click", click), { detail }));
    return pressed.mock.calls.length;
  };
  expect(press(canvas, sheet)).toBe(0);
  expect(press(canvas, canvas)).toBe(1);
  // The next press on the sheet counts, as do a mouse's and one from a keyboard or a screen reader.
  expect(press(sheet, sheet)).toBe(1);
  expect(press(canvas, sheet, "mouse")).toBe(1);
  expect(press(canvas, sheet, "touch", 0)).toBe(1);
});
