/**
 * A performer's part held as small as it came, and decoded a window at a time as it is due (the performance session's
 * finding: the Cathedral held 2.95 GB of decoded parts, 72.6 MB a part of its longest carol, where a phone's or a
 * headset's browser would close the tab).
 *
 * - **Served made** (`music-served.ts`), or kept as served: the WebM file as checked, about 2.4 MB for six minutes. Each
 *   window is one of its clusters (five seconds; `madePartWindow`), decoded on its own by the browser's own
 *   `decodeAudioData` with the end of the cluster before it as pre-roll, which decodes sample for sample as the whole file
 *   does there. Played from the cluster's first sample to the next cluster's, so windows meet at one sample.
 * - **Made on this device**: Opus through the browser's WebCodecs where it has an encoder, written as the same WebM and
 *   held the same way; else 16-bit at its own rate (48 kHz), 96 kB a second, decoded a window at a time.
 * - **Handed in as samples** (`Choir.useSamples`): held as given, the caller's own copy, a window at a time from it.
 *
 * A player (`Choir`) asks for a window shortly before it is due, plays it, and lets it go once played: what is held
 * decoded is a few windows, whatever the work's length.
 */
import { madePartIndex, madePartWindow, webmOpus, type MadePartIndex } from "@nswp/core";
import { canOpus, compress, type Kept } from "./music-keep.js";

/** A window's pre-roll: the end of the cluster before it, decoded and not played, so the decoder has settled. */
export const WINDOW_PRE_MS = 1000;
/** The start of the cluster after it, decoded and not played: the codec's own delay ends a decode short of its last packet. */
export const WINDOW_POST_MS = 100;
/** A part handed in as samples is played this long a window. */
export const SAMPLES_WINDOW_S = 5;

/** One window of a part: from its first sample to its last, in seconds from the work's second 0 (null: to its end). */
export interface PartWindow {
  start: number;
  end: number | null;
}

/** A window decoded: its samples, and where the window begins in them, in seconds. */
export interface DecodedWindow {
  buffer: AudioBuffer;
  skip: number;
}

/** A part as a player holds it. */
export interface HeldPart {
  /** How it is held: as served (WebM), as 16-bit samples, or as float samples handed in. */
  readonly form: "webm" | "pcm16" | "float";
  /** Whether all of it is here. */
  readonly whole: boolean;
  /** The bytes it holds. */
  readonly bytes: number;
  /** Its windows that can be played now, in order: each one whose end is known, and the last once it is whole. */
  readonly windows: readonly PartWindow[];
  /** Window `i`'s samples at `rate` (the player's own), and where in them it begins. */
  decode(i: number, rate: number): Promise<DecodedWindow>;
  /** Told each time more of it has come; returns how to stop being told. */
  listen(told: () => void): () => void;
}

/** Hands a performer its part (`Choir.usePart`): `makeParts` and `fetchServedParts` give each one this way. */
export interface PartTaker {
  usePart(performer: string, part: HeldPart): boolean;
}

