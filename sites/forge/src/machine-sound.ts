import type { WorldKit } from "../../shared/world.js";
import type { Voice } from "./fx-data.js";

// One shared waveform per sound. All local sources pass through the kit effects bus.
type Bus = WorldKit["audio"];
type Playing = { source: AudioBufferSourceNode; gain: GainNode; heard: boolean; volume: number };
export function waveform(id: Voice, rate: number) {
  const data = new Float32Array(
    Math.floor(rate * (id === "Snap" ? 0.16 : id === "Sizzle" ? 0.53 : id === "Valve" ? 1.4 : 2)),
  );
  let seed = 98,
    low = 0,
    pop = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / rate,
      u = i / data.length,
      n = (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648 - 1;
    low += (n - low) * 0.075;
    pop = n > 0.9992 ? 1 : pop * 0.977;
    const v =
      id === "Fire"
        ? low * 1.4 + pop * n * 0.81
        : id === "Flow"
          ? low * (1.25 + 0.25 * Math.cos(18.85 * t)) + 0.17 * n + 0.09 * Math.sin(t * 6040 + 5 * Math.sin(t * 72))
          : id === "Valve"
            ? (low +
                0.25 * Math.sin(3460 * t + 14 * Math.sin(t * 20)) +
                0.4 * n * Math.pow(Math.max(0, Math.cos(54 * t)), 8)) *
              Math.sin(u * Math.PI)
            : id === "Motor"
              ? 0.18 * Math.sin(t * 314) + 0.1 * Math.sin(t * 638) + low
              : id === "Silent"
                ? 0
                : (n + 0.36 * Math.sin(t * 6318)) * Math.exp(-u * (id === "Snap" ? 9 : 3));
    data[i] = v * Math.min(1, i / 60, (data.length - i) / 140);
  }
  return data;
}
export class MachineSound {
  private buffers = new Map<Voice, AudioBuffer>();
  private playing = new Map<number, Playing>();
  private once = new Set<number>();
  constructor(private bus: Bus) {}
  get voices() {
    return this.playing.size;
  }
  listen(id: number, cue: Voice, level: number, loop: boolean) {
    if (cue === "Silent" || level <= 0) return;
    const ctx = this.bus.context;
    if (ctx.state !== "running") return;
    const old = this.playing.get(id);
    if (old) {
      old.heard = true;
      if (Math.abs(old.volume - level) > 0.02) {
        old.volume = level;
        old.gain.gain.setTargetAtTime(0.25 * level, ctx.currentTime, 0.06);
      }
      return;
    }
    if (this.once.has(id) || this.playing.size >= 6) return;
    let buf = this.buffers.get(cue);
    if (!buf) {
      const wave = waveform(cue, 22050);
      buf = ctx.createBuffer(1, wave.length, 22050);
      buf.getChannelData(0).set(wave);
      this.buffers.set(cue, buf);
    }
    const gain = ctx.createGain(),
      source = ctx.createBufferSource();
    source.buffer = buf;
    source.loop = loop;
    source.connect(gain).connect(this.bus.effects);
    gain.gain.value = level * 0.25;
    const voice = { source, gain, heard: true, volume: level };
    this.playing.set(id, voice);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      if (this.playing.get(id) === voice) this.playing.delete(id);
    };
    if (!loop) this.once.add(id);
    source.start();
  }
  reset(id: number) {
    this.once.delete(id);
  }
  finish(stop = false) {
    if (!this.playing.size) {
      if (stop) this.once.clear();
      return;
    }
    const t = this.bus.context.currentTime;
    for (const [id, v] of this.playing) {
      if (stop || (!v.heard && v.source.loop)) {
        this.playing.delete(id);
        v.gain.gain.setTargetAtTime(0, t, 0.018);
        v.source.stop(t + 0.09);
      }
      v.heard = false;
    }
    if (stop) this.once.clear();
  }
}
