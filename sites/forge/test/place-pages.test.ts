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
  // Grouped slots carry ranges, even when an individual room goes dark.
  for (const key of ["fgPlaceMin", "fgPlaceMax"] as const)
    expect(place.shaderUniforms[key].value).toEqual(Float32Array.from(u[key].value.flatMap(v => v.toArray())));
  expect(row(1,33)[3]).toBe(0);
  expect(row(1,1)[3]).toBe(span[1]);
  place.dispose();
});

it("uses the per-vertex air search only for unresolved furniture and wall lighting",()=>{
  // The same padding used for doorway neighbours must guard individual
  // and grouped slots, including the first slot and a live room.
  const gap=placeVertex.match(/max\(under\[k\],over\[k\]\)<([.0-9]+)/)?.[1];
  expect(gap).toBeDefined();
  expect(placeVertex).toContain(`if(any(greaterThan(max(a.xyz-p,p-b.xyz),vec3(${gap}))))continue;`);
  const piece=placeVertex.slice(placeVertex.indexOf("bool fgPiecePlaced("),placeVertex.indexOf("void fgPlaceLamps("));
  expect(piece).toContain("if(!fgPlaceOn||origin.x>1e8)return false;");
  expect(piece).toContain("fgPlaceBound(1,home).w<=0.)return false;");
  expect(piece).not.toContain("fgPlaceAir(");
  expect(piece).toContain("fgPlaceB=vec4(float(int(of.w)>>7),0.,0.,0.)");
  expect(placeVertex).toContain("if(!fgPiecePlaced(origin))fgPlaceAir(p,n);");
  const plane=placeVertex.slice(placeVertex.indexOf("void fgPlanePlaced("),placeVertex.indexOf("bool fgPiecePlaced("));
  expect(plane).not.toContain("fgPlaceAir(p,n);");
  expect(plane).toContain("if(room<0){fgPlaceRoom=fgPlaceIn(p+n*.06);fgPlaceK=room;return;}");
  expect(plane.indexOf("if(i==0&&abs(n.y)>.5)continue;")).toBeGreaterThan(0);
  expect(plane.indexOf("if(i==0&&abs(n.y)>.5)continue;")).toBeLessThan(plane.indexOf("int at=fgPlaceIn(e);"));
});
