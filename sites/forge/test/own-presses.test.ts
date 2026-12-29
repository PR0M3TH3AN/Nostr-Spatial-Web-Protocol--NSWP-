import { expect, it } from "vitest";
import { ownPresses } from "../src/own-presses.js";
it("the tap that opens a panel doesn't press what comes to lie under the finger", () => {
  let now = 1000;
  const panel = new EventTarget(), own = ownPresses(panel, () => now), pressed: number[] = [];
  panel.addEventListener("click", (e) => pressed.push((e as MouseEvent).detail));
  const click = (detail = 1) => panel.dispatchEvent(Object.assign(new Event("click", { cancelable: true }), { detail }));
  own.opened();
  expect(click()).toBe(false);
  expect(pressed).toEqual([]);
  // A key, or the Forge itself.
  click(0);
  expect(pressed).toEqual([0]);
  // The next tap is meant, however fast it comes.
  panel.dispatchEvent(new Event("pointerdown")); click();
  expect(pressed).toEqual([0, 1]);
  own.opened(); now += 800; click();
  expect(pressed).toEqual([0, 1, 1]);
});
