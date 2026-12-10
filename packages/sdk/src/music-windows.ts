/**
 * A performer's part held as small as it came, and decoded a window at a time as it is due (the performance session's
 * finding: the Cathedral held 2.95 GB of decoded parts, 72.6 MB a part of its longest carol, where a phone's or a
 * headset's browser would close the tab).
 *
 * - **Served made** (`music-served.ts`), or kept as served: the WebM file as checked, about 2.4 MB for six minutes. Each
 *   window is one of its clusters (five seconds; `madePartWindow`), decoded on its own by the browser's own
 *   `decodeAudioData` with the end of the cluster before it as pre-roll, which decodes sample for sample as the whole file
 *   does there (Chrome, Firefox, WebKit). Played from the cluster's first sample to the next cluster's, so windows meet at
 *   one sample. The first window, at the file's own start, is lined up with the second where a browser trims the codec's
 *   delay there otherwise than inside a file (Chrome: 24 samples, NSWP-18).
 * - **Made on this device**: Opus through the browser's WebCodecs where it has an encoder, written as the same WebM and
 *   held the same way; else 16-bit at its own rate (48 kHz), 96 kB a second, decoded a window at a time.
 * - **Handed in as samples** (`Choir.useSamples`): held as given, the caller's own copy, a window at a time from it.
 *
 * A player (`Choir`) asks for a window shortly before it is due, plays it, and lets it go once played: what is held
 * decoded is a few windows, whatever the work's length. Windows are decoded at 48 kHz, the parts' own rate; in a context
 * at another rate each source resamples, started a moment early and muted until its first sample (`EARLY_S`), so its
 * resampler has settled where it meets the window before.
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
  /** How much later than its place it is played, in seconds: the first window, where it decodes early (Chrome). */
  late?: number;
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
  /** Window `i`'s samples at `rate` (`WINDOW_RATE` for a player; a part held as samples gives its own), and where in them it begins. */
  decode(i: number, rate: number): Promise<DecodedWindow>;
  /** Told each time more of it has come; returns how to stop being told. */
  listen(told: () => void): () => void;
  /** Its first window decoded now and kept while it is held, so it starts at once when its work begins. */
  prime?(): void;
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
  /** Its first window, decoded at `WINDOW_RATE` and lined up, kept while the part is held (`prime`). */
  private primed: Promise<DecodedWindow> | null = null;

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

  /**
   * Its first window decoded now and kept while the part is held (about 1 MB), so a work begins as soon as it is asked
   * to, every part's first window ready, as when parts were held decoded whole. Once its first two clusters are here.
   */
  prime(): void {
    if (this.primed || this.index.clusters.length < (this.all ? 1 : 2)) return;
    const primed = this.decode(0, WINDOW_RATE);
    this.primed = primed;
    primed.catch(() => {
      if (this.primed === primed) this.primed = null;
    });
  }

  async decode(i: number, rate: number): Promise<DecodedWindow> {
    if (i === 0 && rate === WINDOW_RATE && this.primed) return this.primed;
    const got = this.decodeAsIs(i, rate);
    if (i !== 0 || this.index.clusters.length < 2) return got;
    // The first window decodes from the file's own start, where a browser may trim the codec's delay otherwise than
    // inside it (Chrome, 24 samples early): lined up with the second window's pre-roll, which decodes as the rest do.
    // Only that pre-roll and a moment after it are decoded for this (1.1 s), beside the first, so it comes no later.
    const short = madePartWindow(this.file, this.index, 1, { preMs: WINDOW_PRE_MS, postMs: 0, ownMs: WINDOW_POST_MS });
    const second = short ? decodeAt(short.bytes.buffer as ArrayBuffer, rate).then((buffer): DecodedWindow => ({ buffer, skip: short.skip }), () => null) : Promise.resolve(null);
    const [first, d] = await Promise.all([got, second]);
    const late = d ? lineUp(first, d, (this.index.clusters[1]!.ms - this.index.clusters[0]!.ms) / 1000) : 0;
    if (late > 0) return { ...first, late };
    if (late < 0) return { ...first, skip: first.skip - late };
    return first;
  }

  /** Window `i` decoded as it is, the first not lined up with the second: to see that a browser decodes windows at all. */
  async decodeAsIs(i: number, rate: number): Promise<DecodedWindow> {
    const w = madePartWindow(this.file, this.index, i, { preMs: WINDOW_PRE_MS, postMs: WINDOW_POST_MS });
    if (!w) throw new Error("not a made part");
    return { buffer: await decodeAt(w.bytes.buffer as ArrayBuffer, rate), skip: w.skip };
  }
}

/** How far the first window is lined up with, against, in samples either way. */
const LINE_UP_SAMPLES = 64;

