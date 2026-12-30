import { expect, it } from "vitest";
import { sceneCues, nearReach } from "../src/world-play.js";
import { playable } from "../src/story-data.js";
import { labScene } from "../src/story-stop.js";
import { recipeText } from "../src/voxel/recipe.js";

it("the lab in Dev Worlds can be played, and begins only once somebody walks up to it", () => {
  const r = labScene().recipe, s = r.studio!, door = s.entities![0]!, at = (id: number) => { const c = s.cast!.find((v) => v.id === id)!; return { x: c.x / 1000, y: 0, z: c.z / 1000 }; };
  expect([r.format, JSON.parse(recipeText(r)).format, playable(s).map((v) => v.lines.length), sceneCues(s, at)[0]!.when]).toEqual([58, 58, [4], "near"]);
  const away = Math.hypot(at(s.cast![0]!.id).x - door.x / 1000, at(s.cast![0]!.id).z - door.z / 1000);
  expect(away).toBeGreaterThan(nearReach + 1); expect(away).toBeLessThan(8);
});
