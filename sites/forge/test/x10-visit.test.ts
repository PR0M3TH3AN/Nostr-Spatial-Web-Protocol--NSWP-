import { afterEach, expect, it, vi } from "vitest";
import { Group, PerspectiveCamera, Scene, Vector3 } from "three";
import { visit } from "../src/x10-visit.js";
import { x10 } from "../src/x10-spots.js";

afterEach(() => vi.useRealTimers());
const deg = 180 / Math.PI;

function stand(yaw: number, flipped = false) {
  vi.useFakeTimers();
  const scene = new Scene(), camera = new PerspectiveCamera(), rig = new Group(), group = new Group();
  scene.add(rig, group); rig.add(camera);
  // As the kit's stick leaves it: one angle, whatever its size.
  if (flipped) rig.rotation.set(Math.PI, Math.PI - yaw / deg, Math.PI); else rig.rotation.y = yaw / deg;
  rig.position.set(-2, 0, 4); camera.position.set(.04, 1.6, -.15); camera.rotation.y = .3;
  const forge = { group, groundOffset: 1.3, standingTest: undefined as (() => void) | undefined };
  const kit = { scene, head: new Vector3(), drawnWith: { camera, renderer: { xr: { isPresenting: true } } } };
  const v = visit(kit as never, forge as never);
  const faces = () => { const d = camera.getWorldDirection(new Vector3()); return Math.atan2(-d.x, -d.z); };
  const off = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) * deg;
  const go = async (spot?: (typeof x10)[number]) => { const done = v.move(spot); vi.advanceTimersByTime(250); await done; };
  return { v, rig, forge, faces, off, go };
}

it.each([-85, -91, -130, -164, 95, 140, 180, 400])("looks where every place says, however far the stick had turned: %d degrees", async (yaw) => {
  const s = stand(yaw), before = [s.rig.rotation.x, s.rig.rotation.y, s.rig.rotation.z], looked = s.faces();
  for (const spot of [...x10, ...x10]) {
    await s.go(spot);
    s.forge.standingTest!();
    expect(s.off(s.faces(), spot.yaw / deg), spot.id).toBeLessThan(.01);
  }
  s.v.restore();
  expect(s.off(s.faces(), looked)).toBeLessThan(.01);
  // The stick adds to this angle afterwards, so it has to be the very one it left.
  [s.rig.rotation.x, s.rig.rotation.y, s.rig.rotation.z].forEach((a, i) => expect(a).toBeCloseTo(before[i]!, 9));
  s.rig.rotation.y += .5;
  const d = s.faces() - looked;
  expect(Math.atan2(Math.sin(d), Math.cos(d))).toBeCloseTo(.5, 6);
});

it("looks right too where something else has already written the heading as two half turns", async () => {
  const s = stand(150, true);
  await s.go(x10[0]);
  expect(s.off(s.faces(), x10[0]!.yaw / deg)).toBeLessThan(.01);
  s.v.restore();
});
