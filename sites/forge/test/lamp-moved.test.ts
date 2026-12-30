import * as T from "three";
import { afterEach, expect, it, vi } from "vitest";
import { roomDaylight } from "../../../trials/forge-room-scene.mjs";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { checked } from "../src/library.js";

afterEach(() => vi.unstubAllGlobals());

const lamp = (x: number, z: number) => ({ x, y: 2400, z, power: 20, range: 6000, color: 0xffffff });
function room() {
  let now = 1000;
  vi.stubGlobal("performance", { now: () => now });
  const b = new Blockout(new T.Scene(), new T.Group(), groundMaterial()), scene = roomDaylight(), eye = new T.Vector3(0, 1.7, 0);
  const put = (...lights: ReturnType<typeof lamp>[]) => { const next = structuredClone(scene); next.studio.lights = lights; b.apply(checked(next).studio!); };
  const later = (ms: number) => { now += ms; b.viewer(eye); };
  const owner = (n: number) => [...b.roomOwners].indexOf(n);
  return { b, put, later, owner, x: (n: number) => b.roomLamps[owner(n)]!.position.x };
}

it("leaves every lamp in its place in the shader while one of them is moved past another", () => {
  const { b, put, later } = room(), rest = [lamp(2000, 0), lamp(-3000, 0), lamp(0, 3000), lamp(0, -3500), lamp(8000, 0)];
  put(lamp(1000, 0), ...rest); later(16);
  const was = [...b.roomOwners];
  for (let x = 1040; x < 2400; x += 40) { put(lamp(x, 0), ...rest); later(16); expect([...b.roomOwners]).toEqual(was); }
});

it("takes a small step at once and glides over a large one, an undo's too", () => {
  const { put, later, x } = room();
  put(lamp(0, 0)); later(16);
  put(lamp(40, 0)); expect(x(0)).toBeCloseTo(.04);
  put(lamp(1040, 0)); later(16);
  let last = x(0); expect(last).toBeLessThan(.06);
  for (let i = 0; i < 64; i++) { later(16); expect(x(0) - last).toBeGreaterThanOrEqual(0); expect(x(0) - last).toBeLessThan(.04); last = x(0); }
  expect(last).toBeCloseTo(1.04);
  // Pushed back halfway: it turns round where it is.
  put(lamp(40, 0)); for (let i = 0; i < 25; i++) later(16); const half = x(0); put(lamp(1040, 0)); expect(x(0)).toBeCloseTo(half);
});

it("glides in no larger steps where the pictures come slowly", () => {
  const { put, later, x } = room();
  put(lamp(0, 0)); later(16); put(lamp(1000, 0));
  let last = x(0);
  for (let i = 0; i < 50; i++) { later(90); expect(x(0) - last).toBeLessThan(.04); last = x(0); }
  expect(last).toBeCloseTo(1);
});

it("doesn't glide to a lamp of another layout", () => {
  const { put, x } = room();
  put(lamp(0, 0)); put(lamp(1000, 0), lamp(-1000, 0)); expect(x(0)).toBeCloseTo(1);
});
