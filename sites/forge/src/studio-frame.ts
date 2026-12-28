// Where the points of a part stand in its model. No three.js, for scripts and workers.
import type { Model, Part } from "./studio-model.js";
type V = [number, number, number];

const spin = (n: number) => [Math.cos(n * Math.PI / 180), Math.sin(n * Math.PI / 180)] as const;
/** The three rows of a turn round y, then x, then z, in degrees: the order three.js calls YXZ. */
export function turned(x: number, y: number, z: number): [V, V, V] {
  const [a, b] = spin(x), [c, d] = spin(y), [e, f] = spin(z);
  return [[c * e + d * b * f, d * b * e - c * f, d * a], [a * f, a * e, -b], [c * b * f - d * e, d * f + c * b * e, c * a]];
}
/** Takes a place in the part's own box, each side from -0.5 to 0.5, to mm in the model. */
export function frame(p: Part) {
  const [r, s, t] = turned((p.tilt?.[0] ?? 0) / 100, p.yaw + (p.tilt?.[1] ?? 0) / 100, (p.tilt?.[2] ?? 0) / 100);
  const o = [p.x, p.y, p.z].map((n, i) => n + (p.nudge?.[i] ?? 0) / 10) as V;
  return ([x, y, z]: V): V => {
    x *= p.width; y *= p.height; z *= p.depth;
    return [o[0] + r[0] * x + r[1] * y + r[2] * z, o[1] + s[0] * x + s[1] * y + s[2] * z, o[2] + t[0] * x + t[1] * y + t[2] * z];
  };
}
/** Parts of a group that is hidden at rest: a loose round, a casing. They are drawn only in a clip. */
export const hiddenAtRest = (m: Model, p: Part) => !!m.moves && !!p.path?.some(id => m.moves!.some(o => o.hidden && o.group === id));
