// Over the whole map a character is a few dots: a pin with its portrait stands there, equally large from everywhere, and takes the press.
import * as T from "three";
import { beforeEach, expect, it, vi } from "vitest";
import { ChrBadges, type ChrPin } from "../src/character-badges.js";

const drawn: unknown[] = [];
let cut: number[] = [];
beforeEach(() => {
  drawn.length = 0;
  const canvas = () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: (_, k) => k === "drawImage" ? (p: unknown, x: number, y: number, side: number) => { drawn.push(p); cut = [x, y, side]; } : () => {}, set: () => true }) });
  vi.stubGlobal("document", { createElement: canvas });
});
// Eight points wide: somebody tall in the middle.
const data = Uint8ClampedArray.from({ length: 8 * 8 * 4 }, (_, i) => { const x = (i >> 2) % 8, y = i >> 5; return x > 2 && x < 5 && y > 0 && y < 7 ? 200 : 60; });
const picture = { width: 8, height: 8, getContext: () => ({ getImageData: () => ({ data }) }) } as unknown as HTMLCanvasElement;
const dog = (more: Partial<ChrPin> = {}): ChrPin => ({ id: 4, x: 3, y: 0, z: -2, tall: 0.8, picture, chosen: false, ...more });
function map(high: number) {
  const group = new T.Group(), camera = new T.PerspectiveCamera(50, 1.6, 0.1, 500);
  group.position.set(5, 1, 7); group.scale.setScalar(0.5); group.updateMatrixWorld(true);
  camera.position.copy(group.localToWorld(new T.Vector3(3, high, -2)));
  camera.rotation.x = -Math.PI / 2; camera.updateMatrixWorld(true);
  return { group, camera, badges: new ChrBadges(group) };
}
it("stands over somebody small in the picture, and goes when one comes near", () => {
  const { group, camera, badges } = map(85);
  badges.update([dog()], camera);
  expect(badges.shown).toEqual([4]);
  const sprite = group.children[0] as T.Sprite;
  expect(sprite.position.toArray()).toEqual([3, 0, -2]);
  const size = sprite.scale.y;
  camera.position.copy(group.localToWorld(new T.Vector3(3, 42.5, -2))); camera.updateMatrixWorld(true);
  badges.update([dog()], camera);
  expect(sprite.scale.y).toBeCloseTo(size / 2, 1);
  camera.position.copy(group.localToWorld(new T.Vector3(3, 9, -2))); camera.updateMatrixWorld(true);
  badges.update([dog()], camera);
  expect([badges.shown, group.children.length]).toEqual([[], 0]);
  // Its portrait isn't there yet: no empty pin.
  camera.position.copy(group.localToWorld(new T.Vector3(3, 85, -2))); camera.updateMatrixWorld(true);
  badges.update([dog({ picture: null })], camera);
  expect(badges.shown).toEqual([]);
});
it("is painted once, and again when it is chosen", () => {
  const { camera, badges } = map(85);
  for (let i = 0; i < 5; i++) badges.update([dog({ x: i })], camera);
  expect(drawn).toEqual([picture]);
  // From the head to the waist.
  const [x, y, side] = cut as [number, number, number];
  expect(x + side / 2).toBeCloseTo(3.5);
  expect([y > 0.5, y < 1, y + side < 5]).toEqual([true, true, true]);
  badges.update([dog({ chosen: true })], camera);
  expect(drawn.length).toBe(2);
});
it("takes a press on its round part, above the feet in the picture, and nothing beside it", () => {
  const { group, camera, badges } = map(85);
  badges.update([dog(), dog({ id: 0, x: 20 })], camera);
  const size = (group.children[0] as T.Sprite).scale.y, eye = new T.Vector3(3, 85, -2);
  // Seen from above, up in the picture is toward -Z.
  const at = (dx: number, dz: number) => badges.hit(eye, new T.Vector3(3 + dx, 0, -2 + dz).sub(eye).normalize());
  expect(at(0, -0.6 * size)).toBe(4);
  expect(at(0, 0.6 * size)).toBe(0);
  expect(at(size, -0.6 * size)).toBe(0);
  // Whoever is only in hand can't be pressed.
  expect(at(17, -0.6 * size)).toBe(0);
  badges.update([]);
  expect(at(0, -0.6 * size)).toBe(0);
});
