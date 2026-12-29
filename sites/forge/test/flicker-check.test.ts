// What the release check in trials/forge-flicker.mjs calls flicker. Its comparison runs here by itself, on made-up pictures.
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import * as T from "three";
import { expect, it } from "vitest";
import { reflectionGLSL, roomGroundGLSL } from "../src/local-reflection.js";

const file = readFileSync(new URL("../../../trials/forge-flicker.mjs", import.meta.url), "utf8");
const code = file.slice(file.indexOf("function look("), file.indexOf("const browser ="));
const red = 0xff0000ff, blue = 0xffff0000, dark = 0xff112233, light = 0xffd0d0d0;
/** The color of a pixel, by the step of 4 mm and whether it is the second look of the two. */
function spots(color: (x: number, y: number, step: number, second: boolean) => number) {
  let far = 0;
  const gl = { readPixels(_x: number, _y: number, w: number, h: number, _f: number, _t: number, into: Uint8Array) {
    const step = Math.round(far / .004), second = far - step * .004 > .00001, pixels = new Uint32Array(into.buffer).fill(dark);
    for (let y = 800; y < 864; y++) for (let x = 700; x < 900; x++) pixels[y * w + x] = color(x, y, step, second);
    expect(h).toBe(1760);
  } };
  const renderer = { domElement: { width: 900, height: 700 }, getContext: () => gl, getPixelRatio: () => 1, setSize() {}, setPixelRatio() {}, render(_: unknown, c: T.PerspectiveCamera) { far = c.position.length(); } };
  const window = { __eye: { cam: new T.PerspectiveCamera(90, 1, .05, 700), scene: { traverseVisible() {} } }, __forge: { theForge: () => ({ renderer, blockout: {} }) } };
  const document = { createElement: () => ({ getContext: () => ({ drawImage() {} }), toDataURL: () => "data:" }) };
  const seen = runInNewContext("(" + code + ")", { window, document, Uint32Array, Uint8Array, Uint16Array })({ eye: [0, 0, 0], to: [0, 0, -1] });
  expect(seen.restless).toBe(0);
  return seen.spots.length as number;
}
it("tells two faces that take turns, whatever their colors", () => {
  const turns = (one: number, other: number) => spots((x, _, __, second) => (second !== (x % 2 > 0) ? one : other));
  expect(turns(red, dark)).toBe(1);
  // Neither is lighter than the other.
  expect(turns(red, blue)).toBe(1);
  expect(turns(0xff00ff00, blue)).toBe(1);
});
it("tells a patch that changes only from step to step", () => {
  expect(spots((_, __, step) => (step % 2 ? red : dark))).toBe(1);
});
it("lets pass what only moves by", () => {
  // An edge, 3 or 40 pixels a step, that a few pixels of the second look have reached already.
  for (const speed of [3, 40]) expect(spots((x, y, step, second) => (x < 720 + speed * step + (second && y % 16 === 0 ? 1 : 0) ? light : dark))).toBe(0);
  // Boards with dark gaps, and a post in front of something light.
  expect(spots((x, _, step) => ((x + 3 * step) % 40 < 3 ? dark : light))).toBe(0);
  expect(spots((x, _, step) => (Math.abs(x - 740 - 20 * step) < 9 ? dark : light))).toBe(0);
});

it("judges a reflection zone's edge a centimeter off the surface, however far the map is zoomed out", () => {
  for (const code of [reflectionGLSL, roomGroundGLSL]) {
    expect(code).toContain("vec3 off=mat3(roomInverse)*(vec4(norm,0.)*viewMatrix).xyz;");
    expect(code).toContain("abs(offset+off*(.01/max(length(off),.00001)))");
  }
  // The same sum here, for a map at a scale and an angle, a zone of 4 m each way and a face that looks along +x.
  for (const scale of [1, .017]) for (const angle of [0, .7]) {
    const model = new T.Matrix4().makeRotationY(angle).scale(new T.Vector3().setScalar(scale)), inverse = model.clone().invert();
    const normal = new T.Vector3(1, 0, 0).transformDirection(model), inside = (x: number, n = normal) => {
      const off = n.clone().applyMatrix3(new T.Matrix3().setFromMatrix4(inverse)), offset = new T.Vector3(x, 0, 0).applyMatrix4(model).applyMatrix4(inverse);
      return offset.addScaledVector(off, .01 / Math.max(off.length(), .00001)).x <= 4;
    };
    expect([3.7, 3.98, 4].map((x) => inside(x))).toEqual([true, true, false]);
    expect(inside(4.0, normal.clone().negate())).toBe(true);
    expect(inside(3.99, new T.Vector3())).toBe(true);
  }
});
