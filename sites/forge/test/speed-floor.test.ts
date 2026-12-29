import { Group, Scene } from "three";
import { expect, it } from "vitest";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { outside } from "../src/voxel/architecture.js";
import { faces, footprint, layout, studio, type Block } from "../src/voxel/studio.js";

function rooms() {
  const blocks = Array.from({length: 16}, (_, i): Block => {
    const x = 16*(i%4-2), z = 16*(Math.floor(i/4)-2);
    const block = footprint("room", [x,4,z], [x+6,4,z+5], 500, 3000, 200, "gray");
    if (i % 3 === 1) block.frame = {angle: 3713, x: block.x, z: block.z};
    return {...block, door: faces[i%4], y: 6000, steps: 2000, base: 2000};
  });
  const b = new Blockout(new Scene(), new Group(), groundMaterial());
  b.apply(layout({...studio(), blocks}, 320000));
  const data = b as unknown as {nearbyBlocks?: Map<number, unknown[]>; ranges: {bounds: unknown}[]};
  return {b, blocks, data};
}

it("limits floor work to nearby rooms and drops the index after a small rebuild", () => {
  const {b, blocks, data} = rooms();
  expect(data.nearbyBlocks).toBeDefined();
  let checks = 0;
  for (const group of data.ranges) {
    const bounds = group.bounds;
    Object.defineProperty(group, "bounds", {get() { checks++; return bounds; }});
  }
  expect(b.floor(-29, -30, 7, 4)).toBeGreaterThan(4);
  expect(checks).toBeLessThan(8);
  checks = 0;
  expect(b.floor(200, 200, 7, 4)).toBe(4);
  expect(checks).toBe(0);
  b.apply(layout({...studio(), blocks: blocks.slice(1, 3)}, 320000));
  expect(data.nearbyBlocks).toBeUndefined();
  expect(b.floor(-29, -30, 7, 4)).toBe(4);
  expect(b.floor(3, -30, 7, 4)).toBeGreaterThan(4);
});

it("matches the full scan at 512 random positions, rotated rooms, cell edges and stairs", () => {
  const {b, blocks, data} = rooms();
  const grid = data.nearbyBlocks;
  expect(grid).toBeDefined();
  let hits = 0;
  function compare(x: number, z: number, from = 7, base: number | null = 4) {
    data.nearbyBlocks = undefined;
    const expected = b.floor(x, z, from, base);
    data.nearbyBlocks = grid;
    expect(b.floor(x, z, from, base)).toBe(expected);
    if (expected !== base) hits++;
  }
  let seed = 415;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  for (let i = 0; i < 512; i++) compare(64*random()-32, 64*random()-32, 4+4*random(), i%9 ? 4 : null);
  for (const block of blocks) {
    for (const edge of [-.231, -.23, -.229, 0, .229, .23, .231]) {
      compare(block.x/1000 + edge, block.z/1000 + 2);
      compare(block.x/1000 + 2, block.z/1000 + edge);
    }
    for (let i = -600; i <= 4400; i += 100) {
      const p = outside(block, i);
      compare(p.x, p.z);
    }
  }
  expect(hits).toBeGreaterThan(200);
});
