// The page of trials/choir-in-step.mjs: each served part of a work played as the kit's Choir plays it, a window at a
// time (`PartPlayer`, music-windows.ts), and moved on the clock mid-work as a choir kept to its room's timeline moves
// (`PartPlayer.moveTo`, `InStep`): once earlier (a page that fell behind, a stall) and once later. Rendered offline at a
// context's rate, against the same part decoded whole and played by one source for each stretch between moves, each on
// its own clock. The player is driven by a clock of the trial's own, half a second at a time, as the Choir's `look` is.
import { decodeAt, MOVE_DIP_S, PartPlayer, WebmPart } from "../packages/sdk/src/music-windows.js";

/** Where the music starts in each render, in seconds. */
const LEAD = 0.25;

interface Moved {
  /** The largest difference away from each move's moment (beyond `MOVE_DIP_S` and a little), in dB under full scale. */
  awayDb: number;
  /** The same, before the first move and after it: at another rate than the parts' the whole is off by a fraction of a sample anyway. */
  beforeDb: number;
  afterDb: number;
  /** Played a window at a time with no move at all, the largest difference from the whole anywhere: how far apart they are anyway. */
  unmovedDb: number;
  /** Over the dip either side of each move, the largest difference (a fade: said, not checked). */
  atMovesDb: number;
  /** Runs of silence longer than a millisecond, away from each move, where the part played whole has sound. */
  gaps: number;
  /** How many samples later the windows play than the part played whole (Chrome trims a file's codec delay at its start). */
  shift: number;
  /** The moments the moves took effect, in seconds of the render, and each move. */
  moves: { cut: number; by: number }[];
  worstAt: number;
  over16bit: number;
}

const db = (x: number) => (x > 0 ? Math.round(200 * Math.log10(x)) / 10 : Number.NEGATIVE_INFINITY);

async function render(rate: number, seconds: number, fill: (ctx: OfflineAudioContext) => Promise<void>): Promise<Float32Array> {
  const ctx = new OfflineAudioContext(1, Math.round((LEAD + seconds) * rate), rate);
  await fill(ctx);
  return (await ctx.startRendering()).getChannelData(0);
}

/** The shift, within 64 samples, at which a stretch of 0.2 s at `at` seconds differs least. */
function shiftOf(got: Float32Array, ref: Float32Array, rate: number, at: number): number {
  const a = Math.round(at * rate);
  const n = Math.round(0.2 * rate);
  let best = [Number.POSITIVE_INFINITY, 0];
  for (let off = -64; off <= 64; off++) {
    let d = 0;
    for (let i = a; i < a + n; i++) d = Math.max(d, Math.abs(got[i + off]! - ref[i]!));
    if (d < best[0]!) best = [d, off];
  }
  return best[1]!;
}

declare global {
  interface Window {
    /**
     * Each move at the first look at or after `at` (on the render's clock); one with `edge` instead just after the first
     * window edge past `at`, so its moment falls between that edge and the edge moved `by` later (the pre-roll's case).
     */
    inStep(o: { work: string; rates: number[]; seconds: number; moves: { at: number; by: number; edge?: boolean }[] }): Promise<unknown>;
  }
}

