import { blendFragment, blendFragmentPars } from "../src/level-blend.js";
import { expect, it, vi } from "vitest";
import * as T from "three";
import { boxSaves, costAnswers, costLines, costPages, costS, costsBefore, costsChanged, costSaves, costSent, costUneven, costVerdict, goneS, type CostPart, type Switch } from "../src/costs.js";
import { change, CostSwitches, halfSums } from "../src/cost-switches.js";
import { costReport, pairedOf } from "../src/speed-report.js";
import type { Ran } from "../src/ran.js";
import { TerrainMesh } from "../src/visibility.js";

vi.mock("nswp-sdk/three", () => ({ runningBuild: () => "b".repeat(32) }));

const visit = { foveationAsked: 100, vrMinutes: 3, runInVisit: 1, tileSmoothing: true };
type Times = Partial<Record<Switch, number | [number, number]>>;
/** All four pages. Each switch's time at each place, one figure or one for each of its two steps. */
const run = (fires: Times, clearing: Times, surf: Times, small = 15): CostPart[] => costPages.map((page, i) => {
  const met: Record<string, number> = {};
  return {
    build: "b".repeat(32), map: page.map, session: "xr", level: 0, reach: 80, timed: true, visit, overlap: false, shadows: false,
    drawn: { route: "projection", width: 1680 * page.size, height: 1760 * page.size, samples: 4, backend: "opengles" },
    steps: page.stops.flatMap(({ place, steps }) => steps.map((what) => {
      const at = place === "fires" ? fires : place === "clearing" ? clearing : surf, n = (met[place + what] = (met[place + what] ?? -1) + 1), t = at[what] ?? 20;
      return { place, what, frames: 300, calls: 100, triangles: 200000, gpuMs: page.size < 1 ? small : Array.isArray(t) ? t[n]! : t, MHz: 545, seconds: costS(what) - 1 };
    })),
  };
});
const plain = () => run({ usual: 20, ground: 17, plants: 17.6, both: 14.6, sums: 18.4, hidden: 3, wall: 11, solid: 6, cut: 10 }, { usual: 20, plants: 16, leaves: 17.9, sums: 20 }, { usual: 20, sea: 15, bed: 19 });
const with_ = (parts: CostPart[], page: number, f: (p: CostPart) => void) => { const all = structuredClone(parts); f(all[page]!); return all; };

it("meets every limit exactly, on both steps", () => {
  const all = costAnswers(plain());
  expect(Object.fromEntries(Object.entries(all).map(([k, a]) => [k, a!.says]))).toEqual({ size: "yes", ground: "yes", plants: "yes", both: "none", clearing: "yes", leaves: "yes", sums: "yes", bed: "yes", sea: "none", hidden: "yes", box: "yes" });
  const less = costAnswers(run({ ground: 17.02, plants: 17.62, sums: 19.3, hidden: 2.98, wall: 11, solid: 6, cut: 6.4 }, { plants: 16.02, leaves: 18.1, sums: 19.3 }, { bed: 19.02 }, 18.1));
  expect(Object.fromEntries(Object.entries(less).map(([k, a]) => [k, a!.says]))).toEqual({ size: "no", ground: "no", plants: "no", both: "none", clearing: "no", leaves: "no", sums: "no", bed: "no", sea: "none", hidden: "no", box: "no" });
  // One step of each: nothing is started on it.
  const split = costAnswers(run({ ground: [16.9, 17.1] }, {}, {}));
  expect(split.ground).toEqual({ says: "none", line: "Ground's finish, fires: 3.0 ms, 15% · its two steps disagree, so no answer" });
  // 16-bit sums between 4 and 8 percent wait.
  expect(costAnswers(run({ sums: 19 }, { sums: 20 }, {})).sums.says).toBe("later");
});

