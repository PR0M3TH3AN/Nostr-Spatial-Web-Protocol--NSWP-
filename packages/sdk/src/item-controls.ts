/**
 * Pressing what is in your hand (protocol/17-items.md): the same two presses on every kind of device.
 *
 * An item that does something says what its presses are called ("Fire", "Reload"). They are offered the way
 * everything else is:
 *
 * - **On a touch screen, under the thumb** (thumb-presses.ts; the owner, 2026-11-22, option B): a sight in the
 *   middle of the view, the first press as a large round button by the right thumb and the second as a smaller one
 *   (by the left thumb, if the visitor says so). The first press sends along the sight. A tap on the view is a walk,
 *   exactly as with nothing in hand: on a touch screen a tap never fires.
 * - **On the bar,** everywhere but a touch screen (where they are under the thumb). At a desk they come right after
 *   the place's own first keys (the place, Leave, the microphone: `barInOrder`), so they are its number keys after
 *   those, and before anything else, so a narrow screen never leaves one off. In a headset they lead the menu's bar
 *   (`headsetBar`), and a tag over the holding hand says its trigger and its B or Y (held-tag.ts).
 * - **A click on the view, at a desk,** is the first press, and what it sends out goes where the visitor clicked
 *   (`tap`, which the world calls from its own handling of a press, after its panels). A press held is not: that
 *   is still how they walk. So an item that reloads on a press when it is empty is reloaded by a click.
 * - **At a desk in the intense way of moving,** the mouse button is the first press, since the pointer is the
 *   view's there, and the other mouse button, held, aims along the item's sight where it has one. R is the second
 *   press, in either way of moving. Which buttons and which key are the one table's (core `MEANING_TABLE`), as
 *   every world's are.
 * - **In a headset,** the trigger of the hand that holds it is the first press (`trigger`, which the world calls
 *   from its own handling of a trigger, after anything of its console that the hand was pointing at), and its B, or
 *   Y on the left, the second.
 *
 * Nothing is offered while the item in hand does nothing, or its logic isn't running.
 *
 * **A thing with a lamp or a laser** (held-lamp.ts) has them on F and T at a desk, in either way of moving, and E uses
 * things while such a thing is in hand, as F does with anything else; on a phone one button goes round them; in a headset
 * the trigger of the hand on its front grip does (`lamps`, which the world calls from its own handling of a trigger).
 *
 * And **"Swap hands"**, in the Bag tab while anything is held (`swap`): what is held goes into the other hand, nothing
 * dropped between. At a desk and on a phone it is drawn on the other side of the view; in a headset it is in the other
 * hand, as when the free hand grabs it (presence.ts, `SWAP_REACH`).
 */
import type * as THREE from "three";
import type { Play } from "./play.js";
import { LAMP_KEYS, litWords, nextLit, type Lit } from "./held-lamp.js";
import { plainAtAnyPace, useOnE } from "./means.js";
import { setPlaySaysOfPage } from "./play-late.js";
import type { Controls } from "./ui/model.js";
import { meaningBindings, PRESS } from "@nswp/core";
import { currentForm } from "./form.js";
import { repliesShown, repliesUp } from "./replies-up.js";
import { createThumbPresses, setThumbSide, thumbSide } from "./thumb-presses.js";
import { addViewCover } from "./view-covers.js";

export interface ItemControlsOptions {
  /** What is in play now (`presence.play`), or null in a world with no items. */
  play(): Play | null;
  /** Which hand holds the item in a headset (`presence.holdingHand`): its controller's index, or -1. */
  holdingHand(): number;
  /** The view: a press of the mouse on it, while the pointer is the view's, is the first press. */
  dom?: HTMLElement | null;
  /** They began, or stopped, aiming along the sight of what they hold (`presence.setSighting`). */
  sight?: (on: boolean) => void;
  /** Whether a headset session is running: nothing is put under the thumb then. */
  presenting?: () => boolean;
  /**
   * Taking what is held into the other hand (`presence.swapHands`, `presence.heldSide`), and whether anything is held:
   * the "Swap hands" press is offered while something is. Left out, it isn't offered.
   */
  swap?: { holds(): boolean; side(): "left" | "right"; swap(): void };
  /**
   * The lamp and the laser of what is in hand: which it has, what is on, and turning them (`presence.lamps`, `setLit`).
   * While it has a flashlight F is that, and E does all that F does with anything else in hand (means.ts, `useOnE`).
   * Left out, none are offered.
   */
  lamps?: {
    has(): Lit;
    lit(): Lit;
    set(lit: Partial<Lit>): void;
    /** Whether the lamp's light shows the moment it is turned on. Until it does, turning it on says so. Left out, it always does. */
    ready?(): boolean;
  };
  /** The desk's keys are the page's own just now (a world being built, seen from above): the held thing's rest. */
  keysAway?(): boolean;
}

