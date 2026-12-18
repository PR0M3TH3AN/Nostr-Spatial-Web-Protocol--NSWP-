import { expect, it } from "vitest";
import { Mesh, PlaneGeometry, Ray, Vector3 } from "three";
import { paletteRay } from "../../shared/palette-ray.js";

it("guides a near miss on a rotated wrist without enlarging its hit surface", () => {
  const panel = new Mesh(new PlaneGeometry(2, 1));
  panel.scale.set(.3,.4,1);
  panel.position.set(5,2,-8);
  panel.rotation.set(.4,.9,-.3);
  panel.updateMatrixWorld();
  const end = new Vector3();
  const aim = (x:number,y:number,z=.45, tracking=false) => {
    const start = panel.localToWorld(new Vector3(x/.3,y/.4,z));
    const ray = new Ray(start, new Vector3(0,0,-1).applyQuaternion(panel.quaternion));
    return paletteRay(ray,panel,end,tracking);
  };
  expect(aim(.35,.25)).toBe(true);
  expect(panel.worldToLocal(end).toArray()).toEqual([expect.closeTo(.35/.3),expect.closeTo(.25/.4),expect.closeTo(0)]);
  expect(aim(-.42,0)).toBe(false);
  expect(aim(-.42,0,.45,true)).toBe(true);
  expect(aim(0,-.5)).toBe(false);
  expect(aim(0,0,-.1)).toBe(false);
  expect(aim(0,0,3)).toBe(false);
  expect(paletteRay(new Ray(new Vector3(),new Vector3(1,0,0).applyQuaternion(panel.quaternion)),panel,end)).toBe(false);
  panel.visible=false;
  expect(aim(0,0)).toBe(false);
});
