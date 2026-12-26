/**
 * BitBrowser as a listener ("speech/1", docs/speech.md in its repository): this page's sound goes to the browser over a
 * message port, and words come back. They are made on the headset. The browser opens no microphone for it.
 *
 * The browser posts the port to the page when it has loaded, and again when the page is given the microphone, if nobody
 * answered. One page has one port, however many keyboards it has, so it is kept here for all of them.
 */
import type { HeardEnd, HeardFailure, HeardWords, Listener } from "./listen.js";

/** Where BitBrowser's own messages come from. No page can have this address, nor send without a source. */
const HEADSET_FROM = "https://menu.bitbrowser.invalid";
const HEADSET_FAILS: readonly HeardFailure[] = ["busy", "lost", "language", "refused", "broken"];
/** Told `busy` before a word: a recording called off a moment ago may still be settling there. Asked again this often. */
const HEADSET_AGAIN = { every: 400, times: 6 } as const;
/** The most a piece may hold, in samples (10 seconds), and the most names sent. */
const HEADSET_MOST = { piece: 160_000, names: 40, name: 40 } as const;

type HeadsetAnswer = { id: number; ready?: unknown; why?: unknown; n?: unknown; text?: unknown; settled?: unknown; upTo?: unknown; end?: unknown };

/** A listener over one port, until it is closed for a newer one. */
export function headsetListener(port: MessagePort): Listener & { close(): void } {
  let ids = 0;
  let shut = false;
  const waiting = new Map<number, (a: HeadsetAnswer | null) => void>();
  const post = (what: Record<string, unknown>) => !shut && port.postMessage(JSON.stringify(what));
  port.onmessage = ({ data }) => {
    if (typeof data !== "string" || data.length > 20_000) return;
    let a: HeadsetAnswer;
    try {
      a = JSON.parse(data) as HeadsetAnswer;
    } catch {
      return;
    }
    if (a && typeof a === "object") waiting.get(a.id)?.(a);
  };
  const ready: Listener["ready"] = (lang) =>
    new Promise((done) => {
      if (shut) return done({ is: "no", why: "" });
      const id = ++ids;
      waiting.set(id, (a) => {
        waiting.delete(id);
        done(a?.ready === "yes" ? { is: "yes" } : { is: "no", why: typeof a?.why === "string" ? a.why.slice(0, 200) : "" });
      });
      post({ id, do: "ready", lang });
    });
  return {
    name: "this headset",
    stays: "here",
    ready,
    start({ lang, names, onWords, onEnd }) {
      let id = 0;
      let over = false;
      let finished = false;
      let tries = 0;
      let timer: ReturnType<typeof setTimeout> | undefined;
      /** What was given before its first answer: given again where that is `busy`. Null once it is at work. */
      let held: Int16Array[] | null = [];
      const end = (e: HeardEnd) => {
        if (over) return;
        over = true;
        clearTimeout(timer);
        waiting.delete(id);
        onEnd(e);
      };
      const send = (sound: Int16Array) => {
        for (let at = 0; at < sound.length; at += HEADSET_MOST.piece) {
          // A buffer of its own that the samples fill: it is handed over, and anything else closes the port.
          const piece = sound.slice(at, at + HEADSET_MOST.piece);
          if (!shut) port.postMessage(piece.buffer, [piece.buffer]);
        }
      };
      const begin = () => {
        id = ++ids;
        waiting.set(id, heard);
        const list = (names ?? []).slice(0, HEADSET_MOST.names).map((x) => x.slice(0, HEADSET_MOST.name));
        post({ id, do: "start", lang, ...(list.length ? { names: list } : {}) });
        for (const piece of held ?? []) send(piece);
        if (finished) post({ id, do: "finish" });
      };
      const heard = (a: HeadsetAnswer | null) => {
        if (over) return;
        if (!a) return end({ is: "failed", why: "lost" });
        if (a.end === "done") return end({ is: "done" });
        if (a.end === "failed") {
          const why = HEADSET_FAILS.find((x) => x === a.why) ?? "broken";
          if (why !== "busy" || !held || tries++ >= HEADSET_AGAIN.times) return end({ is: "failed", why });
          waiting.delete(id);
          id = 0;
          timer = setTimeout(begin, HEADSET_AGAIN.every);
          return;
        }
        if (!Number.isInteger(a.n) || (a.n as number) < 0 || typeof a.text !== "string" || typeof a.upTo !== "number" || !Number.isFinite(a.upTo)) return;
        held = null;
        onWords({ n: a.n as number, text: a.text, settled: a.settled === true, upTo: a.upTo } satisfies HeardWords);
      };
      begin();
      return {
        give(sound) {
          if (over || finished) return;
          held?.push(sound.slice());
          if (id) send(sound);
        },
        finish() {
          if (over || finished) return;
          finished = true;
          if (id) post({ id, do: "finish" });
        },
        cancel() {
          if (over) return;
          over = true;
          clearTimeout(timer);
          waiting.delete(id);
          if (id) post({ id, do: "cancel" });
        },
      };
    },
    close() {
      if (shut) return;
      shut = true;
      port.onmessage = null;
      port.close();
      for (const told of [...waiting.values()]) told(null);
      waiting.clear();
    },
  };
}

let headsetNow: ReturnType<typeof headsetListener> | null = null;
let headsetWatched = false;
const headsetTold = new Set<() => void>();

/**
 * BitBrowser's listener for this page, as it comes and as a newer one takes its place: `fn` is given it, or null while
 * there is none. Only a page at the top of its tab gets one. Returns how to stop being told.
 */
export function onHeadsetListener(fn: (l: Listener | null) => void): () => void {
  if (!headsetWatched && typeof window !== "undefined" && typeof window.addEventListener === "function") {
    headsetWatched = true;
    window.addEventListener("message", (e: MessageEvent) => {
      if (!e.isTrusted || e.source || e.origin !== HEADSET_FROM || e.data !== "speech/1" || !e.ports[0]) return;
      const old = headsetNow;
      headsetNow = headsetListener(e.ports[0]);
      // Said at once, so the browser knows that its port is taken.
      void headsetNow.ready(navigator.language || "en");
      old?.close();
      headsetTold.forEach((tell) => tell());
    });
  }
  const tell = () => fn(headsetNow);
  headsetTold.add(tell);
  if (headsetNow) tell();
  return () => void headsetTold.delete(tell);
}
