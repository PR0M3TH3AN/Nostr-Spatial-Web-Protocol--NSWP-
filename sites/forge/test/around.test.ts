import { expect, it, vi } from "vitest";
import * as T from "three";
import { boardRead, byBoard } from "../../../packages/sdk/src/board-read.js";
import { HELD, handsOff, tooNear } from "../src/around.js";
import { Figure } from "../src/builder.js";
import { checkArrival } from "../src/entities.js";
import { waterHeight, Landscape } from "../src/landscape.js";
import { adjustedStudio, fieldReader } from "../src/voxel/field.js";
import { FLOOR, GONE, land, SOLID, wayAgain, wayOut, type Landed } from "../src/landing-job.js";
import { BEFORE, house, LONGEST_MS, Pictures, PLACE, views, WatchHouse, type Place } from "../src/watch-house.js";
import { palmBay } from "../src/palm-bay.js";
import { stressWorld640 } from "../src/stress640.js";
import { newRecipe, normalize, recipeText, stateRoot } from "../src/voxel/recipe.js";
import { studio, type Block, type Studio } from "../src/voxel/studio.js";
import { made } from "./workshop-page.js";

/** Where the kit's line would hang, and where it goes instead (console.ts): over the words it says so, and how far off them. */
function lineBy(read: T.Object3D, head: T.Vector3, facing: T.Vector3) {
  const board = boardRead([read], head, facing), at = new T.Vector3();
  return board && { up: byBoard(board, head, at), at };
}
it("a short line of the kit's keeps clear of what somebody says, on the map in a headset", () => {
  const named: T.Object3D[] = [], scene = new T.Scene(), map = new T.Group(), sign = () => { const s = new T.Sprite(); s.scale.set(1.1, 0.4, 1); return s; };
  const f = new Figure({ sign, readable: (o: T.Object3D) => { named.push(o); return () => void named.splice(named.indexOf(o), 1); } } as never, "Claude", 0xff8ad8);
  scene.add(map);
  // As the made-up headset stood in the trial: the world is small in front of them, and a little under their eyes.
  map.scale.setScalar(0.017);
  map.position.set(0, 1, -1);
  map.add(f.group);
  const head = new T.Vector3(0, 1.6, 0), eye = head.clone().sub(map.position).divideScalar(0.017);
  f.place(0, 6, 0);
  f.say("The hut stands. Shall the door be wider?");
  for (let i = 0; i < 60; i++) f.update(1 / 72, eye, true);
  scene.updateMatrixWorld(true);
  const card = f.group.children[2]!.children.at(-1) as T.Sprite, camera = new T.PerspectiveCamera(70, 1, 0.01, 100);
  camera.position.copy(head);
  // What the sprite covers of the picture, as it is drawn: about its own middle, by its `center`.
  const at = card.getWorldPosition(new T.Vector3()), size = card.getWorldScale(new T.Vector3());
  camera.lookAt(at);
  camera.updateMatrixWorld(true);
  const up = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 1), high = (v: T.Vector3) => v.clone().project(camera).y;
  const top = high(at.clone().addScaledVector(up, (1 - card.center.y) * size.y)), bottom = high(at.clone().addScaledVector(up, -card.center.y * size.y));
  expect(top).toBeGreaterThan(bottom);
  expect(named).toHaveLength(1);
  const read = named[0]!, middle = high(read.getWorldPosition(new T.Vector3()));
  expect(middle).toBeGreaterThan(bottom);
  expect(middle).toBeLessThan(top);
  const by = lineBy(read, head, at.clone().sub(head).normalize())!;
  // Its lower edge over their upper one, or its upper edge under their lower one.
  if (by.up) expect(high(by.at)).toBeGreaterThanOrEqual(top); else expect(high(by.at)).toBeLessThanOrEqual(bottom);
  f.dispose();
  expect(named).toHaveLength(0);
});

