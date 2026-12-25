import { browserVoice, type VoiceSource, type Hearing } from "nswp-sdk/three";
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { readRanger } from "./ranger.js";
import type { Studio } from "./voxel/studio.js";
import type { radioFor } from "./ranger-radio.js";

// A draft is private inspector state. Recognition never calls an editor command.
export type DraftTarget = {
  title: string;
  read: (s: Studio) => string | undefined;
  write: (s: Studio, text: string) => void;
};
export function greetingDraft(
  kit: WorldKit,
  f: Forge,
  radio: ReturnType<typeof radioFor>,
  show: () => boolean,
  add: (row: UiAction) => void,
  change: (fn: (s: Studio) => void) => Promise<void>,
) {
  const c = kit.controls;
  let target: DraftTarget | undefined;
  let session = -1,
    serial = 0,
    hearing: Hearing | undefined,
    source: VoiceSource | null = null;
  let draft = "",
    status = "",
    timer: ReturnType<typeof setTimeout> | undefined;
  const open = () => session !== -1;
  const valid = () =>
    open() &&
    session === f.gameSession &&
    show() &&
    f.panel === "hud" &&
    !f.playing &&
    !f.transitioning &&
    !document.hidden &&
    (f.inXR ? c.menuOf === "world" : f.hudInspect);
  function cancel() {
    if (!open()) return;
    serial++;
    clearTimeout(timer);
    session = -1;
    target = undefined;
    draft = status = "";
    source = null;
    const old = hearing;
    hearing = undefined;
    try {
      old?.cancel();
    } catch {
      /* Recognition may already have ended. */
    }
    radio.stop();
    c.add();
  }
  function update() {
    if (open() && !valid()) cancel();
  }
  window.addEventListener("pagehide", cancel);
  document.addEventListener("visibilitychange", update);
  c.onSignal((name) => {
    if (name === "menuClose") cancel();
  });
  function row(
    id: string,
    label: UiAction["label"],
    act: UiAction["act"],
    visible = () => true,
    kind?: UiAction["kind"],
    holds?: () => string,
  ) {
    add({
      id: "fg-hud-radio-" + id,
      label,
      act,
      hidden: () => !show() || !open() || !visible(),
      ...(kind ? { kind } : {}),
      ...(holds ? { holds } : {}),
    });
  }
  async function begin(to?: DraftTarget) {
    if (open()) return;
    target = to;
    session = f.gameSession;
    const id = ++serial;
    radio.stop();
    status = "Checking speech input…";
    c.add();
    const found = await browserVoice("en-US").catch(() => null);
    if (id !== serial || !valid()) return;
    source = found;
    status = !found
      ? "Speech input unavailable. Type a line instead."
      : found.private
        ? "English dictation stays on this device."
        : "Your browser may send microphone audio to its provider for transcription.";
    c.add();
  }
  function stop() {
    if (!hearing) return;
    status = "Waiting for the transcript…";
    clearTimeout(timer);
    timer = setTimeout(cancel, 5000);
    try {
      hearing.stop();
    } catch {
      cancel();
    }
    c.add();
  }
  function listen() {
    if (!source || !valid() || hearing) return;
    const id = ++serial;
    status = "Listening · up to 15 seconds";
    let text = "";
    const finish = (why: string | null) => {
      if (id !== serial) return;
      serial++;
      clearTimeout(timer);
      hearing = undefined;
      if (!valid()) return cancel();
      if (!why && text) {
        draft = text;
        status = "Review your draft before saving.";
        source = null;
      } else
        status =
          (why ?? "No words heard.") +
          (source?.private ? " Try again or type instead." : " Your browser may send audio to its provider.");
      c.add();
    };
    try {
      const recording = source.hear({
        lang: "en-US",
        onText: (words) => {
          text = words;
        },
        onEnd: finish,
      });
      if (serial === id) {
        hearing = recording;
        timer = setTimeout(stop, 15000);
      }
    } catch {
      finish("Microphone unavailable.");
    }
    c.add();
  }
  const review = () => !!draft;
  function checked() {
    if (!valid()) return;
    try {
      return readRanger({ ...f.blockout.state.ranger!, greeting: draft }).greeting;
    } catch {
      c.say("Use a short English line up to 120 characters.");
      return;
    }
  }
  row("discard", "‹ Discard draft", cancel);
  row(
    "status",
    () => status,
    () => {},
    () => true,
    "line",
  );
  row(
    "record",
    () => (source?.private ? "Start local dictation" : "Allow browser transcription and start"),
    listen,
    () => !!source && !hearing,
  );
  row("stop", "Stop and review", stop, () => !!hearing);
  row(
    "draft",
    () => draft,
    () => {},
    review,
    "line",
  );
  row(
    "correct",
    "Replace draft",
    (text) => {
      if (text?.trim()) draft = text.trim();
    },
    review,
    "field",
    () => draft,
  );
  row(
    "audition",
    "Listen to draft",
    () => {
      const text = checked();
      if (text) radio.say(f.blockout.state.ranger!, text, "preview");
    },
    review,
  );
  row(
    "accept",
    () => (target ? "Use as " + target.title : "Use as greeting"),
    async () => {
      const text = checked();
      if (!text) return;
      const to = target;
      await change((s) => {
        if (to) to.write(s, text);
        else s.ranger!.greeting = text;
      });
      if ((to ? to.read(f.blockout.state) : f.blockout.state.ranger?.greeting) === text) cancel();
    },
    review,
  );
  return { open, begin, update, cancel };
}
