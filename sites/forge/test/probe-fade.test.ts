import { expect, it, vi } from "vitest";
import * as T from "three";
import { AirVolume, tall, wide } from "../src/air-volume.js";
import { LightingProbes } from "../src/lighting-probes.js";
import { across, bytes, byteOf, fieldAt, neutral, sites, type Field } from "../src/probe-field.js";

vi.mock("../src/quest-budget.js", async original => ({
  ...await original<typeof import("../src/quest-budget.js")>(), questBudget: true,
}));

// Step the consumer directly so worker timing and the page clock cannot
// affect which bytes are visible in a picture.
function setup() {
  const air = new AirVolume();
  const light = new LightingProbes(air) as unknown as {
    take(job: { job: { probes: Field } }, goal: Uint8Array): void;
    ease(ms: number, renderer?: T.WebGLRenderer): void;
    data: Uint8Array; shown: Float32Array; easing: boolean;
    fading: { count: number[] };
  };
  const gpu = new Uint8Array(air.map.image.data!.length);
  const transfers: number[] = [];
  const renderer = {
    copyTextureToTexture(src: T.Data3DTexture, _dst: unknown, {min, max}: T.Box3, at: T.Vector3) {
      const {width, height, data} = src.image;
      transfers.push((max.x-min.x)*(max.y-min.y)*(max.z-min.z)*4);
      for (let z = min.z; z < max.z; z++) for (let y = min.y; y < max.y; y++) {
        const start = 4 * (min.x + width * (y + height*z));
        const out = 4 * (at.x + wide * (at.y + y-min.y + tall * (at.z + z-min.z)));
        gpu.set(data!.subarray(start, start + 4 * (max.x-min.x)), out);
      }
    },
  } as unknown as T.WebGLRenderer;
  const start = (goal: Uint8Array, x = 0) => light.take({job:{probes:fieldAt(x,0,0,1)}}, goal);
  return { air, light, start, gpu, transfers, frame: (ms:number) => light.ease(ms,renderer) };
}

it("revisits only the unfinished channel and sends just its row after a full placement", () => {
  const { light, start, transfers, frame } = setup();
  const goal = neutral();
  goal[byteOf(1,5,sites-1)+2] = 255;
  start(goal);
  frame(14);
  expect(light.fading.count).toEqual([0, 1]);
  frame(14);
  expect(transfers).toEqual([131072, across*4]);
  for (let i=0; i<30; i++) frame(100);
  expect(light.fading.count).toEqual([0, 0]);
  expect(light.easing).toBe(false);
  const count = transfers.length;
  frame(100);
  expect(transfers).toHaveLength(count);
});

it("matches the dense fade, visibility, upload and context restore bytes through a mid-fade move", () => {
  const { air, light, start, gpu, frame } = setup(), reference = new AirVolume();
  for (const x of [0, 1, -4]) {
    const goal = Uint8Array.from({length:bytes}, (_, i) => (i*37 + x*73) & 255);
    start(goal, x);
    const expected = light.data.slice(), shown = Float32Array.from(expected);
    for (const ms of [0, 14, 1, 25, 90, 5, 100]) {
      const part = 1-Math.exp(-ms/260);
      for (let level=0; level<2; level++) for (let i=byteOf(level,0,0); i<byteOf(level,6,0); i++) {
        const v=shown[i]!, to=goal[i]!;
        const next=Math.abs(to-v)<.6 ? to : v+(to-v)*part;
        shown[i]=next;
        expected[i]=Math.round(next);
      }
      frame(ms);
      reference.probes(expected);
      expect(Buffer.compare(light.data,expected)).toBe(0);
      expect(Buffer.compare(Buffer.from(light.shown.buffer),Buffer.from(shown.buffer))).toBe(0);
      expect(Buffer.compare(gpu,reference.map.image.data as Uint8Array)).toBe(0);
      expect(Buffer.compare(gpu,air.map.image.data as Uint8Array)).toBe(0);
    }
  }
});