it("counts work, not time, and says where it can't tell", () => {
  const parts = plain(), says = (page: number, f: (p: CostPart) => void, place = "fires", what: Switch = "ground") => costSaves(with_(parts, page, f)[page], place, what);
  // The same time at a slower clock is less work.
  expect((says(0, (p) => { for (const s of p.steps) if (s.what === "ground") { s.gpuMs = 20; s.MHz = 436; } }) as { percent: number }).percent).toBeCloseTo(20);
  expect(says(0, (p) => { p.steps[0]!.gpuMs = 18.9; })).toBe("the usual pictures differ by 6%");
  expect(typeof says(0, (p) => { p.steps[0]!.gpuMs = 19; })).toBe("object");
  expect(says(0, (p) => { p.steps[5]!.triangles = 179000; })).toBe("the usual pictures don't show the same");
  expect(says(0, (p) => { p.steps[3]!.seconds = 7; })).toBe("too few readings");
  expect(says(0, (p) => { p.steps[3]!.MHz = null; })).toBe("the graphics time or clock isn't known");
  expect(says(0, (p) => { p.steps[3]!.out = true; })).toBe("a switch wasn't in place all the time");
  expect(says(0, (p) => { p.drawn.width = null; })).toBe("the picture's size changed or isn't known");
  expect(says(0, (p) => { p.drawn.route = null; })).toMatch(/^the way to the screen/);
  // Another place on the same page stays good.
  expect(typeof says(3, (p) => { p.steps[1]!.seconds = 2; }, "surf", "bed")).toBe("object");
  expect(costAnswers(with_(parts, 3, (p) => { p.steps[1]!.seconds = 2; })).clearing.says).toBe("none");
  // One second fewer is fine for the short steps.
  expect(typeof boxSaves(parts[2])).toBe("object");
  expect(boxSaves(with_(parts, 2, (p) => { p.steps[2]!.seconds = 4; })[2])).toBe("too few readings");
  expect(boxSaves(run({ hidden: 6.1, wall: 11 }, {}, {})[2])).toBe("the wall took only 4.9 ms");
  // The smaller picture's answer comes from pages one to three, and a switch out of place on any of them spoils it.
  for (const page of [0, 1, 2]) expect(costAnswers(with_(parts, page, (p) => { p.steps.at(-1)!.out = true; })).size).toEqual({ says: "none", line: "Smaller picture, fires: no answer, a switch wasn't in place all the time" });
  expect(costAnswers(with_(parts, 3, (p) => { p.steps[0]!.out = true; })).size.says).toBe("yes");
  // Leaves can't be half of nothing.
  expect(costAnswers(run({}, { plants: 19.5, leaves: 19.7 }, {})).leaves.line).toMatch(/the plants cost too little there$/);
});

it("says it in one line, and has a line for each question", () => {
  expect(costLines(plain())).toEqual([
    "Smaller picture, fires: 25% · mostly pixels", "Ground's finish, fires: 3.0 ms, 15% · worth it", "Plants, fires: 2.4 ms, 12% · worth it", "Without either, fires: 5.4 ms, 27% less",
    "Plants, clearing: 4.0 ms, 20% · worth it", "Light on leaves, clearing: 2.1 ms, 11% · worth it", "16-bit sums: fires 1.6 ms, 8% · clearing 0.0 ms, 0% · worth it",
    "Sea, surf: 5.0 ms, 25%", "Ground under the sea, surf: 1.0 ms, 5% · worth it", "Nothing drawn: 3.0 ms left · worth finding", "Box before a wall: hides 63%, with holes possible 13% · discard is dear",
  ]);
  expect(costVerdict(plain())).toBe("Worth making cheaper: the ground's finish, plants at Bellwater, plants in Palm Bay, light on leaves, 16-bit sums, the ground under the sea, a fixed cost, discard.");
  expect(costVerdict(run({ hidden: 1, wall: 11, solid: 2, cut: 2 }, { plants: 18 }, {}))).toMatch(/^Nothing reached its limit\./);
});

it("asks for another run where the usual picture didn't stay the same", () => {
  const parts = plain(), usual = (page: number, n: number, ms: number) => with_(parts, page, (p) => { p.steps[n]!.gpuMs = ms; });
  expect(costUneven(parts)).toBe("");
  expect(costUneven(usual(0, 5, 19.4))).toBe("");
  expect(costUneven(usual(0, 5, 19.38))).toBe("This run was uneven, please try it once more.");
  expect(costUneven(usual(3, 4, 19.3))).not.toBe(""); expect(costUneven(usual(3, 14, 19.3))).not.toBe("");
  expect(costVerdict(usual(0, 5, 19.3))).toMatch(/^This run was uneven, please try it once more\. Worth making cheaper: /);
});