const Offline = (): typeof OfflineAudioContext => {
  const O = globalThis.OfflineAudioContext ?? (globalThis as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  if (!O) throw new Error("no Web Audio here");
  return O;
};

/** Bytes to samples by the browser's own decoder, at `rate`. */
export async function decodeAt(bytes: ArrayBuffer, rate: number): Promise<AudioBuffer> {
  const ctx = new (Offline())(1, 1, rate);
  return new Promise<AudioBuffer>((ok, no) => {
    const p = ctx.decodeAudioData(bytes, ok, no);
    if (p && typeof (p as Promise<AudioBuffer>).then === "function") (p as Promise<AudioBuffer>).then(ok, no);
  });
}

/** A buffer of `length` samples at `rate`, made without a context of its own. */
function bufferOf(length: number, rate: number): AudioBuffer {
  if (typeof AudioBuffer === "function") {
    try {
      return new AudioBuffer({ length: Math.max(1, length), sampleRate: rate, numberOfChannels: 1 });
    } catch {
      /* an older browser: made by a context below */
    }
  }
  return new (Offline())(1, 1, rate).createBuffer(1, Math.max(1, length), rate);
}

abstract class Held implements HeldPart {
  abstract readonly form: HeldPart["form"];
  abstract readonly whole: boolean;
  abstract readonly bytes: number;
  abstract readonly windows: readonly PartWindow[];
  abstract decode(i: number, rate: number): Promise<DecodedWindow>;
  private readonly told = new Set<() => void>();
  listen(told: () => void): () => void {
    this.told.add(told);
    return () => this.told.delete(told);
  }
  protected grew(): void {
    for (const t of [...this.told]) t();
  }
}

/** A made part's WebM, as served (or kept as served, or made here as Opus): its file so far, a cluster a window. */
export class WebmPart extends Held {
  readonly form = "webm" as const;
  private index: MadePartIndex;
  private upTo: number;
  private all: boolean;
  private playable: PartWindow[] = [];

  private readonly file: Uint8Array;

  /** `file` holds the whole part's bytes (those past `upTo` not yet come); throws where it isn't a made part. */
  constructor(file: Uint8Array, upTo = file.length, whole = upTo === file.length) {
    super();
    this.file = file;
    const index = madePartIndex(file.subarray(0, upTo));
    if (!index) throw new Error("not a made part");
    this.index = index;
    this.upTo = upTo;
    this.all = whole;
    this.place();
  }

  get whole(): boolean {
    return this.all;
  }
  get bytes(): number {
    return this.file.byteLength;
  }
  get windows(): readonly PartWindow[] {
    return this.playable;
  }
  /** Its bytes so far as a file a browser decodes whole (the start of it, or all). */
  get soFar(): Uint8Array {
    return this.file.subarray(0, this.upTo);
  }

  /** More of it has come: its bytes now checked to `upTo` (where a piece ends), and whether that is all. */
  grow(upTo: number, whole = upTo === this.file.length): void {
    if (upTo < this.upTo || (upTo === this.upTo && whole === this.all)) return;
    const index = madePartIndex(this.file.subarray(0, upTo));
    if (!index) throw new Error("not a made part");
    this.index = index;
    this.upTo = upTo;
    this.all = whole;
    this.place();
    this.grew();
  }

  private place(): void {
    const c = this.index.clusters;
    const n = this.all ? c.length : c.length - 1;
    this.playable = Array.from({ length: Math.max(0, n) }, (_, i) => ({ start: c[i]!.ms / 1000, end: c[i + 1] ? c[i + 1]!.ms / 1000 : null }));
  }

  async decode(i: number, rate: number): Promise<DecodedWindow> {
    const w = madePartWindow(this.file, this.index, i, { preMs: WINDOW_PRE_MS, postMs: WINDOW_POST_MS });
    if (!w) throw new Error("not a made part");
    return { buffer: await decodeAt(w.bytes.buffer as ArrayBuffer, rate), skip: w.skip };
  }
}

/** A part as samples, a window at a time: 16-bit (made here with no Opus encoder) or float as handed in. */
export class SamplesPart extends Held {
  readonly whole = true;
  readonly windows: readonly PartWindow[];
  readonly form: "pcm16" | "float";
  readonly rate: number;
  private readonly samples: Float32Array | Int16Array;

  constructor(samples: Float32Array | Int16Array, rate: number) {
    super();
    this.samples = samples;
    this.rate = rate;
    this.form = samples instanceof Int16Array ? "pcm16" : "float";
    const seconds = samples.length / rate;
    const n = Math.max(1, Math.ceil(seconds / SAMPLES_WINDOW_S));
    this.windows = Array.from({ length: n }, (_, i) => ({ start: i * SAMPLES_WINDOW_S, end: i === n - 1 ? null : (i + 1) * SAMPLES_WINDOW_S }));
  }

  get bytes(): number {
    return this.samples.byteLength;
  }

  /** At its own rate whatever `rate` is asked (a buffer plays at any rate), from a little before the window to a little after. */
  async decode(i: number): Promise<DecodedWindow> {
    const w = this.windows[i];
    if (!w) throw new Error("no such window");
    const margin = Math.round((WINDOW_POST_MS / 1000) * this.rate);
    const first = Math.max(0, Math.round(w.start * this.rate) - margin);
    const last = Math.min(this.samples.length, (w.end === null ? this.samples.length : Math.round(w.end * this.rate)) + margin);
    const buffer = bufferOf(last - first, this.rate);
    const out = buffer.getChannelData(0);
    const s = this.samples;
    if (s instanceof Int16Array) for (let k = first; k < last; k++) out[k - first] = s[k]! / 32767;
    else out.set(s.subarray(first, last));
    return { buffer, skip: w.start - first / this.rate };
  }
}

/** A kept part, held: Opus written as WebM, WebM as it is, 16-bit as it is. */
export function heldFromKept(k: Kept): HeldPart {
  if (k.codec === "webm") return new WebmPart(new Uint8Array(k.data));
  if (k.codec === "pcm16") return new SamplesPart(new Int16Array(k.data), k.rate);
  const file = webmOpus({
    head: k.description ? new Uint8Array(k.description) : null,
    channels: 1,
    rate: k.rate,
    frames: k.frames,
    packets: k.chunks.map((c) => ({ timestamp: c.t, data: new Uint8Array(c.data) })),
  });
  return new WebmPart(file);
}

/**
 * A part made on this device, held small: as Opus in WebM where this browser can encode it (`kept` is what to keep of
 * it), else as 16-bit at its own rate (and kept as `compress` keeps it).
 */
export async function holdMade(samples: Float32Array, rate: number): Promise<{ held: HeldPart; kept: Kept }> {
  if (await canOpus(rate)) {
    const kept = await compress(samples, rate);
    if (kept.codec === "opus") return { held: heldFromKept(kept), kept };
  }
  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) pcm[i] = Math.round(Math.max(-1, Math.min(1, samples[i]!)) * 32767);
  return { held: new SamplesPart(pcm, rate), kept: await compress(samples, rate) };
}