const box = (x: number, y: number, z: number, w: number, h: number, d: number, kind = SOLID, yaw = 0) => Float32Array.from([x, y, z, w, h, d, yaw, kind]);
const me = { x: 0, y: 0, z: 0, head: 1.6 };

it("lets nothing solid land within a metre of a body, and a floor to step onto or a roof overhead", () => {
  expect(tooNear(box(1.4, 1, 0, 1, 2, 1), me)).toBe(true);
  expect(tooNear(box(1.6, 1, 0, 1, 2, 1), me)).toBe(false);
  // A long wall turned by 90 degrees reaches them only the other way round.
  expect(tooNear(box(0, 1, 3, 6, 2, 0.2), me)).toBe(false);
  expect(tooNear(box(0, 1, 3, 6, 2, 0.2, SOLID, Math.PI / 2), me)).toBe(true);
  expect(tooNear(box(0, 0.1, 0, 8, 0.2, 6, FLOOR), me)).toBe(false);
  expect(tooNear(box(0, 0.8, 0, 8, 0.2, 6, FLOOR), me)).toBe(true);
  expect(tooNear(box(0, 3, 0, 8, 0.2, 6), me)).toBe(false);
  expect(tooNear(box(0, -0.1, 0, 8, 0.2, 6, GONE), me)).toBe(true);
  expect(tooNear(box(9, -0.1, 0, 8, 0.2, 6, GONE), me)).toBe(false);
  // A step of 20 cm: room for them up there, under what stands and under what comes with it.
  const step = box(0, 0.1, 0, 8, 0.2, 6, FLOOR), ups: number[] = [];
  expect(tooNear(step, me, (up) => { ups.push(up); return true; })).toBe(false);
  expect(ups).toHaveLength(1);
  expect(ups[0]).toBeCloseTo(0.2, 3);
  expect(tooNear(step, me, () => false)).toBe(true);
  const with_ = (roof: Float32Array) => Float32Array.from([...step, ...roof]), top = me.y + 0.2 + me.head;
  expect(tooNear(with_(box(0, top + 0.2, 0, 8, 0.2, 6)), me, () => true)).toBe(true);
  expect(tooNear(with_(box(0, top + 0.3, 0, 8, 0.2, 6)), me, () => true)).toBe(false);
});

const wall = (x: number, z: number, w: number, d: number): Block => ({ type: "wall", x, z, w, d, y: 0, h: 2500, thickness: 200, finish: "gray" });
const ring = [wall(-3000, -3000, 6000, 200), wall(-3000, 2800, 6000, 200), wall(-3000, -3000, 200, 6000), wall(2800, -3000, 200, 6000)];
const world = (blocks: Block[]): Studio => ({ ...studio(), blocks });

it("sees that four walls close somebody in, and that a gap or a room's door lets them out", () => {
  expect(wayOut(world(ring), me)).toBe(false);
  expect(wayOut(world(ring.slice(1)), me)).toBe(true);
  expect(wayOut(world([wall(-3000, -3000, 2200, 200), wall(700, -3000, 2300, 200), ...ring.slice(1)]), me)).toBe(true);
  const room: Block = { type: "room", x: -4000, z: -3000, w: 8000, d: 6000, y: 0, h: 3000, thickness: 200, finish: "gray", door: "+Z" };
  expect(wayOut(world([room]), me)).toBe(true);
  expect(wayOut(world([room, wall(-3000, 3400, 6000, 200), wall(-3000, 3000, 200, 600), wall(2800, 3000, 200, 600)]), me)).toBe(false);
  // Somebody outside isn't closed in by it.
  expect(wayOut(world(ring), { x: 10, y: 0, z: 0 })).toBe(true);
});

