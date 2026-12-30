import * as T from "three";
import { it, expect } from "vitest";
import { PlacedModels } from "../src/studio-instances.js";
import { putModel } from "../src/studio-assets.js";
import { table, chair, lamp, desk, radio } from "../src/furniture-models.js";
import { lift } from "../src/timeline.js";
import { site } from "../src/fx-data.js";

const pose = { x: 0, y: 0, z: 0, scale: 100, yaw: 0 };
function room() {
  const group = new T.Group(), models = new PlacedModels(group);
  const contacts = () => group.children.filter(m => m.name === "studio-contact") as
    T.InstancedMesh<T.PlaneGeometry,T.MeshBasicMaterial>[];
  return { models, contacts, count: () => contacts()[0]?.count ?? 0 };
}

it("turns and scales the splayed feet, fading to zero before the edge of one shared draw", () => {
  const { models, contacts, count } = room();
  const assets = putModel(putModel([],chair(),pose), chair(), { ...pose, x: 3000, yaw: 90, scale: 200 });
  models.apply(assets, () => .1);
  expect(contacts()).toHaveLength(1);
  expect(count()).toBe(8);
  const [draw] = contacts();
  const m = new T.Matrix4();
  draw.getMatrixAt(0,m);
  const [x,y,z] = new T.Vector3().setFromMatrixPosition(m).toArray();
  expect(new T.Vector3().setFromMatrixScale(m).x).toBeGreaterThan(.28);
  expect(draw.material.opacity).toBeLessThanOrEqual(.35);
  expect(x).toBeCloseTo(-.201,3);
  expect(z).toBeCloseTo(.2,3);
  expect(y).toBeCloseTo(.101,4);
  draw.getMatrixAt(4,m);
  expect(m.elements[12]).toBeCloseTo(3+z*2);
  expect(m.elements[14]).toBeCloseTo(-x*2);
  const image = (draw.material.map as T.DataTexture).image;
  const alpha = (x:number,y:number) => image.data[(y*64+x)*4+3];
  for (let i=0;i<64;i++) expect(alpha(i,0)+alpha(63,i)+alpha(i,63)+alpha(0,i)).toBe(0);
  expect(alpha(32,32)).toBeGreaterThan(alpha(16,32));
  expect(draw.material.depthWrite).toBe(false);
  models.apply([], () => null);
  expect(contacts()).toHaveLength(0);
});

it("leaves the air and the lower side of a step clear and skips tracked and loose copies", () => {
  const { models, count } = room();
  const assets = putModel([],table(),pose);
  models.apply(assets, x => x < -.63 ? -.15 : 0);
  expect(count()).toBe(2);
  models.apply(putModel([],table(),{...pose,liftMm:100}), () => 0);
  expect(count()).toBe(0);
  models.apply(putModel([],table(),{...pose,track:lift}), () => 0);
  expect(count()).toBe(0);
  models.apply(assets, () => 0, [{ ...site("Crate"), studioBody: { hash: assets[0].hash, copy: 0 } }]);
  expect(count()).toBe(0);
});

it("finds the actual tops below the lamp and the radio, independent of version order", () => {
  for (const [base,object,liftMm,feet] of [[table,lamp,750,1],[desk,radio,760,4]] as const) {
    const { models, count, contacts } = room();
    const assets = putModel(putModel([],object(),{...pose,liftMm}),base(),pose);
    models.apply(assets, () => .1);
    expect(count()).toBe(4+feet);
    const m = new T.Matrix4();
    contacts()[0].getMatrixAt(0,m);
    expect(m.elements[13]).toBeCloseTo(.101+liftMm/1000);
    assets[1].poses[0].x = 2000;
    models.apply(assets, () => .1);
    expect(count()).toBe(4);
  }
});