/** How far ahead of the music a part's windows are decoded and placed on the clock, in seconds. */
export const PLAY_AHEAD_S = 4;
/** How far ahead a part handed over to another switches, in seconds: past this render's audio, so both are scheduled. */
export const SWITCH_AHEAD_S = 0.1;
/** How long the one fades into the other there (a part made here in a served one's place is another rendering of it). */
export const SWITCH_FADE_S = 0.02;

/** A part sounding: its own fade (for a hand-over), its windows placed on the clock and those being decoded. */
interface Sounding {
  part: HeldPart;
  fade: GainNode;
  windows: Map<number, AudioBufferSourceNode>;
  decoding: Set<number>;
  /** On the audio clock: from when it plays (a part handed over plays from the moment it takes over), and until when. */
  from: number;
  until: number;
}

/**
 * One performer's part played into `out` from `startAt` (the audio clock's time at the work's second 0, on a sample of
 * it), a window at a time: each decoded up to `PLAY_AHEAD_S` before it is due (`look`, asked again and again), placed
 * on the clock from its first sample to the next window's, so windows meet at one sample, and let go once played.
 */
export class PartPlayer {
  private readonly ctx: BaseAudioContext;
  private readonly out: AudioNode;
  readonly startAt: number;
  private now: Sounding | null = null;

  constructor(ctx: BaseAudioContext, out: AudioNode, startAt: number) {
    this.ctx = ctx;
    this.out = out;
    this.startAt = startAt;
  }

  /** The part it plays now. */
  get part(): HeldPart | null {
    return this.now?.part ?? null;
  }

  /** Windows decoded and held now (placed on the clock, not yet played). */
  get held(): number {
    return this.now?.windows.size ?? 0;
  }

