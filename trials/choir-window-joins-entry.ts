// The page of trials/choir-window-joins.mjs: each served part of a work played as the kit's Choir plays it, a window at a
// time (`PartPlayer`, `WebmPart`: music-windows.ts), rendered offline at a context's rate, and compared sample for sample
// with the same part decoded whole and played by one source (as the kit played it before). The player is driven by a
// clock of the trial's own, half a second at a time, as the Choir's own `look` drives it while it plays.
import { LoudnessMeter, partLoudness } from "../packages/sdk/src/music-loudness.js";
import { canOpus } from "../packages/sdk/src/music-keep.js";
import { decodeAt, PartPlayer, WebmPart } from "../packages/sdk/src/music-windows.js";

/** A part's loudness as the Choir measures a player's: a window at a time, each decoded at 48 kHz and let go. */
async function windowedLoudness(part: WebmPart): Promise<number> {
  let meter: LoudnessMeter | null = null;
  for (let i = 0; i < part.windows.length; i++) {
    const w = part.windows[i]!;
    const d = await part.decode(i, 48000);
    const rate = d.buffer.sampleRate;
    meter ??= new LoudnessMeter(rate);
    const from = Math.round(d.skip * rate);
    const to = w.end === null ? d.buffer.length : Math.min(d.buffer.length, from + Math.round((w.end - w.start) * rate));
    meter.next(d.buffer.getChannelData(0).subarray(from, to));
  }
  return meter!.now.lufs;
}

/** Where the music starts in each render, in seconds. */
const LEAD = 0.25;

interface Compared {
  /** The largest difference anywhere, within 10 ms of a join, and further from every join, in dB under full scale (-Infinity: none at all). */
  anywhereDb: number;
  atJoinsDb: number;
  awayDb: number;
  /** Runs of silence longer than a millisecond where the part as played whole has sound. */
  gaps: number;
  /** How many samples later the windows play than the part played whole (one for every part: no voice drifts). */
  shift: number;
  /** The largest difference's place, in seconds of the work. */
  worstAt: number;
  /** How many samples differ by more than -120 dBFS, and by more than one 16-bit step (-90.3 dBFS). */
  over120: number;
  over16bit: number;
  /** Where each gap starts, in seconds of the work, and its length (the first few). */
  gapsAt: string[];
}

const db = (x: number) => (x > 0 ? Math.round(200 * Math.log10(x)) / 10 : Number.NEGATIVE_INFINITY);

/**
 * How many samples later the windows play than the part played whole: the shift, within 64, at which a stretch of 0.2 s
 * a few seconds in differs least. Chrome trims a file's codec delay as 7 ms where it is 6.5 (NSWP-18), at a file's start
 * only, so a part decoded whole there is 24 samples early; windows aren't (the first, which starts at the file's start
 * too, is lined up with the second). At 44.1 kHz that is 22.05 samples, so no whole shift meets it exactly there.
 */
function shiftOf(got: Float32Array, ref: Float32Array, rate: number): number {
  const at = Math.min(Math.round((LEAD + 7) * rate), Math.floor(ref.length / 2));
  const n = Math.round(0.2 * rate);
  let best = [Number.POSITIVE_INFINITY, 0];
  for (let off = -64; off <= 64; off++) {
    let d = 0;
    for (let i = at; i < at + n; i++) d = Math.max(d, Math.abs(got[i + off]! - ref[i]!));
    if (d < best[0]!) best = [d, off];
  }
  return best[1]!;
}

