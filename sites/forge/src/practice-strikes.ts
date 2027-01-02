// The practice range has no ItemPlay simulation. Keep its existing one-hit
// decision and hand the actual triangle to the Kit's local strike renderer.
import * as T from "three";
import { createStrikes, madeOf, type MadeOf, type Strikes } from "nswp-sdk/three";
import type { Forge } from "./forge.js";

const fixtures = new Set(["Glass", "Gate", "Lift", "Valve", "Crate"]);

/** Also used to reattach a cut when a wall's level of detail changes.
 * This part must not emit signals, hit fixtures or fire a second shot. */
function first(f: Forge, ray: T.Raycaster) {
  const candidates: T.Object3D[] = [...f.blockout.captureObjects()];
  for (const [id, obj] of f.fx.fixtures) {
    const site = f.fx.list[id];
    if (obj.visible && obj.parent && site && fixtures.has(site.kind)) candidates.push(obj);
  }
  for (const m of f.group.children) if (m.visible && m.name.startsWith("forge-object-")) candidates.push(m);
  return ray.intersectObjects(candidates, false)[0];
}

type Strike = (hit: T.Intersection, direction: T.Vector3, kind: MadeOf) => void;

export function practiceHit(f: Forge, ray: T.Raycaster, strike?: Strike) {
  const hit = first(f, ray);
  if (!hit) return;
  const { fx, blockout, group } = f;
  const origin = group.worldToLocal(ray.ray.origin.clone());
  const point = group.worldToLocal(hit.point.clone());
  if (blockout.obstructed(f.localEye, origin) || blockout.obstructed(origin, point)) return;
  f.impact(hit.object, hit.point.clone(), origin);
  for (const [id, obj] of fx.fixtures) if (obj === hit.object) {
    const site = fx.list[id]!;
    // Glass fracture, scripted effects and loose crate impacts already
    // belong to Forge. Never lay a second mark across a shattered pane.
    if (site.kind !== "Crate" && site.kind !== "Glass" && !site.onHit) {
      if (strike) strike(hit, ray.ray.direction, "metal");
      else fx.hit(point, origin.sub(point).normalize(), "Metal", undefined, false);
    }
    return site.kind;
  }
  const prop = hit.object.name.startsWith("forge-object-");
  if (strike) {
    // Studio batches carry the finish on their material. Unnamed props
    // retain the range's metal fallback. Keep the original instanceId.
    const kind = madeOf(hit);
    const material = (hit.object as T.Mesh).material;
    const name = (Array.isArray(material) ? material[hit.face?.materialIndex ?? 0] : material)?.name;
    strike(hit, ray.ray.direction, prop && kind === "concrete" && !name && !hit.object.userData.nswpMadeOf ? "metal" : kind);
  }
  return prop ? "Prop" : "Concrete";
}

export function practiceStrikes(f: Forge, scene: T.Scene) {
  let strikes: Strikes | undefined;
  const probe = new T.Raycaster();
  const again = (from: T.Vector3, to: T.Vector3) => {
    probe.ray.origin.copy(from);
    probe.ray.direction.subVectors(to, from);
    probe.far = probe.ray.direction.length();
    probe.ray.direction.normalize();
    return first(f, probe);
  };
  const ensure = () => strikes ??= createStrikes(scene, again);
  const strike: Strike = (hit, way, kind) => {
    ensure().hit(hit, way, kind, f.fx.display.particles);
  };
  return {
    prepare: () => ensure().prepare(),
    // A local comparison only draws against the surface. It must never
    // trigger a fixture, move a crate or change a player's hit history.
    preview(ray: T.Raycaster) {
      const hit = first(f, ray);
      if (hit) strike(hit, ray.ray.direction, madeOf(hit));
    },
    hit: (ray: T.Raycaster) => practiceHit(f, ray, strike),
    get info() { return strikes?.info; },
    update(dt: number) { strikes?.update(dt); },
    dispose() { strikes?.dispose(); strikes = undefined; },
  };
}
