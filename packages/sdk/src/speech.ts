/**
 * Speaking instead of typing.
 *
 * Something has to turn the sound into words, and who does that is the whole
 * question. There are two that this kit will use:
 *
 * - **The visitor's own computer**, where a terminal is connected to a Bridge
 *   that listens (browser/bridge.md). The sound goes to their computer over
 *   the connection the terminal already has, and nowhere else.
 * - **The browser itself**, where it has speech recognition. Some browsers do
 *   this on the device. Others send the sound to their maker's service, so
 *   the visitor is told, once, before the first word is heard.
 *
 * Their own computer is preferred whenever it is there. Whatever was said
 * comes back as plain words on one line: speaking types, and never presses
 * Enter.
 *
 * What can be handed a recording is a listener (listen.ts): BitBrowser on the
 * headset, a Bridge. There the kit records, keeps it until the words are there,
 * and hands it to the next where one fails. A browser's own recognition opens
 * the microphone itself, so it is used only where no listener is.
 */
import { speakRoomOfPage, watchAway } from "./speak-room.js";
import { cleanSpoken, hearWith, LISTEN_MOST_S, LISTEN_ORDER, soundTo16k, type Hearsay, type Listener } from "./listen.js";
import { onHeadsetListener } from "./listen-headset.js";
export { cleanSpoken } from "./listen.js";

/** Samples as a microphone gives them, turned into 16-bit at the rate a recogniser wants. Each new sample is the average of the old ones it covers. */
export function toPcm16(samples: Float32Array, fromRate: number, toRate = 16000): Int16Array {
  if (!(fromRate > 0) || !(toRate > 0)) return new Int16Array(0);
  const step = fromRate / toRate;
  const out = new Int16Array(step <= 1 ? samples.length : Math.floor(samples.length / step));
  for (let i = 0; i < out.length; i++) {
    let sum = 0;
    let n = 0;
    const from = step <= 1 ? i : Math.floor(i * step);
    const to = step <= 1 ? i + 1 : Math.min(samples.length, Math.floor((i + 1) * step));
    for (let j = from; j < to; j++) {
      sum += samples[j]!;
      n++;
    }
    const v = Math.max(-1, Math.min(1, n ? sum / n : 0));
    out[i] = Math.round(v * 32767);
  }
  return out;
}

export interface Hearing {
  /** They have finished: work out the words. */
  stop(): void;
  /** Never mind. Nothing is typed. */
  cancel(): void;
}

export interface VoiceSource {
  /** Who turns the speech into words, as the visitor is told it. */
  name: string;
  /** Whether what is said stays on the visitor's own devices. */
  private: boolean;
  hear(o: { lang: string; onText(text: string): void; onEnd(why: string | null): void }): Hearing;
}

const MIC_REFUSED = "The microphone isn't allowed here.";

/** Record from the microphone until told to stop. What comes back is ready for a recogniser. */
export async function recordVoice(maxSeconds = 90): Promise<{ stop(): Promise<Int16Array>; cancel(): void }> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
  const ctx = new AudioContext();
  const source = ctx.createMediaStreamSource(stream);
  // The old way to read samples. It needs no file of its own, which a page's security rules would have to allow.
  const reader = ctx.createScriptProcessor(4096, 1, 1);
  const quiet = ctx.createGain();
  quiet.gain.value = 0;
  const chunks: Float32Array[] = [];
  let length = 0;
  const most = maxSeconds * ctx.sampleRate;
  reader.onaudioprocess = (e) => {
    if (length >= most) return;
    const data = new Float32Array(e.inputBuffer.getChannelData(0));
    chunks.push(data);
    length += data.length;
  };
  source.connect(reader);
  reader.connect(quiet);
  quiet.connect(ctx.destination);
  const end = () => {
    reader.onaudioprocess = null;
    source.disconnect();
    reader.disconnect();
    for (const track of stream.getTracks()) track.stop();
    void ctx.close();
  };
  return {
    async stop() {
      const rate = ctx.sampleRate;
      end();
      const all = new Float32Array(length);
      let at = 0;
      for (const c of chunks) {
        all.set(c.subarray(0, Math.min(c.length, length - at)), at);
        at += c.length;
      }
      return toPcm16(all, rate);
    },
    cancel: end,
  };
}

