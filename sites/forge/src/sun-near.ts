import * as T from "three";
import { onShadowPoints, shadowReach, sunRegion } from "./shadow-edge.js";
import { speedTests } from "./speed-flag.js";

// Reserve the flashlight even while it is off. Three would otherwise shrink
// the base viewport on the first press and change the far projection.
export function nearPoints(far: number, limit: number) {
  const available = limit - far - far / 2;
  return available >= far ? far : available >= far / 2 ? far / 2 : 0;
}

type Views = {
  getCamera(i: number): T.Camera; getViewport(i: number): T.Vector4;
  getViewportCount(): number; getFrameExtents(): T.Vector2; getFrustum(i: number): T.Frustum;
  updateMatrices(light: T.Light, camera?: T.Camera): void;
};

const cell = .02;
export class SunNear {
  readonly camera = new T.OrthographicCamera();
  readonly counts = { near: 0, far: 0, moves: 0 };
  private readonly frustum = new T.Frustum();
  private readonly position = new T.Vector3();
  private readonly anchor = new T.Vector3();
  private readonly centre = new T.Vector3();
  private readonly rotation = new T.Quaternion();
  private readonly view = new T.Matrix4();
  private readonly region = new T.Vector2();
  private chosen = false;
  private capacity = 0;
  points = 0;
  pending = false;
  private enabled = !(speedTests && typeof location !== "undefined" && new URLSearchParams(location.search).get("sunNear") === "0");

  constructor(private sun: T.DirectionalLight) {
    const s = sun.shadow, views = s as unknown as Views;
    const { getCamera, getViewport, getFrustum, updateMatrices } = views;
    const extents = new T.Vector2(), port = new T.Vector4();
    let full = true;
    // Installed before Flashlight. Its optional tile follows these views.
    views.getFrameExtents = () => extents.set(1 + this.points / s.mapSize.x, 1);
    views.getViewportCount = () => {
      full = s.needsUpdate || !this.pending;
      return this.points && full ? 2 : 1;
    };
    const near = (i: number) => this.points && (!full || i === 1);
    views.getCamera = i => near(i) ? this.camera : getCamera.call(s, 0);
    views.getFrustum = i => near(i) ? this.frustum : getFrustum.call(s, 0);
    views.getViewport = i => near(i)
      ? port.set(1, 0, this.points / s.mapSize.x, this.points / s.mapSize.y)
      : getViewport.call(s, 0);
    views.updateMatrices = (light, camera) => {
      // Refresh the transform even on a partial pass. Ground following
      // translates both cameras but does not invalidate the far depths.
      updateMatrices.call(s, light, camera);
      if (full) this.counts.far++;
      if (this.points) {
        if (!full) this.counts.moves++;
        this.project();
      }
      if (s.map) {
        const x = full ? 0 : s.mapSize.x;
        s.map.scissorTest = !full;
        s.map.scissor.set(x, 0, s.map.width - x, s.map.height);
      }
    };
  }

  before(renderer: T.WebGLRenderer, eye: T.Vector3) {
    const s = this.sun.shadow;
    if (!this.chosen) {
      this.capacity = nearPoints(s.mapSize.x, renderer.capabilities?.maxTextureSize ?? 0);
      this.points = this.enabled ? this.capacity : 0;
      this.chosen = true;
    }
    this.position.copy(eye);
    if (this.points && this.anchor.distanceToSquared(eye) >= 4) this.pending = true;
    s.autoUpdate = this.pending;
    sunRegion.set([this.region.x, this.region.y, this.points, 0]);
  }

  private project() {
    const s = this.sun.shadow, far = s.camera, cam = this.camera;
    if (this.pending || !this.counts.near) this.anchor.copy(this.position);
    this.pending = false;
    this.counts.near++;
    const radius = this.points * cell / 2;
    const aim = this.centre.copy(this.sun.position).sub(this.sun.target.position);
    onShadowPoints(this.position.copy(this.anchor), aim, this.points, radius);
    this.centre.copy(this.position).sub(this.sun.target.position)
      .applyQuaternion(this.rotation.copy(far.quaternion).invert());
    const {x,y} = this.centre;
    this.region.set(.5 + x / (2 * shadowReach), .5 + y / (2 * shadowReach));
    sunRegion[0] = this.region.x;
    sunRegion[1] = this.region.y;
    cam.position.copy(far.position);
    cam.quaternion.copy(far.quaternion);
    cam.layers.mask = far.layers.mask;
    cam.updateMatrixWorld();
    cam.left = x - radius; cam.right = x + radius;
    cam.bottom = y - radius; cam.top = y + radius;
    cam.near = far.near; cam.far = far.far;
    cam.updateProjectionMatrix();
    this.frustum.setFromProjectionMatrix(this.view.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  }

  // A same-page ABBA comparison in the speed build only.
  compare(enabled: boolean) {
    if (!speedTests || enabled === this.enabled) return;
    this.enabled = enabled;
    this.points = enabled ? this.capacity : 0;
    this.sun.shadow.needsUpdate = true;
    this.pending = enabled && !!this.points;
  }
}