it("works a change out to the very words and hash the editor would save", async () => {
  const r = newRecipe(7), text = recipeText(r), a = (await land({ text, change: { blocks: ring }, gone: [], body: me })) as Landed;
  expect(a.closed).toBe(true);
  expect(a.change).toEqual({ blocks: ring });
  const next = { ...r, studio: { ...studio(), blocks: ring } };
  expect(a.text).toBe(recipeText(next));
  expect(a.hash).toBe(await stateRoot(next));
  expect(a.rows).toHaveLength(4 * 8);
  expect(wayAgain({ x: 10, y: 0, z: 0 })).toBe(true);
  expect(await land({ change: { blocks: [{ ...ring[0]!, h: -5 }] }, gone: [], only: true })).toMatchObject({ why: expect.any(String) });
});

it("sees only what changed in the large worlds, whose words come in another order than the editor's own", async () => {
  for (const world of [stressWorld640, palmBay]) {
    const r = normalize(world()), was = r.studio!, lamp = { x: -140000, y: 12000, z: -140000, color: 0xffffff, power: 80, range: 7000 };
    const lit = await land({ text: recipeText(r), change: { lights: [...was.lights, lamp] }, gone: [] }) as Landed;
    expect([lit.why, Object.keys(lit.change ?? {}), lit.gone, lit.rows?.length, lit.wet]).toEqual([undefined, ["lights"], [], 0, false]);
    const built = await land({ change: { blocks: [...was.blocks, { ...wall(-150000, -150000, 3000, 200), y: 9000 }] }, gone: [] }) as Landed;
    expect([built.why, Object.keys(built.change ?? {}), (built.rows?.length ?? 0) / 8]).toEqual([undefined, ["blocks"], 1]);
  }
}, 30_000);

it("refuses a builder what the person holds, and nothing else", async () => {
  const w = made(), { pieces: [a, b] } = await w.build("a", [{ do: "place", kind: "wall", set: { from: [0, 0], to: [3, 0], y: 0 } }, { do: "place", kind: "wall", set: { from: [0, 5], to: [3, 5], y: 0 } }]);
  w.w.mayTouch = handsOff(() => [w.state().blocks[0]!], w.w.names);
  expect(await w.build("a", [{ do: "change", piece: a, set: { h: 2 } }])).toMatchObject({ ok: false, error: HELD, nothingChanged: true });
  expect(await w.build("a", [{ do: "change", piece: b, set: { h: 2 } }])).toMatchObject({ ok: true });
});

it("the figure keeps above the ground where it is, also on a hill, and asks for its height only as it moves", () => {
  const ground = vi.fn((x: number) => 8 / (1 + ((x + 6) / 3) ** 2)), f = new Figure(kit as never, "Claude", 0xff8ad8), eye = new T.Vector3(0, 1.6, 0), ball = f.group.children[0]!;
  f.ground = ground;
  f.place(-12, 1.6, 0);
  f.go(-3, 1.6, 0);
  let least = Infinity, highest = 0;
  for (let i = 0; i < 400; i++) { f.update(1 / 72, eye); least = Math.min(least, ball.position.y - ground.getMockImplementation()!(ball.position.x)); highest = Math.max(highest, ball.position.y); }
  expect(least).toBeGreaterThan(0);
  expect(highest).toBeGreaterThan(8.4);
  // It asked a quarter of a metre ago at most.
  expect(Math.abs(ball.position.y - 5.4)).toBeLessThan(0.4);
  const asked = ground.mock.calls.length;
  expect(asked).toBeLessThan(60);
  for (let i = 0; i < 100; i++) f.update(1 / 72, eye);
  expect(ground.mock.calls.length).toBe(asked);
});

