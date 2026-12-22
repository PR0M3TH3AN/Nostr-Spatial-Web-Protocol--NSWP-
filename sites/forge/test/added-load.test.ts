import { afterEach, expect, it, vi } from "vitest";
import { disturbedLine, findLoops, partsLine, partsOf, stepsLines, stepsVerdict, vrLine, vrOf } from "../src/added-load.js";
import { TestClock, type ReadoutRow } from "../src/test-readout.js";

afterEach(() => vi.restoreAllMocks());

const vr = { hz: 72, foveationLevel: 2, cpuLevel: 4, gpuLevel: 4, cpuMHz: [1382, 1382], busiestCorePct: [70, 95], overlapFrames: null, positionAgeMs: [5560, 6950, 6812] };

it("takes how the headset was set whole or not at all, and never fills a gap", () => {
  expect(vrOf({ ...vr, more: "x" })).toEqual(vr);
  expect(Object.keys(vrOf(vr)!)).toEqual(Object.keys(vr));
  for (const k of Object.keys(vr)) {
    const { [k as keyof typeof vr]: _, ...older } = vr;
    expect(vrOf(older), k).toBeNull();
  }
  expect([vrOf(null), vrOf(undefined), vrOf("72"), vrOf({ ...vr, hz: null })]).toEqual([null, null, null, null]);
  // The average may be above the 95th percentile. One figure that can't be right spoils all three.
  expect(vrOf({ ...vr, positionAgeMs: [5560, 6950, 9000] })!.positionAgeMs).toEqual([5560, 6950, 9000]);
  for (const bad of [[5560, 6950], [0, 6950, 6812], [5560, 65536, 6812], [5560.5, 6950, 6812], [5560, null, 6812], "68", null])
    expect(vrOf({ ...vr, positionAgeMs: bad })!.positionAgeMs).toBeNull();
});

it("says what isn't known as not known, never as off", () => {
  expect(vrLine(vrOf(vr))).toMatch(/^Hands and head were 68 ms old when shown, on average\. .+ · overlapped frames not known · /);
  expect(vrLine(vrOf({ ...vr, overlapFrames: true, positionAgeMs: null, cpuMHz: null }))).toMatch(/^How old hands and head were when shown: not known · overlapped frames on · .+ · processor clock not known · /);
  expect(vrLine(null)).toBe("");
});

it("takes a step's frame parts in one order, or none of them", () => {
  const said = { waitMs: [200, 300], frames: 360, frameMs: [1390, 1490], pageMs: [600, 700], commandsMs: [300, 400], copyMs: [20, 120], askMs: [10, 110] };
  const parts = [360, 1390, 1490, 600, 700, 300, 400, 20, 120, 10, 110, 200, 300];
  expect(partsOf(said)).toEqual(parts);
  expect([partsOf(null), partsOf({ ...said, askMs: null }), partsOf({ ...said, frames: undefined }), partsOf({ ...said, copyMs: [1] })]).toEqual([null, null, null, null]);
  expect(partsLine(rows([[14, 14, 14, 14]]), [null, parts])).toBe(
    "fires 2, middle of 360 frames (not to be added up): whole frame 13.9 · the page 6.0 · drawing orders 3.0 · copying 0.2 · asking for the next 0.1 · handing over 2.0 ms");
  expect([partsLine([], null), partsLine([], [null, null])]).toEqual(["", ""]);
});

