import "../place-switches.js";
import * as T from "three";
import { expect, it, vi } from "vitest";
import { RoomView } from "../src/room-view.js";
import { PlaneMirror } from "../src/mirror-plane.js";
import { surroundInputs } from "../src/mirror-light.js";
import { stillBank } from "../src/surroundings.js";
import { Landscape, waterHeight } from "../src/landscape.js";
import { x10 } from "../src/x10-spots.js";
import type { BankCamera } from "../src/mirror-capture.js";

it("skips basement captures behind solid walls and resumes in the same picture either eye leaves the enclosure", async () => {
  const { scene, model, b, studio } = await (await import("../bake-place-scene.js")).guardScene();
  const plan = new Landscape(1280);
  plan.refreshChannels(studio);
  const room = new RoomView(), mirror = new PlaneMirror(surroundInputs());
  mirror.inside = () => room;
  const eyes = [0, 1].map(() => new T.PerspectiveCamera(90, 1680/1760, .05, 500)), pair = new T.ArrayCamera(eyes);
  const renderer = { xr: { isPresenting: true, getCamera: () => pair }, shadowMap: { render() {} }, getDrawingBufferSize() {} } as unknown as T.WebGLRenderer;
  const plane = vi.fn(() => ({ calls: 1, triangles: 1 })), capture = { plane } as unknown as BankCamera;
  scene.updateMatrixWorld();
  function stand(id: string) {
    const { x, y, z, yaw } = x10.find(s => s.id === id)!;
    const head = new T.Vector3(x, y + 1.6, z);
    eyes.forEach((camera, i) => {
      camera.rotation.y = yaw * Math.PI / 180;
      camera.position.copy(head).add(new T.Vector3((i-.5)*.064, 0, 0).applyQuaternion(camera.quaternion));
      camera.updateMatrixWorld();
    });
    room.begin(renderer, scene, model, pair, b);
    room.end();
    const bank = stillBank(studio.sea!/1000, 320, head, (u,v) => waterHeight(plan,u,v))!;
    expect(bank.surface!.reach!.length).toBeGreaterThan(0);
    return () => {
      mirror.clear();
      mirror.schedule(renderer, bank, capture, b, model, []);
      scene.onBeforeRender(renderer, scene, pair, new T.BufferGeometry(), new T.MeshBasicMaterial(), new T.Group());
      return mirror.count;
    };
  }
  for (const id of ["control", "lab"]) expect(stand(id)()).toBe(0);
  expect(plane).not.toHaveBeenCalled();
  const draw = stand("control");
  const eye = eyes[1]!;
  // Without another main render, turn one eye past the door and then leave the room.
  eye.lookAt(1.78, 1.6, 0);
  eye.updateMatrixWorld();
  // A cold adjoining room hasn't been resolved yet. Keep drawing until
  // the chain is known and the short hold has elapsed.
  expect(draw()).toBe(2);
  let now=performance.now();
  const clock=vi.spyOn(performance,"now").mockImplementation(()=>now);
  const settle=(frame:()=>number)=>{
    for(let i=0;i<10;i++){ now+=150; frame(); }
    return frame();
  };
  try {
    expect(settle(draw)).toBe(0);
    // The generator cellar extends through the water level behind a solid deck.
    expect(settle(stand("plant"))).toBe(0);
  } finally { clock.mockRestore(); }
  stand("control");
  eye.position.z += 30;
  eye.updateMatrixWorld();
  expect(draw()).toBe(2);
  expect(stand("flooded")()).toBe(2);
  expect(stand("road")()).toBe(2);
  room.enabled = false;
  expect(stand("lab")()).toBe(2);
});
