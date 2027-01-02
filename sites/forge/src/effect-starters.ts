import { emitter, type Layer, type Recipe } from "./fx-data.js";
import { flame, layerOf } from "./effect-style.js";

export type Starter = { name: string; recipe: Recipe };
const dot: Layer = { ...layerOf(emitter as Recipe), shape: "Point", rate: 10, life: 1000, speed: 1000, spread: 0, drag: 0, wind: 0, start: 100, end: 100, tint: 0xffffff, fade: 0xffffff, opacity: 100 };
const layer = (it: Partial<Layer>): Layer => ({ ...dot, ...it });
const { look, ...body } = flame;

/**
 * The default effects that came with the particle editor, beside the ten that are built in. Each is only settings, the same
 * ones the panel shows, so a maker can open one, see how it is done and change anything (test/effect-editor.test.ts).
 */
export const starters: Starter[] = [
  { name: "Candle", recipe: {
    ...layer({ ...body, look, title: "Flame", rate: 26, life: 520, speed: 260, spread: 8, drag: 15, wind: 40, start: 34, end: 6, tint: 0xffa040, fade: 0xd84a10, opacity: 95, lift: 12, area: 0, weave: 12, weavePace: 40, sway: 45, shape: "Point" }),
    light: { tint: 0xffa35c, power: 7, reach: 30, height: 16, flicker: 70, pace: 60 }, burns: 1 } },
  { name: "Snow", recipe: {
    ...layer({ title: "Flakes", look: "Flake", shape: "Box", area: 6000, high: 400, lift: 3600, rate: 60, life: 9000, speed: 550, spread: 6, aim: 180, wind: 70, start: 45, end: 45, varySize: 80, opacity: 90, wander: 45, tumble: 1, spin: 40, fadeIn: 8, fadeOut: 20, floor: "Stop", edge: 30 }),
    also: [layer({ title: "Fine snow", shape: "Box", area: 6000, high: 400, lift: 3600, rate: 90, life: 9000, speed: 500, spread: 6, aim: 180, wind: 90, start: 16, end: 16, varySize: 70, opacity: 80, wander: 60, fadeIn: 8, fadeOut: 20, floor: "Vanish" })] } },
  { name: "Rain", recipe: {
    ...layer({ title: "Drops", shape: "Box", area: 5000, high: 1200, lift: 3800, rate: 260, life: 900, speed: 7000, spread: 0, aim: 180, wind: 30, varySpeed: 25, start: 16, end: 16, tint: 0xb9d4e6, fade: 0xb9d4e6, opacity: 80, trail: 50, floor: "Vanish", glow: 20 }),
    also: [layer({ title: "Splashes", shape: "Box", area: 5000, high: 0, rate: 110, life: 260, speed: 700, spread: 70, gravity: -7, start: 14, end: 8, tint: 0xd7e8f2, fade: 0xb9d4e6, opacity: 60, floor: "Vanish" })] } },
  { name: "Fireflies", recipe: layer({ title: "Fireflies", shape: "Ball", area: 1800, lift: 900, rate: 7, life: 6500, speed: 60, wander: 55, start: 60, end: 60, varySize: 50, tint: 0xd9ff6a, fade: 0x9adf3a, opacity: 100, glow: 100, heart: 45, heartTint: 0xa8d020, twinkle: 90, fadeIn: 25, fadeOut: 30 }) },
  { name: "Portal", recipe: {
    ...layer({ title: "Ring", look: "Cloud", shape: "Ring", area: 900, lift: 60, rate: 90, life: 1500, speed: 380, spread: 0, start: 210, end: 60, tint: 0x5ad1ff, mid: 0x7a5cff, midAt: 45, fade: 0x2a1080, opacity: 55, glow: 85, swirl: 150, fadeIn: 15 }),
    light: { tint: 0x6a8cff, power: 40, reach: 50, height: 60, flicker: 30, pace: 50 },
    also: [
      layer({ title: "Sparks", look: "Star", shape: "Ring", area: 900, lift: 60, rate: 30, life: 1600, speed: 900, spread: 0, start: 70, end: 10, varySize: 60, tint: 0xe6fbff, fade: 0x7ab8ff, glow: 100, swirl: 220, tumble: 1, twinkle: 40 }),
      layer({ title: "Drawn in", shape: "Ring", area: 1500, lift: 250, high: 700, rate: 40, life: 1100, speed: 0, start: 26, end: 8, tint: 0xb69aff, fade: 0x5ad1ff, glow: 100, swirl: 260, pull: 60, trail: 0, fadeIn: 20 }),
    ] } },
  { name: "Bubbles", recipe: layer({ title: "Bubbles", look: "Bubble", shape: "Disc", area: 250, lift: 40, rate: 9, life: 3800, speed: 520, spread: 20, drag: 6, wind: 60, start: 50, end: 130, varySize: 70, tint: 0xbfe9ff, fade: 0xe6d6ff, opacity: 85, wander: 35, fadeIn: 5, fadeOut: 6, edge: 60, glow: 30 }) },
  { name: "Fountain", recipe: {
    ...layer({ title: "Water", look: "Drop", shape: "Cone", rate: 170, life: 1500, speed: 4600, spread: 24, varySpeed: 30, gravity: -7, wind: 10, start: 40, end: 26, tint: 0xd7f1ff, fade: 0x8fcdee, opacity: 65, lift: 100, trail: 20, floor: "Bounce", bounce: 18, edge: 20 }),
    sound: "Flow",
    also: [layer({ title: "Mist", look: "Cloud", shape: "Disc", area: 500, rate: 14, life: 1400, speed: 300, spread: 50, start: 160, end: 420, tint: 0xeaf7ff, fade: 0xcfe6f2, opacity: 16, fadeIn: 20 })] } },
  { name: "Confetti", recipe: {
    ...layer({ title: "Paper", look: "Square", shape: "Cone", rate: 70, life: 3600, speed: 5200, spread: 45, gravity: -4, drag: 45, wind: 40, puff: 2500, start: 46, end: 46, wide: 70, varySize: 40, tint: 0xff4f7b, fade: 0xff4f7b, opacity: 100, wander: 60, tumble: 1, spin: 380, edge: 85, fadeOut: 15, floor: "Stop", lift: 60 }),
    also: [
      layer({ title: "Blue paper", look: "Square", shape: "Cone", rate: 60, life: 3600, speed: 5000, spread: 50, gravity: -4, drag: 45, wind: 40, puff: 2500, start: 44, end: 44, wide: 60, varySize: 40, tint: 0x43b3ff, fade: 0x43b3ff, wander: 60, tumble: 1, spin: 420, edge: 85, fadeOut: 15, floor: "Stop", lift: 60, seed: 9 }),
      layer({ title: "Gold stars", look: "Star", shape: "Cone", rate: 34, life: 3000, speed: 5600, spread: 40, gravity: -4, drag: 45, wind: 40, puff: 2500, start: 70, end: 60, tint: 0xffd34d, fade: 0xffb31a, glow: 60, wander: 40, tumble: 1, spin: 200, twinkle: 50, fadeOut: 25, floor: "Stop", lift: 60, seed: 21 }),
    ] } },
  { name: "Falling leaves", recipe: layer({ title: "Leaves", look: "Leaf", shape: "Box", area: 4000, high: 500, lift: 3200, rate: 7, life: 8000, speed: 420, spread: 30, aim: 180, wind: 90, start: 110, end: 110, varySize: 50, wide: 90, tint: 0xd98a2b, mid: 0xc4572a, fade: 0x8a4a22, opacity: 100, wander: 90, tumble: 1, spin: 90, edge: 80, fadeIn: 4, fadeOut: 15, floor: "Stop" }) },
  { name: "Explosion", recipe: {
    ...layer({ ...body, look, title: "Fireball", shape: "Ball", area: 250, lift: 350, rate: 9, life: 700, speed: 2600, drag: 90, puff: 3000, start: 180, end: 330, tint: 0xffb347, fade: 0xb52a06, opacity: 90, pull: 0, weave: 0, cool: 0, wide: 140, tall: 150, glow: 45 }),
    light: { tint: 0xff9a4d, power: 60, reach: 80, height: 60, flicker: 200, pace: 60 }, sound: "Snap", stain: "Ash",
    also: [
      layer({ title: "Smoke", look: "Cloud", shape: "Ball", area: 300, lift: 450, rate: 4, life: 2600, speed: 900, drag: 60, puff: 3000, delay: 180, start: 240, end: 560, tint: 0x4a443f, fade: 0x8b8580, opacity: 55, wind: 60, fadeIn: 12, ragged: 140 }),
      layer({ title: "Sparks", shape: "Ball", area: 150, lift: 350, rate: 26, life: 1300, speed: 6200, drag: 25, gravity: -7, puff: 3000, start: 26, end: 8, tint: 0xfff0b0, fade: 0xff6a1a, glow: 90, trail: 60, floor: "Bounce", bounce: 45 }),
    ] } },
  { name: "Welding sparks", recipe: {
    ...layer({ title: "Hot spray", shape: "Cone", spread: 90, lift: 240, rate: 95, life: 760, speed: 3700, gravity: -9, drag: 12,
      start: 26, end: 8, tint: 0xfff5c4, mid: 0xffb64a, fade: 0xe52b04, glow: 95, trail: 32, floor: "Bounce", bounce: 28, twinkle: 22 }),
    light: { tint: 0x9aceff, power: 14, height: 24, reach: 19, flicker: 160, pace: 100 },
    also: [
      layer({ title: "Arc", look: "Star", lift: 240, rate: 24, life: 160, speed: 110, start: 270, end: 160, spin: 160, tint: 0xeafaff, fade: 0x447fff, glow: 100, varySize: 40 }),
      layer({ title: "Fumes", look: "Cloud", lift: 270, rate: 7, life: 1600, speed: 780, gravity: 1, drag: 70, wind: 32, start: 90, end: 390, tint: 0xbfd6f2, fade: 0x607383, opacity: 18, fadeIn: 18, wander: 12, seed: 47 }),
    ] } },
  { name: "Cooling embers", recipe: {
    ...layer({ title: "Live coals", shape: "Disc", area: 360, lift: 32, rate: 25, life: 1800, speed: 8, start: 100, end: 42, varySize: 52,
      tint: 0xffbe51, mid: 0xe0370c, fade: 0x531407, opacity: 89, glow: 62, fadeIn: 9, fadeOut: 42, twinkle: 26 }),
    also: [layer({ title: "Cinders", shape: "Cone", area: 260, lift: 40, spread: 25, rate: 18, life: 1800, speed: 1080, drag: 32, wind: 40, swirl: 68,
      wander: 26, start: 31, end: 8, tint: 0xffd97c, mid: 0xff6c27, fade: 0xb51305, glow: 96, fadeIn: 5, twinkle: 54, seed: 11 })] } },
  { name: "Steam vent", recipe: {
    ...layer({ title: "Vapour", shape: "Cone", look: "Cloud", area: 35, spread: 14, rate: 18, life: 1600, speed: 1850, drag: 56, wind: 38, wander: 14,
      start: 120, end: 640, varySize: 25, ragged: 124, tint: 0xe3f8ff, fade: 0xa5bcca, opacity: 30, fadeIn: 12 }),
    also: [layer({ title: "Jet", shape: "Cone", area: 20, spread: 9, rate: 24, life: 370, speed: 2100, start: 70, end: 210,
      tint: 0xf8fffc, fade: 0xd7e7fa, opacity: 40, fadeIn: 4, seed: 12 })] } },
  { name: "Underwater bubbles", recipe: {
    ...layer({ title: "Bubbles", look: "Bubble", shape: "Cone", area: 110, spread: 9, rate: 11, life: 2900, speed: 680, drag: 9, wind: 9, wander: 20,
      start: 46, end: 140, varySize: 63, tint: 0x9fe6fa, fade: 0xe6faff, opacity: 88, fadeIn: 10, fadeOut: 22, twinkle: 19 }),
    also: [layer({ title: "Fine bubbles", look: "Bubble", shape: "Cone", area: 140, spread: 16, rate: 23, life: 1700, speed: 520, wander: 18,
      start: 14, end: 49, varySize: 40, tint: 0x69c9ec, fade: 0xb5f1ff, opacity: 68, fadeIn: 7, fadeOut: 44, seed: 14 })] } },
  { name: "Drifting dust", recipe: layer({ title: "Motes", shape: "Box", area: 1680, high: 1350, lift: 200, rate: 15, life: 7000, speed: 44, aim: 180,
    wind: 5, wander: 7, start: 26, end: 19, varySize: 70, tint: 0xffedc4, fade: 0xc5a575, opacity: 65, fadeIn: 21, fadeOut: 35, twinkle: 73 }) },
];