/** What the browser does to the sound before a page gets it. Not there where it doesn't say. Never which microphone it is. */
export interface SpeakMicSettings { echoCancellation?: boolean; noiseSuppression?: boolean; autoGainControl?: boolean }
function speakMicSettings(track: MediaStreamTrack | undefined): SpeakMicSettings {
  const said = track?.getSettings?.() ?? {};
  const out: SpeakMicSettings = {};
  // "all" and "remote-only" are newer words for an echo that is taken out.
  for (const k of ["echoCancellation", "noiseSuppression", "autoGainControl"] as const) if (said[k] !== undefined) out[k] = said[k] !== false;
  return out;
}

/**
 * The microphone, open: 16,000 samples a second as they come. `track` is one that is open already (a room's), and is
 * copied, so that the room's can be hushed without silencing this. `lost` is told where the microphone goes away.
 */
export async function openSpeakMic(o: { track: MediaStreamTrack | null; onSound(sound: Int16Array): void; lost(): void }): Promise<{ close(): void; settings?: SpeakMicSettings }> {
  const stream = o.track ? new MediaStream([o.track.clone()]) : await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const end = () => stream.getTracks().forEach((t) => t.stop());
  try {
    // A copy keeps whether its first was hushed: this one is heard.
    for (const t of stream.getTracks()) t.enabled = true;
    const ctx = new AudioContext();
    const source = ctx.createMediaStreamSource(stream);
    // As in `recordVoice`: the old way to read samples, which needs no file of its own.
    const reader = ctx.createScriptProcessor(4096, 1, 1);
    const quiet = ctx.createGain();
    quiet.gain.value = 0;
    const to16k = soundTo16k(ctx.sampleRate);
    let closed = false;
    reader.onaudioprocess = (e) => !closed && o.onSound(to16k(e.inputBuffer.getChannelData(0)));
    stream.getTracks()[0]?.addEventListener("ended", () => !closed && o.lost());
    source.connect(reader);
    reader.connect(quiet);
    quiet.connect(ctx.destination);
    void ctx.resume?.();
    return {
      settings: speakMicSettings(stream.getTracks()[0]),
      close() {
        if (closed) return;
        closed = true;
        reader.onaudioprocess = null;
        source.disconnect();
        reader.disconnect();
        end();
        void ctx.close();
      },
    };
  } catch (e) {
    end();
    throw e;
  }
}

/** The visitor's own computer, through a connection that will turn sound into words. */
export function computerVoice(name: string, transcribe: (pcm: Int16Array, lang: string) => Promise<string>): VoiceSource {
  return {
    name,
    private: true,
    hear(o) {
      let recording: Awaited<ReturnType<typeof recordVoice>> | null = null;
      let over = false;
      const started = recordVoice().then(
        (r) => {
          if (over) r.cancel();
          else recording = r;
        },
        () => {
          over = true;
          o.onEnd(MIC_REFUSED);
        },
      );
      return {
        stop() {
          if (over) return;
          over = true;
          void started.then(async () => {
            if (!recording) return;
            try {
              const text = cleanSpoken(await transcribe(await recording.stop(), o.lang));
              if (text) o.onText(text);
              o.onEnd(text ? null : "Nothing was heard.");
            } catch (e) {
              o.onEnd(e instanceof Error && e.message ? e.message : "Your computer couldn't make that out.");
            }
          });
        },
        cancel() {
          if (over) return;
          over = true;
          void started.then(() => recording?.cancel());
          o.onEnd(null);
        },
      };
    },
  };
}

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  processLocally?: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};
type RecognitionClass = { new (): Recognition; available?: (o: { langs: string[]; processLocally: boolean }) => Promise<string> };

const SORRY: Record<string, string> = {
  "not-allowed": MIC_REFUSED,
  "service-not-allowed": "This browser won't turn speech into text here.",
  network: "This browser couldn't reach the service it uses to turn speech into text.",
  "no-speech": "Nothing was heard.",
  "audio-capture": "No microphone was found.",
  "language-not-supported": "This browser can't turn that language into text.",
};

/**
 * The browser's own speech recognition, or null where it has none. It is
 * `private` only where the browser says it can do the work on the device, and
 * is then told it must.
 */
