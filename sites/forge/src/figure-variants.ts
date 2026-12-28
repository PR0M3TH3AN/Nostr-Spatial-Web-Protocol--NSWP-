import { head } from "./figure-head.js";
import { body } from "./figure-body.js";
import { dog } from "./figure-dog.js";
import { Pattern, pigment, type Tier } from "./figure-tools.js";
import { integer, num, type Mesh, type V } from "./mesh/core.js";
import { skeleton, skinField } from "./figure-bind.js";

// Five tailor's settings. Dye the lights and darks with the same swatch
// while preserving each original lock or panel's relative brightness.
export const otis = { height: 1, breadth: 1, beardDrop: 0, hair: 0x653b2a, vest: 0x26524e };
export const tobin = { height: 0.921, breadth: 1.14, beardDrop: 59, hair: 0x999189, vest: 0x842e39 };
export const bracken = { size: 1, length: 1, wild: false, coat: pigment[7], bib: 0xefce97 };
export const wolf = { size: 1.105, length: 1.15, wild: true, coat: 0x667282, bib: 0xcccac2 };
type Tailor = typeof otis;
type Kennel = typeof bracken;
function dye(color: number, reference: number, swatch: number) {
  const light = (c: number) => 0.24 * (c >> 16) + 0.66 * ((c >> 8) & 255) + 0.1 * (c & 255);
  const scale = light(color) / light(reference);
  return [16, 8, 0].reduce((n, k) => n * 256 + Math.min(255, Math.round(((swatch >> k) & 255) * scale)), 0);
}
function fit(p: Pattern, v: V) {
  if (v.some((x) => x !== 1)) p.do(["select", {}], ["scale", v, [0, 0, 0]]);
  return p.steps;
}
function scale(s: Tailor | Kennel): V {
  if ("size" in s) return [num(s.size, 0.75, 1.25), s.size, num(s.length, 0.8, 1.25)];
  return [num(s.breadth, 0.8, 1.25), num(s.height, 0.8, 1.2), Math.sqrt(s.breadth)];
}
export function makeMan(tier: Tier, settings: Partial<Tailor> = {}) {
  const s = { ...otis, ...settings },
    p = new Pattern(tier);
  integer(s.hair, 0xffffff);
  integer(s.vest, 0xffffff);
  head(p, num(s.beardDrop, 0, 85));
  body(p);
  for (const c of p.steps)
    if (c[0] === "paint") {
      if (c[2] === "fur" && s.hair !== otis.hair) c[1] = dye(c[1], otis.hair, s.hair);
      if (s.vest !== otis.vest && [otis.vest, 0x447061, 0x385951, 0x43685c, 0x487566].includes(c[1]))
        c[1] = dye(c[1], otis.vest, s.vest);
    }
  return fit(p, scale(s));
}
export function makeHound(tier: Tier, settings: Partial<Kennel> = {}) {
  const s = { ...bracken, ...settings },
    p = new Pattern(tier);
  integer(s.coat, 0xffffff);
  integer(s.bib, 0xffffff);
  if (typeof s.wild !== "boolean") throw Error("Expected wild boolean");
  dog(p, s.wild);
  for (const c of p.steps) {
    if (c[0] === "paint" && c[2] === "fur") {
      if (c[1] === bracken.bib) c[1] = s.bib;
      else if (s.coat !== bracken.coat) c[1] = dye(c[1], bracken.coat, s.coat);
    }
    if (c[0] === "furEdge") c[4] = s.bib;
    if (c[0] === "paw") c[3] = s.bib;
  }
  return fit(p, scale(s));
}
export function tailorBones(s: Tailor | Kennel) {
  const bones = skeleton("size" in s),
    [x, y, z] = scale(s);
  for (const { rest } of bones) {
    rest.x *= x;
    rest.y *= y;
    rest.z *= z;
  }
  return bones;
}
export function tailorWeights(m: Mesh, s: Tailor | Kennel) {
  // Evaluate the fixed brush radii in pattern space, retaining all IDs.
  const [sx, sy, sz] = scale(s),
    dog = "size" in s;
  const points = m.points.map((p): V | null => p && [p[0] / sx, p[1] / sy, p[2] / sz]);
  return skinField({ ...m, points }, skeleton(dog), dog);
}
