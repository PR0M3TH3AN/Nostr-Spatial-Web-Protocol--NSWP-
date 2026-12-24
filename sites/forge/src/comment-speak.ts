// Hold, speak, let go. The one place the comment tool listens for a held button. Today it is built on the browser's own speech
// recognition; the kit's Speak key replaces what is inside `holdToSpeak`, and nothing around it.
import type { Voice } from "nswp-sdk/three";

export interface Speaking {
  /** The button was let go: the words follow in `done`. */
  letGo(): void;
  /** Never mind. `done` isn't called. */
  cancel(): void;
}

/**
 * Listens until let go. A browser ends by itself after each sentence, so while the button is held it listens on.
 * `done` comes once: the words, which may be "", and why there are none, or a question the browser needs answered first.
 */
export function holdToSpeak(voice: Voice, o: { say(line: string): void; done(words: string, why: string): void }): Speaking {
  let words = "", held = true, over = false, heard = false;
  function finish(why: string) {
    if (over) return;
    over = true;
    o.done(words, words ? "" : why);
  }
  function listen() {
    heard = false;
    voice.toggle({
      onText(text) {
        if (over) return;
        heard = true;
        words = (words + " " + text).trim();
      },
      say(line) {
        if (over) return;
        // First use where the browser sends sound away: it says so, and the next hold is the yes.
        if (voice.state === "asking") return words ? finish("") : finish(line);
        // Its words didn't come. A hold has no second press to try the same sound again with: it is let go of, and they say it again.
        if (voice.state === "kept") return voice.cancel(), finish("The words didn't come. Hold and say it again.");
        if (voice.state !== "idle") return held ? o.say("Listening. Let go when you have finished.") : o.say("Working out what you said…");
        // Ended. Still held after some words: there may be more to say.
        if (held && heard) return listen();
        if (!held || !words) finish(line || "Nothing was heard.");
      },
    });
  }
  listen();
  return {
    letGo() {
      if (!held) return;
      held = false;
      if (over) return;
      if (voice.state === "listening") voice.toggle({ onText() {}, say: o.say });
      // Between two sentences, or after the last one.
      else if (voice.state !== "working") finish("Nothing was heard.");
    },
    cancel() {
      if (over) return;
      over = true;
      voice.cancel();
    },
  };
}