/** A press shorter than this is a tap; one held longer is the visitor walking, as it always was. */
export const TAP_MS = PRESS.tapMs;

/** How long the line that says how a thing is pressed stands, in milliseconds. */
export const HINT_MS = 3000;

/** What is said when a lamp is turned on whose light is still being made ready, and how long it stands at most, in milliseconds: some worlds never get that light. */
export const LAMP_WARMING = "Flashlight warming up…";
const WARMING_MS = 4700;

export interface ItemControls {
  /** Call when what is held, or what it does, may have changed. */
  refresh(): void;
  /** A trigger was pressed in a headset, on nothing of the console: true if that was the item's first press. */
  trigger(hand: number): boolean;
  /**
   * The view was pressed, at a desk, on none of the visitor's panels: `ray` is where, and `heldMs` for how long.
   * True if that was the item's first press, sent the way they pressed: the world then does nothing else with it.
   * `pointerType` is the press's own (a `PointerEvent`'s): a touch is never the item's, it is a walk. Left out,
   * the device they last pressed with decides.
   */
  tap(ray: { origin: THREE.Vector3; direction: THREE.Vector3 }, heldMs: number, pointerType?: string): boolean;
  /** The next of light, laser, both and off, for what is in hand: false where it has neither. */
  lamps(): boolean;
  /** What a phone's button for them says now, or "" where what is in hand has neither. */
  lampWords(): string;
  /** What is under the thumb now, for tests. */
  thumbs(): ReturnType<ReturnType<typeof createThumbPresses>["info"]>;
  dispose(): void;
}

