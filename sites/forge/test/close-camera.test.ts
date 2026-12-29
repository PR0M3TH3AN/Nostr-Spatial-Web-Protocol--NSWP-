import { expect, it } from "vitest";
import { Group, PerspectiveCamera, Vector3 } from "three";
import { CLOSEST, Overview } from "../src/overview.js";

const wheel = Math.exp(0.15);
function desk(side = 640) {
  const model = new Group(), camera = new PerspectiveCamera(70, 1.6, 0.1, 1000), view = new Overview(model);
  camera.position.set(0, 1.6, 0);
  camera.updateMatrixWorld(true);
  view.side = side;
  view.fit(camera, false);
  const eye = camera.getWorldPosition(new Vector3());
  /** How far a place of the map is from the camera, in the map's own metres. */
  const away = (p: Vector3) => model.worldToLocal(eye.clone()).distanceTo(p);
  const world = (p: Vector3) => model.localToWorld(p.clone());
  const seen = (p: Vector3) => world(p).project(camera);
  return { model, camera, view, eye, away, world, seen };
}

it("comes nearer by the same share with every step, from the whole map to 15 cm, and goes back the same way", () => {
  const spots = [new Vector3(0, 4, 0), new Vector3(200, 9, -150), new Vector3(-300, 60, 250)];
  for (const start of [2, 60, undefined]) for (const spot of spots) {
    const { view, eye, away, world, seen } = desk();
    // Begun two metres from it, sixty, or with the whole map in view.
    if (start) for (let i = 0; i < 400 && Math.abs(away(spot) / start - 1) > 1e-9; i++) view.approach(eye, world(spot), away(spot) / start);
    const first = away(spot), at = seen(spot), pictures: Vector3[] = [], grain = view.grain;
    if (start) expect(first).toBeCloseTo(start, 6);
    let steps = 0;
    for (let was = first; ; was = away(spot)) {
      pictures.push(seen(spot.clone().add(new Vector3(0.02, 0, 0.03))));
      view.approach(eye, world(spot), wheel);
      if (away(spot) < CLOSEST * 1.0001) break;
      expect(was / away(spot)).toBeCloseTo(wheel, 6);
      steps++;
    }
    expect(steps).toBe(Math.ceil(Math.log(first / CLOSEST) / 0.15 - 1e-6) - 1);
    expect(away(spot)).toBeCloseTo(CLOSEST, 6);
    // It never leaves its place under the pointer, and brushes know how near it is.
    expect(Math.hypot(seen(spot).x - at.x, seen(spot).y - at.y)).toBeLessThan(1e-6);
    expect(view.grain / grain).toBeCloseTo(first / CLOSEST, 4);
    view.approach(eye, world(spot), away(spot) / first);
    expect(away(spot)).toBeCloseTo(first, 4);
    const [x, y] = [pictures[0], seen(spot.clone().add(new Vector3(0.02, 0, 0.03)))];
    expect(Math.hypot(x.x - y.x, x.y - y.y)).toBeLessThan(1e-6);
    expect(view.grain / grain).toBeCloseTo(1, 4);
  }
});

it("turns low enough to look along the ground when it is near, and stops short of that over the whole map", () => {
  const { view, eye, world } = desk(64), spot = new Vector3(3, 4, 5);
  view.orbit(world(spot), 0, 9);
  expect(view.inclination).toBeCloseTo(Math.PI * 0.42, 1);
  view.approach(eye, world(spot), 1000);
  view.orbit(world(spot), 0, 9);
  expect(view.inclination).toBeGreaterThan(Math.PI * 0.9);
  // Going away again leaves the view as it is turned.
  const low = view.inclination;
  view.approach(eye, world(spot), 0.0001);
  view.orbit(world(spot), 0.1, 0);
  expect(view.inclination).toBe(low);
});

it("shows what is chosen from a distance that suits its size, and takes a step back", () => {
  for (const [size, most] of [[0.4, 1], [6, 12], [60, 120]]) {
    const { view, camera, away, seen } = desk(), spot = new Vector3(120, 6, -80);
    view.frame(camera, spot, size);
    expect(away(spot)).toBeGreaterThan(size * 0.5);
    expect(away(spot)).toBeLessThan(most);
    expect(Math.hypot(seen(spot).x, seen(spot).y)).toBeLessThan(1e-6);
    expect(view.inclination).toBeGreaterThan(0.5);
  }
  const { view, eye, world, model } = desk(), was = model.matrixWorld.clone(), back = view.keep();
  view.orbit(world(new Vector3()), 1, 0.5); view.approach(eye, world(new Vector3()), 5); back();
  model.matrixWorld.elements.forEach((v, i) => expect(v).toBeCloseTo(was.elements[i], 9));
});
