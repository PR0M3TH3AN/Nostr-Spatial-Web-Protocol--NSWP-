import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as THREE from "three";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { arrivalWait, type WaitWords } from "../../../sites/shared/arrival-wait.js";
import { createCrossing, laySign } from "../src/chamber.js";
import { CROSSING_SIGN, HOME_ROW, layCrossingSign, unableToOpen } from "../src/crossing-sign.js";

const signs: string[] = [];
beforeEach(() => {
  signs.length = 0;
  const pen: object = new Proxy(function () {}, {
    get: (_t, key) => key === "measureText" ? () => ({ width: 10 }) : key === "fillText" ? (text: string) => void signs.push(text) : () => pen,
    set: () => true,
    apply: () => pen,
  });
  vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

/** Somebody arrives in a headset. `ask`: what the world says of its entrance after so many seconds. */
function arrival(ask: (seconds: number) => boolean) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), eyes = [new THREE.PerspectiveCamera(), new THREE.PerspectiveCamera()], failure = vi.fn(), said: [number, WaitWords][] = [];
  const crossing = createCrossing({ scene, camera, accent: "#fff", style: "wormhole", onFailure: failure });
  const renderer = {
    autoClear: true, shadowMap: { enabled: true }, xr: { isPresenting: true, getCamera: () => ({ cameras: eyes }), getReferenceSpace: () => ({}), getFrame: () => ({ getViewerPose: () => ({ views: [{}, {}] }) }) },
    getClearColor: (v: THREE.Color) => v, getClearAlpha: () => 0, getScissorTest: () => false, setScissorTest() {}, setClearColor() {}, clear() {},
    getContext: () => ({ isContextLost: () => false }), render() {},
  } as unknown as THREE.WebGLRenderer;
  let seconds = 0, unfinished = 0;
  const wait = arrivalWait(() => ask(seconds), (words) => { said.push([seconds, words]); crossing.say(["Pump House", "forge.test", words]); }, () => seconds * 1000);
  const world = () => { for (const eye of eyes) scene.getObjectByName("nswp-view-probe")?.onAfterRender(renderer, scene, eye, null!, null!, null!); };
  crossing.arrive({ title: "Pump House", address: "forge.test", probeWhileHeld: true, hold: wait.hold });
  return {
    crossing, failure, said, wait,
    until(end: number) {
      for (; seconds < end; seconds += .5) {
        crossing.update(seconds, .5);
        crossing.renderFrame(renderer, world);
        let ready = false;
        try { ready = ask(seconds); } catch { /* it failed */ }
        if (crossing.state !== "arriving" && crossing.state !== "shut" && !ready) unfinished++;
      }
      return { state: crossing.state, unfinished };
    },
  };
}

