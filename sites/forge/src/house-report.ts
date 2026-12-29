import { runningBuild } from "nswp-sdk/three";
import type { Load } from "./headset-load.js";
import type { Figure } from "./landing.js";
import { quests, type Ran } from "./ran.js";
import { pictureFields, type RunPicture } from "./run-picture.js";
import { settingsTaken, type Taken } from "./test-settings.js";

type Counted = { frames: number; fps: number; slow: number; longest: number };
/** Pictures; pictures a second in tenths; how many came late, after more than three and a half refreshes (of 72 where `hz` is null); the longest in hundredths of a ms. */
const turns = (p: Counted) => ({ frames: p.frames, rate: Math.round(p.fps * 10), late: p.slow, longest: Math.round(p.longest * 100) });
const MOST = 12;

/** What "Watch a house go up" sends: pictures without and with building, and the parts of the building work. Never where they looked or walked. From a headset only, as with the other tests. */
export function houseReport(
  o: { ran: Ran; load: Load | null; session: "xr" | "xr-emulated"; hz: number | null; without: Counted; with: Counted; figures: ReadonlyMap<string, Figure>; settings?: Taken; picture?: RunPicture },
  build = runningBuild(),
) {
  if (!build || !/^[0-9a-f]{32}$/.test(build) || !o.without.frames || !o.with.frames) return;
  const hz = o.hz !== null && Number.isFinite(o.hz) && o.hz > 0 && o.hz <= 500 ? Math.round(o.hz) : null;
  return {
    v: 11 as const,
    project: "forge" as const,
    test: "house" as const,
    // Our own trials' headset. A person's run is never marked.
    synthetic: "__xr" in globalThis,
    nonce: Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join(""),
    ran: o.ran,
    load: o.ran.browser === "bitbrowser" && o.ran.device in quests ? o.load : null,
    session: o.session,
    build,
    map: "bellwater640" as const,
    hz,
    refreshSource: hz === null ? null : ("session" as const),
    ...(settingsTaken.send && o.settings && { settings: o.settings }),
    ...pictureFields(o.ran, o.picture),
    without: turns(o.without),
    with: turns(o.with),
    /** The parts that took longest at once: how often, all together and the most at once, in hundredths of a ms. */
    pieces: [...o.figures].sort(([, a], [, b]) => b.most - a.most).slice(0, MOST).map(([part, f]) => ({ part, times: f.n, ms: Math.round(f.ms * 100), most: Math.round(f.most * 100) })),
  };
}
export type HouseReport = NonNullable<ReturnType<typeof houseReport>>;
