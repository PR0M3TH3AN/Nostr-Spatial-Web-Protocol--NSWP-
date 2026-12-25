import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createControls, sayStays } from "../src/ui/model.js";

/**
 * The menu's own lines while something that must be read is up (`Controls.holdSays`): "You are in the room" never comes
 * over "It's yours", and isn't lost either.
 */
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const stand = () => {
  const controls = createControls({ title: "Grove" });
  const heard: string[] = [];
  controls.onSay((text, more, how) => void heard.push([text, more, how?.large && "large"].filter(Boolean).join("|")));
  return { controls, heard };
};

it("keeps a line back until every hold is let go, and then says each in turn, for as long as it always is", () => {
  const { controls, heard } = stand();
  const [one, two] = [controls.holdSays(), controls.holdSays()];
  controls.say("You are in the room", "Everybody here hears you.");
  controls.say("Ada came in");
  // Said again, it is said once.
  controls.say("You are in the room", "Everybody here hears you.");
  one();
  one();
  expect(heard).toEqual([]);
  two();
  expect(heard).toEqual(["Ada came in"]);
  vi.advanceTimersByTime(sayStays("Ada came in"));
  expect(heard).toEqual(["Ada came in", "You are in the room|Everybody here hears you."]);
});

it("stops in the middle as another purchase begins, and goes on after it", () => {
  const { controls, heard } = stand();
  const go = controls.holdSays();
  controls.say("One");
  controls.say("Two");
  go();
  const again = controls.holdSays();
  vi.advanceTimersByTime(60_000);
  expect(heard).toEqual(["One"]);
  again();
  expect(heard).toEqual(["One", "Two"]);
});

it("says at once what they need at once, and what their own press in the menu brings", async () => {
  const { controls, heard } = stand();
  controls.holdSays();
  controls.say("Your microphone is on", undefined, { now: true });
  controls.say("Lantern is yours", undefined, { now: true, large: true });
  controls.addSection({ id: "x", label: "X", icon: "bag" });
  controls.add({ id: "a", section: "x", icon: "bag", label: "A", act: () => controls.say("Copied") });
  controls.run("a");
  await vi.advanceTimersByTimeAsync(1);
  controls.say("Ada came in");
  expect(heard).toEqual(["Your microphone is on", "Lantern is yours|large", "Copied"]);
});

it("keeps the newest six", () => {
  const { controls, heard } = stand();
  const go = controls.holdSays();
  for (let i = 0; i < 9; i++) controls.say(`${i}`);
  go();
  vi.advanceTimersByTime(600_000);
  expect(heard.join("")).toBe("345678");
});
