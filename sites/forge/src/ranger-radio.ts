import { createChimera, type SpeechLine } from "nswp-sdk/three";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { stationLines, type Ranger } from "./ranger.js";
const radios = new WeakMap<Forge, ReturnType<typeof createRadio>>();
export function radioFor(kit: WorldKit, f: Forge) {
  let radio = radios.get(f);
  if (!radio) radios.set(f, (radio = createRadio(kit, f)));
  return radio;
}
function createRadio(kit: WorldKit, f: Forge) {
  const audio = kit.audio;
  const player = createChimera({
    context: audio.context,
    get voices() {
      return audio.voices;
    },
    audible: () => !document.hidden && audio.canSpeak() && (preview || lent.trying || f.blockout.wind.interacted),
    holdMusicBack: (reason) => kit.holdMusicBack(reason),
  });
  let active = false,
    positional = false,
    preview = false,
    serial = 0,
    session = -1;
  const lent = {
    /** The maker hears it while building, at a press of theirs. */
    trying: false,
    speak(...line: Parameters<typeof player.speak>) {
      serial++;
      active = positional = preview = false;
      return player.speak(...line);
    },
    stop: () => player.stop(),
    get speaking() { return player.speaking; },
  };
  function stop() {
    serial++;
    positional = false;
    active = false;
    player.stop();
  }
  function reset() {
    serial++;
    positional = false;
    active = false;
    player.dispose();
  }
  window.addEventListener("pagehide", reset);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) reset();
  });
  function say(
    r: Ranger,
    text: string,
    mode: "preview" | "preview-warning" | "radio" | "warning" | "actor" = "radio",
    speaker?: Parameters<typeof player.speak>[2],
    caption = true,
  ) {
    positional = mode === "actor";
    if (caption) kit.controls.say((r.actor?.name ?? "Ranger") + " · " + text);
    const id = ++serial,
      start = performance.now();
    active = true;
    session = f.gameSession;
    preview = mode === "preview" || mode === "preview-warning";
    // Explicit press for the first transmission, including in immersive sessions.
    const line: SpeechLine = { text, voice: r.voice, mood: mode.endsWith("warning") ? "urgent" : "neutral" };
    const next: SpeechLine | undefined =
      (mode === "radio" || positional) && text === r.greeting
        ? { ...line, text: r.responses?.low ?? stationLines.low, mood: "urgent" }
        : undefined;
    void player.speak(line, next, speaker).then((status) => {
      if (id !== serial) return;
      kit.note("forge-speech", {
        mode,
        status,
        ms: Math.round(performance.now() - start),
        cachedBytes: player.cachedBytes,
      });
      if (preview && status !== "played")
        kit.controls.say(
          status === "silent"
            ? "Check All sound and Voices to hear the preview."
            : "Voice unavailable. Captions still work.",
        );
    });
  }
  return {
    say,
    /** For whoever else speaks here (story-show.ts): one voice at a time, whoever it is. */
    lent,
    stopActor() {
      if (positional) stop();
    },
    reset,
    stop,
    update() {
      if (
        active &&
        (session !== f.gameSession ||
          f.transitioning ||
          (preview ? f.playing || f.panel !== "hud" || (!f.inXR && !f.hudInspect) : !f.playing) ||
          !f.blockout.state.ranger ||
          !f.blockout.state.dive ||
          !audio.canSpeak() ||
          audio.context.state !== "running")
      )
        reset();
    },
  };
}
