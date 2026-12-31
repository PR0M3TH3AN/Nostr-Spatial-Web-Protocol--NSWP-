declare const __x10Try: boolean;
// What "What this room costs" sends to BitPulse: a piece after every four parts, so that a crash loses little. Figures and
// fixed names only, never where somebody stood or looked.
import type { Drawing } from "./drawn-by.js";
import { tellsTour, x10, type X10Map } from "./x10-spots.js";
export { tellsTour };
import { runningBuild } from "nswp-sdk/three";
import type { Load } from "./headset-load.js";
import type { Ran } from "./ran.js";
import type { LampLight } from "./room-shadow-test.js";
import type { Drawn } from "./speed-report.js";
import type { CostTurn, Part } from "./room-costs-plan.js";
import type { Taken } from "./room-opening.js";
import { settingsTaken } from "./test-settings.js";

/** Only in a build made with --cost-changes: until BitPulse knows `changed`, it turns away a piece that has it. */
declare const __costChanges: boolean;
export const tellsChanges = typeof __costChanges !== "undefined" && __costChanges;

/** The same in every piece of a run: BitPulse puts the pieces together by it. */
export type RunHead = {
  /** Fresh at every start, never kept for another run. */ run: string; planned: number;
  map: X10Map | "guard" | "cabin" | "lantern"; /** Whether all of the room as it opens was there. */ whole: boolean; /** Which parts weren't, by their fixed names. Missing where that isn't known. */ changed?: readonly Part[]; /** Whether everything a row can change was as the test wants it. */ settings?: Taken; lamps: LampLight;
  picture: Drawn; /** How sharp our own browser drew the edges of the view, in its own words. */ drawing?: Drawing | null; overlap: boolean | null; ran: Ran; session: "xr" | "xr-emulated"; hz: number | null; /** Whose word the rate is: the headset's, or what our own browser asks it for. */ hzSource?: "session" | "declared";
};
export const freshHex = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

const hundredths = (n: number) => Math.round(n * 100);
/** A figure that can't be right is one that isn't known. */
const upTo = (n: number | null, most: number) => (n !== null && Number.isFinite(n) && n >= 0 && Math.round(n) <= most ? Math.round(n) : null);
/** A turn in numbers, in BitPulse's order. `tells`: the graphics time is the headset's own. */
export function figuresOf(t: CostTurn<string>, tells: boolean) {
  const gpu = tells && t.gpuMs !== null ? upTo(t.gpuMs * 100, 60000) : null, MHz = gpu === null ? null : upTo(t.MHz, 2000) || null;
  return [t.frames, hundredths(t.seconds), hundredths(t.longestMs), gpu, MHz, gpu === null ? 0 : Math.min(20, Math.max(0, Math.round(t.readings))),
    t.cpuMs === null ? null : upTo(t.cpuMs * 100, 60000), upTo(t.draws, 1e6), upTo(t.triangles, 1e8), upTo(t.programs, 5000)] as const;
}
/** Whether BitPulse can take a turn at all. */
export const fitsTurn = (t: CostTurn<string>) => t.frames >= 1 && t.frames <= 5000 && t.seconds >= 1 && t.seconds <= 20 && t.longestMs <= 5000;
export const knownBuild = (build: string | null | undefined): build is string => !!build && /^[0-9a-f]{32}$/.test(build);
/** The rate of the pictures, and whose word that is. */
export function rateOf({ hz: n, hzSource }: Pick<RunHead, "hz" | "hzSource">) {
  const hz = n !== null && Number.isFinite(n) && n > 0 && n <= 500 ? Math.round(n) : null;
  return { hz, refreshSource: hz === null ? null : hzSource ?? ("session" as const) };
}
/** One piece. `first`: how many turns of this run went before it. Nothing where the build isn't known or a turn can't be right. */
export function roomCosts(head: RunHead, first: number, turns: readonly CostTurn[], build = runningBuild(), tells = tellsChanges, tour = tellsTour) {
  const extra = (part: string) => ["plants", "land", "water"].includes(part);
  if (head.changed?.some(extra)) return;
  if (typeof __x10Try !== "undefined" && __x10Try && head.changed?.some(p=>p==="plain" || p==="side-pictures" || p==="walls-once")) return;
  if (typeof __x10Try !== "undefined" && __x10Try && turns.some(t=>t.name==="plain" || t.name==="side-pictures" || t.name==="walls-once")) {
    // Only a complete, symmetric control-room run in a single piece.
    if (!tour || head.map!=="x10-control" || first!==0 || head.planned!==8 ||
        turns.map(t=>t.name).join()!=="full,plain,side-pictures,walls-once,walls-once,side-pictures,plain,full") return;
  } else if (head.map.startsWith("x10-")) {
    const spot = x10.find(s => "x10-" + s.id === head.map);
    if (!tour || !spot || turns.some(t => t.name !== "full" && t.name !== "nothing" && !spot.parts.some(p => p === t.name) && (spot.id !== "desk" || extra(t.name)))) return;
  } else if (turns.some(t => extra(t.name))) return;
  if (!knownBuild(build) || !turns.length || turns.length > 10 || head.planned > 48 || first + turns.length > head.planned) return;
  if (!turns.every(fitsTurn)) return;
  const { picture: p } = head;
  return {
    v: 16 as const, project: "forge" as const, test: "room-costs" as const,
    // Our own trials' headset. A person's run is never marked.
    synthetic: "__xr" in globalThis,
    nonce: freshHex(), ran: head.ran,
    // Each turn has its own graphics time and clock.
    load: null as Load | null,
    session: head.session, build, map: head.map, ...rateOf(head),
    run: head.run, first, planned: head.planned, room: head.whole ? ("whole" as const) : ("changed" as const), ...(tells && head.changed && { changed: [...head.changed] }), ...(settingsTaken.send && head.settings && { settings: head.settings }), lamps: head.lamps,
    picture: [p.width, p.height, p.samples, p.route, p.resolve ?? null, head.overlap] as const,
    ...(head.drawing && head.ran.browser === "bitbrowser" && head.session === "xr" && { drawing: head.drawing }),
    // Only BitBrowser reads a headset's graphics chip.
    turns: turns.map((t) => [t.name, ...figuresOf(t, head.ran.browser === "bitbrowser" && head.session === "xr")] as const),
  };
}
export type RoomCostsReport = NonNullable<ReturnType<typeof roomCosts>>;
