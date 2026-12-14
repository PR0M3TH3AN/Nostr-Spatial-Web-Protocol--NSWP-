/**
 * The control that tells a visitor the world they are in has been updated,
 * and loads the latest (fresh.ts; protocol/09-what-a-world-owes.md, "Always
 * the latest"). It is in every world's console, and shows only when there is
 * something newer to load.
 */
import { watchFresh, type Fresh } from "../fresh.js";
import { signingIn } from "../signing-in.js";
import type { Controls, UiAction } from "./model.js";

/** Whether they are writing something a reload would lose. */
const writing = (): boolean => {
  const at = typeof document !== "undefined" ? document.activeElement : null;
  return !!at && (at.tagName === "INPUT" || at.tagName === "TEXTAREA" || (at as HTMLElement).isContentEditable === true);
};

/**
 * Whether a reload now would break what they are doing: in a room with someone else, or with their microphone open;
 * writing; signing in (BitLogin's grant would go to a page that is gone); or what `busy` adds (in a headset, say).
 * In a room alone, it is not: everyone joins the open room as they arrive (protocol/06), and a reload puts them back
 * in it, so counting that as busy left every world with rooms never loading a new build by itself.
 */
export function reloadWouldBreak(controls: Pick<Controls, "view">, busy?: () => boolean): boolean {
  return controls.view().chat.company || writing() || signingIn() || busy?.() === true;
}

/**
 * Watch for the site being updated, and return the control for it: "This place has been updated. Reload for the
 * latest", on the bar and under Help while it is so, and absent otherwise. `busy` says when a reload would break
 * what they are doing, beyond being in a room, writing or signing in, which are known here: in a headset, say.
 */
export function freshAction(controls: Controls, opts: { busy?: () => boolean; fresh?: Fresh } = {}): UiAction {
  const fresh =
    opts.fresh ??
    watchFresh({
      busy: () => reloadWouldBreak(controls, opts.busy),
      onStale: () => {
        controls.say("This place has been updated since you opened it. Reload for the latest: it is on your bar, and under Help.");
        controls.signal("fresh");
      },
    });
  return {
    id: "fresh",
    section: "help",
    icon: "turn",
    hotbar: true,
    tone: "primary",
    label: "This place has been updated. Reload for the latest",
    short: "Reload",
    hidden: () => !fresh.stale,
    act: () => fresh.reload(),
  };
}
