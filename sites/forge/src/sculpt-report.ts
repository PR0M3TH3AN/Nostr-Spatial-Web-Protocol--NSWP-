import { runningBuild } from "nswp-sdk/three";
import type { Load } from "./headset-load.js";
import { quests, type Ran } from "./ran.js";
import type { Group } from "./sculpt-guide.js";

/** How the ground followed their hand, as they say it: one of three buttons. */
export const feels = { instant: "Instant", behind: "A beat behind", laggy: "Laggy" } as const;
export type Felt = keyof typeof feels;

/** What the sculpting test sends: how the ground followed the hand with each brush. Never the map, a place or a height. */
export function sculptReport(
  o: { ran: Ran; load: Load | null; session: "xr" | "xr-emulated"; hz: number | null; small: Group; large: Group; felt?: Felt | null },
  build = runningBuild(),
) {
  if (!build || !/^[0-9a-f]{32}$/.test(build) || !o.small.strokes && !o.large.strokes) return;
  const hz = o.hz !== null && Number.isFinite(o.hz) && o.hz > 0 && o.hz <= 500 ? Math.round(o.hz) : null;
  return {
    v: 7 as const,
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
    small: o.small,
    large: o.large,
    // Null is no answer.
    felt: o.felt ?? null,
  };
}
export type SculptReport = NonNullable<ReturnType<typeof sculptReport>>;
