/**
 * How a visitor moves in a headset: what they chose, kept in this browser and carried from world to world, and the
 * rows in Moving that change it. Casual or intense, the turn, which hand moves them, narrowing, the fade; and the
 * note, shown the first time they are in a headset with no choice said or kept: they move the intense way, and one
 * press puts them in steps.
 *
 * It draws nothing and touches no headset, so that every world has the same rows and the same choices whatever it
 * is made with: a Three.js world's hands (input.ts) and the engine script (engine-hands.ts) both keep it here.
 * Moved out of input.ts word for word, with the two things it asked of the renderer (whether a session is running,
 * and to be told when one starts) handed in.
 */
import { cleanComfort, hasComfort, loadComfort, saveComfort, CASUAL_COMFORT, INTENSE_COMFORT, isIntense, type Comfort } from "./actions.js";
import { mayAskHowTheyMove } from "./ask-once.js";
import { arrivedSettings, reportSettings } from "./settings.js";
import type { Controls } from "./ui/model.js";

/**
 * The note shown once, the first time a visitor is in a headset with no choice said or kept (the owner, 2026-12-11):
 * the menu comes up at it, and goes by itself after `stays` seconds, or with either press.
 */
export const MOVE_NOTE = {
  says: "You walk and turn smoothly with the sticks. If that makes you feel unwell, move in steps: point at the floor to step there, and turn a notch at a time. Moving, in this menu, changes it whenever you like.",
  steps: "Move in steps instead",
  smooth: "Keep moving smoothly",
  stays: 15,
} as const;

/** The words of the question once asked here, before intense was the default. Kept for anything that shows them. */
export const MOVE_QUESTION = {
  casual: "Casual: point to step, turn in notches",
  intense: "Intense: walk and turn smoothly with the sticks",
} as const;

export interface ComfortOptions {
  /** The world's controls: the rows in Moving are added to them, and the one question. Left out, there are no rows. */
  controls?: Controls;
  /** They were moving the intense way in a headset where they came from (their own client says so). */
  arrivedIntense?: boolean;
  /** Whether a headset session is running now. */
  presenting(): boolean;
  /** Be told when a headset session starts. Returns how to stop. */
  onSessionStart?(fn: () => void): () => void;
}

export interface ComfortKeeper {
  /** How they move, as it is now. */
  readonly comfort: Comfort;
  /** Change it. `keep` remembers it as their own choice, for this site and the next. */
  setComfort(patch: Partial<Comfort>, keep?: boolean): void;
  dispose(): void;
}

