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
  expect(aim(.315,.215)).toBe(true);
  expect(panel.worldToLocal(end).toArray()).toEqual([expect.closeTo(.315/.3),expect.closeTo(.215/.4),expect.closeTo(0)]);
  expect(aim(-.322,0)).toBe(false);
  expect(aim(-.322,0,.45,true)).toBe(true);
  expect(aim(0,-.5)).toBe(false);
  expect(aim(0,0,-.1)).toBe(false);
  expect(aim(0,0,3)).toBe(false);
  expect(paletteRay(new Ray(new Vector3(),new Vector3(1,0,0).applyQuaternion(panel.quaternion)),panel,end)).toBe(false);
  panel.visible=false;
  expect(aim(0,0)).toBe(false);
});

it("only guides the front of visible panels, leaving the editing gap clear even after acquisition", () => {
  const panel = new Mesh(new PlaneGeometry(.6, .4));
  const parent = new Mesh();
  parent.add(panel);
  const layout = { width: 1200, height: 800, workspacePanels: [
    {x:0,y:0,w:1200,h:80}, {x:0,y:100,w:300,h:700}, {x:900,y:100,w:200,h:400},
  ] };
  const aim = (x:number, y:number, side=1) => paletteRay(
    new Ray(new Vector3(x,y,side*.4),new Vector3(0,0,-side)), panel, new Vector3(), true, layout);
  expect(aim(0,.18)).toBe(true);
  expect(aim(-.2,-.15)).toBe(true);
  expect(aim(.19,.1)).toBe(true);
  expect(aim(0,0)).toBe(false);
  expect(aim(.19,-.16)).toBe(false);
  expect(aim(.19,.1,-1)).toBe(false);
  parent.visible=false;
  expect(aim(.19,.1)).toBe(false);
});
