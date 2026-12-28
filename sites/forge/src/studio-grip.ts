import { cage } from "./studio-cage.js";
import { corners } from "./studio-bounds.js";
import { frame } from "./studio-frame.js";
import type { ItemAim, ItemGrip } from "@nswp/core";
import * as T from "three";
import type { Model, Part } from "./studio-model.js";

// Rings are hollow. Grip the centreline of their upper arc, never the hole.
export function handlePoint(p: Part) {
  if (p.mesh || p.tilt || p.nudge) {
    const bounds = new T.Box3();
    for (const v of corners(p)) bounds.expandByPoint(new T.Vector3(...v));
    const at = bounds.getCenter(new T.Vector3());
    if (p.shape === "Ring" && !p.edits) at.y = .475;
    return new T.Vector3(...frame(p)(at.toArray())).multiplyScalar(.001);
  }
  if(p.edits){
    const bounds=new T.Box3();
    for(const pt of cage(p.shape,p.edits).points)bounds.expandByPoint(new T.Vector3(...pt));
    return bounds.getCenter(new T.Vector3()).multiply(new T.Vector3(p.width,p.height,p.depth)).multiplyScalar(.001)
      .applyAxisAngle(new T.Vector3(0,1,0),p.yaw*Math.PI/180).add(new T.Vector3(p.x,p.y,p.z)).multiplyScalar(.001);
  }
  return new T.Vector3(p.x, p.y + (p.shape === "Ring" ? 0.475 * p.height : 0), p.z).multiplyScalar(0.001);
}

const round = (x: number) => Math.round(x * 1000) / 1000 || 0;
/** Where a point of the model lands once a world has fitted the item to its size. */
function fitted(object: T.Object3D, size: ItemGrip["at"]) {
  // Match SDK fitToSize, including its floor pivot and rounded published dimensions.
  const box = new T.Box3().setFromObject(object);
  const has = box.getSize(new T.Vector3());
  const factor = Math.min(size[0] / (has.x || 1), size[1] / (has.y || 1), size[2] / (has.z || 1));
  const origin = box.getCenter(new T.Vector3());
  origin.y = box.min.y;
  return (at: T.Vector3) => at.clone().sub(origin).multiplyScalar(factor);
}
/** The points of a model that an item has words for (NSWP-17): where the hands go, and the sight. */
export function itemPoints(model: Model, object: T.Object3D, size: ItemGrip["at"]): { grips?: ItemGrip[]; aim?: ItemAim } {
  const points = model.points ?? [], fit = fitted(object, size);
  const place = (v: readonly number[]): ItemGrip["at"] => { const p = fit(new T.Vector3(...v).multiplyScalar(.0001)); return [round(p.x), round(p.y), round(p.z)]; };
  const way = (v: readonly number[]): ItemGrip["at"] => { const p = new T.Vector3(...v).normalize(); return [round(p.x), round(p.y), round(p.z)]; };
  const grips = (["Main hand", "Other hand"] as const).flatMap(kind => points.filter(p => p.kind === kind).slice(0, 1)).map((p): ItemGrip => {
    const h = p.hand;
    return { at: place(p.at), palm: way(h?.palm ?? p.up.map(n => -n)), fingers: way(h?.fingers ?? p.forward), close: h?.close ?? "wrap", closed: (h?.closed ?? 700) / 1000,
      ...(h?.trigger ? { trigger: place(h.trigger) } : {}) };
  });
  const sight = points.find(p => p.kind === "Sight");
  return { ...(grips.length ? { grips } : {}), ...(sight ? { aim: { at: place(sight.at), zoom: (sight.zoom ?? 1000) / 1000 } } : {}) };
}

export function studioGrip(model: Model, object: T.Object3D, size: ItemGrip["at"]): ItemGrip | undefined {
  const p = model.parts.find(part => part.id === model.grip);
  if (!p) return;
  const position = fitted(object, size)(handlePoint(p));
  const yaw = p.yaw * Math.PI / 180, s = Math.sin(yaw), c = Math.cos(yaw);
  return {
    at: [round(position.x), round(position.y), round(position.z)],
    palm: p.shape === "Ring" ? [0, -1, 0] : [round(-c), 0, round(s)],
    fingers: [round(-s), 0, round(-c)],
    close: "wrap", closed: 0.7,
  };
}
