/**
 * A character's voice, made in the page by CHIMERA (docs/backlog/dialogue-into-the-kit.md, PR 4): a model of a body
 * speaking, about two megabytes whatever a world says, costing nothing and sending nothing. Moved from nswp-agents'
 * playground (`src/embed/bark-voices.ts`, its arena's bark kinds left there); the "D" numbers are its decisions.
 *
 * - **Lines are made, then played.** CHIMERA makes a second of speech in most of a second on a desk machine, too slow
 *   to speak live beside a 3D world. So a line is made off the clock, a sentence at a time (`partsOf`), and played
 *   once its first part is ready; each part is kept in the browser for the next time (`linesInBrowser`).
 * - **A voice is data** (`VoiceLook`): how high, how fast, how far toward a woman's or a child's body, how rough, how
 *   breathy. Nothing is recorded for a new one.
 * - **Its files** (`chimera.wasm`, `cmudict.txt.gz`, `processor.js`) are served by the world itself, at `/voice/kit/`
 *   in our worlds, and only in a world that switches the voice on (packages/sdk/assets/voice/PROVENANCE.md).
 *
 * It runs WebAssembly, so a world's content rules must allow `'wasm-unsafe-eval'`; where they don't, or the browser
 * has no AudioWorklet, nothing is heard and the line is shown as ever.
 */
import { loadChimera, type ChimeraPlanner } from "./chimera-engine.js";

/** How a line is said: whose voice, and from where. */
export interface Said {
  /** Hertz. */
  pitch: number;
  /** 1 is a plain pace. */
  rate: number;
  /** -1 full left to 1 full right. */
  pan: number;
  /** 0 to 1. */
  gain: number;
  /** Which of the speaker's voices says it (D183), counted from 0; left out, its first. */
  voice?: number;
}

export interface Speaker {
  /** Begins whatever can be made ready before a press (its lines), if anything. */
  warm?(): void;
  /** Makes ready; called from a press. */
  prepare(): Promise<void>;
  /** Says a line; done when it has been said, or was stopped. */
  say(text: string, how: Said): Promise<void>;
  stop(): void;
  dispose(): void | Promise<void>;
}

export const VOICE = {
  /** Lowest and highest voice, hertz; slowest and fastest pace. */
  pitch: [104, 186],
  rate: [1.08, 1.3],
  /** Full loudness within `near` metres, down to `least` at `far` and beyond. */
  near: 4,
  far: 26,
  least: 0.18,
  /** One behind the listener is this much quieter. */
  behind: 0.8,
  /** A line that has waited this long is not said, seconds. */
  stale: 1.5,
} as const;

function hash(id: string, salt: number): number {
  let h = 2166136261 ^ salt;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 999;
}

/**
 * A fighter's own voice, from its name: the same every time. Names that
 * end in a number (a squad's first, second, third) are spread well apart,
 * so squad-mates do not sound alike.
 */
export function voiceOf(id: string): {
  pitch: number;
  rate: number;
  voice: number;
} {
  const [lo, hi] = VOICE.pitch;
  const [slow, fast] = VOICE.rate;
  const m = /^(.*?)(\d+)$/.exec(id);
  const frac = (x: number) => x - Math.floor(x);
  const p = m ? frac(hash(m[1], 1) + Number(m[2]) * 0.618034) : hash(id, 1);
  const r = m ? frac(hash(m[1], 2) + Number(m[2]) * 0.381966) : hash(id, 2);
  return {
    pitch: Math.round(lo + p * (hi - lo)),
    rate: +(slow + r * (fast - slow)).toFixed(3),
    // A squad's first, second and third have each a voice of their own; one with no number, by its name.
    voice: m ? Number(m[2]) - 1 : Math.floor(hash(id, 3) * 97),
  };
}

/**
 * Where a voice is heard from: `listener.heading` in radians, 0 facing +z
 * and turning toward +x positive (the arena's own way). Facing +z, +x is
 * on the listener's left.
 */
