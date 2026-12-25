/**
 * The control that tells a visitor the world they are in has been updated,
 * and loads the latest (fresh.ts; protocol/09-what-a-world-owes.md, "Always
 * the latest"). It is in every world's console, and also on the bar when an update is available.
 */
import { runningBuild, reloadAfresh, watchFresh, type Fresh } from "../fresh.js";
import { programsAfterwards, programsRunning } from "../programs-running.js";
import { signingIn } from "../signing-in.js";
import type { Controls, UiAction } from "./model.js";

/** How a menu's page tells whether a headset is showing it, for the question before a refresh: said once by what knows. */
const freshInVr = new WeakMap<object, () => boolean>();
export const sayInVr = (controls: Controls, presenting: () => boolean): void => void freshInVr.set(controls, presenting);

/** Whether they are writing something a reload would lose. */
const writing = (): boolean => {
  let at = typeof document !== "undefined" ? document.activeElement : null;
  while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
  return !!at && (at.tagName === "INPUT" || at.tagName === "TEXTAREA" || (at as HTMLElement).isContentEditable === true);
};

/**
 * Whether a reload now would break what they are doing: in a room with someone else, or with their microphone open;
 * writing; signing in (BitLogin's grant would go to a page that is gone); a program running in a terminal here, which
 * ends with the page or may wait for a yes at the computer; or what `busy` adds (in a headset, say).
 * In a room alone, it is not: everyone joins the open room as they arrive (protocol/06), and a reload puts them back
 * in it, so counting that as busy left every world with rooms never loading a new build by itself.
 */
export function reloadWouldBreak(controls: Pick<Controls, "view">, busy?: () => boolean): boolean {
  return controls.view().chat.company || writing() || signingIn() || programsRunning() || busy?.() === true;
}

/**
 * Automatic updates only on safe returns. Manual updates always require confirmation. A world can refuse either and
 * verify its own checkpoint.
 *
 * `prepare` is asked last, once the site has answered and just before the page is loaded again, and is told whether a
 * person pressed (`manual`) or it happens by itself. True: the page is loaded again. False: it is kept open, and they
 * are told. Words: kept open, and told in those words, or not at all where they are empty (they chose to stay, and know
 * it). It may take as long as it needs, and nothing else reloads meanwhile. So a page whose own client is about to
 * reload the whole tab can leave it unanswered while that goes on: there is then one reload, the client's. It should
 * still answer in the end if the tab stays, or the row says "Checking world…" for good. Not asked where `fresh` is
 * given: then the reload is that watcher's own.
 */
export function freshAction(controls: Controls, opts: {
  busy?: () => boolean;
  prepare?: (how: { manual: boolean }) => Promise<boolean | string>;
  safe?: () => boolean;
  fresh?: Fresh;
} = {}): UiAction {
  let loading = false;
  let confirmUntil = 0;
  const build = runningBuild();
  const busy = () => reloadWouldBreak(controls, opts.busy);
  const refresh = async (manual: boolean) => {
    if (loading) return;
    const ready = () => !document.hidden && !writing() && !signingIn() && (manual || !busy()) && (opts.safe?.() ?? true);
    loading = true;
    try {
      let words = "World kept open. Finish edits and sign-in, check your connection and try again.";
      const prepared = async () => {
        const go = await opts.prepare!({ manual });
        if (typeof go === "string") words = go;
        return go === true;
      };
      if (ready() && await reloadAfresh(ready, opts.prepare && prepared)) return;
      if (words) controls.say(words);
    } finally {
      loading = false;
      controls.add();
    }
  };
  const fresh = opts.fresh ?? watchFresh({
    busy,
    reload: () => { void refresh(false); },
    onStale: () => {
      controls.say("World update available. Choose Refresh World in Help when ready.");
      controls.signal("fresh");
      controls.add();
    },
  });
  const confirming = () => Date.now() < confirmUntil;
  const cancel = () => { confirmUntil = 0; controls.add(); };
  const act = () => {
    if (loading) return;
    if (confirming()) {
      cancel();
      if (opts.fresh) fresh.reload();
      else void refresh(true);
    } else {
      confirmUntil = Date.now() + 20000;
      // Said wherever it was pressed, on the bar too, where Help's "Later" isn't in sight: so it names no button. Doing
      // nothing is staying: the question ends by itself (`confirmUntil`). In a headset it has three rows (said-line.ts),
      // so with a terminal open it says less: cut short, it lost the words on how to stay.
      controls.say(`Refresh now? ${(freshInVr.get(controls)?.() ?? controls.moving() === "headset") ? programsRunning() ? "This leaves VR." : "This leaves VR and loads the world again." : "The world loads again."}${programsRunning() ? ` ${programsAfterwards()}` : ""} Press again to go on, or do nothing to stay.`);
      controls.add();
    }
  };
  controls.add(
    { id: "refresh-world", section: "help", icon: "turn", label: () => loading ? "Checking world…" : confirming() ? "Refresh now" : "Refresh World", act },
    { id: "refresh-later", section: "help", label: "Later", hidden: () => !confirming(), act: cancel },
  );
  if (build) controls.add({ id: "local-build", section: "help", kind: "line", label: "World build · " + build.slice(0, 10), act() {} });
  return {
    id: "fresh", section: "help", icon: "turn", hotbar: true, tone: "primary",
    label: () => confirming() ? "Confirm refresh" : "Update available · Refresh World",
    short: "Refresh", hidden: () => !fresh.stale, act,
  };
}
