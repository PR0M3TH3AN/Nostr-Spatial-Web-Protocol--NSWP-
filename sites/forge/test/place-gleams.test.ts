import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { levelRecipe } from "../place-levels.js";
import { levelPlace, placeScene } from "../bake-place-scene.js";
import { gather, readPlace } from "../src/place-file.js";

async function light(id: string) {
  const { b, models } = await placeScene(await levelRecipe(id));
  const place = b.coatings.shade.rooms.place;
  place.add(gather(await readPlace(readFileSync(new URL(`../places/${id}-built.light`, import.meta.url)))));
  expect(place.show("built")).toBe(true);
  const frame = () => place.frame(b, { fixtures: new Map(), list: [], models });
  frame();
  const book = place.uniforms.fgPlaceBook.value!, sent = book.version;
  frame();
  expect(book.version).toBe(sent);
  // The second line is static. Each pair is a position with reach, then linear RGB with the main lamp flag.
  const row = (room: number) => {
    const data = book.image.data as unknown as Float32Array;
    const list = [];
    for (let i = 0; i < 8; i++) {
      const at = 4 * (256 + 16 * room + 2 * i);
      if (!data[at + 3]) break;
      const id = b.roomPoints.findIndex(({ position: p }) => p.toArray().every((x, k) => Math.abs(x - data[at + k]!) < .001));
      expect(id).toBeGreaterThanOrEqual(0);
      expect(data[at + 3]).toBeCloseTo(b.roomFixtures[id]!.range / 1000);
      expect(Math.max(...data.slice(at + 4, at + 7))).toBeGreaterThan(0);
      list.push({ id, main: Number(data[at + 7] === 1) });
    }
    return list;
  };
  return { row, place };
}

it("keeps the tubes above both halves of the flood and the one reflected across the open stair", async () => {
  const { row, place } = await light("bunker");
  try {
    // Both Studio water meshes belong to 8 even where they extend into 10. The puddle in 12 sees 22, not just 23.
    expect(row(8).filter(l => l.main)).toEqual([{ id: 16, main: 1 }]);
    expect(row(8).map(l => l.id)).toEqual(expect.arrayContaining([17, 18, 20]));
    expect(row(10)[0]).toEqual({ id: 20, main: 1 });
    expect(row(12).map(l => l.id)).toEqual(expect.arrayContaining([22, 23]));
    expect(row(12).map(l => l.id)).not.toContain(18);
  } finally { place.dispose(); }
});

it("keeps the lamp on the table even though the taproom's main lamp hangs across the room", async () => {
  const { row, place } = await light("lantern");
  try {
    expect(row(0)[0]).toEqual({ id: 0, main: 1 });
    expect(row(0)).toContainEqual({ id: 6, main: 0 });
  } finally { place.dispose(); }
});

it("uses the point lamps' own distance, color and direction for the gleam alone", async () => {
  const { placeChunk } = await import("../src/place-light.js");
  const code = placeChunk("if (any(notEqual(pointLight.color,vec3(0.))) && true){}");
  const gloss = code.slice(code.indexOf("#ifdef STANDARD"), code.lastIndexOf("#endif"));
  expect(gloss).toContain("texelFetch(fgPlaceBook");
  expect(gloss).toContain("getDistanceAttenuation");
  expect(gloss).toContain("BRDF_GGX");
  expect(gloss).not.toContain("directDiffuse");
});

it("hangs the lights at Lantern Tarn above the terrain like the page", async () => {
  const job = await levelPlace("lantern-tarn");
  expect(job.lamps.slice(0, 5).map(l => Math.round(l.at[1] * 1000))).toEqual([6257, 6695, 6662, 6746, 7012]);
});
