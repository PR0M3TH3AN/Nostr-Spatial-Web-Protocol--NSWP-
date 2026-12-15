import { it, expect } from "vitest";
import { RangerRadio, newRanger, shuffleVoice, readRanger } from "../src/ranger.js";
import { layout, studio } from "../src/voxel/studio.js";

it("greets once and only rearms a warning after a confirmed refill", () => {
  const r = new RangerRadio();
  expect(r.approach(false)).toBe(false);
  expect(r.approach(true)).toBe(true);
  expect(r.approach(true)).toBe(false);
  expect(r.low(25, false)).toBe(false);
  expect(r.low(26, true)).toBe(false);
  expect(r.low(25, true)).toBe(true);
  expect(r.low(24, true)).toBe(false);
  r.refill(false);
  expect(r.low(10, true)).toBe(false);
  r.refill(true);
  expect(r.low(25, true)).toBe(true);
});
it("stores resolved values, respects locks and rejects non-data options", () => {
  const r = newRanger();
  const voice = shuffleVoice(r.voice, new Set(["pitch"]), () => 0);
  expect(voice.pitch).toBe(r.voice.pitch);
  expect(voice.shape).toBe(0);
  expect(layout({ ...studio(), ranger: { ...r, voice } }).ranger?.voice).toEqual(voice);
  for (const invalid of [
    { pitch: NaN },
    { pace: 1000 },
    { shape: -1 },
    { engine: "https://host" },
    { url: "requested" },
    { language: "unknown" },
  ])
    expect(() => readRanger({ ...r, voice: { ...voice, ...invalid } })).toThrow();
  for (const greeting of ["<code>", " ", "X".repeat(121), "a\nB"])
    expect(() => readRanger({ ...r, greeting })).toThrow();
});

import { DialogueRunner, memoryStore } from "nswp-sdk/dialogue";
import { stationActor } from "../src/ranger.js";
import { stationTalk, trailChoice } from "../src/ranger-talk.js";
import { Circuits } from "../src/circuits.js";
const mira = { ...stationActor("addecaf00103", "addecaf00101"), trail: 2 };
it("keeps old radio recipes intact and rejects malformed station actors", () => {
  const r = newRanger();
  expect(readRanger(r)).toEqual(r);
  expect(readRanger({ ...r, actor: mira }).actor).toEqual(mira);
  for (const change of [
    { id: "bad" },
    { name: " " },
    { station: 1 },
    { directions: "" },
    { trail: 17 },
    { trail: 1.5 },
    { call: "danger" },
  ]) {
    expect(() => readRanger({ ...r, actor: { ...mira, ...change } as typeof mira })).toThrow();
  }
});
it("checks the station again when a visitor answers, emitting one Director effect per visit", () => {
  const signals = new Circuits();
  const seen: string[] = [];
  signals.onSignal((e) => seen.push(e.source));
  let near = true,
    filled = false;
  const quest = trailChoice(
    () => near,
    () => filled,
    () => signals.revealTrail(2),
  );
  const runner = new DialogueRunner(stationTalk(mira, "Hello."), {
    world: "forge",
    visitor: "me",
    store: memoryStore(),
    say: () => {},
    state: () => quest.phase(),
    play: quest.play,
  });
  const choices = () => runner.open().options.map((o) => o.say);
  expect(choices()).not.toContain("Show the ridge trail.");
  quest.play("reveal-trail");
  filled = true;
  expect(choices()[0]).toBe("Show the ridge trail.");
  near = false;
  runner.choose(0);
  expect(seen).toEqual([]);
  near = true;
  runner.open();
  runner.choose(0);
  expect(signals.active(2)).toBe(true);
  signals.toggleFromMenu(2);
  quest.play("reveal-trail");
  expect(choices()).not.toContain("Show the ridge trail.");
  expect(seen).toEqual(["ranger", "game-menu"]);
  expect(signals.active(2)).toBe(false);
});