it("adds the waking up and the headset's own wait only as two, and never one alone", () => {
  const said = { frames: 360, frameMs: [1389, 1402], pageMs: [610, 780], commandsMs: [120, 180], copyMs: [60, 90], askMs: [40, 70], waitMs: [420, 530] };
  const parts = [360, 1389, 1402, 610, 780, 120, 180, 60, 90, 40, 70, 420, 530];
  const both = partsOf({ ...said, wakesMs: [85, 210], paceMs: [240, 330], another: 1 })!;
  expect(both).toEqual([...parts, [85, 210], [240, 330]]);
  expect(partsOf({ ...said, wakesMs: null, paceMs: null })).toEqual([...parts, null, null]);
  for (const odd of [{}, { wakesMs: [85, 210] }, { wakesMs: null, paceMs: [240, 330] }, { wakesMs: [85, 210], paceMs: null }, { wakesMs: [85], paceMs: [240, 330] },
    { wakesMs: [85, 65536], paceMs: [240, 330] }, { wakesMs: [85.5, 210], paceMs: [240, 330] }, { wakesMs: "85", paceMs: [240, 330] }])
    expect(partsOf({ ...said, ...odd }), JSON.stringify(odd)).toEqual(parts);
  const line = (p: ReturnType<typeof partsOf>) => partsLine(rows([[14, 14, 14, 14]]), [p]);
  expect(line(both)).toMatch(/ · handing over 4\.2 ms\. Parts of handing over: waking up 0\.8, the headset's own wait 2\.4 ms$/);
  expect(line([...parts, null, null])).toMatch(/ · handing over 4\.2 ms$/);
});

it("finds the amount that adds about 3 ms, whatever the headset's speed, and gives up rather than guess", async () => {
  for (const each of [0.001, 0.01, 0.2, 1.5]) {
    const asked: number[] = [], loops = await findLoops(async (n) => { asked.push(n); return 10 + n * each; });
    expect([loops * each > 2.4 && loops * each < 3.6, asked[0], asked.lastIndexOf(0)]).toEqual([true, 0, 0]);
  }
  // Nothing it draws costs anything, or one loop is already too much.
  await expect(findLoops(async () => 10)).rejects.toThrow("didn't settle");
  await expect(findLoops(async (n) => 10 + n * 9)).rejects.toThrow("didn't settle");
  await expect(findLoops(async (n) => (n ? null : 10))).rejects.toThrow("didn't come");
  // A chip that runs faster the more it is given: each try is judged with that much running.
  const clocked = await findLoops(async (n) => 10 + n * (n > 100 ? 0.01 : 0.03));
  expect(clocked * (clocked > 100 ? 0.01 : 0.03)).toBeCloseTo(3, 0);
  // Begins where the last place ended, and keeps the nearest when nothing fits well.
  const seen: number[] = [], nearest = await findLoops(async (n) => { seen.push(n); return n ? (n > 200 ? 14.2 : 11.6) : 10; }, 180);
  expect([seen[1], nearest]).toEqual([180, seen.find((n) => n > 200)]);
});

const rows = (ms: number[][]) => ["fires", "forest", "tower"].slice(0, ms.length).flatMap((name, v) => ms[v].map((n, i) => ({ name: name + " " + (i + 1), fps: 1000 / n, gpuMs: i === 2 ? 13.1 + v : 10 }) as ReadoutRow));

it("says what each load did to a frame, and leaves out a view that changed by itself", () => {
  const steady = rows([[20, 23, 20.2, 20], [22, 25, 22.2, 22], [18, 21, 18.2, 18]]);
  expect(stepsVerdict(steady)).toBe("3 ms more page work made a frame 3.0 ms longer. 4.1 ms more graphics made it 0.2 ms longer.");
  // Nobody timed the graphics: the amount asked for, and said to be about that.
  expect(stepsVerdict(steady.map((r) => ({ ...r, gpuMs: null })))).toMatch(/About 3 ms more graphics made it 0\.2 ms longer\.$/);
  expect(stepsLines(steady)[0]).toBe("fires: 20.0 ms a frame · more page work 23.0 · more graphics 20.2 · as it is again 20.0 · graphics added 3.1 ms");
  const one = rows([[20, 23, 20.2, 20], [22, 40, 50, 24], [18, 21, 18.2, 18]]);
  expect(stepsVerdict(one)).toBe("3 ms more page work made a frame 3.0 ms longer. 4.1 ms more graphics made it 0.2 ms longer. From fires and tower only.");
  expect(stepsLines(one)[1]).toMatch(/ · graphics added 4\.1 ms · doesn't count, it changed by itself$/);
  expect(stepsVerdict(rows([[20, 23, 20, 25], [22, 25, 22, 27], [18, 21, 18, 23]]))).toMatch(/^No answer: /);
});

it("names the steps BitBrowser gave no graphics time for", () => {
  const all = rows([[20, 23, 20, 20]]);
  all[1].gpuMs = null;
  expect(disturbedLine(all, true)).toBe("No graphics time in fires 2. A menu or panel may have been open there.");
  expect(disturbedLine(all, false)).toBe("");
});

it("spends the added page work inside the frame it is timed in", () => {
  let now = 100;
  vi.spyOn(performance, "now").mockImplementation(() => (now += 0.25));
  const clock = new TestClock();
  clock.frameStart(now);
  expect(clock.work(now)).toBe(0);
  clock.added = 3;
  const began = now;
  clock.frameStart(began);
  expect(clock.work(now)).toBeGreaterThanOrEqual(3);
  expect(now - began).toBeLessThan(4);
});
