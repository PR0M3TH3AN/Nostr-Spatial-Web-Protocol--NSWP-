// The rifle's sounds, made here: every one is reckoned from sine waves and noise, and none is a recording.
//
//   node scripts/rifle-sounds.mjs      writes sites/items/sounds/rifle/*.ogg (ffmpeg with libopus is needed)
//
// The files it wrote are the ones kept and described: another ffmpeg may write other bytes from the same sound, so it is
// run again only to change one. The reload's sounds stand at the times its clip moves (rifle-model.mjs, `reload`).
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SHOOTS } from "./rifle-model.mjs";

const RATE = 48000;
const out = join(dirname(fileURLToPath(import.meta.url)), "..", "sites", "items", "sounds", "rifle");

/** Noise that is the same each time: a small counting generator, from a number of its own for each sound. */
const noiseFrom = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1;
  };
};
/** What lies between two pitches (Hz) of a sound, softly: one pole for each side, twice over. */
const band = (from, to) => {
  const lo = [0, 0];
  const hi = [0, 0];
  const [a, b] = [from, to].map((f) => 1 - Math.exp((-2 * Math.PI * f) / RATE));
  return (x) => {
    for (const i of [0, 1]) {
      hi[i] += b * (x - hi[i]);
      lo[i] += a * (hi[i] - lo[i]);
      x = hi[i] - lo[i];
    }
    return x;
  };
};

/** A sound being made: `seconds` long, and things added to it at their times. */
function sound(seconds, seed) {
  const wave = new Float64Array(Math.round(seconds * RATE));
  const noise = noiseFrom(seed);
  const each = (at, long, f) => {
    const from = Math.round(at * RATE);
    for (let i = 0; i < long * RATE && from + i < wave.length; i++) if (from + i >= 0) wave[from + i] += f(i / RATE);
  };
  const me = {
    wave,
    /** A burst of noise between two pitches, dying away: `fade` is the time it takes to fall to a third. */
    burst(at, { from, to, fade, gain, rise = 0.0004 }) {
      const through = band(from, to);
      each(at, fade * 8, (t) => through(noise()) * gain * Math.min(1, t / rise) * Math.exp(-t / fade));
      return me;
    },
    /** A tone that falls from one pitch to another as it dies. */
    drop(at, { from, to, slide, fade, gain }) {
      let turn = 0;
      each(at, fade * 8, (t) => {
        turn += (2 * Math.PI * (to + (from - to) * Math.exp(-t / slide))) / RATE;
        return Math.sin(turn) * gain * Math.min(1, t / 0.0006) * Math.exp(-t / fade);
      });
      return me;
    },
    /** A small thing struck: a few pitches that don't belong together, the higher ones gone sooner, and a click. */
    clack(at, { pitch, gain, fade = 0.018, dull = 1 }) {
      [1, 1.62, 2.41, 3.77, 5.2].forEach((k, i) => each(at, fade * 8, (t) => Math.sin(2 * Math.PI * pitch * k * t + i) * gain * 0.5 * Math.exp(-i * 0.35 * dull) * Math.min(1, t / 0.0003) * Math.exp((-t * (1 + i * 0.7)) / fade)));
      return me.burst(at, { from: pitch * 0.7, to: 9000 / dull, fade: 0.004, gain: gain * 1.6 });
    },
    /** One thing slid along another: noise that comes and goes, with a grain to it. */
    slide(at, long, { from, to, gain, grain = 90 }) {
      const through = band(from, to);
      each(at, long, (t) => through(noise()) * gain * Math.sin((Math.PI * t) / long) ** 0.7 * (0.7 + 0.3 * Math.sin(2 * Math.PI * grain * t)));
      return me;
    },
  };
  return me;
}

const shot = (seed, k) =>
  sound(0.42, seed)
    // The crack, the push behind it, and the air closing again.
    .burst(0, { from: 1500, to: 8000 * k, fade: 0.011, gain: 3.6, rise: 0.0002 })
    .burst(0.0005, { from: 420, to: 3400 * k, fade: 0.032, gain: 3.4 })
    .drop(0, { from: 210 * k, to: 62, slide: 0.018, fade: 0.045, gain: 0.5 })
    .burst(0.012, { from: 200, to: 1500, fade: 0.075, gain: 0.6, rise: 0.01 })
    // The bolt, back and home.
    .clack(0.028, { pitch: 1250 * k, gain: 0.09, fade: 0.01 })
    .clack(0.082, { pitch: 980 * k, gain: 0.12, fade: 0.013 });

