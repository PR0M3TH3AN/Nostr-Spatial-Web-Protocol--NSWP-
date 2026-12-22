/**
 * Hands off the world while something of the headset's own is in front of it (docs/backlog/a-scene-asks-for-words.md).
 *
 * A headset's own keyboard or menu, or a browser's panel, leaves the session running and marks it "visible-blurred":
 * the world is still seen, but isn't what the visitor is using. The kit goes on drawing it, with its sound, voices and
 * the people in it; what a hand does then is meant for what is in front, so none of it reaches the world until the
 * session is "visible" again. Browsers differ here: some take the controllers away meanwhile, some leave them saying
 * everything they do. Both come to the same.
 *
 * Two ways a hand is heard, each stopped in one place:
 *   - the session's own events, a trigger or a grip pressed (`keepHandsOff`), before three or a world hears them;
 *   - sticks and buttons read each frame (`heardPad`).
 * A press that began in front of the world isn't the world's when it ends there: the last key pressed on a keyboard,
 * let go as the keyboard closes, presses nothing. Where the browser took the controllers away, that key is still down
 * as they are given back, and is told as a new press: one that starts before a hand has been read again isn't one.
 */
import type { PadLike } from "./actions.js";

/** What is asked of a session here; a browser too old to say how it is seen is taken to be visible. */
type Seen = Pick<XRSession, "visibilityState"> | null | undefined;

/** How far a stick is pushed to count as held. */
const PUSHED = 0.2;

/** How soon after the world is back a press by a hand with no buttons to read (a pinch) is still the keyboard's, in ms. */
const JUST_BACK_MS = 250;

interface Kept {
  /** Hands not read since the session was last out of view: what each holds down as it comes back is found then. */
  unread: Set<string>;
  /** What each hand held down as the session came back, by button, and its stick: not heard until let go. */
  down: Map<string, { buttons: Set<number>; stick: boolean }>;
}
const kept = new WeakMap<object, Kept>();

/** Whether something of the headset's own is in front of the world now, so nothing a hand does is meant for it. */
export function handsOff(session: Seen): boolean {
  const off = !!session?.visibilityState && session.visibilityState !== "visible";
  if (off) kept.set(session, { unread: new Set(["left", "right", "none"]), down: new Map() });
  return off;
}

/**
 * A controller's sticks and buttons, as the world may hear them: null while hands are off it, and without whatever
 * was already held down as it came back, until that is let go.
 */
export function heardPad(session: Seen, source: { handedness: string; gamepad?: PadLike | null | undefined }): PadLike | null {
  const pad = source.gamepad;
  if (!pad || handsOff(session)) return null;
  const k = session ? kept.get(session) : undefined;
  if (!k) return pad;
  const side = source.handedness;
  if (k.unread.delete(side))
    k.down.set(side, { buttons: new Set(pad.buttons.flatMap((b, i) => (b?.pressed ? [i] : []))), stick: pad.axes.some((a) => Math.abs(a) > PUSHED) });
  const down = k.down.get(side);
  if (!down) return pad;
  for (const i of down.buttons) if (!pad.buttons[i]?.pressed) down.buttons.delete(i);
  if (down.stick && !pad.axes.some((a) => Math.abs(a) > PUSHED)) down.stick = false;
  if (!down.buttons.size && !down.stick) {
    k.down.delete(side);
    return pad;
  }
  return {
    ...(pad.mapping !== undefined ? { mapping: pad.mapping } : {}),
    axes: down.stick ? pad.axes.map(() => 0) : pad.axes,
    buttons: pad.buttons.map((b, i) => (down.buttons.has(i) ? { pressed: false, touched: false, value: 0 } : b)),
  };
}

/**
 * Keep a session's presses from the world while hands are off it. Said before three takes the session
 * (`renderer.xr.setSession`), so it is heard first; the kit's own controls do it for every session they begin. The end
 * of a press that began in the world is always passed on, so nothing the world holds down stays down.
 */
export function keepHandsOff(session: XRSession): void {
  let backAt = -Infinity;
  session.addEventListener("visibilitychange", () => {
    if (!handsOff(session)) backAt = performance.now();
  });
  const unread = (s: XRInputSource) => !!s.gamepad && !!kept.get(session)?.unread.has(s.handedness);
  /** Whether this hand was already pressing as the world came back. */
  const wasDown = (s: XRInputSource) => (s.gamepad ? unread(s) : performance.now() - backAt < JUST_BACK_MS);
  for (const by of ["select", "squeeze"] as const) {
    // The hands whose press began in front of the world: theirs isn't the world's until it ends.
    const elsewhere = new Set<XRInputSource>();
    const stop = (e: Event) => e.stopImmediatePropagation();
    session.addEventListener(`${by}start`, (e) => {
      if (handsOff(session) || wasDown(e.inputSource)) elsewhere.add(e.inputSource);
      else elsewhere.delete(e.inputSource);
      if (elsewhere.has(e.inputSource)) stop(e);
    });
    session.addEventListener(by, (e) => {
      if (handsOff(session) || elsewhere.has(e.inputSource)) stop(e);
    });
    session.addEventListener(`${by}end`, (e) => {
      if (elsewhere.delete(e.inputSource)) stop(e);
      // Its hand has been let go in the world: on a page that never reads the buttons, the next press counts.
      if (!handsOff(session) && unread(e.inputSource)) kept.get(session)!.unread.delete(e.inputSource.handedness);
    });
  }
}
