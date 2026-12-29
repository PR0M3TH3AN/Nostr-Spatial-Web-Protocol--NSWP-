// The rifle's sounds, made here: every one is reckoned from sine waves and noise (packages/sdk/src/made-sound.ts), and
// none is a recording or a copy of one.
//
//   node --import tsx scripts/rifle-sounds.mjs      writes sites/items/sounds/rifle/*.ogg (ffmpeg with libopus is needed)
//
// The files it wrote are the ones kept and described: another ffmpeg may write other bytes from the same sound, so it is
// run again only to change one. The reload's sounds stand at the times its clip moves (rifle-model.mjs, `reload`).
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

/** Each by its name, with how loud its loudest moment is (dBFS). The shot is the loudest thing here by far. */
const SOUNDS = {
  equip: [-9, madeSound(0.45, 11).slide(0, 0.17, { from: 260, to: 2400, gain: 0.7, grain: 38 }).noise(0.13, { from: 120, to: 700, fade: 0.018, gain: 1 }).clack(0.13, { pitch: 610, gain: 0.7, dull: 1.6, fade: 0.022 }).clack(0.215, { pitch: 1240, gain: 0.4, fade: 0.012 }).ring(0.215, [[2830, 0.05, 0.04]])],
  unequip: [-10, madeSound(0.32, 12).clack(0.01, { pitch: 760, gain: 0.45, dull: 1.6 }).slide(0.03, 0.2, { from: 220, to: 1700, gain: 0.8, grain: 32 }).noise(0.2, { from: 110, to: 520, fade: 0.02, gain: 0.5 })],
  fire: [-2, shot(21, 1, 0.0042)],
  "fire-2": [-2, shot(22, 0.965, 0.0046)],
  "fire-3": [-2, shot(23, 1.03, 0.0039)],
  "fire-4": [-2, shot(24, 0.985, 0.005)],
  reload: [
    -5,
    madeSound(SHOOTS.reload, 31)
      // The rifle tipped in the hand, and the catch pressed.
      .slide(0.02, 0.22, { from: 220, to: 1500, gain: 0.24, grain: 30 })
      .clack(0.28, { pitch: 1500, gain: 0.42, fade: 0.01 })
      // The empty one out.
      .slide(0.31, 0.17, { from: 700, to: 3400, gain: 0.55, grain: 110 })
      .ring(0.33, [[1720, 0.05, 0.05], [2940, 0.03, 0.04]])
      .noise(0.47, { from: 200, to: 900, fade: 0.02, gain: 0.3 })
      // A full one up, in, and slapped home.
      .slide(0.88, 0.12, { from: 260, to: 1300, gain: 0.2, grain: 26 })
      .slide(1.04, 0.15, { from: 600, to: 3000, gain: 0.55, grain: 120 })
      .drop(1.19, { from: 210, to: 105, slide: 0.012, fade: 0.032, gain: 0.8 })
      .clack(1.19, { pitch: 520, gain: 0.9, fade: 0.024, dull: 1.4 })
      .noise(1.19, { from: 300, to: 2200, fade: 0.012, gain: 1.2 })
      .clack(1.242, { pitch: 1340, gain: 0.5, fade: 0.012 })
      // The handle back against its spring, and let go.
      .slide(1.51, 0.15, { from: 900, to: 4600, gain: 0.6, grain: 130 })
      .clack(1.665, { pitch: 1020, gain: 0.55, fade: 0.013 })
      .slide(1.742, 0.05, { from: 900, to: 4600, gain: 0.5, grain: 130 })
      .drop(1.793, { from: 250, to: 118, slide: 0.01, fade: 0.028, gain: 0.9 })
      .clack(1.793, { pitch: 690, gain: 1.25, fade: 0.024 })
      .ring(1.793, [[2380, 0.12, 0.05], [3890, 0.07, 0.035]])
      .press(1.1),
  ],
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
mkdirSync(out, { recursive: true });
for (const [name, [peak, made]] of Object.entries(SOUNDS)) {
  const [from, to] = [join(out, `${name}.wav`), join(out, `${name}.ogg`)];
  writeFileSync(from, wav(made.done(10 ** (peak / 20))));
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", from, "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact", "-c:a", "libopus", "-b:a", "96k", "-ac", "1", to]);
  rmSync(from);
}
