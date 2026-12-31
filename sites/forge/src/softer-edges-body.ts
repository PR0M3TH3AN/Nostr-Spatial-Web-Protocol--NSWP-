// What "Compare softer edges" sends to BitPulse: one report for a whole run, at its end. Figures and fixed names only, and never which
// strength the visitor has chosen for themselves.
import { runningBuild } from "nswp-sdk/three";
import type { Load } from "./headset-load.js";
import { figuresOf, fitsTurn, freshHex, knownBuild, rateOf, type RunHead } from "./room-costs-body.js";
import { steps, type StepTurn } from "./softer-edges-plan.js";

/** Only a build made with --softer-sent offers to send the comparison. */
declare const __softerSent: boolean;
export const sendsSofter = typeof __softerSent !== "undefined" && __softerSent;

/** BitPulse v17 uses guardRooms, a narrower list than the room-cost tour.
 * Never relabel a different view as the guard desk to get it accepted. */
export const softerMap = (map: string) => map === "guard" || map === "x10-desk";

/** `refused`: the browser didn't take a strength. `stopped`: anything else that ended it early. */
export type Ended = "finished" | "refused" | "stopped";
export type SofterHead = Pick<RunHead, "map" | "whole" | "lamps" | "picture" | "ran" | "session" | "hz" | "hzSource"> & { changed: NonNullable<RunHead["changed"]> };

/** Nothing where the build isn't known, a turn can't be right, or it was neither our own browser in a headset nor a trial of ours. */
export function softerEdges(head: SofterHead, turns: readonly StepTurn[], ended: Ended, build = runningBuild()) {
  const trial = "__xr" in globalThis, { picture: p } = head;
  const tells = head.ran.browser === "bitbrowser" && head.session === "xr";
  if (!knownBuild(build) || !softerMap(head.map) || !(trial || tells)) return;
  if (!turns.every((t, i) => t.name === steps[i] && fitsTurn(t)) || (ended === "finished") !== (turns.length === steps.length)) return;
  const said = <K extends "samples" | "resolve">(k: K) => turns.find((t) => t.drawn?.[k])?.drawn?.[k] ?? p[k] ?? null;
  return {
    v: 17 as const, project: "forge" as const, test: "softer-edges" as const,
    // Our own trials' headset. A person's run is never marked.
    synthetic: trial,
    nonce: freshHex(), ran: head.ran, load: null as Load | null,
    session: head.session, build, map: head.map, ...rateOf(head),
    room: head.whole ? ("whole" as const) : ("changed" as const), changed: [...head.changed], lamps: head.lamps,
    // Nobody reads the overlapped frames in this test.
    picture: [p.width, p.height, said("samples"), p.route, said("resolve"), null] as const,
    ended,
    steps: turns.map((t) => ({
      step: t.name, counted: [...figuresOf(t, tells), tells ? t.drawn?.interrupted ?? null : null] as const,
      drawing: t.drawn?.drawing ?? null, samples: t.drawn?.samples ?? null, resolve: t.drawn?.resolve ?? null, stale: t.drawn?.stale ?? null,
    })),
  };
}
export type SofterReport = NonNullable<ReturnType<typeof softerEdges>>;
