/**
 * The words of a comment, spoken or typed (comment-tool.ts), with what the kit has for both: speech.ts, which tells
 * the visitor first where their voice may go, and in a headset the keyboard (keyboard.ts), with its own Speak key.
 * The tool asks for words here and nowhere else, so whatever comes to stand behind these calls is changed here alone.
 */
import type * as THREE from "three";
import type { Keyboard } from "./keyboard.js";
import { createKeyboard } from "./keyboard-late.js";
import { createVoice, type Voice } from "./speech.js";

export interface CommentWords {
  /** Whether something here can turn speech into words, and what it is doing now. */
  readonly canSpeak: boolean;
  readonly speaking: Voice["state"];
  /** The one Speak press: start listening, or finish. `say` gets a line to show, "" for none. */
  speak(onText: (text: string) => void, say: (line: string) => void): void;
  /** In a headset: the keyboard, until they are done. Null if they gave up. */
  type(o: { title: string; value: string; maxLength: number }): Promise<string | null>;
  /** That keyboard while it is up, to be pointed at; null else. */
  readonly keys: Keyboard | null;
  /** Stop listening, and put the keyboard away. */
  stop(): void;
  onChange(fn: () => void): void;
  dispose(): void;
}

export function createCommentWords(o: { scene: THREE.Scene; camera: THREE.Camera; accent: () => string; session: () => XRSession | null; voice?: Voice }): CommentWords {
  const voice = o.voice ?? createVoice({ session: o.session });
  // Made at the first press that needs one: most comments, and most visits, never do.
  let keyboard: Keyboard | null = null;
  return {
    get canSpeak() {
      return !!voice.source;
    },
    get speaking() {
      return voice.state;
    },
    speak: (onText, say) => voice.toggle({ onText, say }),
    type(ask) {
      voice.cancel();
      keyboard ??= createKeyboard({ scene: o.scene, camera: o.camera, accent: o.accent(), session: o.session, voice });
      return keyboard.ask(ask).finally(() => voice.cancel());
    },
    get keys() {
      return keyboard?.open ? keyboard : null;
    },
    stop() {
      voice.cancel();
      keyboard?.cancel();
    },
    onChange: (fn) => void voice.subscribe(fn),
    dispose() {
      voice.cancel();
      keyboard?.dispose();
      keyboard = null;
    },
  };
}