export function heardFrom(
  listener: { at: { x: number; z: number }; heading: number },
  from: { x: number; z: number },
): { pan: number; gain: number } {
  const dx = from.x - listener.at.x,
    dz = from.z - listener.at.z;
  const d = Math.hypot(dx, dz);
  const off = Math.atan2(dx, dz) - listener.heading;
  const fall =
    d <= VOICE.near
      ? 1
      : d >= VOICE.far
        ? VOICE.least
        : 1 - ((d - VOICE.near) / (VOICE.far - VOICE.near)) * (1 - VOICE.least);
  // At the listener's own place there is no side to hear it from.
  const pan = d < 0.3 ? 0 : -Math.sin(off);
  const behind = d >= 0.3 && Math.cos(off) < 0;
  return {
    pan: +Math.max(-1, Math.min(1, pan)).toFixed(3),
    gain: +(fall * (behind ? VOICE.behind : 1)).toFixed(3),
  };
}



/** How a line made once is played for each voice: the lowest voice this much slower and deeper, the highest this much quicker and higher. */
export const TONE = [0.88, 1.14] as const;
/** The playback rate for a voice's pitch (D170): one recording, many voices. */
export function toneOf(pitch: number): number {
  const [lo, hi] = VOICE.pitch;
  const u = Math.max(0, Math.min(1, (pitch - lo) / (hi - lo)));
  return +(TONE[0] + u * (TONE[1] - TONE[0])).toFixed(3);
}

/**
 * A voice (D183). The owner: "we need a way to make the voices sound more
 * varied when using Chimera." One recording played faster or slower is
 * one voice at different speeds. The engine is a model of a body speaking,
 * and a different body is a different voice: how high it speaks, how fast,
 * how far toward a woman's body or a child's (which shortens what the
 * sound passes through, and so changes its colour, not only its pitch),
 * how rough and how breathy.
 */
export interface VoiceLook {
  name: string;
  /** Hertz. */
  pitch: number;
  /** 0.85 to 1.35. */
  rate: number;
  /** 0 to 1: toward a woman's body, and toward a child's. */
  female: number;
  child: number;
  /** 0 to 1 each. */
  roughness: number;
  breathiness: number;
}
/** Voices to hand: five bodies, from low and rough to small and bright. */
export const LOOKS: Record<"low" | "mid" | "high" | "woman" | "small", VoiceLook> = {
  low: { name: "low", pitch: 102, rate: 1.08, female: 0, child: 0, roughness: 0.16, breathiness: 0 },
  mid: { name: "mid", pitch: 136, rate: 1.16, female: 0, child: 0, roughness: 0.05, breathiness: 0 },
  high: { name: "high", pitch: 172, rate: 1.24, female: 0.4, child: 0, roughness: 0.02, breathiness: 0.05 },
  woman: { name: "woman", pitch: 208, rate: 1.12, female: 1, child: 0, roughness: 0.02, breathiness: 0.12 },
  small: { name: "small", pitch: 252, rate: 1.2, female: 0.7, child: 0.55, roughness: 0, breathiness: 0.06 },
};
/** A voice for a name, the same every time: one of those given, by the name. */
export function lookFor(
  name: string,
  from: readonly VoiceLook[] = Object.values(LOOKS),
): VoiceLook {
  return from[Math.floor(hash(name, 5) * 0.999 * from.length)];
}

/** A line that has waited this long behind the same voice's earlier lines is not said, seconds (D183). */
export const LINE_STALE = 6;

/**
 * A line in parts short enough to be made quickly (D183): its sentences;
 * a long sentence at its commas; never a part over `most` letters, and
 * none of a few letters left alone at an end.
 */
