// Words are shown as they were written, on time, with a voice or without one.
import { expect, it, vi } from "vitest";
import { lineLasts, type Speaking } from "../src/story-play.js";
import { fold } from "../src/story-words.js";
import { StoryVoice, type Player } from "../src/story-voice.js";
import { lab, MARLOW, SEVEN, speakers } from "./lab-scene.js";

const letters = (s: string) => [...s].length;
it("folds a line into rows without losing a letter", () => {
  const text = "Doctor, I would advise against that, because the reading is too high and the lamp above us has begun to swing about.";
  const rows = fold(text, 34, letters);
  expect(rows.join(" ")).toBe(text);
  expect([rows.length, Math.max(...rows.map(letters)) <= 34]).toEqual([4, true]);
  const long = "a".repeat(50) + " 🤖🤖🤖🤖🤖 b";
  expect(fold(long, 20, letters).map(letters).every((n) => n <= 20)).toBe(true);
  expect(fold(long, 20, letters).join("").replaceAll(" ", "")).toBe(long.replaceAll(" ", ""));
  expect(fold("🤖🤖🤖", 2, letters)).toEqual(["🤖🤖", "🤖"]);
  expect([fold("", 20, letters), fold("   ", 20, letters)]).toEqual([[], []]);
});

/** A player whose voices take `makes` seconds the first time, and last `lasts`. */
function voices(makes: number, lasts: number) {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  const kept = new Set<string>(), heard: string[] = []; let turn = 0, on = false;
  const player: Player = {
    get speaking() { return on; },
    stop() { turn++; on = false; },
    async speak(line, next, { output, speaking }) {
      const mine = ++turn; on = false;
      if (!kept.has(line.text)) { await new Promise((r) => setTimeout(r, 1000 * makes)); kept.add(line.text); }
      if (mine !== turn) return "cancelled";
      on = true; speaking(lasts);
      if (on && mine === turn) heard.push(output === (here as unknown) ? line.text : "silent: " + line.text);
      if (next) kept.add(next.text);
      return "played";
    },
  };
  const here = { here: true }, nowhere = { nowhere: true };
  const voice = new StoryVoice(player, { here, nowhere } as never, (id) => speakers.find((s) => s.id === id)?.voice);
  return { voice, player, heard, wait: (s: number) => vi.advanceTimersByTimeAsync(1000 * s) };
}
const spoken = (index: number, at = 0): Speaking => { const line = lab.lines[index]!; return { scene: 0, index, line, at, lasts: lineLasts(line.text, 98) }; };
it("speaks each line once, one after the other", async () => {
  const { voice, heard, wait } = voices(0.2, 1.4);
  for (const i of [0, 1, 2, 3]) { for (let k = 0; k < 5; k++) voice.say(spoken(i), 1, lab.lines[i + 1]); await wait(2); }
  expect(heard).toEqual(lab.lines.map((l) => l.text));
  voice.say(undefined, 1); voice.say(spoken(0), 2); await wait(1);
  expect(heard).toHaveLength(5);
});
it("a voice that comes too late to fit is left out, and the next one is heard", async () => {
  const { voice, heard, wait } = voices(1.5, 1.4);
  voice.say(spoken(0), 1, lab.lines[1]); await wait(2);
  voice.say(spoken(1), 1); await wait(2);
  expect(heard).toEqual([lab.lines[1]!.text]);
  // Made by now.
  voice.say(spoken(0), 2); await wait(1);
  expect(heard).toEqual([lab.lines[1]!.text, lab.lines[0]!.text]);
});
it("the first voice is made ahead without a sound, and never cuts off one that is heard", async () => {
  const { voice, heard, wait, player } = voices(1.5, 1.4);
  voice.prepare(SEVEN, lab.lines[0]!.text); voice.prepare(SEVEN, lab.lines[0]!.text); await wait(2);
  expect([heard, player.speaking]).toEqual([[], false]);
  voice.say(spoken(0), 1); await wait(0.1);
  expect(heard).toEqual([lab.lines[0]!.text]);
  voice.prepare(MARLOW, lab.lines[1]!.text); await wait(0.1);
  expect(player.speaking).toBe(true);
});
it("who comes in the middle of a line reads it, and hears the next", async () => {
  const { voice, heard, wait } = voices(0.1, 1.4);
  voice.say(spoken(1, 0.9), 1, lab.lines[2]); await wait(1);
  expect(heard).toEqual([]);
  voice.say(spoken(2), 1); await wait(1);
  expect(heard).toEqual([lab.lines[2]!.text]);
});
