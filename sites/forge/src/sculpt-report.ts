import { runningBuild } from "nswp-sdk/three";
import { crowdedMap } from "./crowded.js";
import type { Load } from "./headset-load.js";
import { quests, type Ran } from "./ran.js";
import { pictureFields, type RunPicture } from "./run-picture.js";
import type { Group } from "./sculpt-guide.js";
import { settingsTaken, type Taken } from "./test-settings.js";

/** How the ground followed their hand, as they say it: one of three buttons. */
export const feels = { instant: "Instant", behind: "A beat behind", laggy: "Laggy" } as const;
export type Felt = keyof typeof feels;

/** What both parts say of the run itself. */
function head(o: { ran: Ran; load: Load | null; session: "xr" | "xr-emulated"; hz: number | null; settings?: Taken; picture?: RunPicture }, build: string | null | undefined) {
  if (!build || !/^[0-9a-f]{32}$/.test(build)) return;
  const hz = o.hz !== null && Number.isFinite(o.hz) && o.hz > 0 && o.hz <= 500 ? Math.round(o.hz) : null;
  return {
    project: "forge" as const,
    // Our own trials' headset. A person's run is never marked.
    synthetic: "__xr" in globalThis,
    nonce: Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join(""),
    ran: o.ran,
    load: o.ran.browser === "bitbrowser" && o.ran.device in quests ? o.load : null,
    session: o.session,
    build,
    hz,
    refreshSource: hz === null ? null : ("session" as const),
    ...(settingsTaken.send && o.settings && { settings: o.settings }),
    ...pictureFields(o.ran, o.picture),
  };
}

/** What the sculpting test sends: how the ground followed the hand with each brush. Never the map, a place or a height. */
export function sculptReport(
  o: { ran: Ran; load: Load | null; session: "xr" | "xr-emulated"; hz: number | null; small: Group; large: Group; felt?: Felt | null; settings?: Taken; picture?: RunPicture },
  build = runningBuild(),
) {
  const top = head(o, build);
  if (!top || !o.small.strokes && !o.large.strokes) return;
  // Null is no answer.
  return { v: 7 as const, ...top, small: o.small, large: o.large, felt: o.felt ?? null };
}
export type SculptReport = NonNullable<ReturnType<typeof sculptReport>>;

/** The second part's, on the crowded map: v 7's groups at three places. The map is ours and the same for everybody, so its name goes along. */
export function crowdedReport(
  o: { ran: Ran; load: Load | null; session: "xr" | "xr-emulated"; hz: number | null; heapSmall: Group; heapLarge: Group; riverLarge: Group; felt?: Felt | null; settings?: Taken; picture?: RunPicture },
  build = runningBuild(),
) {
  const { heapSmall, heapLarge, riverLarge } = o, top = head(o, build);
  if (!top || !heapSmall.strokes && !heapLarge.strokes && !riverLarge.strokes) return;
  return { v: 13 as const, ...top, map: crowdedMap as "crowded-1", heapSmall, heapLarge, riverLarge, felt: o.felt ?? null };
}
export type CrowdedReport = NonNullable<ReturnType<typeof crowdedReport>>;