export function partsOf(text: string, most = 90): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const out: string[] = [];
  const add = (piece: string) => {
    const p = piece.trim();
    if (!p) return;
    // A scrap joins what came before it.
    if (out.length && (p.length < 12 || out[out.length - 1].length < 12) && out[out.length - 1].length + p.length < most)
      out[out.length - 1] += " " + p;
    else out.push(p);
  };
  for (const sentence of clean.match(/[^.!?]+[.!?]+["')\]]*|[^.!?]+$/g) ?? [clean]) {
    if (sentence.trim().length <= most) {
      add(sentence);
      continue;
    }
    let part = "";
    for (const clause of sentence.split(/(?<=[,;:])\s+/)) {
      if (part && part.length + clause.length + 1 > most) {
        add(part);
        part = "";
      }
      part += (part ? " " : "") + clause;
      // A clause too long by itself is cut at a word.
      while (part.length > most) {
        const cut = part.lastIndexOf(" ", most);
        add(part.slice(0, cut > 20 ? cut : most));
        part = part.slice(cut > 20 ? cut + 1 : most);
      }
    }
    add(part);
  }
  // A QUICK START (D197): the wait before an agent's first sound is the making of its first part. A long first
  // sentence is begun at its first clause (a comma is a breath anyway), so the first sound comes about that much
  // sooner. Always cut the same way, so a part kept is found again.
  if (out.length && out[0].length > QUICK.over) {
    const first = out[0];
    const m = /[,;:]\s/.exec(first.slice(QUICK.least));
    const cut = m ? QUICK.least + m.index + 1 : -1;
    if (cut > 0 && first.length - cut >= QUICK.least) out.splice(0, 1, first.slice(0, cut).trim(), first.slice(cut).trim());
  }
  return out;
}
/** A first part longer than `over` letters is begun at its first clause, with at least `least` letters either side of the cut. */
export const QUICK = { over: 44, least: 12 } as const;

/** Where a world serves the voice's files: the engine, its dictionary and its audio thread's script. */
export const VOICE_FILES = "/voice/kit/";

/** What the engine's made lines are trimmed and levelled to. */
const MADE = {
  hz: 32000,
  quiet: 0.004,
  pad: 0.03,
  peak: 0.7,
  tail: 0.35,
  /** Changed whenever a line would be made differently: kept lines of another version are not used. */
  version: "chimera-2",
};

/**
 * A line made by CHIMERA, off the clock: as fast or slow as the machine
 * manages, never heard while it is made. Trimmed of the quiet at each end
 * and brought to one loudness, so near and far mean what they should.
 */
export async function makeLine(
  planner: ChimeraPlanner,
  text: string,
  o: VoiceLook,
  /** Where the voice's files are served (`VOICE_FILES` unless said). */
  base: string = VOICE_FILES,
): Promise<Float32Array> {
  const plan = planner.plan(text, {
    pitch: o.pitch,
    rate: o.rate,
    body: { female: o.female, child: o.child },
  });
  const ctx = new OfflineAudioContext(
    1,
    Math.ceil((plan.end + MADE.tail) * MADE.hz),
    MADE.hz,
  );
  await ctx.audioWorklet.addModule(`${base}processor.js`);
  const node = new AudioWorkletNode(ctx, "chimera", {
    numberOfInputs: 0,
    numberOfOutputs: 1,
    outputChannelCount: [1],
    processorOptions: { module: planner.module },
  });
  node.connect(ctx.destination);
  // The engine has the line before the clock starts: else its first words are lost.
  await new Promise<void>((resolve, reject) => {
    const late = setTimeout(
      () => reject(new Error("CHIMERA did not answer while making a line.")),
      10000,
    );
    const end = (e?: Error) => {
      clearTimeout(late);
      if (e) reject(e);
      else resolve();
    };
    node.onprocessorerror = () =>
      end(new Error("CHIMERA audio processor failed."));
    node.port.onmessage = ({ data }) => {
      if (data.type === "ready") {
        node.port.postMessage({
          type: "body",
          body: { female: o.female, child: o.child },
        });
        node.port.postMessage({
          type: "source",
          values: {
            f0: o.pitch,
            roughness: o.roughness,
            breathiness: o.breathiness,
            drift: 2,
          },
        });
        node.port.postMessage({
          type: "schedule",
          ...plan,
          id: 1,
          replace: true,
          lead: 0.03,
        });
      } else if (data.type === "planned") end();
      else if (data.type === "error")
        end(new Error(`CHIMERA: ${data.message}`));
    };
  });
  const made = (await ctx.startRendering()).getChannelData(0);
  node.port.onmessage = null;
  let first = 0,
    last = made.length - 1,
    peak = 0;
  for (let i = 0; i < made.length; i++) peak = Math.max(peak, Math.abs(made[i]));
  if (peak < 1e-4) throw new Error(`CHIMERA made silence for "${text}".`);
  const floor = Math.max(MADE.quiet, peak * 0.02);
  while (first < last && Math.abs(made[first]) < floor) first++;
  while (last > first && Math.abs(made[last]) < floor) last--;
  const pad = Math.round(MADE.pad * MADE.hz);
  first = Math.max(0, first - pad);
  last = Math.min(made.length - 1, last + pad);
  const out = made.slice(first, last + 1);
  const gain = MADE.peak / peak;
  for (let i = 0; i < out.length; i++) out[i] *= gain;
  // No click at either end.
  const fade = Math.min(pad, out.length >> 1);
  for (let i = 0; i < fade; i++) {
    out[i] *= i / fade;
    out[out.length - 1 - i] *= i / fade;
  }
  return out;
}

/**
 * Made lines kept between visits (D173). The owner, a day's reloads after
 * the voices came: "where did the voice barks go?" Every reload threw the
 * made lines away and made all of them again, minutes of work on a busy
 * machine, and a line not made yet is not said. Kept, a reload has them
 * at once, and the engine is not even fetched.
 */
export interface LineStore {
  get(key: string): Promise<Int16Array | undefined>;
  set(key: string, samples: Int16Array): Promise<void>;
}
/** What a made line is kept under: the making's own version, the voice it was made in, and its words. */
export function lineKey(text: string, voice: VoiceLook): string {
  return `${MADE.version}|${voice.pitch}|${voice.rate}|${voice.female}|${voice.child}|${voice.roughness}|${voice.breathiness}|${text}`;
}
/** The rate the made lines are in, hertz. */
export const MADE_HZ = MADE.hz;
/** A made line as it is kept (half the size), and back. */
export function toKept(samples: Float32Array): Int16Array {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++)
    out[i] = Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767);
  return out;
}
export function fromKept(kept: Int16Array): Float32Array {
  const out = new Float32Array(kept.length);
  for (let i = 0; i < kept.length; i++) out[i] = kept[i] / 32767;
  return out;
}
/** The browser's own store for this site (IndexedDB): nothing leaves the machine. Where there is none, nothing is kept. */
/** The most made lines kept in a browser, bytes (D197): about twenty minutes of speech. The longest unused go first. */
export const KEPT_MOST = 60 * 1024 * 1024;

