import { afterEach, expect, it, vi } from "vitest";
import { VISITOR_DEFAULTS } from "@nswp/core";
import { startsIntense } from "../src/fps.js";
import { arriveWith } from "../src/settings.js";
import { signalCue } from "../src/sound.js";
import { mayAskDeskMoving } from "../src/ask-once.js";

afterEach(() => {
  arriveWith({});
  vi.unstubAllGlobals();
});

it("uses mouse look immediately at a desk and respects explicit choices without storage", () => {
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("fine") }));
  vi.stubGlobal("localStorage", { getItem: () => { throw Error("unavailable"); } });
  expect(startsIntense(false)).toBe(true);
  expect(mayAskDeskMoving()).toBe(false);
  vi.stubGlobal("localStorage", { getItem: () => "0" });
  expect(startsIntense(false)).toBe(false);
  arriveWith({ intense: true });
  expect(startsIntense(false)).toBe(true);
  arriveWith({ intense: false });
  expect(startsIntense(true)).toBe(false);
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("coarse") }));
  arriveWith({ intense: true });
  expect(startsIntense(true)).toBe(false);
  expect(VISITOR_DEFAULTS.handPointers).toBe(false);
});

it("only chimes for a private message and a room join, leaving interaction audio alone", () => {
  expect(signalCue("message")).toBe("notice");
  expect(signalCue("join")).toBe("join");
  for (const name of ["notice", "arrive", "chat", "heard", "leave", "error", "unrecognized"]) expect(signalCue(name)).toBeUndefined();
  for (const name of ["press", "grab", "cross"]) expect(signalCue(name)).toBe(name);
});
