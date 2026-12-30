// The rifle's sounds, made here: every one is reckoned from sine waves and noise (packages/sdk/src/made-sound.ts), and
// none is a recording or a copy of one.
//
//   node --import tsx scripts/rifle-sounds.mjs reload …      writes those of sites/items/sounds/rifle/*.ogg that are named
//                                                           (ffmpeg with libopus is needed)
//
// The files it wrote are the ones kept and described, and the owner approved them by ear: another ffmpeg may write other
// bytes from the same sound, so only what is named is written, and nothing is changed without the owner having heard it. The reload's sounds stand at the times its clip moves (rifle-model.mjs, `reload`).
//
// A note holds twelve sounds, so these are the rifle's own: four takes of its shot, and what the hands do. What it
// strikes, the case that falls, the crack going past and the place's answer are the kit's, one set for every such item
// (packages/sdk/src/bullet-sounds.ts).
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { madeSound } from "../packages/sdk/src/made-sound.ts";
import { SHOOTS } from "./rifle-model.mjs";

const RATE = 48000;
const out = join(dirname(fileURLToPath(import.meta.url)), "..", "sites", "items", "sounds", "rifle");

/**
 * One shot, close by. The pressure wave and its first way back off the floor, a hard short crack, a body with weight
 * between 90 and 180 Hz, the gas rushing after it; pressed together, as it is for the ear; and then, clear of all that,
 * the bolt going back and home. `k`: this take's pitch, `floor`: how soon the floor answers.
 */
const shot = (seed, k, floor) => {
  const made = madeSound(0.55, seed, RATE)
    .blast(0, { long: 0.0011 / k, gain: 2.4 })
    .noise(0, { from: 2400, to: 15000, fade: 0.0045, gain: 6.5, rise: 0.0001 })
    .noise(0.0004, { from: 900 * k, to: 6200 * k, fade: 0.019, gain: 6.5 })
    .noise(0.001, { from: 260, to: 1900, fade: 0.042, gain: 7.5 })
    // Its weight: more a push of air than a note, so mostly noise, with a falling tone under it.
    .noise(0.0008, { from: 85, to: 240, fade: 0.07, gain: 9, rise: 0.0015 })
    .drop(0.0005, { from: 196 * k, to: 88 * k, slide: 0.04, fade: 0.06, gain: 0.85, rise: 0.0012 })
    .back([[floor, -0.42, 5200], [floor * 2.3, 0.26, 2600], [floor * 4.1, -0.16, 1500]])
    .press(0.8)
    .noise(0.02, { from: 180, to: 1300, fade: 0.09, gain: 0.7, rise: 0.02 });
  return made
    .clack(0.031, { pitch: 1180 * k, gain: 0.2, fade: 0.014 })
    .ring(0.031, [[2960 * k, 0.05, 0.03]])
    .slide(0.036, 0.04, { from: 1500, to: 5200, gain: 0.12, grain: 160 })
    .clack(0.084, { pitch: 860 * k, gain: 0.32, fade: 0.018 })
    .ring(0.084, [[2240 * k, 0.07, 0.045], [3710 * k, 0.045, 0.035]])
    // What the recoil spring sings, a little, after it.
    .ring(0.09, [[534 * k, 0.03, 0.09], [1071 * k, 0.02, 0.06]]);
};

/** A slide without a steady beat, which would buzz: a soft hiss under many small ticks at uneven times. */
const scrape = (made, at, long, { low, high, gain, n }) =>
  made
    .noise(at, { from: low, to: high, fade: long * 0.45, gain: gain * 0.35, rise: long * 0.35 })
    .crumbs(at, at + long, n, { low: low * 1.5, high, gain: gain * 0.5, fade: 0.0022 });
/** Metal or plastic meeting: three hits a few ms apart, a dull body, and pitches that die at once, so that nothing rings like a bell. */
const strike = (made, at, { body, bright, gain, metal = 0.5, thud = 0.6 }) =>
  made
    .noise(at, { from: 900, to: bright, fade: 0.0028, gain: gain * 2.2, rise: 0.0001 })
    .noise(at + 0.0045, { from: 700, to: bright * 0.7, fade: 0.004, gain: gain * 1.1, rise: 0.0002 })
    .noise(at + 0.011, { from: 500, to: bright * 0.5, fade: 0.005, gain: gain * 0.5, rise: 0.0003 })
    .noise(at, { from: body * 0.6, to: body * 2.1, fade: 0.013, gain: gain * 2.6 * thud, rise: 0.0006 })
    .ring(at, [[body * 4.13, 0.16, 0.011], [body * 6.87, 0.13, 0.009], [body * 9.31, 0.1, 0.007], [body * 14.7, 0.07, 0.006]], gain * metal);

