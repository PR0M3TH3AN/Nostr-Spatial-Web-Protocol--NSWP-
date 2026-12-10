// The page of trials/cathedral-band-level.mjs: a work's served parts, decoded as a visitor's browser decodes them, mixed
// as the kit mixes them where a visitor sits, offline: each part at its level (the kit's: a singer's by the choir's
// number, `singerLevel`; a player's measured from its part, `playerLevel`, music-loudness.ts; or as made, before them),
// through its own HRTF panner with the room's fall-off (`placeInRoom`), the place's music at its usual level, the room's
// echo (`createRoomBus`) and the one limiter (`KIT_LIMITER`). It reads how loud the players are against the singers,
// how far the limiter pulls the sum down, and how loud the choir comes out against the place's own music and a cue.
import { cleanAcoustics } from "@nswp/core";
import { placeInRoom } from "../packages/sdk/src/music-acoustics.js";
import { LoudnessMeter, partLoudness, playerLevel, singerLevel } from "../packages/sdk/src/music-loudness.js";
import { createRoomBus } from "../packages/sdk/src/room-echo.js";
import { DEFAULT_LEVELS } from "../packages/sdk/src/sound-store.js";
import { KIT_LIMITER } from "../packages/sdk/src/sound.js";
import { instrumentFor } from "../packages/sdk/src/music-instruments.js";
import { orchestraLayout } from "../packages/sdk/src/music-orchestra.js";
import { EVERY_CAST } from "../sites/cathedral/src/cast.js";
import { CATHEDRAL_STAGE } from "../sites/cathedral/src/choir.js";

type V3 = [number, number, number];
/** A sound in the mix: its channels, where it is (null: not placed, as the place's music and its cues), its level. */
interface Source {
  id: string;
  kind: string;
  at: V3 | null;
  channels: Float32Array[];
  /** The kit's level for it, in dB. */
  kit: number;
  /** Which of the visitor's levels it is heard at. */
  bus: "music" | "effects";
}

const RATE = 48000;
/** The limiter's first readings are its own start (about 12 dB, even for a sound that never reaches it): read from here. */
const PULL_FROM_S = 2;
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

