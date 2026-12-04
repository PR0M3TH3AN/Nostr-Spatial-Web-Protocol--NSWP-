// The page half of trials/room-echo.mjs: a clap played through the kit's own room bus (packages/sdk/src/room-echo.ts)
// in the browser's own Web Audio, rendered offline, and measured. Nothing is fetched and nothing is heard.
import { measuredDecay, type Reverb } from "@nswp/core";
import { createRoomBus } from "../packages/sdk/src/room-echo.js";

const RATE = 48_000;

/** One clap through a room, and what came out: its decay, its loudest sample, and how long rendering took. */
async function clap(reverb: Reverb | null, seconds: number, heard = true): Promise<{ rt60: number | null; peak: number; tailEnergy: number; renderMs: number }> {
  // A second first, for the echo's level to glide up from nothing as a room is set; then the clap.
  const ctx = new OfflineAudioContext(2, Math.round((seconds + 1) * RATE), RATE);
  const bus = createRoomBus(ctx, reverb);
  bus.setHeard(heard);
  bus.output.connect(ctx.destination);
  const one = ctx.createBuffer(1, 1, RATE);
  one.getChannelData(0)[0] = 1;
  const src = ctx.createBufferSource();
  src.buffer = one;
  src.connect(bus.input);
  src.start(1);
  const t0 = performance.now();
  const out = await ctx.startRendering();
  const renderMs = performance.now() - t0;
  const left = out.getChannelData(0);
  let peak = 0;
  for (const v of left) peak = Math.max(peak, Math.abs(v));
  // The echo alone: from the clap on, the clap itself (its first sample, heard dry) left out.
  const echo = left.slice(RATE + Math.max(1, Math.round((reverb?.predelay ?? 0) * RATE)));
  const tailEnergy = echo.reduce((s, v) => s + v * v, 0);
  return { rt60: tailEnergy > 0 ? measuredDecay(echo, RATE) : null, peak, tailEnergy, renderMs };
}

/**
 * A hall's real load: `voices` people singing at once, each a sound of its own through its own panner, as a voice in a
 * room is (three.js's PositionalAudio: HRTF), all into the room. Rendered for `seconds`; what it took, against how long
 * it lasts, is the share of one processor it needs.
 */
async function crowd(reverb: Reverb | null, voices: number, seconds: number): Promise<{ renderMs: number; share: number; peak: number }> {
  const ctx = new OfflineAudioContext(2, Math.round(seconds * RATE), RATE);
  const bus = createRoomBus(ctx, reverb);
  bus.output.connect(ctx.destination);
  for (let i = 0; i < voices; i++) {
    // A voice near enough: a tone that wavers, a little different for each, standing round the listener.
    const voice = ctx.createOscillator();
    voice.type = "sawtooth";
    voice.frequency.value = 110 + ((i * 37) % 330);
    const vibrato = ctx.createOscillator();
    vibrato.frequency.value = 4.5 + (i % 5) * 0.3;
    const depth = ctx.createGain();
    depth.gain.value = 3;
    vibrato.connect(depth).connect(voice.frequency);
    const level = ctx.createGain();
    level.gain.value = 0.6 / Math.sqrt(voices);
    const panner = new PannerNode(ctx, { panningModel: "HRTF", distanceModel: "inverse", refDistance: 1, positionX: Math.cos(i) * (2 + (i % 7)), positionY: 1.6, positionZ: Math.sin(i) * (2 + (i % 7)) });
    voice.connect(level).connect(panner).connect(bus.input);
    voice.start(0);
    vibrato.start(0);
  }
  const t0 = performance.now();
  const out = await ctx.startRendering();
  const renderMs = performance.now() - t0;
  let peak = 0;
  for (let c = 0; c < 2; c++) for (const v of out.getChannelData(c)) peak = Math.max(peak, Math.abs(v));
  return { renderMs, share: renderMs / (seconds * 1000), peak };
}

const rooms: [string, Reverb | null, number][] = [
  ["dry", null, 1],
  ["hall, room", { decay: 2, wet: 1, predelay: 0, tone: 6000, way: "room" }, 3],
  ["cathedral, room", { decay: 4.5, wet: 1, predelay: 0, tone: 5000, way: "room" }, 6],
  ["hall, network", { decay: 2, wet: 1, predelay: 0, tone: 6000, way: "network" }, 3],
  ["cathedral, network", { decay: 4.5, wet: 1, predelay: 0, tone: 5000, way: "network" }, 6],
];

(window as unknown as { __roomEcho: Promise<unknown> }).__roomEcho = (async () => {
  const out: Record<string, unknown> = {};
  for (const [name, reverb, seconds] of rooms) out[name] = await clap(reverb, seconds);
  // "Room echo" off: the clap alone, whatever the room.
  out["cathedral, echo off"] = await clap(rooms[2]![1], 2, false);
  // What a minute of a cathedral costs to render, each way: against a minute of sound, the share of one processor.
  for (const way of ["room", "network"] as const) {
    const r = await clap({ decay: 4.5, wet: 0.35, predelay: 0.03, tone: 5000, way }, 60);
    out[`a minute, ${way}`] = { renderMs: r.renderMs, share: r.renderMs / 60_000 };
  }
  // A hall's load: 12 and 60 voices at once, dry and each way, for 20 seconds.
  const hall = (way: "room" | "network"): Reverb => ({ decay: 4.5, wet: 0.35, predelay: 0.03, tone: 5000, way });
  for (const voices of [12, 60]) {
    out[`${voices} voices, dry`] = await crowd(null, voices, 20);
    out[`${voices} voices, room`] = await crowd(hall("room"), voices, 20);
    out[`${voices} voices, network`] = await crowd(hall("network"), voices, 20);
  }
  return out;
})();
