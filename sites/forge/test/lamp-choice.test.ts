import { expect, it } from "vitest";
import { Group, Scene, Vector3 } from "three";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { faceCuts, roomFittings } from "../src/new-kinds.js";
import { previewLevel } from "../src/preview-levels.js";
import { studio, type Studio } from "../src/voxel/studio.js";
import { wayfarer } from "../wayfarer.mjs";

type Eye = [number, number, number];

// Start a fresh visit at either end. Return to the same point from both
// directions twice without resetting the live slots between approaches.
function visit(s: Studio, station: Eye, a: Eye, b: Eye) {
  const samples = [];
  for (const ends of [[a,b], [b,a]]) {
    const world = new Blockout(new Scene(), new Group(), groundMaterial());
    world.apply(s);
    world.arrive();
    const eye = new Vector3();
    function hold(p: Eye) {
      eye.set(...p);
      // Allow both the outgoing and incoming ten-frame fades to finish.
      for (let i=0; i<24; ++i) world.viewer(eye, false, false, 1/72);
    }
    for (const end of [...ends,...ends]) {
      hold(end);
      hold(station);
      // A fixture can keep its atlas slot while its neighbours change.
      const lamps = Array.from(world.roomOwners, (id, slot) => {
        const point = world.roomLamps[slot];
        return [id, point.visible ? point.intensity : 0];
      }).sort((a,b) => a[0]-b[0]);
      expect(new Set(lamps.map(([id]) => id)).size).toBe(4);
      expect(lamps.every(([id,power]) => id>=0 && power>0)).toBe(true);
      samples.push(lamps);
    }
  }
  for (const sample of samples) expect(sample).toEqual(samples[0]);
  return samples[0].map(([id]) => id);
}

const row = () => {
  const s = studio();
  s.lights = [-500,0,500,-2500,2500].map(x => ({x,y:2000,z:0,power:12,range:5000,color:0xffeebb}));
  return s;
};

it("chooses the same lamps at the same spot from either side", () => {
  expect(visit(row(),[-.1,1.6,0],[-1,1.6,0],[1,1.6,0])).toEqual([0,1,2,3]);
  expect(visit(row(),[.1,1.6,0],[-1,1.6,0],[1,1.6,0])).toEqual([0,1,2,4]);
});

it("keeps its lamps while a head sways between two that are equally near", () => {
  const world = new Blockout(new Scene(), new Group(), groundMaterial());
  world.apply(row());
  world.arrive();
  const eye = new Vector3(), owners = new Set<string>();
  for (let i = 0; i < 600; i++) {
    world.viewer(eye.set(.03 * Math.sin(i / 12), 1.6, 0), false, false, 1/72);
    if (i > 24) owners.add([...world.roomOwners].sort().join());
  }
  expect(owners.size).toBe(1);
});

it("keeps the taproom selection on a return from the Lantern entrance", async () => {
  const inn = await wayfarer();
  visit(inn.studio,[0,1.72,2.4],[0,1.72,0],[0,1.72,3.8]);
});

it("keeps the cabin selection between the lounge and study", async () => {
  const prior = [faceCuts.open,roomFittings.open];
  try {
    faceCuts.open = roomFittings.open = true;
    const cabin = await previewLevel("cabin");
    for (const x of [-.8,-.5]) visit(cabin.studio!,[x,1.7,-2.5],[-3,1.7,-2.5],[.35,1.7,-2.5]);
  } finally {
    [faceCuts.open,roomFittings.open] = prior;
  }
});
