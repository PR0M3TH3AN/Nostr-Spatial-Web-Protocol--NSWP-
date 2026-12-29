import * as T from "three";
import type { Command, PickMode, V } from "./mesh/index.js";
import type { Mark, Probe } from "./mesh-bench-session.js";

export type Tool = "grab" | "smooth" | "inflate" | "crease" | "pinch" | "point" | "edge" | "face" | "cut" | "extrude";
export const brush = (tool: Tool) => ["grab", "smooth", "inflate", "crease", "pinch"].includes(tool);
export function mode(tool: Tool): PickMode {
  return tool === "point" ? "point" : tool === "edge" || tool === "cut" ? "edge" : "face";
}

// Convert to cage millimetres once. A desk ray has no touch volume.
export function probe(model: T.Object3D, ray: T.Ray, tip?: T.Vector3): Probe {
  model.updateWorldMatrix(true, false);
  const inverse = model.matrixWorld.clone().invert();
  const local = (v: T.Vector3) => v.clone().applyMatrix4(inverse).multiplyScalar(1000).toArray();
  return {
    origin: local(ray.origin),
    direction: ray.direction.clone().transformDirection(inverse).toArray(),
    tip: tip && local(tip),
    radius: 18 * new T.Vector3().setFromMatrixScale(inverse).x,
  };
}

export function displacement(start: Probe, now: Probe, mark: Mark): V {
  const v = (p: V) => new T.Vector3(...p);
  if (start.tip && now.tip) {
    if (v(mark.at).distanceTo(v(start.tip)) <= start.radius + .001) {
      return v(now.tip).sub(v(start.tip)).toArray();
    }
    // Keep the point at arm's length. The controller can push into depth.
    return v(now.origin).addScaledVector(v(now.direction), mark.distance).sub(v(mark.at)).toArray();
  }
  const plane = new T.Plane().setFromNormalAndCoplanarPoint(v(start.direction), v(mark.at));
  const hit = new T.Ray(v(now.origin), v(now.direction)).intersectPlane(plane, new T.Vector3());
  return hit ? hit.sub(v(mark.at)).toArray() : [0, 0, 0];
}

export function stroke(tool: Tool, mark: Mark, delta: V, radius: number, mirror: boolean): Command[] {
  const length = Math.hypot(...delta);
  const select: Command = ["select", mark.selection];
  if (tool === "cut") return [select, ["cut", .5]];
  if (length < .25) return [];
  if (tool === "extrude") return [select, ["extrude", delta]];
  if (tool === "face" || tool === "edge" || tool === "point") return [select, ["move", delta]];
  // Start every preview from the same snapshot, independent of frame rate.
  // Grab already has distance in its vector. Other brushes use it as pressure.
  return [["select", { kind: "point" }], ["brush", {
    tool, at: mark.at, radius, mirror,
    direction: tool === "grab" ? delta : mark.normal,
    pressure: tool === "grab" ? 1 : Math.min(1, length / (radius * .65)),
  }]];
}

// In the turntable's space. Preserve the point under the midpoint of the
// hands while scaling and turning. No camera or visitor rig is involved.
export class Lift {
  private readonly start: T.Vector3;
  private readonly across: T.Vector3;
  private readonly position: T.Vector3;
  private readonly rotation: T.Quaternion;
  private readonly scale: number;

  constructor(private stage: T.Group, left: T.Vector3, right: T.Vector3) {
    this.start = left.clone().lerp(right, .5);
    this.across = right.clone().sub(left);
    this.position = stage.position.clone();
    this.rotation = stage.quaternion.clone();
    this.scale = stage.scale.x;
  }
  move(left: T.Vector3, right: T.Vector3) {
    const next = right.clone().sub(left);
    if (next.length() < .035 || this.across.length() < .035) return;
    const scale = T.MathUtils.clamp(this.scale * next.length() / this.across.length(), .2, 5);
    const yaw = (v: T.Vector3) => Math.atan2(-v.z, v.x);
    const turn = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw(next) - yaw(this.across));
    this.stage.scale.setScalar(scale);
    this.stage.quaternion.copy(turn).multiply(this.rotation);
    this.stage.position.copy(this.position).sub(this.start).applyQuaternion(turn)
      .multiplyScalar(scale / this.scale).add(left.clone().lerp(right, .5));
  }
}
