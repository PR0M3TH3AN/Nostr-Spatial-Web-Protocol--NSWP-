import { it, expect, vi } from "vitest";
import { Circuits } from "../src/circuits.js";
import { readRules, receivers, traceLabel, type PlayRule } from "../src/play-rules.js";
import { layout, studio } from "../src/voxel/studio.js";
import { difference, applyEdit } from "../src/collaboration.js";
import { newRecipe, stateRoot } from "../src/voxel/recipe.js";
import { site } from "../src/fx-data.js";

const alarm: PlayRule = { when: "depleted", channel: 6, set: "on", require: 4, once: true };
const clear: PlayRule = { when: "recovered", channel: 6, set: "off" };

it("round-trips rule cards and removes the last one without changing a legacy hash", async () => {
  const a = studio(), b = layout({ ...a, rules: [alarm, clear] });
  const r = { ...newRecipe(1), studio: a };
  const edited = applyEdit(r, difference(a, b));
  expect(edited.studio?.rules).toEqual([alarm, clear]);
  expect(await stateRoot(edited)).not.toEqual(await stateRoot(r));
  expect(await stateRoot(applyEdit(edited, difference(b, a)))).toEqual(await stateRoot(r));
  expect(layout({ ...a, rules: [] })).not.toHaveProperty("rules");
  expect(readRules(Array(8).fill(alarm))).toHaveLength(8);
  for (const rules of [null, "depleted", Array(9).fill(alarm), [null],
    ...[{when:"constructor"}, {when:"__proto__"}, {when:"enter"}, {when:"leave", area:17},
      {area:1}, {channel:0}, {channel:"1"}, {channel:1.5}, {require:17},
      {set:"call"}, {once:1}, {call:"travel"}].map(o => [{...alarm,...o}])])
    expect(() => layout({ ...a, rules })).toThrow(/Director/);
});

it("records failed conditions without consuming a one-shot or publishing a switch", () => {
  const s = new Circuits(), changed = vi.fn(), sent = vi.fn();
  s.startRules([alarm, clear]);
  s.onSwitch(changed);
  s.onSignal(sent);
  const sample = (hp: number) => s.rules!.sample(hp, 100, false);
  sample(0);
  sample(4);
  sample(0);
  expect(s.trace).toHaveLength(1);
  expect(traceLabel(studio(), s.trace[0])).toContain("NEEDS 4");
  s.reconcile(8, 8);
  sample(25);
  expect(s.trace[0].reason).toBe("ALREADY OFF");
  expect(changed).not.toHaveBeenCalled();
  expect(sent).not.toHaveBeenCalled();
  sample(0);
  for(let i = 0; i < 100; i++) sample(0);
  expect(s.active(6)).toBe(true);
  sample(24);
  expect(s.active(6)).toBe(true);
  sample(25);
  sample(0);
  expect(s.active(6)).toBe(false);
  expect(sent).toHaveBeenCalledTimes(2);
  s.reset();
  expect(s.rules).toBeUndefined();
  s.startRules([alarm]);
  s.send(4,true);
  sample(0);
  expect(s.active(6)).toBe(true);
});

it("filters area channels, reads the entered level and never recurses from device outputs", () => {
  const s = new Circuits();
  s.startRules([{when:"enter",area:2,channel:4,require:2,set:"toggle"},
    {when:"leave",area:2,channel:8,set:"on"},{when:"enter",area:4,channel:7,set:"on"}]);
  const z = {id:"gate-area",channel:2};
  s.volume({...z,channel:3},"enter");
  s.volume(z,"use");
  expect(s.active(4)).toBe(false);
  s.volume(z,"enter");
  expect(s.active(4)).toBe(true);
  expect(s.active(7)).toBe(false);
  s.volume(z,"leave");
  expect(s.active(8)).toBe(true);
  s.volume(z,"enter");
  expect(s.active(4)).toBe(false);
});

it("distinguishes choosing directions from a refill or an ordinary marker signal", () => {
  const s = new Circuits();
  s.startRules([{ when: "refill", channel: 16, set: "on" },
    { when: "trail", channel: 3, set: "on", require: 16 }]);
  s.rules!.refill();
  s.toggleFromMenu(2);
  expect(s.active(3)).toBe(false);
  s.revealTrail(2);
  expect(s.active(3)).toBe(true);
});

it("rearms tank thresholds only after a refill and greets once per play", () => {
  const s = new Circuits();
  s.startRules([{when:"low-air",channel:1,set:"toggle"},{when:"no-air",channel:2,set:"toggle"},
    {when:"refill",channel:3,set:"on"},{when:"greeting",channel:16,set:"toggle"}]);
  const c = s.rules!;
  c.sample(100,26,false);
  expect(s.trace).toHaveLength(0);
  c.sample(100,25,true);
  expect(s.active(1)).toBe(true);
  expect(s.active(2)).toBe(false);
  c.sample(100,0,false);
  c.sample(100,0,true);
  expect(s.trace).toHaveLength(3);
  c.refill();
  c.sample(100,0,true);
  expect([1,2,3,16].map(ch=>s.active(ch))).toEqual([false,false,true,true]);
  for (let i=0;i<100;i++) s.refused(1,"valve","LOCKED");
  expect(s.trace).toHaveLength(16);
  expect(receivers({...studio(),rules:[alarm], effects:[{...site("Lamp"), channel:4}]},4))
    .toEqual(["Lamp","Condition"]);
});