const kit = { sign: () => new T.Sprite() };
it("shows one shape after the other, and never comes nearer than a metre and a half", () => {
  const f = new Figure(kit as never, "Claude", 0xff8ad8), eye = new T.Vector3(0, 1.6, 0), rows = Float32Array.from([...box(0, 1, -4, 1, 1, 1), ...box(0, 2, -4, 1, 1, 1), ...box(0, 0, 0, 1, 1, 1, GONE)]);
  const shapes = f.group.children.find((o) => (o as T.InstancedMesh).isInstancedMesh) as T.InstancedMesh, ball = f.group.children[0]!;
  f.place(-5, 1.6, 0);
  f.go(5, 1.6, 0);
  for (let i = 0; i < 300; i++) { f.update(1 / 72, eye); expect(Math.hypot(ball.position.x, ball.position.z)).toBeGreaterThan(1.499); }
  f.rows(rows);
  const seen: number[] = [];
  for (let i = 0; i < 10 && !f.built(); i++) { f.update(1 / 72, eye); seen.push(shapes.count); }
  expect(seen[0]).toBe(1);
  expect(seen.at(-1)).toBe(2);
  f.clear();
  expect(shapes.visible).toBe(false);
  const drawn = f.group.children.filter((o) => o.visible && o.name !== "nswp-reading-place"), triangles = (ball as T.Mesh).geometry.getAttribute("position").count / 3;
  expect(drawn).toHaveLength(2);
  expect(triangles).toBeLessThanOrEqual(500);
});

/** The test in a made-up world, stopped after so many pictures. */
async function watch(stopAt: number, says?: (command: string) => object | undefined) {
  const w = made(normalize({ ...newRecipe(7), terrain: { heightMm: 0 } } as never)), before = structuredClone(w.state()), gone = vi.fn();
  let now = 0, over = false;
  const place: Place = { open: async () => undefined, come: () => ({ run: async (command, input) => (says?.(command) as never) ?? w.run(command, input), figures: new Map(), hurry() {}, gone }), at: [0, -8], hz: () => 60 };
  const t = new WatchHouse(place), run = t.run().then(() => { over = true; });
  let most = 0;
  for (let i = 0; !over && i < 20_000; i++) {
    if (i === stopAt) t.stop();
    t.frame((now += 100));
    most = Math.max(most, w.state().blocks.length);
    await new Promise((r) => setImmediate(r));
  }
  await run;
  return { t, w, before, gone, now, most };
}
it("the house test builds and takes back three houses within its time, and leaves the world as it was", async () => {
  const { t, w, before, gone, now, most } = await watch(-1);
  expect(t.why).toBe("");
  expect(most).toBe(5);
  expect(w.state()).toEqual(before);
  expect(gone).toHaveBeenCalledOnce();
  expect(now).toBeLessThan(LONGEST_MS);
  expect(t.without.frames).toBeGreaterThan(500);
  expect(t.with.frames).toBeGreaterThan(500);
  // Ten a second: far too few for an answer, and it says so above the figures.
  expect(t.lines()[0]).toMatch(/^No answer: only \d+ pictures without building/);
  expect(t.lines()[1]).toMatch(/^Without building: 10 pictures a second/);
});
it("calls a picture late after three and a half refreshes, not after two or three", () => {
  for (const hz of [72, 90]) {
    const p = new Pictures(() => hz), one = 1000 / hz;
    let now = 1;
    p.begin();
    p.frame(now);
    for (const waits of [1, 2, 3, 3.4, 3.6, 1, 5]) p.frame((now += waits * one));
    expect([p.frames, p.slow]).toEqual([7, 2]);
  }
});
it("puts everything back wherever it is stopped", async () => {
  for (const at of [0, 1, 3, 150, 205, 230, 260, 300, 330, 390, 640]) {
    const { t, w, before, gone } = await watch(at);
    expect(t.phase, "stopped at " + at).toBe("done");
    expect(w.state(), "stopped at " + at).toEqual(before);
    // Stopped before the world is open, nobody has come to build.
    expect(gone).toHaveBeenCalledTimes(at ? 1 : 0);
  }
});
it("is a house the editor takes, piece by piece", async () => {
  const w = made();
  for (const steps of house(0, 0, 0.1)) expect(await w.build("h", steps)).toMatchObject({ ok: true });
  expect(await w.back("h")).toMatchObject({ ok: true, stays: [] });
});

