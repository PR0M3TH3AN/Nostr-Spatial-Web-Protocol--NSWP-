// What "Compare softer edges" sends to BitPulse: one report for a whole run, at its end. Figures and fixed names only, and never which
// strength the visitor has chosen for themselves.
import { runningBuild } from "nswp-sdk/three";
import type { Load } from "./headset-load.js";
import { figuresOf, fitsTurn, freshHex, knownBuild, rateOf, type RunHead } from "./room-costs-body.js";
import { steps, type StepTurn } from "./softer-edges-plan.js";

/** Only in a build made with --softer-sent: until BitPulse knows this test, it turns its reports away. The words beside the start follow it. */
declare const __softerSent: boolean;
export const sendsSofter = typeof __softerSent !== "undefined" && __softerSent;

/** `refused`: the browser didn't take a strength. `stopped`: anything else that ended it early. */
export type Ended = "finished" | "refused" | "stopped";
export type SofterHead = Pick<RunHead, "map" | "whole" | "lamps" | "picture" | "ran" | "session" | "hz" | "hzSource"> & { changed: NonNullable<RunHead["changed"]> };

/** Nothing where the build isn't known, a turn can't be right, or it was neither our own browser in a headset nor a trial of ours. */
export function softerEdges(head: SofterHead, turns: readonly StepTurn[], ended: Ended, build = runningBuild()) {
  const trial = "__xr" in globalThis, { picture: p } = head;
  if (!knownBuild(build) || head.map !== "guard" || !(trial || head.ran.browser === "bitbrowser" && head.session === "xr")) return;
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
      step: t.name, counted: [...figuresOf(t, head.session === "xr"), t.drawn?.interrupted ?? null] as const,
      drawing: t.drawn?.drawing ?? null, samples: t.drawn?.samples ?? null, resolve: t.drawn?.resolve ?? null, stale: t.drawn?.stale ?? null,
    })),
  };
}
export type SofterReport = NonNullable<ReturnType<typeof softerEdges>>;
