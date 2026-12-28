import { expect, it } from "vitest";
import { fingerWords } from "../src/finger-words.js";

it("leaves out what needs a mouse or keys, and taps where a mouse clicks", () => {
  expect(fingerWords("Pan · Wheel or pinch to zoom · Right drag to orbit · Double-click to walk")).toBe("Pan · Double-tap to walk");
  expect(fingerWords("Drag to sculpt. Scroll for radius.")).toBe("Drag to sculpt.");
  expect(fingerWords("Drag to paint · [ ] for brush radius")).toBe("Drag to paint");
  expect(fingerWords("Click to place a copy · Esc to finish")).toBe("Tap to place a copy");
});
it("keeps everything a finger can do, and never ends with nothing", () => {
  for (const hint of ["Tap or drag to move · Crosses need space", "Delete takes only this wall · Press it again for the whole room", "Drag on a surface. Release to build."]) expect(fingerWords(hint)).toBe(hint);
  expect(fingerWords("WASD to walk")).toBe("WASD to walk");
});
