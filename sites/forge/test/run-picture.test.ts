// How the picture was drawn, in the results of tests without views of their own: sculpting and "Watch a house go up".
import { afterEach, expect, it, vi } from "vitest";
import { houseReport } from "../src/house-report.js";
import { pictureFields, PictureWatch } from "../src/run-picture.js";
import { crowdedReport, sculptReport } from "../src/sculpt-report.js";

vi.mock("nswp-sdk/three", () => ({ runningBuild: () => "b".repeat(32) }));
afterEach(() => { vi.unstubAllGlobals(); });

/** A headset's session as three tells it: 1680 by 1760 for each eye, on the projection layer. */
function headset() {
  const at = { on: true, width: 1680, height: 1760, soft: 0.5 as number | undefined };
  const session = { renderState: { layers: [{ fixedFoveation: 0 }] } };
  const xr = { getSession: () => (at.on ? session : null), getFoveation: () => at.soft, getCamera: () => ({ cameras: [{ viewport: { z: at.width, w: at.height } }] }) };
  return { at, xr: xr as never };
}
/** BitBrowser, which answers once when it is asked for the graphics figures. */
function bitBrowser(said: object | null) {
  const gpuTime = vi.fn(async () => said);
  vi.stubGlobal("nswp", { can: (what: string) => what === "gpuTime", gpuTime });
  return gpuTime;
}
const soon = () => new Promise((done) => setTimeout(done));
const vr = (overlapFrames: unknown) => ({ hz: 72, foveationLevel: 0, cpuLevel: 1, gpuLevel: 1, cpuMHz: [1, 1], busiestCorePct: [1, 1], overlapFrames, positionAgeMs: [1, 1, 1] });
const quest = { browser: "bitbrowser", device: "quest_3s" } as never, other = { browser: "quest-browser", device: "quest_3s" } as never;
const seven = { width: 1680, height: 1760, samples: 4, route: "projection", backend: null, foveationAsked: 50, tileSmoothing: true };

it("tells what the page knows, with nothing made up for the rest", () => {
  const w = headset(), p = new PictureWatch(w.xr, true, false);
  p.frame(0); p.frame(5000); p.look();
  expect(p.shown()).toEqual(seven);
  // No setting for softer edges: null, not 0.
  w.at.soft = undefined;
  expect(new PictureWatch(w.xr, false, false).shown()).toMatchObject({ foveationAsked: null, tileSmoothing: false });
});

it("lets BitBrowser's own word go before the page's, and asks it once a run", async () => {
  const asked = bitBrowser({ route: "projection", width: 1700, height: 1780, samples: 2, backend: "vulkan", resolve: "inPlace", gpuMs: 900 }), w = headset(), p = new PictureWatch(w.xr, true, false);
  for (let now = 0; now < 60_000; now += 14) p.frame(now);
  await soon();
  expect(asked).toHaveBeenCalledTimes(1);
  expect(p.shown(vr(false))).toEqual({ ...seven, width: 1700, height: 1780, samples: 2, backend: "vulkan", resolve: "inPlace", overlapFrames: false });
  // Null is "not known", and no "off".
  expect(p.shown(vr(null))).not.toHaveProperty("overlapFrames");
});

it("asks a made-up headset for no graphics figures", () => {
  const asked = bitBrowser({}), w = headset();
  expect(new PictureWatch(w.xr, true, true).shown()).toEqual(seven);
  expect(asked).not.toHaveBeenCalled();
});

it("leaves all of it out where the picture changed on the way, also when it came back", () => {
  for (const change of [{ width: 1200 }, { height: 1200 }, { soft: 1 }]) {
    const w = headset(), p = new PictureWatch(w.xr, true, false);
    p.frame(0);
    const was = { ...w.at };
    Object.assign(w.at, change); p.frame(1000);
    Object.assign(w.at, was); p.frame(2000);
    expect(p.shown(), JSON.stringify(change)).toBeUndefined();
  }
  // The headset taken off for a while is no other picture.
  const w = headset(), p = new PictureWatch(w.xr, true, false);
  w.at.on = false; p.frame(1000); w.at.on = true; p.frame(2000);
  expect(p.shown()).toEqual(seven);
  // Never in VR: no picture.
  w.at.on = false;
  expect(new PictureWatch(w.xr, true, false).shown()).toBeUndefined();
});

it("puts all seven or none into the three results, and what only BitBrowser knows only from there", () => {
  const all = { ...seven, resolve: "copy", overlapFrames: true } as never, group = { strokes: 3 } as never, turns = { frames: 9, fps: 72, slow: 0, longest: 14 };
  const about = { load: null, session: "xr" as const, hz: 72 };
  const made = (ran: never, picture?: never) => [
    sculptReport({ ...about, ran, small: group, large: group, picture }),
    crowdedReport({ ...about, ran, heapSmall: group, heapLarge: group, riverLarge: group, picture }),
    houseReport({ ...about, ran, without: turns, with: turns, figures: new Map(), picture }),
  ];
  expect(made(quest, all).map((r) => r?.v)).toEqual([7, 13, 11]);
  for (const r of made(quest, all)) expect(r).toMatchObject(all);
  for (const r of made(other, all)) { expect(r).toMatchObject(seven); expect(r).not.toHaveProperty("resolve"); expect(r).not.toHaveProperty("overlapFrames"); }
  for (const r of made(quest)) for (const k of [...Object.keys(seven), "resolve", "overlapFrames", "level", "reach"]) expect(r).not.toHaveProperty(k);
  // On a computer BitBrowser has no headset to speak of.
  expect(pictureFields({ browser: "bitbrowser", device: "unspecified" } as never, all)).not.toHaveProperty("overlapFrames");
});
