import { ArrayCamera, Matrix4, PerspectiveCamera, Vector3 } from "three";
import { expect, it } from "vitest";
import { keepsRig, toMiddle } from "../src/editor-eye.js";

/** As three.js leaves it in a frame: the headset's own pose in `matrix`, with the visitor's place in `matrixWorld`, and no parent. */
function headset() {
  const rig = new Matrix4().makeTranslation(-5.52, 0, 1.12), eyes = [-0.032, 0.032].map((x) => {
    const eye = new PerspectiveCamera();
    eye.matrixWorld.multiplyMatrices(rig, new Matrix4().makeTranslation(x, 1.6, 0));
    return eye;
  }), camera = new ArrayCamera(eyes);
  camera.position.set(-0.032, 1.6, 0);
  camera.updateMatrix();
  camera.matrixWorld.copy(eyes[0]!.matrixWorld);
  return camera;
}

it("asking a headset where it looks doesn't move the visitor's eyes", () => {
  const camera = headset();
  keepsRig(camera);
  camera.getWorldDirection(new Vector3());
  expect(new Vector3().setFromMatrixPosition(camera.matrixWorld).x).toBeCloseTo(-5.552);
  // From the left eye to the middle between both: half of what lies between them, not the way to the world's center.
  expect(toMiddle(camera, new Vector3()).length()).toBeCloseTo(0.032);
});

it("is what three.js does by itself", () => {
  const camera = headset();
  camera.getWorldDirection(new Vector3());
  expect(toMiddle(camera, new Vector3()).length()).toBeGreaterThan(5);
});
