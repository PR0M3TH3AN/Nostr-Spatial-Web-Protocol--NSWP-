/**
 * The clock above the menu (ui/clock.ts): what it says, that it changes on the minute and is worked out no more often,
 * and its plate as the headset draws it. Where it stands on a real screen is `trials/menu-clock.mjs`.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { clockSays, createClock, onTheMinute } from "../src/ui/clock.js";
import { layClock, type Measure } from "../src/menu-drawing.js";
import { createControls } from "../src/ui/model.js";
import { SHEET_LOOK } from "../src/ui/sheet-look.js";

afterEach(() => vi.useRealTimers());
const plain = (s: string) => s.replace(/\s/g, " ");

describe("the clock above the menu", () => {
  it("writes the date and the hour as the browser's language does, with 12 hours or 24", () => {
    const at = new Date(2026, 11, 30, 21, 41, 7);
    expect(plain(clockSays(at, "en-US").day)).toBe("Wed, Dec 30");
    expect(plain(clockSays(at, "en-US").time)).toBe("9:41 PM");
    expect(clockSays(at, "de-DE").time).toBe("21:41");
    expect(clockSays(new Date(2026, 11, 30, 0, 5), "en-GB").time).toMatch(/^0?0:05$/);
    // Left to itself, the browser's own.
    expect(clockSays(at)).toEqual(clockSays(at, new Intl.DateTimeFormat().resolvedOptions().locale));
  });

  it("is worked out once a minute, however often it is asked", () => {
    let now = new Date(2026, 11, 30, 21, 41, 0).getTime();
    const clock = createClock(() => now);
    const first = clock();
    now += 59_999;
    expect(clock()).toBe(first);
    now += 1;
    expect(clock()).not.toBe(first);
    expect(clock()).toEqual(clockSays(new Date(now)));
    // Set back, too: a clock put right, or a device that slept.
    now -= 3 * 3_600_000;
    expect(clock()).toEqual(clockSays(new Date(now)));
  });

  it("is told as each minute begins, once, and no more after it is stopped", () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 30, 21, 41, 48) });
    const told: number[] = [];
    const stop = onTheMinute(() => told.push(new Date().getMinutes()));
    vi.advanceTimersByTime(11_900);
    expect(told).toEqual([]);
    vi.advanceTimersByTime(200);
    expect(told).toEqual([42]);
    vi.advanceTimersByTime(120_000);
    expect(told).toEqual([42, 43, 44]);
    expect(vi.getTimerCount()).toBe(1);
    stop();
    vi.advanceTimersByTime(300_000);
    expect([told.length, vi.getTimerCount()]).toEqual([3, 0]);
  });

  it("is laid out for the headset by the flat menu's measures: the date, then the time, inside the plate", () => {
    const measure: Measure = (text, font) => text.length * 0.55 * Number(/ ([\d.]+)px /.exec(font)![1]);
    const view = createControls({ title: "A world" }).view();
    const L = layClock(view, { day: "Wed, Dec 30", time: "9:41 PM" }, measure);
    const { clock: C, text: T } = SHEET_LOOK;
    const day = 11 * 0.55 * T.size * C.day;
    const time = 7 * 0.55 * T.size * C.time;
    expect(L.day.x).toBe(1 + C.pad[1]!);
    expect(L.time.x).toBeCloseTo(L.day.x + day + C.between, 6);
    expect(L.width).toBe(Math.ceil(L.time.x + time + C.pad[1]! + 1));
    expect(L.height).toBe(Math.ceil(2 + 2 * C.pad[0]! + T.size * C.time * C.line));
  });
});