export async function browserVoice(lang: string, scope: unknown = globalThis): Promise<VoiceSource | null> {
  const w = scope as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass };
  const Recognition = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Recognition) return null;
  let local = false;
  try {
    local = (await Recognition.available?.({ langs: [lang], processLocally: true })) === "available";
  } catch {
    /* a browser that can't say is one that sends it away */
  }
  return {
    name: local ? "this browser, on this device" : "this browser",
    private: local,
    hear(o) {
      const rec = new Recognition();
      rec.lang = o.lang;
      rec.continuous = true;
      rec.interimResults = false;
      if (local) rec.processLocally = true;
      let text = "";
      let why: string | null = null;
      let dropped = false;
      rec.onresult = (e) => {
        for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i]!.isFinal) text += `${e.results[i]![0]!.transcript} `;
      };
      rec.onerror = (e) => {
        if (e.error !== "aborted") why = SORRY[e.error] ?? "This browser couldn't turn that into text.";
      };
      rec.onend = () => {
        const said = dropped ? "" : cleanSpoken(text);
        if (said) o.onText(said);
        o.onEnd(dropped ? null : (why ?? (said ? null : "Nothing was heard.")));
      };
      try {
        rec.start();
      } catch {
        o.onEnd("This browser couldn't start listening.");
      }
      return {
        stop: () => rec.stop(),
        cancel() {
          dropped = true;
          rec.abort();
        },
      };
    },
  };
}

/** "kept": nothing could make words of it, and the recording waits for another try. */
export type VoiceState = "idle" | "asking" | "listening" | "working" | "kept";

/** The room a visitor is in, as Speak needs it: they are not heard there while they speak to the keyboard. */
export interface SpeakRoom {
  /** The microphone the room hears them through now, or null where it is off. */
  track(): MediaStreamTrack | null;
  /** True while they speak to the keyboard. False puts it back as it was. */
  hush(on: boolean): void;
}

export interface Voice {
  /** Offer another way to turn speech into words. Returns how to take it back. */
  add(source: VoiceSource | Listener): () => void;
  /** The one that would be used now: the visitor's own devices first. Null when there is none. */
  readonly source: { readonly name: string; readonly private: boolean } | null;
  readonly state: VoiceState;
  /** The room they are in, to be hushed while they speak here, and its microphone used: the page's own unless another is said. */
  room: SpeakRoom | null;
  /** The world's own few names ("Bellwater"), for listeners that can be told what to expect. */
  names: readonly string[];
  /**
   * The one button: start listening, or finish. `onText` gets the words, a
   * stretch at a time as each is settled; `onWords` the ones that may still
   * change. `say` gets a line to show the visitor about what is happening. The
   * first time a source that sends sound away would be used, it asks, and a
   * second press goes ahead.
   */
  toggle(o: { onText(text: string): void; onWords?(text: string): void; say(message: string): void }): void;
  cancel(): void;
  /** The keyboard has opened: whoever has to get ready to listen can begin to. Nothing is recorded or asked. */
  warm?(): void;
  /** Be told when the state or the sources change. Returns how to stop being told. */
  subscribe(fn: () => void): () => void;
}

const AGREED = "nswp:speech-may-leave";
const isListener = (s: VoiceSource | Listener): s is Listener => "start" in s;
const HUSHED = " The room can't hear you now.";
/** Said last, so that a word's end isn't cut off: one more piece from the microphone, or this long. */
const SPEAK_TAIL_MS = 200;