function compare(got: Float32Array, ref: Float32Array, rate: number, joins: number[], from: number, onset = 0, shift = shiftOf(got, ref, rate)): Compared & { most: number; atJoins: number; shift: number; onsetDb: number } {
  let most = 0;
  let worst = 0;
  const g = (i: number) => got[i + shift] ?? 0;
  let atJoins = 0;
  const near = Math.round(0.01 * rate);
  const byJoin = new Uint8Array(ref.length);
  for (const j of joins) {
    const c = Math.round((LEAD + j - from) * rate);
    for (let i = Math.max(0, c - near); i < Math.min(ref.length, c + near); i++) {
      byJoin[i] = 1;
      atJoins = Math.max(atJoins, Math.abs(g(i) - ref[i]!));
    }
  }
  // Away from every join: from 10 ms after the music starts (a window joined mid-work starts its resampler there).
  let away = 0;
  const start = Math.round((LEAD + 0.01) * rate);
  // Joined mid-work, the first 10 ms from where the sound begins are measured apart: a source started there, with nothing
  // before it, settles its own way (both ways), and where the windows play later than the whole (Chrome) they have sound
  // there that the whole, started at the same moment, has before it.
  let atOnset = 0;
  let over120 = 0;
  let over16bit = 0;
  const settled = onset ? onset + Math.round(0.01 * rate) : 0;
  for (let i = Math.max(0, -shift); i < ref.length - Math.max(0, shift); i++) {
    const d = Math.abs(g(i) - ref[i]!);
    if (i < settled) {
      atOnset = Math.max(atOnset, d);
      continue;
    }
    if (d > 1e-6) over120++;
    if (d > 1 / 32768 + 1e-9) over16bit++;
    if (d > most) {
      most = d;
      worst = i;
    }
    if (!byJoin[i] && i >= start && d > away) away = d;
  }
  let gaps = 0;
  const gapsAt: string[] = [];
  const ms = Math.round(rate / 1000);
  for (let i = Math.round(LEAD * rate), run = 0, loud = 0; i < ref.length; i++) {
    if (got[i] === 0) {
      run++;
      loud = Math.max(loud, Math.abs(ref[i]!));
    } else {
      if (run > ms && loud > 1e-4) {
        gaps++;
        if (gapsAt.length < 5) gapsAt.push(`${Math.round(((i - run) / rate - LEAD + from) * 1000) / 1000} s, ${run} samples`);
      }
      run = 0;
      loud = 0;
    }
  }
  return { anywhereDb: db(most), atJoinsDb: db(atJoins), awayDb: db(away), onsetDb: db(atOnset), gaps, gapsAt, over120, over16bit, worstAt: Math.round((worst / rate - LEAD + from) * 1000) / 1000, most, atJoins, shift };
}

async function render(rate: number, seconds: number, fill: (ctx: OfflineAudioContext) => Promise<void>): Promise<Float32Array> {
  const ctx = new OfflineAudioContext(1, Math.round((LEAD + seconds) * rate), rate);
  await fill(ctx);
  return (await ctx.startRendering()).getChannelData(0);
}

/** Every window whose decode failed, as "work part window: why" (the player lets it go, and asks again next look). */
const failed: string[] = [];
/** Every window that decoded shorter than its own stretch and the pre-roll before it, as "work part rate window: samples of samples". */
const short: string[] = [];
let naming = "";

/** The kit's player on a clock of the trial's own, looked at every half second from 0 to `seconds`. */
async function windowed(ctx: OfflineAudioContext, part: WebmPart, startAt: number, seconds: number): Promise<number> {
  let now = 0;
  const clock = new Proxy(ctx, {
    get(t, k) {
      if (k === "currentTime") return now;
      const v = Reflect.get(t, k) as unknown;
      return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(t) : v;
    },
  }) as BaseAudioContext;
  const player = new PartPlayer(clock, ctx.destination, startAt);
  let decoded = 0;
  const counting = { ...part, windows: part.windows, decode: (i: number, rate: number) => (
      decoded++,
      part.decode(i, rate).then(
        (d) => {
          const w = part.windows[i]!;
          const r = d.buffer.sampleRate;
          const want = w.end === null ? 0 : Math.round((d.skip + w.end - w.start) * r);
          if (d.buffer.length < want) short.push(`${naming} ${i}: ${d.buffer.length} of ${want}`);
          return d;
        },
        (x: unknown) => {
          failed.push(`${naming} ${i}: ${String(x)}`);
          throw x;
        },
      )
    ), listen: part.listen.bind(part) } as unknown as WebmPart;
  await player.play(counting);
  for (now = 0; now < LEAD + seconds; now += 0.5) await player.look();
  return decoded;
}

declare global {
  interface Window {
    joins(o: { work: string; rates: number[]; from: number; seconds?: number }): Promise<unknown>;
    /** Whether this browser encodes Opus (WebCodecs), as a part made on the device is held where it can. */
    opusHere(): Promise<boolean>;
  }
}

window.opusHere = () => canOpus(48000);

