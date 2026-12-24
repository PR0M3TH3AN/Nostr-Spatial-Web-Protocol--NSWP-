import type { WorldKit } from "../../shared/world.js";
import { onHeadsetListener } from "../../../packages/sdk/src/listen-headset.js";
import type { Listener } from "../../../packages/sdk/src/listen.js";
import { watchAway } from "../../../packages/sdk/src/speak-room.js";
import type { SpeakTrial } from "../../shared/speak-trial.js";

/**
 * For a while only: one row in View that opens the speech trial (sites/shared/speak-trial.ts), where something on this
 * headset can listen. Its code is fetched by the press. To take it out: this file, its test, and its two lines in main.ts.
 */
export function offerSpeechTrial(kit: WorldKit, load: () => Promise<Pick<typeof import("../../shared/speak-trial.js"), "createSpeakTrial">> = () => import("../../shared/speak-trial.js")): void {
  const c = kit.controls, xr = kit.editorXR?.();
  let headset: Listener | null = null, trial: SpeakTrial | undefined, rows: string[] = [], open = false, loading = false, turn = 0;
  const micOn = () => trial?.state === "opening" || trial?.state === "reading";

  // The headset taken off, or the page put away: no frames come then, so this isn't left to them. Not while the browser is
  // still asking for the microphone, as its question may cover the page: looked at again once the reading begins.
  let worn: ReturnType<typeof watchAway> | undefined;
  const watch = () => {
    worn?.stop();
    worn = open ? watchAway(xr?.getSession(), () => { if (trial?.state === "reading") trial.away(); }) : undefined;
  };

  // One frame of the world at a time, and only while the trial is open: a headset's own frames while in VR, the page's outside.
  const follow = () => {
    const mine = ++turn;
    let last = 0;
    const beat = (now: number) => {
      if (!open || mine !== turn) return;
      if (last) trial?.frame((now - last) / 1000);
      last = now;
      // Another part of the menu, or none: they aren't reading from it any more.
      if (micOn() && xr?.isPresenting && kit.headsetSection?.() !== "view") trial!.away();
      next();
    };
    const next = () => void ((xr?.isPresenting && xr.getSession()) || window).requestAnimationFrame(beat);
    next();
  };
  const close = () => {
    open = false;
    watch();
    turn++;
    trial?.forget();
    trial = undefined;
    for (const id of rows) c.remove(id);
    rows = [];
    c.add();
  };
  const start = async () => {
    if (loading) return;
    loading = true;
    c.add();
    try {
      const { createSpeakTrial } = await load();
      trial = createSpeakTrial({ listeners: () => (headset ? [headset] : []), canSave: () => !xr?.isPresenting, onChange: () => { c.add(); worn?.look(); } });
      const mine = trial.rows("view");
      rows = mine.map((r) => r.id);
      open = true;
      c.add(...mine);
      watch();
      follow();
    } catch {
      c.say("The speech trial couldn't be opened. Try again.");
    }
    loading = false;
    c.add();
  };

  c.onSignal?.((name) => {
    if (name === "menuClose" || name === "menuTab") trial?.away();
  });
  xr?.addEventListener("sessionstart", () => {
    if (!open) return;
    watch();
    follow();
  });
  xr?.addEventListener("sessionend", () => {
    if (!open) return;
    // The frames it was measured against were the headset's.
    trial?.away();
    trial?.stop();
    watch();
    follow();
  });
  c.add({
    id: "forge-speech-trial",
    section: "view",
    label: () => (loading ? "Opening the speech trial…" : !open ? "Speech trial · about 2 minutes" : micOn() ? "The microphone is on · close the speech trial" : "Close the speech trial"),
    on: () => open,
    hidden: () => !headset && !open,
    act: () => (open ? close() : void start()),
  }, {
    id: "forge-speech-trial-where",
    section: "view",
    kind: "line",
    label: "Nothing leaves the headset without a press.",
    hidden: () => !headset || open,
    act() {},
  });
  onHeadsetListener((l) => {
    headset = l;
    c.add();
  });
}