export function linesInBrowser(name = "made-lines", most = KEPT_MOST): LineStore {
  // When each was last used and how large it is, kept beside the lines: what is let go is what was longest unused.
  const used = new Map<string, { at: number; bytes: number }>();
  let total = 0;
  let listed: Promise<void> | null = null;
  const touch = (key: string, bytes: number) => {
    const had = used.get(key);
    total += bytes - (had?.bytes ?? 0);
    used.set(key, { at: Date.now(), bytes });
  };
  let opened: Promise<IDBDatabase | null> | null = null;
  const open = () =>
    (opened ??= new Promise<IDBDatabase | null>((done) => {
      try {
        const r = indexedDB.open(name, 1);
        r.onupgradeneeded = () => r.result.createObjectStore("lines");
        r.onsuccess = () => done(r.result);
        r.onerror = () => done(null);
      } catch {
        done(null);
      }
    }));
  return {
    async get(key) {
      const db = await open();
      if (!db) return undefined;
      return new Promise((done) => {
        const r = db.transaction("lines").objectStore("lines").get(key);
        r.onsuccess = () => {
          const kept = r.result instanceof Int16Array ? r.result : undefined;
          if (kept) touch(key, kept.byteLength);
          done(kept);
        };
        r.onerror = () => done(undefined);
      });
    },
    async set(key, samples) {
      const db = await open();
      if (!db) return;
      // What is there from earlier visits is counted once, by its keys and sizes (an earlier visit's use is not
      // known: those count as the oldest).
      await (listed ??= new Promise<void>((done) => {
        const c = db.transaction("lines").objectStore("lines").openCursor();
        c.onsuccess = () => {
          const cur = c.result;
          if (!cur) return done();
          const k = String(cur.key);
          if (!used.has(k) && cur.value instanceof Int16Array) {
            used.set(k, { at: 0, bytes: cur.value.byteLength });
            total += cur.value.byteLength;
          }
          cur.continue();
        };
        c.onerror = () => done();
      }));
      touch(key, samples.byteLength);
      const gone: string[] = [];
      if (total > most)
        for (const [k, u] of [...used].sort((a, b) => a[1].at - b[1].at)) {
          if (total <= most * 0.9 || k === key) break;
          total -= u.bytes;
          used.delete(k);
          gone.push(k);
        }
      await new Promise<void>((done) => {
        const t = db.transaction("lines", "readwrite");
        t.objectStore("lines").put(samples, key);
        for (const k of gone) t.objectStore("lines").delete(k);
        t.oncomplete = () => done();
        t.onerror = () => done();
        t.onabort = () => done();
      });
    },
  };
}

