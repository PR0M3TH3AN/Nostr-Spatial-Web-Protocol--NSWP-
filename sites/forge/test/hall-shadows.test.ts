// What stands in a hall's sun throws a whole shadow, and never lies in its own.
import { expect, it } from "vitest";
import * as T from "three";
import { exhibit, inTheSun } from "../src/quest-ground.js";

it("marks solid things as walls are marked, and leaves glass and leaves as they were", async () => {
  const group = new T.Group(), root = new T.Group();
  let shadows = 0;
  const forge = { group, blockout: { atmosphere: { invalidate: () => shadows++ } } } as never;
  const add = (...m: T.Material[]) => { const mesh = new T.Mesh(new T.BoxGeometry(), m.length > 1 ? m : m[0]); root.add(mesh); return mesh; };
  const paint = new T.MeshStandardMaterial(), glass = new T.MeshStandardMaterial({ transparent: true }), leaf = new T.MeshLambertMaterial({ side: T.DoubleSide }), card = new T.MeshLambertMaterial({ alphaTest: .4 }), sign = new T.MeshBasicMaterial();
  const van = add(paint, glass), pane = add(glass), bush = add(leaf); add(card); add(sign);
  const hall = inTheSun({ enter: () => exhibit(forge, root) } as never);
  await hall.enter!({} as never, forge);
  expect(paint.defines).toHaveProperty("FG_SOLID");
  for (const m of [glass, leaf, card, sign]) expect(m.defines ?? {}).not.toHaveProperty("FG_SOLID");
  expect([van.castShadow, van.receiveShadow, bush.castShadow, pane.castShadow]).toEqual([true, true, true, false]);
  // Marked once: a program isn't made again with every picture.
  const made = paint.version;
  hall.frame!(.01); hall.frame!(.01);
  expect([paint.version, shadows]).toEqual([made, 1]);
  // A finer model that comes late gets the same.
  const late = new T.MeshStandardMaterial();
  add(late); hall.frame!(.01);
  expect(late.defines).toHaveProperty("FG_SOLID");
  expect(shadows).toBe(2);
});
