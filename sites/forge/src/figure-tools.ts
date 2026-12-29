import type { Command } from "./mesh/edit.js";
import type { Station } from "./mesh/loft.js";
import type { V } from "./mesh/core.js";

// surface-fabric.ts, materials 79c3ab26. Kept local until both branches meet.
export const materials = [
  { name: "plain", rgb: [255, 255, 255], roughness: 0.7 },
  { name: "light", rgb: [176, 95, 65], roughness: 0.56 },
  { name: "medium", rgb: [103, 43, 24], roughness: 0.55 },
  { name: "deep", rgb: [43, 15, 9], roughness: 0.54 },
  { name: "leather", rgb: [57, 19, 7], roughness: 0.48 },
  { name: "wool", rgb: [28, 49, 63], roughness: 0.91 },
  { name: "linen", rgb: [159, 134, 91], roughness: 0.81 },
  { name: "fur", rgb: [72, 39, 18], roughness: 0.86 },
  { name: "brass", rgb: [191, 91, 23], roughness: 0.33, metalness: 0.8 },
  { name: "flame", rgb: [255, 164, 32], roughness: 0.55, emissive: 0.72 },
  { name: "enamel", rgb: [9, 47, 56], roughness: 0.21, metalness: 0.29 },
] as const;
export const pigment = materials.map((m) =>
  m.rgb.reduce<number>((c, x) => 256 * c + Math.round(255 * (x / 255) ** (1 / 2.2)), 0),
);
export type Tier = 0 | 1 | 2;
export class Pattern {
  pin = "";
  readonly steps: Command[] = [];
  constructor(readonly tier: Tier) {}
  get near() {
    return this.tier === 0;
  }
  get far() {
    return this.tier === 2;
  }
  count(a: number, b: number, c: number) {
    return [a, b, c][this.tier];
  }
  do(...c: Command[]) {
    this.steps.push(...c);
  }
  paint(id: number, color = pigment[id]) {
    this.do(["paint", color, materials[id].name]);
  }
  loft(
    axis: 0 | 1 | 2 | "rail",
    n: number,
    rows: Station[],
    id: number,
    color?: number,
    name?: string,
    power = 1,
  ) {
    if (!n) return;
    this.do(["loft", axis, n, rows, power]);
    this.paint(id, color);
    if (!name && this.pin) name = "@" + this.pin + "/" + this.steps.length;
    if (name) this.do(["name", name]);
  }
  line(n: number, rows: Station[], id: number, color?: number, name?: string) {
    this.loft("rail", n, rows, id, color, name);
  }
  tint(at: V, r: number, rgb: V) {
    this.do(["tint", at, r, rgb]);
  }
  pull(at: V, r: number, delta: V) {
    this.do(["pull", at, r, delta]);
  }
}
