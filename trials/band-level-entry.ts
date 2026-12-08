// The page of trials/cathedral-band-level.mjs: a work's served parts, decoded as a visitor's browser decodes them, mixed
// as the kit mixes them where a visitor sits, offline: each part at its level (the kit's for a player, measured from its
// part: `playerLevel`, music-loudness.ts; or none, as before it), through its own HRTF panner with the room's fall-off
// (`placeInRoom`), the place's music at its usual level, the room's echo (`createRoomBus`) and the one limiter
// (`KIT_LIMITER`). It reads how loud the players are against the singers, and how far the limiter pulls the sum down.
import { cleanAcoustics } from "@nswp/core";
import { placeInRoom } from "../packages/sdk/src/music-acoustics.js";
import { LoudnessMeter, partLoudness, playerLevel } from "../packages/sdk/src/music-loudness.js";
import { createRoomBus } from "../packages/sdk/src/room-echo.js";
import { DEFAULT_LEVELS } from "../packages/sdk/src/sound-store.js";
import { KIT_LIMITER } from "../packages/sdk/src/sound.js";

type V3 = [number, number, number];
interface Part {
  id: string;
  kind: string;
  at: V3;
  samples: Float32Array;
  /** The kit's level for it now, in dB (0 for a singer). */
  kit: number;
  lufs: number;
  peak: number;
}

const RATE = 48000;
const round = (x: number) => Math.round(x * 10) / 10;

/** A stereo render's loudness: each ear's K-weighted loudness, their powers summed. */
function loudnessOf(b: AudioBuffer): number {
  let power = 0;
  for (let c = 0; c < b.numberOfChannels; c++) {
    const m = new LoudnessMeter(b.sampleRate);
    m.feed(b.getChannelData(c));
    if (Number.isFinite(m.now.lufs)) power += 10 ** (m.now.lufs / 10);
  }
  return power ? 10 * Math.log10(power) : Number.NEGATIVE_INFINITY;
}

async function render(parts: Part[], o: { ear: V3; heardTo: number; reverb: unknown; seconds: number; limiter: boolean; level: (p: Part) => number }) {
  const ctx = new OfflineAudioContext(2, Math.round(o.seconds * RATE), RATE);
  const l = ctx.listener;
  [l.positionX.value, l.positionY.value, l.positionZ.value] = o.ear;
  [l.forwardX.value, l.forwardY.value, l.forwardZ.value] = [0, 0, -1];
  [l.upX.value, l.upY.value, l.upZ.value] = [0, 1, 0];
  const music = ctx.createGain();
  music.gain.value = DEFAULT_LEVELS.music;
  const room = createRoomBus(ctx, cleanAcoustics({ reverb: o.reverb }).reverb);
  music.connect(room.input);
  let limiter: DynamicsCompressorNode | null = null;
  if (o.limiter) {
    limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = KIT_LIMITER.threshold;
    limiter.knee.value = KIT_LIMITER.knee;
    limiter.ratio.value = KIT_LIMITER.ratio;
    limiter.attack.value = KIT_LIMITER.attack;
    limiter.release.value = KIT_LIMITER.release;
    room.output.connect(limiter).connect(ctx.destination);
  } else room.output.connect(ctx.destination);
  for (const p of parts) {
    const src = ctx.createBufferSource();
    const buf = ctx.createBuffer(1, p.samples.length, RATE);
    buf.copyToChannel(p.samples as Float32Array<ArrayBuffer>, 0);
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = 10 ** (o.level(p) / 20);
    const pan = ctx.createPanner();
    pan.panningModel = "HRTF";
    placeInRoom(pan, { heardTo: o.heardTo } as Parameters<typeof placeInRoom>[1]);
    [pan.positionX.value, pan.positionY.value, pan.positionZ.value] = p.at;
    src.connect(g).connect(pan).connect(music);
    src.start(0);
  }
  // The limiter's pull, read every tenth of a second.
  const pulled: number[] = [];
  if (limiter) {
    for (let t = 0.1; t < o.seconds; t += 0.1) {
      void ctx.suspend(t).then(() => {
        pulled.push(limiter!.reduction);
        void ctx.resume();
      });
    }
  }
  const out = await ctx.startRendering();
  return { out, pulled };
}

const pullOf = (xs: number[]) => {
  const s = xs.map((x) => -x).sort((a, b) => a - b);
  const at = (q: number) => round(s[Math.min(s.length - 1, Math.floor(s.length * q))] ?? 0);
  return { "most (dB)": round(s.at(-1) ?? 0), "typical, the median (dB)": at(0.5), "loud moments, the 95th percentile (dB)": at(0.95) };
};

declare global {
  interface Window {
    measure(o: { work: string; placed: { id: string; at: V3 }[]; seats: Record<string, V3>; limiterAt: string[]; heardTo: number; reverb: unknown; seconds?: number }): Promise<unknown>;
  }
}

window.measure = async (o) => {
  const list = (await (await fetch(`/music/${o.work}/parts.json`)).json()) as { parts: { singer: string; kind?: string; file: string }[] };
  const parts: Part[] = [];
  for (const p of list.parts) {
    const where = o.placed.find((x) => x.id === p.singer);
    if (!where) throw new Error(`no place for ${p.singer}`);
    const bytes = await (await fetch(`/music/${o.work}/${p.file}`)).arrayBuffer();
    const samples = (await new OfflineAudioContext(1, 1, RATE).decodeAudioData(bytes)).getChannelData(0);
    const l = partLoudness(samples, RATE);
    const kind = p.kind ?? "singer";
    parts.push({ id: p.singer, kind, at: where.at, samples, kit: kind === "instrument" ? playerLevel(l) : 0, lufs: l.lufs, peak: l.peak });
  }
  const seconds = Math.min(o.seconds ?? Infinity, Math.max(...parts.map((p) => p.samples.length / RATE)));
  const players = parts.filter((p) => p.kind === "instrument");
  const singers = parts.filter((p) => p.kind !== "instrument");
  const base = { heardTo: o.heardTo, reverb: o.reverb, seconds };
  const result: Record<string, unknown> = {
    seconds: round(seconds),
    parts: Object.fromEntries(parts.map((p) => [p.id, { "LUFS": round(p.lufs), "peak (dBFS)": round(p.peak), "the kit's level (dB)": round(p.kit) }])),
  };
  const heard: Record<string, unknown> = {};
  for (const [seat, ear] of Object.entries(o.seats)) {
    const band = loudnessOf((await render(players, { ...base, ear, limiter: false, level: () => 0 })).out);
    const leveled = loudnessOf((await render(players, { ...base, ear, limiter: false, level: (p) => p.kit })).out);
    const choir = loudnessOf((await render(singers, { ...base, ear, limiter: false, level: () => 0 })).out);
    const seen: Record<string, unknown> = {
      "the singers together (LUFS)": round(choir),
      "the players, as made (LUFS)": round(band),
      "the players, at the kit's level (LUFS)": round(leveled),
      "players less singers, before (LU)": round(band - choir),
      "players less singers, after (LU)": round(leveled - choir),
    };
    if (o.limiterAt.includes(seat)) {
      seen["the limiter, before"] = pullOf((await render(parts, { ...base, ear, limiter: true, level: () => 0 })).pulled);
      seen["the limiter, after"] = pullOf((await render(parts, { ...base, ear, limiter: true, level: (p) => p.kit })).pulled);
    }
    heard[seat] = seen;
  }
  result.heard = heard;
  return result;
};