async function render(sources: Source[], o: { ear: V3; heardTo: number; reverb: unknown; seconds: number; limiter: boolean; level: (s: Source) => number }) {
  const ctx = new OfflineAudioContext(2, Math.round(o.seconds * RATE), RATE);
  const l = ctx.listener;
  [l.positionX.value, l.positionY.value, l.positionZ.value] = o.ear;
  [l.forwardX.value, l.forwardY.value, l.forwardZ.value] = [0, 0, -1];
  [l.upX.value, l.upY.value, l.upZ.value] = [0, 1, 0];
  const bus = { music: ctx.createGain(), effects: ctx.createGain() };
  bus.music.gain.value = DEFAULT_LEVELS.music;
  bus.effects.gain.value = DEFAULT_LEVELS.effects;
  const room = createRoomBus(ctx, cleanAcoustics({ reverb: o.reverb }).reverb);
  bus.music.connect(room.input);
  bus.effects.connect(room.input);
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
  for (const s of sources) {
    const src = ctx.createBufferSource();
    const buf = ctx.createBuffer(s.channels.length, s.channels[0]!.length, RATE);
    s.channels.forEach((c, i) => buf.copyToChannel(c as Float32Array<ArrayBuffer>, i));
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = 10 ** (o.level(s) / 20);
    src.connect(g);
    if (s.at) {
      const pan = ctx.createPanner();
      pan.panningModel = "HRTF";
      placeInRoom(pan, { heardTo: o.heardTo } as Parameters<typeof placeInRoom>[1]);
      [pan.positionX.value, pan.positionY.value, pan.positionZ.value] = s.at;
      g.connect(pan).connect(bus[s.bus]);
    } else g.connect(bus[s.bus]);
    src.start(0);
  }
  // The limiter's pull, read every tenth of a second from PULL_FROM_S.
  const pulled: number[] = [];
  if (limiter) {
    for (let t = PULL_FROM_S; t < o.seconds; t += 0.1) {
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

/** A mix as 16-bit WAV, to listen to. */
function wav(b: AudioBuffer): string {
  const n = b.length;
  const ch = b.numberOfChannels;
  const out = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const text = (at: number, s: string) => [...s].forEach((c, i) => out.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  out.setUint32(4, 36 + n * ch * 2, true);
  text(8, "WAVEfmt ");
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true);
  out.setUint16(22, ch, true);
  out.setUint32(24, RATE, true);
  out.setUint32(28, RATE * ch * 2, true);
  out.setUint16(32, ch * 2, true);
  out.setUint16(34, 16, true);
  text(36, "data");
  out.setUint32(40, n * ch * 2, true);
  const data = Array.from({ length: ch }, (_, c) => b.getChannelData(c));
  for (let i = 0, at = 44; i < n; i++) for (let c = 0; c < ch; c++, at += 2) out.setInt16(at, Math.max(-1, Math.min(1, data[c]![i]!)) * 32767, true);
  let s = "";
  const bytes = new Uint8Array(out.buffer);
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

declare global {
  interface Window {
    /** Where each of the hall's players sits, in the stage's frame: its own place, else the kit's orchestra, as the hall's choir seats them. */
    places(): Record<string, { x: number; z: number; facing: number }>;
    measure(o: {
      work: string;
      placed: { id: string; at: V3 }[];
      seats: Record<string, V3>;
      limiterAt: string[];
      heardTo: number;
      reverb: unknown;
      seconds?: number;
      /** The place's own music and a cue of the kit's, to hear the choir against (from this seat). */
      against?: { seat: string; music: string; cue: string };
      /** Mixes to keep, from a seat: each at the kit's levels and this many dB more on every part. */
      keep?: { seat: string; seconds: number; mixes: Record<string, number> };
    }): Promise<unknown>;
  }
}

const decode = async (url: string) => {
  const b = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await (await fetch(url)).arrayBuffer());
  return Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c));
};

window.places = () => {
  const band = EVERY_CAST.filter((p) => p.kind === "instrument" && p.performers[0]);
  const kit = orchestraLayout(CATHEDRAL_STAGE, band.map((p) => ({ id: p.id, label: p.label, instrument: instrumentFor(p.sound) })));
  return Object.fromEntries(band.map((p) => [p.id, CATHEDRAL_STAGE.players?.[p.id] ?? kit[p.id]!]));
};

window.measure = async (o) => {
  const list = (await (await fetch(`/music/${o.work}/parts.json`)).json()) as { parts: { singer: string; kind?: string; file: string }[] };
  const parts: (Source & { lufs: number; peak: number })[] = [];
  for (const p of list.parts) {
    const where = o.placed.find((x) => x.id === p.singer);
    if (!where) throw new Error(`no place for ${p.singer}`);
    const channels = await decode(`/music/${o.work}/${p.file}`);
    const l = partLoudness(channels[0]!, RATE);
    parts.push({ id: p.singer, kind: p.kind ?? "singer", at: where.at, channels, kit: (p.kind ?? "singer") === "instrument" ? playerLevel(l) : 0, bus: "music", lufs: l.lufs, peak: l.peak });
  }
  const singers = parts.filter((p) => p.kind !== "instrument");
  const players = parts.filter((p) => p.kind === "instrument");
  for (const s of singers) s.kit = singerLevel(singers.length);
  const seconds = Math.min(o.seconds ?? Infinity, Math.max(...parts.map((p) => p.channels[0]!.length / RATE)));
  const base = { heardTo: o.heardTo, reverb: o.reverb, seconds };
  const asMade = () => 0;
  const kits = (s: Source) => s.kit;
  const result: Record<string, unknown> = {
    seconds: round(seconds),
    parts: Object.fromEntries(parts.map((p) => [p.id, { LUFS: round(p.lufs), "peak (dBFS)": round(p.peak), "the kit's level (dB)": round(p.kit) }])),
  };
  const heard: Record<string, Record<string, unknown>> = {};
  for (const [seat, ear] of Object.entries(o.seats)) {
    const band = loudnessOf((await render(players, { ...base, ear, limiter: false, level: asMade })).out);
    const leveled = loudnessOf((await render(players, { ...base, ear, limiter: false, level: kits })).out);
    const choir = loudnessOf((await render(singers, { ...base, ear, limiter: false, level: asMade })).out);
    // Every singer at one level, before the limiter: the sum moves by it whole.
    const choirKit = choir + (singers[0]?.kit ?? 0);
    const seen: Record<string, unknown> = {
      "the singers together, as made (LUFS)": round(choir),
      "the singers together, at the kit's level (LUFS)": round(choirKit),
      "the players, as made (LUFS)": round(band),
      "the players, at the kit's level (LUFS)": round(leveled),
      "players less singers, as made (LU)": round(band - choir),
      "players less singers, at the kit's levels (LU)": round(leveled - choirKit),
    };
    if (o.limiterAt.includes(seat)) {
      seen["the limiter, as made"] = pullOf((await render(parts, { ...base, ear, limiter: true, level: asMade })).pulled);
      seen["the limiter, at the kit's levels"] = pullOf((await render(parts, { ...base, ear, limiter: true, level: kits })).pulled);
    }
    heard[seat] = seen;
  }
  // The choir against the place's own music and a cue, each coming out of the limiter alone, from one seat.
  if (o.against) {
    const ear = o.seats[o.against.seat]!;
    const out = async (s: Source[], secs: number) => round(loudnessOf((await render(s, { ...base, seconds: secs, ear, limiter: true, level: kits })).out));
    const music = await decode(o.against.music);
    const cue = await decode(o.against.cue);
    const choir = await out(singers, seconds);
    const placeMusic = await out([{ id: "music", kind: "music", at: null, channels: music, kit: 0, bus: "music" }], Math.min(seconds, music[0]!.length / RATE));
    const aCue = await out([{ id: "cue", kind: "cue", at: null, channels: cue, kit: 0, bus: "effects" }], cue[0]!.length / RATE + 0.5);
    heard[o.against.seat]!["out of the limiter (LUFS)"] = { "the singers, at the kit's level": choir, "the place's own music": placeMusic, [`the cue ${o.against.cue.split("/").pop()}`]: aCue };
  }
  result.heard = heard;
  if (o.keep) {
    const ear = o.seats[o.keep.seat]!;
    const kept: Record<string, unknown> = {};
    for (const [name, more] of Object.entries(o.keep.mixes)) {
      const r = await render(parts, { ...base, seconds: Math.min(seconds, o.keep.seconds), ear, limiter: true, level: (s) => s.kit + more });
      kept[name] = { wav: wav(r.out), LUFS: round(loudnessOf(r.out)), "the limiter": pullOf(r.pulled) };
    }
    result.kept = kept;
  }
  return result;
};
