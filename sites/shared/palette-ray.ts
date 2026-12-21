import { Mesh, PlaneGeometry, Ray, Vector3, type Object3D } from "three";

interface GuideLayout {
  width: number;
  height: number;
  workspacePanels?: readonly { x: number; y: number; w: number; h: number }[];
}

// Extend only the visible panels. The console still owns exact picking and focus.
// These scratch vectors are reused synchronously for both hands.
const centre = new Vector3(), normal = new Vector3(), axis = new Vector3(), offset = new Vector3();
export function paletteRay(ray: Ray, surface: Object3D | undefined, end: Vector3, tracking = false, layout?: GuideLayout | null): boolean {
  if (!(surface instanceof Mesh) || !(surface.geometry instanceof PlaneGeometry)) return false;
  for (let node: Object3D | null = surface; node; node = node.parent) if (!node.visible) return false;
  const m = surface.matrixWorld;
  centre.setFromMatrixPosition(m);
  normal.setFromMatrixColumn(m, 2).normalize();
  const incidence = normal.dot(ray.direction);
  if (incidence >= -.08) return false;
  const t = offset.subVectors(centre, ray.origin).dot(normal) / incidence;
  if (t < .015 || t > 1.6) return false;
  ray.at(t, end);
  offset.subVectors(end, centre);
  const { width, height } = surface.geometry.parameters;
  axis.setFromMatrixColumn(m, 0);
  const w = axis.length() * width;
  const x = w / 2 + offset.dot(axis.normalize());
  axis.setFromMatrixColumn(m, 1);
  const h = axis.length() * height;
  const y = h / 2 - offset.dot(axis.normalize());
  if (!(w > 0 && h > 0)) return false;
  // Physical padding remains constant as the world scales. Retain an acquired guide a little longer.
  const margin = tracking ? .026 : .018;
  if (!layout?.workspacePanels) return x >= -margin && x <= w + margin && y >= -margin && y <= h + margin;
  const sx = w / layout.width, sy = h / layout.height;
  for (const p of layout.workspacePanels) {
    if (x >= p.x * sx - margin && x <= (p.x + p.w) * sx + margin &&
        y >= p.y * sy - margin && y <= (p.y + p.h) * sy + margin) return true;
  }
  return false;
}
