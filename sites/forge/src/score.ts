import type { WorldKit } from "../../shared/world.js";
import type { Cue } from "./zones.js";

// Short musical cues are layered through the music bus. No network, timers or per-frame synthesis.
export class Score {
  private voice?: { gain: GainNode; channel: number };
  private last = -Infinity;
  constructor(private kit: WorldKit) {}
  stop(channel?: number) {
    if (channel === undefined) this.kit.stopPlaylist?.();
    const v = this.voice;
    if (!v || (channel !== undefined && channel !== v.channel)) return;
    this.voice = undefined;
    const t = this.kit.audio.context.currentTime;
    v.gain.gain.cancelScheduledValues(t);
    v.gain.gain.setTargetAtTime(0, t, 0.018);
  }
  play(cue: Cue, channel: number) {
    const { context: ctx, music } = this.kit.audio;
    if (ctx.state !== "running" || ctx.currentTime - this.last < 0.12) return;
    this.last = ctx.currentTime;
    this.kit.note("forge-audio", { cue, channel });
    if (cue === "next track") {
      if (!this.kit.nextMusic?.()) this.kit.controls.say("The next music track isn't ready.");
      return;
    }
    if (cue !== "pulse" && cue !== "chimes") {
      this.kit.sound(cue);
      return;
    }
    this.stop();
    const gain = ctx.createGain(),
      tone = ctx.createOscillator(),
      start = ctx.currentTime + 0.01;
    this.voice = { gain, channel };
    tone.type = cue === "chimes" ? "sine" : "triangle";
    const notes =
      cue === "chimes"
        ? [293.66, 440, 554.37, 659.26, 880, 659.26, 739.99, 880]
        : [98, 98, 146.83, 103.83, 98, 146.83, 130.81, 116.54];
    const step = cue === "chimes" ? 0.29 : 0.21;
    gain.gain.value = 0;
    notes.forEach((hz, i) => {
      const t = start + i * step;
      tone.frequency.setValueAtTime(hz, t);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.085, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + step - 0.005);
    });
    tone.connect(gain).connect(music);
    tone.onended = () => {
      tone.disconnect();
      gain.disconnect();
      if (this.voice?.gain === gain) this.voice = undefined;
    };
    tone.start(start);
    tone.stop(start + notes.length * step);
  }
}
