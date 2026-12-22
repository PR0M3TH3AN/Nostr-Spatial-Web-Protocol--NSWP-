import { expect, it } from "vitest";
import { StrokeClock } from "../src/stroke-clock.js";

const work = [{ fieldMs: 4, meshMs: 6 }, { fieldMs: 1, meshMs: 2 }];

it("times drawing from the oldest point a batch adds to the end of the frame that shows it", () => {
  const c = new StrokeClock();
  c.begin(100);
  c.point(100);
  const first = c.send(100, 2);
  // Two more points wait while the first batch is made.
  c.point(150);
  c.point(190);
  c.drew(first, 180, 184, work);
  expect(c.reading().behind).toBeUndefined();
  c.frame(200);
  const second = c.send(200, 5);
  c.drew(second, 380, 390, work);
  c.frame(400);
  expect(second).toMatchObject({ asked: 150, points: 2, patches: 5, workMs: 13, slowestMs: 10 });
  expect(c.reading()).toEqual({ behind: [100, 250], after: undefined });
});

it("times letting go to the finished ground, for every stroke one commit finishes", () => {
  const c = new StrokeClock();
  c.begin(0);
  c.release(7, 1000);
  c.begin(1100);
  c.release(8, 1400);
  c.release(9, 1500);
  c.land(8, { started: 1010, prepared: 1100, meshed: 1500 }, 1510, work);
  c.frame(1520);
  c.frame(9000);
  expect(c.ends[0]).toMatchObject({ began: 0, released: 1000, prepared: 1100, shown: 1520, patches: 2 });
  expect(c.ends[2]!.shown).toBeUndefined();
  expect(c.reading().after).toEqual([120, 520]);
});

it("forgets points a finished or cancelled stroke never showed", () => {
  const c = new StrokeClock();
  c.begin(0);
  c.point(5);
  c.release(1, 10);
  c.begin(500);
  c.point(500);
  expect(c.send(510, 1)).toMatchObject({ asked: 500, points: 1 });
  c.clear();
  expect(c.reading()).toEqual({ behind: undefined, after: undefined });
});
