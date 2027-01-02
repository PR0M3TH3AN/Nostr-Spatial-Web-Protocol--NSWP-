import {quality} from "./quality-trials.js";
import type { WorldKit } from "../../shared/world.js";
import type { WindSounds } from "./wind-settings.js";
type Bus = WorldKit["audio"];
type Loop = { source: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode; force?:number; amplitude?:number };

// Synthesized locally. Two filtered beds share one short mono noise buffer.
// Stop sources on calm, submersion and kit changes. No nodes per plant.
export class WindAudio {
  constructor(private readonly trial:number=quality.audio){}
  private noise?: AudioBuffer;
  private air?: Loop;
  private leaves?: Loop;
  private palette?: WindSounds;
  private next = 0;
  private creaking?: { osc: OscillatorNode; gain: GainNode };
  private loop({ context: ctx, effects }: Bus, offset: number):Loop {
    if (!this.noise) {
      this.noise = ctx.createBuffer(1, 32768, 16000);
      const d = this.noise.getChannelData(0);
      let seed = 1649;
      for (let i = 0; i < d.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        d[i] = seed / 2147483648 - 1;
      }
    }
    const source = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter(),
      gain = ctx.createGain();
    source.loop = true;
    source.buffer = this.noise;
    filter.type = "bandpass";
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(effects);
    source.start(ctx.currentTime, offset);
    return { source, filter, gain };
  }
  private stop(loop: Loop | undefined, now: number) {
    if (!loop) return;
    loop.gain.gain.setTargetAtTime(0, now, 0.04);
    loop.source.stop(now + 0.25);
  }
  private creak(bus: Bus, now: number, power: number, bamboo: boolean) {
    const ctx = bus.context,
      osc = ctx.createOscillator(),
      gain = ctx.createGain();
    this.creaking = { osc, gain };
    osc.type = "triangle";
    const pitch = bamboo ? 328 : 105;
    osc.frequency.setValueAtTime(pitch, now);
    for (let i = 1; i <= 14; i++) {
      const q = i / 14;
      osc.frequency.exponentialRampToValueAtTime(pitch * (1 + 0.39 * Math.sin(q * 3.8) + 0.049 * Math.sin(31 * q)), now + q * 0.63);
    }
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.029 * power, now + 0.16);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
    osc.connect(gain).connect(bus.effects);
    osc.start(now);
    osc.stop(now + 0.76);
  }
  update(bus: Bus, sounds: WindSounds, force: number, trees: number, brush: number) {
    const now = bus.context.currentTime;
    const wind = force > 0.005 && sounds.air !== "Off";
    const rustle = force * brush > 0.004 && sounds.rustle !== "Off";
    if (this.air && (!wind || this.palette?.air !== sounds.air)) {
      this.stop(this.air, now);
      this.air = undefined;
    }
    if (this.leaves && (!rustle || this.palette?.rustle !== sounds.rustle)) {
      this.stop(this.leaves, now);
      this.leaves = undefined;
    }
    if (wind) {
      const l = (this.air ??= this.loop(bus, 0));
      const narrow = sounds.air === "Whistle";
      // A palette change creates a new loop. A target already approached
      // with the same time constant needs no additional automation event.
      if(!this.trial || l.force===undefined)l.filter.Q.value = narrow ? 4.7 : 0.87;
      if(!this.trial || l.force!==force){
        l.filter.frequency.setTargetAtTime((narrow ? 340 : 105) + (narrow ? 530 : 235) * force, now, 0.24);
        l.gain.gain.setTargetAtTime(0.34 * force, now, 0.15);
        l.force=force;
      }
    }
    if (rustle) {
      const l = (this.leaves ??= this.loop(bus, 0.81));
      const fine = sounds.rustle === "Needles";
      if(!this.trial || l.force===undefined)l.filter.Q.value = fine ? 1.5 : 0.72;
      if(!this.trial || l.force!==force){
        l.source.playbackRate.setTargetAtTime(0.81 + 0.21 * force, now, 0.18);
        l.filter.frequency.setTargetAtTime((fine ? 3600 : 1600) + 860 * force, now, 0.09);
        l.force=force;
      }
      const flutter = 0.7 + 0.2 * Math.sin(14 * now) + 0.1 * Math.sin(25 * now);
      const amplitude=0.11 * force * brush * flutter;
      if(this.trial<2 || amplitude!==l.amplitude)l.gain.gain.setTargetAtTime(amplitude, now, 0.065);
      l.amplitude=amplitude;
    }
    if (this.creaking && (force === 0 || !trees || this.palette?.creak !== sounds.creak)) {
      const g = this.creaking.gain.gain;
      if (typeof g.cancelAndHoldAtTime === "function") g.cancelAndHoldAtTime(now);
      else g.cancelScheduledValues(now);
      g.setTargetAtTime(0, now, 0.03);
      this.creaking = undefined;
    }
    if (sounds.creak !== "Off" && force * trees > 0.28 && now >= this.next) {
      this.creak(bus, now, force * trees, sounds.creak === "Bamboo");
      this.next = now + 5 + Math.sin(now * 3.71) * 1.65;
    }
    this.palette = sounds;
  }
}