window.inStep = async (o) => {
  const list = (await (await fetch(`/music/${o.work}/parts.json`)).json()) as { parts: { singer: string; file: string }[] };
  const out: Record<string, Record<string, Moved>> = {};
  for (const rate of o.rates) {
    const parts: Record<string, Moved> = {};
    for (const p of list.parts) {
      const bytes = new Uint8Array(await (await fetch(`/music/${o.work}/${p.file}`)).arrayBuffer());
      const whole = await decodeAt(bytes.slice().buffer, 48000);
      const seconds = Math.min(o.seconds, whole.duration);
      const windowed = (wanted: typeof o.moves, moves: { cut: number; by: number }[]) => render(rate, seconds, async (ctx) => {
        let now = 0;
        const clock = new Proxy(ctx, {
          get(t, k) {
            if (k === "currentTime") return now;
            const v = Reflect.get(t, k) as unknown;
            return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(t) : v;
          },
        }) as BaseAudioContext;
        const player = new PartPlayer(clock, ctx.destination, LEAD);
        const part = new WebmPart(bytes);
        await player.play(part);
        const due = [...wanted];
        for (now = 0; now < LEAD + seconds; now += 0.5) {
          while (due.length && due[0]!.at <= now) {
            const m = due.shift()!;
            if (m.edge) {
              // The clock brought to just before the first window edge past `at` (by this clock), so the move's moment
              // (`SWITCH_AHEAD_S`, 0.1 s, ahead) falls 0.03 s after it.
              const e = part.windows.map((w) => player.startAt + w.start).find((t) => t > now + 0.2);
              if (e === undefined) continue;
              now = e + 0.03 - 0.1;
              await player.look();
            }
            const cut = player.moveTo(player.startAt + m.by);
            if (cut !== null) moves.push({ cut, by: m.by });
          }
          await player.look();
        }
      });
      const moves: { cut: number; by: number }[] = [];
      // The part a window at a time, the trial's clock looked at every half second, moved at each `at`.
      const got = await windowed(o.moves, moves);
      // And with no move, against the whole played by one source: how far apart the two are anyway at this rate.
      const still = await windowed([], []);
      const stillRef = await render(rate, seconds, async (ctx) => {
        const src = ctx.createBufferSource();
        src.buffer = whole;
        src.connect(ctx.destination);
        src.start(LEAD);
      });
      const stillShift = shiftOf(still, stillRef, rate, LEAD + 2);
      let unmoved = 0;
      for (let i = Math.round(LEAD * rate); i < stillRef.length - 64; i++) unmoved = Math.max(unmoved, Math.abs((still[i + stillShift] ?? 0) - stillRef[i]!));
      // The same part whole, one source for each stretch between moves, each from where that stretch's clock puts it.
      const ref = await render(rate, seconds, async (ctx) => {
        let startAt = LEAD;
        let from = 0;
        const edges = [...moves.map((m) => m.cut), LEAD + seconds + 1];
        for (let k = 0; k < edges.length; k++) {
          const src = ctx.createBufferSource();
          src.buffer = whole;
          src.connect(ctx.destination);
          const begin = Math.max(from, startAt);
          src.start(begin, begin - startAt);
          src.stop(edges[k]!);
          from = edges[k]!;
          if (k < moves.length) startAt += moves[k]!.by;
        }
      });
      const shift = shiftOf(got, ref, rate, LEAD + 2);
      const near = (i: number) => moves.some((m) => Math.abs(i / rate - m.cut) <= MOVE_DIP_S + 0.002);
      let away = 0;
      let before = 0;
      let after = 0;
      let atMoves = 0;
      let worstAt = 0;
      let over16bit = 0;
      let gaps = 0;
      let run = 0;
      for (let i = Math.round(LEAD * rate); i < ref.length - 64; i++) {
        const g = got[i + shift] ?? 0;
        const d = Math.abs(g - ref[i]!);
        if (near(i)) {
          atMoves = Math.max(atMoves, d);
          run = 0;
          continue;
        }
        if (moves.length && i / rate >= moves[0]!.cut) after = Math.max(after, d);
        else before = Math.max(before, d);
        if (d > away) {
          away = d;
          worstAt = i / rate - LEAD;
        }
        if (d > 1 / 32768) over16bit++;
        if (Math.abs(g) < 1e-6 && Math.abs(ref[i]!) > 1e-3) {
          run++;
          if (run === Math.round(0.001 * rate)) gaps++;
        } else run = 0;
      }
      parts[p.singer] = { awayDb: db(away), beforeDb: db(before), afterDb: db(after), unmovedDb: db(unmoved), atMovesDb: db(atMoves), gaps, shift, moves: moves.map((m) => ({ cut: Math.round(m.cut * 1000) / 1000, by: m.by })), worstAt: Math.round(worstAt * 1000) / 1000, over16bit };
    }
    out[rate] = parts;
  }
  return out;
};
