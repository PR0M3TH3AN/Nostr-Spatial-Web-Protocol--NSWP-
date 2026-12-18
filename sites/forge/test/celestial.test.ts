import { expect, it } from "vitest";
import { collections, decodeKit, encodeKit } from "../src/catalog.js";
import { day, noon } from "../src/environment.js";
import { Celestial, packGlobe } from "../src/celestial.js";
import { studio, layout } from "../src/voxel/studio.js";
import { normalize } from "../src/voxel/recipe.js";
import { applyEdit, difference } from "../src/collaboration.js";

const globe = packGlobe(new Uint8ClampedArray(64*64*4).fill(255));
const planet = { ...noon, body:"Planet" as const, space:true, rings:true, globe };

it("round-trips a bounded map through a kit and only references it on live sky edits", async () => {
  const kit = { ...collections[5], atmosphere: planet };
  const code = await encodeKit(kit);
  expect(code.length).toBeLessThan(24576);
  expect(await decodeKit(code)).toEqual(kit);
  const before = layout({ ...studio(), atmosphere: planet });
  const after = layout({ ...before, atmosphere:{ ...planet, phase:25 } });
  const patch = difference(before, after);
  expect(JSON.stringify(patch).length).toBeLessThan(3200);
  expect(applyEdit(normalize({ seed:1, studio:before }), patch).studio).toEqual(after);
  expect(() => difference(studio(), after)).toThrow("End co-op");
  expect(() => applyEdit(normalize({ seed:1, studio:studio() }), patch)).toThrow("Missing planet map");
});

it("rejects malformed celestial settings and disposes the replaced texture", () => {
  for (const extra of [
    { globe:"https://example.org/image.png" }, { globe:globe.slice(0,-2)+"Z=" },
    { stars:-1 }, { phase:101 }, { diameter:0 }, { cycle:121 }, { bearing:360 }, { altitude:91 },
    { body:"Custom" }, { rings:1 }, { space:"on" },
  ]) expect(() => day({ ...planet,...extra } as typeof planet)).toThrow();
  const sky = new Celestial();
  sky.apply(planet, 1, 0);
  const map = sky.uniforms.globeMap.value!;
  expect(Array.from(map.image.data.slice(0,4))).toEqual([255,255,255,255]);
  let released = false;
  map.addEventListener("dispose", () => { released = true; });
  sky.apply({ ...planet, phase:10 }, 1, 0);
  expect(sky.uniforms.globeMap.value).toBe(map);
  sky.apply({ ...planet, body:"Moon" }, 1, 0);
  expect(released).toBe(true);
  expect(sky.uniforms.globeMap.value).toBeNull();
});
