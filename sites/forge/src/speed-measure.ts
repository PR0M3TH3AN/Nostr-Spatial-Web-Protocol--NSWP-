import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import type { TestMap } from "./test-maps.js";
import type { Journal, Part, Reading } from "./speed-run.js";
import { factoryFor, parts, runStep } from "./speed-run.js";
import { houses, receipt, scenes } from "./speed-drivers.js";
import { installBenchmark } from "./benchmark.js";

export type Destination = TestMap | "fern-falls";
export type Trip = {
  prepare(resuming:boolean): Promise<void>;
  canReturn(): boolean;
  originalView?(): boolean;
  manual?(test:"size"|"costs"): void;
  restore(): Promise<void>;
  room: import("./speed-room.js").LoadRoom;
  open(place: Destination, signal: AbortSignal): Promise<void>;
};
const pause = (ms: number) => new Promise<void>(resolve => setTimeout(resolve,ms));
const interrupted: Reading = { outcome:"interrupted", note:"Stopped here" };
const skip = (note: string): Reading => ({ outcome:"skipped", note });

// The frame callbacks own their own cleanup. Let them unwind before the next
// scene, even after a timeout. Racing a load against a timer can replace a world
// after the next measurement has already begun.
export async function measure(kit: WorldKit, f: Forge, trip: Trip, key: Part, parent: AbortSignal, run: Journal): Promise<Reading> {
  const controller = new AbortController(), signal = controller.signal;
  const cancel = () => controller.abort();
  parent.addEventListener("abort",cancel,{once:true});
  const timeout = setTimeout(cancel, ((parts[key][1] || 150) * 2 + 90) * 1000);
  const xr = run.mode !== "desk";
  const guard = () => {
    if (parent.aborted || signal.aborted || f.unseen || f.inXR !== xr || f.team?.active) throw Error("Interrupted");
  };
  async function ready() {
    // Allow previous frames and deferred geometry disposal to finish.
    const until = performance.now() + 60000;
    for (;;) {
      await pause(120);
      guard();
      if (f.ready && !f.settling && !f.hydrating && !f.busyDrawing && f.group.visible && !kit.crossingActive?.()) break;
      if (performance.now() > until) throw Error("Still loading");
    }
  }
  async function arrive(map: Destination) {
    guard();
    if (f.performanceSample?.test !== map || !f.playing || (map !== "fern-falls" && !f.stream?.bundled)) {
      await trip.open(map,signal);
      await ready();
    }
    if (f.performanceSample?.test !== map || !f.playing || (map !== "fern-falls" && !f.stream?.bundled)) throw Error("Map unavailable");
  }
  try {
    await ready();
    if (f.frameProbe || f.sceneFrame || f.benchmarkFrame) return skip("Another test is running");
    if ((key === "map" || key === "sky") && trip.originalView?.() === false)
      return skip("The original view is no longer open");
    const create = factoryFor(key);
    if (create) {
      const test = await create({kit,forge:f,trip});
      guard();
      return await runStep(test,signal);
    }
    if (key === "lamps" || key === "effects" || key === "surfaces") {
      const {guardRoom} = await import("./speed-room.js");
      guard();
      return await guardRoom(kit,f,key,signal,trip.room);
    }
    if (key === "fern" || key === "grass" || key === "detail") await arrive("fern-falls");
    if (key === "house") {
      const driver = houses.get(f);
      if (!driver) return skip("House test unavailable");
      const got = await driver(signal,key);
      return got ? receipt(got) : interrupted;
    }
    if (key === "bell" || key === "order" || key === "fires" || key === "walls" || key === "shadows") await arrive("bellwater640");
    if (key === "palm" || key === "sea") await arrive("palmbay640-2");
    if (!xr || key === "map" || key === "fern" || key === "grass" || key === "detail") {
      const sample = scenes.get(f);
      if (!sample) return skip("Map test unavailable");
      const got = await sample(signal,key);
      return got ? receipt(got) : interrupted;
    }
    const costPage = key === "fires" ? 0 : key === "walls" ? 2 : key === "sea" ? 3 : undefined;
    const page = (shadows?: import("./shadow-test.js").ShadowPart[]) =>
      installBenchmark(kit,f,() => false,() => {},{signal,order:key === "order",costPage,shadows}).run!();
    let measured = await page(key === "shadows" ? [] : undefined);
    if (measured?.nextShadows) {
      // v12 has a single envelope for both maps. Hold just the numeric
      // readings, release the first scene and finish in the same XR session.
      await arrive("palmbay640-2");
      measured = await page(measured.nextShadows);
    }
    return measured?.answer ? receipt(measured) : interrupted;
  } finally {
    clearTimeout(timeout);
    parent.removeEventListener("abort", cancel);
  }
}