export function createVoice(
  o: { lang?: string; storage?: Pick<Storage, "getItem" | "setItem"> | null; browser?: Promise<VoiceSource | null>; /** For tests: how the microphone is opened. */ mic?: typeof openSpeakMic; /** False: BitBrowser isn't asked. */ headset?: boolean;
    /** The headset's session, where there is one: taken off while they speak, it is as if they had pressed again. At a desk they may look at another page meanwhile. */
    session?: (() => XRSession | null | undefined) | undefined } = {},
): Voice {
  const lang = o.lang ?? (typeof navigator === "undefined" ? "en" : navigator.language || "en");
  const sources: VoiceSource[] = [];
  const listeners: Listener[] = [];
  const heard = new Set<() => void>();
  let state: VoiceState = "idle";
  let hearing: Hearing | null = null;
  let hearsay: Hearsay | null = null;
  /** Ends the recording: the room hears them again, at once. Nothing where none is going on. */
  let endRecording: (now?: boolean) => void = () => {};
  /** Pressed again for a recording that was kept: its words go to where they are now. */
  let takeUp: (to: Parameters<Voice["toggle"]>[0]) => void = () => {};
  let askedAt = 0;
  let storage: Pick<Storage, "getItem" | "setItem"> | null = null;
  try {
    storage = o.storage === undefined ? localStorage : o.storage;
  } catch {
    /* asked every time, then */
  }
  const tell = () => heard.forEach((fn) => fn());
  const set = (next: VoiceState) => {
    state = next;
    tell();
  };
  const agreed = () => {
    try {
      return storage?.getItem(AGREED) === "yes";
    } catch {
      return false;
    }
  };
  /** The listeners that may be used unasked. One that sends sound away is asked about first, as a source is. */
  const mayHear = () => listeners.filter((l) => l.stays !== "away" || agreed());
  const pick = () => sources.find((s) => s.private) ?? sources[0] ?? null;
  const add = (source: VoiceSource | Listener) => {
    const list: (VoiceSource | Listener)[] = isListener(source) ? listeners : sources;
    list.push(source);
    tell();
    return () => {
      const at = list.indexOf(source);
      if (at >= 0) list.splice(at, 1);
      tell();
    };
  };
  void (o.browser ?? browserVoice(lang)).then((b) => b && add(b));
  if (o.headset !== false) {
    let gone: (() => void) | null = null;
    onHeadsetListener((l) => {
      gone?.();
      gone = l && add(l);
    });
  }

  const theirRoom = (): SpeakRoom | null => voice.room ?? speakRoomOfPage();
  /** The room doesn't hear them from now on, until the returned function is called; calling it again does nothing. */
  const hushRoom = (): { line: string; hear(): void } => {
    const room = theirRoom();
    if (!room) return { line: "", hear() {} };
    const line = room.track() ? HUSHED : "";
    room.hush(true);
    let done = false;
    return {
      line,
      hear() {
        if (done) return;
        done = true;
        room.hush(false);
      },
    };
  };

  const watchWorn = (away: () => void) => {
    const session = o.session?.();
    return session ? watchAway(session, away) : null;
  };

  /** The browser's own recognition, which opens the microphone itself and can't be given a recording. */
  const hearLive = ({ onText, say }: Parameters<Voice["toggle"]>[0]) => {
    const source = pick();
    if (!source) {
      set("idle");
      return say("Nothing here can turn speech into text.");
    }
    if (!source.private && !agreed()) {
      // Said once, before a word is heard. A second press within a little while is the yes.
      if (!(state === "asking" && Date.now() - askedAt < 20_000)) {
        askedAt = Date.now();
        set("asking");
        return say("Your browser turns speech into text itself, and may send your voice to its maker to do it. Press again to go ahead.");
      }
      try {
        storage?.setItem(AGREED, "yes");
      } catch {
        /* asked again next time */
      }
    }
    set("listening");
    const hush = hushRoom();
    endRecording = hush.hear;
    say(`Listening, with ${source.name}.${hush.line} Press again when you have finished.`);
    let over = false;
    const worn = watchWorn(() => state === "listening" && voice.toggle({ onText, say }));
    const mine = source.hear({
      lang,
      onText,
      onEnd(why) {
        if (over) return;
        over = true;
        worn?.stop();
        hush.hear();
        hearing = null;
        set("idle");
        say(why ?? "");
      },
    });
    if (!over) hearing = mine;
  };

  /** Recorded here, and kept until its words are there. */
  const record = (first: Parameters<Voice["toggle"]>[0]) => {
    let to = first;
    const say = (line: string) => to.say(line);
    takeUp = (next) => void (to = next);
    set("listening");
    const track = theirRoom()?.track() ?? null;
    let mic: { close(): void } | null = null;
    let closed = false;
    let begun = false;
    /** Every listener failed while they were still speaking: asked once more when they have finished. */
    let owed = false;
    let tail: (() => void) | null = null;
    // Copied before the room is hushed, and opened before anything is asked: the first word counts.
    const opening = (o.mic ?? openSpeakMic)({
      track,
      onSound(sound) {
        mine.give(sound);
        tail?.();
      },
      lost: () => mine === hearsay && state === "listening" && finish("The microphone went away."),
    });
    const hush = hushRoom();
    // Not before the microphone is there: the browser's question for it may cover the world.
    const worn = watchWorn(() => mic && finish());
    const close = () => {
      closed = true;
      worn?.stop();
      clearTimeout(most);
      hush.hear();
      const was = mic;
      mic = null;
      was?.close();
    };
    /** They have finished: the room hears them at once, and the last piece of the microphone's is waited for. */
    const finish = (line = "Working out what you said…") => {
      if (state !== "listening") return;
      clearTimeout(most);
      hush.hear();
      set("working");
      say(line);
      let done = false;
      const settle = () => {
        if (done) return;
        done = true;
        clearTimeout(wait);
        tail = null;
        close();
        mine.finish();
        if (owed) mine.again();
        owed = false;
      };
      const wait = setTimeout(settle, SPEAK_TAIL_MS);
      tail = settle;
    };
    const most = setTimeout(() => finish("That is two minutes, the most at once. Working out what you said…"), LISTEN_MOST_S * 1000);
    const forget = () => {
      if (hearsay !== mine) return;
      hearsay = null;
      endRecording = () => {};
    };
    const mine: Hearsay = hearWith({
      listeners: mayHear,
      lang,
      names: voice.names,
      onListener(l) {
        begun = true;
        if (state === "listening") say(`Listening, with ${l.name}.${hush.line} Press again when you have finished.`);
      },
      onText: (text) => to.onText(text),
      onUnsettled: (text) => to.onWords?.(text),
      onDone(some) {
        close();
        forget();
        set("idle");
        say(some ? "" : "Nothing was heard.");
      },
      onFailed(why) {
        if (!begun) {
          // None of them could listen at all, in this language perhaps: the browser's own, from here on.
          close();
          mine.cancel();
          forget();
          set("idle");
          return pick() ? hearLive(to) : say(why ?? "Nothing here can turn speech into text just now.");
        }
        if (state === "listening") {
          owed = true;
          return say(`Still recording: the words come when you have finished.${hush.line} Press again then.`);
        }
        close();
        set("kept");
        say(`${why ? `${why} ` : ""}The words didn't come. What you said is kept: press Speak to try again.`);
      },
    });
    hearsay = mine;
    endRecording = (now) => (now ? close() : finish());
    say(`Listening.${hush.line} Press again when you have finished.`);
    opening.then(
      (m) => {
        if (closed) return m.close();
        mic = m;
        worn?.look();
      },
      () => {
        if (hearsay !== mine) return;
        close();
        mine.cancel();
        forget();
        set("idle");
        say(MIC_REFUSED);
      },
    );
  };

  const voice: Voice = {
    add,
    room: null,
    names: [],
    get source() {
      const l = LISTEN_ORDER.flatMap((s) => listeners.filter((x) => x.stays === s))[0];
      return l && (l.stays !== "away" || !pick()) ? { name: l.name, private: l.stays !== "away" } : pick();
    },
    get state() {
      return state;
    },
    toggle(to) {
      if (state === "listening") {
        if (hearsay) return endRecording();
        set("working");
        endRecording();
        to.say("Working out what you said…");
        return hearing?.stop();
      }
      if (state === "working") return;
      if (state === "kept" && hearsay) {
        takeUp(to);
        set("working");
        to.say("Working out what you said…");
        return hearsay.again();
      }
      if (mayHear().length) record(to);
      else hearLive(to);
    },
    warm() {
      for (const l of mayHear()) l.ready(lang).catch(() => {});
    },
    cancel() {
      const was = hearing;
      hearing = null;
      hearsay?.cancel();
      const end = endRecording;
      endRecording = () => {};
      hearsay = null;
      end(true);
      was?.cancel();
      if (state !== "idle") set("idle");
    },
    subscribe(fn) {
      heard.add(fn);
      return () => heard.delete(fn);
    },
  };
  return voice;
}
