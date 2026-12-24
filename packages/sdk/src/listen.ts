/**
 * Speech into words, with nothing said twice (docs/backlog/the-keyboard-in-vr.md, "Speak").
 *
 * The kit holds the microphone and keeps the recording; a listener only turns sound into words. So where one fails, the
 * next gets the same sound, from the end of the last words that were settled. The recording is in this page's memory
 * only, and gone once the words are there, or when the visitor calls it off.
 *
 * Sound is 16-bit, one channel, 16,000 a second everywhere here.
 */

/** How many samples there are in a second of the sound a listener is given. */
export const HEARD_RATE = 16000;

/** The words of one stretch of speech. The same `n` replaces its text until it is settled, and then it never changes. */
export interface HeardWords {
  n: number;
  text: string;
  settled: boolean;
  /** How many samples of the sound have been dealt with, silence too. */
  upTo: number;
}
export type HeardFailure = "busy" | "lost" | "language" | "refused" | "broken";
export type HeardEnd = { is: "done" } | { is: "failed"; why: HeardFailure };

/** A listener at work on one recording. */
export interface Listening {
  give(sound: Int16Array): void;
  /** No more sound: settle the rest, then say it is done. */
  finish(): void;
  /** Forget it all: nothing more is said of it. */
  cancel(): void;
}

/** Something that turns sound into words. It never opens a microphone. */
export interface Listener {
  /** As the visitor reads it: "this headset", "your computer". */
  name: string;
  /** Where the sound goes: nowhere, to a computer of the visitor's own, or to somebody's service. */
  stays: "here" | "yours" | "away";
  /**
   * Whether it can listen now. It opens, asks and fetches nothing to answer. Asked as the keyboard opens too, so that one
   * that has to find its computer first can begin to: "no" then, and "yes" by the time Speak is pressed.
   */
  ready(lang: string): Promise<{ is: "yes" } | { is: "no"; why: string }>;
  start(o: { lang: string; names?: readonly string[]; onWords(w: HeardWords): void; onEnd(e: HeardEnd): void }): Listening;
}

/** The order they are tried in. Where the sound goes, first; a comparison on a Quest may change it. */
export const LISTEN_ORDER: readonly Listener["stays"][] = ["here", "yours", "away"];

/** How long is waited, in ms: for `ready`, for any word of life while there is sound to work on, and after `finish`. */
export const LISTEN_WAITS = { ready: 300, silent: 4000, settle: 10_000 } as const;
/** The longest recording, in seconds: a little under the two minutes a listener takes. */
export const LISTEN_MOST_S = 118;

/** Words as they may be typed: one line, nothing hidden. */
export function cleanSpoken(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\u2060-\u206f\ufeff]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 2000);
}

/** Sound of any rate made into 16,000 samples a second as it comes, nothing lost between two pieces. */
export function soundTo16k(fromRate: number): (samples: Float32Array) => Int16Array {
  const step = fromRate > 0 ? fromRate / HEARD_RATE : 1;
  let left = new Float32Array(0);
  /** Where the next new sample starts in `left`: a part of one old sample, where the rates don't divide evenly. */
  let phase = 0;
  return (samples) => {
    const all = new Float32Array(left.length + samples.length);
    all.set(left);
    all.set(samples, left.length);
    const n = Math.max(0, Math.floor((all.length - phase) / step));
    const out = new Int16Array(n);
    for (let i = 0; i < n; i++) {
      const from = Math.floor(phase + i * step);
      const to = Math.max(from + 1, Math.floor(phase + (i + 1) * step));
      let sum = 0;
      for (let j = from; j < to; j++) sum += all[j]!;
      out[i] = Math.round(Math.max(-1, Math.min(1, sum / (to - from))) * 32767);
    }
    const used = phase + n * step;
    const whole = Math.min(all.length, Math.floor(used));
    left = all.slice(whole);
    phase = used - whole;
    return out;
  };
}

export interface Hearsay {
  /** More sound from the microphone. */
  give(sound: Int16Array): void;
  /** The visitor has finished speaking. */
  finish(): void;
  /** Never mind: the recording is dropped, and nothing more is said. */
  cancel(): void;
  /** After every listener failed: the same recording again, from where the settled words end. */
  again(): void;
  /** Seconds of sound kept. */
  readonly kept: number;
}

/**
 * One recording and the listeners it is given to, one after the other until its words are there. `listeners` is asked
 * each time one is needed, so that one that has come since is taken too.
 */
