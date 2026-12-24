import { expect, test } from "vitest";
import * as T from "three";
import { firstShaders } from "../src/first-shaders.js";

/** A renderer that only writes down what it is asked. `busy`: how often the graphics side says that it isn't done. */
function made(busy = 0) {
  const world = new T.Group(), scene = new T.Scene().add(world), log: string[] = [], programs = new Map<T.Material, object>();
  const box = new T.BoxGeometry(), stone = new T.MeshBasicMaterial({ name: "stone" }), leaf = new T.MeshBasicMaterial({ name: "leaf" });
  const wall = new T.Mesh(box, stone), rock = new T.Mesh(box, stone), tree = new T.InstancedMesh(box, leaf, 2), stones = new T.InstancedMesh(box, stone, 2);
  wall.add(rock);
  world.add(wall, tree, stones);
  const gl = {
    SIGNALED: 1, fenceSync: () => (log.push("sent"), {}), flush() {}, isContextLost: () => false, deleteSync: () => log.push("done"),
    getSyncParameter: () => (busy-- > 0 ? (log.push("busy"), 0) : 1),
  };
  const renderer = {
    getContext: () => gl, properties: { get: (m: T.Material) => ({ currentProgram: programs.get(m) }) },
    compile(o: T.Object3D) {
      expect(world.visible).toBe(true);
      o.traverse((x) => {
        const m = x as T.InstancedMesh, material = m.material as T.Material, name = material.name + (m.isInstancedMesh ? "s" : "");
        log.push(name);
        programs.set(material, { getUniforms: () => log.push("ask " + name) });
      });
    },
  } as unknown as T.WebGLRenderer;
  const run = (within?: number, light = () => void log.push("light")) =>
    firstShaders(renderer, world, new T.Camera(), scene, light, async () => { expect(world.visible).toBe(false); log.push("frame"); }, within);
  return { world, log, run, renderer };
}

test("each kind of thing once, in the world's own light, and nothing is asked before the graphics side is done", async () => {
  const { log, run, world } = made(2);
  expect(await run()).toBe(3);
  expect(log).toEqual(["frame", "light", "stone", "light", "leafs", "light", "stones", "sent", "busy", "busy", "done", "ask stone", "ask leafs", "ask stones"]);
  expect(world.visible).toBe(true);
});

test("the world is hidden while pictures are drawn, and was hidden before it stays so", async () => {
  const { world, run } = made(3);
  world.visible = false;
  const going = run();
  await new Promise((r) => setTimeout(r, 15));
  expect(world.visible).toBe(false);
  await going;
  expect(world.visible).toBe(false);
});

test("a graphics side that never gets there holds the world back only so long", async () => {
  const { world, log, run } = made(Infinity), start = performance.now();
  expect(await run(60)).toBe(3);
  expect(performance.now() - start).toBeLessThan(1000);
  expect(log.some((l) => l.startsWith("ask"))).toBe(false);
  expect(world.visible).toBe(true);
});

test("a shader that can't be made holds nothing up, and the world shows whatever goes wrong", async () => {
  const bad = made(), compile = bad.renderer.compile;
  bad.renderer.compile = ((o: T.Object3D, ...rest: [T.Camera]) => {
    if (bad.log.filter((l) => l === "light").length === 2) throw Error("no such shader");
    return compile(o, ...rest);
  }) as typeof compile;
  expect(await bad.run()).toBe(2);
  expect(bad.world.visible).toBe(true);
  const worse = made();
  expect(await worse.run(undefined, () => { throw Error("lost"); })).toBe(0);
  expect(worse.world.visible).toBe(true);
});
