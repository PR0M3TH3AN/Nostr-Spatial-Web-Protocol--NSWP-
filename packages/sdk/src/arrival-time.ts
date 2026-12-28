/**
 * How long an arrival takes: three figures, once each a page.
 *
 *   drawn     from the page's start to the first picture of the world
 *   headset   from the page's start to the first picture of it in the headset, for someone who arrives in VR: carried
 *             here in it, or without a press on this page
 *   busy      the page's long tasks (50 ms and over) in the ten seconds after the later of the two, added up
 *
 * `addViewControls` watches for them, so every Three.js world has them: in its fault log, as marks on the browser's own
 * timeline, and for a page that counts them (`onArrivalTimed`). Nothing here sends anything, and it knows no world's name and no address.
 *
 * A figure that can't be had is not given, never guessed: `drawn` where the page was out of sight before that picture (a
 * tab opened behind another draws nothing until it is looked at), `busy` where the browser doesn't tell long tasks, or
 * the page went out of sight meanwhile. A page loaded ahead of time (prerendered) starts when it is shown. The time is
 * when three has given the picture's drawing to the graphics chip: the chip's own work on it comes after.
 *
 * Someone carried here in a headset sees the stars while the world is built (`pauseForStars`). The stars are no picture
 * of the world, nor is what is made ready behind them: all of that, the stars' own frames too, is in `drawn` and
 * `headset`, and none of it in `busy`, which begins after. How still the stars stood meanwhile is not told here.
 */
import type * as THREE from "three";
import { noteWorld } from "./noted.js";
import { onSceneDrawn } from "./scene-frame.js";

export const ARRIVAL_TIMED = {
  /** Long tasks are added up this long after the first picture, in ms, and are never said to be more. */
  busyForMs: 10_000,
  /** A browser tells of a long task a little after it: waited for, in ms. */
  toldWithinMs: 600,
} as const;

export type ArrivalFigure = "drawn" | "headset" | "busy";

type ArrivalListener = (figure: ArrivalFigure, ms: number) => void;
const arrivalFigures = new Map<ArrivalFigure, number>();
const arrivalListeners = new Set<ArrivalListener>();
let arrivalWatched = false;
let arrivalWaited = 0;

/**
 * For a world that draws before it is there (a sky while its ground is still being made): called early, before
 * `addViewControls`, no picture counts until the function it returns is called. Never called, because the load failed,
 * `drawn` and `headset` are not given: no figure rather than a wrong one. A world that doesn't ask has its first picture
 * counted.
 *
 *   const here = arrivalWaits();
 *   await theGround();
 *   here();
 */
export function arrivalWaits(): () => void {
  arrivalWaited++;
  let said = false;
  return () => {
    if (!said) arrivalWaited--;
    said = true;
  };
}

/**
 * Hear each figure once, in whole ms, as it is known, those known already at once. For a page's own daily totals, which
 * count in coarse steps and never the time itself. Returns how to stop.
 */
export function onArrivalTimed(run: ArrivalListener): () => void {
  for (const [figure, ms] of arrivalFigures) run(figure, ms);
  arrivalListeners.add(run);
  return () => void arrivalListeners.delete(run);
}

function arrivalTold(figure: ArrivalFigure, ms: number): void {
  if (arrivalFigures.has(figure)) return;
  const whole = Math.max(0, Math.round(ms));
  arrivalFigures.set(figure, whole);
  noteWorld("arrival", { [figure]: whole });
  try {
    // On the browser's own timeline too, for its tools and our trials: "nswp-arrival:drawn", its figure as the detail.
    performance.mark(`nswp-arrival:${figure}`, { detail: whole });
  } catch {
    /* a timeline mark is a nicety */
  }
  for (const run of arrivalListeners) {
    try {
      run(figure, whole);
    } catch {
      /* a counter that fails takes nothing of the world with it */
    }
  }
}

/** The page's own start: when it was opened, or, loaded ahead of time, when it was shown. */
function arrivalStart(): number {
  const [opened] = performance.getEntriesByType?.("navigation") ?? [];
  return (opened as { activationStart?: number } | undefined)?.activationStart ?? 0;
}

/** The headset sessions people came here in. */
const arrivalSessions = new WeakSet<XRSession>();

/**
 * This session was carried here (`addViewControls` says so as it takes it over). A press before its first picture is then
 * a trigger pulled among the stars, not the way in, and browsers count that as a press on the page.
 */
export function arrivedInSession(session: XRSession): void {
  arrivalSessions.add(session);
}

/** Watch for this page's figures: its first pictures of `scene` through the visitor's own view. Once a page. */
export function timeArrival(renderer: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera): void {
  if (arrivalWatched || !(scene as THREE.Scene).isScene || typeof document === "undefined") return;
  arrivalWatched = true;
  const ahead = () => (document as Document & { prerendering?: boolean }).prerendering === true;
  let unseen = document.hidden && !ahead();
  const looked = () => {
    if (document.hidden && !ahead()) unseen = true;
  };
  document.addEventListener("visibilitychange", looked);

  let counting: ReturnType<typeof setTimeout> | undefined;
  /** Add up the long tasks from now on. Called again (the headset came after the screen), it starts over from there. */
  const countBusy = () => {
    clearTimeout(counting);
    const from = performance.now();
    counting = setTimeout(() => {
      over = true;
      document.removeEventListener("visibilitychange", looked);
      for (const e of tasks?.takeRecords() ?? []) long.push(e);
      tasks?.disconnect();
      if (!tasks || unseen) return;
      arrivalTold("busy", Math.min(ARRIVAL_TIMED.busyForMs, long.reduce((sum, e) => sum + (e.startTime >= from && e.startTime < from + ARRIVAL_TIMED.busyForMs ? e.duration : 0), 0)));
    }, ARRIVAL_TIMED.busyForMs + ARRIVAL_TIMED.toldWithinMs);
  };
  const long: PerformanceEntry[] = [];
  let tasks: PerformanceObserver | null = null;
  try {
    if (PerformanceObserver.supportedEntryTypes.includes("longtask")) {
      tasks = new PerformanceObserver((list) => void long.push(...list.getEntries()));
      tasks.observe({ type: "longtask" });
    }
  } catch {
    tasks = null; // not told here: `busy` isn't given
  }

  let over = false;
  let drawn = false;
  let inHeadset = false;
  onSceneDrawn(scene as THREE.Scene, (_, __, through) => {
    if (over || inHeadset || arrivalWaited > 0) return;
    const presenting = renderer.xr.isPresenting;
    // A picture taken for something else (a reflection, a door's view, a preview) is seen through a camera of its own.
    if (through !== (presenting ? renderer.xr.getCamera() : camera)) return;
    if (drawn && !presenting) return;
    const took = performance.now() - arrivalStart();
    if (!drawn) {
      drawn = true;
      if (!unseen || presenting) arrivalTold("drawn", took);
    }
    if (presenting) {
      inHeadset = true;
      // Entered by a press here: that is no arrival, and how long they looked round first says nothing of the page.
      const session = renderer.xr.getSession();
      const carried = !!session && arrivalSessions.has(session);
      const pressed = !carried && (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive === true;
      if (pressed) return;
      unseen = false;
      arrivalTold("headset", took);
    }
    countBusy();
  });
}
