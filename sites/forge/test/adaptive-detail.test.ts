import { expect, it } from "vitest";
import { FrameBudget } from "../src/frame-budget.js";

function play(adaptive = true) {
  const b = new FrameBudget(adaptive), session = {};
  let now = 100;
  const advice = (scale = 1) => b.eyeAdvice(scale, [.6, 1, .75, 1]);
  function feed(ms: number, gap: number, work = 6, hz = 72, standing = true, xr = session) {
    const end = now + ms;
    while (now < end) b.frame(now += gap, hz, standing, work, xr);
  }
  return { b, feed, advice };
}

it("picks up a steady 60 at 72 only when opted in and recovers with hysteresis", () => {
  const legacy = play(false), { b, feed, advice } = play();
  legacy.feed(18000, 1000 / 60);
  expect([legacy.b.level, legacy.advice()]).toEqual([0, ""]);
  feed(5500, 1000 / 60);
  expect(b.level).toBe(0); // arrival and less than three seconds of evidence
  feed(12000, 1000 / 60);
  expect([b.level, b.pressure]).toEqual([2, 1]);
  expect(advice()).toBe("60 fps in play · Try 75% next session");
  expect(advice(.75)).toContain("Try 60%");
  expect(advice(.6)).toBe("");
  feed(2000, 1000 / 72);
  expect([b.level, advice()]).toEqual([2, ""]);
  feed(12000, 1000 / 72);
  expect([b.level, b.pressure]).toEqual([0, 0]);
});

it("lets early frames offset late ones and bounds the effect of isolated stalls", () => {
  const { b, feed, advice } = play();
  for (let i = 0; i < 40; i++) {
    for (let j = 0; j < 18; j++) { feed(1, 9); feed(1, 19); }
    feed(1, 200);
  }
  expect([b.level, advice()]).toEqual([0, ""]);
  feed(12000, 1000 / 60, 6, 60);
  expect(b.level).toBe(0);
});

it("withholds resolution advice for page pressure, missing clocks or unknown rate", () => {
  for (const work of [12, NaN, 0]) {
    const { b, feed, advice } = play();
    feed(16000, 25, work);
    expect(b.level).toBe(2);
    expect(advice()).toBe("");
  }
  const { feed, advice } = play();
  feed(16000, 25, 5, 0);
  expect(advice()).toBe("");
});

it("does not pool evidence across pauses, holds, loading or a fresh headset session", () => {
  const { b, feed, advice } = play();
  feed(9000, 25);
  expect([b.level, advice()]).toEqual([2, ""]);
  feed(1, 310);
  feed(3000, 25);
  feed(6000, 25, 6, 72, false);
  feed(3500, 25);
  expect(advice()).toBe("");
  b.hold();
  feed(20000, 25);
  expect([b.level, advice()]).toEqual([0, ""]);
  b.release();
  feed(3000, 25);
  expect([b.level, advice()]).toEqual([2, ""]);
  feed(3000, 25);
  expect(advice()).toContain("40 fps");
  feed(500, 25, 6, 72, false); // opening Travel leaves the last reading visible
  expect(advice()).toContain("40 fps");
  feed(1000, 25, 6, 72, true, {});
  expect([b.level, b.pressure, advice()]).toEqual([0, 0, ""]);
  feed(12000, 25);
  expect(advice()).toContain("40 fps");
  b.arrive();
  expect(advice()).toBe("");
  feed(12000, 25);
  b.reset();
  expect([b.level, b.pressure, advice()]).toEqual([0, 0, ""]);
});
