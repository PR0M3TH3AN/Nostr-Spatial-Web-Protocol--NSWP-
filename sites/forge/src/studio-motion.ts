// How far a moving part is, and how it stands, at a value along its way or at a
// time of a clip. One reading of it for the Studio, export, scripts and agents.
// Shifts are in mm and turns are quaternions [x, y, z, w], both from its rest.
import type { Clip, Key, Move } from "./studio-kit.js";
type V = [number, number, number];
type Q = [number, number, number, number];
export type Stand = { place: V; turn: Q; hidden: boolean };

export const times = ([a, b, c, d]: Q, [e, f, g, h]: Q): Q =>
  [d * e + a * h + b * g - c * f, d * f - a * g + b * h + c * e, d * g + a * f - b * e + c * h, d * h - a * e - b * f - c * g];
export function about(axis: V, degrees: number): Q {
  const n = Math.hypot(...axis), r = degrees * Math.PI / 360, s = Math.sin(r) / n;
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(r)];
}
/** Round y, then x, then z, as a part's own tilt. Degrees. */
export const angles = ([x, y, z]: V): Q => times(times(about([0, 1, 0], y), about([1, 0, 0], x)), about([0, 0, 1], z));
function between(a: Q, b: Q, t: number): Q {
  let c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const s = c < 0 ? -1 : 1;
  c = Math.min(1, c * s);
  const r = Math.acos(c), d = Math.sin(r), p = d < 1e-6 ? 1 - t : Math.sin((1 - t) * r) / d, q = (d < 1e-6 ? t : Math.sin(t * r) / d) * s;
  return [0, 1, 2, 3].map(i => a[i]! * p + b[i]! * q) as Q;
}
const hundredth = (v: readonly number[]) => v.map(n => n / 100) as V;

/** `along`: 0 is the lowest value of a slide or swing, or the rest of a path. 1000 is the other end. */
export function moveAt(m: Move, along: number): Stand {
  const t = Math.max(0, Math.min(1, along / 1000)), at = (v: readonly number[]) => v[3]! + (v[4]! - v[3]!) * t;
  if (m.path) {
    // A smooth line through every place, an equal share of the way for each step.
    const stops = [[0, 0, 0, 0, 0, 0], ...m.path], n = stops.length - 1, i = Math.min(n - 1, Math.floor(t * n)), u = t * n - i;
    const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map(k => stops[Math.max(0, Math.min(n, k))]!) as [number[], number[], number[], number[]];
    const place = [0, 1, 2].map(k => ((2 * b[k]!) + (c[k]! - a[k]!) * u + (2 * a[k]! - 5 * b[k]! + 4 * c[k]! - d[k]!) * u * u + (3 * b[k]! - a[k]! - 3 * c[k]! + d[k]!) * u ** 3) / 20) as V;
    return { place, turn: between(angles(hundredth(b.slice(3))), angles(hundredth(c.slice(3))), u), hidden: false };
  }
  const place: V = [0, 0, 0];
  if (m.slide) { const n = Math.hypot(...m.slide.slice(0, 3)), far = at(m.slide) / 10; for (const i of [0, 1, 2]) place[i] = m.slide[i]! / n * far; }
  return { place, turn: m.swing ? about(m.swing.slice(0, 3) as V, at(m.swing) / 100) : [0, 0, 0, 1], hidden: false };
}
/** Where along its way a part is at rest, 0–1000. */
export function restOf(m: Move) {
  const v = m.slide ?? m.swing;
  return v ? 1000 * -v[3] / (v[4] - v[3]) : 0;
}
function stand(m: Move, k: Key): Stand {
  const s = k.along !== undefined ? moveAt(m, k.along) : { place: (k.place ?? [0, 0, 0]).map(n => n / 10) as V, turn: k.turn ? angles(hundredth(k.turn)) : [0, 0, 0, 1] as Q, hidden: false };
  return { ...s, hidden: !!k.hide };
}
/** A moving part at a time of a clip. One that has no row in it stands at rest. */
export function clipAt(m: Move, c: Clip, ms: number): Stand {
  const keys = c.rows.find(r => r.move === m.group)?.keys;
  if (!keys) return { place: [0, 0, 0], turn: [0, 0, 0, 1], hidden: !!m.hidden };
  const i = keys.filter(k => k.at <= ms).length - 1, a = keys[Math.max(0, i)]!, b = keys[i + 1];
  if (i < 0 || !b || a.ease === "Step") return stand(m, a);
  let t = (ms - a.at) / (b.at - a.at);
  if (!a.ease) t = t * t * (3 - 2 * t);
  if (a.along !== undefined && b.along !== undefined) return { ...moveAt(m, a.along + (b.along - a.along) * t), hidden: !!a.hide };
  const p = stand(m, a), q = stand(m, b);
  return { place: p.place.map((n, k) => n + (q.place[k]! - n) * t) as V, turn: between(p.turn, q.turn, t), hidden: p.hidden };
}