/** The reload, as the owner chose it by ear on 29 December 2026. Its moments are its clip's. */
const reload = (seed) => {
  const made = madeSound(SHOOTS.reload, seed, RATE);
  // Cloth and grip as the rifle is tipped, the catch, and the empty one out.
  made.noise(0.03, { from: 180, to: 900, fade: 0.07, gain: 0.1, rise: 0.07 });
  strike(made, 0.28, { body: 420, bright: 7000, gain: 0.32, metal: 0.8, thud: 0.3 });
  scrape(made, 0.33, 0.12, { low: 500, high: 3600, gain: 0.16, n: 26 });
  strike(made, 0.47, { body: 210, bright: 3600, gain: 0.3, metal: 0.3 });
  made.noise(0.86, { from: 180, to: 800, fade: 0.05, gain: 0.09, rise: 0.05 });
  // The full one finds the well, slides up, and is slapped home.
  strike(made, 1.03, { body: 260, bright: 4200, gain: 0.26, metal: 0.3 });
  scrape(made, 1.05, 0.11, { low: 420, high: 3000, gain: 0.16, n: 22 });
  strike(made, 1.19, { body: 165, bright: 5200, gain: 0.85 * 1.35, metal: 0.35, thud: 1 });
  strike(made, 1.216, { body: 470, bright: 8200, gain: 0.42, metal: 0.9, thud: 0.3 });
  // The handle back against its spring, held a moment, and let go.
  scrape(made, 1.51, 0.13, { low: 800, high: 5200, gain: 0.16 * 1.1, n: 34 });
  strike(made, 1.655, { body: 390, bright: 7600, gain: 0.5, metal: 0.8, thud: 0.5 });
  scrape(made, 1.745, 0.045, { low: 900, high: 5600, gain: 0.16 * 1.2, n: 12 });
  strike(made, 1.793, { body: 240, bright: 9500, gain: 1.05 * 1.35, metal: 0.45, thud: 0.9 });
  strike(made, 1.806, { body: 330, bright: 6500, gain: 0.4, metal: 0.6, thud: 0.5 });
  return made.back([[0.0052, -0.22, 3800], [0.0131, 0.13, 2200]]).press(1.5);
};

/** Each by its name, with how loud its loudest moment is (dBFS). The shot is the loudest thing here by far. */
const SOUNDS = {
  equip: [-9, madeSound(0.45, 11).slide(0, 0.17, { from: 260, to: 2400, gain: 0.7, grain: 38 }).noise(0.13, { from: 120, to: 700, fade: 0.018, gain: 1 }).clack(0.13, { pitch: 610, gain: 0.7, dull: 1.6, fade: 0.022 }).clack(0.215, { pitch: 1240, gain: 0.4, fade: 0.012 }).ring(0.215, [[2830, 0.05, 0.04]])],
  unequip: [-10, madeSound(0.32, 12).clack(0.01, { pitch: 760, gain: 0.45, dull: 1.6 }).slide(0.03, 0.2, { from: 220, to: 1700, gain: 0.8, grain: 32 }).noise(0.2, { from: 110, to: 520, fade: 0.02, gain: 0.5 })],
  fire: [-2, shot(21, 1, 0.0042)],
  "fire-2": [-2, shot(22, 0.965, 0.0046)],
  "fire-3": [-2, shot(23, 1.03, 0.0039)],
  "fire-4": [-2, shot(24, 0.985, 0.005)],
  reload: [-5, reload(47)],
  dry: [-12, madeSound(0.14, 41).clack(0.004, { pitch: 1700, gain: 0.5, fade: 0.008 }).ring(0.004, [[3420, 0.06, 0.02]]).clack(0.032, { pitch: 1180, gain: 0.25, fade: 0.008 })],
  // On someone, and the small tick only whoever shot hears.
  hit: [-9, madeSound(0.24, 61).drop(0, { from: 280, to: 82, slide: 0.016, fade: 0.045, gain: 1.1 }).noise(0, { from: 220, to: 1900, fade: 0.013, gain: 1.8 }).press(1.1)],
  tick: [-9, madeSound(0.12, 71).drop(0, { from: 1900, to: 1750, slide: 0.02, fade: 0.014, gain: 0.7 }).drop(0.001, { from: 3300, to: 3200, slide: 0.02, fade: 0.007, gain: 0.3 })],
  // Where an older kit's rifle strikes: one that knows bullets has its own for each thing struck.
  impact: [-10, madeSound(0.28, 51).noise(0, { from: 900, to: 7500, fade: 0.006, gain: 2 }).noise(0.001, { from: 260, to: 1700, fade: 0.02, gain: 1.4 }).drop(0, { from: 230, to: 95, slide: 0.012, fade: 0.03, gain: 0.7 }).crumbs(0.04, 0.24, 9, { low: 1800, high: 6000, gain: 0.14 })],
};

/** Written as a plain WAV. */
export function wav(wave) {
  const file = Buffer.alloc(44 + wave.length * 2);
  file.write("RIFF", 0);
  file.writeUInt32LE(36 + wave.length * 2, 4);
  file.write("WAVEfmt ", 8);
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(1, 22);
  file.writeUInt32LE(RATE, 24);
  file.writeUInt32LE(RATE * 2, 28);
  file.writeUInt16LE(2, 32);
  file.writeUInt16LE(16, 34);
  file.write("data", 36);
  file.writeUInt32LE(wave.length * 2, 40);
  wave.forEach((x, i) => file.writeInt16LE(Math.round(x * 32767), 44 + i * 2));
  return file;
}
const named = process.argv.slice(2);
if (!named.length || named.some((n) => !SOUNDS[n])) throw Error(`Name which to write: ${Object.keys(SOUNDS).join(", ")}`);
mkdirSync(out, { recursive: true });
for (const name of named) {
  const [peak, made] = SOUNDS[name];
  const [from, to] = [join(out, `${name}.wav`), join(out, `${name}.ogg`)];
  writeFileSync(from, wav(made.done(10 ** (peak / 20))));
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", from, "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact", "-c:a", "libopus", "-b:a", "96k", "-ac", "1", to]);
  rmSync(from);
}
