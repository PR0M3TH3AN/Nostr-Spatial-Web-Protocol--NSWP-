import * as T from "three";
import { expect, it } from "vitest";
import { placeLow, placeSpan } from "../src/place-bake.js";
import type { PlaceBook } from "../src/place-file.js";
import { PlaceLight } from "../src/place-light.js";
import { sampleBaked } from "../src/particle-radiance.js";

// Two banks of rooms sharing one real 3D texture, with an exterior volume at the end.
function fixture() {
  const rooms: PlaceBook["rooms"] = [];
  for (let i = 0; i < 18; i++) rooms.push({
    key: String(i), min: [3*i,0,0], max: [3*i+2,2,2], pitch:.1, main:0, lamp:[3*i+1,2,1],
    air:[2,2,2], airAt:[0,0,12*i], around: i === 17 ? true : undefined,
  });
  const book: PlaceBook = { mood:"warm", key:"room", rooms, walls:[1,1,1], furniture:[1,1,1],
    air:[2,2,12*rooms.length], sheets:[], pieces:[] };
  const air = Uint8Array.from({ length: 4*8*6*rooms.length }, (_, i) => (i*41 + (i >> 4)) % 256);
  const place = new PlaceLight();
  place.add({ book, air, walls:new Uint8Array(4), furniture:new Uint8Array(4) });
  return { place, air };
}

it("matches the original six-face air interpolation and lamp share across eight cells", () => {
  const { place, air } = fixture(), p = new T.Vector3(48.75,1.1,1.3);
  const rgb = new T.Color(), light = new Float32Array(18), lamp = new Float32Array(18);
  place.show("warm");
  for (const intensity of [0, .5, 1]) {
    place.lampOf(16).w = intensity;
    expect(place.air(p, light, lamp)).toBe(16);
    const expected = new Float32Array(18), part = new Float32Array(18);
    for (let corner = 0; corner < 8; corner++) {
      const w = (corner & 1 ? .25 : .75) * (corner & 2 ? .6 : .4) * (corner & 4 ? .8 : .2);
      for (let way = 0; way < 6; way++) {
        const offset = 4 * ((16*6 + way) * 8 + corner);
        const a = air[offset+3]! / 255;
        for (let c = 0; c < 3; c++) {
          const v = w * ((2 ** (placeSpan * air[offset+c]! / 255) - 1) * placeLow);
          part[3*way+c]! += v * a * intensity;
          expected[3*way+c]! += v * (a * intensity + 1 - a);
        }
      }
    }
    expect(light).toEqual(expected);
    expect(lamp).toEqual(part);
    expect(sampleBaked(place,p,rgb)).toBe(true);
    rgb.toArray().forEach((v,c) => expect(v).toBeCloseTo(expected.reduce((sum,x,i) => i%3===c ? sum+x : sum, 0)/6, 6));
  }
});

it("handles place transforms, fade and boundaries without sampling a neighbouring room", () => {
  const { place } = fixture(), out = new T.Color(), local = new T.Vector3(2,0,2);
  expect(sampleBaked(place,local,out)).toBe(false);
  place.arrive("warm");
  expect(sampleBaked(place,local,out)).toBe(false);
  place.come();
  expect(sampleBaked(place,local,out)).toBe(true);
  const reference = out.clone();
  const pos = new T.Vector3(1.5,.5,1.5);
  const transform = new T.Matrix4().makeRotationY(.54).scale(new T.Vector3(2,1,3)).setPosition(15,8,7);
  const world = pos.clone().applyMatrix4(transform), saved = world.clone();
  expect(sampleBaked(place,world,out,transform.invert(),.25)).toBe(true);
  expect(world).toEqual(saved);
  out.toArray().forEach((v,i) => expect(v).toBeCloseTo(.75 + reference.toArray()[i]!*.25, 6));
  expect(sampleBaked(place,local,out,undefined,0)).toBe(false);
  const prior = out.clone();
  expect(sampleBaked(place,new T.Vector3(2.01,0,2),out)).toBe(false);
  expect(sampleBaked(place,new T.Vector3(52,1,1),out)).toBe(false);
  place.leave(16);
  expect(sampleBaked(place,new T.Vector3(49,1,1),out)).toBe(false);
  expect(out).toEqual(prior);
  expect(sampleBaked(place,local,out)).toBe(true);
});
