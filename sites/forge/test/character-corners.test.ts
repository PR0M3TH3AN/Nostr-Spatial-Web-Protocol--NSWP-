// Whoever walks turns over a few steps at a corner. Where they are, and when, is as it was.
import { expect, it } from "vitest";
import { chrRoam, chrTrack, chrTravel, type ChrPoint, type ChrRoute } from "../src/character-level-route.js";

const at = (x: number, z: number, y = 0): ChrPoint => ({ x, y, z }), root = () => ({ x: 0, y: 0, z: 0, yaw: 0 });
const by = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) * 180 / Math.PI;
const ways: Record<string, ChrPoint[]> = {
  "a right angle": [at(0, 0), at(0, 3), at(3, 3)],
  "a square, round and round": [at(0, 0), at(0, 3), at(3, 3), at(3, 0), at(0, 0)],
  "the other way around": [at(0, 0), at(3, 0), at(3, 3), at(0, 3), at(0, 0)],
  "to the end and back": [at(0, 0), at(0, 3), at(0, 0)],
  "small steps to and fro, with one place twice": [at(0, 0), at(.36, .36), at(.36, .36), at(.72, .36), at(.72, .72), at(1.08, 1.08), at(1.08, 2), at(0, 0)],
};
const closed = (r: ChrRoute) => r.around !== undefined;
/** The largest step from one picture to the next, at a meter a second and 72 pictures, for three times around. */
function sharpest(r: ChrRoute) {
  let most = 0, was: number | undefined; const p = root();
  const pictures = 72 * r.length * (closed(r) ? 3 : 1);
  for (let i = 0; i < pictures; i++) { if (closed(r)) chrRoam(r, { id: 7 } as never, i / 72, 1, p); else chrTravel(r, i / 72, p); if (was !== undefined) most = Math.max(most, by(p.yaw, was)); was = p.yaw; }
  return most;
}
it.each(Object.entries(ways))("never turns at once: %s", (name, points) => {
  // Straight back takes 0.9 m, which is 2.8 degrees from one picture to the next. Two corners closer together than that add up.
  expect(sharpest(chrTrack(points))).toBeLessThan(name.startsWith("small steps") ? 4 : 3);
});
it.each(Object.entries(ways))("is where it always was at every moment, on the way itself: %s", (_, points) => {
  const r = chrTrack(points), p = root(); let gone = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!, long = Math.hypot(b.x - a.x, b.z - a.z);
    for (const t of long ? [0, .25, .5, .9] : []) { chrTravel(r, gone + t * long, p); expect(p.x).toBeCloseTo(a.x + t * (b.x - a.x), 9); expect(p.z).toBeCloseTo(a.z + t * (b.z - a.z), 9); }
    gone += long;
  }
  expect(r.length).toBeCloseTo(gone, 9);
  chrTravel(r, r.length, p); expect([p.x, p.z]).toEqual([points.at(-1)!.x, points.at(-1)!.z]);
});
it("faces straight ahead away from corners, and halfway between at one", () => {
  const r = chrTrack(ways["a right angle"]!), yaw = (d: number) => { const p = root(); chrTravel(r, d, p); return Math.round(p.yaw * 180 / Math.PI); };
  expect([yaw(0), yaw(2.5), yaw(3), yaw(3.5), yaw(6)]).toEqual([0, 0, 45, 90, 90]);
});