it("multiplies each second's time by that second's clock", () => {
  // Half the step at half the clock: the same work every second, which the two means alone would get wrong.
  const readings = [...Array(5).fill({ gpuMs: 1000, gpuMHz: 600 }), ...Array(5).fill({ gpuMs: 2000, gpuMHz: 300 })], p = pairedOf({ readings })!;
  expect(p.seconds).toBe(10); expect(p.MHz).toBe(450); expect(p.gpuMs * p.MHz).toBeCloseTo(6000);
  expect(pairedOf({ readings: [{ gpuMs: 1000, gpuMHz: null }, { gpuMs: 1000, gpuMHz: 500 }] })).toEqual({ gpuMs: 10, MHz: 500, seconds: 1 });
  expect(pairedOf({ gpuMs: 1000, gpuMHz: 500 })).toBeNull(); expect(pairedOf(null)).toBeNull();
});

it("sends one report under BitPulse's limit, and keeps it when it isn't taken", () => {
  // Whole, as every real report has it: BitPulse refuses one with a field missing.
  const parts = plain(), ran: Ran = { browser: "bitbrowser", browserVersion: "1.5", engineVersion: 150, browserBuild: "2026-12-21-engine", device: "quest_3s", deviceFrom: "browser", os: null, kit: "0.180.0", day: "2026-12-24" };
  const load = { seconds: 210, gpuPct: [98, 100], cpuPct: [60, 90], gpuMHz: [492, 545], gpuMs: [2000, 2600], ramUsedMiB: 1800, ramFreeMiB: 2400, heat: "moderate", slowed: false, battery: 80, charging: true, stale: 900, dropped: 20 } as never;
  const readout = { kind: "forge-readout", version: 1, test: "bellwater640", mapName: "bellwater640", build: "b", map: "cab96b0b", session: "xr", eyes: 2, hz: 72, hzSource: "session", level: 0, reach: 80, warmupS: 1, seconds: 10, rows: [] } as never;
  vi.stubGlobal("location", new URL("https://forge.bitblocks.network/?example=palmbay640"));
  const body = costReport(readout, { drawn: parts[3]!.drawn, graphics: "bitbrowser", chips: [], visit, load } as never, parts, { ran })!;
  vi.unstubAllGlobals();
  expect(body).toMatchObject({ v: 10, test: "costs", map: "bellwater640", graphics: "bitbrowser" });
  expect(body.ran).toEqual(ran); expect(Object.keys(body.ran)).toHaveLength(9);
  expect(body.costSteps[0]).toEqual([300, 2000, 545, 9, 100, 200000, 1]); expect(body.costPages).toHaveLength(4);
  const size = JSON.stringify(body).length; expect(size).toBeLessThan(4096);
  expect(JSON.stringify(body)).not.toMatch(/npub|https?:/);
});

it("knows on which part nothing but a color is seen, and for how long", () => {
  // The empty view for 10 seconds, six walls for 6, and a second to settle before each.
  expect(costPages.map(goneS)).toEqual([0, 0, 53, 0]);
});

it("hands over only whole pages in their order, and sends 35 short steps", () => {
  const parts = plain();
  expect(costsBefore(JSON.parse(JSON.stringify(parts.slice(0, 3))))).toHaveLength(3);
  expect(costsBefore(parts)).toEqual([]);
  expect(costsBefore([parts[1]])).toEqual([]);
  expect(costsBefore("x")).toEqual([]);
  expect(costsChanged(parts.slice(0, 3), parts[3]!)).toBe("");
  expect(costsChanged(parts.slice(0, 1), { ...parts[1]!, map: "other" })).toBe("the map changed");
  expect(costsChanged(parts.slice(0, 1), { ...parts[1]!, shadows: true })).toBe("the sun's shadows changed");
  expect(costsChanged(parts.slice(0, 1), { ...parts[1]!, build: "c" })).toBe("Forge was updated");
  const sent = costSent(parts)!;
  expect(sent.costSteps).toHaveLength(35);
  expect(JSON.stringify(sent).length).toBeLessThan(1700);
  expect(costSent(parts.slice(0, 3))).toBeNull();
});

