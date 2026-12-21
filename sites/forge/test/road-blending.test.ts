import { Vector3, Scene, Group } from "three";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { roadTools } from "../src/garden-tools.js";
import { layout, studio } from "../src/voxel/studio.js";
import type { UiAction } from "nswp-sdk/ui";
import { expect, it } from "vitest";
import { Roads, address } from "../src/roads.js";
import type { Mark } from "../src/voxel/studio.js";
import type { Pavement } from "../src/road-data.js";

function stroke(surface: Pavement, walk = 0): Mark {
  return {
    kind: "road",
    radius: 2500,
    points: [[-20000, 0, 0], [20000, 0, 0]],
    road: { surface, line: "Solid", walk },
  };
}
function pixel(plan: Roads, x: number, z: number) {
  const i = address(x, z);
  return Array.from(plan.data!.subarray(i, i + 4));
}

it("keeps full lane coverage, with ordered vegetation and paint falloff across a dirt verge", () => {
  const plan = new Roads();
  expect(plan.verge(0, 0)).toBe(1);
  plan.update([stroke("dirt")]);
  expect(plan.data!.byteLength).toBe(1024 * 1024);
  expect(plan.verge(0, 0)).toBe(0);
  expect(plan.has(0, 1250)).toBe(true);
  const side = [1875, 2000, 2125, 2250, 2375, 2500];
  const weights = side.map((z) => plan.verge(0, z));
  expect(weights[0]).toBeGreaterThan(0);
  expect(weights.at(-1)).toBe(1);
  for (let i = 1; i < weights.length; i++) expect(weights[i]).toBeGreaterThan(weights[i - 1]);
  expect(plan.has(0, 2375)).toBe(false);
  plan.update([stroke("asphalt")]);
  expect(plan.verge(0, 2000)).toBe(0);
  plan.update([stroke("asphalt", 1000)]);
  expect(plan.verge(0, 3000)).toBe(0);
  expect(plan.verge(0, 3375)).toBeGreaterThan(0);
});

it("blends differently finished crossroads without terrain holes and keeps through lanes free of footways", () => {
  const plan = new Roads();
  const gravel: Mark = { ...stroke("gravel", 1000), points: [[0, -20000, 0], [0, 20000, 0]] };
  plan.update([stroke("asphalt"), gravel]);
  const join = pixel(plan, 2125, 0);
  expect(join[0]).toBe(3);
  expect(join[1]).toBe(255);
  expect(join[3] >> 5).toBe(1);
  expect(join[3] & 31).toBeGreaterThan(0);
  expect(join[3] & 31).toBeLessThan(31);
  expect(pixel(plan, 0, 0)).toEqual([3, 255, 0, 0]);
  expect(pixel(plan, 3000, 0)[0]).toBe(1);
  expect(pixel(plan, 3000, 0)[2]).toBeGreaterThan(join[2]);
  expect(pixel(plan, 3000, 9000)[3]).toBe(255);
});

it("restores the shoulder and its clearance on undo and regenerates it only on a road edit", () => {
  const plan = new Roads();
  const trail = stroke("dirt");
  plan.update([trail]);
  const original = plan.data!.slice();
  const verge = plan.verge(0, 2125);
  expect(plan.update([trail, { kind: "sand", radius: 9000, points: [[0, 0, 0]] }])).toBe(false);
  expect(plan.version).toBe(1);
  plan.update([trail, { ...trail, kind: "unroad", road: undefined }]);
  expect(plan.data!.some(Boolean)).toBe(false);
  expect(plan.verge(0, 2125)).toBe(1);
  plan.update([trail]);
  expect(plan.data!.every((value, i) => value === original[i])).toBe(true);
  expect(plan.verge(0, 2125)).toBe(verge);
});

it("feathers cuts into a roadway while leaving both the erased interior and distant paint clean", () => {
  const plan = new Roads();
  const cut: Mark = { kind: "unroad", radius: 1000, points: [[0, 0, 0]] };
  plan.update([stroke("asphalt"), cut]);
  expect(pixel(plan, 875, 0)).toEqual([0, 0, 0, 0]);
  expect(plan.verge(1125, 0)).toBeGreaterThan(0);
  expect(plan.verge(1125, 0)).toBeLessThan(1);
  expect(pixel(plan, 1500, 0)[1]).toBe(255);
  expect(pixel(plan, 1500, 0)[2]).toBeGreaterThan(0);
});

it("keeps sidewalk crossings opaque in either drawing order", () => {
  const plan = new Roads();
  const trail = stroke("dirt");
  const cross: Mark = { ...stroke("gravel", 1000), points: [[0, -20000, 0], [0, 20000, 0]] };
  for (const marks of [[trail, cross], [cross, trail]]) {
    plan.update(marks);
    const seam = pixel(plan, 3000, 2250);
    expect(seam[1]).toBe(255);
    expect(seam[3] >> 5).toBe(5);
    expect(seam[3] & 31).toBeGreaterThan(0);
  }
});


it("picks the visible road and applies edits to its original position in the paint stack", async()=>{
  const b=new Blockout(new Scene(),new Group(),groundMaterial());
  const under=stroke("gravel"), over=stroke("asphalt");
  const before=layout({...studio(),marks:[under,over]});
  b.apply(before);
  b.tool="land"; b.layer="road";
  const items=new Map<string,UiAction>();
  roadTools({blockout:b,resize(){}} as never,row=>items.set(row.id,row),()=>{},()=>{},async edit=>{
    const next=structuredClone(b.state);
    edit(next);
    b.apply(layout(next));
  });
  const run=(id:string)=>items.get("fg-road-"+id)!.act!();
  expect(b.pickRoad(new Vector3(0,0,8))).toBe(false);
  expect(b.pickRoad(new Vector3(0,0,1))).toBe(true);
  expect(b.road.surface).toBe("asphalt");
  await run("dirt");
  expect(b.road.line).toBe("None");
  await run("line-dashed");
  await run("cobble");
  expect(b.road.line).toBe("None");
  await run("line-double");
  b.roadRadius=1500;
  b.road.walk=700;
  await run("apply");
  expect(b.state.marks).toEqual([under,{...over,radius:1500,road:{surface:"cobble",walk:700,line:"Double"}}]);
  expect(before.marks![1]).toEqual(over);
  expect(b.selectedRoad).toBeUndefined();
});
