import * as T from "three";

// Moving the view without a mouse: three buttons in the corner (view-buttons.ts), a drag anywhere while one of them is chosen, and two
// fingers on a touchpad. All of them do the same, by way of the steps the mouse takes.

export type Steer = "move" | "zoom" | "turn";

/** What the Forge gives: its view, and its own steps, which never take the camera into the ground or a wall. */
export interface Steered {
  /** Somebody is above the map or in the Studio, at a desk. */
  free(): boolean;
  camera(): T.PerspectiveCamera;
  group: T.Group;
  /** The Studio, while it is open: it turns its own model. */
  studio(): { steer(kind: Steer, dx: number, dy: number): void } | undefined;
  /** The middle of what is chosen, on the map. */
  chosen(): T.Vector3 | undefined;
  /** What stands in the middle of the picture, on the map, or nothing. */
  ahead(eye: T.Vector3, way: T.Vector3): T.Vector3 | null;
  near(metres: number): void;
  turn(at: T.Vector3, turn: number, tip: number): void;
  move(from: T.Vector3, to: T.Vector3): void;
  zoom(eye: T.Vector3, at: T.Vector3, ratio: number): void;
  /** Which tool is in hand, in one word. */
  tool(): string;
  changed(): void;
}

export class ViewSteer {
  private chosen?: { kind: Steer; tool: string };
  /** Round what one turns, and toward what one zooms, on the map. */
  private at = new T.Vector3();
  /** The drag in the view that does it. */
  private drag?: { id: number; x: number; y: number };
  constructor(private readonly f: Steered) {}

  get free() { return this.f.free(); }
  /** The one a plain drag does now. Another tool ends it. */
  get kept(): Steer | undefined {
    if (this.chosen && (!this.f.free() || this.f.tool() !== this.chosen.tool)) this.chosen = undefined;
    return this.chosen?.kind;
  }
  keep(kind: Steer | undefined) {
    this.chosen = kind && this.f.free() ? { kind, tool: this.f.tool() } : undefined;
    this.f.changed();
  }

  /** A gesture begins: round what is chosen, where one sees it, else round what is in the middle of the view. */
  begin() {
    if (!this.f.free() || this.f.studio()) return;
    const camera = this.f.camera(), eye = camera.getWorldPosition(new T.Vector3()), way = camera.getWorldDirection(new T.Vector3()), chosen = this.f.chosen();
    if (chosen) {
      const seen = this.f.group.localToWorld(chosen.clone()).project(camera);
      if (Math.abs(seen.x) <= 1 && Math.abs(seen.y) <= 1 && seen.z < 1) { this.at.copy(chosen); return; }
    }
    this.at.copy(this.f.ahead(eye, way) ?? this.f.group.worldToLocal(way.multiplyScalar(2).add(eye)));
  }
  /** So many points to the right and down. */
  by(kind: Steer, dx: number, dy: number) {
    if (!this.f.free() || !dx && !dy) return;
    const studio = this.f.studio();
    if (studio) return studio.steer(kind, dx, dy);
    const camera = this.f.camera(), eye = camera.getWorldPosition(new T.Vector3()), at = this.f.group.localToWorld(this.at.clone()), way = camera.getWorldDirection(new T.Vector3());
    this.f.near(at.distanceTo(eye) / this.f.group.scale.x);
    if (kind === "turn") this.f.turn(at, dx * .007, -dy * .006);
    else if (kind === "zoom") this.f.zoom(eye, at, zoomed(dx, dy));
    else {
      const deep = T.MathUtils.clamp(at.clone().sub(eye).dot(way), .01, 40), size = 2 * deep * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, innerHeight),
        side = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), up = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
      this.f.move(at, at.clone().addScaledVector(side, dx * size).addScaledVector(up, -dy * size));
    }
    this.f.changed();
  }

  /** A press in the view. Answers whether it is this one's, so that no tool hears of it. */
  down(e: Pick<PointerEvent, "pointerId" | "clientX" | "clientY">) {
    if (!this.kept) return false;
    if (!this.drag) {
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      this.begin();
    }
    return true;
  }
  over(e: Pick<PointerEvent, "pointerId" | "clientX" | "clientY" | "buttons">) {
    const d = this.drag;
    if (!d) return !e.buttons && !!this.kept;
    if (d.id === e.pointerId) {
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      d.x = e.clientX;
      d.y = e.clientY;
      // It was ended in the middle of the drag. The rest of the drag does nothing, and draws nothing either.
      if (this.kept) this.by(this.kept, dx, dy);
    }
    return true;
  }
  up(id?: number) {
    if (this.drag && (id === undefined || this.drag.id === id)) this.drag = undefined;
  }
}
/** Up and to the right is nearer. */
export const zoomed = (dx: number, dy: number) => Math.exp(T.MathUtils.clamp(dx - dy, -120, 120) * .006);
