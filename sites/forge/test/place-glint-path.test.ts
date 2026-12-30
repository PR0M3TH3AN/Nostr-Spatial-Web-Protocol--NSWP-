import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { placeScene } from "../bake-place-scene.js";
import { levelRecipe } from "../place-levels.js";
import { gather, readPlace } from "../src/place-file.js";
import { boxTracer } from "../src/room-share-bake.js";

it("the vault tube reaches the flood through the door but not under the wall", async () => {
  const { b, models } = await placeScene(await levelRecipe("bunker"));
  const { place } = b.coatings.shade.rooms;
  place.add(gather(await readPlace(readFileSync(new URL("../places/bunker-built.light", import.meta.url)))));
  place.show("built");
  place.frame(b, { models, fixtures: new Map(), list: [] });
  const data = place.uniforms.fgPlaceBook.value!.image.data as unknown as Float32Array;
  const blocked = boxTracer(b.coatings.shade.contacts.sources.map(({ p, half, cos, sin }) =>
    ({ x: p.x, y: p.y, z: p.z, w: half.x, h: half.y, d: half.z, c: cos, s: sin })));
  const gleam = (room: number, id: number) => {
    const bulb = b.roomPoints[id]!.position;
    const first = 4 * (256 + room * 16);
    const at = first + 8 * Array.from({length: 8}, (_, k) => k).find(k =>
      bulb.toArray().every((v, i) => Math.abs(data[first + 8*k + i]! - v) < .001))!;
    expect(data[at + 3]).toBeGreaterThan(0);
    const path = -data[at + 7]!;
    return (x: number, y: number, z: number) => {
      const u = x-bulb.x, v = y-bulb.y, w = z-bulb.z, d = Math.hypot(u,v,w);
      const clear = !blocked(bulb.x,bulb.y,bulb.z,u/d,v/d,w/d,d);
      let shines = true;
      for(let j=0; j<path%16; j++){
        const p = 4*(Math.floor(path/16)+j);
        if (u*data[p]!+v*data[p+1]!+w*data[p+2]! > data[p+3]!) shines = false;
      }
      return { clear, shines };
    };
  };
  // The flood's diffuse picture belongs to room 8, but its far end
  // gets local specular light from the room it actually reaches.
  const start = place.uniforms.fgPlaceAt.value.z;
  const flooded = Array.from({ length: 256 }, (_, k) => 4*(start + 2*k)).find(p =>
    [3.1,-2.84,-22.2].every((v,i) => Math.abs(data[p+i]! - v) < .001));
  expect(flooded).toBeDefined();
  const packed = data[flooded!+3]!;
  expect(packed & 127).toBe(9);
  expect((packed >> 7) & 127).toBeLessThanOrEqual(10);
  expect(packed >> 14).toBeGreaterThan(10);
  const tube = gleam(8,20);
  expect(tube(5.2,-2.84,-21.41)).toEqual({ clear:false, shines:false });
  expect(tube(7.5,-2.84,-22.1)).toEqual({ clear:true, shines:true });
  expect(gleam(12,22)(15,.005,-14.59)).toEqual({ clear:true, shines:true });
  for(let x=1.8;x<13.4;x+=.08)for(let z=-23.7;z<-21;z+=.08){
    const {clear,shines}=tube(x,-2.84,z);
    if(shines && !clear)throw Error(`leak at ${x},${z}`);
  }
  place.dispose();
});
