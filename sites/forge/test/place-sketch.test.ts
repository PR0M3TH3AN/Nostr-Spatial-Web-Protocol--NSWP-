import { readFileSync } from "node:fs";
import * as T from "three";
import { it, expect } from "vitest";
import { levelRecipe } from "../place-levels.js";
import { placeScene } from "../bake-place-scene.js";
import { gather, readPlace } from "../src/place-file.js";

it("keeps the Orchard ceiling and floor indoors where all three corners are in the outside picture", async () => {
  const { b, studio } = await placeScene(await levelRecipe("orchard"));
  const { rooms, programs } = b.coatings.shade;
  const file = gather(await readPlace(readFileSync(new URL("../places/orchard-built.light", import.meta.url))));
  const place = rooms.place;
  place.add(file, studio);
  place.show("built");
  rooms.enabled = true;
  programs.now();
  const room = (p: T.Vector3) => file.book.rooms.findIndex(r => p.toArray().every((v, k) =>
    v >= Math.fround(r.min[k]!) && v <= Math.fround(r.max[k]!)));
  const found = [];
  const lamp = b.roomPoints[0]!.position;
  b.sketches.facets((a, b, c) => {
    const n = new T.Triangle(a, b, c).getNormal(new T.Vector3());
    if (Math.abs(n.y) < .999) return;
    const at = new T.Ray(lamp, n.clone().negate()).intersectTriangle(a, b, c, false, new T.Vector3());
    if (!at || room(at.addScaledVector(n, .06)) !== 0) return;
    found.push(n.y);
    for (const v of [a, b, c]) {
      expect(room(v.clone().addScaledVector(n, .06))).toBe(1);
      const { min, max } = file.book.rooms[0]!;
      expect(Math.abs(v.y - (n.y > 0 ? min[1] : max[1]))).toBeLessThan(.001);
      expect(Math.max(min[0]-v.x, v.x-max[0], min[2]-v.z, v.z-max[2])).toBeCloseTo(.11);
    }
  });
  expect(found.sort()).toEqual([-1, 1]);
  const mat = b.sketches.mesh.material as T.Material;
  const lib = T.ShaderLib.lambert;
  const shader = { ...lib, uniforms: { ...lib.uniforms }, defines: (mat as T.MeshLambertMaterial).defines } as T.WebGLProgramParametersWithUniforms;
  mat.onBeforeCompile(shader, {} as T.WebGLRenderer);
  // A flat varying from any corner alone would take the outdoor lamp PLUS live ambient and bypass the ceiling roll-off.
  expect(shader.vertexShader.includes("fgShareSlab(position,normal);")).toBe(true);
  expect(shader.vertexShader).toContain("fgPlacePast=fgPlaceRoom");
  expect(shader.fragmentShader).toContain("fgPlaceRoom=(fgPlaceRooms>>6)-2");
  place.dispose();
});