  /**
   * Plays `part`. Given the part it plays, it looks ahead again (more of it may have come); another takes over at one
   * moment a little ahead, at the same sample, each fading over `SWITCH_FADE_S`.
   */
  play(part: HeldPart): Promise<void> {
    if (this.now?.part === part) return this.look();
    const { ctx } = this;
    const was = this.now;
    const at = was ? ctx.currentTime + SWITCH_AHEAD_S : Number.NEGATIVE_INFINITY;
    const fade = ctx.createGain();
    if (was) {
      was.fade.gain.setValueAtTime(1, at);
      was.fade.gain.linearRampToValueAtTime(0, at + SWITCH_FADE_S);
      this.end(was, at + SWITCH_FADE_S);
      fade.gain.setValueAtTime(0, at);
      fade.gain.linearRampToValueAtTime(1, at + SWITCH_FADE_S);
    }
    fade.connect(this.out);
    this.now = { part, fade, windows: new Map(), decoding: new Set(), from: at, until: Number.POSITIVE_INFINITY };
    return this.look();
  }

  /** Stops at once, letting every window go. */
  stop(): void {
    if (this.now) this.end(this.now);
    this.now = null;
  }

  /** Its next windows, from where the music is to `PLAY_AHEAD_S` ahead, each decoded and placed on the clock. */
  async look(): Promise<void> {
    const sd = this.now;
    if (!sd) return;
    const { ctx, startAt } = this;
    const now = Math.max(ctx.currentTime, sd.from);
    const ahead = now - startAt + PLAY_AHEAD_S;
    const asked: Promise<void>[] = [];
    sd.part.windows.forEach((w, i) => {
      if (w.start > ahead || sd.windows.has(i) || sd.decoding.has(i)) return;
      if (w.end !== null && startAt + w.end <= now) return;
      sd.decoding.add(i);
      asked.push(
        sd.part.decode(i, ctx.sampleRate).then(
          (d) => {
            sd.decoding.delete(i);
            if (this.now === sd) this.place(sd, i, d);
          },
          () => {
            sd.decoding.delete(i);
          },
        ),
      );
    });
    await Promise.all(asked);
  }

  /**
   * A window decoded, placed on the clock: from its first sample to the next window's (the last: to the end of what
   * decoded). Where it comes late (decoded after its time), the rest of it from now on, still on the music's clock.
   */
  private place(sd: Sounding, i: number, d: DecodedWindow): void {
    const { ctx, startAt } = this;
    const w = sd.part.windows[i]!;
    const rate = d.buffer.sampleRate;
    const first = startAt + w.start;
    const last = Math.min(sd.until, w.end === null ? first + (d.buffer.length - Math.round(d.skip * rate)) / rate : startAt + w.end);
    const begin = Math.max(first, sd.from, ctx.currentTime + 0.01);
    if (begin >= last) return;
    const source = ctx.createBufferSource();
    source.buffer = d.buffer;
    source.connect(sd.fade);
    // The last window plays to the end of what decoded; every other to the next one's first sample.
    if (w.end === null && sd.until === Number.POSITIVE_INFINITY) source.start(begin, d.skip + (begin - first));
    else source.start(begin, d.skip + (begin - first), last - begin);
    sd.windows.set(i, source);
    source.onended = () => {
      source.disconnect();
      if (sd.windows.get(i) === source) sd.windows.delete(i);
    };
  }

  /** A part's windows stopped at `at` on the clock (at once, if left out), its fade let go after. */
  private end(sd: Sounding, at?: number): void {
    const now = this.ctx.currentTime;
    sd.until = Math.min(sd.until, at ?? now);
    for (const [i, source] of sd.windows) {
      try {
        source.stop(at ?? now);
      } catch {
        /* never started */
      }
      if (at === undefined) {
        source.disconnect();
        sd.windows.delete(i);
      }
    }
    if (at === undefined) sd.fade.disconnect();
    else setTimeout(() => sd.fade.disconnect(), (Math.max(0, at - now) + 0.25) * 1000);
  }
}
