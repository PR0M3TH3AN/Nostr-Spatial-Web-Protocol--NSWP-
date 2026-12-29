import { expect, it } from "vitest";
import before from "./effects-before.json" with { type: "json" };
import { play, worlds } from "./effects-before.js";

it.each(Object.keys(worlds))("plays %s from an older world exactly as before the particle editor", (name) => {
  expect(play(worlds[name])).toEqual((before as Record<string, unknown>)[name]);
});