export function addItemControls(controls: Controls, o: ItemControlsOptions): ItemControls {
  let shown = "";
  let menuOpen = false;
  // What a thing in hand says while what runs it hasn't come (play-late.ts).
  const unsaid = setPlaySaysOfPage((line) => void (hush(), controls.say(line)));
  const does = () => o.play()?.does ?? null;
  const touch = () => currentForm() === "touch";
  const hasLamps = (): Lit => o.lamps?.has() ?? { lamp: false, laser: false };
  /** On, and its light isn't there yet. */
  const warms = () => o.lamps?.ready?.() === false && hasLamps().lamp && o.lamps.lit().lamp;
  let warming = 0;
  const sayWarms = () => (controls.say(LAMP_WARMING), void (warming = Date.now()));
  /** One of the two turned over. Off is always off, also before its light has come. */
  const turnOver = (which: "lamp" | "laser") => {
    o.lamps!.set({ [which]: !o.lamps!.lit()[which] });
    if (which === "lamp" && warms()) sayWarms();
    refresh();
  };
  const nextLamps = (): boolean => {
    const has = hasLamps();
    if (!has.lamp && !has.laser) return false;
    o.lamps!.set(nextLit(o.lamps!.lit(), has));
    if (warms()) sayWarms();
    refresh();
    return true;
  };
  const lampWords = (): string => (hasLamps().lamp || hasLamps().laser ? litWords(o.lamps!.lit(), hasLamps()) : "");
  const thumbs = createThumbPresses({ use: () => useIt(), second: () => o.play()?.second(), light: () => void nextLamps() });
  /**
   * How what is held is pressed on a touch screen: under the thumb, and how they walk. With the kit's own stick and
   * buttons up (touch-pad.ts), Fire is on the pad's right and the stick walks; without, a tap walks.
   */
  const touchHint = (use: string) =>
    controls.pad ? `${use} goes where the ring is. The stick walks.` : `${use} goes where the ring is. Tap to walk.`;
  /**
   * How it is pressed, in one short line: gone after three seconds, or at the first press if that comes sooner. What
   * they took up is drawn just there, low in the view, and longer or more lines hid it (the guard room's rifle, 2026-12-29).
   */
  let hinted = "";
  let hintGone: ReturnType<typeof setTimeout> | undefined;
  const hush = () => {
    clearTimeout(hintGone);
    if (hinted) controls.signal(`hush:${hinted}`);
    hinted = "";
  };
  const hint = (words: string) => {
    hush();
    controls.say((hinted = words));
    hintGone = setTimeout(hush, HINT_MS);
  };
  const useIt = (toward?: THREE.Vector3) => {
    hush();
    o.play()?.use(toward);
  };
  /** Whether the pad was up when the hint was last said: said again, in its other words, when that changes. */
  let padSaid = controls.pad;
  const refresh = () => {
    // Held in the left: drawn low on the left of the view, and the lines said over it stand on the right (ui/hud.ts),
    // so a message the visitor needs to read never lies over what they hold.
    controls.setHeldSide(o.swap?.holds() && o.swap.side() === "left" ? "left" : "right");
    // Its light has come, or it is off, or it has been said long enough: the line is over.
    if (warming && (!warms() || Date.now() - warming >= WARMING_MS)) (warming = 0), controls.signal(`hush:${LAMP_WARMING}`);
    const now = does();
    const onTouch = touch();
    // Under the thumb, on a touch screen, while there is something to press and nothing is over the view; not while
    // the kit's own stick and buttons are up, whose Fire and Reload are these (touch-pad.ts).
    thumbs.show(now && onTouch && !menuOpen && !o.presenting?.() && !controls.pad ? { ...now, light: lampWords() } : null, thumbSide(), controls.theme);
    // The pad comes up or goes while something is held: how it is pressed now, said again.
    if (controls.pad !== padSaid) {
      padSaid = controls.pad;
      if (now?.use && onTouch && !o.presenting?.()) hint(touchHint(now.use));
    }
    const key = now ? `${now.use}|${now.second}|${onTouch}` : "";
    if (key === shown) return;
    const taken = !shown.startsWith(`${now?.use ?? ""}|${now?.second ?? ""}|`) || !shown;
    shown = key;
    controls.remove("item-use");
    controls.remove("item-second");
    // Nothing in hand that is aimed: the sight is down.
    if (!now) return hush(), void sight(false);
    // In the menu always, one press away; on the bar everywhere but a touch screen, where they are under the thumb.
    if (now.use) controls.add({ id: "item-use", section: "bag", icon: "check", tone: "primary", hotbar: !onTouch, lead: !onTouch, label: now.use, short: now.use, act: () => useIt() });
    if (now.second) controls.add({ id: "item-second", section: "bag", icon: "turn", hotbar: !onTouch, lead: !onTouch, label: now.second, short: now.second, act: () => o.play()?.second() });
    // Said once each time something that does something is taken up: how it is pressed. Not of one that can't act yet: it has said so.
    if (now.use && taken && !o.play()?.notReady) {
      // In a headset there is nothing to click: the tag over the holding hand says its trigger and B or Y (held-tag.ts).
      if (o.presenting?.()) return;
      if (onTouch) hint(touchHint(now.use));
      else hint(typeof document !== "undefined" && document.pointerLockElement ? `Click to ${now.use.toLowerCase()}${now.second ? `, R to ${now.second.toLowerCase()}` : ""}.` : `Click where you want to ${now.use.toLowerCase()}. Hold to walk.`);
    }
  };
  // The other hand, for anyone holding anything: in the Bag tab, beside what they hold.
  if (o.swap) {
    const swap = o.swap;
    controls.add({
      id: "item-swap-hands",
      section: "bag",
      icon: "turn",
      hidden: () => !swap.holds(),
      label: () => `Swap hands: into your ${swap.side() === "right" ? "left" : "right"} hand`,
      short: "Swap hands",
      act: () => swap.swap(),
    });
  }
  // Its lamp and its laser, in the Bag tab for everyone: how a visitor finds them, with the key at a desk beside them.
  if (o.lamps) {
    const lamps = o.lamps;
    const row = (which: "lamp" | "laser", words: string, key: string) => ({
      section: "bag",
      icon: which,
      hidden: () => !hasLamps()[which],
      label: () => `${words}: ${which === "lamp" && warms() ? "warming up" : lamps.lit()[which] ? "on" : "off"}${touch() || o.presenting?.() ? "" : ` (${key})`}`,
      short: words,
    });
    controls.add({ id: "item-lamp", ...row("lamp", "Flashlight", "F"), act: () => turnOver("lamp") });
    controls.add({ id: "item-laser", ...row("laser", "Laser", "T"), act: () => turnOver("laser") });
  }
  // Which thumb, for someone on a touch screen: in the Bag tab, beside what they hold.
  controls.add({
    id: "item-thumbs",
    section: "bag",
    icon: "turn",
    hidden: () => !touch() || !does(),
    label: () => `Buttons by your ${thumbSide()} thumb`,
    act: () => {
      setThumbSide(thumbSide() === "left" ? "right" : "left");
      refresh();
    },
  });
  const stopSignals = controls.onSignal((name) => {
    if (name !== "menuOpen" && name !== "menuClose") return;
    menuOpen = name === "menuOpen";
    refresh();
  });
  // What is held, and whether its logic is running, can change at any moment, and the device with it: looked at a
  // few times a second, and nothing is redrawn unless it changed.
  const watching = typeof setInterval === "function" ? setInterval(refresh, 250) : null;
  const typing = (e: Event): boolean => {
    // A listener on the window is told of the page's own element only: the chat's and a comment's box are inside one (a shadow root).
    const at = (e.composedPath?.()[0] ?? e.target) as HTMLElement | null;
    return !!at && (at.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName ?? ""));
  };
  let sighting = false;
  const sight = (on: boolean) => {
    if (on === sighting) return;
    sighting = on;
    o.sight?.(on);
  };
  // Which mouse button fires and which raises the sight, and which key is the second press: from the one table
  // (core `MEANING_TABLE`; docs/plans/intent-in-every-mode.md), the same as every world's, never written here.
  const desk = meaningBindings("intense");
  const onDown = (e: MouseEvent) => {
    if (!document.pointerLockElement || !does()) return;
    // A character's replies are up: the click is theirs (talk.ts).
    if (e.button === desk.fire?.mouse && repliesUp()) return;
    if (e.button === desk.fire?.mouse && does()?.use) useIt();
    // The other button brings the sight up and leaves it up, and the next press of it puts it down: nothing has
    // to be held while they aim (the owner, 2026-11-20).
    else if (e.button === desk.sight?.mouse) sight(!sighting);
  };
  // The other mouse button is the item's while the pointer is the view's: no menu comes up for it.
  const onMenu = (e: Event) => {
    if (document.pointerLockElement && does()) e.preventDefault();
  };
  const onLock = () => {
    if (!document.pointerLockElement) sight(false);
  };
  // A key the page took for itself is not this thing's too. One pressed with Ctrl or Alt is refused to the browser, which
  // looks the same and means nothing here (keep-open.ts, brisk.ts).
  const taken = (e: KeyboardEvent): boolean => !!o.keysAway?.() || (e.defaultPrevented && !e.ctrlKey && !e.metaKey && !e.altKey);
  const onKey = (e: KeyboardEvent) => {
    if (e.code === desk.second?.code && !e.repeat && plainAtAnyPace(e) && !typing(e) && !taken(e) && does()?.second) o.play()?.second();
  };
  const eUses = {};
  // Before anyone else's: F is the lamp's while the thing in hand has one, and using things is E's then.
  const onLampKey = (e: KeyboardEvent) => {
    const has = hasLamps();
    const away = taken(e) || !!o.presenting?.();
    useOnE(eUses, has.lamp && !away);
    if (away || typing(e) || menuOpen || repliesUp()) return;
    const which = e.code === LAMP_KEYS.lamp && has.lamp && !repliesShown() ? "lamp" : e.code === LAMP_KEYS.laser && has.laser ? "laser" : null;
    if (!which || !plainAtAnyPace(e)) return;
    // Held down, it is still this one's: it turns nothing twice, and is nobody else's either.
    if (!e.repeat) turnOver(which);
    e.stopImmediatePropagation();
  };
  if (o.lamps && typeof addEventListener === "function") addEventListener("keydown", onLampKey, true);
  o.dom?.addEventListener("mousedown", onDown);
  o.dom?.addEventListener("contextmenu", onMenu);
  if (typeof document !== "undefined") document.addEventListener("pointerlockchange", onLock);
  if (typeof addEventListener === "function") addEventListener("keydown", onKey);
  refresh();
  // The thumb buttons over the view: the kit's own, so what the visitor holds keeps clear of them (view-covers.ts).
  const stopCover = addViewCover(() => thumbs.info().buttons.map((b) => ({ x: b.x, y: b.y, width: b.w, height: b.h })), "buttons");
  return {
    refresh,
    tap(ray, heldMs, pointerType) {
      // A touch is a walk, as it is with nothing in hand: the first press is under the thumb there.
      if ((pointerType ?? (touch() ? "touch" : "mouse")) === "touch") return false;
      if (heldMs >= TAP_MS || !does()?.use) return false;
      useIt(ray.origin.clone().addScaledVector(ray.direction, 18));
      return true;
    },
    trigger(hand) {
      if (hand < 0 || hand !== o.holdingHand() || !does()?.use) return false;
      useIt();
      return true;
    },
    lamps: nextLamps,
    lampWords,
    thumbs: () => thumbs.info(),
    dispose() {
      unsaid();
      hush();
      useOnE(eUses, false);
      if (o.lamps && typeof removeEventListener === "function") removeEventListener("keydown", onLampKey, true);
      controls.remove("item-lamp");
      controls.remove("item-laser");
      if (watching) clearInterval(watching);
      stopSignals();
      stopCover();
      thumbs.dispose();
      controls.remove("item-thumbs");
      controls.remove("item-swap-hands");
      controls.setHeldSide("right");
      o.dom?.removeEventListener("mousedown", onDown);
      o.dom?.removeEventListener("contextmenu", onMenu);
      if (typeof document !== "undefined") document.removeEventListener("pointerlockchange", onLock);
      sight(false);
      if (typeof removeEventListener === "function") removeEventListener("keydown", onKey);
      controls.remove("item-use");
      controls.remove("item-second");
    },
  };
}