it("in Bellwater the house has a free, flat place, and they stand 14 m in front of it, facing it", async () => {
  const w = made(normalize(stressWorld640())), r = w.page.recipe(), half = r.boundsMm[3], { top } = fieldReader(r), plan = new Landscape(half / 125);
  plan.refreshChannels(adjustedStudio(r)!);
  w.page.water = (x, z) => waterHeight(plan, x * 1000, z * 1000) / 1000;
  const [x, z] = PLACE, g = await w.run("ground", { x, z, w: 16, d: 16 }), all = [...views(PLACE)], first = all[0]!;
  expect([g.free, g.paintedNear, (g.highest as number) - (g.lowest as number) < 1.5]).toEqual([true, undefined, true]);
  expect([first.x, first.z, first.yaw]).toEqual([x * 1000, (z + BEFORE) * 1000, 0]);
  const check = checkArrival(first, { height: top, water: (u, v) => waterHeight(plan, u, v), clear: () => true }, half, r.boundsMm[1], r.boundsMm[4]);
  expect([check.message, check.ok]).toEqual(["8/8 clear", true]);
  expect(await w.run("ground", { x, z: z + BEFORE, w: 4, d: 4 })).toMatchObject({ free: true });
  for (const p of all) {
    const far = Math.hypot(p.x / 1000 - x, p.z / 1000 - z), a = (p.yaw * Math.PI) / 180;
    expect(far).toBeGreaterThan(9.99);
    expect(far).toBeLessThan(20.01);
    // Somebody who looks along their yaw looks at the place.
    expect(p.x / 1000 - Math.sin(a) * far).toBeCloseTo(x, 1);
    expect(p.z / 1000 - Math.cos(a) * far).toBeCloseTo(z, 1);
  }
  for (const steps of house(x, z, Math.round((g.highest as number) * 100 + 6) / 100)) expect(await w.build("h", steps)).toMatchObject({ ok: true });
}, 60_000);

it("on the map the figure stays over its work, as a pin whose words can be read from any height", () => {
  const f = new Figure(kit as never, "Claude", 0xff8ad8), ball = f.group.children[0]!, board = f.group.children[2]!;
  f.ground = () => 12;
  f.place(0, 1.6, 0);
  for (const high of [60, 200]) {
    const eye = new T.Vector3(0, high, high / 2);
    f.speak("The hut stands.", { x: 20, z: 5 });
    for (let i = 0; i < 400; i++) f.update(1 / 72, eye, true);
    const away = ball.position.distanceTo(eye);
    expect([ball.position.x, ball.position.z].map((v) => Math.round(v * 10) / 10)).toEqual([20.7, 5]);
    expect(ball.position.y).toBeGreaterThan(12);
    expect(ball.position.y).toBeLessThan(16);
    expect((board.scale.x * 1.1) / away).toBeCloseTo(0.28, 2);
    f.say("");
    f.update(1 / 72, eye, true);
    expect((board.scale.x * 1.1) / away).toBeCloseTo(0.11, 2);
  }
  // Straight above, its words stand up the picture from the piece and not on it.
  const card = board.children.find((o) => o.visible) as T.Sprite;
  f.rows(Float32Array.from(box(20, 13, 5, 5, 3, 4)));
  f.update(1 / 72, new T.Vector3(20, 80, 5), true);
  expect(-card.center.y * card.scale.y * board.scale.y).toBeGreaterThan(2);
  // Down in the world it has its own size again, and stands on its light.
  f.update(1 / 72, new T.Vector3(0, 13.6, 0));
  expect([ball.scale.x, board.scale.x, card.center.y]).toEqual([1, 1, 0]);
  // Its words can be read from across a clearing there too, and are no larger than they are when somebody stands beside it.
  f.speak("Shall the door be wider?");
  for (const metres of [2, 9, 30]) {
    const eye = ball.position.clone();
    eye.x -= metres;
    f.place(ball.position.x, ball.position.y, ball.position.z);
    f.update(1 / 72, eye);
    expect(board.scale.x * 1.1).toBeCloseTo(Math.max(1.1, 0.32 * ball.position.distanceTo(eye)), 2);
  }
});
