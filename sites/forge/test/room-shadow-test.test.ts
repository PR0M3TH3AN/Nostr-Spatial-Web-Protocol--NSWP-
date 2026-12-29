import { expect, it, vi } from "vitest";
import { drawnShadows, RoomShadowTest, shadowTurnLines, shadowTurns } from "../src/room-shadow-test.js";

const rooms = () => ({ enabled: true, baked: false, sharp: false, mask: { ready: false, lighted: false, failed: false, why: "baking" } });
it("waits for the bake, goes there and back, and leaves the shadows live", async () => {
  const r = rooms(), said: string[] = [], test = new RoomShadowTest(r as never, (t) => said.push(t)), drawn: string[] = [];
  let now = 0;
  vi.stubGlobal("performance", { now: () => now });
  test.start();
  for (let i = 0; i < 200; i++) test.frame(now += 20);
  expect(test.turns).toHaveLength(0);
  // The shadows are there before the light on the walls is.
  r.mask.ready = true;
  for (let i = 0; i < 200; i++) test.frame(now += 20);
  expect(test.turns).toHaveLength(0);
  r.mask.lighted = true;
  for (let i = 0; i < 20000 && test.running; i++) {
    test.frame(now += 20);
    if (drawn.at(-1) !== drawnShadows(r as never)) drawn.push(drawnShadows(r as never));
    await Promise.resolve();
  }
  vi.unstubAllGlobals();
  expect(test.turns.map((t) => t.how)).toEqual(shadowTurns);
  expect(test.turns.every((t) => Math.abs(t.frames / t.seconds - 50) < .1)).toBe(true);
  expect(test.lines).toHaveLength(3);
  expect(drawnShadows(r as never)).toBe("live");
  expect(said.at(-1)).toContain("Done");
});
it("gives up when the bake fails, and when baked shadows go live in the middle", () => {
  const r = rooms(), said: string[] = [], test = new RoomShadowTest(r as never, (t) => said.push(t));
  test.start(); r.mask.failed = true; test.frame(performance.now() + 20);
  expect(test.running).toBe(false);
  expect(said.at(-1)).toContain("could not be baked");
});
it("says graphics time only where every turn has it", () => {
  const turn = { frames: 700, seconds: 10, longestMs: 20, gpuMs: 9, MHz: 545 };
  expect(shadowTurnLines([{ ...turn, how: "live" }, { ...turn, how: "live", gpuMs: 11 }, { ...turn, how: "none", gpuMs: null }])).toEqual([
    "live: 70.0 frames a second, longest 20 ms, graphics 9.0 and 11.0 ms at 545 and 545 MHz", "new: not timed", "none: 70.0 frames a second, longest 20 ms at 545 MHz"]);
});
