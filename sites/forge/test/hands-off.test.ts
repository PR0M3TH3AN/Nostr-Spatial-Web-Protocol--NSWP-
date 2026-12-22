import { readFileSync } from "node:fs";
import { Group, Quaternion, Vector3 } from "three";
import { expect, it, vi } from "vitest";
import { Forge } from "../src/forge.js";

/** Forge's own headset frame with one right controller, on a map being sculpted. */
function headset() {
  const session = { visibilityState: "visible" as XRVisibilityState };
  const buttons = Array.from({ length: 6 }, () => ({ pressed: false, touched: false, value: 0 }));
  const right = { handedness: "right", gamepad: { axes: [0, 0, 0, 0], buttons } };
  const hand = Object.assign(new Group(), { visible: true });
  const xr = { isPresenting: true, getSession: () => session, getController: () => hand, getControllerGrip: () => hand };
  const f = { hand: undefined as number | undefined, begin: vi.fn((_at: unknown, i: number) => { f.hand = i; }), end: vi.fn(() => { f.hand = undefined; }),
    extend: vi.fn(), cancel: vi.fn(() => { f.hand = undefined; }), undo: vi.fn(), resize: vi.fn(), showBrush: vi.fn() };
  const own = {
    ...f, hands: [right, null], renderer: { xr }, offeredPalette: true, grabbing: false, ready: true, switching: false, playing: false, editing: true, mode: "add",
    kit: { head: new Vector3(), controls: { theme: { motion: 1 } } }, view: { active: false, reset() {}, stopArrival() {} }, wrist: {}, blockout: {}, pen: { enabled: false },
    aimOrigin: new Vector3(), aimRotation: new Quaternion(), aimDirection: new Vector3(), grips: [new Vector3(), new Vector3()], thumb: new Vector3(),
    repeatSize: [0, 0], triggerWas: [false, false], upper: [false, false], hit: () => new Vector3(),
  };
  const forge = Object.create(Forge.prototype) as Forge;
  for (const [k, value] of Object.entries(own)) Object.defineProperty(forge, k, { value, writable: true, configurable: true });
  // `begin`, `end` and `cancel` say which hand draws, as Forge's own do.
  Object.defineProperty(forge, "hand", { get: () => f.hand });
  const press = (i: number, on: boolean) => { buttons[i].pressed = on; };
  return { f, press, frame: () => forge.headsetFrame(), seen: (state: XRVisibilityState) => { session.visibilityState = state; } };
}

it("draws with the trigger while the world is in front, and ends the stroke when the headset's keyboard comes up", () => {
  const h = headset();
  h.frame();
  h.press(0, true);
  h.frame();
  h.frame();
  expect([h.f.begin.mock.calls.length, h.f.extend.mock.calls.length, h.f.end.mock.calls.length]).toEqual([1, 1, 0]);
  h.seen("visible-blurred");
  h.frame();
  expect([h.f.end.mock.calls.length, h.f.cancel.mock.calls.length]).toEqual([1, 0]);
});

it("hears no button while the headset's keyboard is open, and not the key still held as it closes until it is let go", () => {
  const h = headset();
  h.frame();
  h.seen("visible-blurred");
  for (const button of [0, 4, 5]) {
    h.press(button, true);
    h.frame();
    h.press(button, false);
    h.frame();
  }
  expect([h.f.begin, h.f.resize, h.f.undo].map((f) => f.mock.calls.length)).toEqual([0, 0, 0]);
  // The last key pressed is still down as the keyboard goes.
  h.press(0, true);
  h.press(5, true);
  h.frame();
  h.seen("visible");
  h.frame();
  h.frame();
  expect([h.f.begin, h.f.undo].map((f) => f.mock.calls.length)).toEqual([0, 0]);
  h.press(0, false);
  h.press(5, false);
  h.frame();
  h.press(0, true);
  h.press(5, true);
  h.frame();
  expect([h.f.begin, h.f.undo].map((f) => f.mock.calls.length)).toEqual([1, 1]);
});

it("reads no controller past the kit's rule", () => {
  expect(readFileSync(new URL("../src/forge.ts", import.meta.url), "utf8")).not.toMatch(/gamepad/);
});
