// What covers the view, said by the kit's own parts (view-covers.ts): what a held thing keeps clear of, and what the
// item's own buttons keep above (docs/backlog/one-dart-gun-everywhere.md).
import { afterEach, describe, expect, it, vi } from "vitest";
import { addViewCover, barsAtFoot, keepAboveBars, viewCovers } from "../src/view-covers.js";

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("what covers the view", () => {
  it("is everything the parts say, read afresh each time, and nothing once a part stops saying it", () => {
    let tall = 60;
    stops.push(addViewCover(() => [{ x: 0, y: 700 - tall, width: 1100, height: tall }], "bar"));
    const stopButtons = addViewCover(() => [{ x: 900, y: 500, width: 78, height: 78 }], "buttons");
    expect(viewCovers()).toEqual([{ x: 0, y: 640, w: 1100, h: 60 }, { x: 900, y: 500, w: 78, h: 78 }]);
    tall = 110;
    expect(viewCovers(["bar"])).toEqual([{ x: 0, y: 590, w: 1100, h: 110 }]);
    stopButtons();
    expect(viewCovers(["buttons"])).toEqual([]);
  });

  it("drops an empty or unreadable box, and a part that throws", () => {
    stops.push(addViewCover(() => [{ x: 0, y: 0, width: 0, height: 10 }, { x: Number.NaN, y: 0, width: 5, height: 5 }]));
    stops.push(
      addViewCover(() => {
        throw new Error("gone");
      }),
    );
    expect(viewCovers()).toEqual([]);
  });

  it("says how much of the view's foot the bars cover, and the buttons keep above it as it changes", () => {
    vi.useFakeTimers();
    vi.stubGlobal("innerHeight", 700);
    let tall = 60;
    stops.push(addViewCover(() => [{ x: 200, y: 700 - tall, width: 600, height: tall }], "bar"));
    // Buttons at the foot are not a bar: they never push themselves up.
    stops.push(addViewCover(() => [{ x: 900, y: 600, width: 78, height: 100 }], "buttons"));
    expect(barsAtFoot()).toBe(60);
    const told: number[] = [];
    stops.push(keepAboveBars((foot) => told.push(foot)));
    tall = 120; // Fire and Reload joined a client's bar
    vi.advanceTimersByTime(300);
    expect(told).toEqual([60, 120]);
  });
});