/**
 * How much later the first window should play than its place, in seconds (less than 0: earlier), to meet the second at
 * one sample: the shift within `LINE_UP_SAMPLES` at which the loudest tenth of a second of the half second before the
 * second begins (at `join`) is in the first as in the second's own pre-roll (settled by then). 0 where none is (a part
 * too short, silent there, or nothing alike).
 */
function lineUp(first: DecodedWindow, second: DecodedWindow, join: number): number {
  const rate = first.buffer.sampleRate;
  if (second.buffer.sampleRate !== rate || second.skip < 0.5) return 0;
  const a = first.buffer.getChannelData(0);
  const b = second.buffer.getChannelData(0);
  const n = Math.round(0.1 * rate);
  let back = 0.5;
  let loud = 0;
  for (const s of [0.5, 0.4, 0.3, 0.2, 0.1]) {
    const from = Math.round((second.skip - s) * rate);
    let l = 0;
    for (let i = 0; i < n && from + i < b.length; i++) l = Math.max(l, Math.abs(b[from + i]!));
    if (l > loud) {
      loud = l;
      back = s;
    }
  }
  const at = Math.round((join - back + first.skip) * rate);
  const from = Math.round((second.skip - back) * rate);
  if (at - LINE_UP_SAMPLES < 0 || at + LINE_UP_SAMPLES + n > a.length || from + n > b.length) return 0;
  let best = Number.POSITIVE_INFINITY;
  let shift = 0;
  for (let off = -LINE_UP_SAMPLES; off <= LINE_UP_SAMPLES && best > 0; off++) {
    let d = 0;
    for (let i = 0; i < n && d < best; i++) d = Math.max(d, Math.abs(a[at + off + i]! - b[from + i]!));
    if (d < best || (d === best && Math.abs(off) < Math.abs(shift))) {
      best = d;
      shift = off;
    }
  }
  // Only where it is the same music, sample for sample: silence, or another decoder's rounding, says nothing.
  if (loud < 1e-3 || best > loud * 1e-3) return 0;
  return -shift / rate;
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
/** The rate windows are decoded at: the made parts' own, whatever the context's. */
export const WINDOW_RATE = 48000;
/**
 * In a context at another rate, how early each window's source starts, muted until the window's first sample, and how
 * long it runs on, muted, past its last: a source's resampler takes some music to settle, and so meets the window
 * before at one sample (measured in Chrome, Firefox and WebKit at 44.1 kHz: started at its first sample, 0.11 apart
 * there; a moment early, no more than anywhere else in the part).
 */
export const EARLY_S = 0.05;
const RUN_ON_S = 0.02;

/** A part sounding: its own fade (for a hand-over), its windows placed on the clock and those being decoded. */
interface Sounding {
  part: HeldPart;
  fade: GainNode;
  /** Each window placed: its source, its gate (at another rate), what decoded (to place it again: `moveTo`), and until when it plays. */
  windows: Map<number, { source: AudioBufferSourceNode; gate: GainNode | null; d: DecodedWindow; last: number }>;
  decoding: Set<number>;
  /** On the audio clock: from when it plays (a part handed over plays from the moment it takes over), and until when. */
  from: number;
  until: number;
}

/** How long a part moved on the clock (`moveTo`) dips, either side of the moment it jumps, in seconds: no click there. */
export const MOVE_DIP_S = 0.004;

/**
 * One performer's part played into `out` from `startAt` (the audio clock's time at the work's second 0, on a sample of
 * it), a window at a time: each decoded up to `PLAY_AHEAD_S` before it is due (`look`, asked again and again), placed
 * on the clock from its first sample to the next window's, so windows meet at one sample, and let go once played.
 */
export class PartPlayer {
  private readonly ctx: BaseAudioContext;
  private readonly out: AudioNode;
  private origin: number;
  private now: Sounding | null = null;

  constructor(ctx: BaseAudioContext, out: AudioNode, startAt: number) {
    this.ctx = ctx;
    this.out = out;
    this.origin = startAt;
  }

  /** The audio clock's time at the work's second 0. */
  get startAt(): number {
    return this.origin;
  }

  /**
   * Plays on from a new `startAt` (a part kept to a timeline it has slipped from: `InStep`): from a moment
   * `SWITCH_AHEAD_S` ahead, past this render's audio, every window placed is placed again on the new clock from what it
   * decoded (nothing waits on a decode), dipping for `MOVE_DIP_S` either side so the jump makes no click. Moved later, a
   * little of the music is heard again (from each window's pre-roll); moved earlier, a little is left out. Returns that
   * moment on the clock, or null when nothing sounds.
   */
  moveTo(startAt: number): number | null {
    this.origin = startAt;
    const sd = this.now;
    if (!sd) return null;
    const { ctx } = this;
    const cut = Math.max(ctx.currentTime + SWITCH_AHEAD_S, sd.from);
    if (cut >= sd.until) return null;
    const again: [number, DecodedWindow][] = [];
    for (const [i, w] of sd.windows) {
      if (w.last <= cut) continue;
      try {
        w.source.stop(cut);
      } catch {
        /* never started */
      }
      sd.windows.delete(i);
      again.push([i, w.d]);
    }
    sd.from = cut;
    const g = sd.fade.gain;
    g.setValueAtTime(1, Math.max(ctx.currentTime, cut - MOVE_DIP_S));
    g.linearRampToValueAtTime(0, cut);
    g.linearRampToValueAtTime(1, cut + MOVE_DIP_S);
    // A window's music just before its first sample is in its pre-roll: moved later, where none of them spans the moment,
    // the first to start after it is begun there from its pre-roll, so there is no silence between.
    const firstOf = (i: number, d: DecodedWindow) => startAt + sd.part.windows[i]!.start + (d.late ?? 0);
    const spans = again.some(([i, d]) => firstOf(i, d) <= cut);
    const fill = spans ? -1 : again.reduce((b, [i, d]) => (b < 0 || firstOf(i, d) < firstOf(b, again.find(([j]) => j === b)![1]) ? i : b), -1);
    for (const [i, d] of again) this.place(sd, i, d, i === fill);
    // Moved earlier, the window now due may not have been decoded yet.
    void this.look();
    return cut;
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
        sd.part.decode(i, WINDOW_RATE).then(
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
  private place(sd: Sounding, i: number, d: DecodedWindow, fill = false): void {
    const { ctx, startAt } = this;
    const w = sd.part.windows[i]!;
    const rate = d.buffer.sampleRate;
    // At the context's own rate, on its samples: a start between two samples is interpolated, a little off the window's own.
    const on = rate === ctx.sampleRate ? (t: number) => Math.round(t * rate) / rate : (t: number) => t;
    const first = on(startAt + w.start + (d.late ?? 0));
    const toEnd = w.end === null && sd.until === Number.POSITIVE_INFINITY;
    const last = Math.min(sd.until, w.end === null ? first + (d.buffer.length - Math.round(d.skip * rate)) / rate : on(startAt + w.end));
    const soonest = ctx.currentTime + 0.01;
    let begin = Math.max(first, sd.from, soonest);
    // Placed again after a move (`moveTo`): a window now starting just after the moment begins at it, from its pre-roll.
    if (fill && first > sd.from && first - sd.from <= d.skip && i > 0) begin = Math.max(sd.from, soonest);
    if (begin >= last) return;
    const from = d.skip + (begin - first);
    const source = ctx.createBufferSource();
    source.buffer = d.buffer;
    // At the context's own rate a window starts and stops on its samples. At another, its source starts a moment early
    // and runs on a moment, muted outside the window.
    let gate: GainNode | null = null;
    let early = 0;
    let runOn = 0;
    if (rate !== ctx.sampleRate) {
      early = Math.max(0, Math.min(EARLY_S, from, begin - soonest));
      runOn = toEnd ? 0 : RUN_ON_S;
      gate = ctx.createGain();
      gate.gain.value = 0;
      gate.gain.setValueAtTime(1, begin);
      if (!toEnd) gate.gain.setValueAtTime(0, last);
      source.connect(gate);
      gate.connect(sd.fade);
    } else source.connect(sd.fade);
    // The last window plays to the end of what decoded; every other to the next one's first sample, stopped at the very
    // time the next starts at (a duration would be counted in the buffer's samples, and can round a sample apart).
    source.start(begin - early, from - early);
    if (!toEnd) source.stop(last + runOn);
    sd.windows.set(i, { source, gate, d, last });
    source.onended = () => {
      source.disconnect();
      gate?.disconnect();
      if (sd.windows.get(i)?.source === source) sd.windows.delete(i);
    };
  }

  /** A part's windows stopped at `at` on the clock (at once, if left out), its fade let go after. */
  private end(sd: Sounding, at?: number): void {
    const now = this.ctx.currentTime;
    sd.until = Math.min(sd.until, at ?? now);
    for (const [i, { source, gate }] of sd.windows) {
      try {
        source.stop(at ?? now);
      } catch {
        /* never started */
      }
      if (at === undefined) {
        source.disconnect();
        gate?.disconnect();
        sd.windows.delete(i);
      }
    }
    if (at === undefined) sd.fade.disconnect();
    else setTimeout(() => sd.fade.disconnect(), (Math.max(0, at - now) + 0.25) * 1000);
  }
}
