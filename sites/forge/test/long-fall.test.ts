// A crate that falls from the top of a tall map goes faster than others in the room take it. It is told as fast as they take.
import { expect, it, vi } from "vitest";
import * as T from "three";
import { Dynamics, ready } from "../src/dynamics.js";
import { site, sites } from "../src/fx-data.js";
import { onTallMaps } from "../src/heights.js";
import { validPacket } from "../src/mechanics.js";

it("tells the others about a crate all the way down, also where things fall twice as fast", async () => {
  await ready;
  const list = sites([{ ...site("Crate"), x: 0, y: 300000, z: 0 }], 160000, undefined, onTallMaps)!;
  const crate = new T.Object3D(); crate.position.set(0, 300, 0); crate.scale.setScalar(.7);
  const sim = new Dynamics({ list, fixtures: new Map([[0, crate]]), hit: vi.fn(), heatAt: () => false } as never,
    { halfExtent: 160000, maxHeightM: 384, state: { motion: { gravity: 200, ground: true } }, fixedShapes() {}, soil: () => -60000 } as never);
  let fastest = 0, refused = "";
  for (let i = 0; i < 600; i++) {
    sim.advance(1 / 60, () => false);
    const frame = sim.capture();
    fastest = Math.max(fastest, -(frame[0]![8] ?? 0));
    if (!validPacket({ root: "t", host: "a", seq: 1, epoch: "b".repeat(24), push: [], frames: [frame] }, 1, 160000)) refused ||= String(frame);
  }
  expect([fastest, refused]).toEqual([100000, ""]);
  sim.dispose();
});