export function hearWith(o: {
  listeners(): readonly Listener[];
  lang: string;
  names?: readonly string[];
  /** Which one is at work now. */
  onListener?(l: Listener): void;
  /** Settled words, once each and in order. */
  onText(text: string): void;
  /** The words that may still change, after the settled ones. */
  onUnsettled?(text: string): void;
  /** All of it is in words; `heard` false where there were none. */
  onDone(heard: boolean): void;
  /** No listener is left. The recording is kept for `again`. */
  onFailed(why: string | null): void;
}): Hearsay {
  let sound = new Int16Array(HEARD_RATE * 8);
  /** Samples kept in `sound`, and how many were dropped before it because their words are settled. */
  let length = 0;
  let dropped = 0;
  let finished = false;
  let over = false;
  let heard = false;
  let failed = false;
  /** Goes up with every listener begun, so that a word from one that was given up is nobody's. */
  let turn = 0;
  let tried: Listener[] = [];
  let whyNot: string | null = null;
  let now: Listening | null = null;
  let given = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const drop = (to: number) => {
    const n = Math.min(length, Math.max(0, to - dropped));
    if (!n) return;
    sound.copyWithin(0, n, length);
    length -= n;
    dropped += n;
  };
  const stopNow = () => {
    turn++;
    clearTimeout(timer);
    now?.cancel();
    now = null;
  };

  const next = async (): Promise<void> => {
    stopNow();
    const mine = turn;
    for (;;) {
      const l = LISTEN_ORDER.flatMap((s) => o.listeners().filter((x) => x.stays === s)).find((x) => !tried.includes(x));
      if (!l) {
        failed = true;
        o.onUnsettled?.("");
        return o.onFailed(whyNot);
      }
      tried.push(l);
      let wait: ReturnType<typeof setTimeout> | undefined;
      const can = await Promise.race([
        l.ready(o.lang).catch(() => ({ is: "no" as const, why: "" })),
        new Promise<{ is: "no"; why: string }>((done) => (wait = setTimeout(() => done({ is: "no", why: "" }), LISTEN_WAITS.ready))),
      ]);
      clearTimeout(wait);
      if (over || mine !== turn) return;
      if (can.is === "no") {
        whyNot = cleanSpoken(can.why) || whyNot;
        continue;
      }
      return begin(l);
    }
  };

  const begin = (l: Listener) => {
    const mine = turn;
    const from = dropped;
    given = dropped;
    /** The next stretch to be settled, and the ones not settled yet. */
    let settledTo = 0;
    let doneWith = from;
    const open = new Map<number, HeardWords>();
    const current = () => !over && mine === turn;
    const fail = () => current() && void next();
    const watch = () => {
      clearTimeout(timer);
      if (finished) timer = setTimeout(fail, LISTEN_WAITS.settle);
      else if (given > doneWith) timer = setTimeout(fail, LISTEN_WAITS.silent);
    };
    alive = watch;
    awaited = () => given > doneWith;
    o.onListener?.(l);
    if (!current()) return;
    try {
      const started = l.start({
        lang: o.lang,
        ...(o.names?.length ? { names: o.names } : {}),
        onWords(w) {
          if (!current() || !Number.isInteger(w.n) || w.n < settledTo) return;
          doneWith = Math.max(doneWith, Math.min(given, from + Math.max(0, Math.floor(w.upTo) || 0)));
          open.set(w.n, { ...w, text: cleanSpoken(w.text) });
          // In order: a stretch is passed on once every one before it is.
          for (let first = open.get(settledTo); first?.settled; first = open.get(settledTo)) {
            open.delete(settledTo++);
            drop(Math.min(given, from + Math.max(0, Math.floor(first.upTo) || 0)));
            if (first.text) {
              heard = true;
              o.onText(first.text);
              if (!current()) return;
            }
          }
          o.onUnsettled?.([...open.values()].sort((a, b) => a.n - b.n).map((x) => x.text).filter(Boolean).join(" "));
          watch();
        },
        onEnd(e) {
          if (!current()) return;
          // Done before the visitor is, or with words left open: what is left goes to the next one.
          if (e.is === "failed" || !finished || [...open.values()].some((w) => w.text)) return fail();
          stopNow();
          over = true;
          length = 0;
          o.onUnsettled?.("");
          o.onDone(heard);
        },
      });
      if (!current()) return started.cancel();
      now = started;
      pass();
      if (finished) started.finish();
      watch();
    } catch {
      fail();
    }
  };
  let alive = () => {};
  let awaited = () => false;

  /** Hand on what it hasn't had yet, a second at a time. */
  const pass = () => {
    while (now && given < dropped + length) {
      const at = given - dropped;
      const piece = sound.slice(at, Math.min(length, at + HEARD_RATE));
      given += piece.length;
      now.give(piece);
    }
  };

  void next();
  return {
    give(piece) {
      if (over || finished) return;
      if (length + piece.length > sound.length) {
        const more = new Int16Array(Math.max(sound.length * 2, length + piece.length));
        more.set(sound.subarray(0, length));
        sound = more;
      }
      sound.set(piece, length);
      length += piece.length;
      if (!now) return;
      const idle = !awaited();
      pass();
      // The wait begins with the first sound it owes words for, and isn't put off by more.
      if (idle) alive();
    },
    finish() {
      if (over || finished) return;
      finished = true;
      now?.finish();
      if (now) alive();
    },
    cancel() {
      over = true;
      stopNow();
      length = 0;
      sound = new Int16Array(0);
    },
    again() {
      if (over || !failed) return;
      failed = false;
      tried = [];
      whyNot = null;
      void next();
    },
    get kept() {
      return length / HEARD_RATE;
    },
  };
}