/** Each by its name, with how loud its loudest moment is (dBFS), set by the dart blaster's own of that name. */
const SOUNDS = {
  equip: [-8, sound(0.4, 11).slide(0, 0.16, { from: 300, to: 2200, gain: 0.35, grain: 40 }).clack(0.13, { pitch: 620, gain: 0.5, dull: 1.6 }).clack(0.2, { pitch: 1150, gain: 0.35 })],
  unequip: [-9, sound(0.28, 12).clack(0.01, { pitch: 760, gain: 0.35, dull: 1.6 }).slide(0.03, 0.18, { from: 250, to: 1600, gain: 0.4, grain: 34 })],
  fire: [-7.5, shot(21, 1)],
  "fire-2": [-7.5, shot(22, 0.94)],
  reload: [
    -7,
    sound(SHOOTS.reload, 31)
      .slide(0.02, 0.22, { from: 250, to: 1500, gain: 0.12, grain: 30 })
      .clack(0.28, { pitch: 1500, gain: 0.3, fade: 0.01 })
      .slide(0.31, 0.16, { from: 700, to: 3200, gain: 0.3 })
      .slide(1.04, 0.15, { from: 600, to: 2800, gain: 0.3 })
      .clack(1.19, { pitch: 540, gain: 0.7, fade: 0.022, dull: 1.5 })
      .clack(1.24, { pitch: 1320, gain: 0.35, fade: 0.012 })
      .slide(1.51, 0.15, { from: 900, to: 4200, gain: 0.35, grain: 130 })
      .clack(1.665, { pitch: 1020, gain: 0.35, fade: 0.012 })
      .slide(1.742, 0.05, { from: 900, to: 4200, gain: 0.3, grain: 130 })
      .clack(1.793, { pitch: 700, gain: 1, fade: 0.024 })
      .drop(1.793, { from: 240, to: 120, slide: 0.01, fade: 0.02, gain: 0.35 }),
  ],
  dry: [-12, sound(0.12, 41).clack(0.004, { pitch: 1700, gain: 0.5, fade: 0.008 }).clack(0.03, { pitch: 1180, gain: 0.25, fade: 0.008 })],
  impact: [-10, sound(0.22, 51).burst(0, { from: 900, to: 6500, fade: 0.006, gain: 1 }).drop(0, { from: 420, to: 150, slide: 0.01, fade: 0.022, gain: 0.5 }).burst(0.008, { from: 2400, to: 7000, fade: 0.03, gain: 0.22 })],
  "impact-2": [-10, sound(0.22, 52).burst(0, { from: 700, to: 5200, fade: 0.007, gain: 1 }).drop(0, { from: 360, to: 130, slide: 0.012, fade: 0.026, gain: 0.55 }).burst(0.011, { from: 2000, to: 6200, fade: 0.036, gain: 0.2 })],
  hit: [-9, sound(0.2, 61).drop(0, { from: 300, to: 90, slide: 0.014, fade: 0.04, gain: 0.9 }).burst(0, { from: 250, to: 1800, fade: 0.014, gain: 0.8 })],
  tick: [-9, sound(0.12, 71).drop(0, { from: 1900, to: 1750, slide: 0.02, fade: 0.014, gain: 0.7 }).drop(0.001, { from: 3300, to: 3200, slide: 0.02, fade: 0.007, gain: 0.3 })],
};

/** Written as a plain WAV: rounded over where it would be too loud, its last hundredth of a second let down to nothing. */
function wav(wave, peak) {
  const soft = wave.map((x) => Math.tanh(x));
  const most = soft.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  const gain = 10 ** (peak / 20) / most;
  const file = Buffer.alloc(44 + soft.length * 2);
  file.write("RIFF", 0);
  file.writeUInt32LE(36 + soft.length * 2, 4);
  file.write("WAVEfmt ", 8);
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(1, 22);
  file.writeUInt32LE(RATE, 24);
  file.writeUInt32LE(RATE * 2, 28);
  file.writeUInt16LE(2, 32);
  file.writeUInt16LE(16, 34);
  file.write("data", 36);
  file.writeUInt32LE(soft.length * 2, 40);
  soft.forEach((x, i) => file.writeInt16LE(Math.round(x * gain * Math.min(1, (soft.length - 1 - i) / (RATE * 0.01)) * 32767), 44 + i * 2));
  return file;
}
mkdirSync(out, { recursive: true });
for (const [name, [peak, { wave }]] of Object.entries(SOUNDS)) {
  const [from, to] = [join(out, `${name}.wav`), join(out, `${name}.ogg`)];
  writeFileSync(from, wav(wave, peak));
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", from, "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact", "-c:a", "libopus", "-b:a", "96k", "-ac", "1", to]);
  rmSync(from);
}
