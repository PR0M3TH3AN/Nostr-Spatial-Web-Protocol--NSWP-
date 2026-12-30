import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { levelPlace } from "../bake-place-scene.js";
import { lightFile } from "../place-levels.js";
import { PlaceLight, placeTables, placeVertex } from "../src/place-light.js";
import { gather, readPlace } from "../src/place-file.js";

it("bakes Bellwater's interiors and outdoor light together under stable room IDs", async () => {
  const job = await levelPlace("bellwater640");
  expect(job.rooms.filter(r => !r.around)).toHaveLength(27);
  const raw = readFileSync(lightFile("bellwater640","built"));
  const file = gather(await readPlace(raw)), { book } = file;
  const place = new PlaceLight();
  place.add(file);
  expect(place.show("built")).toBe(true);
  const u = place.uniforms, texture = u.fgPlaceBook.value!, data = texture.image.data as unknown as Float32Array;
  const { entries, base, span } = placeTables(book);
  expect(entries).toBeLessThan(65536);
  console.log({ fileBytes: raw.length, chipBytes: place.bytes, entries });
  expect(u.fgPlaceInner.value).toBe(27);
  expect(u.fgPlaceMin.value).toHaveLength(16);
  expect(u.fgPlaceMax.value).toHaveLength(16);
  expect(placeVertex).toContain("fgPlaceMin[16],fgPlaceMax[16]");
  // Follow the vertex lookup across both page boundaries in both directions.
  const row = (kind: number, i: number) => {
    const at = 4 * (512 * Math.floor(i / 16) + kind * 16 + i % 16);
    return Array.from(data.subarray(at, at+4));
  };
  const version = texture.version;
  expect(book.rooms).toHaveLength(job.rooms.length);
  expect(book.from).toBe(job.from);
  for (const i of [...job.rooms.keys(), ...Array.from(job.rooms.keys()).reverse()]) {
    const r = job.rooms[i]!;
    const slot = u.fgPlaceMin.value.findIndex((lo, s) => lo.w < 0 && -1-lo.w <= i && i < u.fgPlaceMax.value[s]!.w);
    expect(slot).toBeGreaterThanOrEqual(0);
    const lo = u.fgPlaceMin.value[slot]!, hi = u.fgPlaceMax.value[slot]!;
    expect(r.min.every((v,k) => lo.getComponent(k) <= v && hi.getComponent(k) >= r.max[k]!)).toBe(true);
    expect(row(0,i)).toEqual([...r.min.map(Math.fround), base[i]]);
    expect(row(1,i)).toEqual([...r.max.map(Math.fround), span[i]]);
    expect(row(3,i)).toEqual([...book.rooms[i]!.airAt, 0]);
    expect(row(4,i)).toEqual([...book.rooms[i]!.lamp.map(Math.fround), 1]);
    expect(book.rooms[i]!.min).toEqual(r.min);
    expect(book.rooms[i]!.max).toEqual(r.max);
  }
  expect(texture.version).toBe(version);
  place.lampOf(16).w = .75;
  place.leave(33);
  expect(row(4,16)[3]).toBe(.75);
  expect(row(4,0)[3]).toBe(1);
  expect(row(1,33)[3]).toBe(0);
  expect(row(1,1)[3]).toBe(span[1]);
  place.dispose();
});
