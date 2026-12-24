import { cleanSpoken, createVoice, type Voice, type VoiceSource } from "../../../packages/sdk/src/speech.js";
import { windowsShownInVr } from "../../../packages/sdk/src/ui/vr-aside.js";

type Recognizer = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  processLocally?: boolean;
  onresult(e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }): void;
  onerror(e: { error: string }): void;
  onend(): void;
  start(): void;
  stop(): void;
  abort(): void;
};
type Recognition = { new (): Recognizer; available?(o: { langs: string[]; processLocally: boolean }): Promise<string> };

// One utterance. Some browsers leave a continuous session open long after a final
// transcript, or never report "end". Deliver the first final immediately.
async function commentSource(lang: string): Promise<VoiceSource | null> {
  const scope = globalThis as { SpeechRecognition?: Recognition; webkitSpeechRecognition?: Recognition };
  const API = scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
  if (!API) return null;
  let local = false;
  let check: ReturnType<typeof setTimeout> | undefined;
  try {
    const ready = await Promise.race([
      API.available?.({ langs: [lang], processLocally: true }),
      new Promise<null>((resolve) => {
        check = setTimeout(() => resolve(null), 1200);
      }),
    ]);
    local = ready === "available";
  } catch {
    // Unknown capability must follow the browser's remote transcription consent path.
  } finally {
    clearTimeout(check);
  }
  return {
    name: local ? "this device" : "this browser",
    private: local,
    hear({ onText, onEnd }) {
      let mic: Recognizer;
      let finished = false,
        stopping = false;
      let timer: ReturnType<typeof setTimeout>;
      function finish(why: string | null, text = "") {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        try {
          if (why) mic?.abort();
          else if (!stopping) mic?.stop();
        } catch {
          /* already closed */
        }
        if (text) onText(text);
        onEnd(why);
      }
      function stop() {
        if (finished || stopping) return;
        stopping = true;
        clearTimeout(timer);
        timer = setTimeout(() => finish("No transcript. Try the keyboard microphone or type."), 4000);
        try {
          mic.stop();
        } catch {
          finish("Microphone unavailable. Try typing.");
        }
      }
      try {
        mic = new API!();
        mic.lang = lang;
        mic.continuous = false;
        mic.interimResults = false;
        if (local) mic.processLocally = true;
        mic.onresult = ({ results }) => {
          if (finished) return;
          const text = cleanSpoken(
            Array.from(results)
              .filter((r) => r.isFinal)
              .map((r) => r[0]?.transcript)
              .join(" "),
          );
          if (text) finish(null, text);
        };
        mic.onend = () => finish("No speech heard. Try again or type.");
        mic.onerror = ({ error }) =>
          finish(
            error === "not-allowed"
              ? "Microphone blocked. Check browser permissions or type."
              : error === "no-speech"
                ? "No speech heard. Try again."
                : "Dictation unavailable. Try the keyboard microphone or type.",
          );
        timer = setTimeout(stop, 15000);
        mic.start();
      } catch {
        finish("Microphone unavailable. Try typing.");
      }
      return {
        stop,
        cancel() {
          if (finished) return;
          finished = true;
          clearTimeout(timer);
          try {
            mic.abort();
          } catch {
            /* already closed */
          }
          // createVoice.cancel resets the UI. An old onEnd must never stop a new recording.
        },
      };
    },
  };
}

// The kit says so where a browser sends the sound away, and takes a second press as the yes. It is
// asked once and then carries on, in every world alike (the owner, 23 December 2026:
// docs/backlog/forge-delete-comments-keyboard-saves.md, 3). Nothing here saves or sends a draft.
export function commentVoice(session?: () => XRSession | null | undefined): Voice {
  const lang = globalThis.navigator?.language || "en";
  return createVoice({ lang, browser: commentSource(lang), session });
}

export const nativeDictationAvailable = windowsShownInVr;

// Open only on a visitor's press in browsers that show regular windows inside VR.
// No comment, identity, pairing link or other editor state goes in the URL.
export function openNativeDictation(initial: string, done: (text: string | null) => void): (() => void) | null {
  if (!nativeDictationAvailable()) return null;
  const id = crypto.randomUUID();
  let child: Window | null;
  try {
    child = window.open("/dictate.html#" + id, "_blank", "popup,width=560,height=480");
  } catch {
    return null;
  }
  if (!child) return null;
  const panel = child;
  let shown = false,
    closed = false;
  const poll = setInterval(() => {
    if (panel.closed) finish(null);
  }, 400);
  let timeout = setTimeout(() => finish(null), 6000);
  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(timeout);
    clearInterval(poll);
    window.removeEventListener("message", receive);
    window.removeEventListener("pagehide", close);
    try {
      panel.close();
    } catch {
      /* already closed */
    }
  }
  function finish(value: string | null) {
    if (closed) return;
    close();
    done(value);
  }
  function receive(e: MessageEvent) {
    if (e.origin !== location.origin || e.source !== panel || e.data?.id !== id) return;
    if (!shown && e.data.action === "ready") {
      shown = true;
      clearTimeout(timeout);
      timeout = setTimeout(() => finish(null), 180000);
      panel.postMessage({ id, action: "edit", text: initial }, location.origin);
    } else if (shown && e.data.action === "use" && typeof e.data.text === "string" && e.data.text.length <= 500) {
      finish(cleanSpoken(e.data.text) || null);
    } else if (e.data.action === "cancel") finish(null);
  }
  window.addEventListener("message", receive);
  window.addEventListener("pagehide", close);
  return close;
}