/**
 * How a listener that takes whole clips is fed, in seconds: a clip ends at a pause of `pause` once it is `least` long,
 * and at `to` where there is none, cut where it is quietest after `from`. `most` is how long one may be worked on.
 */
export const CLIP_S = { least: 1.5, pause: 0.6, from: 5, to: 9, look: 0.1, most: 30, alive: 1.5 } as const;

const loudness = (sound: Int16Array, from: number, to: number): number => {
  let sum = 0;
  let n = 0;
  for (let i = Math.max(0, from); i < to; i += 4, n++) sum += Math.abs(sound[i]!);
  return n ? sum / n : 0;
};
/** Whether it ends in a pause: its last bit a fifth as loud as the whole, or next to silent. */
const endsQuiet = (sound: Int16Array): boolean => {
  const tail = loudness(sound, sound.length - CLIP_S.pause * HEARD_RATE, sound.length);
  return tail < 40 || tail < loudness(sound, 0, sound.length) / 5;
};

/** Where to cut `sound` for a clip: the middle of the quietest tenth of a second between 5 and 9 seconds. */
export function clipEnd(sound: Int16Array): number {
  const look = Math.round(CLIP_S.look * HEARD_RATE);
  const last = Math.min(sound.length, CLIP_S.to * HEARD_RATE);
  let best = last;
  let least = Infinity;
  for (let at = CLIP_S.from * HEARD_RATE; at + look <= last; at += look / 2) {
    const loud = loudness(sound, at, at + look);
    if (loud <= least) [least, best] = [loud, at + look / 2];
  }
  return best;
}

const FAILURES: readonly HeardFailure[] = ["busy", "lost", "language", "refused", "broken"];
/**
 * A listener made of one that turns a whole clip into words: a Bridge, or the visitor's own computer. `transcribe` gives
 * "" for a clip with no words in it; it is never asked about two at once. Where it can't, it throws, with `why` one of
 * `HeardFailure` where it knows ("broken" where it doesn't say). `most`: seconds one clip may take, 30 where left out.
 */
export function clipListener(o: { readonly name: string; stays: Listener["stays"]; ready?: Listener["ready"]; most?: number; transcribe(sound: Int16Array, lang: string, names?: readonly string[]): Promise<string> }): Listener {
  // One clip at a time, whoever asked: the last one of a recording called off may still be at work.
  let last: Promise<unknown> = Promise.resolve();
  return {
    get name() {
      return o.name;
    },
    stays: o.stays,
    ready: o.ready ?? (async () => ({ is: "yes" })),
    start(s) {
      let rest = new Int16Array(0);
      let finished = false;
      let over = false;
      let working = false;
      let n = 0;
      let upTo = 0;
      let began = 0;
      const end = (e: HeardEnd) => {
        if (over) return;
        over = true;
        clearInterval(alive);
        s.onEnd(e);
      };
      // Gathering sound for a clip and working on one both take a while: said, so that it isn't given up on.
      const alive = setInterval(() => {
        if (working && Date.now() - began > (o.most ?? CLIP_S.most) * 1000) return end({ is: "failed", why: "lost" });
        s.onWords({ n, text: "", settled: false, upTo });
      }, CLIP_S.alive * 1000);
      const work = () => {
        if (over || working) return;
        if (!rest.length && finished) return end({ is: "done" });
        const long = rest.length / HEARD_RATE;
        if (!finished && long < CLIP_S.to && !(long >= CLIP_S.least && endsQuiet(rest))) return;
        const cut = long <= CLIP_S.to ? rest.length : clipEnd(rest);
        const clip = rest.slice(0, cut);
        rest = rest.slice(cut);
        const settle = (text: string) => {
          working = false;
          if (over) return;
          upTo += clip.length;
          s.onWords({ n: n++, text, settled: true, upTo });
          work();
        };
        // Nothing was said in it: no computer is asked what silence means.
        if (loudness(clip, 0, clip.length) < 12) return settle("");
        working = true;
        began = Date.now();
        const mine = last.catch(() => {}).then(() => (over ? "" : o.transcribe(clip, s.lang, s.names)));
        last = mine;
        mine.then(settle, (e: unknown) => end({ is: "failed", why: FAILURES.find((w) => w === (e as { why?: unknown } | null)?.why) ?? "broken" }));
      };
      return {
        give(sound) {
          if (over || finished) return;
          const more = new Int16Array(rest.length + sound.length);
          more.set(rest);
          more.set(sound, rest.length);
          rest = more;
          work();
        },
        finish() {
          finished = true;
          work();
        },
        cancel() {
          over = true;
          clearInterval(alive);
          rest = new Int16Array(0);
        },
      };
    },
  };
}