it("leaves alone what decides where a leaf is cut, and what both programs read", () => {
  const vertex = "uniform float clock;\n#include <shadowmap_pars_vertex>\nvoid main() {}";
  const leaf = "uniform float clock; uniform vec3 tint; varying float vForgeFade; varying vec3 vNormal;\nvoid main() { float threshold=fract(gl_FragCoord.x); if(threshold<vForgeFade) discard; gl_FragColor = vec4(tint, 1.); }";
  const half = halfSums(vertex, leaf, true)!;
  expect(half.startsWith("precision mediump float;\n")).toBe(true);
  for (const kept of ["uniform highp float clock;", "varying highp float vForgeFade;", "highp float threshold=", "uniform vec3 tint;", "varying vec3 vNormal;"]) expect(half).toContain(kept);
  expect(halfSums(vertex, leaf, false)).toBeUndefined();
  const blend = halfSums(vertex, `${blendFragmentPars}void main() { ${blendFragment} }`, true)!;
  for (const kept of ["flat varying highp vec2 vForgeFade;", "varying highp vec3 vForgeDot;", "highp float threshold ="]) expect(blend).toContain(kept);
  expect(halfSums("", "precision highp float;\nvoid main() {}", false)).toBe("precision mediump float;\nprecision mediump float;\nvoid main() {}");
  const shader = { vertexShader: vertex, fragmentShader: "varying vec4 vLand;\nvoid main() {\n  dear();\n}" };
  expect(change(shader, "bed", false, 1.25)).toBe(true);
  expect(shader.fragmentShader).toMatch(/void main\(\) \{\nif \(vLand\.y < 1\.250\)/);
  expect(change({ vertexShader: "", fragmentShader: "void main() {}" }, "leaves", true)).toBe(false);
});

it("switches one part and puts everything back", () => {
  const scene = new T.Scene(), land = new TerrainMesh(new T.BufferGeometry(), new T.MeshLambertMaterial()), leaf = new T.MeshLambertMaterial(), plant = new T.Mesh(new T.BufferGeometry(), leaf), sea = new T.Mesh(new T.BufferGeometry(), new T.ShaderMaterial());
  plant.userData.formKey = "palm"; sea.name = "forge-sea";
  const own = (leaf.onBeforeCompile = vi.fn()), masks = [land, plant, sea].map((o) => o.layers.mask);
  scene.add(land, plant, sea);
  const switches = new CostSwitches(() => undefined, scene, () => 0), hidden = () => [land, plant, sea].map((o) => o.layers.mask === 0);
  switches.set("plants"); expect(hidden()).toEqual([false, true, false]); expect(switches.inPlace("plants")).toBe(true); expect(switches.inPlace("usual")).toBe(false);
  // A plant that is built while the step counts spoils it.
  const late = new T.Mesh(new T.BufferGeometry(), leaf); late.userData.formKey = "fern"; scene.add(late);
  expect(switches.inPlace("plants")).toBe(false); scene.remove(late);
  switches.set("both"); expect(hidden()).toEqual([false, true, false]); expect((land.material as T.Material).customProgramCacheKey()).toMatch(/\|cost:ground$/);
  switches.set("leaves"); expect(hidden()).toEqual([false, false, false]); expect(leaf.customProgramCacheKey()).toMatch(/\|cost:leaves$/); expect((land.material as T.Material).customProgramCacheKey()).not.toContain("|cost:");
  const shader = { vertexShader: "", fragmentShader: "void main() {\n#include <specularmap_fragment>\n}" } as never as Parameters<T.Material["onBeforeCompile"]>[0];
  leaf.onBeforeCompile(shader, {} as never); expect(own).toHaveBeenCalledOnce(); expect(shader.fragmentShader).toContain("return;");
  switches.set("sea"); expect(hidden()).toEqual([false, false, true]);
  switches.set("cut"); expect(hidden()).toEqual([true, true, true]); expect(scene.children.filter((o) => o.visible && o.name.startsWith("forge-cost-")).map((o) => o.name)).toEqual(["forge-cost-wall", "forge-cost-cut"]);
  switches.dispose();
  expect([land, plant, sea].map((o) => o.layers.mask)).toEqual(masks); expect(leaf.onBeforeCompile).toBe(own); expect(Object.hasOwn(land.material as T.Material, "onBeforeCompile")).toBe(false); expect(scene.children).toHaveLength(3);
});
