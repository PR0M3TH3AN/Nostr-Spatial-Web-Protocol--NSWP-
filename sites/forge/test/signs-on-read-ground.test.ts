import { expect, it } from "vitest";
import { Forge } from "../src/forge.js";

/** The signs held above the ground on a tall map, seen from the table, with a page's own reader that writes down what it is asked. */
function held() {
  const asked: number[][] = [], signs = [{ x: 3.25, z: -7.5, top: 0, sprite: { position: { y: 0 } } }, { x: -12, z: 4, top: 0, sprite: { position: { y: 0 } } }];
  const tops = new WeakMap<object, ReadonlyMap<number, number>>(), guide = { visible: false, position: { x: 0, y: 0, z: 0, set(x: number, y: number, z: number) { Object.assign(this, { x, y, z }); } } };
  const world = { boundsMm: [-160000, -128000, -160000, 160000, 384000, 160000], edits: [{}], terrain: { baseMm: 0 } };
  const forge = Object.create(Forge.prototype) as Forge;
  for (const [k, value] of Object.entries({
    signs, tops, guide, view: { active: true }, showScale: true, playing: false, showSigns: true, groundOffset: 0, displayed: { recipe: world },
    fx: { platform: (_x: number, _z: number, _limit: number, y: number) => y }, blockout: { floor: (_x: number, _z: number, _limit: number, base: number) => base },
    reader: () => ({ top: (x: number, z: number) => { asked.push([x, z]); return 1000; } }),
  })) Object.defineProperty(forge, k, { value, writable: true, configurable: true });
  return { asked, guide, signs, world, tops, places: () => forge["standingPlaces"](world as never), lift: () => forge["liftSigns"](world as never) };
}

it("stands the signs and the figure on the heights the helpers read, without asking the page's reader", () => {
  const h = held(), places = h.places(), read = new Map<number, number>();
  for (let i = 0; i < places.length; i += 2) read.set(places[i]! * 1048576 + places[i + 1]!, 20000 + i * 500);
  h.tops.set(h.world, read);
  h.lift();
  expect([h.signs.map((s) => s.top), h.guide.position.y, h.asked]).toEqual([[20, 21], 22, []]);
});

it("reads on the page what the helpers didn't bring, and in another ground nothing of theirs counts", () => {
  const h = held();
  h.tops.set(h.world, new Map([[3250 * 1048576 - 7500, 21500]]));
  h.lift();
  expect([h.signs.map((s) => s.top), h.asked]).toEqual([[21.5, 1], [[-12000, 4000], [-159750, 0]]]);
  h.tops.delete(h.world);
  h.lift();
  expect(h.signs.map((s) => s.top)).toEqual([1, 1]);
});