it("an entrance that is ready at once opens without a word", () => {
  const a = arrival(() => true);
  expect(a.until(3).state).toBe("none");
  expect(a.said).toEqual([]);
});
it("opens after 7 seconds, with a calm line until then", () => {
  const a = arrival((s) => s >= 7);
  expect(a.until(6.5)).toEqual({ state: "arriving", unfinished: 0 });
  expect(a.said).toEqual([[5, "waiting"]]);
  expect(signs).toContain("waiting");
  expect(a.wait.late).toBe(true);
  expect(a.until(10)).toEqual({ state: "none", unfinished: 0 });
  expect(a.failure).not.toHaveBeenCalled();
});
it("opens after 40 seconds, and nobody was told that it can't", () => {
  const a = arrival((s) => s >= 40);
  expect(a.until(39.5)).toEqual({ state: "arriving", unfinished: 0 });
  expect(a.until(43)).toEqual({ state: "none", unfinished: 0 });
  expect(a.said).toEqual([[5, "waiting"]]);
});
it("a world that fails says so at once, never opens, and opens if it comes right after all", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const a = arrival((s) => { if (s < 20) throw Error("no ground"); return true; });
  expect(a.until(19.5)).toEqual({ state: "arriving", unfinished: 0 });
  expect(a.said).toEqual([[0, "lost"]]);
  expect(console.error).toHaveBeenCalledOnce();
  expect(a.until(23)).toEqual({ state: "none", unfinished: 0 });
});
it("a world that is never ready says so after a minute and stays shut, but opens however late it comes", () => {
  let ready = false;
  const a = arrival(() => ready);
  expect(a.until(120)).toEqual({ state: "arriving", unfinished: 0 });
  expect(a.said).toEqual([[5, "waiting"], [60, "lost"]]);
  ready = true;
  expect(a.until(123).state).toBe("none");
});
it("somebody who goes home while it waits, and then stays, is back at the same shut doors", () => {
  let ready = false;
  const a = arrival(() => ready);
  a.until(8);
  void a.crossing.leave({ title: "home", address: "airlock.test" });
  expect(a.until(9).state).toBe("shut");
  signs.length = 0;
  a.crossing.dismiss();
  expect(a.until(30)).toEqual({ state: "arriving", unfinished: 0 });
  expect(signs).toContain("waiting");
  ready = true;
  expect(a.until(33)).toEqual({ state: "none", unfinished: 0 });
  // Once inside, staying opens the doors as ever.
  void a.crossing.leave({ title: "The Grove" });
  a.crossing.dismiss();
  expect(a.until(36).state).toBe("none");
});
it("the time somebody takes to press Launch doesn't count", () => {
  let seconds = 0;
  const said: string[] = [], wait = arrivalWait(() => false, (w) => void said.push(w), () => seconds * 1000);
  wait.hold();
  seconds = 30; wait.rest();
  seconds = 40; wait.hold();
  seconds = 44; wait.hold();
  expect(said).toEqual([]);
  seconds = 45; wait.hold();
  expect(said).toEqual(["waiting"]);
});
/** As much of a renderer as a sign needs. */
const flatView = () => ({ autoClear: true, shadowMap: { enabled: true }, xr: { isPresenting: false, getFrame: () => null }, getClearColor: (v: THREE.Color) => v, getClearAlpha: () => 0, getScissorTest: () => false, setScissorTest() {}, setClearColor() {}, clear() {}, getContext: () => ({ isContextLost: () => false }), render() {} } as unknown as THREE.WebGLRenderer) as never;
it("a place that can't be opened names the row that leads back as the menu does, and only where the menu has it", () => {
  const world = readFileSync(join(import.meta.dirname, "../../../sites/shared/world.ts"), "utf8");
  // The bar at a desk has the short word, the menu in a headset the whole one.
  expect(world).toMatch(/id: "home",\s+section: "travel",[^}]*\.\.\.HOME_ROW,/);
  expect(world).toMatch(/isPresenting \? HOME_ROW\.label : HOME_ROW\.short/);
  expect([HOME_ROW.label, HOME_ROW.short].map((row) => unableToOpen(row)[2])).toEqual(["Press Go home on your menu", "Press Home on your menu"]);
  expect(unableToOpen()[2]).toBe("Use Back to return");
  for (const homeRow of [HOME_ROW.label, HOME_ROW.short, undefined]) {
    signs.length = 0;
    const scene = new THREE.Scene(), crossing = createCrossing({ scene, camera: new THREE.PerspectiveCamera(), accent: "#fff", style: "wormhole", homeRow: () => homeRow });
    crossing.arrive({ title: "Pump House" });
    crossing.renderFrame(flatView(), () => { throw Error("no ground"); });
    crossing.renderFrame(flatView(), () => {});
    expect(signs).toContain(unableToOpen(homeRow)[2]);
  }
  // Somebody puts the headset on in front of the shut doors: the same row has its other name there.
  let row: string = HOME_ROW.short;
  const scene = new THREE.Scene(), crossing = createCrossing({ scene, camera: new THREE.PerspectiveCamera(), accent: "#fff", style: "wormhole", homeRow: () => row });
  signs.length = 0;
  crossing.arrive({ title: "Pump House" });
  crossing.renderFrame(flatView(), () => { throw Error("no ground"); });
  crossing.renderFrame(flatView(), () => {});
  row = HOME_ROW.label; signs.length = 0;
  crossing.renderFrame(flatView(), () => {});
  expect(signs).toContain("Press Go home on your menu");
});
it("and it fits on one line, on both signs, no smaller than an address", () => {
  const measure = (s: string, f: string) => s.length * Number(/(\d+)px/.exec(f)![1]) * 0.6;
  const headset = layCrossingSign(measure, unableToOpen(HOME_ROW.label)).rows, flat = laySign(measure, unableToOpen(HOME_ROW.label));
  expect([headset.at(-1)!.text, flat.at(-1)!.text]).toEqual([unableToOpen(HOME_ROW.label)[2], unableToOpen(HOME_ROW.label)[2]]);
  expect(headset.at(-1)!.px).toBe(CROSSING_SIGN.address[0]);
  expect(flat.at(-1)!.px).toBeGreaterThanOrEqual(laySign(measure, ["Pump House", "forge.test"])[1]!.px);
});
