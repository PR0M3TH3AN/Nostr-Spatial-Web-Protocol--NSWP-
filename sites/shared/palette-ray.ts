import { Mesh, PlaneGeometry, Ray, Vector3, type Object3D } from "three";

// Extend only the visual plane. The console still owns exact picking and focus.
// These scratch vectors are reused synchronously for both hands.
const centre = new Vector3(), normal = new Vector3(), axis = new Vector3(), offset = new Vector3();
export function paletteRay(ray: Ray, surface: Object3D | undefined, end: Vector3, tracking = false): boolean {
  if (!(surface instanceof Mesh) || !surface.visible || !(surface.geometry instanceof PlaneGeometry)) return false;
  const m = surface.matrixWorld;
  centre.setFromMatrixPosition(m);
  normal.setFromMatrixColumn(m, 2).normalize();
  const incidence = normal.dot(ray.direction);
  if (Math.abs(incidence) < .08) return false;
  const t = offset.subVectors(centre, ray.origin).dot(normal) / incidence;
  if (t < .015 || t > 1.6) return false;
  ray.at(t, end);
  offset.subVectors(end, centre);
  // A little hysteresis prevents flicker on the outer edge of the guide zone.
  const margin = Math.min(.18, Math.max(.10, t * .22)) + (tracking ? .035 : 0);
  const { width, height } = surface.geometry.parameters;
  axis.setFromMatrixColumn(m, 0);
  const w = axis.length() * width / 2;
  if (Math.abs(offset.dot(axis.normalize())) > w + margin) return false;
  axis.setFromMatrixColumn(m, 1);
  const h = axis.length() * height / 2;
  return Math.abs(offset.dot(axis.normalize())) <= h + margin;
}
