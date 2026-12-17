/**
 * The way back into a headset, for someone who left a session to come here. The same in every world, whatever
 * draws it.
 *
 * A browser ends a headset session whenever the page changes, and starts one only on a press: nothing a page does
 * can change either, and no browser hands a session from one site to another. So a visitor who walked through a
 * door in a headset arrives looking at a flat page, and what is asked of them is made as small as it can be: the
 * whole page is the button. A press anywhere on it, with anything, takes them back in. They needn't aim at
 * anything, or read anything first. (The world's own controls over it, the menu and the few kept at hand, stay
 * what they are.)
 */
import { holdFullscreen } from "./fullscreen.js";

/**
 * How many times the browser has said a session may start with no press, on this page. A browser may say so before
 * any module of a world's has loaded, when nothing here could hear it (Worlds' perf-2040 probe, 2026-12-15: a grant at
 * the page's start was lost for good). A world that wants it heard however early puts the early listener first in its
 * page (docs/controls-kit.md, "Asked for at once"), which counts them in `nswpGranted`: taken as heard here.
 */
let grants = (() => {
  const early = (globalThis as { nswpGranted?: unknown }).nswpGranted;
  return typeof early === "number" && Number.isInteger(early) && early > 0 ? early : 0;
})();
const waitingForGrant = new Set<(again: boolean) => void>();
// Where a browser does carry a session on (a headset's own may, between two pages of one site), it says so with
// this event, and says it early: before a world is built. So it is listened for from the moment this is loaded.
// And it may say it again later on the same page: BitBrowser does when a sign-in window it opened over the world
// in VR closes itself (docs/backlog/phone-sign-in-reliable.md). So it is listened for for as long as the page lives.
// (One browser stops running the page altogether when asked to listen: it is left alone.)
try {
  if (typeof navigator !== "undefined" && navigator.xr && !/WebXRViewer\//i.test(navigator.userAgent)) {
    (navigator.xr as unknown as EventTarget).addEventListener("sessiongranted", () => {
      const again = grants > 0;
      grants++;
      for (const fn of [...waitingForGrant]) fn(again);
    });
  }
} catch {
  /* not offered here */
}
/**
 * Run this each time the browser says a session may start with no press at all, and now if it already has.
 * `again` is false for the first time on this page (a session carried through a door) and true for each after it (a
 * session given back on the same page, as after a sign-in window over it closed). Returns how to stop.
 */
export function whenSessionGranted(fn: (again: boolean) => void): () => void {
  waitingForGrant.add(fn);
  if (grants > 0) fn(false);
  return () => void waitingForGrant.delete(fn);
}

export interface HeadsetOffer {
  remove(): void;
  /** The press that was taken didn't start a session. The next one is tried. */
  failed(): void;
}

/** A press of one of these is somebody finding their way round the page, not an answer. */
const NOT_A_PRESS = new Set(["Tab", "Shift", "Control", "Alt", "Meta", "CapsLock", "ContextMenu"]);
/** How long one press is given to start a session before another is taken. Several things are heard for each press. */
const TRYING_MS = 2000;
/** How long a press that nothing was heard of is waited on. A headset may ask them something first. */
const GIVE_UP_MS = 12_000;

/**
 * Put the offer up. `enter` is called on a press anywhere but on the way to stay, and must start the session in
 * that same turn (a browser allows it only then). `stay` is called when they would rather look round on the
 * screen: with the link, or Escape. Whoever put it up takes it down (`remove`), once a session has started or
 * they have chosen to stay.
 */
