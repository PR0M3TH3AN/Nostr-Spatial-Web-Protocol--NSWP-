import * as T from "three";
import { paintPanorama, PANORAMA_VIEWS, type PanoramaPainter } from "../../../packages/sdk/src/panorama.js";

// Borrow only the authored world for one render at a time. Keep the editor,
// other participants, overlays and headset pose out of the public image.
export async function spawnProbe(
  renderer: T.WebGLRenderer,
  source: T.Scene,
  group: T.Group,
  eye: T.Vector3,
  exclude: T.Object3D[],
  prepare: () => void,
  check: () => void,
) {
  const scene = new T.Scene(),
    sky = source.getObjectByName("forge-daylight");
  scene.background = source.background instanceof T.Color ? source.background.clone() : new T.Color(0x829eb6);
  scene.children.push(group);
  if (sky && !group.getObjectById(sky.id)) scene.children.push(sky);
  const backdrop = group.getObjectByName("forge-skybox");
  const face = new T.WebGLRenderTarget(1024, 1024, { type: T.HalfFloatType });
  const camera = new T.PerspectiveCamera(90, 1, 0.05, 1000);
  camera.position.copy(eye);
  let painter: PanoramaPainter | undefined;
  try {
    for (const [i, view] of PANORAMA_VIEWS.entries()) {
      await new Promise((resolve) => setTimeout(resolve, 16));
      check();
      const target = renderer.getRenderTarget(),
        cube = renderer.getActiveCubeFace(),
        mip = renderer.getActiveMipmapLevel();
      const xr = renderer.xr.enabled,
        clear = renderer.autoClear,
        visible = group.visible;
      const position = group.position.clone(),
        scale = group.scale.clone(),
        rotation = group.quaternion.clone();
      const backdropVisible = backdrop?.visible;
      const skyRotation = sky?.quaternion.clone();
      const hidden = exclude.filter((o) => o.visible);
      try {
        group.visible = true;
        group.position.setScalar(0);
        group.scale.setScalar(1);
        group.quaternion.identity();
        sky?.quaternion.identity();
        group.updateMatrixWorld(true);
        if (backdrop instanceof T.Mesh && backdrop.geometry.index?.count) backdrop.visible = true;
        prepare();
        for (const o of hidden) o.visible = false;
        renderer.xr.enabled = false;
        painter ??= paintPanorama(renderer, 2048);
        camera.up.fromArray(view.up);
        camera.lookAt(eye.clone().add(new T.Vector3().fromArray(view.forward)));
        renderer.autoClear = true;
        renderer.setRenderTarget(face);
        renderer.render(scene, camera);
        painter.paint(face.texture, i);
      } finally {
        renderer.setRenderTarget(target, cube, mip);
        renderer.autoClear = clear;
        renderer.xr.enabled = xr;
        for (const o of hidden) o.visible = true;
        if (backdrop) backdrop.visible = !!backdropVisible;
        if (skyRotation) sky!.quaternion.copy(skyRotation);
        group.position.copy(position);
        group.scale.copy(scale);
        group.quaternion.copy(rotation);
        group.visible = visible;
        group.updateMatrixWorld(true);
      }
    }
    return await painter!.blob(0.82);
  } finally {
    painter?.dispose();
    face.dispose();
  }
}
