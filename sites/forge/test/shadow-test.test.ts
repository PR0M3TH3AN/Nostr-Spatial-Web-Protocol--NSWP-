import { expect, it, vi } from "vitest";
import * as T from "three";
import { lateness, shadeSteps, shadowAnswers, shadowPages, shadowsBefore, shadowsChanged, shadowsSent, shadowVerdict, type Shade, type ShadowPart, type ShadowStep } from "../src/shadow-test.js";
import { shadowReport } from "../src/speed-report.js";
import { Atmosphere } from "../src/atmosphere.js";
import type { Ran } from "../src/ran.js";

vi.mock("nswp-sdk/three", async (real) => ({ ...(await real<object>()), runningBuild: () => "b".repeat(32) }));

type Change = Partial<Record<Shade, Partial<ShadowStep>>>;
/** Both pages. `at` changes the steps of one place. */
const run = (at: Record<string, Change> = {}): ShadowPart[] => shadowPages.map((page) => ({
  build: "b".repeat(32), map: page.map, session: "xr", level: 0, reach: 80, timed: true, overlap: false, hz: 72,
  visit: { foveationAsked: 100, vrMinutes: 3, runInVisit: 1, tileSmoothing: true },
  drawn: { route: "projection", width: 1680, height: 1760, samples: 4, backend: "opengles" },
  steps: page.places.flatMap((place) => shadeSteps.map((shade) => ({
    place, shade, frames: shade === "off" ? 450 : 440, calls: 100, triangles: 200000, gpuMs: shade === "off" ? 20 : 20.8, MHz: 545, seconds: 9, late: 300, longestMs: shade === "redrawn" ? 60 : 45, ...at[place]?.[shade],
  }))),
}));
const says = (parts: ShadowPart[]) => shadowAnswers(parts).map((a) => a.says);

it("says in plain words what the shadows cost, and one place where that is too much decides", () => {
  expect(says(run())).toEqual(["cheap", "cheap", "cheap"]);
  expect(shadowVerdict(run())).toBe("Sun shadows are cheap on this headset.");
  // As a Quest 3S draws the fires today: far from 72, and the test still has an answer.
  expect(shadowAnswers(run())[0]!.line).toBe("Fires: 0.8 ms more, 4% · 45 pictures a second without, 44 with");
  expect(shadowVerdict(run({ forest: { on: { gpuMs: 22.5 } } }))).toBe("Sun shadows cost too much for now, at the forest.");
  expect(shadowVerdict(run({ jungle: { on: { gpuMs: 21.5 } } }))).toBe("Sun shadows cost a little, at the jungle.");
  // The same time at a slower clock is less work.
  expect(shadowAnswers(run({ fires: { on: { gpuMs: 22, MHz: 492 } } }))[0]).toMatchObject({ says: "cheap", ms: expect.closeTo(-.14, 1) });
});
it("tells a walk that hitches from shadows that are only drawn", () => {
  const parts = run({ fires: { redrawn: { longestMs: 95 } } });
  expect(shadowAnswers(parts)[0]).toMatchObject({ says: "cheap", hitch: true, line: expect.stringContaining("waits 50 ms longer when they are redrawn") });
  expect(shadowVerdict(parts)).toBe("Sun shadows are cheap on this headset. Redrawing them holds a picture up, so a walk would hitch at the fires.");
});
it("gives no answer where something else spoils it, and says what", () => {
  const first = (change: Change) => shadowAnswers(run({ fires: change }))[0]!;
  expect(first({ on: { out: true } })).toMatchObject({ says: "none", line: expect.stringContaining("weren't as asked") });
  expect(first({ on: { gpuMs: null } }).line).toContain("isn't known");
  expect(first({ redrawn: { seconds: 5 } }).line).toContain("too few readings");
  const drifted = run(); drifted[0]!.steps[5]!.gpuMs = 24;
  expect(shadowAnswers(drifted)[0]!.line).toContain("the two without shadows differ by 17%");
  expect(shadowVerdict(drifted)).toBe("No full answer: nothing can be said about the fires.");
});
it("goes there and back at each place, and hands its first page over only whole", () => {
  expect([...shadeSteps].reverse()).toEqual([...shadeSteps]);
  const [one, two] = run() as [ShadowPart, ShadowPart];
  expect(shadowsBefore(JSON.parse(JSON.stringify([one])))).toHaveLength(1);
  expect(shadowsBefore([{ ...one, steps: one.steps.slice(1) }])).toEqual([]);
  expect(shadowsBefore([one, two])).toEqual([]);
  expect(shadowsBefore("x")).toEqual([]);
  expect(shadowsChanged([one], two)).toBe("");
  expect(shadowsChanged([one], { ...two, hz: 90 })).toContain("refresh rate");
  expect(shadowsChanged([one], { ...two, build: "c" })).toContain("updated");
});
it("counts late pictures against the headset's own refresh", () => {
  expect(lateness([13.9, 14, 27.8, 41.66], 72)).toEqual({ late: 2, longestMs: 41.7 });
  expect(lateness([], 72)).toEqual({ late: 0, longestMs: 0 });
});
it("sends figures only, small enough, and nothing without the browser's graphics times", () => {
  const sent = shadowsSent(run())!;
  expect(sent.shadowPages).toHaveLength(2);
  expect(sent.shadowSteps).toHaveLength(18);
  expect(sent.shadowSteps[1]).toEqual([440, 2080, 545, 9, 100, 200000, 300, 45, 1]);
  expect(shadowsSent(run().slice(1))).toBeNull();
  expect(shadowsSent(run().map((p) => ({ ...p, timed: false })))).toBeNull();
  const more = { drawn: run()[0]!.drawn, visit: run()[0]!.visit, graphics: "bitbrowser", load: null, chips: [] } as never;
  const readout = { kind: "forge-readout", version: 1, test: "bellwater640", mapName: "bellwater640", build: "b".repeat(8), map: "a".repeat(8), session: "xr", eyes: 2, hz: 72, level: 0, reach: 80, warmupS: 1, seconds: 10, rows: [] } as never;
  const ran = { day: "2026-12-24", device: "quest-3s", browser: "bitbrowser", session: "xr" } as unknown as Ran;
  const body = shadowReport(readout, more, run(), { ran }, "b".repeat(32));
  expect(body).toMatchObject({ v: 12, test: "shadows" });
  expect(JSON.stringify(body).length).toBeLessThan(4096);
});
it("switches the shadows for the test and gives back what this device's person had chosen", () => {
  const air = () => new Atmosphere(new T.Scene(), new T.Group(), new T.DirectionalLight(), new T.HemisphereLight());
  const a = air(); a.shadowsHere = false;
  const hold = a.holdStart();
  hold.show(true); expect([a.shadowsHere, hold.same()]).toEqual([true, true]);
  hold.show(false); hold.release(); expect(a.shadowsHere).toBe(false);
  // Somebody who presses the switch meanwhile keeps what they pressed, and the test hears of it.
  const b = air(), held = b.holdStart(); held.show(false); b.shadowsHere = true;
  expect(held.same()).toBe(false); held.release(); expect(b.shadowsHere).toBe(true);
});
