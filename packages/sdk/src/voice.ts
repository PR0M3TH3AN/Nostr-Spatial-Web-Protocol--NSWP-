/**
 * `nswp-sdk/voice`: a character's lines heard, in a voice made in the page (docs/controls-kit.md, "A character's
 * voice"; docs/backlog/dialogue-into-the-kit.md, PR 4). CHIMERA, a model of a body speaking, makes each line from its
 * words: nothing is recorded, nothing is sent anywhere, and it costs nothing.
 *
 *   import { createVoice } from "nswp-sdk/voice";
 *   const voice = createVoice({ out: { context: sounds.context, destination: sounds.input("effects") } });
 *   addTalk(controls, { ..., voice });
 *
 * A world switches it on: its files are served by the world (`voice/kit/`, copied from packages/sdk/assets/voice/
 * with their licences), and it runs WebAssembly, so the world's content rules allow `'wasm-unsafe-eval'` (in our
 * worlds `"webassembly": true` and `"voice": true` in sites/sites.json). Where either is missing, or the browser has
 * no AudioWorklet, nothing is heard and every line is shown as ever.
 */
import { agentVoice, type AgentVoice, type VoiceSpec } from "./voice/agent-voice.js";
import { chimeraSpeaker, linesInBrowser, type LineStore, type MadeStatus } from "./voice/speaker.js";

export * from "./voice/agent-voice.js";
export * from "./voice/mood.js";
export * from "./voice/speaker.js";
export { instantiateChimera, loadChimera, type ChimeraPlanner, type SpeechPlan } from "./voice/chimera-engine.js";

/** Where a world keeps made lines between visits, in the visitor's browser: nothing leaves the machine. */
export const VOICE_LINES_STORE = "nswp-voice-lines";

export interface VoiceOptions {
  /**
   * Where it is heard: the world's sound context and the node its lines go into. In a kit world, its sounds'
   * (`sounds.context`, `sounds.input("effects")`): at the visitor's own volume, in the room's echo, and let out by the
   * press that lets the world's sound out. Left out, a context of its own.
   */
  out?: { context: AudioContext; destination: AudioNode };
  /** Where its files are served: `/voice/kit/` unless said. */
  base?: string;
  /** Where made lines are kept between visits: the browser's own store unless said; false keeps none. */
  keep?: LineStore | false;
  /** Voices given by name; any other character has the one its name draws, the same every time. */
  voices?: Readonly<Record<string, VoiceSpec>>;
  /** Told each line that could not be heard (no engine here, no sound let out): it is still shown. */
  fallback?: (who: string, text: string) => void;
}

export interface Voice extends AgentVoice {
  /** How its making stands: lines made, played, and how loud the last one was where it left. For a trial. */
  status(): MadeStatus;
  dispose(): Promise<void>;
}

/** A world's voice for its characters: one for the whole world, each character in its own voice by name. */
export function createVoice(o: VoiceOptions = {}): Voice {
  const speaker = chimeraSpeaker([], {
    ...(o.base ? { base: o.base } : {}),
    ...(o.out ? { out: o.out } : {}),
    ...(o.keep === false ? {} : { keep: o.keep ?? linesInBrowser(VOICE_LINES_STORE) }),
  });
  const voice = agentVoice(speaker, { ...(o.voices ? { voices: o.voices } : {}), ...(o.fallback ? { fallback: o.fallback } : {}) });
  return { ...voice, status: () => speaker.status(), dispose: async () => void (await speaker.dispose()) };
}
