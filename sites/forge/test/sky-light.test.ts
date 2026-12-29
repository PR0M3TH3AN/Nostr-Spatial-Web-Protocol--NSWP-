// The light of the sky comes from straight above, wherever the model lies under the visitor (blockout.ts `fill`).
import { expect, it } from "vitest";
import { Group, HemisphereLight, PerspectiveCamera, Quaternion, Scene, Vector3 } from "three";
// @ts-expect-error Three gives the renderer's own list of lights no types.
import { WebGLLights } from "three/src/renderers/webgl/WebGLLights.js";
import { Blockout, groundMaterial } from "../src/blockout.js";

/** Where the renderer has the sky's light come from, in the page's world. */
function from(place: (model: Group) => void, seen = new PerspectiveCamera()) {
  const scene = new Scene(), model = new Group();
  scene.add(model);
  const b = new Blockout(scene, model, groundMaterial());
  place(model);
  // As the renderer goes about it: all matrices, then the lights as this eye sees them.
  scene.updateMatrixWorld();
  seen.updateMatrixWorld();
  const list = new WebGLLights({ has: () => true }), lights = [b.roomFill as HemisphereLight];
  list.setup(lights);
  list.setupView(lights, seen);
  return (list.state.hemi[0].direction as Vector3).clone().transformDirection(seen.matrixWorld);
}
const up = (v: Vector3) => { for (const [i, w] of [0, 1, 0].entries()) expect(v.getComponent(i)).toBeCloseTo(w, 5); };

it.each([-5, 0, 1, 4, 60])("on ground at %f m", (ground) => {
  up(from((model) => { model.position.y = -ground; }));
});

it("on the table, small, turned and beside the visitor", () => {
  up(from((model) => { model.position.set(1.4, 0.9, -2); model.scale.setScalar(0.004); model.rotation.y = 0.7; }));
});

it("for an eye that looks down and leans, on a hill", () => {
  const eye = new PerspectiveCamera();
  eye.position.set(3, 1.6, -8);
  eye.quaternion.copy(new Quaternion().setFromAxisAngle(new Vector3(1, 0.3, 0.2).normalize(), -0.8));
  up(from((model) => { model.position.y = -60; }, eye));
});