export function offerHeadset(title: string, enter: () => void, stay: () => void, opts: { asked?: boolean; back?: boolean; open?: boolean; waiting?: Promise<void>; waitingSays?: string } = {}): HeadsetOffer {
  // Why it is up. Arriving from a headset: they left a session to come here, and this is the way back in. Asked
  // for (`asked`): they pressed "Enter VR" in a menu their client draws above this page. That press was not in this
  // page, and a browser starts a headset session only at a press that is: so this page asks for one of its own.
  // Either way the press here says "Launch", so the two presses of that second way each have their own name
  // (the owner, 2026-11-23: "Enter VR", then "Launch").
  const asked = opts.asked === true;
  // Back from BitLogin's screen, out of VR for a moment (ui/vr-aside.ts): "Back into VR", pressable once that screen
  // has gone (`waiting`). Or, where the browser wouldn't open a window from inside VR, "Open BitLogin" (`open`): one
  // press here opens it.
  const back = opts.back === true;
  const opening = opts.open === true;
  let waiting = !!opts.waiting;
  const scrim = document.createElement("div");
  scrim.id = "nswp-enter";
  scrim.setAttribute("role", "dialog");
  scrim.setAttribute("aria-label", asked ? `Launch VR in ${title}` : `You've arrived at ${title}`);
  Object.assign(scrim.style, { position: "fixed", inset: "0", zIndex: "50", display: "grid", placeContent: "center", justifyItems: "center", gap: "18px", padding: "24px", background: "rgba(4, 7, 11, 0.62)", textAlign: "center", cursor: "pointer" });
  const heading = document.createElement("p");
  heading.textContent = title;
  Object.assign(heading.style, { margin: "0", font: "700 clamp(28px, 6vw, 56px)/1.1 system-ui, sans-serif", color: "#eef5fb" });
  const go = document.createElement("button");
  go.type = "button";
  go.id = "nswp-enter-vr";
  go.textContent = opening ? "Open BitLogin" : back ? "Back into VR" : "Launch";
  // Large, for whoever does aim at it. Nobody has to: the page behind it does the same.
  Object.assign(go.style, { font: "700 clamp(24px, 5vw, 40px)/1 system-ui, sans-serif", minWidth: "min(78vw, 520px)", minHeight: "120px", padding: "0 32px", border: "0", borderRadius: "18px", background: "#eef5fb", color: "#04070b", cursor: "pointer" });
  const hint = document.createElement("p");
  hint.id = "nswp-enter-hint";
  hint.setAttribute("aria-live", "polite");
  const ready = opening ? "Press anywhere to open BitLogin, then come back here." : back ? "Press anywhere, with anything, to go back into VR." : asked ? "Press anywhere, with anything, to start VR." : "Press anywhere, with anything, to go back in.";
  // What it waits on, in words: BitLogin's screen, or the world's picture coming back (ui/lost-context.ts).
  const waitingWords = opts.waitingSays ?? "Back into VR, as soon as BitLogin is done.";
  hint.textContent = waiting ? waitingWords : ready;
  Object.assign(hint.style, { margin: "0", font: "500 clamp(18px, 3vw, 24px)/1.3 system-ui, sans-serif", color: "#eef5fb" });
  const flat = document.createElement("button");
  flat.type = "button";
  flat.id = "nswp-enter-flat";
  flat.textContent = "Look around on this screen";
  Object.assign(flat.style, { font: "500 18px/1 system-ui, sans-serif", padding: "14px 20px", border: "0", background: "none", color: "#eef5fb", textDecoration: "underline", cursor: "pointer" });
  // Waiting on the world's picture, the words come first, then the button where the eyes go next (the orchestrator,
  // 2026-12-16); everywhere else, as before.
  if (opts.waitingSays) scrim.append(heading, hint, go, flat);
  else scrim.append(heading, go, hint, flat);

  let tried = -Infinity;
  let up = true;
  let gaveUp: ReturnType<typeof setTimeout> | undefined;
  const presses = ["pointerup", "touchend", "keydown"] as const;
  const onPress = (e: Event) => {
    if (!up || waiting) return;
    const key = (e as KeyboardEvent).key;
    if (e.type === "keydown") {
      if (key === "Escape") return void stay();
      if (NOT_A_PRESS.has(key) || (e as KeyboardEvent).repeat) return;
    }
    // The way to stay is the one thing on the page that isn't the way in: a press on it, or the keys that press
    // it once they have moved to it. Any other key is still the way in.
    const at = e.target instanceof Element ? e.target : null;
    const onStay = !!at && flat.contains(at);
    if (onStay && (e.type !== "keydown" || key === "Enter" || key === " ")) return;
    // And the world's own controls, which sit over this, are still themselves: a press on the menu opens the menu.
    // Everything else is this page, however it is drawn.
    if (at && !scrim.contains(at) && at !== document.body && at !== document.documentElement && !(at instanceof HTMLCanvasElement)) return;
    // A browser says one press several ways. The first is taken, and the rest are that same press.
    const now = performance.now();
    if (now - tried < TRYING_MS) return;
    tried = now;
    hint.textContent = "Starting VR…";
    // Nothing came of it, and nobody said so: they aren't left reading that it is starting.
    clearTimeout(gaveUp);
    gaveUp = setTimeout(failed, GIVE_UP_MS);
    enter();
  };
  const failed = () => {
    clearTimeout(gaveUp);
    if (!up) return;
    tried = -Infinity;
    hint.textContent = "That press didn't start VR. Press again, anywhere.";
  };
  flat.addEventListener("click", stay);
  // Dimmed while BitLogin's screen is up: a press then is that screen's, and this takes none until it has gone.
  const dim = (on: boolean) => {
    go.disabled = on;
    scrim.style.opacity = on ? "0.55" : "1";
    hint.textContent = on ? waitingWords : ready;
  };
  if (opts.waiting) {
    dim(true);
    void opts.waiting.then(() => {
      waiting = false;
      if (up) dim(false);
    });
  }
  for (const type of presses) addEventListener(type, onPress, true);
  // A browser gives one press to one thing. While this is up, the press is for the headset, not the screen.
  holdFullscreen(true);
  document.body.append(scrim);
  go.focus();
  return {
    remove() {
      if (!up) return;
      up = false;
      clearTimeout(gaveUp);
      for (const type of presses) removeEventListener(type, onPress, true);
      holdFullscreen(false);
      scrim.remove();
    },
    failed,
  };
}
