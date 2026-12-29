import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Group, type MeshBasicMaterial, Vector3 } from "three";
import { createControls } from "../src/ui/model.js";
import { createSaidLine, SAID_LINE } from "../src/said-line.js";
import { ON_THE_WRIST } from "../src/arm-up.js";

/**
 * Where to look for what they just opened comes before what was being said, and doesn't lose it: found in a made-up
 * headset (2026-12-28), where the note from arriving held "It's on your wrist." back until the menu had been given up on.
 */
let clock = 0;
beforeEach(() => {
  clock = 100_000;
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  const context = new Proxy({ measureText: (s: string) => ({ width: s.length * 8 }) }, { get: (target, key) => Reflect.get(target, key) ?? (() => {}) });
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }) });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function saying() {
  const controls = createControls({ title: "Gallery" });
  const line = createSaidLine(controls);
  const [head, look, parent] = [new Vector3(0, 1.6, 0), new Vector3(0, 0, -1), new Group()];
  /** So many seconds on, a frame each twentieth. */
  const go = (s = 0.05, presenting = true) => {
    for (let i = Math.round(s / 0.05); i > 0; i--) {
      clock += 50;
      line.update(0.05, head, look, parent, presenting);
    }
    return line.showing;
  };
  return { controls, line, go, waits: (words: string) => void (controls.rowsNow!.waits = words) };
}
const NOTICE = ["You are in the room", "Others here can see you."] as const;

it("says it at once over the note from arriving, which is back with its More once the menu is on the arm", () => {
  const { controls, line, go, waits } = saying();
  controls.say(...NOTICE);
  expect(go(1)).toBe(NOTICE[0]);
  waits(ON_THE_WRIST.line);
  expect(go()).toBe(ON_THE_WRIST.line);
  expect(line.pressable).toBe(false);
  // Faded in over 0.15 s, and at its full strength for as long as it waits.
  const strength = () => (line.object.material as MeshBasicMaterial).opacity;
  go(0.2);
  expect(strength()).toBe(1);
  go(1.8);
  expect(strength()).toBe(1);
  waits("");
  expect(go()).toBe(NOTICE[0]);
  expect(line.pressable).toBe(true);
  // For the time it had left, and no longer: a second of its 4.2 was over.
  expect(go(2.9)).toBe(NOTICE[0]);
  expect(go(0.5)).toBe("");
});

it("gives a note back as it stood, with its rest open where More was pressed", () => {
  const { controls, line, go, waits } = saying();
  controls.say(...NOTICE);
  go();
  controls.signal("said:more");
  const whole = "You are in the room. Others here can see you.";
  expect(go()).toBe(whole);
  waits(ON_THE_WRIST.line);
  expect(go()).toBe(ON_THE_WRIST.line);
  waits("");
  expect(go()).toBe(whole);
  expect(line.pressable).toBe(false);
});

it("what is said while it waits comes first, as anything newer does, and takes the older note's place", () => {
  const { controls, go, waits } = saying();
  controls.say(...NOTICE);
  go();
  waits(ON_THE_WRIST.line);
  go();
  controls.say("Your microphone is on.");
  expect(go(1)).toBe("Your microphone is on.");
  expect(go(4)).toBe(ON_THE_WRIST.line);
  waits("");
  expect(go()).toBe("");
});

it("doesn't bring back a note that was as good as over, nor one from long before", () => {
  const { controls, go, waits } = saying();
  controls.say("Put away.");
  go(3.8);
  waits(ON_THE_WRIST.line);
  expect(go(1)).toBe(ON_THE_WRIST.line);
  waits("");
  expect(go()).toBe("");
  controls.say("Put away.");
  go();
  waits(ON_THE_WRIST.line);
  go(SAID_LINE.keeps + 1);
  waits("");
  expect(go()).toBe("");
});

it("the next one that waits comes at once as well, and says its own words", () => {
  const { controls, go, waits } = saying();
  waits(ON_THE_WRIST.line);
  expect(go()).toBe(ON_THE_WRIST.line);
  waits("BitLogin is asking. Look at your wrist.");
  expect(go()).toBe("BitLogin is asking. Look at your wrist.");
  waits("");
  expect(go()).toBe("");
  controls.say("Copied.");
  go();
  waits(ON_THE_WRIST.line);
  expect(go()).toBe(ON_THE_WRIST.line);
});

it("nothing comes back after the headset was taken off", () => {
  const { controls, go, waits } = saying();
  controls.say(...NOTICE);
  go();
  waits(ON_THE_WRIST.line);
  go();
  waits("");
  go(0.05, false);
  expect(go()).toBe("");
});

it("a note taken back while another line stands in its place doesn't come back", () => {
  const { controls, go, waits } = saying();
  controls.say(...NOTICE);
  go();
  waits(ON_THE_WRIST.line);
  go();
  controls.unsay(NOTICE[0]);
  // The line that waits is another, and stays.
  expect(go(1)).toBe(ON_THE_WRIST.line);
  waits("");
  expect(go()).toBe("");
});
