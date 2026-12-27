// A trial's stand-in for a real shadow map of one lamp: the scene as the lamp sees it, 1024 across, depth only, from
// the shapes that are drawn and not from boxes round them. Nothing reads it yet. It is here so that the pass can be
// timed by itself (trials/forge-room-parts.mjs), and an upper bound: it draws the whole building with every frame.
import * as T from "three";

export class NearPass {
  private readonly target = new T.WebGLRenderTarget(1024, 1024, { depthTexture: new T.DepthTexture(1024, 1024) });
  private readonly camera = new T.PerspectiveCamera(110, 1, .2, 10);
  private readonly depth = new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide });
  private readonly aim = new T.Vector3();
  triangles = 0;
  calls = 0;
  draw(renderer: T.WebGLRenderer, scene: T.Scene, lamp: T.PointLight, eye: T.Vector3) {
    // Down and towards whoever looks. A lamp right overhead still needs an up that isn't its own axis.
    lamp.getWorldPosition(this.camera.position);
    this.aim.copy(eye); this.aim.y = this.camera.position.y - 2;
    this.camera.up.set(0, 0, 1);
    this.camera.lookAt(this.aim);
    const before = renderer.getRenderTarget(), { overrideMaterial, background, onBeforeRender, onAfterRender } = scene;
    const shadows = renderer.shadowMap.autoUpdate, xr = renderer.xr.enabled;
    scene.overrideMaterial = this.depth; scene.background = null;
    scene.onBeforeRender = scene.onAfterRender = () => {};
    renderer.shadowMap.autoUpdate = renderer.xr.enabled = false;
    try {
      renderer.setRenderTarget(this.target);
      renderer.render(scene, this.camera);
      this.triangles = renderer.info.render.triangles; this.calls = renderer.info.render.calls;
    } finally {
      renderer.setRenderTarget(before);
      Object.assign(scene, { overrideMaterial, background, onBeforeRender, onAfterRender });
      renderer.shadowMap.autoUpdate = shadows; renderer.xr.enabled = xr;
    }
  }
}
