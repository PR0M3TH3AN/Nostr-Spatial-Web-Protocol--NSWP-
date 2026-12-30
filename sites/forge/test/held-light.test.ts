import * as T from "three";
import { expect, it } from "vitest";
import { itemLight, takesItemLight } from "nswp-sdk/three";
import { HeldLight } from "../src/held-light.js";
import { Shade } from "../src/shade.js";

it("gives a held thing the place's air to reflect, no second glint of the lamp, and nothing once the place is another", () => {
  // Nobody asked before the place was there, and the thing was drawn already: its program has another name from then on.
  const steel = new T.MeshStandardMaterial(), thing = new T.Mesh(new T.BoxGeometry(), steel);
  takesItemLight(thing); new Shade().loose(steel);
  const before = steel.customProgramCacheKey(), held = new HeldLight();
  expect(before).toContain("-forge-loose");
  expect(steel.customProgramCacheKey()).toContain("nswp-item-light");
  expect(steel.customProgramCacheKey()).not.toBe(before);
  const place = { air: (_: unknown, light: Float32Array) => { light.fill(.3); return 0; } }, light = itemLight();
  held.follow(place, new T.HemisphereLight(), new T.Vector3(0, 1.6, 0), new T.Vector3(0, 0, -1), new T.Group(), 0);
  expect([light.on, light.from[0]!.toFixed(2), light.glint.getHex()]).toEqual([1, "0.30", 0]);
  held.rest();
  expect(light.on).toBe(0);
});
