/**
 * Which listener gets the words right (docs/backlog/the-keyboard-in-vr.md, "Speak"): twelve sentences are read aloud once, and
 * every listener there is gets the same recordings, at the pace they were spoken. What comes out is figures: words right,
 * wrong, left out and added, our own names apart, how soon the words came, and how the world ran meanwhile.
 *
 * The sound and the words are kept in this page's memory only, and are gone with `forget` or with the page. Only figures can be
 * copied. One row saves the recordings as a file on the person's own device, by a press on it and never otherwise, so that the
 * same reading can be given to listeners that run elsewhere; the page itself sends it to nobody. The sound goes to listeners on the headset and on the person's own computer, never to anybody's service.
 *
 * A browser's own recognition opens the microphone itself and can't be given a recording, so it isn't compared here.
 */
import { HEARD_RATE, type Listener } from "../../packages/sdk/src/listen.js";
import { openSpeakMic, type SpeakMicSettings } from "../../packages/sdk/src/speech.js";
import { speakRoomOfPage } from "../../packages/sdk/src/speak-room.js";
import { download } from "../../packages/sdk/src/save-file.js";
import type { UiAction } from "../../packages/sdk/src/ui/model.js";
import { wavFile, zipFile } from "./sound-zip.js";

/** Read once, in an ordinary voice. */
export const SPEAK_SENTENCES: readonly string[] = [
  "Make the river wider near the bridge.",
  "Move the lamp a little to the left.",
  "Make the water darker and the sky more orange.",
  "Raise the hill on the north side by two meters.",
  "Open Bellwater in Forge.",
  "Put a door from Bellwater to Palm Bay.",
  "Is BitPortal running faster today?",
  "Ask BitAgents why the frame rate dropped.",
  "Save the picture in BitLogin files.",
  "Play the new song from Wavlake.",
  "I'll be there in about ten minutes.",
  "There are fifteen people here and only six chairs.",
];
/** Our own names in them: told to a listener that can use them, and counted apart. */
export const SPEAK_NAMES: readonly string[] = ["Bellwater", "Forge", "Palm Bay", "BitPortal", "BitAgents", "BitLogin", "Wavlake"];

const ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
/** The same word, spelled the other way: neither is a mistake. */
const SAME: Record<string, string> = { metres: "meters", metre: "meter", colours: "colors", colour: "color" };

