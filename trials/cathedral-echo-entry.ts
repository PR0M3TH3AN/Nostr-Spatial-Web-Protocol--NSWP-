// The page half of trials/cathedral-echo.mjs: the Cathedral's own two rooms (its world.json's nave, and the front
// from sites/cathedral/src/acoustics.ts) played through the kit's room bus in the browser's own Web Audio, rendered
// offline, and measured. Modelled on trials/room-echo-entry.ts. Nothing is fetched and nothing is heard.
import { cleanAcoustics, measuredDecay, type Reverb } from "@nswp/core";
import { createRoomBus } from "../packages/sdk/src/room-echo.js";
import world from "../sites/cathedral/world.json";
import { FRONT } from "../sites/cathedral/src/acoustics.js";

const RATE = 48_000;

/** One clap through a room as the hall declares it, and what came back: how long it rings, and how loud against the clap. */
async function clap(reverb: Reverb): Promise<{ rt60: number | null; echoDb: number; peak: number }> {
  const seconds = reverb.decay + 2;
  const ctx = new OfflineAudioContext(2, Math.round((seconds + 1) * RATE), RATE);
  const bus = createRoomBus(ctx, reverb);
  bus.output.connect(ctx.destination);
  const one = ctx.createBuffer(1, 1, RATE);
  one.getChannelData(0)[0] = 1;
  const src = ctx.createBufferSource();
  src.buffer = one;
  src.connect(bus.input);
  src.start(1);
  const out = await ctx.startRendering();
  const left = out.getChannelData(0);
  let peak = 0;
  for (const v of left) peak = Math.max(peak, Math.abs(v));
  const echo = left.slice(RATE + Math.max(1, Math.round(reverb.predelay * RATE)));
  const energy = echo.reduce((s, v) => s + v * v, 0);
  // The clap itself is one sample at 1: its energy is 1. So this is the whole echo's level beside the clap's.
  return { rt60: energy > 0 ? measuredDecay(echo, RATE) : null, echoDb: 10 * Math.log10(Math.max(energy, 1e-12)), peak };
}

/**
 * The hall's own load: so many performers sounding at once from where the stage marks them (the risers, then the
 * orchestra's arcs), each through its own panner, heard from a pew in the middle of the nave. What it took to render
 * against how long it lasts is the share of one processor it needs here.
 */
async function performance60(reverb: Reverb | null, voices: number, seconds: number): Promise<{ share: number; renderMs: number }> {
  const ctx = new OfflineAudioContext(2, Math.round(seconds * RATE), RATE);
  const bus = createRoomBus(ctx, reverb);
  bus.output.connect(ctx.destination);
  ctx.listener.positionX.value = 0;
  ctx.listener.positionY.value = 1.15;
  ctx.listener.positionZ.value = 5;
  for (let i = 0; i < voices; i++) {
    const row = i % 4;
    const [x, y, z] = i < 40 ? [-6.5 + ((i >> 2) * 13) / 9, 1.9 + row * 0.3, -24.9 - row * 1.1] : [Math.sin(-1.05 + ((i - 40) * 2.1) / 19) * 3.5, 1.2, -17.4 - Math.cos(-1.05 + ((i - 40) * 2.1) / 19) * 3.5];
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
    const panner = new PannerNode(ctx, { panningModel: "HRTF", distanceModel: "inverse", refDistance: 1, positionX: x, positionY: y, positionZ: z });
    voice.connect(level).connect(panner).connect(bus.input);
    voice.start(0);
    vibrato.start(0);
  }
  const t0 = performance.now();
  await ctx.startRendering();
  const renderMs = performance.now() - t0;
  return { share: renderMs / (seconds * 1000), renderMs };
}

(async () => {
  const nave = cleanAcoustics(world.acoustics).reverb;
  const front = cleanAcoustics(FRONT).reverb;
  if (!nave || !front) throw new Error("the Cathedral declares no echo");
  const out: Record<string, unknown> = { declared: { nave, front } };
  for (const [name, room] of [["nave", nave], ["front", front]] as const) for (const way of ["room", "network"] as const) out[`${name}, ${way}`] = await clap({ ...room, way });
  for (const voices of [12, 60]) {
    out[`${voices} voices, dry`] = await performance60(null, voices, 20);
    for (const way of ["room", "network"] as const) out[`${voices} voices, ${way}`] = await performance60({ ...nave, way }, voices, 20);
  }
  (window as unknown as { __cathedralEcho: unknown }).__cathedralEcho = out;
})();
