/** How long an arrival takes (arrival-time.ts): what counts as the first picture, for whom, and what isn't given. */
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Task = { startTime: number; duration: number };
let now = 0;
let hidden = false;
let page: EventTarget;
let pressed = false;
let activationStart = 0;
let tellTasks: ((tasks: Task[]) => void) | null = null;

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  now = 0;
  hidden = pressed = false;
  activationStart = 0;
  tellTasks = null;
  page = new EventTarget();
  Object.defineProperty(page, "hidden", { get: () => hidden });
  vi.stubGlobal("document", page);
  vi.stubGlobal("navigator", { userActivation: { get hasBeenActive() { return pressed; } } });
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.spyOn(performance, "getEntriesByType").mockImplementation(() => [{ activationStart }] as never);
  vi.stubGlobal("PerformanceObserver", class {
    static supportedEntryTypes = ["longtask"];
    constructor(run: (list: { getEntries: () => Task[] }) => void) {
      tellTasks = (tasks) => run({ getEntries: () => tasks });
    }
    observe() {}
    disconnect() {}
    takeRecords() { return []; }
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const world = async () => {
  const { timeArrival, onArrivalTimed, arrivedInSession } = await import("../src/arrival-time.js");
  const { takeNotes } = await import("../src/noted.js");
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  const eyes = new THREE.ArrayCamera();
  const session = {} as XRSession;
  const xr = { isPresenting: false, getCamera: () => eyes, getSession: () => (xr.isPresenting ? session : null) };
  const renderer = { xr } as unknown as THREE.WebGLRenderer;
  const heard: [string, number][] = [];
  const noted: unknown[] = [];
  takeNotes((event, values) => void noted.push([event, values]));
  timeArrival(renderer, scene, camera);
  onArrivalTimed((figure, ms) => void heard.push([figure, ms]));
  const draw = (at: number, through: THREE.Camera = xr.isPresenting ? eyes : camera) => {
    now = at;
    scene.onAfterRender(renderer, scene, through, null as never, null as never, null as never);
  };
  return { scene, camera, renderer, xr, draw, heard, noted, onArrivalTimed, arrived: () => arrivedInSession(session) };
};
const wait = (ms: number) => vi.advanceTimersByTime(ms);

describe("how long an arrival takes", () => {
  it("gives the first picture through the visitor's own view, once, and the long tasks after it", async () => {
    const { draw, heard, noted, onArrivalTimed } = await world();
    draw(300, new THREE.PerspectiveCamera()); // a reflection
    draw(640.4);
    draw(660);
    tellTasks!([{ startTime: 500, duration: 200 }, { startTime: 900, duration: 80 }, { startTime: 9000, duration: 60 }, { startTime: 10_700, duration: 500 }]);
    expect(heard).toEqual([["drawn", 640]]);
    wait(10_700);
    expect(heard).toEqual([["drawn", 640], ["busy", 140]]);
    expect(noted).toEqual([["arrival", { drawn: 640 }], ["arrival", { busy: 140 }]]);
    const late: unknown[] = [];
    onArrivalTimed((figure) => void late.push(figure));
    expect(late).toEqual(["drawn", "busy"]);
  });

  it("gives the headset's for someone who arrives in it, and counts the long tasks from there", async () => {
    const { xr, draw, heard } = await world();
    draw(700);
    wait(500);
    xr.isPresenting = true;
    draw(1200);
    draw(1214);
    tellTasks!([{ startTime: 800, duration: 100 }, { startTime: 1300, duration: 70 }]);
    wait(10_700);
    expect(heard).toEqual([["drawn", 700], ["headset", 1200], ["busy", 70]]);
  });

  it("doesn't take the making ready behind the stars for a picture, nor count its work as busy", async () => {
    const { sceneFrames, onSceneFrameEnd } = await import("../src/scene-frame.js");
    const { scene, camera, renderer, xr, draw, heard } = await world();
    let putBack = 0;
    onSceneFrameEnd(scene, () => void putBack++);
    // What warm.ts does while the stars are up: all that is run before and after a drawing, with nothing drawn.
    now = 900;
    const { before, after } = sceneFrames(scene);
    for (const run of [...before, ...after]) run(renderer, scene, camera);
    expect(putBack).toBe(1); // what puts something back is still run
    wait(11_000); // a long way in, and still no picture
    expect(heard).toEqual([]);
    xr.isPresenting = true;
    draw(12_000);
    tellTasks!([{ startTime: 950, duration: 400 }, { startTime: 12_100, duration: 70 }]);
    wait(10_700);
    expect(heard).toEqual([["drawn", 12_000], ["headset", 12_000], ["busy", 70]]);
  });

  it("is both at once where the headset has the first picture", async () => {
    const { xr, draw, heard } = await world();
    xr.isPresenting = true;
    draw(1100);
    expect(heard).toEqual([["drawn", 1100], ["headset", 1100]]);
  });

  it("gives it for a session carried here, also where they pressed a trigger among the stars", async () => {
    const { xr, draw, heard, arrived } = await world();
    arrived();
    pressed = true;
    xr.isPresenting = true;
    draw(5200);
    expect(heard).toEqual([["drawn", 5200], ["headset", 5200]]);
  });

  it("leaves out a headset entered by a press, or long after", async () => {
    const one = await world();
    one.draw(700);
    pressed = true;
    one.xr.isPresenting = true;
    one.draw(4000);
    wait(10_700);
    expect(one.heard).toEqual([["drawn", 700], ["busy", 0]]);
    vi.resetModules();
    pressed = false;
    const two = await world();
    two.draw(700);
    wait(10_700);
    two.xr.isPresenting = true;
    two.draw(60_000);
    expect(two.heard).toEqual([["drawn", 700], ["busy", 0]]);
  });

  it("gives nothing for a page that was out of sight before its first picture", async () => {
    hidden = true;
    const { draw, heard } = await world();
    hidden = false;
    page.dispatchEvent(new Event("visibilitychange"));
    draw(90_000);
    wait(10_700);
    expect(heard).toEqual([]);
  });

  it("starts a page loaded ahead of time when it is shown", async () => {
    hidden = true;
    (page as unknown as { prerendering: boolean }).prerendering = true;
    const { draw, heard } = await world();
    hidden = false;
    (page as unknown as { prerendering: boolean }).prerendering = false;
    page.dispatchEvent(new Event("visibilitychange"));
    activationStart = 5000;
    draw(5180);
    expect(heard).toEqual([["drawn", 180]]);
  });

  it("waits for a world that says it isn't there yet, on the screen and in the headset", async () => {
    const { arrivalWaits } = await import("../src/arrival-time.js");
    const here = arrivalWaits();
    const alsoHere = arrivalWaits();
    const { xr, draw, heard } = await world();
    draw(400);
    xr.isPresenting = true;
    draw(900);
    here();
    here(); // said twice, it doesn't speak for the other
    draw(1500);
    expect(heard).toEqual([]);
    alsoHere();
    draw(2600);
    expect(heard).toEqual([["drawn", 2600], ["headset", 2600]]);
  });

  it("gives nothing for a world that never says it is there", async () => {
    const { arrivalWaits } = await import("../src/arrival-time.js");
    arrivalWaits();
    const { draw, heard } = await world();
    draw(400);
    wait(60_000);
    draw(60_400);
    expect(heard).toEqual([]);
  });

  it("gives no figure for the long tasks where the browser doesn't tell them, never 0", async () => {
    vi.stubGlobal("PerformanceObserver", class { static supportedEntryTypes = ["mark"]; });
    const { draw, heard } = await world();
    draw(640);
    wait(10_700);
    expect(heard).toEqual([["drawn", 640]]);
  });

  it("nor where the page went out of sight in those ten seconds, and never says more than the ten", async () => {
    const one = await world();
    one.draw(640);
    hidden = true;
    page.dispatchEvent(new Event("visibilitychange"));
    wait(10_700);
    expect(one.heard).toEqual([["drawn", 640]]);
    vi.resetModules();
    hidden = false;
    const two = await world();
    two.draw(640);
    tellTasks!([{ startTime: 700, duration: 9000 }, { startTime: 9800, duration: 4000 }]);
    wait(10_700);
    expect(two.heard).toEqual([["drawn", 640], ["busy", 10_000]]);
  });
});