window.joins = async (o) => {
  const list = (await (await fetch(`/music/${o.work}/parts.json`)).json()) as { parts: { singer: string; file: string }[] };
  const out: Record<string, unknown> = {};
  for (const rate of o.rates) {
    const parts: Record<string, unknown> = {};
    let together: { ref: Float32Array; got: Float32Array } | null = null;
    let mid: { ref: Float32Array; got: Float32Array } | null = null;
    let joins: number[] = [];
    let seconds = 0;
    for (const p of list.parts) {
      const bytes = new Uint8Array(await (await fetch(`/music/${o.work}/${p.file}`)).arrayBuffer());
      const part = new WebmPart(bytes);
      naming = `${o.work} ${p.singer} ${rate}`;
      const whole = await decodeAt(bytes.slice().buffer, 48000);
      seconds = Math.min(o.seconds ?? Number.POSITIVE_INFINITY, whole.duration);
      joins = part.windows.slice(1).map((w) => w.start).filter((t) => t < seconds);
      const t0 = performance.now();
      // Its loudness, window by window as the Choir measures a player's, against the part decoded whole.
      const loud = rate === 48000 ? { "LUFS, whole": Math.round(partLoudness(whole.getChannelData(0), 48000).lufs * 1000) / 1000, "LUFS, a window at a time": Math.round((await windowedLoudness(part)) * 1000) / 1000 } : {};
      // Each render, the part played whole and played window by window, from the start and joined mid-work. WebKit's
      // offline renderer now and then drops a render quantum: 128 samples of silence, and the source playing 128 samples
      // late after it, whichever way it is played (a part played whole more often than windows, measured apart). A part
      // with a gap or a difference is rendered again, twice at most, and each time is said: it passes only on a clean render.
      const attempt = async () => {
        const ref = await render(rate, seconds, async (ctx) => {
          const s = ctx.createBufferSource();
          s.buffer = whole;
          s.connect(ctx.destination);
          s.start(LEAD);
        });
        let decoded = 0;
        const got = await render(rate, seconds, async (ctx) => {
          decoded = await windowed(ctx, part, LEAD, seconds);
        });
        // Joined mid-work, as the jukebox joins a visitor: the work's `from` due at LEAD on the clock, the window that holds
        // it first. As the Choir does, the player begins at once (0.01 s on the clock), a little before the moment; so does
        // the part played whole here.
        const after = seconds - o.from;
        const refMid = await render(rate, after, async (ctx) => {
          const s = ctx.createBufferSource();
          s.buffer = whole;
          s.connect(ctx.destination);
          s.start(0.01, o.from - (LEAD - 0.01));
        });
        const gotMid = await render(rate, after, async (ctx) => {
          await windowed(ctx, part, LEAD - o.from, after);
        });
        const c = compare(got, ref, rate, joins, 0);
        const m = compare(gotMid, refMid, rate, joins.filter((j) => j > o.from), o.from, Math.round(0.01 * rate));
        return { ref, got, refMid, gotMid, c, m, decoded };
      };
      let r = await attempt();
      const again: string[] = [];
      const bad = (x: Awaited<ReturnType<typeof attempt>>) => x.c.gaps > 0 || x.m.gaps > 0 || (rate === 48000 && (x.c.over16bit > 0 || x.c.over120 > 4 || x.m.over16bit > 0 || x.m.over120 > 4));
      for (let n = 0; n < 2 && bad(r); n++) {
        again.push(`gaps at ${r.c.gapsAt.join("; ") || "none"}, joined mid-work ${r.m.gapsAt.join("; ") || "none"}; ${r.c.over120} and ${r.m.over120} samples off`);
        r = await attempt();
      }
      const { ref, got, refMid, gotMid, c, m, decoded } = r;
      parts[p.singer] = { windows: decoded, ...loud, ...c, most: undefined, atJoins: undefined, "joined mid-work": { anywhereDb: m.anywhereDb, atJoinsDb: m.atJoinsDb, awayDb: m.awayDb, "its first 10 ms (dBFS)": m.onsetDb, gaps: m.gaps, gapsAt: m.gapsAt, over120: m.over120, over16bit: m.over16bit, shift: m.shift, worstAt: m.worstAt }, ...(again.length ? { "rendered again": again } : {}), ms: Math.round(performance.now() - t0) };
      together ??= { ref: new Float32Array(ref.length), got: new Float32Array(ref.length) };
      for (let i = 0; i < ref.length && i < together.ref.length; i++) {
        together.ref[i]! += ref[i]!;
        together.got[i]! += got[i]!;
      }
      mid ??= { ref: new Float32Array(refMid.length), got: new Float32Array(refMid.length) };
      for (let i = 0; i < refMid.length && i < mid.ref.length; i++) {
        mid.ref[i]! += refMid[i]!;
        mid.got[i]! += gotMid[i]!;
      }
    }
    const t = compare(together!.got, together!.ref, rate, joins, 0);
    const tm = compare(mid!.got, mid!.ref, rate, joins.filter((j) => j > o.from), o.from, Math.round(0.01 * rate));
    out[String(rate)] = {
      "windows whose decode failed": failed.splice(0),
      "windows decoded short": short.splice(0),
      seconds: Math.round(seconds * 1000) / 1000,
      joins: joins.length,
      "every voice together": { anywhereDb: t.anywhereDb, atJoinsDb: t.atJoinsDb, awayDb: t.awayDb, gaps: t.gaps, worstAt: t.worstAt, shift: t.shift },
      "every voice together, joined mid-work": { from: o.from, anywhereDb: tm.anywhereDb, atJoinsDb: tm.atJoinsDb, awayDb: tm.awayDb, "its first 10 ms (dBFS)": tm.onsetDb, gaps: tm.gaps, shift: tm.shift },
      parts,
    };
  }
  return out;
};
