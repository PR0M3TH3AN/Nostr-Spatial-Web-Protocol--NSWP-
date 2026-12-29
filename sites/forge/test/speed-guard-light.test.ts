import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { expect, it } from "vitest";
import { readPlace } from "../src/place-file.js";
import { PlaceLight } from "../src/place-light.js";

it("sends just one RGBA texel for the bulb and retains every table entry across queued edits and context loss", () => {
  const place = new PlaceLight(), canvas = new EventTarget();
  place.watch(canvas);
  for (const name of ["built","evening"])
    place.add(readPlace(gunzipSync(readFileSync(new URL("../places/guard-"+name+".light", import.meta.url)))));
  const buffers = new Map<string,Float32Array>();
  const lamp = {x:4,y:2.25,z:6};
  let seed = 63;
  const random = () => ((seed = (1664525*seed+1013904223)>>>0)/4294967296);
  for (let i=0; i<256; i++) {
    const name = i%8<4 ? "evening" : "built";
    place.show(name);
    const t = place.uniforms.fgPlaceBook.value!, raw = t.image.data as unknown as Float32Array;
    if (i%59===28) {
      place.level(lamp, random());
      place.send();
      canvas.dispatchEvent(new Event("webglcontextrestored"));
      buffers.clear();
    }
    if (i%3===2) {
      place.beside[Math.floor(random()*13)]!.set(random(),random(),random(),random());
      place.send();
    }
    place.level(lamp, random());
    place.send();
    let gpu = buffers.get(name);
    if (!gpu) {
      expect(t.updateRanges).toHaveLength(0);
      buffers.set(name, gpu = raw.slice());
    } else {
      expect(t.updateRanges).toHaveLength(1);
      const {start,count} = t.updateRanges[0]!;
      expect(start%4).toBe(0);
      expect(start+count).toBeLessThanOrEqual(4*t.image.width);
      if (i%3!==2 && i%4!==0) expect(count).toBe(4);
      gpu.set(raw.subarray(start,start+count),start);
    }
    expect(Buffer.from(gpu.buffer).equals(Buffer.from(raw.buffer))).toBe(true);
    t.clearUpdateRanges();
    t.onUpdate?.(t);
  }
  place.dispose();
},30000);