export function keepComfort(o: ComfortOptions): ComfortKeeper {
  // How they had their hands set where they came from, in place of what this site remembered (settings.ts).
  const came = arrivedSettings();
  // Whether they have said how they move in a headset: in their settings as they arrived, kept on this site, or
  // moving the intense way where they came from. Until then nothing is said about it to the next place, and the
  // first time they are in a headset here they are told how they move, with a press for steps (the owner,
  // 2026-12-11; until then they were asked, 2026-11-21).
  let answered = came.headset !== undefined || hasComfort() || o.arrivedIntense === true;
  let comfort: Comfort = { ...loadComfort(), ...(came.headset === "intense" ? INTENSE_COMFORT : came.headset === "casual" ? CASUAL_COMFORT : {}), ...(came.turn !== undefined ? { turnStep: came.turn } : {}), ...(came.hand !== undefined ? { moveHand: came.hand } : {}), ...(came.narrow !== undefined ? { narrow: came.narrow } : {}), ...(came.fade !== undefined ? { fade: came.fade } : {}) };
  if (came.turn !== undefined || came.hand !== undefined || came.narrow !== undefined || came.fade !== undefined || came.headset !== undefined) saveComfort(comfort);
  reportSettings("hands", () => ({ turn: comfort.turnStep, hand: comfort.moveHand, narrow: comfort.narrow, fade: comfort.fade, ...(answered ? { headset: isIntense(comfort) ? ("intense" as const) : ("casual" as const) } : {}) }), (now) => {
    // Their client's menu changed how they move in a headset (settings.ts, `changeSettings`).
    const patch: Partial<Comfort> = { ...(now.headset === "intense" ? INTENSE_COMFORT : now.headset === "casual" ? CASUAL_COMFORT : {}), ...(now.turn !== undefined ? { turnStep: now.turn } : {}), ...(now.hand !== undefined ? { moveHand: now.hand } : {}), ...(now.narrow !== undefined ? { narrow: now.narrow } : {}), ...(now.fade !== undefined ? { fade: now.fade } : {}) };
    if (now.headset !== undefined) answered = true;
    if (Object.keys(patch).length) setComfort(patch, true);
  });
  /** What to undo when this is put away. */
  const stops: (() => void)[] = [];

  const setComfort = (patch: Partial<Comfort>, keep = false) => {
    comfort = { ...comfort, ...cleanComfort(patch) };
    if (keep) {
      saveComfort(comfort);
      // Their own hand on a control is a choice: from now on it goes with them.
      answered = true;
    }
  };
  // They were moving the intense way in a headset where they came from: the same here, kept as their choice.
  if (o.arrivedIntense && !isIntense(comfort)) setComfort(INTENSE_COMFORT, true);
  if (o.controls) {
    const controls = o.controls;
    let headset = false;
    void navigator.xr
      ?.isSessionSupported("immersive-vr")
      .then((ok) => {
        headset = ok;
        controls.addSection({ id: "moving", label: "Moving", icon: "step", note });
      })
      .catch(() => {});
    const hidden = () => !headset;
    const note = () =>
      comfort.move === "steps"
        ? "With a controller: push a stick forward, point at the floor and let go to step there. Flick the other stick to turn. Squeeze the grip to pick things up. Pointing and selecting does everything too."
        : "With a controller: one stick walks, the other turns. If it makes you feel unwell, go back to stepping: it is the comfortable way.";
    controls.addSection({ id: "moving", label: "Moving", icon: "step", note });
    const change = (patch: Partial<Comfort>) => {
      setComfort(patch, true);
      controls.addSection({ id: "moving", label: "Moving", icon: "step", note });
    };
    controls.add(
      {
        // One switch for the two ways of moving in a headset. The settings under it are what it sets, and can
        // each be changed afterwards.
        id: "move-style",
        section: "moving",
        icon: "motion",
        hidden,
        on: () => isIntense(comfort),
        label: () => `${o.presenting() ? "How you move" : "In a headset"}: ${isIntense(comfort) ? "intense" : "casual"}`,
        short: "Style",
        act: () => {
          const intense = !isIntense(comfort);
          change(intense ? INTENSE_COMFORT : CASUAL_COMFORT);
          controls.say(
            intense
              ? "Intense: one stick walks, the other turns, smoothly, with the whole view. If it makes you feel unwell, go back to casual."
              : "Casual: point at the floor to step there, and turn a notch at a time. The comfortable way.",
          );
        },
      },
      { id: "move-mode", section: "moving", icon: "step", hidden, on: () => comfort.move === "smooth", label: () => (comfort.move === "steps" ? "Moving in steps. Walk smoothly instead" : "Walking smoothly. Move in steps instead"), short: "Walk", act: () => change({ move: comfort.move === "steps" ? "smooth" : "steps" }) },
      {
        id: "turn-mode",
        section: "moving",
        icon: "turn",
        hidden,
        on: () => comfort.turn === "smooth",
        label: () => (comfort.turn === "smooth" ? "Turning smoothly. Turn in steps instead" : `Turning ${comfort.turnStep}° at a time. Change`),
        short: "Turn",
        // In steps of 30, then 45, then 90, then smoothly, and round again.
        act: () => change(comfort.turn === "smooth" ? { turn: "steps", turnStep: 30 } : comfort.turnStep === 30 ? { turnStep: 45 } : comfort.turnStep === 45 ? { turnStep: 90 } : { turn: "smooth" }),
      },
      { id: "move-hand", section: "moving", icon: "motion", hidden, label: () => `The ${comfort.moveHand} stick moves you. Swap hands`, short: "Hands", act: () => change({ moveHand: comfort.moveHand === "left" ? "right" : "left" }) },
      {
        id: "move-narrow",
        section: "moving",
        icon: "look",
        hidden: () => hidden() || (comfort.move === "steps" && comfort.turn === "steps"),
        on: () => comfort.narrow,
        label: () => (comfort.narrow ? "The view narrows while you move. Turn that off" : "Narrow the view while you move"),
        short: "Narrow",
        act: () => change({ narrow: !comfort.narrow }),
      },
      {
        // A jump the kit makes (a step, being stepped aside) fades to black and back: casual's default, intense's not.
        id: "move-fade",
        section: "moving",
        icon: "look",
        hidden,
        on: () => comfort.fade,
        label: () => (comfort.fade ? "The view fades when you step. Turn that off" : "Fade the view when you step"),
        short: "Fade",
        act: () => change({ fade: !comfort.fade }),
      },
    );
    // The first time they are in a headset here, with no choice said or kept: the menu comes up at a note saying
    // they move the intense way, with a press for steps and one to keep it. Shown once: put away, gone by itself
    // after MOVE_NOTE.stays seconds, or either press, and it is kept as their way, and never shown again. Once they
    // have pressed or scrolled anything in that menu it is theirs: it stays up, and the note goes as they put it away. (The
    // owner, 2026-12-11: "maybe the first time they've log in they should have a float up like a floating pop up
    // tell them that that they can adjust that in the settings".)
    let telling = false;
    let menuUsed = false;
    let goesBy: ReturnType<typeof setTimeout> | undefined;
    /** Kept with no press of theirs: never over a way of moving they chose elsewhere meanwhile. */
    const keepAsIs = () => {
      if (!answered) setComfort(INTENSE_COMFORT, true);
    };
    /** The note has done its work: put away, with the menu if it is still up at it. */
    const noteDone = () => {
      telling = false;
      clearTimeout(goesBy);
      controls.signal("hide:how-you-move");
    };
    const answer = (intense: boolean) => {
      if (!telling) return;
      setComfort(intense ? INTENSE_COMFORT : CASUAL_COMFORT, true);
      controls.say(intense ? "Moving smoothly. You can change it in Moving." : "Casual: point at the floor to step there, and turn a notch at a time. You can change it in Moving.");
      noteDone();
    };
    controls.addSection({ id: "how-you-move", label: "How you move", icon: "motion", note: () => (telling ? MOVE_NOTE.says : "") });
    controls.add(
      { id: "how-casual", section: "how-you-move", icon: "step", hidden: () => !telling, label: MOVE_NOTE.steps, act: () => answer(false) },
      { id: "how-intense", section: "how-you-move", icon: "motion", hidden: () => !telling, label: MOVE_NOTE.smooth, act: () => answer(true) },
    );
    // Put away while it is up, in the headset, is keeping the intense way. Not the flat menu closing as the session
    // starts, which is no answer of theirs.
    let toldAt = 0;
    const stopTelling = controls.onSignal((name) => {
      if (!telling) return;
      if (name === "menuUsed") menuUsed = true;
      else if (name === "menuClose" && o.presenting() && performance.now() - toldAt > 1500) (keepAsIs(), noteDone());
      // Out of the headset with it still up in a menu they were using: told, too.
      else if (name === "menuClose" && !o.presenting() && answered) noteDone();
    });
    const tell = () => {
      if (answered || telling || !mayAskHowTheyMove()) return;
      telling = true;
      menuUsed = false;
      toldAt = performance.now();
      controls.signal("show:how-you-move");
      goesBy = setTimeout(() => {
        keepAsIs();
        if (!menuUsed) noteDone();
      }, MOVE_NOTE.stays * 1000);
    };
    const stopStart = o.onSessionStart?.(tell);
    stops.push(() => {
      stopStart?.();
      stopTelling();
      clearTimeout(goesBy);
    });
  }

  return {
    get comfort() {
      return comfort;
    },
    setComfort,
    dispose() {
      for (const stop of stops.splice(0)) stop();
    },
  };
}