/** How the made lines stand: how many of them are made, what was played, and why it stopped if it did. */
export interface MadeStatus {
  made: number;
  of: number;
  played: number;
  /** Seconds of speech made, and seconds it took to make. */
  seconds: number;
  took: number;
  /** How many of the made lines were kept from an earlier visit (D173). */
  kept: number;
  /**
   * Whether the browser is letting sound out (D175): "running" when it
   * is; "suspended" while it waits for a press; "none" before any.
   */
  sound: "none" | "running" | "suspended" | "closed";
  /**
   * The loudest the last line was where it leaves for the speakers, 0 to
   * 1 (D175): above nothing, a line really went out. Listened to on the
   * way out, so a check need not take "it was started" for "it sounded".
   */
  out: number;
  failed?: string;
}

/** How long a line waits for the browser to let sound out, ms, before it is shown and not heard. */
export const LET_OUT_MS = 400;
/** Asks a context to let sound out: true if it did within `LET_OUT_MS`. */
function letOut(ctx: AudioContext): Promise<boolean> {
  return new Promise((done) => {
    const late = setTimeout(() => done(ctx.state === "running"), LET_OUT_MS);
    ctx.resume().then(
      () => (clearTimeout(late), done(ctx.state === "running")),
      () => (clearTimeout(late), done(false)),
    );
  });
}

/**
 * CHIMERA as the speaker (D170): the voice engine, in the page, its files
 * served at `base` (`VOICE_FILES`, `/voice/kit/`, unless said).
 *
 * The engine makes a second of speech in most of a second on a desk
 * machine: spoken live beside a 3D world it ran over its time in up to half
 * of its readings (measured, D170), which is heard as breaks in the
 * sound. So every line a fight can call out (`lines`) is made once, off
 * the clock, from when the visitor comes near (`warm`), in the order
 * given, and played back when it is called: at once, and never over its
 * time. One recording serves every fighter: played a little slower and
 * deeper for one, quicker and higher for another (`toneOf`). A line not
 * made yet is not said.
 */
