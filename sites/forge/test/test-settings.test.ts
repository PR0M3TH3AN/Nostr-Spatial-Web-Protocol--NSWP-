// The tests' own settings: everything on the list, whatever somebody had chosen, theirs again however a test ends, and nothing written down.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Atmosphere } from "../src/atmosphere.js";
import { FrameBudget } from "../src/frame-budget.js";
import { sculptReport } from "../src/sculpt-report.js";
import { WaterReflections } from "../src/water-reflections.js";
import { settingsTaken, switchedNow, testSettings } from "../src/test-settings.js";

vi.mock("nswp-sdk/three", () => ({ runningBuild: () => "b".repeat(32), deviceForms: () => ({ touch: false, mouse: true, main: "desk" }) }));
const written = vi.fn();
beforeEach(() => {
  vi.stubGlobal("document", { hidden: false });
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: written, removeItem: written });
  vi.stubGlobal("sessionStorage", { getItem: () => null, setItem: written, removeItem: written });
});
afterEach(() => { settingsTaken.send = true; written.mockClear(); vi.unstubAllGlobals(); });

/** Somebody who has switched all there is to switch. */
function theirs() {
  const recipe = {}, rooms = { enabled: false, reflections: true, flicker: false }, probes = { here: false as boolean | undefined, get asked() { return this.here !== false; } };
  const rain = { kind: "Rain", amount: 90 }, atmosphere = {
    shadowsHere: true as boolean | undefined, weatherPreview: rain as object | undefined, get previewClimate() { return this.weatherPreview; },
    previewWeather(w?: object) { this.weatherPreview = w; }, holdStart: Atmosphere.prototype.holdStart,
  };
  const reflections = new WaterReflections(() => true, false, "");
  reflections.headset = false;
  const f = {
    recipe: () => recipe, inXR: true, reflections, bakedGround: true, handButtons: { setting: "always" }, frameBudget: new FrameBudget(), widenDetail: vi.fn(),
    blockout: { placeLit: false, planting: { lowPoly: true, middleLOD: false }, atmosphere, coatings: { shade: { rooms, probes } } },
  };
  const session = { frameRate: 90, supportedFrameRates: [72, 90], updateTargetFrameRate: vi.fn(async (hz: number) => { session.frameRate = hz; }) };
  let inVR = true;
  const xr = { getSession: () => (inVR ? session : undefined) };
  const kit = { comfort: { narrow: false }, controls: { say: vi.fn() }, editorXR: () => xr, monitor: { active: true, toggle() { this.active = !this.active; } } };
  const now = () => ({ ...f.blockout.planting, ...rooms, bounced: probes.asked, baked: f.bakedGround, names: f.handButtons.setting, water: reflections.shows, sun: atmosphere.shadowsHere, weather: atmosphere.weatherPreview, board: kit.monitor.active, hz: session.frameRate });
  return { end: () => { inVR = false; }, f, kit, session, atmosphere, rooms, now, set: (o = {}) => testSettings(kit as never, f as never, o) };
}
const wanted = { lowPoly: false, middleLOD: true, enabled: true, bounced: true, reflections: false, flicker: false, baked: false, names: "off", water: "shore", sun: undefined, weather: undefined, board: false, hz: 72 };

it("sets the whole list, gives all of it back, and writes nothing down", async () => {
  const w = theirs(), before = w.now(), t = w.set();
  await t.rate();
  expect(w.now()).toEqual(wanted);
  expect([t.same(), t.word, t.water, w.f.frameBudget.holding]).toEqual([true, "set", "shore", true]);
  await t.release();
  expect(w.now()).toEqual(before);
  expect(w.f.frameBudget.holding).toBe(false);
  await t.release();
  expect(w.now()).toEqual(before);
  expect(written).not.toHaveBeenCalled();
});

it("keeps what somebody switches in the middle, says so, and never brings a flicker back", async () => {
  const w = theirs(), t = w.set();
  w.f.blockout.planting.lowPoly = true;
  w.f.handButtons.setting = "look";
  expect([t.same(), t.word]).toEqual([false, "partly"]);
  await t.release();
  expect([t.word, w.f.blockout.planting.lowPoly, w.f.handButtons.setting, w.rooms.flicker]).toEqual(["partly", true, "look", false]);
});

it("sets everything once more on another map, with what was switched meanwhile kept for afterwards", async () => {
  const w = theirs(), t = w.set({ detail: false });
  expect(w.f.frameBudget.holding).toBe(false);
  w.f.handButtons.setting = "look";
  w.rooms.enabled = false;
  t.again();
  expect([t.word, w.f.handButtons.setting, w.rooms.enabled]).toEqual(["set", "off", true]);
  // Weather they tried belonged to the map they tried it on.
  w.f.recipe = () => ({});
  await t.release();
  expect([w.f.handButtons.setting, w.rooms.enabled, w.atmosphere.weatherPreview]).toEqual(["look", false, undefined]);
});

it("gives a rate back that the headset was still changing, and none after VR", async () => {
  const w = theirs();
  let done = () => {};
  w.session.updateTargetFrameRate.mockImplementationOnce((hz) => new Promise((r) => { done = () => { w.session.frameRate = hz; r(); }; }));
  const t = w.set(), asked = t.rate(), back = t.release();
  done();
  await asked;
  await back;
  expect(w.session.updateTargetFrameRate.mock.calls).toEqual([[72], [90]]);
  const gone = theirs(), left = gone.set();
  await left.rate();
  gone.end();
  await left.release();
  expect(gone.session.updateTargetFrameRate.mock.calls).toEqual([[72]]);
});

it("leaves a narrowing view to whoever walks with it, and the lamps to a place that is lit by them", () => {
  const w = theirs();
  w.kit.comfort.narrow = true;
  w.f.blockout.placeLit = true;
  const t = w.set({ walks: true });
  expect([w.kit.comfort.narrow, t.word, w.rooms.enabled]).toEqual([true, "partly", false]);
  void t.release();
  // Standing still nothing narrows.
  expect(w.set().word).toBe("set");
});

it("names what is switched, for a walk that changes nothing", () => {
  const w = theirs(), before = w.now();
  expect(switchedNow(w.kit as never, w.f as never)).toEqual(["low-poly trees", "mid-range plants off", "baked ground", "light that fills rooms", "live reflections", "bounced light", "button names", "reflections in water"]);
  expect(w.now()).toEqual(before);
  void w.set();
  expect(switchedNow(w.kit as never, w.f as never)).toEqual([]);
});

it("puts BitPulse's word into a result, and leaves it out while the switch is shut", () => {
  const group = { strokes: 3 } as never, o = { ran: { browser: "other", device: "unspecified" } as never, load: null, session: "xr" as const, hz: 72, small: group, large: group, settings: "set" as const };
  expect(sculptReport(o)).toMatchObject({ v: 7, settings: "set" });
  expect(sculptReport({ ...o, settings: undefined })).not.toHaveProperty("settings");
  settingsTaken.send = false;
  expect(sculptReport(o)).not.toHaveProperty("settings");
});