/** The words of a sentence as they are compared: no case, no signs, numbers written out. */
export function spokenWords(text: string): string[] {
  let t = text.toLowerCase().replace(/[’']/g, "");
  // "Bit Portal" is a name written wrongly, and no word heard wrongly: the name's own count says so.
  for (const name of SPEAK_NAMES) {
    const parts = name.split(/(?<=[a-z])(?=[A-Z])/);
    if (parts.length > 1) t = t.replaceAll(parts.join(" ").toLowerCase(), name.toLowerCase());
  }
  return t
    .replace(/\d+/g, (d) => {
      const n = Number(d);
      return n < 20 ? ONES[n]! : n < 100 ? TENS[Math.floor(n / 10) - 2]! + (n % 10 ? ` ${ONES[n % 10]}` : "") : d;
    })
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((w) => SAME[w] ?? w);
}

export interface SpeakScore {
  words: number;
  right: number;
  wrong: number;
  missing: number;
  added: number;
  names: number;
  namesRight: number;
}

const times = (text: string, name: string) => text.toLowerCase().split(new RegExp(`(?<![\\p{L}\\p{N}])${name.toLowerCase()}(?![\\p{L}\\p{N}])`, "u")).length - 1;

/** What was heard against what was read, by the fewest changes from one to the other. */
export function speakScore(read: string, heard: string): SpeakScore {
  const a = spokenWords(read);
  const b = spokenWords(heard);
  type Way = { cost: number; right: number; wrong: number; missing: number; added: number };
  let row: Way[] = [{ cost: 0, right: 0, wrong: 0, missing: 0, added: 0 }];
  for (let j = 1; j <= b.length; j++) row.push({ ...row[j - 1]!, cost: j, added: j });
  for (const word of a) {
    const next: Way[] = [{ ...row[0]!, cost: row[0]!.cost + 1, missing: row[0]!.missing + 1 }];
    for (let j = 1; j <= b.length; j++) {
      const same = b[j - 1] === word;
      const [over, skip, more] = [row[j - 1]!, row[j]!, next[j - 1]!];
      const ways: Way[] = [
        same ? { ...over, right: over.right + 1 } : { ...over, cost: over.cost + 1, wrong: over.wrong + 1 },
        { ...skip, cost: skip.cost + 1, missing: skip.missing + 1 },
        { ...more, cost: more.cost + 1, added: more.added + 1 },
      ];
      next.push(ways.reduce((x, y) => (y.cost < x.cost ? y : x)));
    }
    row = next;
  }
  const { right, wrong, missing, added } = row[b.length]!;
  let names = 0;
  let namesRight = 0;
  for (const name of SPEAK_NAMES) {
    const n = times(read, name);
    names += n;
    namesRight += Math.min(n, times(heard, name));
  }
  return { words: a.length, right, wrong, missing, added, names, namesRight };
}

/** What the saved recordings are called. */
export const RECORDINGS_NAME = "speech-recordings.zip";
/** The recordings as one file: 01.wav, 02.wav and so on in the order they were read, which sentence each of them is, and what the browser had done to the sound. */
export function recordingsFile(recordings: readonly { read: string; sound: Int16Array }[], mic: SpeakMicSettings = {}): Uint8Array<ArrayBuffer> {
  const list = { names: SPEAK_NAMES, sentences: recordings.map((r) => r.read), mic };
  return zipFile([
    ...recordings.map((r, i) => ({ name: `${String(i + 1).padStart(2, "0")}.wav`, bytes: wavFile(r.sound, HEARD_RATE) })),
    { name: "sentences.json", bytes: new TextEncoder().encode(JSON.stringify(list, null, 2)) },
  ]);
}

/** How a sentence's end is found, in seconds: this long quiet after at least `least` of speech, or `most` in all. */
export const SENTENCE_S = { quiet: 1.1, least: 0.4, before: 0.3, most: 15 } as const;

/** Finds one sentence in the sound as it comes: null until it is over, then its sound with a little quiet around it. */
export function sentenceIn(): (piece: Int16Array) => Int16Array | null {
  let kept: Int16Array[] = [];
  let floor = Infinity;
  let spoke = 0;
  let quiet = 0;
  const seconds = () => kept.reduce((n, p) => n + p.length, 0) / HEARD_RATE;
  return (piece) => {
    if (!piece.length) return null;
    let sum = 0;
    for (const v of piece) sum += Math.abs(v);
    const loud = sum / piece.length;
    // The room's own noise: as low as it has been, and slowly up again where it has grown louder.
    floor = Math.min(floor * 1.01, loud);
    const speech = loud > Math.max(120, floor * 3);
    kept.push(piece.slice());
    const long = piece.length / HEARD_RATE;
    if (speech) {
      spoke += long;
      quiet = 0;
    } else quiet += long;
    // A knock isn't a sentence: without enough speech it is forgotten again, but for the last bit.
    if (spoke < SENTENCE_S.least && quiet >= SENTENCE_S.before) {
      if (quiet >= SENTENCE_S.quiet) spoke = 0;
      while (!spoke && kept.length > 1 && seconds() - kept[0]!.length / HEARD_RATE >= SENTENCE_S.before) kept.shift();
      return null;
    }
    if (quiet < SENTENCE_S.quiet && seconds() < SENTENCE_S.most) return null;
    const all = new Int16Array(kept.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of kept) {
      all.set(p, at);
      at += p.length;
    }
    kept = [];
    return all;
  };
}

/** The longest one sentence is waited for after its end. Longer than the keyboard waits, so that a slow one is measured too. */
const HEAR_MOST_MS = 30_000;
/** Sound is handed on in pieces of this many samples: a quarter of a second. */
const PIECE = HEARD_RATE / 4;

export interface HeardOnce {
  text: string;
  /** From the start of the recording to the first word, and from its end to the last. Null where nothing came. */
  firstMs: number | null;
  lastMs: number | null;
  failed: boolean;
}

/** One recording given to one listener, at the pace it was spoken. */
export function hearOnce(l: Listener, sound: Int16Array, lang: string, called: { off: boolean }): Promise<HeardOnce> {
  return new Promise((done) => {
    const words = new Map<number, string>();
    const began = performance.now();
    let ended = 0;
    let firstMs: number | null = null;
    let lastAt = 0;
    let over = false;
    let work: ReturnType<Listener["start"]> | null = null;
    const end = (failed: boolean) => {
      if (over) return;
      over = true;
      clearInterval(pace);
      if (failed) work?.cancel();
      const text = [...words].sort((a, b) => a[0] - b[0]).map(([, t]) => t.trim()).filter(Boolean).join(" ");
      done({ text, firstMs, lastMs: text && ended ? Math.max(0, lastAt - ended) : null, failed });
    };
    let at = 0;
    const pace = setInterval(() => {
      if (called.off) return end(true);
      // As much as has been spoken by now: a timer that comes late doesn't stretch the sentence.
      while (work && at < sound.length && at / HEARD_RATE <= (performance.now() - began) / 1000) work.give(sound.slice(at, (at += PIECE)));
      if (at >= sound.length && !ended) {
        ended = performance.now();
        work?.finish();
      }
      if (ended && performance.now() - ended > HEAR_MOST_MS) end(true);
    }, 50);
    try {
      work = l.start({
        lang,
        names: SPEAK_NAMES,
        onWords(w) {
          if (over || words.get(w.n) === w.text) return;
          words.set(w.n, w.text);
          if (!w.text.trim()) return;
          lastAt = performance.now();
          firstMs ??= lastAt - began;
        },
        onEnd: (e) => end(e.is === "failed"),
      });
    } catch {
      end(true);
    }
  });
}

export interface ListenerResult extends SpeakScore {
  name: string;
  sentences: number;
  failed: number;
  /** The middle one of all sentences, in ms. */
  firstMs: number | null;
  lastMs: number | null;
  /** Before it was first asked for words that count: loading, mostly. */
  warmMs: number;
  /** How many frames in a hundred took half as long again as usual, or more. */
  slowFrames: number | null;
  /** Why it couldn't be tried at all. */
  why?: string;
}

const middle = (all: number[]): number | null => (all.length ? [...all].sort((a, b) => a - b)[Math.floor(all.length / 2)]! : null);
/** In a hundred, how many of these frames took half as long again as `usual`. */
export const slowShare = (frames: readonly number[], usual: number | null): number | null =>
  usual && frames.length > 20 ? Math.round((frames.filter((ms) => ms > usual * 1.5).length / frames.length) * 100) : null;

export type SpeakTrialState = "idle" | "opening" | "reading" | "listening" | "done";

export interface SpeakTrialOptions {
  /** Every listener there is now. */
  listeners(): readonly Listener[];
  /** A listener that has to be fetched first, and how much that is: offered as a row, never fetched unasked. */
  page?: { mb: number; load(): Promise<Listener> } | undefined;
  lang?: string;
  /** Something shown has changed. */
  onChange?(): void;
  /** Whether a file can be saved now. In a headset's VR it can't: a line there says to leave VR first. */
  canSave?(): boolean;
  /** For tests: how the microphone is opened. */
  mic?: typeof openSpeakMic;
}

export interface SpeakTrial {
  readonly state: SpeakTrialState;
  /** The sentence to read now, and how many have been read. */
  readonly sentence: string | null;
  readonly read: number;
  readonly results: readonly ListenerResult[];
  /** From a press: the microphone is asked for. */
  start(): Promise<void>;
  /** The last sentence is to be read again. */
  back(): void;
  /** Reading: what has been read so far is enough. Listening: stop it. */
  stop(): void;
  /** They went elsewhere: the microphone is off at once, what was read is kept, and nothing begins by itself. */
  away(): void;
  /** The same recordings, once more to every listener there is now. */
  again(): Promise<void>;
  /** The recordings, the words and the figures are gone. */
  forget(): void;
  /** One frame of the world, in seconds. */
  frame(dt: number): void;
  /** Rows for a world's menu, for as long as the trial is open there. */
  rows(section: string): UiAction[];
}

export function createSpeakTrial(o: SpeakTrialOptions): SpeakTrial {
  const lang = o.lang ?? "en";
  let state: SpeakTrialState = "idle";
  let recordings: { read: string; sound: Int16Array }[] = [];
  let settings: SpeakMicSettings = {};
  let results: ListenerResult[] = [];
  let said = "";
  let own: Listener | null = null;
  let loading = false;
  let endReading: ((elsewhere?: boolean) => void) | null = null;
  let find = sentenceIn();
  let called = { off: false };
  let usualFrames: number[] = [];
  let frames: number[] = [];
  const show = (line = said) => {
    said = line;
    o.onChange?.();
  };
  const canSave = () => o.canSave?.() !== false;
  const toSave = () => state === "done" && recordings.length > 0;
  // One that sends sound to somebody's service is left out: nobody is asked for that here.
  const all = () => [...o.listeners(), ...(own ? [own] : [])].filter((l) => l.stays !== "away");
  const whereTo = () => {
    const theirs = all().filter((l) => l.stays === "yours").map((l) => l.name);
    return theirs.length ? `Your voice goes to ${theirs.join(" and ")}, and nowhere else.` : "Your voice stays here.";
  };

  const listen = async () => {
    if (state === "listening" || !recordings.length) return;
    const mine = (called = { off: false });
    state = "listening";
    results = [];
    const usual = middle(usualFrames);
    const list = all();
    if (!list.length) {
      state = "done";
      return show("Nothing here can turn a recording into words yet.");
    }
    for (const l of list) {
      show(`Now listening: ${l.name}`);
      const can = await l.ready(lang).catch(() => ({ is: "no" as const, why: "It didn't answer." }));
      if (mine.off) return;
      const sum: ListenerResult = { name: l.name, sentences: 0, failed: 0, words: 0, right: 0, wrong: 0, missing: 0, added: 0, names: 0, namesRight: 0, firstMs: null, lastMs: null, warmMs: 0, slowFrames: null };
      results.push(sum);
      if (can.is === "no") {
        sum.why = can.why || "It can't listen now.";
        continue;
      }
      // Once without counting: the first time, a model is still being read in.
      const from = performance.now();
      await hearOnce(l, recordings[0]!.sound, lang, mine);
      sum.warmMs = Math.max(0, performance.now() - from - (recordings[0]!.sound.length / HEARD_RATE) * 1000);
      frames = [];
      const first: number[] = [];
      const last: number[] = [];
      let inARow = 0;
      for (const r of recordings) {
        if (mine.off) return;
        const h = await hearOnce(l, r.sound, lang, mine);
        if (mine.off) return;
        const s = speakScore(r.read, h.text);
        sum.sentences++;
        if (h.failed) sum.failed++;
        for (const k of ["words", "right", "wrong", "missing", "added", "names", "namesRight"] as const) sum[k] += s[k];
        if (h.firstMs !== null) first.push(h.firstMs);
        if (h.lastMs !== null) last.push(h.lastMs);
        sum.firstMs = middle(first);
        sum.lastMs = middle(last);
        sum.slowFrames = slowShare(frames, usual);
        show();
        // One that has stopped answering would hold up the others for minutes.
        if ((inARow = h.failed ? inARow + 1 : 0) >= 3) break;
      }
    }
    state = "done";
    show("Done. The recordings are kept only until you close the trial.");
  };

  const trial: SpeakTrial = {
    get state() {
      return state;
    },
    get sentence() {
      return state === "reading" ? (SPEAK_SENTENCES[recordings.length] ?? null) : null;
    },
    get read() {
      return recordings.length;
    },
    get results() {
      return results;
    },
    async start() {
      if (state !== "idle" && state !== "done") return;
      state = "opening";
      recordings = [];
      results = [];
      usualFrames = [];
      find = sentenceIn();
      const mine = (called = { off: false });
      // Not heard in the room from here on, and heard again exactly once, however the reading ends.
      const room = speakRoomOfPage();
      room?.hush(true);
      settings = {};
      let mic: { close(): void } | null = null;
      let open = true;
      const end = (line?: string, elsewhere = false) => {
        if (!open) return;
        open = false;
        endReading = null;
        mic?.close();
        room?.hush(false);
        if (mine.off) return;
        if (recordings.length && !elsewhere) return void listen();
        state = recordings.length ? "done" : "idle";
        show(line ?? "Stopped.");
      };
      endReading = (elsewhere) => end(elsewhere ? "Stopped, as you went elsewhere." : undefined, elsewhere);
      show("");
      try {
        const opened = await (o.mic ?? openSpeakMic)({
          track: room?.track() ?? null,
          onSound(piece) {
            if (!open || state !== "reading") return;
            const sound = find(piece);
            if (!sound) return;
            recordings.push({ read: SPEAK_SENTENCES[recordings.length]!, sound });
            find = sentenceIn();
            if (recordings.length >= SPEAK_SENTENCES.length) end();
            else show();
          },
          lost: () => end("The microphone went away."),
        });
        if (!open) return opened.close();
        mic = opened;
        settings = opened.settings ?? {};
        state = "reading";
        show(room ? "The room can't hear you now." : "");
      } catch {
        end("The microphone isn't allowed here.");
      }
    },
    back() {
      if (state !== "reading") return;
      recordings.pop();
      find = sentenceIn();
      show();
    },
    stop() {
      if (state === "opening" || state === "reading") return endReading?.();
      if (state !== "listening") return;
      called.off = true;
      state = "done";
      show("Stopped.");
    },
    away: () => endReading?.(true),
    again: listen,
    forget() {
      called.off = true;
      endReading?.();
      recordings = [];
      results = [];
      usualFrames = frames = [];
      state = "idle";
      show("Forgotten.");
    },
    frame(dt) {
      const into = state === "reading" ? usualFrames : state === "listening" ? frames : null;
      if (into && dt > 0 && into.length < 20_000) into.push(dt * 1000);
    },
    rows: (section) => {
      const busy = () => state === "opening" || state === "reading" || state === "listening";
      const line = (id: string, label: () => string): UiAction => ({ id: `speak-trial-${id}`, section, kind: "line", hidden: () => !label(), label, act() {} });
      const button = (id: string, label: () => string, hidden: () => boolean, act: () => void): UiAction => ({ id: `speak-trial-${id}`, section, label, hidden, act });
      return [
        line("about", () => (state === "idle" ? `Read ${SPEAK_SENTENCES.length} short sentences aloud, once. It goes on by itself after each. ${whereTo()}` : "")),
        // A row and no line, so that it stands out: it is what one reads. Pressed, it begins this sentence afresh.
        button("sentence", () => `${recordings.length + 1} of ${SPEAK_SENTENCES.length}:  ${trial.sentence ?? ""}`, () => !trial.sentence, () => void (find = sentenceIn())),
        line("said", () => said),
        ...[0, 1, 2, 3].map((i) => ({ ...line(`result-${i}`, () => (results[i] ? resultLine(results[i]!) : "")), on: () => true })),
        button("start", () => (state === "done" ? "Read them anew" : "Start reading"), busy, () => void trial.start()),
        button("back", () => "Read the last one again", () => state !== "reading" || !recordings.length, () => trial.back()),
        button("stop", () => (state === "listening" ? "Stop" : "That's enough"), () => !busy(), () => trial.stop()),
        button("again", () => "Listen to the same recordings again", () => state !== "done" || !recordings.length, () => void listen()),
        button("save", () => "Save the recordings as a file", () => !toSave() || !canSave(), () => {
          if (!toSave() || !canSave()) return;
          // This device's own save, and never handed to a page around this one: it is their voice.
          download(new Blob([recordingsFile(recordings, settings)], { type: "application/zip" }), RECORDINGS_NAME);
          show(`Your browser is saving ${RECORDINGS_NAME}. Nothing was sent.`);
        }),
        line("save-what", () => (!toSave() ? "" : canSave() ? "The file holds your voice. It stays on this device until you give it to somebody." : "To save the recordings as a file, leave VR first. They stay here meanwhile.")),
        button(
          "load",
          () => (loading ? "Fetching it…" : `Also try one that runs in this page · ${o.page?.mb} MB, once`),
          () => !o.page || !!own || busy(),
          () => {
            if (loading || !o.page) return;
            loading = true;
            show();
            o.page.load().then(
              (l) => {
                own = l;
                loading = false;
                show("It's here. Press Listen again, or start reading.");
              },
              () => {
                loading = false;
                show("It couldn't be fetched.");
              },
            );
          },
        ),
        { id: "speak-trial-copy", section, kind: "copy", label: "Copy the figures", hidden: () => state !== "done" || !results.length, copy: () => results.map(resultLine).join("\n"), act() {} },
      ];
    },
  };
  return trial;
}

const inSeconds = (ms: number | null) => (ms === null ? "never" : `${(ms / 1000).toFixed(1)} s`);

/** One listener's figures as a line to read. No word that was said is in it. */
export function resultLine(r: ListenerResult): string {
  if (r.why) return `${r.name}: not tried. ${r.why}`;
  return [
    `${r.name}: ${r.right} of ${r.words} words right, ${r.wrong} wrong, ${r.missing} left out, ${r.added} added`,
    ...(r.names ? [`names ${r.namesRight} of ${r.names}`] : []),
    `first words ${inSeconds(r.firstMs)} after you begin, all of them ${inSeconds(r.lastMs)} after you end`,
    ...(r.warmMs > 1000 ? [`getting ready ${inSeconds(r.warmMs)}`] : []),
    ...(r.slowFrames !== null ? [`slow frames ${r.slowFrames} in 100`] : []),
    ...(r.failed ? [`gave up ${r.failed} of ${r.sentences} times`] : []),
  ].join(" · ");
}