export function chimeraSpeaker(
  lines: readonly string[],
  o: {
    /**
     * The voices its lines are made in (D183): each line in each. A line
     * is said in the voice asked for (`Said.voice`), or until that is
     * made, in another. Left out, one middling voice.
     */
    looks?: readonly VoiceLook[];
    /** Where made lines are kept between visits (D173); left out, they are made again each visit. */
    keep?: LineStore;
    /** Where its files are served: `VOICE_FILES` unless said. */
    base?: string;
    /**
     * Where it is heard (the kit's): a sound context the page already has, and the node its lines go into. In a kit
     * world that is the world's own sounds (`sounds.context`, `sounds.input("effects")`): heard at the visitor's own
     * volume, in the room's echo, through the one limiter, and let out by the press that lets the world's sound out.
     * Left out, a context of its own, straight to the speakers, as the playground's.
     */
    out?: { context: AudioContext; destination: AudioNode };
  } = {},
): Speaker & {
  status(): MadeStatus;
  /** The lines that are made and can be said now. */
  ready(): string[];
  /**
   * Any line, in any voice (D183): what an agent says that no one could
   * list ahead (a bartender's answer, a mind's own words). Made a part at
   * a time just before it is said (a sentence, or a clause of a long one),
   * each part kept for the next time, the next being made while one is
   * said. Done when it has been said; false if it could not be.
   */
  line(
    text: string,
    look: VoiceLook,
    where?: { pan: number; gain: number },
    /** `started` is told when its first sound begins (D197): how long a listener waited is that moment less when it was asked. */
    on?: { started?: () => void },
  ): Promise<boolean>;
  /**
   * Lines an agent is likely to say, made ahead in its voice (D183), one
   * after another behind whatever is being said now: its greeting, its
   * stock answers. Then they are said the moment they are wanted. Needs no
   * press on the page. Those kept from an earlier visit are not made again.
   */
  ahead(texts: readonly string[], look: VoiceLook): void;
  /** One line as it is made in a voice, at `MADE_HZ`: for a check, or a look at a voice before it is used. */
  sample(text: string, look: VoiceLook): Promise<Float32Array>;
} {
  const looks = o.looks?.length ? o.looks : [LOOKS.mid];
  const made = new Map<string, AudioBuffer>();
  const at = (v: number, text: string) => `${v}|${text}`;
  // The page's own context where it is given one (the kit's world sounds), else one of its own, made when wanted.
  let live: AudioContext | null = o.out?.context ?? null;
  const own = !o.out;
  const base = o.base ?? VOICE_FILES;
  let playing: AudioBufferSourceNode | null = null;
  // Every line's part being played, and how many times it was told to stop: a line's later parts aren't played after.
  const sounding = new Set<AudioBufferSourceNode>();
  let hushes = 0;
  let stopped = false;
  const status: MadeStatus = {
    made: 0,
    of: lines.length * looks.length,
    played: 0,
    seconds: 0,
    took: 0,
    kept: 0,
    sound: "none",
    out: 0,
  };
  let tap: AnalyserNode | null = null;
  const listenOut = () => {
    if (!tap) return;
    const samples = new Float32Array(tap.fftSize);
    let peak = 0;
    let n = 0;
    const look = () => {
      if (!tap) return;
      tap.getFloatTimeDomainData(samples);
      for (const v of samples) peak = Math.max(peak, Math.abs(v));
      status.out = peak;
      if (++n < 8) setTimeout(look, 60);
    };
    look();
  };
  // A browser lets sound out only after a press, and by its own rule of
  // when (D175): asked once at the wrong moment, it stayed shut for good
  // and nothing said so. So it is asked again at every press and key, on
  // the page itself, until it is out.
  const unlock = () => {
    if (live && live.state === "suspended") void live.resume().catch(() => {});
  };
  let listening = false;
  const listen = () => {
    if (listening || typeof document === "undefined") return;
    listening = true;
    for (const e of ["pointerdown", "keydown", "touchend"])
      document.addEventListener(e, unlock, true);
  };
  const unlisten = () => {
    if (!listening) return;
    listening = false;
    for (const e of ["pointerdown", "keydown", "touchend"])
      document.removeEventListener(e, unlock, true);
  };
  const buffered = (samples: Float32Array) => {
    const b = new AudioBuffer({
      length: samples.length,
      sampleRate: MADE.hz,
      numberOfChannels: 1,
    });
    b.getChannelData(0).set(samples);
    return b;
  };
  const keep = (v: number, text: string, samples: Float32Array) => {
    made.set(at(v, text), buffered(samples));
    status.made = made.size;
    status.seconds += samples.length / MADE.hz;
  };
  /** Every line in every voice, in the order they are made: each line first in one voice or another, in turn, so all can be said soon; then the rest. */
  const wanted = (): Array<[number, string]> => {
    const out: Array<[number, string]> = [];
    for (let pass = 0; pass < looks.length; pass++)
      lines.forEach((text, i) => out.push([(i + pass) % looks.length, text]));
    return out;
  };
  let planning: Promise<ChimeraPlanner> | null = null;
  const planner = () => (planning ??= loadChimera(base));
  /** The first line made (which proves the engine works here); the rest follow behind it. */
  let first: Promise<void> | null = null;
  const make = (): Promise<void> => {
    if (first) return first;
    if (
      typeof OfflineAudioContext === "undefined" ||
      typeof AudioWorkletNode === "undefined"
    )
      return Promise.reject(
        new Error("CHIMERA needs Web Audio and AudioWorklet, which this browser lacks."),
      );
    stopped = false;
    delete status.failed;
    const mine = (first = (async () => {
      // Those kept from an earlier visit first (D173): at once, and with no engine.
      if (o.keep)
        await Promise.all(
          wanted()
            .filter(([v, t]) => !made.has(at(v, t)))
            .map(async ([v, t]) => {
              const kept = await o.keep!.get(lineKey(t, looks[v])).catch(() => undefined);
              if (kept?.length) {
                keep(v, t, fromKept(kept));
                status.kept++;
              }
            }),
        );
      const todo = wanted().filter(([v, t]) => !made.has(at(v, t)));
      if (!todo.length) return;
      const engine = await planner();
      const started = performance.now();
      void engine;
      const makeAndKeep = async ([v, text]: [number, string]) => {
        const samples = await makeQueued(lineKey(text, looks[v]), text, looks[v], false);
        keep(v, text, samples);
        void o.keep?.set(lineKey(text, looks[v]), toKept(samples)).catch(() => {});
      };
      // The first proves the engine works here; the rest follow behind it.
      if (!made.size) await makeAndKeep(todo.shift()!);
      status.took += (performance.now() - started) / 1000;
      void (async () => {
        for (const one of todo) {
          if (stopped) return;
          const from = performance.now();
          try {
            await makeAndKeep(one);
            status.took += (performance.now() - from) / 1000;
          } catch (e) {
            status.failed = e instanceof Error ? e.message : String(e);
            return;
          }
        }
      })();
    })());
    mine.catch((e: unknown) => {
      status.failed = e instanceof Error ? e.message : String(e);
      // Tried again at the next asking.
      if (first === mine) first = null;
    });
    return mine;
  };
  /**
   * ONE MAKING AT A TIME, AND WHAT IS WAITED FOR FIRST (D197). Lines were made as they were asked for, all at once:
   * a room foreseeing a dozen lines, another room the same, the yard its callouts, and a line someone was waiting to
   * hear, each a making of its own on the one processor: in a check, a line waited half a minute behind lines no one
   * was waiting for. Now every making stands in one line. One is made at a time; a line someone is waiting for goes
   * to the front, and may be made beside the one already begun. A part asked for twice is made once.
   */
  const jobs: Array<{ key: string; urgent: boolean; run: () => void }> = [];
  const inFlight = new Map<string, Promise<Float32Array>>();
  let running = 0;
  const pump = () => {
    while (jobs.length && (running < 1 || (jobs[0].urgent && running < 2))) {
      const job = jobs.shift()!;
      running++;
      job.run();
    }
  };
  const makeQueued = (key: string, text: string, look: VoiceLook, urgent: boolean): Promise<Float32Array> => {
    const had = inFlight.get(key);
    if (had) {
      // Already asked for: if it is waited for now and has not begun, it goes to the front.
      const i = urgent ? jobs.findIndex((j) => j.key === key) : -1;
      if (i >= 0) {
        const [job] = jobs.splice(i, 1);
        job.urgent = true;
        jobs.unshift(job);
        pump();
      }
      return had;
    }
    const mine = new Promise<Float32Array>((done, failed) => {
      const job = {
        key,
        urgent,
        run: () =>
          void planner()
            .then((engine) => makeLine(engine, text, look, base))
            .then(done, failed)
            .finally(() => {
              running--;
              inFlight.delete(key);
              pump();
            }),
      };
      // Behind whatever else is waited for, ahead of everything that is not.
      const first = urgent ? jobs.findIndex((j) => !j.urgent) : -1;
      if (first >= 0) jobs.splice(first, 0, job);
      else jobs.push(job);
    });
    inFlight.set(key, mine);
    pump();
    return mine;
  };
  /** The parts of lines agents have said, by voice and words, for the next time. */
  const said = new Map<string, AudioBuffer>();
  const talking = new Map<string, Promise<void>>();
  const play = (
    buffer: AudioBuffer,
    how: { pan: number; gain: number },
    tone = 1,
    alone = true,
  ): Promise<void> => {
    const ctx = live;
    if (!ctx) return Promise.resolve();
    // Not let out yet: nothing would be heard, and its end never told.
    if (ctx.state !== "running") {
      void ctx.resume().catch(() => {});
      return Promise.resolve();
    }
    if (alone) playing?.stop();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = tone;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-1, Math.min(1, how.pan));
    const level = ctx.createGain();
    level.gain.value = Math.max(0, Math.min(1, how.gain));
    source.connect(pan).connect(level).connect(o.out?.destination ?? ctx.destination);
    // Listened to where it leaves.
    if (!tap || tap.context !== ctx) {
      tap = ctx.createAnalyser();
      tap.fftSize = 2048;
    }
    level.connect(tap);
    status.out = 0;
    if (alone) playing = source;
    sounding.add(source);
    status.played++;
    listenOut();
    return new Promise<void>((resolve) => {
      source.onended = () => {
        if (playing === source) playing = null;
        sounding.delete(source);
        resolve();
      };
      source.start();
    });
  };
  return {
    warm() {
      void make().catch(() => {});
    },
    async prepare() {
      if (typeof AudioContext === "undefined")
        throw new Error("This browser has no Web Audio.");
      live ??= new AudioContext();
      const ctx = live;
      if (own) listen();
      // Asked now, and at every press after (`unlock`). Not waited for: a
      // browser that is not ready to say yes never answers, and waiting on
      // it left the voices "loading" for good (D175).
      void ctx.resume().catch(() => {});
      await make();
    },
    say(text, how) {
      // In the voice asked for; until that is made, in whichever has it.
      const v = (((how.voice ?? 0) % looks.length) + looks.length) % looks.length;
      let buffer = made.get(at(v, text));
      for (let k = 1; !buffer && k < looks.length; k++)
        buffer = made.get(at((v + k) % looks.length, text));
      if (!buffer || !live) return Promise.resolve();
      // With voices of its own a fighter's is only shaded faster or slower; with one voice for all, that is all that tells them apart.
      const tone =
        looks.length > 1
          ? +(0.96 + ((toneOf(how.pitch) - TONE[0]) / (TONE[1] - TONE[0])) * 0.08).toFixed(3)
          : toneOf(how.pitch);
      return play(buffer, how, tone);
    },
    line(text, look, where = { pan: 0, gain: 1 }, on = {}) {
      const parts = partsOf(text);
      if (!parts.length || typeof AudioContext === "undefined") return Promise.resolve(false);
      // An agent may speak before anything asked this speaker to make ready.
      if (!live) {
        live = new AudioContext();
        listen();
      }
      // Not let out yet: asked for, and waited for a moment (`LET_OUT_MS`), never longer (D175: a browser not ready
      // to say yes never answers). In the kit the line follows a press (using the character), which lets it out.
      const ctx = live;
      const heard = ctx.state === "running" ? Promise.resolve(true) : letOut(ctx);
      const key = (part: string) => lineKey(part, look);
      // Each part is begun as soon as the one before is: made while that one is said.
      const get = async (part: string): Promise<AudioBuffer | null> => {
        const had = said.get(key(part));
        if (had) return had;
        const kept = await o.keep?.get(key(part)).catch(() => undefined);
        if (kept?.length) {
          const b = buffered(fromKept(kept));
          said.set(key(part), b);
          return b;
        }
        try {
          // Someone is waiting to hear this: it goes to the front of what is being made.
          const samples = await makeQueued(key(part), part, look, true);
          void o.keep?.set(key(part), toKept(samples)).catch(() => {});
          const b = buffered(samples);
          said.set(key(part), b);
          return b;
        } catch (e) {
          status.failed = e instanceof Error ? e.message : String(e);
          return null;
        }
      };
      let ok = true;
      let begun = false;
      let next = get(parts[0]);
      // Each voice waits for its own last line, not for another's.
      const before = talking.get(look.name) ?? Promise.resolve();
      const asked = performance.now();
      const hush = hushes;
      const mine = before.then(async () => {
        // Kept waiting too long behind what the same voice was still saying: it is let go, not said late
        // (it has been shown; what is said should be what is happening). Nor where sound isn't let out.
        if (performance.now() - asked > LINE_STALE * 1000 || !(await heard)) {
          ok = false;
          return;
        }
        for (let n = 0; n < parts.length; n++) {
          const buffer = await next;
          // Told to stop (the conversation closed, the next line came): the rest isn't said.
          if (hush !== hushes) {
            ok = false;
            return;
          }
          if (n + 1 < parts.length) next = get(parts[n + 1]);
          if (!buffer) {
            ok = false;
            continue;
          }
          if (n === 0 || !begun) {
            begun = true;
            on.started?.();
          }
          await play(buffer, where, 1, false);
        }
      });
      talking.set(look.name, mine.catch(() => {}));
      return mine.then(() => ok);
    },
    stop() {
      hushes++;
      playing?.stop();
      for (const s of [...sounding]) s.stop();
    },
    async dispose() {
      stopped = true;
      // Nothing that had not begun is made now.
      jobs.length = 0;
      unlisten();
      hushes++;
      playing?.stop();
      for (const s of [...sounding]) s.stop();
      // A context the page lent it stays the page's.
      if (own) await live?.close();
      live = own ? null : live;
      first = null;
    },
    status: () => ({
      ...status,
      sound: live ? (live.state as MadeStatus["sound"]) : "none",
    }),
    ahead(texts, look) {
      const parts = [...new Set(texts.flatMap((t) => partsOf(t)))];
      void (async () => {
        for (const part of parts) {
          if (stopped) return;
          const key = lineKey(part, look);
          if (said.has(key)) continue;
          try {
            const kept = await o.keep?.get(key).catch(() => undefined);
            if (kept?.length) {
              said.set(key, buffered(fromKept(kept)));
              continue;
            }
            if (said.has(key)) continue;
            // In its turn, behind whatever is waited for.
            const samples = await makeQueued(key, part, look, false);
            void o.keep?.set(key, toKept(samples)).catch(() => {});
            said.set(key, buffered(samples));
          } catch {
            // Not made ahead: it is made when it is said, or the agent beeps.
            return;
          }
        }
      })();
    },
    sample: async (text, look) => makeLine(await planner(), text, look, base),
    ready: () => [...new Set([...made.keys()].map((k) => k.slice(k.indexOf("|") + 1)))],
  };
}
