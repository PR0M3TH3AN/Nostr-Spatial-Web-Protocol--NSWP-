import { createChimera, type SpeechLine } from "nswp-sdk/three";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import type { Ranger } from "./ranger.js";
export const warning = "Low air. Surface now!";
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
    audible: () => !document.hidden && audio.canSpeak() && (preview || f.blockout.wind.interacted),
    holdMusicBack: (reason) => kit.holdMusicBack(reason),
  });
  let active = false,
    preview = false,
    serial = 0,
    session = -1;
  function stop() {
    serial++;
    active = false;
    player.stop();
  }
  function reset() {
    serial++;
    active = false;
    player.dispose();
  }
  window.addEventListener("pagehide", reset);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) reset();
  });
  function say(r: Ranger, text: string, mode: "preview" | "radio" | "warning" = "radio") {
    kit.controls.say("Ranger · " + text);
    const id = ++serial,
      start = performance.now();
    active = true;
    session = f.gameSession;
    preview = mode === "preview";
    // Explicit press for the first transmission, including in immersive sessions.
    const line: SpeechLine = { text, voice: r.voice, mood: mode === "warning" ? "urgent" : "neutral" };
    const next: SpeechLine | undefined =
      mode === "radio" && text === r.greeting ? { ...line, text: warning, mood: "urgent" } : undefined;
    void player.speak(line, next).then((status) => {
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
